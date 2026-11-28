import { logAudit } from "@/lib/audit";
import { authApi } from "@/lib/auth-api";
import { getSql } from "@/lib/db";
import { resultados } from "@/lib/inqueritos-core";
import { GAE_ROLES } from "@/lib/rbac";
import { celulaCsv } from "@/lib/relatorio";

export const dynamic = "force-dynamic";

const data = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
const num = (v: string | null) => (v && /^\d+$/.test(v) ? Number(v) : null);

export async function GET(request: Request) {
  const a = await authApi(GAE_ROLES);
  if (!a.ok) return a.response;

  const q = new URL(request.url).searchParams;
  const id = num(q.get("id"));
  if (id === null) return Response.json({ erro: "Indique o inquérito (?id=)." }, { status: 400 });

  const r = await resultados(getSql(), id, { faculdadeId: num(q.get("faculdade")), de: data(q.get("de")), ate: data(q.get("ate")) });
  if (!r) return Response.json({ erro: "Inquérito não encontrado." }, { status: 404 });

  const linhas: (string | number)[][] = [["Pergunta", "Opção / texto", "Respostas", "Percentagem"]];
  for (const p of r.perguntas) {
    const enunciado = `${p.ordem}. ${p.texto}`;
    for (const o of p.opcoes) linhas.push([enunciado, o.texto, o.total, `${o.pct.toFixed(1).replace(".", ",")} %`]);
    for (const t of p.outras) linhas.push([enunciado, `Outra: ${t}`, 1, ""]);
    if (p.tipo === "TEXTO") {
      if (p.textosOcultos) linhas.push([enunciado, "Amostra insuficiente para preservação do anonimato (< 5 respostas)", "", ""]);
      for (const t of p.textos) linhas.push([enunciado, t, 1, ""]);
    }
  }
  const csv = `﻿${linhas.map((l) => l.map((c) => celulaCsv(c)).join(";")).join("\r\n")}\r\n`;

  await logAudit({
    actorId: a.user.id, actorRole: a.user.role, acao: "EXPORTAR_INQUERITO_CSV", entidade: "inquerito", entidadeId: id,
    metadados: { respostas: r.totalRespostas },
  });
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="pgae-inquerito-${id}-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
