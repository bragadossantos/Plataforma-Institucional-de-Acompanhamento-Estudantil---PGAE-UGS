"use client";

import { useActionState, useTransition } from "react";
import { useHidratado } from "@/components/use-hidratado";

export type PerguntaView = {
  id: number;
  secao: string | null;
  tipo: "UNICA" | "MULTIPLA" | "TEXTO";
  texto: string;
  maxOpcoes: number | null;
  permiteOutra: boolean;
  obrigatoria: boolean;
  opcoes: { id: number; texto: string }[];
};

export type RespostaState = { erro?: string };
type Acao = (prev: RespostaState, form: FormData) => Promise<RespostaState>;

const CAMPO = "mt-1 min-h-11 w-full rounded-control border border-border bg-surface px-3 text-base";

/** Formulário de resposta a um inquérito (estudantes e delegados). Envio por onSubmit: não perde o que foi escrito. */
export function InqueritoForm({
  perguntas,
  action,
  ocultos,
  rotuloEnvio = "Enviar respostas",
}: {
  perguntas: PerguntaView[];
  action: Acao;
  ocultos?: Record<string, string>;
  rotuloEnvio?: string;
}) {
  const [state, formAction, pending] = useActionState<RespostaState, FormData>(action, {});
  const [, startTransition] = useTransition();
  const hidratado = useHidratado();

  function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const dados = new FormData(e.currentTarget);
    startTransition(() => formAction(dados));
  }

  return (
    <form method="post" onSubmit={enviar} noValidate className="flex flex-col gap-4">
      {ocultos && Object.entries(ocultos).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {perguntas.map((p, i) => {
        const novaSecao = i === 0 || perguntas[i - 1].secao !== p.secao ? p.secao : null;
        return (
          <div key={p.id}>
            {novaSecao && <h2 className="mb-2 mt-2 font-display text-sm font-bold uppercase tracking-wide text-ink-muted">{novaSecao}</h2>}
            <fieldset className="rounded-card border border-border bg-surface p-4">
              <legend className="px-1 text-base font-semibold">
                {i + 1}. {p.texto}
                {p.obrigatoria && <span className="text-crit"> *</span>}
              </legend>
              {p.tipo === "MULTIPLA" && (
                <p className="mb-1 text-xs text-ink-muted">
                  {p.maxOpcoes ? `Pode selecionar até ${p.maxOpcoes} opções.` : "Pode selecionar várias opções."}
                </p>
              )}
              {p.tipo === "TEXTO" ? (
                <textarea name={`t_${p.id}`} rows={3} maxLength={2000} aria-label={p.texto} className="mt-1 w-full rounded-control border border-border bg-bg p-3 text-base" />
              ) : (
                <div className="flex flex-col">
                  {p.opcoes.map((o) => (
                    <label key={o.id} className="flex min-h-11 cursor-pointer items-center gap-3 py-1">
                      <input type={p.tipo === "UNICA" ? "radio" : "checkbox"} name={`p_${p.id}`} value={o.id} className="size-5 accent-[var(--brand)]" />
                      <span>{o.texto}</span>
                    </label>
                  ))}
                  {p.permiteOutra && (
                    <label className="mt-1 text-sm font-semibold">
                      Outra:
                      <input name={`o_${p.id}`} maxLength={300} autoComplete="off" className={CAMPO} />
                    </label>
                  )}
                </div>
              )}
            </fieldset>
          </div>
        );
      })}
      {state.erro && (
        <p role="alert" className="rounded-control bg-crit-bg px-3 py-2 text-sm font-semibold text-crit">
          {state.erro}
        </p>
      )}
      <button disabled={pending || !hidratado} className="min-h-12 rounded-control bg-accent px-4 text-lg font-semibold text-white disabled:opacity-60">
        {pending ? "A enviar…" : rotuloEnvio}
      </button>
    </form>
  );
}
