import type { Metadata } from "next";
import { AcaoLinha } from "@/components/acao-linha";
import { AppShell } from "@/components/app-shell";
import { Campo } from "@/components/campos";
import { FormAcao } from "@/components/form-acao";
import { requireAuth } from "@/lib/auth";
import { getSql } from "@/lib/db";
import { painelDesafios, QUADRANTE_LABEL, QUADRANTES, type Quadrante } from "@/lib/desafios-core";
import { bancoDeDesafios } from "@/lib/insights-core";
import { resultados } from "@/lib/inqueritos-core";
import { GAE_ROLES, INSIGHTS_ROLES, isAllowed } from "@/lib/rbac";
import {
  criarDesafioAction, criarSugestaoAction, criarSwotAction, gerarModelosAction, removerDesafioAction, removerSugestaoAction, removerSwotAction,
} from "./actions";

export const metadata: Metadata = { title: "Desafios · PGAE" };

const PRIO: Record<string, string> = { ALTA: "bg-crit-bg text-crit", MEDIA: "bg-warn-bg text-warn", BAIXA: "bg-ok-bg text-ok" };
const PRIO_LABEL: Record<string, string> = { ALTA: "Prioridade alta", MEDIA: "Prioridade média", BAIXA: "Prioridade baixa" };
const ESTADO_D: Record<string, string> = { ABERTO: "Aberto", EM_CURSO: "Em curso", RESOLVIDO: "Resolvido" };
const ESTADO_S: Record<string, string> = { PROPOSTA: "Proposta", EM_CURSO: "Em curso", CONCLUIDA: "Concluída" };
const QCOR: Record<Quadrante, { caixa: string; barra: string; titulo: string }> = {
  FORCA: { caixa: "border-ok bg-ok-bg/40", barra: "bg-ok", titulo: "text-ok" },
  FRAQUEZA: { caixa: "border-warn bg-warn-bg/40", barra: "bg-warn", titulo: "text-warn" },
  OPORTUNIDADE: { caixa: "border-brand bg-brand/5", barra: "bg-brand", titulo: "text-brand" },
  AMEACA: { caixa: "border-crit bg-crit-bg/40", barra: "bg-crit", titulo: "text-crit" },
};
const SELECT = "mt-1 min-h-11 w-full rounded-control border border-border bg-surface px-3 text-base";

export default async function InsightsPage() {
  const user = await requireAuth(INSIGHTS_ROLES);
  const gae = isAllowed(user.role, GAE_ROLES);
  const sql = getSql();
  const painel = await painelDesafios(sql);
  const banco = await bancoDeDesafios(sql);
  const ids = await sql`
    SELECT i.id FROM inqueritos i WHERE EXISTS (SELECT 1 FROM inquerito_respostas r WHERE r.inquerito_id = i.id) ORDER BY i.id DESC LIMIT 3`;
  const inqueritos = (await Promise.all(ids.map((x) => resultados(sql, x.id)))).filter((x) => x !== null);
  const contagem = Object.fromEntries(QUADRANTES.map((q) => [q, painel.swot.filter((s) => s.quadrante === q).length])) as Record<Quadrante, number>;
  const maxSwot = Math.max(1, ...Object.values(contagem));
  const totalBanco = banco.reduce((s, g) => s + g.total, 0);

  return (
    <AppShell user={user} current="/insights" title="Desafios">
      <p className="mb-4 max-w-prose rounded-card border border-border bg-surface p-4 text-sm" role="note">
        <span className="font-semibold">Dados anonimizados e aprovados pelo GAE.</span> Os desafios, a análise SWOT e as sugestões são modelos gerados a partir dos inquéritos e das
        ocorrências; o GAE revê-os e pode acrescentar ou remover itens.
      </p>

      {gae && (
        <div className="mb-8 flex flex-wrap items-start gap-3">
          <a href="/api/export/situacao" className="flex min-h-11 items-center rounded-control bg-accent px-4 font-semibold text-white">
            Exportar relatório de situação (PDF)
          </a>
          <div className="min-w-64 flex-1">
            <FormAcao action={gerarModelosAction} submit="Gerar modelos a partir dos dados">
              <p className="sm:col-span-2 lg:col-span-3 text-sm text-ink-muted">
                Recria os desafios, a análise SWOT e as sugestões com base no último inquérito aos delegados e nas ocorrências em aberto. Só substitui os itens gerados
                automaticamente; o que acrescentou à mão fica.
              </p>
            </FormAcao>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------ desafios */}
      <section aria-label="Desafios" className="mb-10">
        <h2 className="mb-3 font-display text-xl font-bold">Desafios em curso ({painel.desafios.length})</h2>
        {painel.desafios.length === 0 ? (
          <p className="text-ink-muted">Ainda não há desafios. {gae ? "Use \"Gerar modelos a partir dos dados\" ou acrescente um." : ""}</p>
        ) : (
          <ul className="grid gap-3 lg:grid-cols-2">
            {painel.desafios.map((d) => (
              <li key={d.id} className="rounded-card border border-border bg-surface p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${PRIO[d.prioridade]}`}>{PRIO_LABEL[d.prioridade]}</span>
                  <span className="rounded-full bg-border px-2.5 py-0.5 text-xs font-semibold">{ESTADO_D[d.estado]}</span>
                  {d.exemplo && <span className="rounded-full border border-dashed border-ink-muted px-2.5 py-0.5 text-xs text-ink-muted">Modelo gerado</span>}
                </div>
                <h3 className="mt-2 font-display text-lg font-bold">{d.titulo}</h3>
                {d.descricao && <p className="mt-1 text-sm">{d.descricao}</p>}
                {d.evidencia && <p className="mt-2 rounded-control bg-bg p-2 text-xs text-ink-muted">{d.evidencia}</p>}
                {d.fonte && <p className="mt-1 text-xs text-ink-muted">Fonte: {d.fonte}</p>}
                {gae && (
                  <div className="mt-3 border-t border-border pt-3">
                    <AcaoLinha action={removerDesafioAction} id={d.id} label="Remover" />
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        {gae && (
          <details className="mt-4 rounded-card border border-border bg-surface p-4">
            <summary className="min-h-11 cursor-pointer py-2 font-semibold text-brand">Acrescentar desafio</summary>
            <FormAcao action={criarDesafioAction} submit="Adicionar desafio">
              <Campo label="Título" name="titulo" />
              <div>
                <label htmlFor="d-prio" className="text-sm font-semibold">
                  Prioridade
                </label>
                <select id="d-prio" name="prioridade" defaultValue="MEDIA" className={SELECT}>
                  <option value="ALTA">Alta</option>
                  <option value="MEDIA">Média</option>
                  <option value="BAIXA">Baixa</option>
                </select>
              </div>
              <Campo label="Descrição (opcional)" name="descricao" required={false} />
              <Campo label="Evidência (opcional)" name="evidencia" required={false} />
            </FormAcao>
          </details>
        )}
      </section>

      {/* ------------------------------------------------------------ SWOT */}
      <section aria-label="Análise SWOT" className="mb-10">
        <h2 className="mb-3 font-display text-xl font-bold">Análise SWOT</h2>
        <div className="mb-4 grid gap-3 rounded-card border border-border bg-surface p-4 sm:grid-cols-4" role="img" aria-label="Número de itens por quadrante da análise SWOT">
          {QUADRANTES.map((q) => (
            <div key={q}>
              <p className={`text-xs font-bold uppercase tracking-wide ${QCOR[q].titulo}`}>{QUADRANTE_LABEL[q]}</p>
              <p className="font-display text-3xl font-bold tabular-nums">{contagem[q]}</p>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-border">
                <div className={`h-full ${QCOR[q].barra}`} style={{ width: `${(contagem[q] / maxSwot) * 100}%` }} />
              </div>
            </div>
          ))}
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          {QUADRANTES.map((q) => (
            <div key={q} className={`rounded-card border-2 p-4 ${QCOR[q].caixa}`}>
              <h3 className={`font-display text-lg font-bold ${QCOR[q].titulo}`}>{QUADRANTE_LABEL[q]}</h3>
              {painel.swot.filter((s) => s.quadrante === q).length === 0 && <p className="mt-2 text-sm text-ink-muted">Sem itens.</p>}
              <ul className="mt-2 flex flex-col gap-2">
                {painel.swot.filter((s) => s.quadrante === q).map((s) => (
                  <li key={s.id} className="text-sm">
                    <p className="font-semibold">{s.texto}</p>
                    {s.evidencia && <p className="text-xs text-ink-muted">{s.evidencia}</p>}
                    {gae && (
                      <div className="mt-1">
                        <AcaoLinha action={removerSwotAction} id={s.id} label="Remover" />
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        {gae && (
          <details className="mt-4 rounded-card border border-border bg-surface p-4">
            <summary className="min-h-11 cursor-pointer py-2 font-semibold text-brand">Acrescentar item à análise SWOT</summary>
            <FormAcao action={criarSwotAction} submit="Adicionar item">
              <div>
                <label htmlFor="s-q" className="text-sm font-semibold">
                  Quadrante
                </label>
                <select id="s-q" name="quadrante" defaultValue="FORCA" className={SELECT}>
                  {QUADRANTES.map((q) => (
                    <option key={q} value={q}>
                      {QUADRANTE_LABEL[q]}
                    </option>
                  ))}
                </select>
              </div>
              <Campo label="Texto" name="texto" />
              <Campo label="Evidência (opcional)" name="evidencia" required={false} />
            </FormAcao>
          </details>
        )}
      </section>

      {/* ------------------------------------------------------------ sugestões */}
      <section aria-label="Sugestões de melhoria" className="mb-10">
        <h2 className="mb-3 font-display text-xl font-bold">Sugestões de melhoria ({painel.sugestoes.length})</h2>
        {painel.sugestoes.length === 0 ? (
          <p className="text-ink-muted">Ainda não há sugestões.</p>
        ) : (
          <div className="overflow-x-auto rounded-card border border-border bg-surface">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border text-xs uppercase tracking-wide text-ink-muted">
                <tr>
                  <th className="px-4 py-3">Sugestão</th>
                  <th className="px-4 py-3">Desafio a que responde</th>
                  <th className="px-4 py-3">Prioridade</th>
                  <th className="px-4 py-3">Estado</th>
                  {gae && <th className="px-4 py-3" />}
                </tr>
              </thead>
              <tbody>
                {painel.sugestoes.map((g) => (
                  <tr key={g.id} className="border-b border-border align-top last:border-0">
                    <td className="px-4 py-2">
                      <p className="font-semibold">{g.titulo}</p>
                      {g.descricao && <p className="max-w-md text-xs text-ink-muted">{g.descricao}</p>}
                    </td>
                    <td className="px-4 py-2 text-xs">{g.desafio ?? "—"}</td>
                    <td className="px-4 py-2">
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${PRIO[g.prioridade]}`}>{PRIO_LABEL[g.prioridade]}</span>
                    </td>
                    <td className="px-4 py-2">{ESTADO_S[g.estado]}</td>
                    {gae && (
                      <td className="px-4 py-2">
                        <AcaoLinha action={removerSugestaoAction} id={g.id} label="Remover" />
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {gae && (
          <details className="mt-4 rounded-card border border-border bg-surface p-4">
            <summary className="min-h-11 cursor-pointer py-2 font-semibold text-brand">Acrescentar sugestão</summary>
            <FormAcao action={criarSugestaoAction} submit="Adicionar sugestão">
              <Campo label="Título" name="titulo" />
              <div>
                <label htmlFor="g-prio" className="text-sm font-semibold">
                  Prioridade
                </label>
                <select id="g-prio" name="prioridade" defaultValue="MEDIA" className={SELECT}>
                  <option value="ALTA">Alta</option>
                  <option value="MEDIA">Média</option>
                  <option value="BAIXA">Baixa</option>
                </select>
              </div>
              <div>
                <label htmlFor="g-des" className="text-sm font-semibold">
                  Desafio (opcional)
                </label>
                <select id="g-des" name="desafioId" defaultValue="" className={SELECT}>
                  <option value="">—</option>
                  {painel.desafios.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.titulo}
                    </option>
                  ))}
                </select>
              </div>
              <Campo label="Descrição (opcional)" name="descricao" required={false} />
            </FormAcao>
          </details>
        )}
      </section>

      {/* ------------------------------------------------------------ gráficos dos inquéritos */}
      <section aria-label="Gráficos dos inquéritos" className="mb-10">
        <h2 className="mb-3 font-display text-xl font-bold">Gráficos dos inquéritos</h2>
        <p className="mb-3 text-sm text-ink-muted">Aparecem aqui os inquéritos com respostas, incluindo os que forem criados no futuro.</p>
        {inqueritos.length === 0 && <p className="text-ink-muted">Ainda não há respostas a inquéritos.</p>}
        {inqueritos.map((r) => (
          <div key={r.inquerito.id} className="mb-6">
            <h3 className="mb-2 font-display text-lg font-bold">
              {r.inquerito.titulo} <span className="text-sm font-normal text-ink-muted">· {r.totalRespostas} respostas</span>
            </h3>
            <div className="grid gap-4 xl:grid-cols-2">
              {r.perguntas.filter((p) => p.opcoes.length > 0).map((p) => (
                <div key={p.perguntaId} className="rounded-card border border-border bg-surface p-4">
                  <h4 className="text-sm font-semibold">{p.texto}</h4>
                  <ul className="mt-3 flex flex-col gap-2">
                    {p.opcoes.map((o) => (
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
              ))}
            </div>
          </div>
        ))}
      </section>

      {/* ------------------------------------------------------------ banco de desafios */}
      <section aria-label="Banco de desafios">
        <h2 className="mb-3 font-display text-xl font-bold">Banco de Desafios · {totalBanco} problemas aprovados</h2>
        {banco.length === 0 ? (
          <p className="text-ink-muted">Ainda não há problemas aprovados pelo GAE para o Banco de Desafios.</p>
        ) : (
          banco.map((g) => (
            <div key={g.tema} className="mb-4">
              <h3 className="mb-1 font-semibold">
                {g.label} <span className="text-sm font-normal text-ink-muted">({g.total})</span>
              </h3>
              <ul className="flex flex-col gap-2">
                {g.itens.map((i, idx) => (
                  <li key={idx} className="rounded-card border border-border bg-surface p-3 text-sm">
                    <span className={`mr-2 inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${i.origem === "ESTUDANTES" ? "bg-warn-bg text-warn" : "bg-ok-bg text-ok"}`}>
                      {i.origem === "ESTUDANTES" ? "Estudantes" : "GAE"}
                    </span>
                    {i.texto}
                  </li>
                ))}
              </ul>
            </div>
          ))
        )}
      </section>
    </AppShell>
  );
}
