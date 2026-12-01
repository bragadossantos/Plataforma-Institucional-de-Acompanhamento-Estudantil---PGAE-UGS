// Motor de documentos institucionais em PDF (A4): cabeçalho e rodapé correntes, texto justificado, secções numeradas,
// tabelas com cabeçalho repetido, caixas de números, barras e notas. Sem dependências do Next.js.
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { EMBLEMA_PNG_BASE64 } from "./brand-data.ts";

export const LARG = 595.28;
export const ALT = 841.89;
export const M = 56; // margem lateral
const TOPO = ALT - 64; // início do conteúdo nas páginas seguintes
const BASE = 66; // limite inferior do conteúdo (acima do rodapé)
export const CW = LARG - 2 * M; // largura útil

export const COR = {
  ink: rgb(0.063, 0.086, 0.169),
  muted: rgb(0.357, 0.38, 0.471),
  brand: rgb(0, 0.29, 0.678),
  linha: rgb(0.863, 0.847, 0.8),
  fundo: rgb(0.972, 0.968, 0.949),
  zebra: rgb(0.985, 0.982, 0.97),
  branco: rgb(1, 1, 1),
  ok: rgb(0.082, 0.502, 0.239),
  aviso: rgb(0.706, 0.325, 0.035),
  crit: rgb(0.725, 0.11, 0.11),
};

/** Helvetica (WinAnsi) não tem alguns símbolos: troca por equivalentes. Mantém travessões, aspas e marcadores. */
export const seguro = (s: string) =>
  s
    .replace(/≥/g, ">=")
    .replace(/≤/g, "<=")
    .replace(/[≈∼]/g, "~")
    .replace(/[  ]/g, " ")
    .replace(/[^\x20-\x7E¡-ÿ–—‘’“”•…]/g, "?");

export type Coluna = { titulo: string; peso: number; alinhar?: "esq" | "dir" | "centro" };
export type Meta = [string, string][];

type Cor = ReturnType<typeof rgb>;

export class Doc {
  doc!: PDFDocument;
  fonte!: PDFFont;
  negrito!: PDFFont;
  pagina!: PDFPage;
  y = 0;
  private cabecalho = "";
  private classificacao = "";

  /** Cria o documento com o bloco de título da primeira página (faixa, título, metadados e classificação). */
  static async criar(o: { titulo: string; tipo: string; subtitulo?: string; meta: Meta; classificacao: string; cabecalho?: string; tituloDocumento?: string }) {
    const d = new Doc();
    d.doc = await PDFDocument.create();
    d.doc.setTitle(o.tituloDocumento ?? o.titulo);
    d.doc.setProducer("PGAE");
    d.doc.setCreator("PGAE - Plataforma Institucional de Acompanhamento Estudantil");
    d.fonte = await d.doc.embedFont(StandardFonts.Helvetica);
    d.negrito = await d.doc.embedFont(StandardFonts.HelveticaBold);
    d.cabecalho = o.cabecalho ?? o.titulo;
    d.classificacao = o.classificacao;
    d.pagina = d.doc.addPage([LARG, ALT]);

    // Faixa institucional
    d.pagina.drawRectangle({ x: 0, y: ALT - 78, width: LARG, height: 78, color: COR.ink });
    const emb = await d.doc.embedPng(Buffer.from(EMBLEMA_PNG_BASE64, "base64"));
    d.pagina.drawImage(emb, { x: M, y: ALT - 67, width: 56, height: 56 });
    d.pagina.drawText("PGAE", { x: M + 68, y: ALT - 40, size: 22, font: d.negrito, color: COR.branco });
    d.pagina.drawText(seguro("Universidade Gregório Semedo · Gabinete de Apoio ao Estudante"), {
      x: M + 68, y: ALT - 58, size: 9, font: d.fonte, color: rgb(0.85, 0.85, 0.9),
    });

    d.y = ALT - 112;
    d.pagina.drawText(seguro(o.tipo.toUpperCase()), { x: M, y: d.y, size: 8.5, font: d.negrito, color: COR.brand });
    d.y -= 24;
    for (const l of d.linhas(o.titulo, CW, 21, d.negrito)) {
      d.pagina.drawText(seguro(l), { x: M, y: d.y, size: 21, font: d.negrito, color: COR.ink });
      d.y -= 26;
    }
    if (o.subtitulo) {
      for (const l of d.linhas(o.subtitulo, CW, 11.5)) {
        d.pagina.drawText(seguro(l), { x: M, y: d.y, size: 11.5, font: d.fonte, color: COR.muted });
        d.y -= 16;
      }
    }
    d.y -= 8;
    d.fichaMeta(o.meta);
    d.aviso(o.classificacao, COR.crit);
    d.y -= 4;
    return d;
  }

  // ------------------------------------------------------------------------------------------ texto

  /** Parte o texto em linhas que cabem na largura (quebra palavras maiores do que a linha). */
  linhas(t: string, larg: number, tam: number, f: PDFFont = this.fonte): string[] {
    const largura = (s: string) => f.widthOfTextAtSize(s, tam);
    const out: string[] = [];
    for (const par of t.split(/\r?\n/).map(seguro)) {
      let l = "";
      for (let w of par.split(/\s+/).filter(Boolean)) {
        while (largura(w) > larg) {
          // palavra mais larga do que a linha (ex.: endereço): parte-a
          let n = w.length;
          while (n > 1 && largura(w.slice(0, n)) > larg) n--;
          if (l) {
            out.push(l);
            l = "";
          }
          out.push(w.slice(0, n));
          w = w.slice(n);
        }
        const teste = l ? `${l} ${w}` : w;
        if (largura(teste) > larg && l) {
          out.push(l);
          l = w;
        } else l = teste;
      }
      if (l || par.trim() === "") out.push(l);
    }
    return out;
  }

  /** Garante `h` pontos livres na página; senão passa à seguinte. */
  garantir(h: number) {
    if (this.y - h < BASE) this.novaPagina();
  }

  private novaPagina() {
    this.pagina = this.doc.addPage([LARG, ALT]);
    this.y = TOPO;
  }

  private escrever(l: string, x: number, tam: number, f: PDFFont, cor: Cor) {
    this.pagina.drawText(seguro(l), { x, y: this.y, size: tam, font: f, color: cor });
  }

  /** Escreve uma linha justificada às margens (palavra a palavra). Linhas demasiado soltas ficam alinhadas à esquerda. */
  private escreverJustificada(l: string, x: number, larg: number, tam: number, f: PDFFont, cor: Cor) {
    const ps = seguro(l).split(" ").filter(Boolean);
    if (ps.length < 2) return this.escrever(l, x, tam, f, cor);
    const soma = ps.reduce((s, p) => s + f.widthOfTextAtSize(p, tam), 0);
    const espaco = (larg - soma) / (ps.length - 1);
    if (espaco > f.widthOfTextAtSize(" ", tam) * 2.4) return this.escrever(l, x, tam, f, cor);
    let cx = x;
    for (const p of ps) {
      this.pagina.drawText(p, { x: cx, y: this.y, size: tam, font: f, color: cor });
      cx += f.widthOfTextAtSize(p, tam) + espaco;
    }
  }

  /** Parágrafo justificado, com entrelinha folgada e controlo de linhas órfãs/viúvas. */
  paragrafo(
    t: string,
    o: { tam?: number; cor?: Cor; x?: number; larg?: number; f?: PDFFont; justificar?: boolean; apos?: number; entrelinha?: number } = {},
  ) {
    const tam = o.tam ?? 10;
    const x = o.x ?? M;
    const larg = o.larg ?? CW;
    const f = o.f ?? this.fonte;
    const lh = tam * (o.entrelinha ?? 1.5);
    const ls = this.linhas(t, larg, tam, f);
    this.garantir(Math.min(ls.length, 2) * lh + 2);
    ls.forEach((l, i) => {
      // viúva: não deixa a última linha sozinha no topo da página seguinte
      if (this.y - lh < BASE || (i === ls.length - 2 && ls.length > 3 && this.y - 2 * lh < BASE)) this.novaPagina();
      const ultima = i === ls.length - 1;
      this.y -= tam;
      if (o.justificar !== false && !ultima) this.escreverJustificada(l, x, larg, tam, f, o.cor ?? COR.ink);
      else this.escrever(l, x, tam, f, o.cor ?? COR.ink);
      this.y -= lh - tam;
    });
    this.y -= o.apos ?? 7;
  }

  /** Lista com marcadores e avanço (recuo) nas linhas seguintes. */
  lista(itens: string[], o: { tam?: number; cor?: Cor } = {}) {
    const tam = o.tam ?? 10;
    const lh = tam * 1.5;
    for (const it of itens) {
      const ls = this.linhas(it, CW - 16, tam);
      this.garantir(Math.min(ls.length, 2) * lh + 2);
      ls.forEach((l, i) => {
        if (this.y - lh < BASE) this.novaPagina();
        this.y -= tam;
        if (i === 0) this.escrever("•", M + 3, tam, this.negrito, COR.brand);
        this.escrever(l, M + 16, tam, this.fonte, o.cor ?? COR.ink);
        this.y -= lh - tam;
      });
      this.y -= 2.5;
    }
    this.y -= 5;
  }

  // ------------------------------------------------------------------------------------------ estrutura

  /** Título de secção numerado, sempre acompanhado do conteúdo seguinte. */
  seccao(numero: string, titulo: string) {
    this.garantir(90);
    this.y -= 20;
    this.pagina.drawRectangle({ x: M, y: this.y - 3, width: 4, height: 17, color: COR.brand });
    this.pagina.drawText(seguro(`${numero}  ${titulo}`), { x: M + 12, y: this.y, size: 14, font: this.negrito, color: COR.ink });
    this.y -= 10;
    this.pagina.drawLine({ start: { x: M, y: this.y }, end: { x: LARG - M, y: this.y }, thickness: 0.8, color: COR.linha });
    this.y -= 18;
  }

  /** Subtítulo (ex.: tema do inquérito). */
  subtitulo(t: string) {
    this.garantir(60);
    this.y -= 6;
    for (const l of this.linhas(t, CW, 10.5, this.negrito)) {
      this.y -= 10.5;
      this.escrever(l, M, 10.5, this.negrito, COR.brand);
      this.y -= 4;
    }
    this.y -= 6;
  }

  // ------------------------------------------------------------------------------------------ blocos

  /** Ficha de metadados (rótulo / valor) com fundo e barra lateral. */
  private fichaMeta(meta: Meta) {
    const rotW = 112;
    const linhas = meta.map(([k, v]) => ({ k, ls: this.linhas(v, CW - rotW - 28, 9.5) }));
    const h = linhas.reduce((s, l) => s + l.ls.length * 14 + 5, 0) + 16;
    this.garantir(h + 12);
    const topo = this.y;
    this.pagina.drawRectangle({ x: M, y: topo - h, width: CW, height: h, color: COR.fundo });
    this.pagina.drawRectangle({ x: M, y: topo - h, width: 3.5, height: h, color: COR.brand });
    let yy = topo - 20;
    for (const l of linhas) {
      this.pagina.drawText(seguro(l.k), { x: M + 16, y: yy, size: 8.5, font: this.negrito, color: COR.muted });
      for (const t of l.ls) {
        this.pagina.drawText(seguro(t), { x: M + 16 + rotW, y: yy, size: 9.5, font: this.fonte, color: COR.ink });
        yy -= 14;
      }
      yy -= 5;
    }
    this.y = topo - h - 12;
  }

  /** Nota em caixa com barra lateral colorida (avisos, limitações, confidencialidade). */
  aviso(t: string, cor: Cor = COR.brand, titulo?: string) {
    const tam = 8.8;
    const ls = this.linhas(t, CW - 28, tam);
    const h = ls.length * tam * 1.45 + (titulo ? 16 : 0) + 18;
    this.garantir(h + 8);
    const topo = this.y;
    this.pagina.drawRectangle({ x: M, y: topo - h, width: CW, height: h, color: COR.zebra, borderColor: COR.linha, borderWidth: 0.6 });
    this.pagina.drawRectangle({ x: M, y: topo - h, width: 3.5, height: h, color: cor });
    let yy = topo - 15;
    if (titulo) {
      this.pagina.drawText(seguro(titulo), { x: M + 14, y: yy, size: 9, font: this.negrito, color: cor });
      yy -= 15;
    }
    for (const l of ls) {
      this.pagina.drawText(seguro(l), { x: M + 14, y: yy, size: tam, font: this.fonte, color: COR.ink });
      yy -= tam * 1.45;
    }
    this.y = topo - h - 10;
  }

  /** Caixas com números-chave, de largura igual e alinhadas. */
  caixas(itens: { rot: string; val: string }[]) {
    const n = itens.length;
    const gap = 8;
    const w = (CW - gap * (n - 1)) / n;
    const rotulos = itens.map((i) => this.linhas(i.rot, w - 14, 7.5));
    const h = 38 + Math.max(...rotulos.map((r) => r.length)) * 10;
    this.garantir(h + 10);
    const topo = this.y;
    itens.forEach((it, i) => {
      const x = M + i * (w + gap);
      this.pagina.drawRectangle({ x, y: topo - h, width: w, height: h, color: COR.fundo, borderColor: COR.linha, borderWidth: 0.7 });
      this.pagina.drawRectangle({ x, y: topo - 2.5, width: w, height: 2.5, color: COR.brand });
      this.pagina.drawText(seguro(it.val), { x: x + 8, y: topo - 27, size: 17, font: this.negrito, color: COR.brand });
      rotulos[i].forEach((l, k) => this.pagina.drawText(seguro(l), { x: x + 8, y: topo - 40 - k * 10, size: 7.5, font: this.fonte, color: COR.muted }));
    });
    this.y = topo - h - 16;
  }

  /** Tabela rótulo / valor (ficha), com linhas separadas e coluna de rótulos alinhada. */
  fichaTabela(linhas: [string, string][], rotW = 128) {
    linhas.forEach(([k, v], idx) => {
      const ls = this.linhas(v, CW - rotW - 12, 9.5);
      const h = ls.length * 14 + 10;
      this.garantir(h);
      const topo = this.y;
      if (idx % 2 === 0) this.pagina.drawRectangle({ x: M, y: topo - h, width: CW, height: h, color: COR.zebra });
      this.pagina.drawText(seguro(k), { x: M + 8, y: topo - 15, size: 8.5, font: this.negrito, color: COR.muted });
      ls.forEach((l, i) => this.pagina.drawText(seguro(l), { x: M + rotW, y: topo - 15 - i * 14, size: 9.5, font: this.fonte, color: COR.ink }));
      this.pagina.drawLine({ start: { x: M, y: topo - h }, end: { x: LARG - M, y: topo - h }, thickness: 0.4, color: COR.linha });
      this.y = topo - h;
    });
    this.y -= 14;
  }

  /** Tabela com cabeçalho repetido nas páginas seguintes e células com quebra de linha. */
  tabela(cols: Coluna[], linhas: string[][], o: { tam?: number } = {}) {
    const tam = o.tam ?? 8.8;
    const soma = cols.reduce((s, c) => s + c.peso, 0);
    const ws = cols.map((c) => (c.peso / soma) * CW);
    const xs = ws.map((_, i) => M + ws.slice(0, i).reduce((s, w) => s + w, 0));
    const lh = tam * 1.4;
    const x = (i: number, l: string, f: PDFFont) => {
      const a = cols[i].alinhar ?? "esq";
      const lw = f.widthOfTextAtSize(seguro(l), tam);
      return a === "dir" ? xs[i] + ws[i] - 7 - lw : a === "centro" ? xs[i] + (ws[i] - lw) / 2 : xs[i] + 7;
    };
    const cab = () => {
      this.garantir(40);
      const topo = this.y;
      this.pagina.drawRectangle({ x: M, y: topo - 22, width: CW, height: 22, color: COR.ink });
      cols.forEach((c, i) => this.pagina.drawText(seguro(c.titulo), { x: x(i, c.titulo, this.negrito), y: topo - 15, size: tam - 0.6, font: this.negrito, color: COR.branco }));
      this.y = topo - 22;
    };
    // tabelas curtas ficam inteiras na mesma página; as longas pelo menos com o cabeçalho e as 2 primeiras linhas
    const alturas = linhas.map((cel) => Math.max(...cel.map((c, i) => this.linhas(c, ws[i] - 14, tam).length)) * lh + 9);
    const total = alturas.reduce((a, b) => a + b, 0);
    this.garantir(22 + (total <= 340 ? total : alturas.slice(0, 2).reduce((a, b) => a + b, 0)));
    cab();
    linhas.forEach((cel, idx) => {
      const ls = cel.map((c, i) => this.linhas(c, ws[i] - 14, tam, i === 0 && cols.length > 2 ? this.fonte : this.fonte));
      const h = Math.max(...ls.map((l) => l.length)) * lh + 9;
      if (this.y - h < BASE) {
        this.novaPagina();
        cab();
      }
      const topo = this.y;
      if (idx % 2 === 1) this.pagina.drawRectangle({ x: M, y: topo - h, width: CW, height: h, color: COR.zebra });
      ls.forEach((cl, i) => cl.forEach((l, k) => this.pagina.drawText(seguro(l), { x: x(i, l, this.fonte), y: topo - 5 - tam - k * lh + 1, size: tam, font: this.fonte, color: COR.ink })));
      this.pagina.drawLine({ start: { x: M, y: topo - h }, end: { x: LARG - M, y: topo - h }, thickness: 0.4, color: COR.linha });
      this.y = topo - h;
    });
    this.y -= 16;
  }

  /** Barra de percentagem: rótulo à esquerda, valor alinhado à direita na mesma linha, barra de largura total por baixo. */
  barra(rotulo: string, pct: number, valor: string, destaque = false) {
    const f = destaque ? this.negrito : this.fonte;
    const vw = this.negrito.widthOfTextAtSize(seguro(valor), 9);
    const ls = this.linhas(rotulo, CW - vw - 16, 9.5, f);
    this.garantir(ls.length * 13 + 20);
    this.y -= 10;
    ls.forEach((l, i) => {
      this.escrever(l, M, 9.5, f, COR.ink);
      if (i === 0) this.pagina.drawText(seguro(valor), { x: LARG - M - vw, y: this.y, size: 9, font: this.negrito, color: destaque ? COR.brand : COR.ink });
      this.y -= 13;
    });
    this.y += 4;
    this.pagina.drawRectangle({ x: M, y: this.y - 7, width: CW, height: 5, color: COR.linha });
    this.pagina.drawRectangle({ x: M, y: this.y - 7, width: Math.max(0, Math.min(1, pct / 100)) * CW, height: 5, color: destaque ? COR.brand : rgb(0.42, 0.55, 0.78) });
    this.y -= 14;
  }

  /** Item destacado (desafio, sugestão): barra lateral por prioridade, título, etiqueta à direita e corpo. */
  item(o: { titulo: string; etiqueta?: string; cor?: Cor; corpo?: string; nota?: string }) {
    const cor = o.cor ?? COR.brand;
    const et = o.etiqueta ? seguro(o.etiqueta.toUpperCase()) : "";
    const ew = et ? this.negrito.widthOfTextAtSize(et, 7.5) : 0;
    const tl = this.linhas(o.titulo, CW - 28 - (ew ? ew + 12 : 0), 10.5, this.negrito);
    const cl = o.corpo ? this.linhas(o.corpo, CW - 28, 9.3) : [];
    const nl = o.nota ? this.linhas(o.nota, CW - 28, 8.5) : [];
    // posições (distância ao topo) de cada linha de texto
    const pos: { t: string; c: number; kind: "t" | "c" | "n" }[] = [];
    let cur = 18;
    for (const l of tl) {
      pos.push({ t: l, c: cur, kind: "t" });
      cur += 15;
    }
    cur -= 1;
    for (const l of cl) {
      pos.push({ t: l, c: cur, kind: "c" });
      cur += 13.4;
    }
    if (nl.length) cur += 1;
    for (const l of nl) {
      pos.push({ t: l, c: cur, kind: "n" });
      cur += 12.4;
    }
    const ultimo = pos[pos.length - 1];
    const h = ultimo.c + 11;
    this.garantir(h + 8);
    const topo = this.y;
    this.pagina.drawRectangle({ x: M, y: topo - h, width: CW, height: h, color: COR.zebra, borderColor: COR.linha, borderWidth: 0.5 });
    this.pagina.drawRectangle({ x: M, y: topo - h, width: 3.5, height: h, color: cor });
    for (const q of pos) {
      const f = q.kind === "t" ? this.negrito : this.fonte;
      const tam = q.kind === "t" ? 10.5 : q.kind === "c" ? 9.3 : 8.5;
      this.pagina.drawText(seguro(q.t), { x: M + 14, y: topo - q.c, size: tam, font: f, color: q.kind === "n" ? COR.muted : COR.ink });
    }
    if (et) this.pagina.drawText(et, { x: LARG - M - 10 - ew, y: topo - 18 + 1, size: 7.5, font: this.negrito, color: cor });
    this.y = topo - h - 8;
  }

  /** Quadro SWOT 2×2: cada quadrante com título, contagem e itens com marcadores. */
  swot(quadros: { rot: string; cor: Cor; itens: string[] }[]) {
    const gap = 10;
    const w = (CW - gap) / 2;
    for (let r = 0; r < quadros.length; r += 2) {
      const par = quadros.slice(r, r + 2);
      const alt = (q: (typeof par)[number]) => 34 + q.itens.reduce((s, t) => s + this.linhas(t, w - 34, 9).length * 12.6 + 4, 0);
      const h = Math.max(...par.map(alt), 56);
      this.garantir(h + 10);
      const topo = this.y;
      par.forEach((q, k) => {
        const x = M + k * (w + gap);
        this.pagina.drawRectangle({ x, y: topo - h, width: w, height: h, color: COR.zebra, borderColor: q.cor, borderWidth: 1 });
        this.pagina.drawRectangle({ x, y: topo - 22, width: w, height: 22, color: q.cor });
        this.pagina.drawText(seguro(`${q.rot} (${q.itens.length})`), { x: x + 10, y: topo - 15, size: 10, font: this.negrito, color: COR.branco });
        let yy = topo - 38;
        if (!q.itens.length) this.pagina.drawText("Sem itens.", { x: x + 10, y: yy, size: 9, font: this.fonte, color: COR.muted });
        for (const t of q.itens) {
          this.linhas(t, w - 34, 9).forEach((l, i) => {
            if (i === 0) this.pagina.drawText("•", { x: x + 10, y: yy, size: 9, font: this.negrito, color: q.cor });
            this.pagina.drawText(seguro(l), { x: x + 22, y: yy, size: 9, font: this.fonte, color: COR.ink });
            yy -= 12.6;
          });
          yy -= 4;
        }
      });
      this.y = topo - h - 12;
    }
  }

  // ------------------------------------------------------------------------------------------ fecho

  /** Acrescenta cabeçalho corrente, rodapé e numeração a todas as páginas e devolve o PDF. */
  async fechar(): Promise<Uint8Array> {
    const ps = this.doc.getPages();
    const rodape = seguro("Universidade Gregório Semedo · GAE · Documento confidencial");
    ps.forEach((p, i) => {
      if (i > 0) {
        p.drawText(seguro(`PGAE · ${this.cabecalho}`), { x: M, y: ALT - 36, size: 8, font: this.fonte, color: COR.muted });
        const c = seguro(this.classificacao.split(".")[0].toUpperCase());
        const cw = this.negrito.widthOfTextAtSize(c, 7);
        p.drawText(c, { x: LARG - M - cw, y: ALT - 36, size: 7, font: this.negrito, color: COR.crit });
        p.drawLine({ start: { x: M, y: ALT - 43 }, end: { x: LARG - M, y: ALT - 43 }, thickness: 0.6, color: COR.linha });
      }
      p.drawLine({ start: { x: M, y: 46 }, end: { x: LARG - M, y: 46 }, thickness: 0.6, color: COR.linha });
      p.drawText(rodape, { x: M, y: 32, size: 7.5, font: this.fonte, color: COR.muted });
      const pg = `Página ${i + 1} de ${ps.length}`;
      p.drawText(pg, { x: LARG - M - this.fonte.widthOfTextAtSize(pg, 8), y: 32, size: 8, font: this.negrito, color: COR.ink });
    });
    return this.doc.save();
  }
}
