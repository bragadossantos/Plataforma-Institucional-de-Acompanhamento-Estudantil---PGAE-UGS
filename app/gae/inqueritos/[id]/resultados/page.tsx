import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { requireAuth } from "@/lib/auth";
import { getSql } from "@/lib/db";
import { resultados, respostasPorPeriodo } from "@/lib/inqueritos-core";
import { GAE_ROLES } from "@/lib/rbac";

export const metadata: Metadata = { title: "Resultados do inquérito · PGAE" };

type Params = { faculdade?: string; de?: string; ate?: string; periodo?: string };
const data = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
const num = (v?: string) => (v && /^\d+$/.test(v) ? Number(v) : null);

export default async function ResultadosPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Params> }) {
  const user = await requireAuth(GAE_ROLES);
  const { id } = await params;
  const q = await searchParams;
  if (!/^\d+$/.test(id)) notFound();
  const sql = getSql();

  const f = { faculdadeId: num(q.faculdade), de: data(q.de), ate: data(q.ate) };
  const r = await resultados(sql, Number(id), f);
  if (!r) notFound();
  const gran = q.periodo === "mes" ? "mes" : "semana";
  const periodos = await respostasPorPeriodo(sql, Number(id), gran, f);
  const faculdades = await sql`SELECT id, sigla FROM faculdades ORDER BY sigla`;
  const [{ importadas }] = await sql`SELECT COUNT(*) FILTER (WHERE origem = 'IMPORTADO')::int AS importadas FROM inquerito_respostas WHERE inquerito_id = ${Number(id)}`;

  const qs = new URLSearchParams({ id });
  if (f.faculdadeId) qs.set("faculdade", String(f.faculdadeId));
  if (f.de) qs.set("de", f.de);
  if (f.ate) qs.set("ate", f.ate);
  const max = Math.max(1, ...periodos.map((p) => p.total));

  return (
    <AppShell user={user} current="/gae/inqueritos" title={`Resultados · ${r.inquerito.titulo}`}>
      <p className="mb-4 text-sm">
        <Link href={`/gae/inqueritos/${id}`} className="font-semibold text-brand underline">
          ← Voltar ao inquérito
        </Link>
      </p>

      <form method="get" className="mb-6 flex flex-wrap items-end gap-3 rounded-card border border-border bg-surface p-4">
        <div>
          <label htmlFor="faculdade" className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
            Faculdade
          </label>
          <select id="faculdade" name="faculdade" defaultValue={q.faculdade ?? ""} className="mt-1 block min-h-11 rounded-control border border-border bg-bg px-3 text-sm">
            <option value="">Todas</option>
            {faculdades.map((x) => (
              <option key={x.id} value={x.id}>
                {x.sigla}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="de" className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
            De
          </label>
          <input id="de" name="de" type="date" defaultValue={q.de ?? ""} className="mt-1 block min-h-11 rounded-control border border-border bg-bg px-3 text-sm" />
        </div>
        <div>
          <label htmlFor="ate" className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
            Até
          </label>
          <input id="ate" name="ate" type="date" defaultValue={q.ate ?? ""} className="mt-1 block min-h-11 rounded-control border border-border bg-bg px-3 text-sm" />
        </div>
        <div>
          <label htmlFor="periodo" className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
            Relatório
          </label>
          <select id="periodo" name="periodo" defaultValue={gran} className="mt-1 block min-h-11 rounded-control border border-border bg-bg px-3 text-sm">
            <option value="semana">Semanal</option>
            <option value="mes">Mensal</option>
          </select>
        </div>
        <button className="min-h-11 rounded-control bg-brand px-4 font-semibold text-white">Aplicar</button>
        <a href={`/api/export/inquerito?${qs}`} className="flex min-h-11 items-center rounded-control border border-border px-4 font-semibold">
          Exportar CSV
        </a>
        <a href={`/api/export/inquerito-pdf?${qs}`} className="flex min-h-11 items-center rounded-control bg-accent px-4 font-semibold text-white">
          Relatório (PDF)
        </a>
      </form>

      <section className="mb-6 grid gap-3 sm:grid-cols-3">
        <div className="rounded-card border border-border bg-surface p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Respostas</p>
          <p className="mt-1 font-display text-4xl font-bold leading-none">{r.totalRespostas}</p>
        </div>
        <div className="rounded-card border border-border bg-surface p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Recolhidas em papel e importadas</p>
          <p className="mt-1 font-display text-4xl font-bold leading-none">{importadas}</p>
        </div>
        <div className="rounded-card border border-border bg-surface p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Público</p>
          <p className="mt-1 font-display text-2xl font-bold">{r.inquerito.publico === "ESTUDANTES" ? "Estudantes" : "Delegados"}</p>
        </div>
      </section>

      {r.perguntas.map((p, i) => {
        const nova = i === 0 || r.perguntas[i - 1].secao !== p.secao ? p.secao : null;
        return (
          <section key={p.perguntaId} className="mb-5">
            {nova && <h2 className="mb-2 mt-4 text-xs font-bold uppercase tracking-wide text-ink-muted">{nova}</h2>}
            <div className="rounded-card border border-border bg-surface p-4">
              <h3 className="font-semibold">
                {p.ordem}. {p.texto}
              </h3>
              <p className="mb-2 text-xs text-ink-muted">{p.respondentes} resposta(s)</p>
              {p.opcoes.length > 0 && (
                <ul className="flex flex-col gap-2">
                  {p.opcoes.map((o) => (
                    <li key={o.id}>
                      <div className="flex items-baseline justify-between gap-3 text-sm">
                        <span>{o.texto}</span>
                        <span className="font-semibold tabular-nums">
                          {o.total} · {o.pct.toFixed(0)} %
                        </span>
                      </div>
                      <div className="mt-1 h-2 overflow-hidden rounded-full bg-border" aria-hidden="true">
                        <div className="h-full bg-brand" style={{ width: `${o.pct}%` }} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              {p.outras.length > 0 && (
                <div className="mt-3">
                  <p className="text-xs font-semibold text-ink-muted">Outras respostas</p>
                  <ul className="list-disc pl-5 text-sm">
                    {p.outras.map((t, i) => (
                      <li key={i}>{t}</li>
                    ))}
                  </ul>
                </div>
              )}
              {p.tipo === "TEXTO" &&
                (p.textosOcultos ? (
                  <p className="rounded-control border border-dashed border-ink-muted px-3 py-2 text-sm text-ink-muted">
                    Amostra insuficiente para preservação do anonimato (&lt; 5 respostas): os textos só aparecem a partir de 5 respostas.
                  </p>
                ) : p.textos.length === 0 ? (
                  <p className="text-sm text-ink-muted">Sem respostas escritas.</p>
                ) : (
                  <ul className="flex flex-col gap-2">
                    {p.textos.map((t, i) => (
                      <li key={i} className="rounded-control bg-bg p-3 text-sm">
                        {t}
                      </li>
                    ))}
                  </ul>
                ))}
            </div>
          </section>
        );
      })}

      <h2 className="mb-2 mt-6 font-display text-lg font-bold">Respostas por {gran === "semana" ? "semana" : "mês"}</h2>
      <div className="overflow-x-auto rounded-card border border-border bg-surface">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border text-xs uppercase tracking-wide text-ink-muted">
            <tr>
              <th className="px-4 py-3">{gran === "semana" ? "Semana a partir de" : "Mês"}</th>
              <th className="px-4 py-3 text-right">Respostas</th>
              <th className="px-4 py-3 text-right">Online</th>
              <th className="px-4 py-3 text-right">Importadas</th>
              <th className="w-1/3 px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {periodos.map((p) => (
              <tr key={p.periodo} className="border-b border-border last:border-0">
                <td className="px-4 py-2 font-mono text-xs font-medium">{gran === "semana" ? p.periodo : p.periodo.slice(0, 7)}</td>
                <td className="px-4 py-2 text-right font-semibold tabular-nums">{p.total}</td>
                <td className="px-4 py-2 text-right tabular-nums">{p.online}</td>
                <td className="px-4 py-2 text-right tabular-nums">{p.importado}</td>
                <td className="px-4 py-2" aria-hidden="true">
                  <div className="h-2 overflow-hidden rounded-full bg-border">
                    <div className="h-full bg-brand" style={{ width: `${(p.total / max) * 100}%` }} />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {periodos.length === 0 && <p className="px-4 py-6 text-ink-muted">Ainda não há respostas neste filtro.</p>}
      </div>
    </AppShell>
  );
}
