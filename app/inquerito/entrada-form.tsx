"use client";

import { useActionState, useTransition } from "react";
import { useHidratado } from "@/components/use-hidratado";
import { iniciarInqueritoAction, type EntradaState } from "./actions";

const campo = "mt-1 min-h-11 w-full rounded-control border border-border bg-surface px-3 text-base";

export function EntradaInqueritoForm() {
  const [state, action, pending] = useActionState<EntradaState, FormData>(iniciarInqueritoAction, {});
  const [, startTransition] = useTransition();
  const hidratado = useHidratado();
  function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const dados = new FormData(e.currentTarget);
    startTransition(() => action(dados));
  }
  return (
    <form method="post" onSubmit={enviar} noValidate className="flex flex-col gap-4">
      <div>
        <label htmlFor="referencia" className="text-sm font-semibold">
          Referência do inquérito
        </label>
        <input id="referencia" name="referencia" placeholder="INQ-7K9P" autoCapitalize="characters" autoComplete="off" spellCheck={false} required className={`${campo} font-mono font-medium uppercase`} />
      </div>
      <div>
        <label htmlFor="codigo" className="text-sm font-semibold">
          Código da turma
        </label>
        <input id="codigo" name="codigo" placeholder="EI3A-7K9P" autoCapitalize="characters" autoComplete="off" spellCheck={false} required className={`${campo} font-mono font-medium uppercase`} />
      </div>
      <div>
        <label htmlFor="numero" className="text-sm font-semibold">
          N.º de estudante
        </label>
        <input id="numero" name="numero" autoComplete="off" spellCheck={false} required className={campo} />
      </div>
      <div aria-hidden="true" className="absolute left-[-9999px] h-0 w-0 overflow-hidden">
        <label htmlFor="website">Não preencher</label>
        <input id="website" name="website" tabIndex={-1} autoComplete="off" />
      </div>
      {state.erro && (
        <p role="alert" className="rounded-control bg-crit-bg px-3 py-2 text-sm font-semibold text-crit">
          {state.erro}
        </p>
      )}
      <button disabled={pending || !hidratado} className="min-h-12 rounded-control bg-accent px-4 text-lg font-semibold text-white disabled:opacity-60">
        {pending ? "A verificar…" : "Continuar"}
      </button>
    </form>
  );
}
