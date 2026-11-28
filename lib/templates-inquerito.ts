import type { NovaPergunta } from "./inqueritos-core.ts";

/**
 * Questionário em papel "Inquérito aos Delegados" (GAE · Vice-Reitoria para os Assuntos Académicos e Apoio ao Estudante).
 * As perguntas 1–4 (faculdade, curso, ano, nº de estudantes) são a identificação da turma e ficam
 * em campos próprios da resposta, não como perguntas.
 */
export const TITULO_INQUERITO_DELEGADOS = "Inquérito aos Delegados";
export const INTRO_INQUERITO_DELEGADOS =
  "A sua participação é importante para que o GAE conheça melhor a realidade dos estudantes e possa desenvolver respostas ajustadas às suas necessidades. Responda com base na sua experiência e no contacto que mantém com os colegas da turma.";

export const PERGUNTAS_INQUERITO_DELEGADOS: NovaPergunta[] = [
  {
    secao: "II. NECESSIDADES DOS ESTUDANTES",
    tipo: "MULTIPLA",
    maxOpcoes: 3,
    permiteOutra: true,
    texto: "Quais são as principais dificuldades que identifica entre os estudantes da sua turma?",
    opcoes: [
      "Dificuldades de aprendizagem e aproveitamento académico",
      "Unidades curriculares em atraso e dificuldades de progressão",
      "Organização do estudo e gestão do tempo",
      "Comunicação com docentes e estruturas académicas",
      "Dificuldades económicas",
      "Questões psicológicas e emocionais",
      "Saúde e bem-estar",
      "Integração e relacionamento entre estudantes",
      "Falta de informação sobre os serviços de apoio",
    ],
  },
  {
    secao: "II. NECESSIDADES DOS ESTUDANTES",
    tipo: "MULTIPLA",
    permiteOutra: true,
    texto: "Em que áreas considera que os estudantes necessitam de maior apoio por parte da Universidade?",
    opcoes: [
      "Acompanhamento académico",
      "Metodologias de estudo",
      "Apoio psicológico e bem-estar",
      "Apoio socioeconómico",
      "Orientação profissional e emprego",
      "Atividades culturais, desportivas e recreativas",
    ],
  },
  {
    secao: "II. NECESSIDADES DOS ESTUDANTES",
    tipo: "UNICA",
    texto: "Considera que os estudantes conhecem os serviços disponibilizados pelo GAE?",
    opcoes: ["Sim, conhecem", "Conhecem parcialmente", "Conhecem pouco", "Não conhecem"],
  },
  { secao: "III. PARTICIPAÇÃO E PROPOSTAS", tipo: "TEXTO", texto: "Que atividades gostaria de ver desenvolvidas pelo GAE em colaboração com os delegados?" },
  {
    secao: "III. PARTICIPAÇÃO E PROPOSTAS",
    tipo: "UNICA",
    texto: "Estaria disponível para colaborar na organização e divulgação dessas atividades junto dos estudantes?",
    opcoes: ["Sim", "Talvez", "Não"],
  },
  {
    secao: "III. PARTICIPAÇÃO E PROPOSTAS",
    tipo: "TEXTO",
    texto: "Que proposta ou sugestão considera importante apresentar ao GAE para melhorar a experiência dos estudantes na Universidade?",
  },
  {
    secao: "IV. PRIORIDADES",
    tipo: "TEXTO",
    texto: "Se pudesse indicar apenas uma questão que deveria merecer atenção prioritária da Universidade, qual seria?",
  },
  {
    secao: "IV. PRIORIDADES",
    tipo: "UNICA",
    texto: "Gostaria de participar em encontros periódicos com o GAE para acompanhar as necessidades dos estudantes e construir iniciativas conjuntas?",
    opcoes: ["Sim", "Não", "Talvez"],
  },
];
