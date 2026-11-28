// Desafios, análise SWOT, sugestões de melhoria e ocorrências modelo. Sem dependências do Next.js.
import type { Sql } from "postgres";
import { registarAuditoria, type CategoriaAuditoria, type Gravidade, type Origem } from "./auditoria-core.ts";
import { resultados } from "./inqueritos-core.ts";
import { TITULO_INQUERITO_DELEGADOS } from "./templates-inquerito.ts";

export const QUADRANTES = ["FORCA", "FRAQUEZA", "OPORTUNIDADE", "AMEACA"] as const;
export type Quadrante = (typeof QUADRANTES)[number];
export const QUADRANTE_LABEL: Record<Quadrante, string> = {
  FORCA: "Forças",
  FRAQUEZA: "Fraquezas",
  OPORTUNIDADE: "Oportunidades",
  AMEACA: "Ameaças",
};
export type Prioridade = "ALTA" | "MEDIA" | "BAIXA";
export type Res = { ok: true; id?: number } | { ok: false; erro: string };

const limpa = (s: string, max: number) => s.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim().slice(0, max);
const prio = (pct: number): Prioridade => (pct >= 40 ? "ALTA" : pct >= 20 ? "MEDIA" : "BAIXA");
const fmt = (n: number) => Math.round(n).toString();

export async function criarDesafio(sql: Sql, d: { titulo: string; descricao?: string | null; tema?: string; prioridade?: Prioridade; fonte?: string | null; evidencia?: string | null }): Promise<Res> {
  const titulo = limpa(d.titulo, 150);
  if (!titulo) return { ok: false, erro: "Escreva o título do desafio." };
  const [r] = await sql`
    INSERT INTO desafios (titulo, descricao, tema, prioridade, fonte, evidencia)
    VALUES (${titulo}, ${d.descricao ? limpa(d.descricao, 1500) : null}, ${d.tema ?? "OUTRO"}, ${d.prioridade ?? "MEDIA"},
            ${d.fonte ? limpa(d.fonte, 150) : null}, ${d.evidencia ? limpa(d.evidencia, 1000) : null})
    RETURNING id`;
  return { ok: true, id: r.id };
}

export async function criarSwot(sql: Sql, d: { quadrante: Quadrante; texto: string; evidencia?: string | null }): Promise<Res> {
  const texto = limpa(d.texto, 300);
  if (!texto) return { ok: false, erro: "Escreva o texto do item." };
  const [r] = await sql`INSERT INTO swot_itens (quadrante, texto, evidencia) VALUES (${d.quadrante}, ${texto}, ${d.evidencia ? limpa(d.evidencia, 300) : null}) RETURNING id`;
  return { ok: true, id: r.id };
}

export async function criarSugestao(sql: Sql, d: { titulo: string; descricao?: string | null; desafioId?: number | null; prioridade?: Prioridade }): Promise<Res> {
  const titulo = limpa(d.titulo, 150);
  if (!titulo) return { ok: false, erro: "Escreva o título da sugestão." };
  if (d.desafioId) {
    const [x] = await sql`SELECT 1 FROM desafios WHERE id = ${d.desafioId}`;
    if (!x) return { ok: false, erro: "Desafio inválido." };
  }
  const [r] = await sql`
    INSERT INTO sugestoes_melhoria (titulo, descricao, desafio_id, prioridade)
    VALUES (${titulo}, ${d.descricao ? limpa(d.descricao, 1500) : null}, ${d.desafioId ?? null}, ${d.prioridade ?? "MEDIA"}) RETURNING id`;
  return { ok: true, id: r.id };
}

export async function removerItem(sql: Sql, tabela: "desafios" | "swot_itens" | "sugestoes_melhoria", id: number): Promise<Res> {
  const [r] =
    tabela === "desafios" ? await sql`DELETE FROM desafios WHERE id = ${id} RETURNING id`
    : tabela === "swot_itens" ? await sql`DELETE FROM swot_itens WHERE id = ${id} RETURNING id`
    : await sql`DELETE FROM sugestoes_melhoria WHERE id = ${id} RETURNING id`;
  return r ? { ok: true } : { ok: false, erro: "Item não encontrado." };
}

export async function alterarEstadoDesafio(sql: Sql, id: number, estado: "ABERTO" | "EM_CURSO" | "RESOLVIDO"): Promise<Res> {
  const [r] = await sql`UPDATE desafios SET estado = ${estado} WHERE id = ${id} RETURNING id`;
  return r ? { ok: true } : { ok: false, erro: "Desafio não encontrado." };
}

export async function alterarEstadoSugestao(sql: Sql, id: number, estado: "PROPOSTA" | "EM_CURSO" | "CONCLUIDA"): Promise<Res> {
  const [r] = await sql`UPDATE sugestoes_melhoria SET estado = ${estado} WHERE id = ${id} RETURNING id`;
  return r ? { ok: true } : { ok: false, erro: "Sugestão não encontrada." };
}

export async function painelDesafios(sql: Sql) {
  const desafios = await sql`
    SELECT id, titulo, descricao, tema, prioridade, estado, fonte, evidencia, exemplo FROM desafios
    ORDER BY CASE prioridade WHEN 'ALTA' THEN 0 WHEN 'MEDIA' THEN 1 ELSE 2 END, id`;
  const swot = await sql`SELECT id, quadrante, texto, evidencia, exemplo FROM swot_itens ORDER BY id`;
  const sugestoes = await sql`
    SELECT s.id, s.titulo, s.descricao, s.prioridade, s.estado, s.exemplo, d.titulo AS desafio
    FROM sugestoes_melhoria s LEFT JOIN desafios d ON d.id = s.desafio_id
    ORDER BY CASE s.prioridade WHEN 'ALTA' THEN 0 WHEN 'MEDIA' THEN 1 ELSE 2 END, s.id`;
  return { desafios, swot, sugestoes };
}

// -------------------------------------------------------------------------------- modelos a partir dos dados

/**
 * Gera desafios, SWOT e sugestões a partir dos dados reais: o último "Inquérito aos Delegados" e as ocorrências em aberto.
 * Substitui apenas os itens marcados como `exemplo` (os que o GAE criou à mão ficam). Devolve o que foi criado.
 */
export async function gerarModelosDesafios(sql: Sql): Promise<{ desafios: number; swot: number; sugestoes: number; baseadoEm: string }> {
  await sql`DELETE FROM sugestoes_melhoria WHERE exemplo`;
  await sql`DELETE FROM swot_itens WHERE exemplo`;
  await sql`DELETE FROM desafios WHERE exemplo`;

  const [inq] = await sql`
    SELECT i.id FROM inqueritos i WHERE i.titulo = ${TITULO_INQUERITO_DELEGADOS}
      AND EXISTS (SELECT 1 FROM inquerito_respostas r WHERE r.inquerito_id = i.id) ORDER BY i.id DESC LIMIT 1`;
  const r = inq ? await resultados(sql, inq.id) : null;
  const n = r?.totalRespostas ?? 0;
  const P = r?.perguntas ?? [];
  const pct = (p: number, i: number) => P[p]?.opcoes[i]?.pct ?? 0;
  const tot = (p: number, i: number) => P[p]?.opcoes[i]?.total ?? 0;
  const fonte = n > 0 ? `Inquérito aos Delegados (${n} respostas)` : "Ocorrências";

  const [{ infra }] = await sql`
    SELECT COUNT(*)::int AS infra FROM auditorias_sala WHERE estado IN ('NOVO', 'EM_ANALISE', 'ENCAMINHADO_DIRECAO') AND categoria IN ('INFRAESTRUTURA', 'TECNOLOGIA')`;
  const [{ total: ocAbertas }] = await sql`SELECT COUNT(*)::int AS total FROM auditorias_sala WHERE estado IN ('NOVO', 'EM_ANALISE', 'ENCAMINHADO_DIRECAO')`;

  const desafioIds: Record<string, number> = {};
  const novoDesafio = async (tema: string, titulo: string, descricao: string, p: number, evidencia: string, fonteTxt = fonte) => {
    const [x] = await sql`
      INSERT INTO desafios (titulo, descricao, tema, prioridade, fonte, evidencia, exemplo)
      VALUES (${titulo}, ${descricao}, ${tema}, ${prio(p)}, ${fonteTxt}, ${evidencia}, TRUE) RETURNING id`;
    desafioIds[tema] = x.id;
    return x.id as number;
  };
  let nd = 0;
  if (n > 0) {
    const desc = pct(2, 2) + pct(2, 3);
    if (desc > 0 || pct(0, 8) > 0) {
      await novoDesafio("COMUNICACAO", "Divulgação dos serviços do GAE", "Os estudantes não conhecem os serviços de apoio disponíveis e dizem faltar informação sobre eles.", Math.max(desc, pct(0, 8)),
        `${fmt(desc)}% dos delegados (${tot(2, 2) + tot(2, 3)} de ${n}) dizem que os estudantes conhecem pouco ou não conhecem os serviços do GAE; ${fmt(pct(0, 8))}% apontam falta de informação.`);
      nd++;
    }
    const emp = pct(1, 4);
    if (emp > 0) { await novoDesafio("EMPREGO", "Orientação profissional e empregabilidade", "Procura de estágios, feiras de emprego e contacto com o mercado de trabalho.", emp, `${fmt(emp)}% dos delegados (${tot(1, 4)} de ${n}) indicam orientação profissional e emprego como área de maior apoio.`); nd++; }
    const acad = Math.max(pct(1, 0), pct(0, 0));
    if (acad > 0) { await novoDesafio("ACADEMICO", "Acompanhamento académico e aproveitamento", "Dificuldades de aprendizagem e necessidade de acompanhamento por disciplina.", acad, `${fmt(pct(1, 0))}% pedem acompanhamento académico; ${fmt(pct(0, 0))}% apontam dificuldades de aprendizagem.`); nd++; }
    if (pct(0, 3) > 0) { await novoDesafio("DOCENTES", "Comunicação com docentes e estruturas académicas", "Falhas de comunicação, atrasos e falta de aviso por parte de alguns docentes.", pct(0, 3), `${fmt(pct(0, 3))}% dos delegados (${tot(0, 3)} de ${n}) apontam a comunicação com docentes e estruturas como dificuldade.`); nd++; }
    const eco = Math.max(pct(0, 4), pct(1, 3));
    if (eco > 0) { await novoDesafio("ECONOMICO", "Dificuldades económicas e bolsas", "Propinas, emolumentos e necessidade de bolsas de mérito e apoio socioeconómico.", eco, `${fmt(pct(0, 4))}% apontam dificuldades económicas; ${fmt(pct(1, 3))}% pedem apoio socioeconómico.`); nd++; }
    const psi = Math.max(pct(0, 5), pct(1, 2));
    if (psi > 0) { await novoDesafio("BEM_ESTAR", "Apoio psicológico e bem-estar", "Questões emocionais e pedido de acompanhamento psicológico e encontros motivacionais.", psi, `${fmt(pct(0, 5))}% apontam questões psicológicas e emocionais; ${fmt(pct(1, 2))}% pedem apoio psicológico.`); nd++; }
  }
  if (infra > 0) {
    await novoDesafio("INFRA", "Condições das salas e equipamentos", "Wi-Fi, projetores, carteiras, quadros e lotação das salas.", Math.min(100, infra * 15), `${infra} ocorrência(s) de infraestrutura e tecnologia em aberto, de ${ocAbertas} ocorrências abertas no total.`, "Ocorrências (auscultação)");
    nd++;
  }

  // SWOT
  let ns = 0;
  const sw = async (quadrante: Quadrante, texto: string, evidencia: string | null) => {
    await sql`INSERT INTO swot_itens (quadrante, texto, evidencia, exemplo) VALUES (${quadrante}, ${texto}, ${evidencia}, TRUE)`;
    ns++;
  };
  if (n > 0) {
    await sw("FORCA", "Delegados disponíveis para colaborar com o GAE", `${fmt(pct(4, 0))}% dizem sim e ${fmt(pct(4, 1))}% talvez (${n} respostas)`);
    await sw("FORCA", "Interesse em encontros periódicos GAE–delegados", `${fmt(pct(7, 0) + pct(7, 2))}% responderam sim ou talvez`);
    const [{ cursos, facs }] = await sql`
      SELECT COUNT(DISTINCT curso_id)::int AS cursos, COUNT(DISTINCT faculdade_id)::int AS facs FROM inquerito_respostas WHERE inquerito_id = ${inq.id}`;
    await sw("FORCA", "Rede de delegados já mobilizada", `${n} respostas de ${cursos} cursos em ${facs} faculdades`);
    await sw("FRAQUEZA", "Desconhecimento dos serviços do GAE", `${fmt(pct(2, 2) + pct(2, 3))}% dizem que os estudantes conhecem pouco ou não conhecem`);
    await sw("FRAQUEZA", "Falta de informação sobre os serviços de apoio", `${fmt(pct(0, 8))}% dos delegados apontam-na como dificuldade`);
    await sw("FRAQUEZA", "Comunicação com docentes e estruturas académicas", `${fmt(pct(0, 3))}% dos delegados`);
    await sw("OPORTUNIDADE", "Procura de orientação profissional e emprego", `${fmt(pct(1, 4))}% dos delegados; propostas de feiras de emprego, estágios e networking`);
    await sw("OPORTUNIDADE", "Interesse em atividades culturais, desportivas e recreativas", `${fmt(pct(1, 5))}% dos delegados`);
    await sw("OPORTUNIDADE", "Parcerias com empresas, outras universidades e comunidades tecnológicas", "Sugestões escritas pelos delegados");
    await sw("AMEACA", "Dificuldades económicas dos estudantes", `${fmt(pct(0, 4))}% dos delegados`);
    await sw("AMEACA", "Questões psicológicas e emocionais", `${fmt(pct(0, 5))}% dos delegados`);
  }
  if (infra > 0) await sw("AMEACA", "Condições físicas e tecnológicas das salas", `${infra} ocorrências em aberto (Wi-Fi, equipamentos, lotação)`);

  // Sugestões de melhoria, ligadas aos desafios
  let ng = 0;
  const sug = async (tema: string, titulo: string, descricao: string, p: Prioridade) => {
    await sql`INSERT INTO sugestoes_melhoria (titulo, descricao, desafio_id, prioridade, exemplo) VALUES (${titulo}, ${descricao}, ${desafioIds[tema] ?? null}, ${p}, TRUE)`;
    ng++;
  };
  if (desafioIds.COMUNICACAO) {
    await sug("COMUNICACAO", "Campanha de divulgação dos serviços do GAE", "Apresentar o GAE em cada turma com os delegados, cartazes, redes sociais e um guia de uma página.", "ALTA");
    await sug("COMUNICACAO", "Encontros periódicos e canal de comunicação GAE–delegados", "Reuniões mensais com delegados e um canal institucional para informação e denúncias.", "ALTA");
  }
  if (desafioIds.EMPREGO) {
    await sug("EMPREGO", "Feira de empregabilidade e estágios", "Trazer empresas para apresentar vagas; sessões de networking e palestras de profissionais.", "ALTA");
    await sug("EMPREGO", "Parcerias para estágios profissionais", "Acordos com empresas e comunidades tecnológicas para estágios curriculares.", "MEDIA");
  }
  if (desafioIds.ACADEMICO) await sug("ACADEMICO", "Acompanhamento académico por disciplina", "Identificar as disciplinas com mais dificuldades e criar tutorias e metodologias de estudo.", "MEDIA");
  if (desafioIds.DOCENTES) await sug("DOCENTES", "Reuniões periódicas com docentes e coordenações", "Tratar atrasos, avisos e disponibilidade, com retorno aos delegados.", "MEDIA");
  if (desafioIds.ECONOMICO) await sug("ECONOMICO", "Divulgar bolsas de mérito e apoio socioeconómico", "Informação clara sobre bolsas, pagamento de emolumentos mais rápido e ações solidárias.", "MEDIA");
  if (desafioIds.BEM_ESTAR) await sug("BEM_ESTAR", "Apoio psicológico e encontros motivacionais", "Acompanhamento psicológico, palestras de bem-estar e gestão do tempo.", "MEDIA");
  if (desafioIds.INFRA) await sug("INFRA", "Plano de manutenção das salas e equipamentos", "Prazo de resposta às ocorrências de Wi-Fi, projetores, carteiras e quadros; ver lotação das salas.", "ALTA");

  return { desafios: nd, swot: ns, sugestoes: ng, baseadoEm: fonte };
}

// -------------------------------------------------------------------------------- ocorrências modelo

type Modelo = {
  fac: string; categoria: CategoriaAuditoria; gravidade: Gravidade; estado: string; origem: Origem;
  titulo: string; local: string; descricao: string; parecer?: string;
};

export const OCORRENCIAS_MODELO: Modelo[] = [
  { fac: "FENT", categoria: "TECNOLOGIA", gravidade: "ALTA", estado: "NOVO", origem: "DELEGADO", titulo: "Sem Wi-Fi na sala 12 do Bloco B", local: "Bloco B, sala 12", descricao: "Desde o início do semestre não há sinal de Wi-Fi na sala 12 e as aulas práticas dependem de internet." },
  { fac: "FENT", categoria: "TECNOLOGIA", gravidade: "MEDIA", estado: "EM_ANALISE", origem: "DELEGADO", titulo: "Wi-Fi instável no 3.º piso", local: "3.º piso", descricao: "A rede cai várias vezes durante as aulas, sobretudo no período da tarde.", parecer: "A equipa de TI foi contactada para rever os pontos de acesso." },
  { fac: "FENT", categoria: "INFRAESTRUTURA", gravidade: "CRITICA", estado: "ENCAMINHADO_DIRECAO", origem: "DELEGADO", titulo: "Projetor avariado há duas semanas", local: "Sala 12", descricao: "O projetor da sala não liga e três aulas teóricas foram dadas sem apoio visual.", parecer: "Encaminhado à Direção para reparação ou substituição." },
  { fac: "FENT", categoria: "ADMINISTRATIVO", gravidade: "BAIXA", estado: "ARQUIVADO", origem: "GAE", titulo: "Pedido de declaração fora do prazo", local: "Secretaria", descricao: "Um estudante pediu declaração fora do prazo regulamentar; o caso foi esclarecido presencialmente.", parecer: "Esclarecido e arquivado." },
  { fac: "FENT", categoria: "TECNOLOGIA", gravidade: "MEDIA", estado: "NOVO", origem: "INQUERITO", titulo: "Equipamento insuficiente nos laboratórios", local: "Laboratórios de informática", descricao: "Indicado no inquérito aos delegados: pedem maior e melhor equipamento nos laboratórios e nos serviços." },
  { fac: "FCEE", categoria: "INFRAESTRUTURA", gravidade: "MEDIA", estado: "NOVO", origem: "DELEGADO", titulo: "Falta de carteiras na turma", local: "Sala da turma", descricao: "Há mais estudantes do que carteiras e alguns assistem às aulas em pé." },
  { fac: "FCEE", categoria: "INFRAESTRUTURA", gravidade: "BAIXA", estado: "RESOLVIDO", origem: "DELEGADO", titulo: "Quadro da sala E-103 sem condições", local: "Sala E-103", descricao: "Pedido de troca do quadro da sala E-103 por um novo.", parecer: "Quadro substituído na semana seguinte." },
  { fac: "FCEE", categoria: "ADMINISTRATIVO", gravidade: "BAIXA", estado: "RESOLVIDO", origem: "INQUERITO", titulo: "Dificuldade em consultar notas à distância", local: "Plataforma académica", descricao: "Indicado no inquérito: os estudantes pedem uma plataforma para consultar notas e a situação académica.", parecer: "Registado como proposta de melhoria." },
  { fac: "CSDH", categoria: "INFRAESTRUTURA", gravidade: "ALTA", estado: "EM_ANALISE", origem: "DELEGADO", titulo: "Sala com lotação acima da capacidade", local: "Sala de aulas", descricao: "A sala acolhe mais estudantes do que a sua capacidade, com falta de ventilação e de lugares.", parecer: "A avaliar a redistribuição de turmas." },
  { fac: "CSDH", categoria: "OUTRO", gravidade: "ALTA", estado: "NOVO", origem: "DELEGADO", titulo: "Segurança dos alunos noturnos no trajeto", local: "Saída da universidade", descricao: "Estudantes do período noturno saem tarde e não há policiamento no trajeto até às paragens de táxi." },
  { fac: "CSDH", categoria: "DIDATICA", gravidade: "MEDIA", estado: "EM_ANALISE", origem: "INQUERITO", titulo: "Falta de docentes e atraso na matéria", local: "Turmas do curso", descricao: "Indicado no inquérito aos delegados: falta de professores nas turmas e atraso nas matérias." },
  { fac: "FCJP", categoria: "ASSIDUIDADE", gravidade: "MEDIA", estado: "EM_ANALISE", origem: "DELEGADO", titulo: "Atrasos frequentes no início das aulas", local: "Sala de Direito", descricao: "Em várias semanas as aulas começaram com mais de 20 minutos de atraso.", parecer: "A conversar com a coordenação do curso." },
  { fac: "FCJP", categoria: "ADMINISTRATIVO", gravidade: "MEDIA", estado: "ENCAMINHADO_DIRECAO", origem: "DELEGADO", titulo: "Pagamento de emolumentos demorado", local: "Tesouraria", descricao: "Os estudantes esperam muito tempo para pagar propinas e provas; pedem maior rapidez e dinamização do pagamento.", parecer: "Encaminhado à Direção Financeira." },
];

/** Cria ocorrências modelo (marcadas como exemplo) nas turmas existentes de cada faculdade. Substitui as modelo anteriores. */
export async function gerarOcorrenciasModelo(sql: Sql, autorId: number): Promise<number> {
  await sql`DELETE FROM auditorias_sala WHERE exemplo`;
  let criadas = 0;
  for (const m of OCORRENCIAS_MODELO) {
    const [t] = await sql`
      SELECT t.id FROM turmas t JOIN cursos c ON c.id = t.curso_id JOIN faculdades f ON f.id = c.faculdade_id
      WHERE f.sigla = ${m.fac} ORDER BY t.id LIMIT 1`;
    const turma = t ?? (await sql`SELECT id FROM turmas ORDER BY id LIMIT 1`)[0];
    if (!turma) continue;
    const r = await registarAuditoria(sql, {
      turmaId: turma.id, autorId, turmaDocenteId: null, categoria: m.categoria, gravidade: m.gravidade,
      titulo: m.titulo, descricao: m.descricao, origem: m.origem, local: m.local, exemplo: true,
    });
    if (!r.ok) continue;
    await sql`UPDATE auditorias_sala SET estado = ${m.estado}, parecer_gae = ${m.parecer ?? null} WHERE id = ${r.id}`;
    criadas++;
  }
  return criadas;
}
