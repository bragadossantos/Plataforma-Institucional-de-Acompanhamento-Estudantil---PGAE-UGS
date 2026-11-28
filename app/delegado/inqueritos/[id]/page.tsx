import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { InqueritoForm } from "@/components/inquerito-form";
import { requireAuth } from "@/lib/auth";
import { getSql } from "@/lib/db";
import { inqueritosAplicaveis, obterInquerito } from "@/lib/inqueritos-core";
import { LIDERANCA_ROLES } from "@/lib/rbac";
import { responderDelegadoAction } from "../actions";

export const metadata: Metadata = { title: "Inquérito · PGAE" };

export default async function ResponderDelegado({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireAuth(LIDERANCA_ROLES);
  const { id } = await params;
  if (!/^\d+$/.test(id) || user.turmaId === null) notFound();
  const sql = getSql();
  const aplicaveis = await inqueritosAplicaveis(sql, user.turmaId, "DELEGADOS");
  if (!aplicaveis.some((i) => i.id === Number(id))) redirect("/delegado/inqueritos");
  const inq = await obterInquerito(sql, Number(id));
  if (!inq) notFound();

  return (
    <AppShell user={user} current="/delegado/inqueritos" title={inq.titulo}>
      {(inq.introducao || inq.descricao) && <p className="mb-4 max-w-prose text-sm text-ink-muted">{inq.introducao ?? inq.descricao}</p>}
      <div className="max-w-2xl">
        <InqueritoForm perguntas={inq.perguntas} action={responderDelegadoAction} ocultos={{ inqueritoId: String(inq.id) }} />
      </div>
    </AppShell>
  );
}
