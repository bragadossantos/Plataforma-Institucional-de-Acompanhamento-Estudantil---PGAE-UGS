import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import type postgres from "postgres";
import { iniciarBd } from "./helpers/bd.ts";
import { associarDocente, criarCurso, criarDocente, criarFaculdade, criarTurma } from "../lib/estrutura-core.ts";
import { abrirCiclo, criarCiclo, encerrarCiclo } from "../lib/ciclos-core.ts";
import { resolverCodigo, docentesDaTurma, submeterVoto } from "../lib/vote-core.ts";

const PEPPER = "p".repeat(64);
const hoje = (d: number) => new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 10);

describe("votações por âmbito, com descrição e referência", () => {
  let sql: postgres.Sql;
  let fechar: () => Promise<void>;
  let admin = 0;
  let facA = 0;
  let facB = 0;
  let codA = "";
  let codB = "";
  let turmaA = 0;

  before(async () => {
    const bd = await iniciarBd();
    sql = bd.sql;
    fechar = bd.fechar;
    const mk = async (sigla: string, curso: string) => {
      const f = (await criarFaculdade(sql, { nome: `Faculdade ${sigla}`, sigla })) as { id: number };
      const c = (await criarCurso(sql, { faculdadeId: f.id, nome: `Curso ${curso}`, codigo: curso })) as { id: number };
      const t = await criarTurma(sql, { cursoId: c.id, ano: 1, designacao: "A", periodo: "MANHA", semestre: "2026-S2", totalEstimado: 30 });
      if (!t.ok) throw new Error(t.erro);
      const d = (await criarDocente(sql, { nome: `Docente ${sigla}`, codigo: null, grau: null })) as { id: number };
      await associarDocente(sql, { turmaId: t.id, docenteId: d.id, disciplina: `Disciplina ${sigla}` });
      return { fac: f.id, turma: t.id, codigo: t.extra! };
    };
    const a = await mk("FA", "CA");
    const b = await mk("FB", "CB");
    facA = a.fac; facB = b.fac; codA = a.codigo; codB = b.codigo; turmaA = a.turma;
    const [u] = await sql`INSERT INTO utilizadores (nome_completo, identificador, password_hash, role)
                          VALUES ('Admin', 'adm', 'x', 'GAE_ADMIN') RETURNING id`;
    admin = u.id;
  });
  after(async () => fechar());

  const nova = (extra: object = {}) =>
    criarCiclo(sql, { titulo: "Votação", semestre: "2026-S2", inicio: hoje(-1), fim: hoje(7), ...extra }, admin);

  it("cria com referência única, descrição e âmbito; exige faculdade quando o âmbito é por faculdade", async () => {
    const r = await nova({ descricao: "Avaliação intermédia", ambito: "FACULDADE", faculdadeId: facA });
    assert.equal(r.ok, true);
    assert.match(r.referencia ?? "", /^VOT-[2-9A-HJKMNP-Z]{4}$/);
    const [c] = await sql`SELECT descricao, ambito, faculdade_id FROM ciclos_avaliacao WHERE id = ${(r as { id: number }).id}`;
    assert.deepEqual({ ...c }, { descricao: "Avaliação intermédia", ambito: "FACULDADE", faculdade_id: facA });
    assert.equal((await nova({ ambito: "FACULDADE" })).ok, false);
    assert.equal((await nova({ ambito: "FACULDADE", faculdadeId: 999 })).ok, false);
  });

  it("a constraint da base de dados também recusa âmbito por faculdade sem faculdade", async () => {
    await assert.rejects(() => sql`UPDATE ciclos_avaliacao SET faculdade_id = NULL WHERE ambito = 'FACULDADE'`);
  });

  it("uma votação por faculdade só se aplica às turmas dessa faculdade", async () => {
    const [c] = await sql`SELECT id FROM ciclos_avaliacao WHERE ambito = 'FACULDADE'`;
    assert.equal((await abrirCiclo(sql, c.id)).ok, true);
    const a = await resolverCodigo(sql, codA);
    assert.ok(typeof a === "object" && a !== null);
    if (typeof a === "object" && a) assert.equal(a.cicloDescricao, "Avaliação intermédia");
    assert.equal(await resolverCodigo(sql, codB), null);
  });

  it("não deixa votar numa turma fora do âmbito da votação", async () => {
    const [c] = await sql`SELECT id FROM ciclos_avaliacao WHERE ambito = 'FACULDADE'`;
    const [tB] = await sql`SELECT t.id FROM turmas t JOIN cursos cu ON cu.id = t.curso_id WHERE cu.faculdade_id = ${facB}`;
    const docs = await docentesDaTurma(sql, tB.id);
    const r = await submeterVoto(
      sql,
      { turmaId: tB.id, cicloId: c.id, idEstudante: "ALUNO001", notas: docs.map((d) => ({ turmaDocenteId: d.id, didatica: 4, avaliacao: 4, pontualidade: 4, comunicacao: 4, comentario: null })) },
      PEPPER,
    );
    assert.equal(r.ok, false);
    if (!r.ok) assert.equal(r.motivo, "CICLO_FECHADO");
  });

  it("pode haver uma votação geral e uma por faculdade ao mesmo tempo; só uma por âmbito", async () => {
    const g = (await nova({ titulo: "Geral" })) as { id: number };
    assert.equal((await abrirCiclo(sql, g.id)).ok, true);
    const g2 = (await nova({ titulo: "Outra geral" })) as { id: number };
    const dup = await abrirCiclo(sql, g2.id);
    assert.equal(dup.ok, false);
    const fa2 = (await nova({ ambito: "FACULDADE", faculdadeId: facA })) as { id: number };
    assert.equal((await abrirCiclo(sql, fa2.id)).ok, false); // já há uma da FA
    const fb = (await nova({ ambito: "FACULDADE", faculdadeId: facB })) as { id: number };
    assert.equal((await abrirCiclo(sql, fb.id)).ok, true);
  });

  it("turma com duas votações aplicáveis exige a referência; com a referência resolve a certa", async () => {
    assert.equal(await resolverCodigo(sql, codA), "AMBIGUO");
    const [fac] = await sql`SELECT referencia, id FROM ciclos_avaliacao WHERE ambito = 'FACULDADE' AND faculdade_id = ${facA} AND estado = 'ATIVO'`;
    const [ger] = await sql`SELECT referencia, id FROM ciclos_avaliacao WHERE ambito = 'GERAL' AND estado = 'ATIVO'`;
    const r1 = await resolverCodigo(sql, codA, fac.referencia.toLowerCase());
    const r2 = await resolverCodigo(sql, codA, ger.referencia);
    assert.ok(typeof r1 === "object" && r1 !== null && typeof r2 === "object" && r2 !== null);
    if (typeof r1 === "object" && r1 && typeof r2 === "object" && r2) {
      assert.equal(r1.cicloId, fac.id);
      assert.equal(r2.cicloId, ger.id);
      assert.equal(r1.turmaId, turmaA);
    }
    assert.equal(await resolverCodigo(sql, codA, "VOT-ZZZZ"), null);
    assert.equal(await resolverCodigo(sql, codA, "'; DROP TABLE x;--"), null);
  });

  it("encerrar uma votação deixa a outra como única aplicável", async () => {
    const [fac] = await sql`SELECT id FROM ciclos_avaliacao WHERE ambito = 'FACULDADE' AND faculdade_id = ${facA} AND estado = 'ATIVO'`;
    assert.equal((await encerrarCiclo(sql, fac.id)).ok, true);
    const r = await resolverCodigo(sql, codA);
    assert.ok(typeof r === "object" && r !== null);
  });
});
