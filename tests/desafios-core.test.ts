import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import type postgres from "postgres";
import { iniciarBd } from "./helpers/bd.ts";
import { criarCurso, criarFaculdade, criarTurma } from "../lib/estrutura-core.ts";
import {
  alterarEstadoDesafio, criarDesafio, criarSugestao, criarSwot, gerarModelosDesafios, gerarOcorrenciasModelo, painelDesafios, removerItem,
} from "../lib/desafios-core.ts";
import { montarSituacao, paraPdfSituacao } from "../lib/relatorio-situacao.ts";

describe("desafios, SWOT, sugestões e ocorrências-modelo", () => {
  let sql: postgres.Sql;
  let fechar: () => Promise<void>;
  let autor = 0;

  before(async () => {
    const bd = await iniciarBd();
    sql = bd.sql;
    fechar = bd.fechar;
    for (const sigla of ["FENT", "FCEE", "CSDH", "FCJP"]) {
      const f = (await criarFaculdade(sql, { nome: sigla, sigla })) as { id: number };
      const c = (await criarCurso(sql, { faculdadeId: f.id, nome: `Curso ${sigla}`, codigo: `C${sigla}` })) as { id: number };
      const t = await criarTurma(sql, { cursoId: c.id, ano: 1, designacao: "A", periodo: "MANHA", semestre: "2026-S2", totalEstimado: 10 });
      if (!t.ok) throw new Error(t.erro);
    }
    const [adm] = await sql`INSERT INTO utilizadores (nome_completo, identificador, password_hash, role) VALUES ('A', 'a', 'x', 'GAE_ADMIN') RETURNING id`;
    autor = adm.id;
  });
  after(async () => fechar());

  it("cria, altera o estado e remove itens manualmente", async () => {
    const d = await criarDesafio(sql, { titulo: "Wi-Fi", prioridade: "ALTA" });
    assert.ok(d.ok);
    const id = (d as { id: number }).id;
    assert.ok((await alterarEstadoDesafio(sql, id, "EM_CURSO")).ok);
    assert.ok((await criarSwot(sql, { quadrante: "FORCA", texto: "Rede de delegados" })).ok);
    assert.ok((await criarSugestao(sql, { titulo: "Reforçar Wi-Fi", desafioId: id })).ok);
    let p = await painelDesafios(sql);
    assert.equal(p.desafios.length, 1);
    assert.equal(p.desafios[0].estado, "EM_CURSO");
    assert.equal(p.sugestoes[0].desafio, "Wi-Fi");
    await removerItem(sql, "desafios", id);
    p = await painelDesafios(sql);
    assert.equal(p.desafios.length, 0);
    assert.equal(p.sugestoes.length, 1, "a sugestão fica, sem desafio associado");
    assert.equal(p.sugestoes[0].desafio, null);
  });

  it("rejeita títulos vazios", async () => {
    assert.equal((await criarDesafio(sql, { titulo: "  " })).ok, false);
  });

  it("gera ocorrências-modelo em vários estados e remove-as sem tocar nas reais", async () => {
    const n = await gerarOcorrenciasModelo(sql, autor);
    assert.ok(n >= 10);
    const estados = await sql`SELECT DISTINCT estado FROM auditorias_sala WHERE exemplo`;
    assert.ok(estados.length >= 4);
    const origens = await sql`SELECT DISTINCT origem FROM auditorias_sala WHERE exemplo`;
    assert.equal(origens.length, 3);
    // regerar não duplica
    assert.equal(await gerarOcorrenciasModelo(sql, autor), n);
    const [{ total }] = await sql`SELECT COUNT(*)::int AS total FROM auditorias_sala`;
    assert.equal(total, n);
    await sql`DELETE FROM auditorias_sala WHERE exemplo`;
    const [{ resto }] = await sql`SELECT COUNT(*)::int AS resto FROM auditorias_sala`;
    assert.equal(resto, 0);
  });

  it("gera modelos mesmo sem inquérito e não apaga itens manuais", async () => {
    await criarDesafio(sql, { titulo: "Manual" });
    const r = await gerarModelosDesafios(sql);
    assert.ok(r.baseadoEm.length > 0);
    const p = await painelDesafios(sql);
    assert.ok(p.desafios.some((d) => d.titulo === "Manual"));
    assert.equal(await gerarModelosDesafios(sql).then((x) => x.desafios), r.desafios, "idempotente");
  });

  it("monta o relatório de situação e gera um PDF válido", async () => {
    await gerarOcorrenciasModelo(sql, autor);
    const s = await montarSituacao(sql);
    assert.ok(s.ocorrencias.total > 0);
    const pdf = await paraPdfSituacao(s);
    assert.equal(Buffer.from(pdf.slice(0, 5)).toString(), "%PDF-");
  });
});

describe("vista geral do inquérito nos relatórios", () => {
  it("devolve contexto, período e participantes, e o PDF do inquérito abre com a vista geral", async () => {
    const { iniciarBd: ini } = await import("./helpers/bd.ts");
    const { criarInquerito, importarRespostas, obterInquerito } = await import("../lib/inqueritos-core.ts");
    const { visaoInquerito } = await import("../lib/inqueritos-core.ts");
    const { paraPdfInquerito } = await import("../lib/relatorio-situacao.ts");
    const bd = await ini();
    try {
      const sql = bd.sql;
      const f = (await criarFaculdade(sql, { nome: "Eng", sigla: "FENT" })) as { id: number };
      const c = (await criarCurso(sql, { faculdadeId: f.id, nome: "Informática", codigo: "EI" })) as { id: number };
      const t = await criarTurma(sql, { cursoId: c.id, ano: 1, designacao: "A", periodo: "MANHA", semestre: "2026-S2", totalEstimado: 40 });
      assert.ok(t.ok);
      const r = await criarInquerito(sql, {
        titulo: "Teste", descricao: "Descrição X", introducao: "Objetivo Y", publico: "DELEGADOS",
        perguntas: [{ tipo: "UNICA", texto: "P1", secao: "Tema A", opcoes: ["a", "b"] }],
      } as never, null);
      assert.ok(r.ok);
      const inq = await obterInquerito(sql, r.id);
      void importarRespostas; void inq;
      const v = await visaoInquerito(sql, r.id);
      assert.ok(v);
      assert.equal(v.descricao, "Descrição X");
      assert.deepEqual(v.temas, ["Tema A"]);
      assert.equal(v.estrutura.estudantesAprox, 40);
      assert.equal(v.respostas, 0);
      const pdf = await paraPdfInquerito(sql, r.id);
      assert.ok(pdf);
      assert.equal(Buffer.from(pdf.slice(0, 5)).toString(), "%PDF-");
    } finally {
      await bd.fechar();
    }
  });
});
