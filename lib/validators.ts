import { z } from "zod";

/** Remove tags HTML e espaços nas pontas (defesa em profundidade contra XSS). */
export const texto = (max: number) =>
  z
    .string()
    .transform((s) => s.replace(/<[^>]*>/g, "").trim())
    .pipe(z.string().min(1).max(max));

export const loginSchema = z.object({
  identificador: z.string().trim().min(1, "Indique o identificador.").max(120),
  password: z.string().min(1, "Indique a palavra-passe.").max(200),
});

/** Mínimo 8 caracteres com letras e números (secção 4.1). */
export const novaPasswordSchema = z
  .string()
  .min(8, "Mínimo 8 caracteres.")
  .max(128, "Máximo 128 caracteres.")
  .refine((p) => /[A-Za-z]/.test(p) && /\d/.test(p), "Use letras e números.");

export const alterarPasswordSchema = z
  .object({
    atual: z.string().min(1, "Indique a palavra-passe atual.").max(200),
    nova: novaPasswordSchema,
    confirmar: z.string().max(128),
  })
  .refine((d) => d.nova === d.confirmar, { path: ["confirmar"], message: "As palavras-passe não coincidem." })
  .refine((d) => d.nova !== d.atual, { path: ["nova"], message: "A nova palavra-passe deve ser diferente da atual." });

// ---------------------------------------------------------------------
// Estrutura académica (GAE_ADMIN)
// ---------------------------------------------------------------------
const idPositivo = z.coerce.number().int().positive("Selecione uma opção.");

export const faculdadeSchema = z.object({
  nome: texto(150),
  sigla: texto(20).pipe(z.string().regex(/^[A-Za-z0-9-]+$/, "Sigla: só letras, números e hífen.")),
});

export const cursoSchema = z.object({
  faculdadeId: idPositivo,
  nome: texto(150),
  codigo: texto(20).pipe(z.string().regex(/^[A-Za-z0-9]+$/, "Código: só letras e números.")),
});

export const turmaSchema = z.object({
  cursoId: idPositivo,
  ano: z.coerce.number().int().min(1, "Ano de 1 a 5.").max(5, "Ano de 1 a 5."),
  designacao: z.enum(["A", "B", "C", "D"], "Turma: A, B, C ou D."),
  periodo: z.enum(["MANHA", "TARDE", "NOITE"], "Selecione o período."),
  semestre: texto(20).pipe(z.string().regex(/^\d{4}-S[12]$/, "Formato do semestre: 2026-S2.")),
  totalEstimado: z.coerce.number().int().min(5, "Mínimo 5 alunos.").max(150, "Máximo 150 alunos."),
});

const opcional = (max: number) =>
  z
    .string()
    .transform((s) => s.replace(/<[^>]*>/g, "").trim())
    .pipe(z.string().max(max))
    .transform((s) => (s === "" ? null : s));

export const docenteSchema = z.object({
  nome: texto(150),
  codigo: opcional(40),
  grau: opcional(40),
});

export const associacaoSchema = z.object({
  turmaId: idPositivo,
  docenteId: idPositivo,
  disciplina: texto(150),
});

export const alternarSchema = z.object({ id: idPositivo });

// ---------------------------------------------------------------------
// Utilizadores (GAE_ADMIN)
// ---------------------------------------------------------------------
export const utilizadorSchema = z.object({
  nome: texto(150),
  identificador: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.string().min(3, "Identificador: mínimo 3 caracteres.").max(120).regex(/^\S+$/, "Identificador sem espaços.")),
  role: z.enum(["GAE_ADMIN", "GAE_ANALISTA", "DELEGADO", "SUBDELEGADO", "SECRETARIO", "FENT_OBSERVER"], "Selecione o perfil."),
  turmaId: z
    .string()
    .optional()
    .transform((v) => (v === undefined || v === "" ? null : Number(v)))
    .pipe(z.number().int().positive().nullable()),
});

// ---------------------------------------------------------------------
// Ciclos de avaliação (GAE)
// ---------------------------------------------------------------------
const dataISO = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida.");

export const cicloSchema = z.object({
  titulo: texto(120),
  semestre: texto(20).pipe(z.string().regex(/^\d{4}-S[12]$/, "Formato do semestre: 2026-S2.")),
  inicio: dataISO,
  fim: dataISO,
  descricao: z
    .string()
    .optional()
    .transform((v) => (v ?? "").replace(/<[^>]*>/g, "").trim())
    .pipe(z.string().max(1000, "Descrição: máximo 1000 caracteres."))
    .transform((v) => (v === "" ? null : v)),
  ambito: z.enum(["GERAL", "FACULDADE"], "Selecione o âmbito.").default("GERAL"),
  faculdadeId: z
    .string()
    .optional()
    .transform((v) => (v === undefined || v === "" ? null : Number(v)))
    .pipe(z.number().int().positive().nullable()),
});

// ---------------------------------------------------------------------
// Votação anónima (pública)
// ---------------------------------------------------------------------
export const entradaVotoSchema = z.object({
  codigo: z.string().trim().min(4, "Indique o código da turma.").max(16, "Código inválido."),
  numero: z.string().trim().min(3, "Indique o seu número de estudante.").max(40, "Número inválido."),
  referencia: z.string().trim().max(16, "Referência inválida.").optional(),
  // Honeypot: campo invisível; humanos nunca o preenchem.
  website: z.string().max(200).optional(),
});

// ---------------------------------------------------------------------
// Auditoria de sala de aula (liderança de turma)
// ---------------------------------------------------------------------
export const auditoriaSchema = z.object({
  // turma_docente é opcional ("" = geral); a turma NUNCA vem do formulário.
  turmaDocenteId: z
    .string()
    .optional()
    .transform((v) => (v === undefined || v === "" ? null : Number(v)))
    .pipe(z.number().int().positive().nullable()),
  categoria: z.enum(["DIDATICA", "AVALIACAO", "ASSIDUIDADE", "INFRAESTRUTURA", "TECNOLOGIA", "ADMINISTRATIVO", "CONDUTA", "OUTRO"], "Selecione a categoria."),
  local: z
    .string()
    .optional()
    .transform((v) => (v ?? "").replace(/<[^>]*>/g, "").trim().slice(0, 150))
    .transform((v) => (v === "" ? null : v)),
  gravidade: z.enum(["BAIXA", "MEDIA", "ALTA", "CRITICA"], "Selecione a gravidade."),
  titulo: texto(140),
  descricao: z
    .string()
    .transform((s) => s.replace(/<[^>]*>/g, "").trim())
    .pipe(z.string().min(20, "Descreva o facto com pelo menos 20 caracteres.").max(4000, "Máximo 4000 caracteres.")),
});

// ---------------------------------------------------------------------
// Triagem de ocorrências e curadoria FENT (GAE)
// ---------------------------------------------------------------------
export const estadoAuditoriaSchema = z.object({
  id: idPositivo,
  estado: z.enum(["EM_ANALISE", "ENCAMINHADO_DIRECAO", "RESOLVIDO", "ARQUIVADO"], "Selecione o novo estado."),
  parecer: opcional(2000),
});

export const fentAuditoriaSchema = z.object({
  id: idPositivo,
  // checkbox: presente ("on") = ligar; ausente = desligar
  ativo: z
    .string()
    .optional()
    .transform((v) => v === "on"),
  resumo: opcional(300),
});

export const inquietacaoVisivelSchema = z.object({
  id: idPositivo,
  visivel: z
    .string()
    .optional()
    .transform((v) => v === "1"),
});

// ---------------------------------------------------------------------
// Inquéritos
// ---------------------------------------------------------------------
const faculdadeOpcional = z
  .string()
  .optional()
  .transform((v) => (v === undefined || v === "" ? null : Number(v)))
  .pipe(z.number().int().positive().nullable());

const descOpcional = (max: number) =>
  z
    .string()
    .optional()
    .transform((v) => (v ?? "").replace(/<[^>]*>/g, "").trim())
    .pipe(z.string().max(max, `Máximo ${max} caracteres.`))
    .transform((v) => (v === "" ? null : v));

export const inqueritoSchema = z.object({
  titulo: texto(150),
  descricao: descOpcional(1000),
  publico: z.enum(["ESTUDANTES", "DELEGADOS"], "Selecione o público."),
  ambito: z.enum(["GERAL", "FACULDADE"], "Selecione o âmbito.").default("GERAL"),
  faculdadeId: faculdadeOpcional,
});

export const perguntaSchema = z.object({
  inqueritoId: idPositivo,
  tipo: z.enum(["UNICA", "MULTIPLA", "TEXTO"], "Selecione o tipo de pergunta."),
  texto: texto(600),
  opcoes: z
    .string()
    .optional()
    .transform((v) =>
      (v ?? "")
        .split(/\r?\n/)
        .map((l) => l.replace(/<[^>]*>/g, "").trim())
        .filter(Boolean)
        .map((l) => l.slice(0, 300))
        .slice(0, 20),
    ),
  maxOpcoes: z
    .string()
    .optional()
    .transform((v) => (v === undefined || v === "" ? null : Number(v)))
    .pipe(z.number().int().min(1).max(20).nullable()),
  permiteOutra: z.string().optional().transform((v) => v === "on"),
  obrigatoria: z.string().optional().transform((v) => v === "on"),
});

export const tipoPerguntaSchema = z.object({
  id: idPositivo,
  tipo: z.enum(["UNICA", "MULTIPLA"], "Tipo inválido."),
  maxOpcoes: z
    .string()
    .optional()
    .transform((v) => (v === undefined || v === "" ? null : Number(v)))
    .pipe(z.number().int().min(1).max(20).nullable()),
});

export const entradaInqueritoSchema = z.object({
  referencia: z.string().trim().min(4, "Indique a referência do inquérito.").max(16, "Referência inválida."),
  codigo: z.string().trim().min(4, "Indique o código da turma.").max(16, "Código inválido."),
  numero: z.string().trim().min(3, "Indique o seu número de estudante.").max(40, "Número inválido."),
});
