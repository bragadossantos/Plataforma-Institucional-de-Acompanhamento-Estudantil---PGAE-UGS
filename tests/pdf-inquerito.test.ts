import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { extrairTextoPdf, lerQuestionario } from "../lib/pdf-inquerito.ts";
import { PERGUNTAS_INQUERITO_DELEGADOS } from "../lib/templates-inquerito.ts";

const TEXTO = [
  "UNIVERSIDADE GREGÓRIO SEMEDO",
  "GABINETE DE APOIO AO ESTUDANTE",
  "Caro(a) delegado(a), a sua participação é importante para que o GAE conheça melhor a realidade dos estudantes.",
  "I. IDENTIFICAÇÃO",
  "1. Faculdade: ______________",
  "II. NECESSIDADES DOS ESTUDANTES",
  "5. Quais são as principais dificuldades que identifica entre os estudantes da sua turma?",
  "Pode seleccionar até três opções.",
  "[ ] Dificuldades de aprendizagem",
  "[ ] Dificuldades económicas",
  "[ ] Saúde e bem-estar",
  "[ ] Outras: ____________",
  "6. Em que áreas considera que os estudantes necessitam de maior apoio?",
  "[ ] Acompanhamento académico",
  "[ ] Orientação profissional e emprego",
  "7. Considera que os estudantes conhecem os serviços do GAE?",
  "[ ] Sim, conhecem",
  "[ ] Não conhecem",
  "III. PARTICIPAÇÃO E PROPOSTAS",
  "8. Que atividades gostaria de ver desenvolvidas pelo GAE em colaboração com os",
  "delegados?",
  "__________________________",
  "__________________________",
  "9. Estaria disponível para colaborar?",
  "[ ] Sim",
  "[ ] Talvez",
  "[ ] Não",
].join("\n");

describe("leitor de questionários", () => {
  const q = lerQuestionario(TEXTO);

  it("encontra secções e perguntas numeradas e ignora o cabeçalho institucional", () => {
    assert.equal(q.perguntas.length, 6);
    assert.equal(q.perguntas[0].secao, "I. IDENTIFICAÇÃO");
    assert.equal(q.perguntas[1].secao, "II. NECESSIDADES DOS ESTUDANTES");
    assert.match(q.introducao ?? "", /Caro\(a\) delegado/);
    assert.ok(!q.perguntas.some((p) => /UNIVERSIDADE/.test(p.texto)));
  });

  it("deteta opção múltipla com limite ('até três opções') e a opção 'Outras'", () => {
    const p = q.perguntas[1];
    assert.equal(p.tipo, "MULTIPLA");
    assert.equal(p.maxOpcoes, 3);
    assert.equal(p.permiteOutra, true);
    assert.deepEqual(p.opcoes, ["Dificuldades de aprendizagem", "Dificuldades económicas", "Saúde e bem-estar"]);
  });

  it("perguntas sem opções são de texto; com opções são de escolha única", () => {
    assert.equal(q.perguntas[0].tipo, "TEXTO");
    assert.equal(q.perguntas[3].tipo, "UNICA");
    assert.equal(q.perguntas[4].tipo, "TEXTO");
    assert.equal(q.perguntas[5].tipo, "UNICA");
  });

  it("junta o enunciado quebrado em duas linhas e ignora as linhas de resposta", () => {
    assert.equal(q.perguntas[4].texto, "Que atividades gostaria de ver desenvolvidas pelo GAE em colaboração com os delegados?");
  });

  it("reconhece vários marcadores e letras", () => {
    const r = lerQuestionario("1. Pergunta?\n□ Um\n☐ Dois\n( ) Três\n- Quatro\n• Cinco\n2. Outra?\na) Alfa\nb) Beta");
    assert.deepEqual(r.perguntas[0].opcoes, ["Um", "Dois", "Três", "Quatro", "Cinco"]);
    assert.deepEqual(r.perguntas[1].opcoes, ["Alfa", "Beta"]);
  });

  it("avisa quando não encontra perguntas e remove HTML", () => {
    assert.ok(lerQuestionario("só texto sem numeração").avisos.length > 0);
    assert.equal(lerQuestionario("1. <b>Olá</b> mundo?").perguntas[0].texto, "Olá mundo?");
  });

  it("lê um PDF real (gerado com pdf-lib) de ponta a ponta", async () => {
    const doc = await PDFDocument.create();
    const fonte = await doc.embedFont(StandardFonts.Helvetica);
    const page = doc.addPage([595, 842]);
    let y = 800;
    for (const linha of TEXTO.split("\n")) {
      page.drawText(linha, { x: 40, y, size: 10, font: fonte });
      y -= 14;
    }
    const r = lerQuestionario(await extrairTextoPdf(await doc.save()));
    assert.equal(r.perguntas.length, 6);
    assert.equal(r.perguntas[1].tipo, "MULTIPLA");
    assert.equal(r.perguntas[1].maxOpcoes, 3);
    assert.equal(r.perguntas[1].opcoes.length, 3);
  });

  it("um PDF sem texto (digitalizado) devolve texto vazio", async () => {
    const doc = await PDFDocument.create();
    doc.addPage([595, 842]);
    assert.equal((await extrairTextoPdf(await doc.save())).trim(), "");
  });

  it("o modelo do inquérito aos delegados é válido", () => {
    for (const p of PERGUNTAS_INQUERITO_DELEGADOS) if (p.tipo !== "TEXTO") assert.ok((p.opcoes ?? []).length >= 2);
    assert.equal(PERGUNTAS_INQUERITO_DELEGADOS.length, 8);
  });
});
