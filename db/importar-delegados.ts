// Importa as respostas em papel do "Inquérito aos Delegados" (ficheiro local normalizado, FORA do Git).
// Uso (local):    node --env-file=.env.local db/importar-delegados.ts dados-reais/normalizado.json
// Uso (produção): DATABASE_URL=... CONFIRMAR_PRODUCAO=SIM node db/importar-delegados.ts dados-reais/normalizado.json
// Idempotente: se o inquérito já existir, não importa de novo.
import { readFileSync } from "node:fs";
import postgres from "postgres";
import { isLocalDatabase, sslFor } from "../lib/db-ssl.ts";
import { criarCurso, criarFaculdade, criarTurma } from "../lib/estrutura-core.ts";
import { abrirInquerito, criarInquerito, importarRespostas, obterInquerito } from "../lib/inqueritos-core.ts";
import { agruparTurmas, itensDoRegisto, type RegistoPapel } from "../lib/importar-delegados.ts";
import { INTRO_INQUERITO_DELEGADOS, PERGUNTAS_INQUERITO_DELEGADOS, TITULO_INQUERITO_DELEGADOS } from "../lib/templates-inquerito.ts";

const FACULDADES: Record<string, string> = {
  CSDH: "Ciências Sociais e Desenvolvimento Humano",
  FENT: "Engenharia e Novas Tecnologias",
  FCEE: "Ciências Económicas e Empresariais",
  FCJP: "Ciência Jurídica e Política",
};
const CURSOS: Record<string, string> = {
  "Comunicação Empresarial e Línguas": "CEL",
  "Gestão de Recursos Humanos": "GRH",
  "Gestão Comercial e Marketing": "GCM",
  "Organização e Gestão de Empresas": "OGE",
  Direito: "DIR",
  "Informática de Gestão": "IG",
  "Engenharia Informática": "EI",
};

type Registo = RegistoPapel & {
  n: number;
  fac_sigla: string | null;
  curso_norm: string | null;
  ano: number | null;
  est: number | null;
  periodo?: string;
};

const url = process.env.DATABASE_URL;
const ficheiro = process.argv[2];
if (!url || !ficheiro) throw new Error("Uso: DATABASE_URL=... node db/importar-delegados.ts <normalizado.json>");
if (!isLocalDatabase(url) && process.env.CONFIRMAR_PRODUCAO !== "SIM") {
  console.error("Base remota: defina CONFIRMAR_PRODUCAO=SIM para confirmar que quer importar para esta base.");
  process.exit(1);
}

const { registos } = JSON.parse(readFileSync(ficheiro, "utf8")) as { registos: Registo[] };
const sql = postgres(url, { ssl: sslFor(url), max: 1 });

try {
  const [ja] = await sql`SELECT id FROM inqueritos WHERE titulo = ${TITULO_INQUERITO_DELEGADOS}`;
  if (ja) {
    console.log(`O inquérito "${TITULO_INQUERITO_DELEGADOS}" já existe (id ${ja.id}); nada foi importado.`);
    process.exit(0);
  }
  const [admin] = await sql`SELECT id FROM utilizadores WHERE role = 'GAE_ADMIN' ORDER BY id LIMIT 1`;

  // 1) Faculdades e cursos
  const facId: Record<string, number> = {};
  for (const [sigla, nome] of Object.entries(FACULDADES)) {
    const [f] = await sql`SELECT id FROM faculdades WHERE sigla = ${sigla}`;
    facId[sigla] = f ? f.id : ((await criarFaculdade(sql, { nome, sigla })) as { id: number }).id;
  }
  const cursoId: Record<string, number> = {};
  for (const [nome, codigo] of Object.entries(CURSOS)) {
    const [c] = await sql`SELECT id FROM cursos WHERE codigo = ${codigo}`;
    if (c) {
      cursoId[nome] = c.id;
      continue;
    }
    const sigla = registos.find((r) => r.curso_norm === nome)?.fac_sigla;
    if (!sigla) continue;
    cursoId[nome] = ((await criarCurso(sql, { faculdadeId: facId[sigla], nome, codigo })) as { id: number }).id;
  }

  // 2) Turmas declaradas (só com ano e nº de estudantes conhecidos). Códigos de acesso ficam desativados.
  const grupos = agruparTurmas(registos.filter((r) => r.curso_norm).map((r) => ({ curso: r.curso_norm as string, ano: r.ano, est: r.est })));
  let turmasCriadas = 0;
  for (const g of grupos) {
    const periodo = registos.find((r) => r.curso_norm === g.curso && r.ano === g.ano && r.est === g.est)?.periodo === "TARDE" ? "TARDE" : "MANHA";
    const t = await criarTurma(sql, {
      cursoId: cursoId[g.curso], ano: g.ano, designacao: g.designacao as "A" | "B" | "C" | "D", periodo, semestre: "2026-S2",
      totalEstimado: Math.min(150, Math.max(5, g.est)),
    });
    if (t.ok) {
      await sql`UPDATE turmas SET codigo_ativo = FALSE WHERE id = ${t.id}`;
      turmasCriadas++;
    } else console.log("Turma não criada:", g.curso, g.ano, g.est, "-", t.erro);
  }

  // 3) Inquérito (modelo) e respostas
  const novo = await criarInquerito(sql, {
    titulo: TITULO_INQUERITO_DELEGADOS,
    descricao: "Inquérito do GAE aos delegados de turma sobre as necessidades dos estudantes.",
    introducao: INTRO_INQUERITO_DELEGADOS,
    publico: "DELEGADOS", ambito: "GERAL", origem: "MANUAL", perguntas: PERGUNTAS_INQUERITO_DELEGADOS,
  }, admin?.id ?? null);
  if (!novo.ok) throw new Error(novo.erro);
  const inq = (await obterInquerito(sql, novo.id))!;

  let avisos = 0;
  const lote = registos.map((r) => {
    const { itens, avisos: av } = itensDoRegisto(r, inq.perguntas);
    avisos += av.length;
    if (av.length) console.log(`Formulário ${r.n}:`, av.join("; "));
    return {
      faculdadeId: r.fac_sigla ? facId[r.fac_sigla] : null,
      cursoId: r.curso_norm ? (cursoId[r.curso_norm] ?? null) : null,
      ano: r.ano, estudantes: r.est, itens,
    };
  });
  const n = await importarRespostas(sql, inq.id, lote);
  await abrirInquerito(sql, inq.id);

  console.log(`Importação concluída: inquérito ${novo.referencia}, ${n} respostas, ${turmasCriadas} turmas declaradas criadas (códigos desativados), ${avisos} avisos.`);
} finally {
  await sql.end();
}
