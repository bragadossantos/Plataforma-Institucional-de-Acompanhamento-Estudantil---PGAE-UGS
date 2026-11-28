"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAuth } from "@/lib/auth";
import { getSql } from "@/lib/db";
import { inqueritosAplicaveis, obterInquerito, submeterResposta } from "@/lib/inqueritos-core";
import { lerRespostas } from "@/lib/inquerito-form";
import { LIDERANCA_ROLES } from "@/lib/rbac";
import { alternarSchema } from "@/lib/validators";

export type RespostaState = { erro?: string };

/** Resposta de um delegado. A turma vem da sessão; o inquérito tem de se aplicar a essa turma. */
export async function responderDelegadoAction(_: RespostaState, form: FormData): Promise<RespostaState> {
  const s = await requireAuth(LIDERANCA_ROLES);
  if (s.turmaId === null) return { erro: "A sua conta não tem turma associada." };

  const p = alternarSchema.safeParse({ id: form.get("inqueritoId") });
  if (!p.success) return { erro: "Pedido inválido." };
  const sql = getSql();
  const aplicaveis = await inqueritosAplicaveis(sql, s.turmaId, "DELEGADOS");
  if (!aplicaveis.some((i) => i.id === p.data.id)) return { erro: "Este inquérito não está aberto para a sua turma." };

  const inq = await obterInquerito(sql, p.data.id);
  if (!inq) return { erro: "Inquérito não encontrado." };
  const pepper = process.env.VOTE_PEPPER;
  if (!pepper || pepper.length < 32) throw new Error("VOTE_PEPPER em falta ou demasiado curto.");

  const r = await submeterResposta(sql, inq.id, { chave: `U:${s.id}`, turmaId: s.turmaId }, lerRespostas(form, inq), pepper);
  if (!r.ok) return { erro: r.erro };
  revalidatePath("/delegado/inqueritos");
  redirect("/delegado/inqueritos?respondido=1");
}
