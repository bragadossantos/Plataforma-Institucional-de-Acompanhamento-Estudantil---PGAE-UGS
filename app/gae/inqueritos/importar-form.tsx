"use client";

import { useActionState, useTransition } from "react";
import { useHidratado } from "@/components/use-hidratado";
import { importarPdfAction } from "./actions";
import type { AcaoState } from "@/components/form-acao";

const CAMPO = "mt-1 min-h-11 w-full rounded-control border border-border bg-surface px-3 text-base";

export function ImportarPdfForm({ faculdades }: { faculdades: { id: number; sigla: string }[] }) {
  const [state, action, pending] = useActionState<AcaoState, FormData>(importarPdfAction, {});
  const [, startTransition] = useTransition();
  const hidratado = useHidratado();
  function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const dados = new FormData(e.currentTarget);
    startTransition(() => action(dados));
  }
  return (
    <form method="post" encType="multipart/form-data" onSubmit={enviar} noValidate className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <label htmlFor="pdf-titulo" className="text-sm font-semibold">
            Título
          </label>
          <input id="pdf-titulo" name="titulo" required maxLength={150} autoComplete="off" className={CAMPO} />
        </div>
        <div>
          <label htmlFor="pdf-publico" className="text-sm font-semibold">
            Para quem
          </label>
          <select id="pdf-publico" name="publico" defaultValue="ESTUDANTES" className={CAMPO}>
            <option value="ESTUDANTES">Estudantes</option>
            <option value="DELEGADOS">Delegados</option>
          </select>
        </div>
        <div>
          <label htmlFor="pdf-ambito" className="text-sm font-semibold">
            Âmbito
          </label>
          <select id="pdf-ambito" name="ambito" defaultValue="GERAL" className={CAMPO}>
            <option value="GERAL">Geral</option>
            <option value="FACULDADE">Por faculdade</option>
          </select>
        </div>
        <div>
          <label htmlFor="pdf-fac" className="text-sm font-semibold">
            Faculdade (se por faculdade)
          </label>
          <select id="pdf-fac" name="faculdadeId" defaultValue="" className={CAMPO}>
            <option value="">—</option>
            {faculdades.map((f) => (
              <option key={f.id} value={f.id}>
                {f.sigla}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="pdf-ficheiro" className="text-sm font-semibold">
            Ficheiro PDF (até 5 MB, com texto selecionável)
          </label>
          <input id="pdf-ficheiro" name="pdf" type="file" accept="application/pdf,.pdf" required className={`${CAMPO} py-2`} />
        </div>
      </div>
      {state.erro && (
        <p role="alert" className="rounded-control bg-crit-bg px-3 py-2 text-sm font-semibold text-crit">
          {state.erro}
        </p>
      )}
      <div>
        <button disabled={pending || !hidratado} className="min-h-11 rounded-control bg-accent px-4 font-semibold text-white disabled:opacity-60">
          {pending ? "A ler o PDF…" : "Ler PDF e criar inquérito"}
        </button>
      </div>
    </form>
  );
}
