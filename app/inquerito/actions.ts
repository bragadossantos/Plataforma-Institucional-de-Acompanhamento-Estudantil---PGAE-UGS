"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ipHash } from "@/lib/audit";
import { idEstudanteValido, normalizarIdEstudante } from "@/lib/crypto-vote";
import { getSql } from "@/lib/db";
import { jaRespondeu, obterInquerito, resolverEntradaEstudante, submeterResposta } from "@/lib/inqueritos-core";
import { lerRespostas } from "@/lib/inquerito-form";
import { consumir, excedido, LIMITE_CODIGO_ERRADO, LIMITE_VOTO, registar } from "@/lib/rate-limit";
import { entradaInqueritoSchema } from "@/lib/validators";
import { signVoteToken, verifyVoteToken } from "@/lib/vote-token";

const COOKIE = "pgae_inq";
const ESCOPO = "inquerito";
const TTL_S = 30 * 60;

export type EntradaState = { erro?: string };

function segredo(k: "SESSION_SECRET" | "VOTE_PEPPER"): string {
  const s = process.env[k];
  if (!s || s.length < 32) throw new Error(`${k} em falta ou demasiado curto (mínimo 32 caracteres).`);
  return s;
}

async function chaveIp(prefixo: string): Promise<string> {
  return `${prefixo}:${(await ipHash()) ?? "desconhecido"}`;
}

/** Ecrã 1: referência do inquérito + código da turma + n.º de estudante. Nada é gravado; o testemunho vai num cookie assinado. */
export async function iniciarInqueritoAction(_: EntradaState, form: FormData): Promise<EntradaState> {
  const sql = getSql();
  if (String(form.get("website") ?? "") !== "") redirect("/inquerito/concluido"); // honeypot

  if (!(await consumir(sql, await chaveIp("voto"), LIMITE_VOTO)).permitido) {
    return { erro: "Demasiados pedidos a partir desta rede. Aguarde alguns minutos." };
  }
  const chaveCodigo = await chaveIp("codigo");
  if (await excedido(sql, chaveCodigo, LIMITE_CODIGO_ERRADO)) {
    return { erro: "Demasiadas tentativas com dados errados. Aguarde 15 minutos." };
  }

  const p = entradaInqueritoSchema.safeParse({
    referencia: form.get("referencia"),
    codigo: form.get("codigo"),
    numero: form.get("numero"),
  });
  if (!p.success) return { erro: p.error.issues[0]?.message ?? "Dados inválidos." };

  const id = normalizarIdEstudante(p.data.numero);
  if (!idEstudanteValido(id)) return { erro: "Número de estudante inválido (3 a 20 letras e números)." };

  const alvo = await resolverEntradaEstudante(sql, p.data.referencia, p.data.codigo);
  if (!alvo) {
    await registar(sql, chaveCodigo, LIMITE_CODIGO_ERRADO.janelaSeg);
    return { erro: "Referência ou código inválidos, ou o inquérito não está aberto para a tua turma." };
  }
  if (await jaRespondeu(sql, alvo.inqueritoId, `E:${id}`, segredo("VOTE_PEPPER"))) {
    return { erro: "Já respondeste a este inquérito." };
  }

  const token = signVoteToken({ t: alvo.turmaId, c: alvo.inqueritoId, id, exp: Date.now() + TTL_S * 1000 }, segredo("SESSION_SECRET"), ESCOPO);
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/inquerito",
    maxAge: TTL_S,
  });
  redirect("/inquerito/responder");
}

export type RespostaState = { erro?: string };

/** Ecrã 2: grava a resposta. Turma e inquérito vêm do cookie assinado, nunca do formulário. */
export async function responderInqueritoAction(_: RespostaState, form: FormData): Promise<RespostaState> {
  const sql = getSql();
  const jar = await cookies();
  const t = verifyVoteToken(jar.get(COOKIE)?.value ?? "", segredo("SESSION_SECRET"), Date.now(), ESCOPO);
  if (!t) redirect("/inquerito");

  if (!(await consumir(sql, await chaveIp("voto"), LIMITE_VOTO)).permitido) {
    return { erro: "Demasiados pedidos a partir desta rede. Aguarde alguns minutos." };
  }
  const inq = await obterInquerito(sql, t.c);
  if (!inq || inq.publico !== "ESTUDANTES") redirect("/inquerito");

  const r = await submeterResposta(sql, inq.id, { chave: `E:${t.id}`, turmaId: t.t }, lerRespostas(form, inq), segredo("VOTE_PEPPER"));
  if (!r.ok) return { erro: r.erro };

  jar.delete({ name: COOKIE, path: "/inquerito" });
  redirect("/inquerito/concluido");
}

export async function testemunhoInquerito(): Promise<{ turmaId: number; inqueritoId: number } | null> {
  const t = verifyVoteToken((await cookies()).get(COOKIE)?.value ?? "", segredo("SESSION_SECRET"), Date.now(), ESCOPO);
  return t ? { turmaId: t.t, inqueritoId: t.c } : null;
}
