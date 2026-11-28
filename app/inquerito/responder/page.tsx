import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Emblema } from "@/components/logo";
import { InqueritoForm } from "@/components/inquerito-form";
import { getSql } from "@/lib/db";
import { obterInquerito } from "@/lib/inqueritos-core";
import { responderInqueritoAction, testemunhoInquerito } from "../actions";

export const metadata: Metadata = { title: "Inquérito · PGAE" };

export default async function ResponderPage() {
  const t = await testemunhoInquerito();
  if (!t) redirect("/inquerito");
  const inq = await obterInquerito(getSql(), t.inqueritoId);
  if (!inq || inq.estado !== "ATIVO") redirect("/inquerito");

  return (
    <main className="mx-auto min-h-screen max-w-md px-4 py-6">
      <div className="mb-4 flex items-center gap-2">
        <Emblema tamanho={36} priority />
        <span className="font-display text-sm font-medium tracking-wide text-ink-muted">PGAE · UGS</span>
      </div>
      <h1 className="font-display text-2xl font-bold">{inq.titulo}</h1>
      {(inq.descricao || inq.introducao) && <p className="mt-2 whitespace-pre-line text-sm text-ink-muted">{inq.descricao ?? inq.introducao}</p>}
      <p className="my-3 rounded-control bg-ok-bg px-3 py-2 text-sm font-semibold text-ok">✔ Respostas anónimas</p>
      <InqueritoForm perguntas={inq.perguntas} action={responderInqueritoAction} rotuloEnvio="Enviar respostas anónimas" />
    </main>
  );
}
