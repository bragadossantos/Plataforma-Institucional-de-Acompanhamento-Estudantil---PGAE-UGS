// Relatórios institucionais: situação geral (ocorrências, desafios, SWOT, sugestões) e resultados de um inquérito.
import type { Sql } from "postgres";
import { painelDesafios, QUADRANTE_LABEL, QUADRANTES } from "./desafios-core.ts";
import { resultados, visaoInquerito, type VisaoInquerito } from "./inqueritos-core.ts";
import { COR, Doc } from "./pdf-doc.ts";

const CLASSIFICACAO =
  "Documento confidencial. Contém dados agregados e anonimizados, destinados à análise e à tomada de decisão pelo GAE e pela Direção. Não divulgar fora das estruturas autorizadas.";
const dataPt = () => new Date().toLocaleString("pt-AO", { timeZone: "Africa/Luanda" });
const ESTADO: Record<string, string> = { NOVO: "Novo", EM_ANALISE: "Em análise", ENCAMINHADO_DIRECAO: "Encaminhado à Direção", RESOLVIDO: "Resolvido", ARQUIVADO: "Arquivado" };
const CATEGORIA: Record<string, string> = { DIDATICA: "Didática", AVALIACAO: "Avaliações", ASSIDUIDADE: "Assiduidade", INFRAESTRUTURA: "Infraestrutura", TECNOLOGIA: "Tecnologia", ADMINISTRATIVO: "Administrativo", CONDUTA: "Conduta", OUTRO: "Outro" };
const ORIGEM: Record<string, string> = { DELEGADO: "Delegados", GAE: "GAE", INQUERITO: "Inquéritos dos estudantes" };
const GRAV: Record<string, string> = { BAIXA: "Baixa", MEDIA: "Média", ALTA: "Alta", CRITICA: "Crítica" };
const PRIO: Record<string, string> = { ALTA: "alta", MEDIA: "média", BAIXA: "baixa" };
const PUBLICO: Record<string, string> = { ESTUDANTES: "Estudantes", DELEGADOS: "Delegados de turma" };
const ESTADO_SUG: Record<string, string> = { PROPOSTA: "Proposta", EM_CURSO: "Em curso", CONCLUIDA: "Concluída" };
const ORDEM_ESTADO = ["NOVO", "EM_ANALISE", "ENCAMINHADO_DIRECAO", "RESOLVIDO", "ARQUIVADO"];
const ABERTOS = ["NOVO", "EM_ANALISE", "ENCAMINHADO_DIRECAO"];
const corPrio = (p: string) => (p === "ALTA" ? COR.crit : p === "MEDIA" ? COR.aviso : COR.ok);
const dataIso = (d: string | null) => (d ? d.split("-").reverse().join("/") : "-");
const pct = (n: number) => `${n.toFixed(0)} %`;
const QCOR = { FORCA: COR.ok, FRAQUEZA: COR.aviso, OPORTUNIDADE: COR.brand, AMEACA: COR.crit };

/** Vista geral do inquérito: números, ficha descritiva e participação por faculdade e curso. */
function vistaGeralInquerito(d: Doc, v: VisaoInquerito, o: { semDirigido?: boolean } = {}) {
  d.caixas([
    { rot: "Respostas recolhidas", val: String(v.respostas) },
    { rot: `Faculdades participantes (de ${v.estrutura.faculdades})`, val: String(v.faculdades.length) },
    { rot: `Cursos participantes (de ${v.estrutura.cursos})`, val: String(v.cursos.length) },
    { rot: "Turmas registadas na base", val: String(v.estrutura.turmas) },
    { rot: "Estudantes (valor aproximado)", val: `~${v.estrutura.estudantesAprox}` },
  ]);
  const periodo = !v.primeiraResposta ? "Sem respostas" : v.primeiraResposta === v.ultimaResposta ? dataIso(v.primeiraResposta) : `${dataIso(v.primeiraResposta)} a ${dataIso(v.ultimaResposta)}`;
  const ficha: [string, string][] = [["Inquérito", `${v.titulo} (ref. ${v.referencia})`]];
  if (v.descricao) ficha.push(["Descrição", v.descricao]);
  if (v.introducao) ficha.push(["Objetivo", v.introducao]);
  if (!o.semDirigido) ficha.push(["Dirigido a", `${PUBLICO[v.publico] ?? v.publico} · ${v.ambito === "GERAL" ? "toda a universidade" : `faculdade ${v.faculdadeAlvo ?? ""}`}`]);
  ficha.push(["Realização", `${periodo} (inquérito criado em ${v.criadoEm})`]);
  ficha.push(["Recolha", `${v.respostas} respostas${v.respostasPapel ? `, das quais ${v.respostasPapel} recolhidas em papel e importadas` : ""}; ${v.perguntas} perguntas${v.origem === "PDF" ? ", importadas de um PDF" : ""}.`]);
  if (v.temas.length) ficha.push(["Temas", v.temas.join("; ")]);
  d.fichaTabela(ficha);

  if (v.faculdades.length) {
    d.subtitulo("Participação por faculdade");
    d.tabela(
      [{ titulo: "Faculdade", peso: 6 }, { titulo: "Respostas", peso: 1.4, alinhar: "dir" }, { titulo: "Peso no total", peso: 1.6, alinhar: "dir" }],
      v.faculdades.map((x) => [`${x.sigla} · ${x.nome}`, String(x.respostas), pct((x.respostas / Math.max(1, v.respostas)) * 100)]),
    );
  }
  if (v.cursos.length) {
    d.subtitulo("Participação por curso");
    d.tabela(
      [{ titulo: "Curso", peso: 5 }, { titulo: "Faculdade", peso: 1.6 }, { titulo: "Respostas", peso: 1.4, alinhar: "dir" }, { titulo: "Peso no total", peso: 1.6, alinhar: "dir" }],
      v.cursos.map((x) => [`${x.codigo} · ${x.nome}`, x.sigla, String(x.respostas), pct((x.respostas / Math.max(1, v.respostas)) * 100)]),
    );
  }
  d.paragrafo("O número de estudantes é aproximado: resulta das estimativas indicadas pelos delegados de cada turma e não de uma contagem oficial. Deve ser lido como ordem de grandeza.", { tam: 8.5, cor: COR.muted });
}

type PerguntaRes = NonNullable<Awaited<ReturnType<typeof resultados>>>["perguntas"][number];

/** A opção (ou opções, em caso de empate) mais indicada de uma pergunta de escolha. */
function maisIndicada(q: PerguntaRes) {
  const max = Math.max(0, ...q.opcoes.map((o) => o.total));
  return max > 0 ? q.opcoes.filter((o) => o.total === max) : [];
}

function blocoPergunta(d: Doc, q: PerguntaRes, totalResp: number) {
  d.garantir(Math.min(560, 52 + q.opcoes.length * 31));
  const tipo = q.tipo === "UNICA" ? "Escolha única" : q.tipo === "MULTIPLA" ? "Escolha múltipla (as percentagens podem somar mais de 100 %)" : "Resposta livre";
  d.paragrafo(`${q.ordem}. ${q.texto}`, { tam: 10.5, f: d.negrito, justificar: false, apos: 2 });
  d.paragrafo(`${tipo} · ${q.respondentes} de ${totalResp} respostas (${pct((q.respondentes / Math.max(1, totalResp)) * 100)})`, { tam: 8.5, cor: COR.muted, justificar: false, apos: 3 });
  const tops = new Set(maisIndicada(q).map((o) => o.id));
  for (const o of q.opcoes) d.barra(o.texto, o.pct, `${o.total} · ${pct(o.pct)}`, tops.has(o.id) && q.opcoes.length > 1);
  if (q.outras.length) {
    d.paragrafo("Outras indicações:", { tam: 9, f: d.negrito, apos: 1, justificar: false });
    d.lista(q.outras, { tam: 9 });
  }
  if (q.tipo === "TEXTO") {
    if (q.textosOcultos) d.aviso("Amostra insuficiente para preservar o anonimato (menos de 5 respostas): os textos livres não são apresentados.", COR.aviso);
    else if (q.textos.length) d.lista(q.textos, { tam: 9.3 });
    else d.paragrafo("Sem respostas.", { tam: 9, cor: COR.muted });
  }
  d.y -= 8;
}

export async function montarSituacao(sql: Sql) {
  const [{ total }] = await sql`SELECT COUNT(*)::int AS total FROM auditorias_sala`;
  const cont = async (col: "estado" | "categoria" | "origem") => {
    const rows = col === "estado" ? await sql`SELECT estado AS k, COUNT(*)::int AS n FROM auditorias_sala GROUP BY 1 ORDER BY 2 DESC`
      : col === "categoria" ? await sql`SELECT categoria AS k, COUNT(*)::int AS n FROM auditorias_sala GROUP BY 1 ORDER BY 2 DESC`
      : await sql`SELECT origem AS k, COUNT(*)::int AS n FROM auditorias_sala GROUP BY 1 ORDER BY 2 DESC`;
    return rows.map((r) => ({ chave: r.k as string, n: r.n as number }));
  };
  const [{ criticas }] = await sql`
    SELECT COUNT(*)::int AS criticas FROM auditorias_sala WHERE estado = ANY(${ABERTOS}) AND gravidade IN ('CRITICA', 'ALTA')`;
  const abertas = await sql`
    SELECT a.titulo, a.local, a.gravidade, a.estado, f.sigla AS faculdade
    FROM auditorias_sala a JOIN turmas t ON t.id = a.turma_id JOIN cursos c ON c.id = t.curso_id JOIN faculdades f ON f.id = c.faculdade_id
    WHERE a.estado = ANY(${ABERTOS})
    ORDER BY CASE a.gravidade WHEN 'CRITICA' THEN 0 WHEN 'ALTA' THEN 1 WHEN 'MEDIA' THEN 2 ELSE 3 END, a.id DESC LIMIT 15`;
  const [{ n_abertas }] = await sql`SELECT COUNT(*)::int AS n_abertas FROM auditorias_sala WHERE estado = ANY(${ABERTOS})`;
  const [ult] = await sql`SELECT i.id FROM inqueritos i WHERE EXISTS (SELECT 1 FROM inquerito_respostas r WHERE r.inquerito_id = i.id) ORDER BY i.id DESC LIMIT 1`;
  return {
    geradoEm: dataPt(),
    ocorrencias: {
      total, nAbertas: n_abertas as number, criticasAbertas: criticas as number,
      porEstado: await cont("estado"), porCategoria: await cont("categoria"), porOrigem: await cont("origem"), abertas,
    },
    painel: await painelDesafios(sql),
    inquerito: ult ? await resultados(sql, ult.id) : null,
    visao: ult ? await visaoInquerito(sql, ult.id) : null,
  };
}

export type Situacao = Awaited<ReturnType<typeof montarSituacao>>;

export async function paraPdfSituacao(s: Situacao): Promise<Uint8Array> {
  const oc = s.ocorrencias;
  const { desafios, swot, sugestoes } = s.painel;
  const modelos = [...desafios, ...swot, ...sugestoes].filter((x) => x.exemplo).length;
  const d = await Doc.criar({
    tipo: "Relatório institucional",
    titulo: "Relatório de situação",
    subtitulo: "Ocorrências, desafios, análise SWOT e sugestões de melhoria",
    cabecalho: "Relatório de situação",
    classificacao: CLASSIFICACAO,
    meta: [
      ["Documento", "Relatório de situação do acompanhamento estudantil"],
      ["Gerado em", s.geradoEm],
      ["Fonte dos dados", s.inquerito ? `Plataforma PGAE: ocorrências, painel de desafios e inquérito «${s.inquerito.inquerito.titulo}» (${s.inquerito.totalRespostas} respostas)` : "Plataforma PGAE: ocorrências e painel de desafios"],
      ["Âmbito", "Toda a universidade"],
    ],
  });
  let n = 0;
  const sec = (t: string) => d.seccao(`${++n}.`, t);

  // ---------------------------------------------------------------- resumo executivo
  sec("Resumo executivo");
  d.caixas([
    { rot: "Ocorrências registadas", val: String(oc.total) },
    { rot: "Ocorrências em aberto", val: String(oc.nAbertas) },
    { rot: "Em aberto, gravidade alta ou crítica", val: String(oc.criticasAbertas) },
    { rot: "Desafios identificados", val: String(desafios.length) },
    { rot: "Sugestões de melhoria", val: String(sugestoes.length) },
  ]);
  const pontos: string[] = [];
  pontos.push(`Há ${oc.total} ocorrências registadas, das quais ${oc.nAbertas} estão em aberto${oc.criticasAbertas ? ` e ${oc.criticasAbertas} têm gravidade alta ou crítica` : ""}.`);
  const altos = desafios.filter((x) => x.prioridade === "ALTA");
  if (desafios.length) pontos.push(`Foram identificados ${desafios.length} desafios${altos.length ? `, ${altos.length} de prioridade alta: ${altos.slice(0, 3).map((x) => `«${x.titulo}»`).join("; ")}` : ""}.`);
  if (sugestoes.length) pontos.push(`O painel reúne ${sugestoes.length} sugestões de melhoria, ${sugestoes.filter((x) => x.estado === "PROPOSTA").length} ainda em fase de proposta.`);
  if (s.visao) pontos.push(`O inquérito mais recente («${s.visao.titulo}») reuniu ${s.visao.respostas} respostas de ${s.visao.faculdades.length} faculdades e ${s.visao.cursos.length} cursos.`);
  d.lista(pontos);
  if (modelos > 0) d.aviso(`${modelos} dos itens deste relatório (desafios, SWOT e sugestões) são modelos gerados automaticamente a partir dos dados e estão assinalados como «modelo». Devem ser revistos pelo GAE antes de serem apresentados como conclusões.`, COR.aviso, "Leitura com cautela");

  // ---------------------------------------------------------------- vista geral do inquérito
  if (s.visao) {
    sec("Vista geral do inquérito mais recente");
    vistaGeralInquerito(d, s.visao);
  }

  // ---------------------------------------------------------------- ocorrências
  sec("Ocorrências");
  if (oc.total === 0) d.paragrafo("Ainda não há ocorrências registadas.", { cor: COR.muted });
  else {
    d.subtitulo("Por estado");
    for (const e of [...oc.porEstado].sort((a, b) => ORDEM_ESTADO.indexOf(a.chave) - ORDEM_ESTADO.indexOf(b.chave))) d.barra(ESTADO[e.chave] ?? e.chave, (e.n / oc.total) * 100, `${e.n} · ${pct((e.n / oc.total) * 100)}`);
    d.subtitulo("Por categoria");
    for (const c of oc.porCategoria) d.barra(CATEGORIA[c.chave] ?? c.chave, (c.n / oc.total) * 100, `${c.n} · ${pct((c.n / oc.total) * 100)}`);
    d.subtitulo("Por origem do registo");
    for (const c of oc.porOrigem) d.barra(ORIGEM[c.chave] ?? c.chave, (c.n / oc.total) * 100, `${c.n} · ${pct((c.n / oc.total) * 100)}`);
    if (oc.abertas.length) {
      d.subtitulo(`Ocorrências em aberto (as ${oc.abertas.length} mais graves${oc.nAbertas > oc.abertas.length ? ` de ${oc.nAbertas}` : ""})`);
      d.tabela(
        [{ titulo: "Ocorrência", peso: 5 }, { titulo: "Local", peso: 2.4 }, { titulo: "Fac.", peso: 1, alinhar: "centro" }, { titulo: "Gravidade", peso: 1.5 }, { titulo: "Estado", peso: 2 }],
        oc.abertas.map((a) => [a.titulo, a.local ?? "-", a.faculdade, GRAV[a.gravidade] ?? a.gravidade, ESTADO[a.estado] ?? a.estado]),
      );
    }
  }

  // ---------------------------------------------------------------- desafios
  sec("Desafios identificados");
  if (!desafios.length) d.paragrafo("Sem desafios registados.", { cor: COR.muted });
  for (const x of desafios) {
    d.item({
      titulo: x.titulo, etiqueta: `Prioridade ${PRIO[x.prioridade] ?? x.prioridade}${x.exemplo ? " · modelo" : ""}`, cor: corPrio(x.prioridade),
      corpo: x.descricao ?? undefined, nota: [x.evidencia, x.fonte ? `Fonte: ${x.fonte}` : null].filter(Boolean).join(" · ") || undefined,
    });
  }

  // ---------------------------------------------------------------- SWOT
  sec("Análise SWOT");
  d.paragrafo("Forças e fraquezas dizem respeito à situação interna; oportunidades e ameaças, ao contexto em que a universidade atua.", { cor: COR.muted, tam: 9 });
  d.swot(QUADRANTES.map((q) => ({ rot: QUADRANTE_LABEL[q], cor: QCOR[q], itens: swot.filter((x) => x.quadrante === q).map((x) => `${x.texto}${x.evidencia ? ` — ${x.evidencia}` : ""}`) })));

  // ---------------------------------------------------------------- sugestões
  sec("Sugestões de melhoria");
  if (!sugestoes.length) d.paragrafo("Sem sugestões registadas.", { cor: COR.muted });
  for (const g of sugestoes) {
    d.item({
      titulo: g.titulo, etiqueta: `Prioridade ${PRIO[g.prioridade] ?? g.prioridade} · ${(ESTADO_SUG[g.estado] ?? g.estado).toLowerCase()}${g.exemplo ? " · modelo" : ""}`, cor: corPrio(g.prioridade),
      corpo: g.descricao ?? undefined, nota: g.desafio ? `Responde ao desafio: ${g.desafio}` : undefined,
    });
  }

  // ---------------------------------------------------------------- resultados do inquérito
  if (s.inquerito) {
    sec(`Principais resultados do inquérito «${s.inquerito.inquerito.titulo}»`);
    d.paragrafo(`As quatro primeiras perguntas de escolha (${s.inquerito.totalRespostas} respostas no total). O relatório completo do inquérito está disponível à parte.`, { cor: COR.muted, tam: 9 });
    for (const q of s.inquerito.perguntas.filter((x) => x.opcoes.length > 0).slice(0, 4)) blocoPergunta(d, q, s.inquerito.totalRespostas);
  }

  // ---------------------------------------------------------------- notas
  sec("Notas e limitações");
  d.lista([
    "Os dados são agregados e anonimizados: não identificam estudantes, docentes nem quem registou cada ocorrência.",
    "As percentagens de cada pergunta calculam-se sobre as pessoas que responderam a essa pergunta.",
    "O número de estudantes é aproximado, com base nas estimativas dos delegados.",
    "Os desafios, a análise SWOT e as sugestões marcados como «modelo» foram gerados automaticamente e requerem validação do GAE.",
  ], { tam: 9.3 });
  return d.fechar();
}

export async function paraPdfInquerito(sql: Sql, id: number, f: { faculdadeId?: number | null; de?: string | null; ate?: string | null } = {}): Promise<Uint8Array | null> {
  const r = await resultados(sql, id, f);
  if (!r) return null;
  const v = await visaoInquerito(sql, id, f);
  const filtros: string[] = [];
  if (f.faculdadeId) filtros.push(`faculdade ${(await sql`SELECT sigla FROM faculdades WHERE id = ${f.faculdadeId}`)[0]?.sigla ?? "?"}`);
  if (f.de) filtros.push(`desde ${dataIso(f.de)}`);
  if (f.ate) filtros.push(`até ${dataIso(f.ate)}`);
  const d = await Doc.criar({
    tipo: "Relatório de inquérito",
    titulo: r.inquerito.titulo,
    subtitulo: "Resultados do inquérito",
    cabecalho: `${r.inquerito.titulo} · ${r.inquerito.referencia}`,
    classificacao: CLASSIFICACAO,
    meta: [
      ["Referência", r.inquerito.referencia],
      ["Dirigido a", `${PUBLICO[r.inquerito.publico] ?? r.inquerito.publico} · ${r.inquerito.ambito === "GERAL" ? "toda a universidade" : `faculdade ${v?.faculdadeAlvo ?? ""}`}`],
      ["Filtros aplicados", filtros.length ? filtros.join(" · ") : "Nenhum (todas as respostas)"],
      ["Gerado em", dataPt()],
    ],
  });
  let n = 0;
  const sec = (t: string) => d.seccao(`${++n}.`, t);

  if (v) {
    sec("Vista geral do inquérito");
    vistaGeralInquerito(d, v, { semDirigido: true });
  }

  const escolhas = r.perguntas.filter((q) => q.tipo !== "TEXTO" && q.opcoes.length > 0 && q.respondentes > 0);
  if (escolhas.length) {
    sec("Síntese dos resultados");
    d.paragrafo("Leitura rápida: para cada pergunta de escolha, a opção mais indicada. O detalhe completo encontra-se na secção seguinte.", { cor: COR.muted, tam: 9 });
    d.lista(
      escolhas.map((q) => {
        const t = maisIndicada(q);
        const op = t.map((o) => `«${o.texto}»`).join(" e ");
        return `${q.ordem}. ${q.texto} — ${t.length > 1 ? "empate entre" : "mais indicada:"} ${op} (${pct(t[0].pct)}, ${t[0].total} de ${q.respondentes} respondentes).`;
      }),
      { tam: 9.3 },
    );
  }

  sec("Resultados detalhados");
  let tema: string | null | undefined;
  r.perguntas.forEach((q, i) => {
    if (i === 0 || q.secao !== tema) {
      tema = q.secao;
      if (q.secao) d.subtitulo(q.secao);
    }
    blocoPergunta(d, q, r.totalRespostas);
  });

  sec("Notas metodológicas e confidencialidade");
  d.lista([
    "As percentagens de cada pergunta calculam-se sobre o número de pessoas que responderam a essa pergunta, e não sobre o total de respostas do inquérito.",
    "Nas perguntas de escolha múltipla cada pessoa pode indicar várias opções, pelo que a soma das percentagens pode exceder 100 %.",
    "A opção mais indicada de cada pergunta aparece destacada a azul e em negrito.",
    r.inquerito.publico === "ESTUDANTES"
      ? "Nos inquéritos aos estudantes, os textos livres só são apresentados quando há pelo menos 5 respostas, para preservar o anonimato."
      : "Os textos livres dos delegados são apresentados na íntegra, sem identificação de quem os escreveu.",
    "As respostas recolhidas em papel foram transcritas e importadas para a plataforma, sem dados que identifiquem os participantes.",
    "O número de estudantes é aproximado, com base nas estimativas dos delegados de cada turma.",
  ], { tam: 9.3 });
  return d.fechar();
}
