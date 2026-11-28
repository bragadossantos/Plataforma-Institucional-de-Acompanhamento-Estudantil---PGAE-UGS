import type { Metadata } from "next";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { requireAuth } from "@/lib/auth";
import { getSql } from "@/lib/db";
import { inqueritosAplicaveis, jaRespondeu } from "@/lib/inqueritos-core";
import { LIDERANCA_ROLES } from "@/lib/rbac";

export const metadata: Metadata = { title: "Inquéritos · PGAE" };

export default async function DelegadoInqueritos({ searchParams }: { searchParams: Promise<{ respondido?: string }> }) {
  const user = await requireAuth(LIDERANCA_ROLES);
  const q = await searchParams;
  const sql = getSql();
  const pepper = process.env.VOTE_PEPPER ?? "";
  const lista = user.turmaId === null ? [] : await inqueritosAplicaveis(sql, user.turmaId, "DELEGADOS");
  const estado = await Promise.all(lista.map(async (i) => ({ ...i, feito: pepper.length >= 32 ? await jaRespondeu(sql, i.id, `U:${user.id}`, pepper) : false })));

  return (
    <AppShell user={user} current="/delegado/inqueritos" title="Inquéritos para delegados">
      {q.respondido && (
        <p role="status" className="mb-4 rounded-control bg-ok-bg px-3 py-2 text-sm font-semibold text-ok">
          Obrigado! A sua resposta foi registada.
        </p>
      )}
      {estado.length === 0 ? (
        <p className="max-w-prose text-ink-muted">Não há inquéritos abertos para a sua turma.</p>
      ) : (
        <ul className="flex max-w-2xl flex-col gap-3">
          {estado.map((i) => (
            <li key={i.id} className="rounded-card border border-border bg-surface p-4">
              <p className="font-semibold">{i.titulo}</p>
              {i.descricao && <p className="mt-1 text-sm text-ink-muted">{i.descricao}</p>}
              {i.feito ? (
                <p className="mt-2 text-sm font-semibold text-ok">✔ Já respondeu</p>
              ) : (
                <Link href={`/delegado/inqueritos/${i.id}`} className="mt-3 inline-flex min-h-11 items-center rounded-control bg-accent px-4 font-semibold text-white">
                  Responder
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}
    </AppShell>
  );
}
