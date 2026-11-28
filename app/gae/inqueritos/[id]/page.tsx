import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AcaoLinha } from "@/components/acao-linha";
import { AppShell } from "@/components/app-shell";
import { FormAcao } from "@/components/form-acao";
import { requireAuth } from "@/lib/auth";
import { getSql } from "@/lib/db";
import { obterInquerito } from "@/lib/inqueritos-core";
import { GAE_ROLES } from "@/lib/rbac";
import {
  abrirInqueritoAction, adicionarPerguntaAction, alterarTipoAction, encerrarInqueritoAction, removerPerguntaAction,
} from "../actions";

export const metadata: Metadata = { title: "Inquérito · PGAE" };

const TIPO: Record<string, string> = { UNICA: "Escolha única", MULTIPLA: "Escolha múltipla", TEXTO: "Texto livre" };
const SELECT = "mt-1 min-h-11 w-full rounded-control border border-border bg-surface px-3 text-base";

export default async function InqueritoPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ importado?: string; avisos?: string }>;
}) {
  const user = await requireAuth(GAE_ROLES);
  const { id } = await params;
  const q = await searchParams;
  if (!/^\d+$/.test(id)) notFound();
  const sql = getSql();
  const inq = await obterInquerito(sql, Number(id));
  if (!inq) notFound();
  const [{ n }] = await sql`SELECT COUNT(*)::int AS n FROM inquerito_respostas WHERE inquerito_id = ${inq.id}`;
  const rascunho = inq.estado === "RASCUNHO";

  return (
    <AppShell user={user} current="/gae/inqueritos" title={inq.titulo}>
      <p className="mb-4 text-sm">
        <Link href="/gae/inqueritos" className="font-semibold text-brand underline">
          ← Todos os inquéritos
        </Link>
      </p>

      {q.importado && (
        <p role="status" className="mb-4 max-w-prose rounded-control bg-warn-bg px-3 py-2 text-sm font-semibold text-warn">
          Lidas {q.importado} perguntas do PDF{Number(q.avisos) > 0 ? ` (${q.avisos} aviso(s))` : ""}. Reveja os tipos e as opções antes de abrir: o PDF não indica sempre se uma pergunta
          é de escolha única ou múltipla.
        </p>
      )}

      <section className="mb-6 grid gap-4 rounded-card border border-border bg-surface p-4 md:grid-cols-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Referência</p>
          <p className="mt-1 font-mono text-2xl font-medium tracking-wider">{inq.referencia}</p>
          <p className="mt-1 text-sm text-ink-muted">
            {inq.publico === "ESTUDANTES"
              ? "Os estudantes respondem em /inquerito com esta referência, o código da turma e o n.º de estudante."
              : "Os delegados respondem na sua área, em Inquéritos."}
          </p>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Estado</p>
          <p className="mt-1 font-display text-2xl font-bold">{rascunho ? "Rascunho" : inq.estado === "ATIVO" ? "Aberto" : "Encerrado"}</p>
          <p className="mt-1 text-sm text-ink-muted">{n} respostas</p>
        </div>
        <div className="flex flex-wrap items-start gap-2">
          {rascunho && <AcaoLinha action={abrirInqueritoAction} id={inq.id} label="Abrir inquérito" />}
          {inq.estado === "ATIVO" && <AcaoLinha action={encerrarInqueritoAction} id={inq.id} label="Encerrar" />}
          <Link href={`/gae/inqueritos/${inq.id}/resultados`} className="flex min-h-11 items-center rounded-control border border-border px-3 text-sm font-semibold hover:bg-bg">
            Ver resultados
          </Link>
        </div>
      </section>

      {inq.descricao && <p className="mb-4 max-w-prose text-sm text-ink-muted">{inq.descricao}</p>}

      <h2 className="mb-3 font-display text-lg font-bold">Perguntas ({inq.perguntas.length})</h2>
      <ol className="mb-6 flex flex-col gap-3">
        {inq.perguntas.map((p, i) => {
          const nova = i === 0 || inq.perguntas[i - 1].secao !== p.secao ? p.secao : null;
          return (
            <li key={p.id}>
              {nova && <p className="mb-1 mt-2 text-xs font-bold uppercase tracking-wide text-ink-muted">{nova}</p>}
              <div className="rounded-card border border-border bg-surface p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="max-w-prose font-semibold">
                    {i + 1}. {p.texto}
                  </p>
                  <span className="rounded-full bg-border px-2.5 py-0.5 text-xs font-semibold">
                    {TIPO[p.tipo]}
                    {p.tipo === "MULTIPLA" && p.maxOpcoes ? ` · até ${p.maxOpcoes}` : ""}
                  </span>
                </div>
                {p.opcoes.length > 0 && (
                  <ul className="mt-2 list-disc pl-5 text-sm">
                    {p.opcoes.map((o) => (
                      <li key={o.id}>{o.texto}</li>
                    ))}
                    {p.permiteOutra && <li className="text-ink-muted">Outra (texto livre)</li>}
                  </ul>
                )}
                {rascunho && (
                  <div className="mt-3 flex flex-wrap items-start gap-2 border-t border-border pt-3">
                    {p.tipo !== "TEXTO" && (
                      <>
                        <AcaoLinha action={alterarTipoAction} id={p.id} label="Tornar de escolha única" extra={{ tipo: "UNICA" }} />
                        <AcaoLinha action={alterarTipoAction} id={p.id} label="Tornar de escolha múltipla" extra={{ tipo: "MULTIPLA" }} />
                      </>
                    )}
                    <AcaoLinha action={removerPerguntaAction} id={p.id} label="Remover" />
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>

      {rascunho ? (
        <section className="max-w-3xl rounded-card border border-border bg-surface p-4">
          <h2 className="mb-3 font-display text-lg font-bold">Acrescentar pergunta</h2>
          <FormAcao action={adicionarPerguntaAction} submit="Adicionar pergunta">
            <input type="hidden" name="inqueritoId" value={inq.id} />
            <div>
              <label htmlFor="tipo" className="text-sm font-semibold">
                Tipo
              </label>
              <select id="tipo" name="tipo" defaultValue="UNICA" className={SELECT}>
                <option value="UNICA">Escolha única</option>
                <option value="MULTIPLA">Escolha múltipla</option>
                <option value="TEXTO">Texto livre</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="texto" className="text-sm font-semibold">
                Pergunta
              </label>
              <input id="texto" name="texto" required maxLength={600} autoComplete="off" className={SELECT} />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="opcoes" className="text-sm font-semibold">
                Opções (uma por linha; só para escolha única ou múltipla)
              </label>
              <textarea id="opcoes" name="opcoes" rows={4} className="mt-1 w-full rounded-control border border-border bg-surface p-3 text-base" />
            </div>
            <div>
              <label htmlFor="maxOpcoes" className="text-sm font-semibold">
                Máx. de opções (múltipla)
              </label>
              <input id="maxOpcoes" name="maxOpcoes" type="number" min={1} max={20} className={SELECT} />
            </div>
            <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
              <input type="checkbox" name="permiteOutra" className="size-5" /> Permitir &quot;Outra&quot;
            </label>
            <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
              <input type="checkbox" name="obrigatoria" className="size-5" /> Obrigatória
            </label>
          </FormAcao>
        </section>
      ) : (
        <p className="text-sm text-ink-muted">Um inquérito aberto ou encerrado já não pode ser editado.</p>
      )}
    </AppShell>
  );
}
