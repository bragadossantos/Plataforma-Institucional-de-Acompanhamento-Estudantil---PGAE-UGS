import type { Metadata } from "next";
import Link from "next/link";
import { Emblema } from "@/components/logo";
import { EntradaInqueritoForm } from "./entrada-form";

export const metadata: Metadata = { title: "Inquérito · PGAE" };

export default function InqueritoPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col gap-5 px-4 py-6">
      <header className="flex items-center gap-3">
        <Emblema tamanho={52} priority />
        <div>
          <p className="font-display text-sm font-medium tracking-wide text-ink-muted">PGAE · UGS</p>
          <h1 className="font-display text-2xl font-bold leading-tight">Responder a um inquérito</h1>
        </div>
      </header>

      <div className="rounded-card bg-ok-bg p-4 text-ok" role="note">
        <p className="font-semibold">✔ Respostas anónimas</p>
        <p className="text-sm">O teu número serve apenas para validar que és desta turma e para não responderes duas vezes.</p>
      </div>

      <EntradaInqueritoForm />

      <p className="text-xs text-ink-muted">
        Recolhemos apenas o necessário (Lei n.º 22/11, Proteção de Dados Pessoais). O teu número não fica junto das tuas respostas.{" "}
        <Link href="/votar" className="font-semibold text-brand underline">
          Queres antes votar nos docentes?
        </Link>
      </p>
    </main>
  );
}
