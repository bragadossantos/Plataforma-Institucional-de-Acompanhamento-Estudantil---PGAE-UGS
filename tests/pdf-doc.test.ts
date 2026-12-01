import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { extractText, getDocumentProxy } from "unpdf";
import { Doc, COR } from "../lib/pdf-doc.ts";
import { paraPdf } from "../lib/relatorio.ts";

async function texto(pdf: Uint8Array) {
  const doc = await getDocumentProxy(new Uint8Array(pdf));
  const { text, totalPages } = await extractText(doc, { mergePages: true });
  return { text, totalPages };
}

describe("documentos institucionais em PDF", () => {
  it("tem cabeçalho, classificação, rodapé numerado e quebra páginas longas", async () => {
    const d = await Doc.criar({ tipo: "Relatório", titulo: "Título de teste", meta: [["Chave", "Valor"]], classificacao: "Documento confidencial. Só para uso interno." });
    d.seccao("1.", "Secção");
    for (let i = 0; i < 40; i++) d.paragrafo("Texto justificado de teste com várias palavras para ocupar a largura da linha e forçar a quebra automática em mais do que uma linha. ".repeat(3));
    d.tabela([{ titulo: "A", peso: 1 }, { titulo: "B", peso: 1, alinhar: "dir" }], Array.from({ length: 80 }, (_, i) => [`linha ${i}`, String(i)]));
    d.barra("Opção", 40, "4 · 40 %", true);
    d.aviso("Nota importante", COR.aviso, "Aviso");
    const { text, totalPages } = await texto(await d.fechar());
    assert.ok(totalPages >= 3);
    assert.ok(text.includes("Título de teste") && text.includes("Documento confidencial"));
    assert.ok(text.includes(`Página 1 de ${totalPages}`) && text.includes(`Página ${totalPages} de ${totalPages}`));
    assert.ok(!text.includes("?"), "sem caracteres substituídos por ?");
  });

  it("mantém quebras de linha nas células e símbolos do relatório da Direção", async () => {
    const l = { turmaDocenteId: 1, docente: "Prof. A", disciplina: "Redes", turma: "EI3A", votos: 9, visivel: true, idd: 4.5, didatica: 4, avaliacao: 4, pontualidade: 4, comunicacao: 4, classe: "DESTAQUE" as const };
    const pdf = await paraPdf({
      ciclo: { titulo: "Votação", semestre: "2026-S2", inicio: "01/12/2026", fim: "10/12/2026" }, filtros: "Toda a universidade", geradoEm: "agora",
      kpis: { adesaoGlobal: 50, votosUnicos: 10, alunosEstimados: 20, mediaPedagogica: 4.1, docentesDestaque: 1, alertasCriticosAbertos: 0 }, ranking: [l], alertasCriticos: [],
    });
    const { text } = await texto(pdf);
    assert.ok(text.includes("Prof. A") && text.includes("Redes") && text.includes("Docente Destaque"));
    assert.ok(!text.includes("?"));
  });
});
