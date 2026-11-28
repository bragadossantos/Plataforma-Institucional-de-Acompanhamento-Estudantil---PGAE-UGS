import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import type postgres from "postgres";
import { iniciarBd } from "./helpers/bd.ts";
import { criarCurso, criarFaculdade, criarTurma } from "../lib/estrutura-core.ts";
import {
  abrirInquerito, adicionarPergunta, alterarTipoPergunta, criarInquerito, encerrarInquerito, importarRespostas,
  inqueritosAplicaveis, jaRespondeu, obterInquerito, removerPergunta, resolverEntradaEstudante, respostasPorPeriodo,
  resultados, submeterResposta, type InqueritoCompleto,
} from "../lib/inqueritos-core.ts";

const PEPPER = "p".repeat(64);

describe("inquéritos", () => {
  let sql: postgres.Sql;
  let fechar: () => Promise<void>;
  let admin = 0;
  let facA = 0;
  let facB = 0;
  let turmaA = 0;
  let turmaB = 0;
  let codA = "";
  let codB = "";
  let inqId = 0;
  let ref = "";
  let inq: InqueritoCompleto;

  before(async () => {
    const bd = await iniciarBd();
    sql = bd.sql;
    fechar = bd.fechar;
    const mk = async (sigla: string) => {
      const f = (await criarFaculdade(sql, { nome: `Faculdade ${sigla}`, sigla })) as { id: number };
      const c = (await criarCurso(sql, { faculdadeId: f.id, nome: `Curso ${sigla}`, codigo: `C${sigla}` })) as { id: number };
      const t = await criarTurma(sql, { cursoId: c.id, ano: 2, designacao: "A", periodo: "MANHA", semestre: "2026-S2", totalEstimado: 30 });
      if (!t.ok) throw new Error(t.erro);
      return { f: f.id, t: t.id, cod: t.extra! };
    };
    const a = await mk("A");
    const b = await mk("B");
    facA = a.f; facB = b.f; turmaA = a.t; turmaB = b.t; codA = a.cod; codB = b.cod;
    const [u] = await sql`INSERT INTO utilizadores (nome_completo, identificador, password_hash, role) VALUES ('Admin', 'adm', 'x', 'GAE_ADMIN') RETURNING id`;
    admin = u.id;
  });
  after(async () => fechar());

  it("cria inquérito com perguntas, opções e referência única; exige 2 opções nas perguntas de escolha", async () => {
    const mau = await criarInquerito(sql, { titulo: "X", publico: "ESTUDANTES", perguntas: [{ tipo: "UNICA", texto: "Pergunta?", opcoes: ["só uma"] }] }, admin);
    assert.equal(mau.ok, false);
    const r = await criarInquerito(sql, {
      titulo: "Serviços do GAE", descricao: "Conhecimento dos serviços", publico: "ESTUDANTES", ambito: "FACULDADE", faculdadeId: facA,
      perguntas: [
        { tipo: "UNICA", texto: "Conhece o GAE?", opcoes: ["Sim", "Não"], obrigatoria: true },
        { tipo: "MULTIPLA", texto: "Que serviços usa?", opcoes: ["A", "B", "C"], maxOpcoes: 2, permiteOutra: true },
        { tipo: "TEXTO", texto: "Sugestões?" },
      ],
    }, admin);
    assert.equal(r.ok, true);
    if (!r.ok) return;
    assert.match(r.referencia, /^INQ-[2-9A-HJKMNP-Z]{4}$/);
    inqId = r.id;
    ref = r.referencia;
    inq = (await obterInquerito(sql, inqId))!;
    assert.equal(inq.perguntas.length, 3);
    assert.equal(inq.perguntas[1].opcoes.length, 3);
    assert.equal(inq.estado, "RASCUNHO");
  });

  it("edição só em rascunho; abrir exige perguntas; depois de aberto não se altera", async () => {
    const vazio = (await criarInquerito(sql, { titulo: "Vazio", publico: "DELEGADOS" }, admin)) as { id: number };
    assert.equal((await abrirInquerito(sql, vazio.id)).ok, false);
    assert.equal((await adicionarPergunta(sql, vazio.id, { tipo: "TEXTO", texto: "Olá?" })).ok, true);
    assert.equal((await adicionarPergunta(sql, vazio.id, { tipo: "UNICA", texto: "Escolha", opcoes: ["a"] })).ok, false);
    const [p] = await sql`SELECT id FROM inquerito_perguntas WHERE inquerito_id = ${vazio.id}`;
    assert.equal((await removerPergunta(sql, p.id)).ok, true);
    assert.equal((await abrirInquerito(sql, vazio.id)).ok, false);

    const mult = inq.perguntas[1];
    assert.equal((await alterarTipoPergunta(sql, mult.id, "UNICA", null)).ok, true);
    assert.equal((await alterarTipoPergunta(sql, mult.id, "MULTIPLA", 2)).ok, true);
    assert.equal((await alterarTipoPergunta(sql, inq.perguntas[2].id, "UNICA", null)).ok, false); // texto

    assert.equal((await abrirInquerito(sql, inqId)).ok, true);
    assert.equal((await adicionarPergunta(sql, inqId, { tipo: "TEXTO", texto: "Tarde demais?" })).ok, false);
    assert.equal((await removerPergunta(sql, mult.id)).ok, false);
  });

  it("estudante entra com referência + código da turma e só na faculdade do inquérito", async () => {
    assert.deepEqual(await resolverEntradaEstudante(sql, ref.toLowerCase(), codA), { inqueritoId: inqId, turmaId: turmaA });
    assert.equal(await resolverEntradaEstudante(sql, ref, codB), null); // turma de outra faculdade
    assert.equal(await resolverEntradaEstudante(sql, "INQ-ZZZZ", codA), null);
    assert.equal(await resolverEntradaEstudante(sql, "'; DROP TABLE x;--", codA), null);
    assert.equal((await inqueritosAplicaveis(sql, turmaA, "ESTUDANTES")).length, 1);
    assert.equal((await inqueritosAplicaveis(sql, turmaB, "ESTUDANTES")).length, 0);
    assert.equal((await inqueritosAplicaveis(sql, turmaA, "DELEGADOS")).length, 0);
  });

  const [pU, pM, pT] = [0, 1, 2];
  const resp = (u: number, m: number[], t: string | null = null, outra: string | null = null) => ({
    [inq.perguntas[pU].id]: { opcoes: [inq.perguntas[pU].opcoes[u].id] },
    [inq.perguntas[pM].id]: { opcoes: m.map((i) => inq.perguntas[pM].opcoes[i].id), outra },
    [inq.perguntas[pT].id]: { texto: t },
  });

  it("valida regras: obrigatória, escolha única, limite de opções e opções de outra pergunta", async () => {
    const q = (r: Record<number, object>) => submeterResposta(sql, inqId, { chave: "E:X1", turmaId: turmaA }, r, PEPPER);
    assert.equal((await q({})).ok, false);
    assert.equal((await q({ [inq.perguntas[pU].id]: { opcoes: [inq.perguntas[pU].opcoes[0].id, inq.perguntas[pU].opcoes[1].id] } })).ok, false);
    assert.equal((await q(resp(0, [0, 1, 2]))).ok, false); // máx. 2
    assert.equal((await q(resp(0, [0, 1], null, "extra"))).ok, false); // 2 + outra = 3
    assert.equal((await q({ [inq.perguntas[pU].id]: { opcoes: [inq.perguntas[pM].opcoes[0].id] } })).ok, false);
    const [{ n }] = await sql`SELECT COUNT(*)::int AS n FROM inquerito_respostas`;
    assert.equal(n, 0);
  });

  it("grava a resposta sem identificar o estudante e bloqueia repetição (mesmo com outra grafia)", async () => {
    const ok = await submeterResposta(sql, inqId, { chave: "E:UGS2024001", turmaId: turmaA }, resp(0, [0], "<b>Mais horários</b>", "Outro serviço"), PEPPER);
    assert.equal(ok.ok, true);
    assert.equal(await jaRespondeu(sql, inqId, "E:UGS2024001", PEPPER), true);
    const dup = await submeterResposta(sql, inqId, { chave: "E:UGS2024001", turmaId: turmaA }, resp(1, [1]), PEPPER);
    assert.equal(dup.ok, false);
    const [r] = await sql`SELECT * FROM inquerito_respostas`;
    assert.deepEqual(Object.keys(r).sort(), ["ano_curricular", "curso_id", "data_registo", "estudantes_estimados", "faculdade_id", "id", "inquerito_id", "origem", "turma_id"]);
    const texto = JSON.stringify(await sql`SELECT * FROM inquerito_itens`) + JSON.stringify(r);
    assert.ok(!texto.includes("UGS2024001") && !texto.includes("<b>"));
    const [{ n }] = await sql`SELECT COUNT(*)::int AS n FROM inquerito_controlo`;
    assert.equal(n, 1);
  });

  it("textos livres de estudantes ficam ocultos com menos de 5 respostas e aparecem a partir de 5", async () => {
    let r = await resultados(sql, inqId);
    assert.equal(r!.totalRespostas, 1);
    assert.equal(r!.perguntas[pT].textosOcultos, true);
    assert.deepEqual(r!.perguntas[pT].textos, []);
    assert.deepEqual(r!.perguntas[pM].outras, []);
    for (let i = 2; i <= 5; i++) {
      assert.equal((await submeterResposta(sql, inqId, { chave: `E:ALUNO${i}`, turmaId: turmaA }, resp(i % 2, [i % 3], `Sugestão ${i}`), PEPPER)).ok, true);
    }
    r = await resultados(sql, inqId);
    assert.equal(r!.totalRespostas, 5);
    assert.equal(r!.perguntas[pT].textosOcultos, false);
    assert.equal(r!.perguntas[pT].textos.length, 5);
    assert.ok(r!.perguntas[pT].textos.includes("Mais horários"));
  });

  it("contagens por opção e percentagens", async () => {
    const r = await resultados(sql, inqId);
    const u = r!.perguntas[pU];
    assert.equal(u.respondentes, 5);
    assert.equal(u.opcoes.reduce((s, o) => s + o.total, 0), 5);
    assert.ok(Math.abs(u.opcoes.reduce((s, o) => s + o.pct, 0) - 100) < 1e-9);
  });

  it("filtra por faculdade e por data; períodos por semana e por mês", async () => {
    assert.equal((await resultados(sql, inqId, { faculdadeId: facB }))!.totalRespostas, 0);
    assert.equal((await resultados(sql, inqId, { faculdadeId: facA }))!.totalRespostas, 5);
    assert.equal((await resultados(sql, inqId, { de: "2999-01-01" }))!.totalRespostas, 0);
    await sql`UPDATE inquerito_respostas SET data_registo = '2026-10-15' WHERE id IN (SELECT id FROM inquerito_respostas LIMIT 2)`;
    const sem = await respostasPorPeriodo(sql, inqId, "semana");
    assert.equal(sem.reduce((s, x) => s + x.total, 0), 5);
    assert.ok(sem.length >= 2);
    const mes = await respostasPorPeriodo(sql, inqId, "mes");
    assert.ok(mes.some((x) => x.periodo === "2026-10-01" && x.total === 2));
  });

  it("encerrado, deixa de aceitar respostas", async () => {
    assert.equal((await encerrarInquerito(sql, inqId)).ok, true);
    assert.equal((await submeterResposta(sql, inqId, { chave: "E:NOVO", turmaId: turmaA }, resp(0, [0]), PEPPER)).ok, false);
    assert.equal(await resolverEntradaEstudante(sql, ref, codA), null);
  });

  it("inquérito de delegados: textos sempre visíveis e importação de respostas em papel", async () => {
    const d = (await criarInquerito(sql, {
      titulo: "Delegados", publico: "DELEGADOS",
      perguntas: [{ tipo: "UNICA", texto: "Participa?", opcoes: ["Sim", "Não"] }, { tipo: "TEXTO", texto: "Ideia?" }],
    }, admin)) as { id: number };
    await abrirInquerito(sql, d.id);
    const full = (await obterInquerito(sql, d.id))!;
    const n = await importarRespostas(sql, d.id, [
      { faculdadeId: facA, cursoId: null, ano: 2, estudantes: 40, itens: [{ perguntaId: full.perguntas[0].id, opcaoId: full.perguntas[0].opcoes[0].id, texto: null }, { perguntaId: full.perguntas[1].id, opcaoId: null, texto: "Feira de emprego" }] },
    ]);
    assert.equal(n, 1);
    const r = (await resultados(sql, d.id))!;
    assert.equal(r.totalRespostas, 1);
    assert.equal(r.perguntas[1].textosOcultos, false);
    assert.deepEqual(r.perguntas[1].textos, ["Feira de emprego"]);
    const [x] = await sql`SELECT origem FROM inquerito_respostas WHERE inquerito_id = ${d.id}`;
    assert.equal(x.origem, "IMPORTADO");
  });
});
