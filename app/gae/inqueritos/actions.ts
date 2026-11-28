"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { AcaoState } from "@/components/form-acao";
import { logAudit } from "@/lib/audit";
import { requireAuth } from "@/lib/auth";
import { getSql } from "@/lib/db";
import {
  abrirInquerito, adicionarPergunta, alterarTipoPergunta, criarInquerito, encerrarInquerito, perguntaDeLida, removerPergunta,
  type Res,
} from "@/lib/inqueritos-core";
import { extrairTextoPdf, lerQuestionario } from "@/lib/pdf-inquerito";
import { GAE_ROLES } from "@/lib/rbac";
import { alternarSchema, inqueritoSchema, perguntaSchema, tipoPerguntaSchema } from "@/lib/validators";

const MAX_PDF = 5 * 1024 * 1024;

function dados(form: FormData): Record<string, FormDataEntryValue> {
  const o: Record<string, FormDataEntryValue> = {};
  for (const [k, v] of form.entries()) if (!k.startsWith("$ACTION")) o[k] = v;
  return o;
}

export async function criarInqueritoAction(_: AcaoState, form: FormData): Promise<AcaoState> {
  const s = await requireAuth(GAE_ROLES);
  const p = inqueritoSchema.safeParse(dados(form));
  if (!p.success) return { erro: p.error.issues[0]?.message ?? "Dados inválidos." };
  const r = await criarInquerito(getSql(), p.data, s.id);
  if (!r.ok) return { erro: r.erro };
  await logAudit({ actorId: s.id, actorRole: s.role, acao: "CRIAR_INQUERITO", entidade: "inquerito", entidadeId: r.id });
  revalidatePath("/gae/inqueritos");
  redirect(`/gae/inqueritos/${r.id}`);
}

/** Cria um inquérito em rascunho a partir de um PDF com texto selecionável. O GAE revê as perguntas antes de abrir. */
export async function importarPdfAction(_: AcaoState, form: FormData): Promise<AcaoState> {
  const s = await requireAuth(GAE_ROLES);
  const p = inqueritoSchema.safeParse(dados(form));
  if (!p.success) return { erro: p.error.issues[0]?.message ?? "Dados inválidos." };

  const ficheiro = form.get("pdf");
  if (!(ficheiro instanceof File) || ficheiro.size === 0) return { erro: "Escolha um ficheiro PDF." };
  if (ficheiro.size > MAX_PDF) return { erro: "O PDF é demasiado grande (máximo 5 MB)." };
  const bytes = new Uint8Array(await ficheiro.arrayBuffer());
  if (Buffer.from(bytes.subarray(0, 5)).toString() !== "%PDF-") return { erro: "O ficheiro não é um PDF válido." };

  let texto: string;
  try {
    texto = await extrairTextoPdf(bytes);
  } catch {
    return { erro: "Não foi possível ler o PDF. Exporte-o de novo a partir do Word ou do editor." };
  }
  if (texto.trim().length < 20) {
    return { erro: "O PDF não tem texto selecionável (parece digitalizado ou fotografado). Exporte-o a partir do Word, ou crie o inquérito à mão." };
  }
  const lido = lerQuestionario(texto);
  if (lido.perguntas.length === 0) return { erro: lido.avisos[0] ?? "Não foram encontradas perguntas no PDF." };

  const r = await criarInquerito(
    getSql(),
    { ...p.data, introducao: lido.introducao, origem: "PDF", perguntas: lido.perguntas.map(perguntaDeLida) },
    s.id,
  );
  if (!r.ok) return { erro: r.erro };
  await logAudit({
    actorId: s.id, actorRole: s.role, acao: "IMPORTAR_INQUERITO_PDF", entidade: "inquerito", entidadeId: r.id,
    metadados: { perguntas: lido.perguntas.length, avisos: lido.avisos.length },
  });
  revalidatePath("/gae/inqueritos");
  redirect(`/gae/inqueritos/${r.id}?importado=${lido.perguntas.length}&avisos=${lido.avisos.length}`);
}

async function sobreId(form: FormData, acao: string, fn: (id: number) => Promise<Res>, msg: string, pagina?: number): Promise<AcaoState> {
  const s = await requireAuth(GAE_ROLES);
  const p = alternarSchema.safeParse(dados(form));
  if (!p.success) return { erro: "Pedido inválido." };
  const r = await fn(p.data.id);
  if (!r.ok) return { erro: r.erro };
  await logAudit({ actorId: s.id, actorRole: s.role, acao, entidade: "inquerito", entidadeId: pagina ?? p.data.id });
  revalidatePath("/gae/inqueritos");
  revalidatePath(`/gae/inqueritos/${pagina ?? p.data.id}`);
  return { ok: msg };
}

export async function abrirInqueritoAction(_: AcaoState, form: FormData) {
  return sobreId(form, "ABRIR_INQUERITO", (id) => abrirInquerito(getSql(), id), "Inquérito aberto: já pode ser respondido.");
}

export async function encerrarInqueritoAction(_: AcaoState, form: FormData) {
  return sobreId(form, "ENCERRAR_INQUERITO", (id) => encerrarInquerito(getSql(), id), "Inquérito encerrado.");
}

export async function adicionarPerguntaAction(_: AcaoState, form: FormData): Promise<AcaoState> {
  const s = await requireAuth(GAE_ROLES);
  const p = perguntaSchema.safeParse(dados(form));
  if (!p.success) return { erro: p.error.issues[0]?.message ?? "Dados inválidos." };
  const { inqueritoId, ...resto } = p.data;
  const r = await adicionarPergunta(getSql(), inqueritoId, { ...resto, maxOpcoes: resto.tipo === "MULTIPLA" ? resto.maxOpcoes : null });
  if (!r.ok) return { erro: r.erro };
  await logAudit({ actorId: s.id, actorRole: s.role, acao: "ADICIONAR_PERGUNTA", entidade: "inquerito", entidadeId: inqueritoId });
  revalidatePath(`/gae/inqueritos/${inqueritoId}`);
  return { ok: "Pergunta adicionada." };
}

export async function removerPerguntaAction(_: AcaoState, form: FormData): Promise<AcaoState> {
  const s = await requireAuth(GAE_ROLES);
  const p = alternarSchema.safeParse(dados(form));
  if (!p.success) return { erro: "Pedido inválido." };
  const sql = getSql();
  const [q] = await sql`SELECT inquerito_id FROM inquerito_perguntas WHERE id = ${p.data.id}`;
  const r = await removerPergunta(sql, p.data.id);
  if (!r.ok) return { erro: r.erro };
  await logAudit({ actorId: s.id, actorRole: s.role, acao: "REMOVER_PERGUNTA", entidade: "inquerito", entidadeId: q?.inquerito_id });
  if (q) revalidatePath(`/gae/inqueritos/${q.inquerito_id}`);
  return { ok: "Pergunta removida." };
}

export async function alterarTipoAction(_: AcaoState, form: FormData): Promise<AcaoState> {
  const s = await requireAuth(GAE_ROLES);
  const p = tipoPerguntaSchema.safeParse(dados(form));
  if (!p.success) return { erro: p.error.issues[0]?.message ?? "Pedido inválido." };
  const sql = getSql();
  const [q] = await sql`SELECT inquerito_id FROM inquerito_perguntas WHERE id = ${p.data.id}`;
  const r = await alterarTipoPergunta(sql, p.data.id, p.data.tipo, p.data.maxOpcoes);
  if (!r.ok) return { erro: r.erro };
  await logAudit({ actorId: s.id, actorRole: s.role, acao: "ALTERAR_TIPO_PERGUNTA", entidade: "inquerito", entidadeId: q?.inquerito_id });
  if (q) revalidatePath(`/gae/inqueritos/${q.inquerito_id}`);
  return { ok: "Tipo atualizado." };
}
