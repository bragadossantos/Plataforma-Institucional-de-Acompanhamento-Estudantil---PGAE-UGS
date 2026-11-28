import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import type postgres from "postgres";
import { iniciarBd } from "./helpers/bd.ts";
import { associarDocente, criarCurso, criarDocente, criarFaculdade, criarTurma } from "../lib/estrutura-core.ts";
import { criarInquerito, importarRespostas, obterInquerito, resultados } from "../lib/inqueritos-core.ts";
import { agruparTurmas, itensDoRegisto, type RegistoPapel } from "../lib/importar-delegados.ts";
import { criarUtilizador } from "../lib/utilizadores-core.ts";
import { visaoGeral } from "../lib/base-core.ts";
import { PERGUNTAS_INQUERITO_DELEGADOS } from "../lib/templates-inquerito.ts";

const registo = (r: Partial<RegistoPapel>): RegistoPapel => ({
  q5: [], q5o: null, q6: [], q6o: null, q7: null, q8: null, q9: null, q10: null, q11: null, q12: null, ...r,
});

describe("correspondência folha em papel → perguntas", () => {
  let sql: postgres.Sql;
  let fechar: () => Promise<void>;
  let perguntas: Awaited<ReturnType<typeof obterInquerito>>;
  let inqId = 0;

  before(async () => {
    const bd = await iniciarBd();
    sql = bd.sql;
    fechar = bd.fechar;
    const r = await criarInquerito(sql, { titulo: "Delegados", publico: "DELEGADOS", perguntas: PERGUNTAS_INQUERITO_DELEGADOS }, null);
    if (!r.ok) throw new Error(r.erro);
    inqId = r.id;
    perguntas = await obterInquerito(sql, r.id);
  });
  after(async () => fechar());

  it("o modelo tem a mesma numeração que a folha (9 dificuldades, 6 áreas, 4 níveis de conhecimento)", () => {
    const p = perguntas!.perguntas;
    assert.equal(p[0].opcoes.length, 9);
    assert.equal(p[1].opcoes.length, 6);
    assert.equal(p[2].opcoes.length, 4);
    assert.match(p[0].opcoes[8].texto, /Falta de informação/);
    assert.match(p[2].opcoes[3].texto, /Não conhecem/);
  });

  it("converte marcas por posição, respostas Sim/Talvez/Não (sem acentos) e textos livres", () => {
    const { itens, avisos } = itensDoRegisto(
      registo({ q5: [1, 9], q5o: "Falta de carteiras", q6: [5], q7: 4, q8: "Feiras", q9: "Talvez", q10: "Mais palestras", q11: "Bolsas", q12: "nao" }),
      perguntas!.perguntas,
    );
    assert.deepEqual(avisos, []);
    const p = perguntas!.perguntas;
    const opcoes = itens.filter((i) => i.opcaoId !== null).map((i) => i.opcaoId);
    assert.deepEqual(opcoes, [p[0].opcoes[0].id, p[0].opcoes[8].id, p[1].opcoes[4].id, p[2].opcoes[3].id, p[4].opcoes[1].id, p[7].opcoes[1].id]);
    assert.deepEqual(itens.filter((i) => i.texto).map((i) => i.texto), ["Falta de carteiras", "Feiras", "Mais palestras", "Bolsas"]);
  });

  it("opção inexistente ou resposta desconhecida geram aviso e não entram", () => {
    const { itens, avisos } = itensDoRegisto(registo({ q5: [12], q9: "Quem sabe" }), perguntas!.perguntas);
    assert.equal(itens.length, 0);
    assert.equal(avisos.length, 2);
  });

  it("campos em branco não geram itens; textos vazios são ignorados", () => {
    assert.equal(itensDoRegisto(registo({ q8: "   " }), perguntas!.perguntas).itens.length, 0);
  });

  it("importa registos e os resultados refletem as contagens", async () => {
    const mk = (r: Partial<RegistoPapel>) => ({ faculdadeId: null, cursoId: null, ano: 1, estudantes: 40, itens: itensDoRegisto(registo(r), perguntas!.perguntas).itens });
    await importarRespostas(sql, inqId, [mk({ q5: [9], q7: 4 }), mk({ q5: [9, 3], q7: 4 }), mk({ q5: [3], q7: 3 })]);
    const r = (await resultados(sql, inqId))!;
    assert.equal(r.totalRespostas, 3);
    assert.equal(r.perguntas[0].opcoes[8].total, 2);
    assert.equal(r.perguntas[0].opcoes[2].total, 2);
    assert.equal(r.perguntas[2].opcoes[3].total, 2);
  });
});

describe("agrupar turmas declaradas", () => {
  it("junta formulários da mesma turma (curso, ano, nº) e atribui A, B, C por curso e ano", () => {
    const g = agruparTurmas([
      { curso: "EI", ano: 2, est: 36 }, { curso: "EI", ano: 2, est: 45 }, { curso: "EI", ano: 2, est: 36 },
      { curso: "EI", ano: 2, est: 34 }, { curso: "EI", ano: 1, est: 50 }, { curso: "EI", ano: null, est: 40 },
      { curso: "EI", ano: 3, est: null }, { curso: "EI", ano: 9, est: 20 },
    ]);
    assert.deepEqual(g.map((x) => `${x.curso}${x.ano}${x.designacao}:${x.est}`), ["EI2A:36", "EI2B:45", "EI2C:34", "EI1A:50"]);
  });

  it("não passa de 4 turmas (A–D) por curso e ano", () => {
    const g = agruparTurmas([10, 11, 12, 13, 14, 15].map((est) => ({ curso: "X", ano: 1, est })));
    assert.equal(g.length, 4);
  });
});

describe("visão geral do GAE", () => {
  let sql: postgres.Sql;
  let fechar: () => Promise<void>;

  before(async () => {
    const bd = await iniciarBd();
    sql = bd.sql;
    fechar = bd.fechar;
  });
  after(async () => fechar());

  it("vazio: totais a zero", async () => {
    const v = await visaoGeral(sql);
    assert.deepEqual({ ...v.totais }, { turmas: 0, estudantes: 0, lideranca: 0, docentes: 0 });
  });

  it("soma turmas, estudantes e delegados por faculdade e curso; turmas sem delegado", async () => {
    const f = (await criarFaculdade(sql, { nome: "FENT", sigla: "FENT" })) as { id: number };
    const c = (await criarCurso(sql, { faculdadeId: f.id, nome: "Eng. Informática", codigo: "EI" })) as { id: number };
    const t1 = await criarTurma(sql, { cursoId: c.id, ano: 1, designacao: "A", periodo: "MANHA", semestre: "2026-S2", totalEstimado: 40 });
    const t2 = await criarTurma(sql, { cursoId: c.id, ano: 1, designacao: "B", periodo: "MANHA", semestre: "2026-S2", totalEstimado: 30 });
    if (!t1.ok || !t2.ok) throw new Error("turmas");
    await criarDocente(sql, { nome: "D", codigo: null, grau: null });
    await associarDocente(sql, { turmaId: t1.id, docenteId: 1, disciplina: "X" });
    const [adm] = await sql`INSERT INTO utilizadores (nome_completo, identificador, password_hash, role) VALUES ('A', 'a', 'x', 'GAE_ADMIN') RETURNING id`;
    await criarUtilizador(sql, { nome: "Del", identificador: "del", role: "DELEGADO", turmaId: t1.id }, adm.id);
    await criarUtilizador(sql, { nome: "Sub", identificador: "sub", role: "SUBDELEGADO", turmaId: t1.id }, adm.id);

    const v = await visaoGeral(sql);
    assert.equal(v.totais.turmas, 2);
    assert.equal(v.totais.estudantes, 70);
    assert.equal(v.totais.lideranca, 2);
    assert.equal(v.totais.docentes, 1);
    assert.deepEqual({ ...v.faculdades[0] }, { id: f.id, sigla: "FENT", nome: "FENT", cursos: 1, turmas: 2, estudantes: 70, delegados: 1 });
    assert.equal(v.cursos[0].turmasSemDelegado, 1);
    assert.equal(v.cursos[0].declaracoes, 0);
  });

  it("conta declarações dos inquéritos sem somar duas vezes a mesma turma", async () => {
    const [c] = await sql`SELECT id, faculdade_id FROM cursos LIMIT 1`;
    const q = await criarInquerito(sql, { titulo: "D", publico: "DELEGADOS", perguntas: [{ tipo: "TEXTO", texto: "?" }] }, null);
    if (!q.ok) throw new Error(q.erro);
    const reg = (ano: number | null, est: number | null) => ({ faculdadeId: c.faculdade_id, cursoId: c.id, ano, estudantes: est, itens: [] });
    await importarRespostas(sql, q.id, [reg(2, 36), reg(2, 36), reg(2, 45), reg(null, 50), reg(1, null)]);
    const v = await visaoGeral(sql);
    assert.equal(v.cursos[0].declaracoes, 5);
    assert.equal(v.cursos[0].turmasDeclaradas, 3); // (2,36), (2,45), (null,50)
    assert.equal(v.cursos[0].estudantesDeclarados, 131);
  });
});
