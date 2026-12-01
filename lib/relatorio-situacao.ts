// Relatórios para apresentação: situação geral (ocorrências, desafios, SWOT, sugestões) e resultados de um inquérito.
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import type { Sql } from "postgres";
import { EMBLEMA_PNG_BASE64 } from "./brand-data.ts";
import { painelDesafios, QUADRANTE_LABEL, QUADRANTES } from "./desafios-core.ts";
import { resultados, visaoInquerito, type VisaoInquerito } from "./inqueritos-core.ts";

const LARG = 595.28;
const ALT = 841.89;
const M = 40;
const COR = { ink: rgb(0.063, 0.086, 0.169), muted: rgb(0.357, 0.38, 0.471), brand: rgb(0, 0.29, 0.678), linha: rgb(0.863, 0.847, 0.8), fundo: rgb(0.984, 0.98, 0.965) };
const QCOR = { FORCA: rgb(0.082, 0.502, 0.239), FRAQUEZA: rgb(0.706, 0.325, 0.035), OPORTUNIDADE: rgb(0, 0.29, 0.678), AMEACA: rgb(0.725, 0.11, 0.11) };

/** Helvetica (WinAnsi) não tem alguns símbolos: troca por equivalentes ASCII. */
const seguro = (s: string) => s.replace(/≥/g, ">=").replace(/≤/g, "<=").replace(/[–—]/g, "-").replace(/[^\x20-\x7E -ÿ]/g, "?");

class Pdf {
  doc!: PDFDocument;
  fonte!: PDFFont;
  negrito!: PDFFont;
  pagina!: PDFPage;
  y = 0;

  static async criar(titulo: string, subtitulo: string, linhaMeta: string) {
    const p = new Pdf();
    p.doc = await PDFDocument.create();
    p.doc.setTitle(titulo);
    p.doc.setProducer("PGAE");
    p.fonte = await p.doc.embedFont(StandardFonts.Helvetica);
    p.negrito = await p.doc.embedFont(StandardFonts.HelveticaBold);
    p.pagina = p.doc.addPage([LARG, ALT]);
    p.pagina.drawRectangle({ x: 0, y: ALT - 70, width: LARG, height: 70, color: COR.ink });
    const emb = await p.doc.embedPng(Buffer.from(EMBLEMA_PNG_BASE64, "base64"));
    p.pagina.drawImage(emb, { x: M, y: ALT - 61, width: 52, height: 52 });
    p.pagina.drawText("PGAE", { x: M + 62, y: ALT - 38, size: 22, font: p.negrito, color: rgb(1, 1, 1) });
    p.pagina.drawText(seguro("Universidade Gregório Semedo - Gabinete de Apoio ao Estudante"), { x: M + 62, y: ALT - 56, size: 9, font: p.fonte, color: rgb(0.85, 0.85, 0.9) });
    p.y = ALT - 100;
    p.texto(titulo, 18, p.negrito);
    p.y -= 20;
    p.texto(subtitulo, 11, p.negrito, COR.brand);
    p.y -= 14;
    p.texto(linhaMeta, 9, p.fonte, COR.muted);
    p.y -= 24;
    return p;
  }

  texto(t: string, tam = 10, f: PDFFont = this.fonte, cor = COR.ink, x = M) {
    this.pagina.drawText(seguro(t), { x, y: this.y, size: tam, font: f, color: cor });
  }

  garantir(h: number) {
    if (this.y - h < M + 24) {
      this.pagina = this.doc.addPage([LARG, ALT]);
      this.y = ALT - M;
    }
  }

  linhas(t: string, larg: number, tam: number, f: PDFFont = this.fonte): string[] {
    const palavras = seguro(t).split(/\s+/).filter(Boolean);
    const out: string[] = [];
    let l = "";
    for (const w of palavras) {
      const teste = l ? `${l} ${w}` : w;
      if (f.widthOfTextAtSize(teste, tam) > larg && l) {
        out.push(l);
        l = w;
      } else l = teste;
    }
    if (l) out.push(l);
    return out;
  }

  paragrafo(t: string, tam = 9.5, cor = COR.ink, x = M, larg = LARG - 2 * M, f: PDFFont = this.fonte) {
    for (const l of this.linhas(t, larg, tam, f)) {
      this.garantir(tam + 4);
      this.texto(l, tam, f, cor, x);
      this.y -= tam + 3;
    }
  }

  secao(t: string) {
    this.garantir(40);
    this.y -= 6;
    this.texto(t, 13, this.negrito);
    this.y -= 7;
    this.pagina.drawLine({ start: { x: M, y: this.y }, end: { x: LARG - M, y: this.y }, thickness: 1, color: COR.linha });
    this.y -= 16;
  }

  barra(rotulo: string, pct: number, valor: string) {
    const larg = LARG - 2 * M;
    const ls = this.linhas(rotulo, larg - 90, 9);
    this.garantir(ls.length * 12 + 14);
    for (const l of ls) {
      this.texto(l, 9);
      this.y -= 12;
    }
    this.pagina.drawRectangle({ x: M, y: this.y - 2, width: larg - 80, height: 7, color: COR.linha });
    this.pagina.drawRectangle({ x: M, y: this.y - 2, width: Math.max(0, Math.min(1, pct / 100)) * (larg - 80), height: 7, color: COR.brand });
    this.texto(valor, 9, this.negrito, COR.ink, M + larg - 72);
    this.y -= 16;
  }

  async fechar(): Promise<Uint8Array> {
    const ps = this.doc.getPages();
    ps.forEach((p, i) => p.drawText(`PGAE · UGS · Página ${i + 1} de ${ps.length}`, { x: M, y: 22, size: 8, font: this.fonte, color: COR.muted }));
    return this.doc.save();
  }
}

const dataPt = () => new Date().toLocaleString("pt-AO", { timeZone: "Africa/Luanda" });
const ESTADO: Record<string, string> = { NOVO: "Novo", EM_ANALISE: "Em análise", ENCAMINHADO_DIRECAO: "Encaminhado à Direção", RESOLVIDO: "Resolvido", ARQUIVADO: "Arquivado" };
const CATEGORIA: Record<string, string> = { DIDATICA: "Didática", AVALIACAO: "Avaliações", ASSIDUIDADE: "Assiduidade", INFRAESTRUTURA: "Infraestrutura", TECNOLOGIA: "Tecnologia", ADMINISTRATIVO: "Administrativo", CONDUTA: "Conduta", OUTRO: "Outro" };
const ORIGEM: Record<string, string> = { DELEGADO: "Delegados", GAE: "GAE", INQUERITO: "Inquéritos" };
const ABERTOS = ["NOVO", "EM_ANALISE", "ENCAMINHADO_DIRECAO"];

const PUBLICO: Record<string, string> = { ESTUDANTES: "Estudantes", DELEGADOS: "Delegados" };
const dataIso = (d: string | null) => (d ? d.split("-").reverse().join("/") : "-");

/** Linha "rótulo: valor" com o valor alinhado e quebrado em linhas. */
function kv(p: Pdf, k: string, v: string) {
  const ls = p.linhas(v, LARG - 2 * M - 130, 9.5);
  p.garantir(ls.length * 13 + 4);
  p.texto(k, 9, p.negrito, COR.muted);
  for (const l of ls) {
    p.texto(l, 9.5, p.fonte, COR.ink, M + 130);
    p.y -= 13;
  }
}

/** Caixas com números (as mesmas do painel do GAE). */
function caixas(p: Pdf, itens: { rot: string; val: string }[]) {
  const n = itens.length;
  const gap = 8;
  const w = (LARG - 2 * M - gap * (n - 1)) / n;
  p.garantir(52);
  const topo = p.y;
  itens.forEach((it, i) => {
    const x = M + i * (w + gap);
    p.pagina.drawRectangle({ x, y: topo - 44, width: w, height: 44, color: COR.fundo, borderColor: COR.linha, borderWidth: 0.8 });
    p.pagina.drawText(seguro(it.val), { x: x + 8, y: topo - 24, size: 15, font: p.negrito, color: COR.brand });
    p.pagina.drawText(seguro(it.rot), { x: x + 8, y: topo - 38, size: 7, font: p.fonte, color: COR.muted });
  });
  p.y = topo - 56;
}

/** Vista geral do inquérito: contexto, objetivo, período e quem participou, antes dos resultados. */
function vistaGeralInquerito(p: Pdf, v: VisaoInquerito) {
  p.secao("Vista geral do inquérito");
  caixas(p, [
    { rot: "Respostas", val: String(v.respostas) },
    { rot: `Faculdades (de ${v.estrutura.faculdades})`, val: String(v.faculdades.length) },
    { rot: `Cursos (de ${v.estrutura.cursos})`, val: String(v.cursos.length) },
    { rot: "Turmas registadas", val: String(v.estrutura.turmas) },
    { rot: "Estudantes (aprox.)", val: `~${v.estrutura.estudantesAprox}` },
  ]);
  kv(p, "Inquérito", `${v.titulo} (ref. ${v.referencia})`);
  if (v.descricao) kv(p, "Descrição", v.descricao);
  if (v.introducao) kv(p, "Objetivo / introdução", v.introducao);
  kv(p, "Dirigido a", `${PUBLICO[v.publico] ?? v.publico} · ${v.ambito === "GERAL" ? "toda a universidade" : `faculdade ${v.faculdadeAlvo ?? ""}`}`);
  const periodo = !v.primeiraResposta ? "sem respostas" : v.primeiraResposta === v.ultimaResposta ? dataIso(v.primeiraResposta) : `${dataIso(v.primeiraResposta)} a ${dataIso(v.ultimaResposta)}`;
  kv(p, "Realização", `${periodo} (criado em ${v.criadoEm})`);
  kv(p, "Recolha", `${v.respostas} respostas${v.respostasPapel ? `, ${v.respostasPapel} recolhidas em papel e importadas` : ""}; ${v.perguntas} perguntas${v.origem === "PDF" ? " (importadas de PDF)" : ""}`);
  if (v.temas.length) kv(p, "Temas", v.temas.join("; "));
  if (v.faculdades.length) kv(p, "Faculdades", v.faculdades.map((x) => `${x.sigla} (${x.respostas})`).join(", "));
  if (v.cursos.length) kv(p, "Cursos", v.cursos.map((x) => `${x.codigo} (${x.respostas})`).join(", "));
  p.paragrafo("O número de estudantes é aproximado: resulta das estimativas indicadas pelos delegados de cada turma, não de uma contagem oficial.", 8, COR.muted);
  p.y -= 4;
}

export async function montarSituacao(sql: Sql) {
  const [{ total }] = await sql`SELECT COUNT(*)::int AS total FROM auditorias_sala`;
  const cont = async (col: "estado" | "categoria" | "origem") => {
    const rows = col === "estado" ? await sql`SELECT estado AS k, COUNT(*)::int AS n FROM auditorias_sala GROUP BY 1 ORDER BY 2 DESC`
      : col === "categoria" ? await sql`SELECT categoria AS k, COUNT(*)::int AS n FROM auditorias_sala GROUP BY 1 ORDER BY 2 DESC`
      : await sql`SELECT origem AS k, COUNT(*)::int AS n FROM auditorias_sala GROUP BY 1 ORDER BY 2 DESC`;
    return rows.map((r) => ({ chave: r.k as string, n: r.n as number }));
  };
  const abertas = await sql`
    SELECT a.titulo, a.local, a.gravidade, a.estado, f.sigla AS faculdade
    FROM auditorias_sala a JOIN turmas t ON t.id = a.turma_id JOIN cursos c ON c.id = t.curso_id JOIN faculdades f ON f.id = c.faculdade_id
    WHERE a.estado = ANY(${ABERTOS})
    ORDER BY CASE a.gravidade WHEN 'CRITICA' THEN 0 WHEN 'ALTA' THEN 1 WHEN 'MEDIA' THEN 2 ELSE 3 END, a.id DESC LIMIT 15`;
  const [ult] = await sql`SELECT i.id FROM inqueritos i WHERE EXISTS (SELECT 1 FROM inquerito_respostas r WHERE r.inquerito_id = i.id) ORDER BY i.id DESC LIMIT 1`;
  return {
    geradoEm: dataPt(),
    ocorrencias: { total, porEstado: await cont("estado"), porCategoria: await cont("categoria"), porOrigem: await cont("origem"), abertas },
    painel: await painelDesafios(sql),
    inquerito: ult ? await resultados(sql, ult.id) : null,
    visao: ult ? await visaoInquerito(sql, ult.id) : null,
  };
}

export type Situacao = Awaited<ReturnType<typeof montarSituacao>>;

export async function paraPdfSituacao(s: Situacao): Promise<Uint8Array> {
  const p = await Pdf.criar("Relatório de situação", "Ocorrências, desafios, análise SWOT e sugestões de melhoria", `Gerado em ${s.geradoEm}`);
  const oc = s.ocorrencias;

  if (s.visao) vistaGeralInquerito(p, s.visao);

  p.secao(`Ocorrências (${oc.total})`);
  if (oc.total === 0) p.paragrafo("Ainda não há ocorrências registadas.", 9.5, COR.muted);
  for (const e of oc.porEstado) p.barra(ESTADO[e.chave] ?? e.chave, (e.n / oc.total) * 100, `${e.n}`);
  p.paragrafo("Por categoria", 9, COR.muted, M, LARG - 2 * M, p.negrito);
  for (const c of oc.porCategoria) p.barra(CATEGORIA[c.chave] ?? c.chave, (c.n / oc.total) * 100, `${c.n}`);
  p.paragrafo("Por origem do registo", 9, COR.muted, M, LARG - 2 * M, p.negrito);
  for (const c of oc.porOrigem) p.barra(ORIGEM[c.chave] ?? c.chave, (c.n / oc.total) * 100, `${c.n}`);
  if (oc.abertas.length) {
    p.paragrafo("Ocorrências em aberto (mais graves primeiro)", 9, COR.muted, M, LARG - 2 * M, p.negrito);
    for (const a of oc.abertas) {
      p.paragrafo(`[${a.faculdade}] ${a.titulo}${a.local ? ` - ${a.local}` : ""}  (${String(a.gravidade).toLowerCase()}, ${(ESTADO[a.estado] ?? a.estado).toLowerCase()})`, 9);
    }
  }

  p.secao("Desafios");
  if (s.painel.desafios.length === 0) p.paragrafo("Sem desafios registados.", 9.5, COR.muted);
  for (const d of s.painel.desafios) {
    p.paragrafo(`${d.titulo}  [prioridade ${String(d.prioridade).toLowerCase()}]`, 10, COR.ink, M, LARG - 2 * M, p.negrito);
    if (d.evidencia) p.paragrafo(d.evidencia, 9, COR.muted);
    p.y -= 4;
  }

  p.secao("Análise SWOT");
  const larg = (LARG - 2 * M - 10) / 2;
  for (const par of [["FORCA", "FRAQUEZA"], ["OPORTUNIDADE", "AMEACA"]] as const) {
    const blocos = par.map((q) => ({ q, itens: s.painel.swot.filter((x) => x.quadrante === q) }));
    const altura = (b: (typeof blocos)[number]) => 24 + b.itens.reduce((h, i) => h + p.linhas(`${i.texto}${i.evidencia ? ` (${i.evidencia})` : ""}`, larg - 20, 8.5).length * 11.5 + 3, 0);
    const h = Math.max(...blocos.map(altura), 40);
    p.garantir(h + 10);
    blocos.forEach((b, k) => {
      const x = M + k * (larg + 10);
      p.pagina.drawRectangle({ x, y: p.y - h + 12, width: larg, height: h, color: COR.fundo, borderColor: QCOR[b.q], borderWidth: 1.2 });
      p.pagina.drawText(QUADRANTE_LABEL[b.q], { x: x + 10, y: p.y - 4, size: 11, font: p.negrito, color: QCOR[b.q] });
      let yy = p.y - 20;
      for (const i of b.itens) {
        for (const l of p.linhas(`${i.texto}${i.evidencia ? ` (${i.evidencia})` : ""}`, larg - 20, 8.5)) {
          p.pagina.drawText(`${l}`, { x: x + 10, y: yy, size: 8.5, font: p.fonte, color: COR.ink });
          yy -= 11.5;
        }
        yy -= 3;
      }
    });
    p.y -= h + 6;
  }

  p.secao("Sugestões de melhoria");
  if (s.painel.sugestoes.length === 0) p.paragrafo("Sem sugestões registadas.", 9.5, COR.muted);
  for (const g of s.painel.sugestoes) {
    p.paragrafo(`${g.titulo}  [prioridade ${String(g.prioridade).toLowerCase()}]`, 10, COR.ink, M, LARG - 2 * M, p.negrito);
    if (g.descricao) p.paragrafo(g.descricao, 9);
    if (g.desafio) p.paragrafo(`Responde ao desafio: ${g.desafio}`, 8.5, COR.muted);
    p.y -= 4;
  }

  if (s.inquerito) {
    p.secao(`Inquérito: ${s.inquerito.inquerito.titulo} (${s.inquerito.totalRespostas} respostas)`);
    for (const q of s.inquerito.perguntas.filter((x) => x.opcoes.length > 0).slice(0, 4)) {
      p.paragrafo(`${q.ordem}. ${q.texto}`, 9.5, COR.ink, M, LARG - 2 * M, p.negrito);
      for (const o of q.opcoes) p.barra(o.texto, o.pct, `${o.total} · ${o.pct.toFixed(0)} %`);
    }
  }
  p.paragrafo("Os modelos de desafios, SWOT e sugestões foram gerados a partir dos dados e devem ser revistos pelo GAE antes de serem apresentados como conclusões.", 8, COR.muted);
  return p.fechar();
}

export async function paraPdfInquerito(sql: Sql, id: number, f: { faculdadeId?: number | null; de?: string | null; ate?: string | null } = {}): Promise<Uint8Array | null> {
  const r = await resultados(sql, id, f);
  if (!r) return null;
  const p = await Pdf.criar(r.inquerito.titulo, `Resultados do inquérito · ${r.inquerito.referencia}`, `${r.totalRespostas} respostas · gerado em ${dataPt()}`);
  const v = await visaoInquerito(sql, id, f);
  if (v) vistaGeralInquerito(p, v);
  p.secao("Resultados");
  for (const q of r.perguntas) {
    p.garantir(60);
    p.paragrafo(`${q.ordem}. ${q.texto}`, 10, COR.ink, M, LARG - 2 * M, p.negrito);
    p.paragrafo(`${q.respondentes} resposta(s)`, 8.5, COR.muted);
    for (const o of q.opcoes) p.barra(o.texto, o.pct, `${o.total} · ${o.pct.toFixed(0)} %`);
    for (const t of q.outras) p.paragrafo(`Outra: ${t}`, 9);
    if (q.tipo === "TEXTO") {
      if (q.textosOcultos) p.paragrafo("Amostra insuficiente para preservação do anonimato (< 5 respostas): textos não apresentados.", 8.5, COR.muted);
      for (const t of q.textos) p.paragrafo(`- ${t}`, 9);
    }
    p.y -= 6;
  }
  return p.fechar();
}
