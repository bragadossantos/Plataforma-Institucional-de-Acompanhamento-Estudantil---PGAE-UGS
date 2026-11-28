// Transforma o texto de um questionário em PDF (ou Word exportado para PDF) numa lista de perguntas.
// Função pura: o texto é extraído do PDF noutro passo (extrairTextoPdf).
export type PerguntaLida = {
  secao: string | null;
  tipo: "UNICA" | "MULTIPLA" | "TEXTO";
  texto: string;
  opcoes: string[];
  maxOpcoes: number | null;
  permiteOutra: boolean;
};

export type QuestionarioLido = { introducao: string | null; perguntas: PerguntaLida[]; avisos: string[] };

export const LIMITES = { perguntas: 60, opcoes: 20, textoPergunta: 600, textoOpcao: 300 } as const;

const NUMEROS: Record<string, number> = { uma: 1, um: 1, duas: 2, dois: 2, tres: 3, três: 3, quatro: 4, cinco: 5, seis: 6 };

const MARCADOR = /^(?:[□☐☑☒▢❑■◻◽□]|\[\s*[xX✓]?\s*\]|\(\s*[xX]?\s*\)|[-•*–·o])\s+/u;
const LETRA = /^[a-z]\)\s+/i;
const SECAO = /^((?:I{1,3}|IV|V|VI{0,3}|IX|X)\.)\s+(\S.*)$/;
const PERGUNTA = /^(\d{1,2})\s*[.)]\s+(\S.*)$/;
const LINHA_VAZIA = /^[_\s.\-–]{3,}$/;
const DICA = /(?:at[eé]|m[aá]ximo(?:\s+de)?)\s+(\d+|uma|um|duas|dois|tr[eê]s|quatro|cinco|seis)\s+op[cç]/i;
const OUTRA = /^outr[ao]s?\s*:?\s*[_\s.]*$/i;

const limpa = (s: string) => s.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();

export function lerQuestionario(texto: string): QuestionarioLido {
  const linhas = texto
    .replace(/\r/g, "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  const avisos: string[] = [];
  const perguntas: PerguntaLida[] = [];
  let secao: string | null = null;
  let atual: (PerguntaLida & { _aberta: boolean }) | null = null;
  const intro: string[] = [];
  let viuEstrutura = false;

  const fechar = () => {
    if (!atual) return;
    const { _aberta, ...p } = atual;
    void _aberta;
    if (p.opcoes.length === 0 && p.tipo !== "TEXTO") p.tipo = "TEXTO";
    if (p.opcoes.length > 0 && p.tipo === "TEXTO") p.tipo = "UNICA";
    if (p.opcoes.length > LIMITES.opcoes) {
      avisos.push(`A pergunta "${p.texto.slice(0, 40)}…" tem mais de ${LIMITES.opcoes} opções; as restantes foram ignoradas.`);
      p.opcoes = p.opcoes.slice(0, LIMITES.opcoes);
    }
    perguntas.push(p);
    atual = null;
  };

  for (const l of linhas) {
    const sec = SECAO.exec(l);
    if (sec && !PERGUNTA.test(l) && sec[2] === sec[2].toUpperCase()) {
      fechar();
      secao = limpa(`${sec[1]} ${sec[2]}`).slice(0, 120);
      viuEstrutura = true;
      continue;
    }

    const perg = PERGUNTA.exec(l);
    if (perg) {
      fechar();
      viuEstrutura = true;
      const corpo = limpa(perg[2].replace(/_{2,}.*$/, "")).replace(/[:\s]+$/, (m) => (m.includes(":") ? ":" : ""));
      atual = { secao, tipo: "TEXTO", texto: corpo.slice(0, LIMITES.textoPergunta), opcoes: [], maxOpcoes: null, permiteOutra: false, _aberta: true };
      continue;
    }

    if (!atual) {
      if (!viuEstrutura && /[a-zà-ú]/.test(l) && l.length > 40) intro.push(limpa(l));
      continue;
    }

    if (LINHA_VAZIA.test(l)) {
      atual._aberta = false; // linhas para resposta escrita: o texto da pergunta acabou
      continue;
    }

    const dica = DICA.exec(l);
    if (dica) {
      const n = /^\d+$/.test(dica[1]) ? Number(dica[1]) : NUMEROS[dica[1].toLowerCase()];
      if (n && n >= 1) {
        atual.tipo = "MULTIPLA";
        atual.maxOpcoes = n;
      }
      continue;
    }

    const mar = MARCADOR.exec(l);
    const let_ = LETRA.exec(l);
    if (mar || let_) {
      const t = limpa(l.slice((mar ?? let_)![0].length));
      atual._aberta = false;
      if (OUTRA.test(t) || /^outr[ao]s?\s*:/i.test(t)) {
        atual.permiteOutra = true;
      } else if (t) {
        atual.opcoes.push(t.slice(0, LIMITES.textoOpcao));
        if (atual.tipo === "TEXTO") atual.tipo = "UNICA";
      }
      continue;
    }

    if (atual._aberta && atual.opcoes.length === 0) {
      atual.texto = `${atual.texto} ${limpa(l)}`.slice(0, LIMITES.textoPergunta); // continuação do enunciado
    }
  }
  fechar();

  // Perguntas de resposta múltipla sem dica explícita: "Quais..." / "assinale todas".
  for (const p of perguntas) {
    if (p.tipo === "UNICA" && /\bquais\b|assinale todas|selecione todas|seleccione todas|v[aá]rias op/i.test(p.texto)) {
      p.tipo = "MULTIPLA";
    }
  }

  if (perguntas.length === 0) avisos.push("Não foram encontradas perguntas numeradas (1., 2., …) no documento.");
  if (perguntas.length > LIMITES.perguntas) {
    avisos.push(`O documento tem mais de ${LIMITES.perguntas} perguntas; as restantes foram ignoradas.`);
    perguntas.length = LIMITES.perguntas;
  }
  const sinal = perguntas.filter((p) => p.tipo === "MULTIPLA" && p.maxOpcoes === null);
  if (sinal.length) avisos.push(`${sinal.length} pergunta(s) ficaram como resposta múltipla sem limite: confirme na revisão.`);

  return { introducao: intro.length ? intro.join(" ").slice(0, 1500) : null, perguntas, avisos };
}

/** Extrai o texto de um PDF com texto selecionável. PDFs digitalizados (imagens) não têm texto. */
export async function extrairTextoPdf(bytes: Uint8Array): Promise<string> {
  const { extractText, getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(bytes));
  const { text } = await extractText(pdf, { mergePages: true });
  return Array.isArray(text) ? text.join("\n") : text;
}
