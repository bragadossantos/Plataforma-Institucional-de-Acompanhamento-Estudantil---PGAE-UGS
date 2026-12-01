// Relatório executivo para a Direção: modelo de dados, CSV e PDF.
// O modelo só contém o que o dashboard já mostra, com a barreira k ≥ 5 (sem comentários, sem alunos).
import type { Sql } from "postgres";
import { alertasCriticosAbertos, calcularKpis, rankingDocentes, type Filtros, type Kpis, type LinhaDocente } from "./bi-core.ts";
import { AVISO_AMOSTRA, CLASSE_LABEL, K_MIN } from "./bi-metrics.ts";
import { COR, Doc, type Coluna } from "./pdf-doc.ts";

export type Relatorio = {
  ciclo: { titulo: string; semestre: string; inicio: string; fim: string };
  filtros: string;
  geradoEm: string;
  kpis: Kpis;
  ranking: LinhaDocente[];
  alertasCriticos: { titulo: string; turma: string }[];
};

const dataPt = (d: Date | string) =>
  new Date(d).toLocaleDateString("pt-AO", { timeZone: "Africa/Luanda", day: "2-digit", month: "2-digit", year: "numeric" });

export async function montarRelatorio(sql: Sql, f: Filtros): Promise<Relatorio | null> {
  const [c] = await sql`SELECT titulo, semestre_letivo, data_inicio, data_fim FROM ciclos_avaliacao WHERE id = ${f.cicloId}`;
  if (!c) return null;

  const partes: string[] = [];
  if (f.faculdadeId) partes.push(`Faculdade: ${(await sql`SELECT sigla FROM faculdades WHERE id = ${f.faculdadeId}`)[0]?.sigla ?? "?"}`);
  if (f.cursoId) partes.push(`Curso: ${(await sql`SELECT codigo FROM cursos WHERE id = ${f.cursoId}`)[0]?.codigo ?? "?"}`);
  if (f.turmaId) {
    const [t] = await sql`SELECT c.codigo || t.ano_curricular || t.designacao AS nome FROM turmas t JOIN cursos c ON c.id = t.curso_id WHERE t.id = ${f.turmaId}`;
    partes.push(`Turma: ${t?.nome ?? "?"}`);
  }

  const ranking = await rankingDocentes(sql, f);
  const kpis = await calcularKpis(sql, f, ranking);
  const alertas = await alertasCriticosAbertos(sql, f);

  return {
    ciclo: { titulo: c.titulo, semestre: c.semestre_letivo, inicio: dataPt(c.data_inicio), fim: dataPt(c.data_fim) },
    filtros: partes.length ? partes.join(" · ") : "Toda a universidade",
    geradoEm: new Date().toLocaleString("pt-AO", { timeZone: "Africa/Luanda" }),
    kpis,
    ranking,
    // Só título e turma: nunca descrição, autor nem docente.
    alertasCriticos: alertas.map((a) => ({ titulo: a.titulo, turma: a.turma })),
  };
}

// ----------------------------------------------------------------------------- CSV

/** Evita injeção de fórmulas em Excel/LibreOffice: células que começam por = + - @ são prefixadas. */
export function celulaCsv(v: string | number | null): string {
  if (v === null || v === undefined) return "";
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const num = (n: number | null, d = 2) => (n === null ? "" : n.toFixed(d).replace(".", ","));

/** CSV para Excel em português: separador ";", decimais com vírgula, BOM UTF-8. */
export function paraCsv(r: Relatorio): string {
  const cab = ["Ciclo", "Semestre", "Turma", "Disciplina", "Docente", "Votos", "IDD", "Didática", "Avaliações", "Pontualidade", "Comunicação", "Classificação"];
  const linhas = r.ranking.map((l) => [
    r.ciclo.titulo,
    r.ciclo.semestre,
    l.turma,
    l.disciplina,
    l.docente,
    l.votos,
    num(l.idd),
    num(l.didatica),
    num(l.avaliacao),
    num(l.pontualidade),
    num(l.comunicacao),
    l.visivel && l.classe ? CLASSE_LABEL[l.classe] : AVISO_AMOSTRA,
  ]);
  const corpo = [cab, ...linhas].map((l) => l.map(celulaCsv).join(";")).join("\r\n");
  return `﻿${corpo}\r\n`;
}

// ----------------------------------------------------------------------------- PDF

const CLASSIFICACAO =
  "Documento confidencial. Contém dados agregados e anonimizados, destinados à análise e à tomada de decisão pela Direção. Não divulgar fora das estruturas autorizadas.";
const idd = (v: number | null) => (v === null ? "-" : v.toFixed(2).replace(".", ","));

export async function paraPdf(r: Relatorio): Promise<Uint8Array> {
  const k = r.kpis;
  const d = await Doc.criar({
    tipo: "Relatório institucional",
    titulo: "Relatório para a Direção",
    subtitulo: `${r.ciclo.titulo} · ${r.ciclo.semestre}`,
    cabecalho: `Relatório para a Direção · ${r.ciclo.titulo}`,
    tituloDocumento: `Relatório para a Direção - ${r.ciclo.titulo}`,
    classificacao: CLASSIFICACAO,
    meta: [
      ["Votação", `${r.ciclo.titulo} (${r.ciclo.semestre})`],
      ["Período", `${r.ciclo.inicio} a ${r.ciclo.fim}`],
      ["Âmbito do relatório", r.filtros],
      ["Gerado em", r.geradoEm],
    ],
  });
  let n = 0;
  const sec = (t: string) => d.seccao(`${++n}.`, t);

  sec("Resumo");
  d.caixas([
    { rot: "Taxa de adesão", val: `${k.adesaoGlobal.toFixed(0)} %` },
    { rot: "Média pedagógica", val: idd(k.mediaPedagogica) },
    { rot: "Docentes em destaque", val: String(k.docentesDestaque) },
    { rot: "Alertas críticos abertos", val: String(k.alertasCriticosAbertos) },
  ]);
  d.paragrafo(
    `Participaram ${k.votosUnicos} de ${k.alunosEstimados} alunos (valor aproximado, estimado pelos delegados de cada turma), o que corresponde a uma taxa de adesão de ${k.adesaoGlobal.toFixed(0)} %.`,
    { cor: COR.muted, tam: 9.3 },
  );

  const linhasDocentes = (ls: LinhaDocente[]) =>
    ls.map((l) => [
      `${l.docente}\n${l.disciplina}`,
      l.turma,
      String(l.votos),
      idd(l.idd),
      l.visivel && l.classe ? CLASSE_LABEL[l.classe] : `Amostra insuficiente (< ${K_MIN} votos)`,
    ]);
  const colunas: Coluna[] = [
    { titulo: "Docente / disciplina", peso: 5 },
    { titulo: "Turma", peso: 1.4 },
    { titulo: "Votos", peso: 1, alinhar: "dir" },
    { titulo: "IDD", peso: 1, alinhar: "dir" },
    { titulo: "Classificação", peso: 3 },
  ];

  const destaque = r.ranking.filter((l) => l.classe === "DESTAQUE");
  sec("Docentes em destaque (IDD ≥ 4,20)");
  if (!destaque.length) d.paragrafo("Nenhum docente com IDD ≥ 4,20 e pelo menos 5 votos neste filtro.", { cor: COR.muted });
  else d.tabela(colunas, linhasDocentes(destaque));

  const alertasPed = r.ranking.filter((l) => l.classe === "ALERTA");
  sec("Alertas pedagógicos (IDD < 3,00)");
  if (!alertasPed.length) d.paragrafo("Sem alertas pedagógicos neste filtro.", { cor: COR.muted });
  else d.tabela(colunas, linhasDocentes(alertasPed));

  sec("Ocorrências críticas abertas");
  if (!r.alertasCriticos.length) d.paragrafo("Sem ocorrências críticas abertas neste filtro.", { cor: COR.muted });
  else
    d.tabela(
      [{ titulo: "Turma", peso: 1.4 }, { titulo: "Ocorrência", peso: 6 }],
      r.alertasCriticos.map((a) => [a.turma, a.titulo]),
    );

  sec("Todos os docentes avaliados");
  if (!r.ranking.length) d.paragrafo("Ainda não há votos neste ciclo e filtro.", { cor: COR.muted });
  else d.tabela(colunas, linhasDocentes(r.ranking));

  sec("Notas e limitações");
  d.lista(
    [
      `Por proteção do anonimato dos estudantes, médias e classificações só são apresentadas quando existem pelo menos ${K_MIN} votos válidos.`,
      "Os votos são anónimos: não é possível identificar quem votou nem relacionar um voto com um estudante.",
      "O IDD é o índice de desempenho docente, calculado a partir das dimensões avaliadas pelos estudantes (didática, avaliação, pontualidade e comunicação).",
      "O número de estudantes é aproximado, com base nas estimativas dos delegados.",
    ],
    { tam: 9.3 },
  );
  return d.fechar();
}
