// Converte um formulário em papel do "Inquérito aos Delegados" (já transcrito) em itens de resposta.
// Função pura: não contém dados reais, só a regra de correspondência entre a folha e as perguntas do modelo.
import type { InqueritoCompleto } from "./inqueritos-core.ts";

export type RegistoPapel = {
  q5: number[];
  q5o: string | null;
  q6: number[];
  q6o: string | null;
  q7: number | null;
  q8: string | null;
  q9: string | null;
  q10: string | null;
  q11: string | null;
  q12: string | null;
};

export type Item = { perguntaId: number; opcaoId: number | null; texto: string | null };

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();

/** Posições das perguntas no modelo (lib/templates-inquerito.ts): 0=Q5 … 7=Q12 */
export function itensDoRegisto(reg: RegistoPapel, perguntas: InqueritoCompleto["perguntas"]): { itens: Item[]; avisos: string[] } {
  const itens: Item[] = [];
  const avisos: string[] = [];
  const porIndice = (p: InqueritoCompleto["perguntas"][number], indices: number[]) => {
    for (const i of indices) {
      const o = p.opcoes[i - 1];
      if (!o) avisos.push(`opção ${i} inexistente em "${p.texto.slice(0, 30)}"`);
      else itens.push({ perguntaId: p.id, opcaoId: o.id, texto: null });
    }
  };
  const porTexto = (p: InqueritoCompleto["perguntas"][number], v: string | null) => {
    if (!v) return;
    const o = p.opcoes.find((x) => norm(x.texto) === norm(v));
    if (!o) avisos.push(`resposta "${v}" não corresponde a nenhuma opção`);
    else itens.push({ perguntaId: p.id, opcaoId: o.id, texto: null });
  };
  const texto = (p: InqueritoCompleto["perguntas"][number], v: string | null) => {
    const t = v?.trim();
    if (t) itens.push({ perguntaId: p.id, opcaoId: null, texto: t });
  };

  const [p5, p6, p7, p8, p9, p10, p11, p12] = perguntas;
  porIndice(p5, reg.q5);
  texto(p5, reg.q5o);
  porIndice(p6, reg.q6);
  texto(p6, reg.q6o);
  if (reg.q7 !== null) porIndice(p7, [reg.q7]);
  texto(p8, reg.q8);
  porTexto(p9, reg.q9);
  texto(p10, reg.q10);
  texto(p11, reg.q11);
  porTexto(p12, reg.q12);
  return { itens, avisos };
}

/** Atribui designações A, B, C… a turmas distintas (curso, ano, nº de estudantes), por ordem de aparecimento. */
export function agruparTurmas<T extends { curso: string; ano: number | null; est: number | null }>(registos: T[]) {
  const grupos = new Map<string, { curso: string; ano: number; est: number; designacao: string }>();
  const contador = new Map<string, number>();
  for (const r of registos) {
    if (r.ano === null || r.est === null || r.ano < 1 || r.ano > 5) continue;
    const chave = `${r.curso}|${r.ano}|${r.est}`;
    if (grupos.has(chave)) continue;
    const k = `${r.curso}|${r.ano}`;
    const n = contador.get(k) ?? 0;
    contador.set(k, n + 1);
    grupos.set(chave, { curso: r.curso, ano: r.ano, est: r.est, designacao: "ABCD"[n] ?? "?" });
  }
  return [...grupos.values()].filter((g) => g.designacao !== "?");
}
