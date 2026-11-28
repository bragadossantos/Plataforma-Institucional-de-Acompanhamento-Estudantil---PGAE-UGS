"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { AcaoState } from "@/components/form-acao";
import { logAudit } from "@/lib/audit";
import { requireAuth } from "@/lib/auth";
import { getSql } from "@/lib/db";
import {
  alterarEstadoDesafio, alterarEstadoSugestao, criarDesafio, criarSugestao, criarSwot, gerarModelosDesafios, removerItem,
  type Res,
} from "@/lib/desafios-core";
import { GAE_ROLES } from "@/lib/rbac";
import { alternarSchema, texto } from "@/lib/validators";

function dados(form: FormData): Record<string, FormDataEntryValue> {
  const o: Record<string, FormDataEntryValue> = {};
  for (const [k, v] of form.entries()) if (!k.startsWith("$ACTION")) o[k] = v;
  return o;
}

const opc = (max: number) =>
  z.string().optional().transform((v) => (v ?? "").replace(/<[^>]*>/g, "").trim().slice(0, max)).transform((v) => (v === "" ? null : v));
const prioridade = z.enum(["ALTA", "MEDIA", "BAIXA"], "Selecione a prioridade.");

async function executar<T>(schema: z.ZodType<T>, form: FormData, acao: string, fn: (d: T) => Promise<Res>, ok: string): Promise<AcaoState> {
  const s = await requireAuth(GAE_ROLES);
  const p = schema.safeParse(dados(form));
  if (!p.success) return { erro: p.error.issues[0]?.message ?? "Dados inválidos." };
  const r = await fn(p.data);
  if (!r.ok) return { erro: r.erro };
  await logAudit({ actorId: s.id, actorRole: s.role, acao, entidade: "desafios" });
  revalidatePath("/insights");
  return { ok };
}

export async function gerarModelosAction(_: AcaoState, __: FormData): Promise<AcaoState> {
  const s = await requireAuth(GAE_ROLES);
  const r = await gerarModelosDesafios(getSql());
  await logAudit({ actorId: s.id, actorRole: s.role, acao: "GERAR_MODELOS_DESAFIOS", entidade: "desafios", metadados: { ...r } });
  revalidatePath("/insights");
  return { ok: `Gerado a partir de ${r.baseadoEm}: ${r.desafios} desafios, ${r.swot} itens SWOT e ${r.sugestoes} sugestões. Reveja antes de apresentar.` };
}

export async function criarDesafioAction(_: AcaoState, form: FormData) {
  return executar(z.object({ titulo: texto(150), descricao: opc(1500), prioridade, evidencia: opc(1000) }), form, "CRIAR_DESAFIO",
    (d) => criarDesafio(getSql(), d), "Desafio adicionado.");
}

export async function criarSwotAction(_: AcaoState, form: FormData) {
  return executar(
    z.object({ quadrante: z.enum(["FORCA", "FRAQUEZA", "OPORTUNIDADE", "AMEACA"], "Selecione o quadrante."), texto: texto(300), evidencia: opc(300) }),
    form, "CRIAR_SWOT", (d) => criarSwot(getSql(), d), "Item adicionado à análise SWOT.");
}

export async function criarSugestaoAction(_: AcaoState, form: FormData) {
  return executar(
    z.object({
      titulo: texto(150), descricao: opc(1500), prioridade,
      desafioId: z.string().optional().transform((v) => (v ? Number(v) : null)).pipe(z.number().int().positive().nullable()),
    }),
    form, "CRIAR_SUGESTAO", (d) => criarSugestao(getSql(), d), "Sugestão adicionada.");
}

async function remover(form: FormData, tabela: "desafios" | "swot_itens" | "sugestoes_melhoria", acao: string) {
  return executar(alternarSchema, form, acao, (d) => removerItem(getSql(), tabela, d.id), "Removido.");
}
export async function removerDesafioAction(_: AcaoState, form: FormData) {
  return remover(form, "desafios", "REMOVER_DESAFIO");
}
export async function removerSwotAction(_: AcaoState, form: FormData) {
  return remover(form, "swot_itens", "REMOVER_SWOT");
}
export async function removerSugestaoAction(_: AcaoState, form: FormData) {
  return remover(form, "sugestoes_melhoria", "REMOVER_SUGESTAO");
}

export async function estadoDesafioAction(_: AcaoState, form: FormData) {
  return executar(z.object({ id: alternarSchema.shape.id, estado: z.enum(["ABERTO", "EM_CURSO", "RESOLVIDO"]) }), form, "ESTADO_DESAFIO",
    (d) => alterarEstadoDesafio(getSql(), d.id, d.estado), "Estado atualizado.");
}

export async function estadoSugestaoAction(_: AcaoState, form: FormData) {
  return executar(z.object({ id: alternarSchema.shape.id, estado: z.enum(["PROPOSTA", "EM_CURSO", "CONCLUIDA"]) }), form, "ESTADO_SUGESTAO",
    (d) => alterarEstadoSugestao(getSql(), d.id, d.estado), "Estado atualizado.");
}
