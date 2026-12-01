import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { requireAuth } from "@/lib/auth";
import { visaoGeral } from "@/lib/base-core";
import { getSql } from "@/lib/db";
import { GAE_ROLES } from "@/lib/rbac";

export const metadata: Metadata = { title: "Base de dados · PGAE" };

const th = "px-4 py-3";
const td = "px-4 py-2";

export default async function BaseDadosPage() {
  const user = await requireAuth(GAE_ROLES);
  const v = await visaoGeral(getSql());
  const declarados = v.cursos.reduce((s, c) => s + c.estudantesDeclarados, 0);
  const comDeclaracoes = v.cursos.some((c) => c.declaracoes > 0);

  return (
    <AppShell user={user} current="/gae/base-dados" title="Base de dados do GAE">
      <p className="mb-6 max-w-prose text-sm text-ink-muted">
        Resumo para apoiar os estudantes: quantas faculdades, cursos, turmas e estudantes há, e quantos delegados estão registados. A
        coluna &quot;Declarado&quot; vem dos inquéritos aos delegados (números aproximados indicados por eles).
      </p>

      <section aria-label="Totais" className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Kpi rot="Faculdades" val={v.faculdades.length} />
        <Kpi rot="Cursos" val={v.cursos.length} />
        <Kpi rot="Turmas registadas" val={v.totais.turmas} />
        <Kpi rot="Estudantes (aprox.)" val={v.totais.estudantes} nota="Estimativa dos delegados, não é uma contagem exata" />
        <Kpi rot="Líderes de turma" val={v.totais.lideranca} nota="Delegados, subdelegados e secretários" />
      </section>

      <h2 className="mb-2 font-display text-lg font-bold">Por faculdade</h2>
      <div className="mb-8 overflow-x-auto rounded-card border border-border bg-surface">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border text-xs uppercase tracking-wide text-ink-muted">
            <tr>
              <th className={th}>Faculdade</th>
              <th className={`${th} text-right`}>Cursos</th>
              <th className={`${th} text-right`}>Turmas</th>
              <th className={`${th} text-right`}>Estudantes (aprox.)</th>
              <th className={`${th} text-right`}>Delegados</th>
            </tr>
          </thead>
          <tbody>
            {v.faculdades.map((f) => (
              <tr key={f.id} className="border-b border-border last:border-0">
                <td className={td}>
                  <span className="font-mono text-xs font-medium">{f.sigla}</span>
                  <span className="block">{f.nome}</span>
                </td>
                <td className={`${td} text-right tabular-nums`}>{f.cursos}</td>
                <td className={`${td} text-right tabular-nums`}>{f.turmas}</td>
                <td className={`${td} text-right tabular-nums`}>{f.estudantes}</td>
                <td className={`${td} text-right tabular-nums`}>{f.delegados}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {v.faculdades.length === 0 && <p className="px-4 py-6 text-ink-muted">Ainda não há faculdades registadas.</p>}
      </div>

      <h2 className="mb-2 font-display text-lg font-bold">Por curso</h2>
      <div className="overflow-x-auto rounded-card border border-border bg-surface">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border text-xs uppercase tracking-wide text-ink-muted">
            <tr>
              <th className={th}>Curso</th>
              <th className={`${th} text-right`}>Turmas</th>
              <th className={`${th} text-right`}>Estudantes (aprox.)</th>
              <th className={`${th} text-right`}>Delegados</th>
              <th className={`${th} text-right`}>Sem delegado</th>
              {comDeclaracoes && <th className={`${th} text-right`}>Declarado (inquéritos)</th>}
            </tr>
          </thead>
          <tbody>
            {v.cursos.map((c) => (
              <tr key={c.cursoId} className="border-b border-border last:border-0">
                <td className={td}>
                  <span className="font-mono text-xs font-medium">{c.faculdade}</span>
                  <span className="block font-semibold">{c.curso}</span>
                </td>
                <td className={`${td} text-right tabular-nums`}>{c.turmas}</td>
                <td className={`${td} text-right tabular-nums`}>{c.estudantes}</td>
                <td className={`${td} text-right tabular-nums`}>{c.delegados}</td>
                <td className={`${td} text-right tabular-nums ${c.turmasSemDelegado > 0 ? "font-semibold text-warn" : ""}`}>{c.turmasSemDelegado}</td>
                {comDeclaracoes && (
                  <td className={`${td} text-right tabular-nums`}>
                    {c.declaracoes > 0 ? `${c.estudantesDeclarados} estudantes · ${c.turmasDeclaradas} turmas · ${c.declaracoes} form.` : "—"}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {v.cursos.length === 0 && <p className="px-4 py-6 text-ink-muted">Ainda não há cursos registados.</p>}
      </div>
      {comDeclaracoes && (
        <p className="mt-2 text-xs text-ink-muted">
          &quot;Declarado&quot; soma as turmas distintas (ano + nº de estudantes) indicadas pelos delegados: {declarados} estudantes no total. Formulários sem ano ou
          sem número contam como declaração mas não somam estudantes.
        </p>
      )}
    </AppShell>
  );
}

function Kpi({ rot, val, nota }: { rot: string; val: number; nota?: string }) {
  return (
    <div className="rounded-card border border-border bg-surface p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{rot}</p>
      <p className="mt-1 font-display text-4xl font-bold leading-none tabular-nums">{val}</p>
      {nota && <p className="mt-2 text-xs text-ink-muted">{nota}</p>}
    </div>
  );
}
