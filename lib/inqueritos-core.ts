// Motor de inquéritos, sem dependências do Next.js (testável contra um Postgres real).
import { createHmac } from "node:crypto";
import type { Sql } from "postgres";
import type { PerguntaLida } from "./pdf-inquerito.ts";
import { gerarReferencia } from "./referencia.ts";

export type Publico = "ESTUDANTES" | "DELEGADOS";
export type Tipo = "UNICA" | "MULTIPLA" | "TEXTO";
export type Res<T = object> = ({ ok: true } & T) | { ok: false; erro: string };

/** Abaixo deste nº de respostas, textos livres de estudantes não são mostrados (anonimato). */
export const K_TEXTOS = 5;

export type NovaPergunta = {
  secao?: string | null;
  tipo: Tipo;
  texto: string;
  opcoes?: string[];
  maxOpcoes?: number | null;
  permiteOutra?: boolean;
  obrigatoria?: boolean;
};

export type InqueritoCompleto = {
  id: number;
  titulo: string;
  descricao: string | null;
  introducao: string | null;
  publico: Publico;
  ambito: "GERAL" | "FACULDADE";
  faculdadeId: number | null;
  referencia: string;
  estado: "RASCUNHO" | "ATIVO" | "ENCERRADO";
  perguntas: {
    id: number;
    ordem: number;
    secao: string | null;
    tipo: Tipo;
    texto: string;
    maxOpcoes: number | null;
    permiteOutra: boolean;
    obrigatoria: boolean;
    opcoes: { id: number; ordem: number; texto: string }[];
  }[];
};

const limpa = (s: string, max: number) => s.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim().slice(0, max);
const limpaLonga = (s: string, max: number) => s.replace(/<[^>]*>/g, "").trim().slice(0, max);

export function perguntaDeLida(p: PerguntaLida): NovaPergunta {
  return { secao: p.secao, tipo: p.tipo, texto: p.texto, opcoes: p.opcoes, maxOpcoes: p.maxOpcoes, permiteOutra: p.permiteOutra };
}

async function inserirPerguntas(sql: Sql, inqueritoId: number, perguntas: NovaPergunta[], ordemInicial: number) {
  let ordem = ordemInicial;
  for (const p of perguntas) {
    ordem += 1;
    const [r] = await sql`
      INSERT INTO inquerito_perguntas (inquerito_id, ordem, secao, tipo, texto, max_opcoes, permite_outra, obrigatoria)
      VALUES (${inqueritoId}, ${ordem}, ${p.secao ?? null}, ${p.tipo}, ${limpa(p.texto, 600)},
              ${p.tipo === "MULTIPLA" ? (p.maxOpcoes ?? null) : null}, ${p.tipo === "TEXTO" ? false : Boolean(p.permiteOutra)},
              ${Boolean(p.obrigatoria)})
      RETURNING id`;
    if (p.tipo !== "TEXTO") {
      let o = 0;
      for (const t of p.opcoes ?? []) {
        o += 1;
        await sql`INSERT INTO inquerito_opcoes (pergunta_id, ordem, texto) VALUES (${r.id}, ${o}, ${limpa(t, 300)})`;
      }
    }
  }
}

export async function criarInquerito(
  sql: Sql,
  d: {
    titulo: string;
    descricao?: string | null;
    introducao?: string | null;
    publico: Publico;
    ambito?: "GERAL" | "FACULDADE";
    faculdadeId?: number | null;
    origem?: "MANUAL" | "PDF";
    perguntas?: NovaPergunta[];
  },
  criadoPor: number | null,
): Promise<Res<{ id: number; referencia: string }>> {
  const ambito = d.ambito ?? "GERAL";
  const faculdadeId = ambito === "FACULDADE" ? (d.faculdadeId ?? null) : null;
  if (ambito === "FACULDADE") {
    if (faculdadeId === null) return { ok: false, erro: "Escolha a faculdade deste inquérito." };
    const [f] = await sql`SELECT 1 FROM faculdades WHERE id = ${faculdadeId} AND ativa`;
    if (!f) return { ok: false, erro: "Faculdade inválida ou inativa." };
  }
  for (const p of d.perguntas ?? []) {
    if (p.tipo !== "TEXTO" && (p.opcoes ?? []).length < 2) {
      return { ok: false, erro: `A pergunta "${p.texto.slice(0, 40)}" precisa de pelo menos 2 opções.` };
    }
  }
  for (let i = 0; i < 6; i++) {
    const referencia = gerarReferencia("INQ");
    try {
      const id = await sql.begin(async (tx) => {
        const [r] = await tx`
          INSERT INTO inqueritos (titulo, descricao, introducao, publico, ambito, faculdade_id, referencia, origem, criado_por)
          VALUES (${limpa(d.titulo, 150)}, ${d.descricao ? limpaLonga(d.descricao, 1000) : null},
                  ${d.introducao ? limpaLonga(d.introducao, 1500) : null}, ${d.publico}, ${ambito}, ${faculdadeId},
                  ${referencia}, ${d.origem ?? "MANUAL"}, ${criadoPor})
          RETURNING id`;
        await inserirPerguntas(tx as unknown as Sql, r.id, d.perguntas ?? [], 0);
        return r.id as number;
      });
      return { ok: true, id, referencia };
    } catch (e) {
      if ((e as { code?: string }).code !== "23505") throw e;
    }
  }
  return { ok: false, erro: "Não foi possível gerar uma referência única. Tente novamente." };
}

export async function obterInquerito(sql: Sql, id: number): Promise<InqueritoCompleto | null> {
  const [i] = await sql`SELECT * FROM inqueritos WHERE id = ${id}`;
  if (!i) return null;
  const ps = await sql`SELECT * FROM inquerito_perguntas WHERE inquerito_id = ${id} ORDER BY ordem`;
  const os = await sql`
    SELECT o.* FROM inquerito_opcoes o JOIN inquerito_perguntas p ON p.id = o.pergunta_id
    WHERE p.inquerito_id = ${id} ORDER BY o.pergunta_id, o.ordem`;
  return {
    id: i.id, titulo: i.titulo, descricao: i.descricao, introducao: i.introducao, publico: i.publico,
    ambito: i.ambito, faculdadeId: i.faculdade_id, referencia: i.referencia, estado: i.estado,
    perguntas: ps.map((p) => ({
      id: p.id, ordem: p.ordem, secao: p.secao, tipo: p.tipo, texto: p.texto, maxOpcoes: p.max_opcoes,
      permiteOutra: p.permite_outra, obrigatoria: p.obrigatoria,
      opcoes: os.filter((o) => o.pergunta_id === p.id).map((o) => ({ id: o.id, ordem: o.ordem, texto: o.texto })),
    })),
  };
}

async function emRascunho(sql: Sql, id: number): Promise<Res> {
  const [i] = await sql`SELECT estado FROM inqueritos WHERE id = ${id}`;
  if (!i) return { ok: false, erro: "Inquérito não encontrado." };
  if (i.estado !== "RASCUNHO") return { ok: false, erro: "Só se edita um inquérito em rascunho." };
  return { ok: true };
}

export async function adicionarPergunta(sql: Sql, inqueritoId: number, p: NovaPergunta): Promise<Res> {
  const e = await emRascunho(sql, inqueritoId);
  if (!e.ok) return e;
  if (p.tipo !== "TEXTO" && (p.opcoes ?? []).length < 2) return { ok: false, erro: "Indique pelo menos 2 opções." };
  if (!limpa(p.texto, 600)) return { ok: false, erro: "Escreva a pergunta." };
  const [{ m }] = await sql`SELECT COALESCE(MAX(ordem), 0)::int AS m FROM inquerito_perguntas WHERE inquerito_id = ${inqueritoId}`;
  await inserirPerguntas(sql, inqueritoId, [p], m);
  return { ok: true };
}

export async function removerPergunta(sql: Sql, perguntaId: number): Promise<Res> {
  const [p] = await sql`SELECT inquerito_id FROM inquerito_perguntas WHERE id = ${perguntaId}`;
  if (!p) return { ok: false, erro: "Pergunta não encontrada." };
  const e = await emRascunho(sql, p.inquerito_id);
  if (!e.ok) return e;
  await sql`DELETE FROM inquerito_perguntas WHERE id = ${perguntaId}`;
  return { ok: true };
}

export async function alterarTipoPergunta(sql: Sql, perguntaId: number, tipo: "UNICA" | "MULTIPLA", maxOpcoes: number | null): Promise<Res> {
  const [p] = await sql`SELECT inquerito_id, tipo FROM inquerito_perguntas WHERE id = ${perguntaId}`;
  if (!p) return { ok: false, erro: "Pergunta não encontrada." };
  if (p.tipo === "TEXTO") return { ok: false, erro: "Uma pergunta de texto não tem opções." };
  const e = await emRascunho(sql, p.inquerito_id);
  if (!e.ok) return e;
  await sql`UPDATE inquerito_perguntas SET tipo = ${tipo}, max_opcoes = ${tipo === "MULTIPLA" ? maxOpcoes : null} WHERE id = ${perguntaId}`;
  return { ok: true };
}

export async function abrirInquerito(sql: Sql, id: number): Promise<Res> {
  const e = await emRascunho(sql, id);
  if (!e.ok) return e;
  const [{ n }] = await sql`SELECT COUNT(*)::int AS n FROM inquerito_perguntas WHERE inquerito_id = ${id}`;
  if (n === 0) return { ok: false, erro: "Acrescente pelo menos uma pergunta antes de abrir." };
  await sql`UPDATE inqueritos SET estado = 'ATIVO' WHERE id = ${id}`;
  return { ok: true };
}

export async function encerrarInquerito(sql: Sql, id: number): Promise<Res> {
  const [r] = await sql`UPDATE inqueritos SET estado = 'ENCERRADO' WHERE id = ${id} AND estado = 'ATIVO' RETURNING id`;
  return r ? { ok: true } : { ok: false, erro: "Só se encerra um inquérito ativo." };
}

// ---------------------------------------------------------------------------------------- acesso

/** Inquéritos ativos que se aplicam a uma turma (geral ou da faculdade do curso). */
export async function inqueritosAplicaveis(sql: Sql, turmaId: number, publico: Publico) {
  return sql<{ id: number; titulo: string; referencia: string; descricao: string | null }[]>`
    SELECT i.id, i.titulo, i.referencia, i.descricao
    FROM inqueritos i, turmas t JOIN cursos cu ON cu.id = t.curso_id
    WHERE t.id = ${turmaId} AND i.estado = 'ATIVO' AND i.publico = ${publico}
      AND (i.ambito = 'GERAL' OR i.faculdade_id = cu.faculdade_id)
    ORDER BY i.id DESC`;
}

/** Referência + código da turma → inquérito de ESTUDANTES ativo que se aplica à turma. */
export async function resolverEntradaEstudante(
  sql: Sql,
  referencia: string,
  codigoTurma: string,
): Promise<{ inqueritoId: number; turmaId: number } | null> {
  const ref = referencia.trim().toUpperCase();
  const cod = codigoTurma.trim().toUpperCase();
  if (!/^[A-Z0-9-]{4,16}$/.test(ref) || !/^[A-Z0-9-]{4,16}$/.test(cod)) return null;
  const [r] = await sql`
    SELECT i.id AS inquerito_id, t.id AS turma_id
    FROM inqueritos i, turmas t JOIN cursos cu ON cu.id = t.curso_id
    WHERE i.referencia = ${ref} AND i.estado = 'ATIVO' AND i.publico = 'ESTUDANTES'
      AND t.codigo_acesso = ${cod} AND t.codigo_ativo
      AND (i.ambito = 'GERAL' OR i.faculdade_id = cu.faculdade_id)`;
  return r ? { inqueritoId: r.inquerito_id, turmaId: r.turma_id } : null;
}

export function nullifierInquerito(pepper: string, chave: string, inqueritoId: number): string {
  if (pepper.length < 32) throw new Error("VOTE_PEPPER em falta ou demasiado curto (mínimo 32 caracteres).");
  return createHmac("sha256", pepper).update(`INQ|${chave}|${inqueritoId}`).digest("hex");
}

export async function jaRespondeu(sql: Sql, inqueritoId: number, chave: string, pepper: string): Promise<boolean> {
  const [r] = await sql`SELECT 1 FROM inquerito_controlo WHERE inquerito_id = ${inqueritoId} AND nullifier_hash = ${nullifierInquerito(pepper, chave, inqueritoId)}`;
  return Boolean(r);
}

// ---------------------------------------------------------------------------------------- respostas

export type RespostaPergunta = { opcoes?: number[]; outra?: string | null; texto?: string | null };

export type Respondente = {
  /** estudante normalizado ("E:<id>") ou delegado ("U:<id utilizador>"): só serve para a unicidade */
  chave: string;
  turmaId: number;
};

class Duplicado extends Error {}

/** Grava a resposta numa transação: valida regras das perguntas, regista o controlo de unicidade e os itens. */
export async function submeterResposta(
  sql: Sql,
  inqueritoId: number,
  quem: Respondente,
  respostas: Record<number, RespostaPergunta>,
  pepper: string,
): Promise<Res> {
  const inq = await obterInquerito(sql, inqueritoId);
  if (!inq || inq.estado !== "ATIVO") return { ok: false, erro: "Este inquérito não está aberto." };

  const [turma] = await sql`
    SELECT t.id, t.curso_id, t.ano_curricular, t.total_estimado_alunos, cu.faculdade_id
    FROM turmas t JOIN cursos cu ON cu.id = t.curso_id WHERE t.id = ${quem.turmaId}`;
  if (!turma) return { ok: false, erro: "Turma inválida." };
  if (inq.ambito === "FACULDADE" && inq.faculdadeId !== turma.faculdade_id) {
    return { ok: false, erro: "Este inquérito não se aplica à sua turma." };
  }

  const itens: { perguntaId: number; opcaoId: number | null; texto: string | null }[] = [];
  for (const p of inq.perguntas) {
    const r = respostas[p.id] ?? {};
    if (p.tipo === "TEXTO") {
      const t = r.texto ? limpaLonga(r.texto, 2000) : "";
      if (t) itens.push({ perguntaId: p.id, opcaoId: null, texto: t });
      else if (p.obrigatoria) return { ok: false, erro: `Responda à pergunta: ${p.texto.slice(0, 60)}` };
      continue;
    }
    const validas = new Set(p.opcoes.map((o) => o.id));
    const escolhidas = [...new Set(r.opcoes ?? [])];
    if (!escolhidas.every((id) => validas.has(id))) return { ok: false, erro: "Opção inválida." };
    const outra = p.permiteOutra && r.outra ? limpa(r.outra, 300) : "";
    const total = escolhidas.length + (outra ? 1 : 0);
    if (p.tipo === "UNICA" && total > 1) return { ok: false, erro: `Escolha só uma opção: ${p.texto.slice(0, 60)}` };
    if (p.tipo === "MULTIPLA" && p.maxOpcoes !== null && total > p.maxOpcoes) {
      return { ok: false, erro: `Escolha no máximo ${p.maxOpcoes} opções: ${p.texto.slice(0, 60)}` };
    }
    if (total === 0 && p.obrigatoria) return { ok: false, erro: `Responda à pergunta: ${p.texto.slice(0, 60)}` };
    for (const id of escolhidas) itens.push({ perguntaId: p.id, opcaoId: id, texto: null });
    if (outra) itens.push({ perguntaId: p.id, opcaoId: null, texto: outra });
  }
  if (itens.length === 0) return { ok: false, erro: "Responda a pelo menos uma pergunta." };

  try {
    await sql.begin(async (tx) => {
      const [c] = await tx`
        INSERT INTO inquerito_controlo (inquerito_id, nullifier_hash)
        VALUES (${inqueritoId}, ${nullifierInquerito(pepper, quem.chave, inqueritoId)})
        ON CONFLICT DO NOTHING RETURNING nullifier_hash`;
      if (!c) throw new Duplicado();
      const [r] = await tx`
        INSERT INTO inquerito_respostas (inquerito_id, faculdade_id, curso_id, turma_id, ano_curricular, estudantes_estimados)
        VALUES (${inqueritoId}, ${turma.faculdade_id}, ${turma.curso_id}, ${turma.id}, ${turma.ano_curricular}, ${turma.total_estimado_alunos})
        RETURNING id`;
      for (const it of itens) {
        await tx`INSERT INTO inquerito_itens (resposta_id, pergunta_id, opcao_id, texto) VALUES (${r.id}, ${it.perguntaId}, ${it.opcaoId}, ${it.texto})`;
      }
    });
  } catch (e) {
    if (e instanceof Duplicado) return { ok: false, erro: "Já respondeste a este inquérito." };
    throw e;
  }
  return { ok: true };
}

/** Importa respostas já recolhidas noutro suporte (ex.: formulários em papel). Sem controlo de unicidade. */
export async function importarRespostas(
  sql: Sql,
  inqueritoId: number,
  registos: {
    faculdadeId: number | null;
    cursoId: number | null;
    ano: number | null;
    estudantes: number | null;
    itens: { perguntaId: number; opcaoId: number | null; texto: string | null }[];
  }[],
): Promise<number> {
  await sql.begin(async (tx) => {
    for (const r of registos) {
      const [x] = await tx`
        INSERT INTO inquerito_respostas (inquerito_id, faculdade_id, curso_id, ano_curricular, estudantes_estimados, origem)
        VALUES (${inqueritoId}, ${r.faculdadeId}, ${r.cursoId}, ${r.ano}, ${r.estudantes}, 'IMPORTADO') RETURNING id`;
      for (const it of r.itens) {
        await tx`INSERT INTO inquerito_itens (resposta_id, pergunta_id, opcao_id, texto) VALUES (${x.id}, ${it.perguntaId}, ${it.opcaoId}, ${it.texto})`;
      }
    }
  });
  return registos.length;
}

// ---------------------------------------------------------------------------------------- resultados

export type FiltrosResultados = { faculdadeId?: number | null; de?: string | null; ate?: string | null };

function filtroResp(sql: Sql, f: FiltrosResultados) {
  return sql`
    ${f.faculdadeId ? sql`AND r.faculdade_id = ${f.faculdadeId}` : sql``}
    ${f.de ? sql`AND r.data_registo >= ${f.de}::date` : sql``}
    ${f.ate ? sql`AND r.data_registo <= ${f.ate}::date` : sql``}`;
}

export type ResultadoPergunta = {
  perguntaId: number;
  ordem: number;
  secao: string | null;
  tipo: Tipo;
  texto: string;
  respondentes: number;
  opcoes: { id: number; texto: string; total: number; pct: number }[];
  outras: string[];
  textos: string[];
  textosOcultos: boolean;
};

export async function resultados(sql: Sql, inqueritoId: number, f: FiltrosResultados = {}) {
  const inq = await obterInquerito(sql, inqueritoId);
  if (!inq) return null;
  const [{ total }] = await sql`
    SELECT COUNT(*)::int AS total FROM inquerito_respostas r WHERE r.inquerito_id = ${inqueritoId} ${filtroResp(sql, f)}`;
  const contagens = await sql`
    SELECT i.pergunta_id, i.opcao_id, COUNT(*)::int AS n
    FROM inquerito_itens i JOIN inquerito_respostas r ON r.id = i.resposta_id
    WHERE r.inquerito_id = ${inqueritoId} AND i.opcao_id IS NOT NULL ${filtroResp(sql, f)}
    GROUP BY i.pergunta_id, i.opcao_id`;
  const resp = await sql`
    SELECT i.pergunta_id, COUNT(DISTINCT i.resposta_id)::int AS n
    FROM inquerito_itens i JOIN inquerito_respostas r ON r.id = i.resposta_id
    WHERE r.inquerito_id = ${inqueritoId} ${filtroResp(sql, f)} GROUP BY i.pergunta_id`;
  // Textos livres de estudantes só com amostra suficiente (anonimato); de delegados mostram-se sempre.
  const textosOcultos = inq.publico === "ESTUDANTES" && total < K_TEXTOS;
  const textosRows = textosOcultos
    ? []
    : await sql`
        SELECT i.pergunta_id, i.opcao_id, i.texto
        FROM inquerito_itens i JOIN inquerito_respostas r ON r.id = i.resposta_id
        WHERE r.inquerito_id = ${inqueritoId} AND i.texto IS NOT NULL ${filtroResp(sql, f)}
        ORDER BY i.id`;

  const perguntas: ResultadoPergunta[] = inq.perguntas.map((p) => {
    const respondentes = resp.find((x) => x.pergunta_id === p.id)?.n ?? 0;
    const opcoes = p.opcoes.map((o) => {
      const n = contagens.find((c) => c.pergunta_id === p.id && c.opcao_id === o.id)?.n ?? 0;
      return { id: o.id, texto: o.texto, total: n, pct: respondentes ? (n / respondentes) * 100 : 0 };
    });
    const mine = textosRows.filter((t) => t.pergunta_id === p.id);
    return {
      perguntaId: p.id, ordem: p.ordem, secao: p.secao, tipo: p.tipo, texto: p.texto, respondentes, opcoes,
      outras: mine.filter((t) => p.tipo !== "TEXTO").map((t) => t.texto as string),
      textos: mine.filter((t) => p.tipo === "TEXTO").map((t) => t.texto as string),
      textosOcultos: textosOcultos && p.tipo === "TEXTO",
    };
  });
  return { inquerito: inq, totalRespostas: total, perguntas };
}

/** Respostas por semana (segunda-feira) ou por mês, para os relatórios periódicos. */
export async function respostasPorPeriodo(sql: Sql, inqueritoId: number, granularidade: "semana" | "mes", f: FiltrosResultados = {}) {
  const unidade = granularidade === "semana" ? "week" : "month";
  return sql<{ periodo: string; total: number; online: number; importado: number }[]>`
    SELECT to_char(date_trunc(${unidade}, r.data_registo), 'YYYY-MM-DD') AS periodo,
           COUNT(*)::int AS total,
           COUNT(*) FILTER (WHERE r.origem = 'ONLINE')::int AS online,
           COUNT(*) FILTER (WHERE r.origem = 'IMPORTADO')::int AS importado
    FROM inquerito_respostas r
    WHERE r.inquerito_id = ${inqueritoId} ${filtroResp(sql, f)}
    GROUP BY 1 ORDER BY 1`;
}

/**
 * Vista geral de um inquérito para os relatórios: o que foi, a quem se dirigiu, quando decorreu e quem participou
 * (faculdades e cursos), ao lado dos totais da estrutura. Só agregados.
 */
export async function visaoInquerito(sql: Sql, inqueritoId: number, f: FiltrosResultados = {}) {
  const inq = await obterInquerito(sql, inqueritoId);
  if (!inq) return null;
  const [meta] = await sql`
    SELECT i.criado_em, i.origem, fa.sigla AS fac_sigla, fa.nome AS fac_nome
    FROM inqueritos i LEFT JOIN faculdades fa ON fa.id = i.faculdade_id WHERE i.id = ${inqueritoId}`;
  const porFaculdade = await sql<{ sigla: string; nome: string; respostas: number }[]>`
    SELECT fa.sigla, fa.nome, COUNT(*)::int AS respostas
    FROM inquerito_respostas r JOIN faculdades fa ON fa.id = r.faculdade_id
    WHERE r.inquerito_id = ${inqueritoId} ${filtroResp(sql, f)} GROUP BY fa.sigla, fa.nome ORDER BY 3 DESC, 1`;
  const porCurso = await sql<{ codigo: string; nome: string; sigla: string; respostas: number }[]>`
    SELECT c.codigo, c.nome, fa.sigla, COUNT(*)::int AS respostas
    FROM inquerito_respostas r JOIN cursos c ON c.id = r.curso_id JOIN faculdades fa ON fa.id = c.faculdade_id
    WHERE r.inquerito_id = ${inqueritoId} ${filtroResp(sql, f)} GROUP BY c.codigo, c.nome, fa.sigla ORDER BY 4 DESC, 1`;
  const [per] = await sql`
    SELECT to_char(MIN(r.data_registo), 'YYYY-MM-DD') AS primeira, to_char(MAX(r.data_registo), 'YYYY-MM-DD') AS ultima,
           COUNT(*)::int AS total, COUNT(*) FILTER (WHERE r.origem = 'IMPORTADO')::int AS papel,
           COUNT(DISTINCT r.turma_id)::int AS turmas_ligadas
    FROM inquerito_respostas r WHERE r.inquerito_id = ${inqueritoId} ${filtroResp(sql, f)}`;
  const [est] = await sql`
    SELECT (SELECT COUNT(*)::int FROM faculdades) AS faculdades, (SELECT COUNT(*)::int FROM cursos WHERE ativo) AS cursos,
           (SELECT COUNT(*)::int FROM turmas) AS turmas, (SELECT COALESCE(SUM(total_estimado_alunos), 0)::int FROM turmas) AS estudantes`;
  const temas: string[] = [];
  for (const p of inq.perguntas) if (p.secao && !temas.includes(p.secao)) temas.push(p.secao);
  return {
    titulo: inq.titulo, referencia: inq.referencia, descricao: inq.descricao, introducao: inq.introducao, publico: inq.publico,
    ambito: inq.ambito, faculdadeAlvo: meta.fac_sigla ? `${meta.fac_sigla} (${meta.fac_nome})` : null, estado: inq.estado,
    criadoEm: new Date(meta.criado_em).toLocaleDateString("pt-AO", { timeZone: "Africa/Luanda" }),
    origem: meta.origem as "MANUAL" | "PDF",
    primeiraResposta: (per.primeira as string | null) ?? null, ultimaResposta: (per.ultima as string | null) ?? null,
    respostas: per.total as number, respostasPapel: per.papel as number, perguntas: inq.perguntas.length, temas,
    faculdades: porFaculdade, cursos: porCurso,
    estrutura: { faculdades: est.faculdades as number, cursos: est.cursos as number, turmas: est.turmas as number, estudantesAprox: est.estudantes as number },
  };
}
export type VisaoInquerito = NonNullable<Awaited<ReturnType<typeof visaoInquerito>>>;
