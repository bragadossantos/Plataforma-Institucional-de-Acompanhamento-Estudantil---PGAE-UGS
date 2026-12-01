import Link from "next/link";
import { visaoGeral } from "@/lib/base-core";
import { getSql } from "@/lib/db";
import { resultados } from "@/lib/inqueritos-core";

/** Resumo para o painel do GAE: último inquérito com respostas e totais da estrutura. Só agregados. */
export async function ResumoInqueritos() {
  const sql = getSql();
  const [ultimo] = await sql`
    SELECT i.id FROM inqueritos i
    WHERE EXISTS (SELECT 1 FROM inquerito_respostas r WHERE r.inquerito_id = i.id)
    ORDER BY i.id DESC LIMIT 1`;
  const base = await visaoGeral(sql);
  const r = ultimo ? await resultados(sql, ultimo.id) : null;
  const escolhas = (r?.perguntas ?? []).filter((p) => p.tipo !== "TEXTO" && p.opcoes.length > 0).slice(0, 3);

  return (
    <section aria-label="Inquéritos e base de dados" className="mb-8">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-lg font-bold">{r ? r.inquerito.titulo : "Inquéritos"}</h2>
        <div className="flex gap-4 text-sm font-semibold">
          {r && (
            <Link href={`/gae/inqueritos/${r.inquerito.id}/resultados`} className="text-brand underline">
              Ver resultados completos
            </Link>
          )}
          <Link href="/gae/base-dados" className="text-brand underline">
            Base de dados
          </Link>
        </div>
      </div>

      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Mini rot="Respostas ao inquérito" val={r?.totalRespostas ?? 0} />
        <Mini rot="Faculdades" val={base.faculdades.length} />
        <Mini rot="Cursos" val={base.cursos.length} />
        <Mini rot="Turmas registadas" val={base.totais.turmas} />
        <Mini rot="Estudantes (aprox.)" val={base.totais.estudantes} aprox nota="Número aproximado, estimado pelos delegados de cada turma." />
      </div>

      {escolhas.length > 0 && (
        <div className="grid gap-4 xl:grid-cols-3">
          {escolhas.map((p) => {
            const top = [...p.opcoes].sort((a, b) => b.total - a.total).slice(0, 4);
            return (
              <div key={p.perguntaId} className="rounded-card border border-border bg-surface p-4">
                <h3 className="text-sm font-semibold">{p.texto}</h3>
                <ul className="mt-3 flex flex-col gap-2">
                  {top.map((o) => (
                    <li key={o.id}>
                      <div className="flex items-baseline justify-between gap-3 text-sm">
                        <span>{o.texto}</span>
                        <span className="font-semibold tabular-nums">{o.pct.toFixed(0)} %</span>
                      </div>
                      <div className="mt-1 h-2 overflow-hidden rounded-full bg-border" aria-hidden="true">
                        <div className="h-full bg-brand" style={{ width: `${o.pct}%` }} />
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function Mini({ rot, val, aprox, nota }: { rot: string; val: number; aprox?: boolean; nota?: string }) {
  return (
    <div className="rounded-card border border-border bg-surface p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{rot}</p>
      <p className="mt-1 font-display text-3xl font-bold leading-none tabular-nums">{aprox ? "≈ " : ""}{val}</p>
      {nota && <p className="mt-1 text-xs text-ink-muted">{nota}</p>}
    </div>
  );
}
