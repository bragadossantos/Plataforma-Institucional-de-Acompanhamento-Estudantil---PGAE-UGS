import type { Metadata } from "next";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { Campo } from "@/components/campos";
import { FormAcao } from "@/components/form-acao";
import { requireAuth } from "@/lib/auth";
import { getSql } from "@/lib/db";
import { GAE_ROLES } from "@/lib/rbac";
import { criarInqueritoAction } from "./actions";
import { ImportarPdfForm } from "./importar-form";

export const metadata: Metadata = { title: "Inquéritos · PGAE" };

const ESTADO: Record<string, string> = {
  RASCUNHO: "bg-border text-ink-muted",
  ATIVO: "bg-ok-bg text-ok",
  ENCERRADO: "bg-warn-bg text-warn",
};
const ESTADO_LABEL: Record<string, string> = { RASCUNHO: "Rascunho", ATIVO: "Aberto", ENCERRADO: "Encerrado" };
const SELECT = "mt-1 min-h-11 w-full rounded-control border border-border bg-surface px-3 text-base";

export default async function InqueritosPage() {
  const user = await requireAuth(GAE_ROLES);
  const sql = getSql();
  const faculdades = await sql`SELECT id, sigla FROM faculdades WHERE ativa ORDER BY sigla`;
  const rows = await sql`
    SELECT i.id, i.titulo, i.referencia, i.publico, i.ambito, i.estado, i.origem, f.sigla AS faculdade,
           (SELECT COUNT(*)::int FROM inquerito_perguntas p WHERE p.inquerito_id = i.id) AS perguntas,
           (SELECT COUNT(*)::int FROM inquerito_respostas r WHERE r.inquerito_id = i.id) AS respostas
    FROM inqueritos i LEFT JOIN faculdades f ON f.id = i.faculdade_id ORDER BY i.id DESC`;

  return (
    <AppShell user={user} current="/gae/inqueritos" title="Inquéritos">
      <div className="mb-6 grid gap-6 xl:grid-cols-2">
        <section className="rounded-card border border-border bg-surface p-4">
          <h2 className="mb-1 font-display text-lg font-bold">Importar de um PDF</h2>
          <p className="mb-3 text-sm text-ink-muted">
            Faça o questionário no Word, exporte para PDF e carregue-o aqui: a plataforma lê as perguntas e as opções. Reveja-as antes de abrir.
          </p>
          <ImportarPdfForm faculdades={faculdades.map((f) => ({ id: f.id, sigla: f.sigla }))} />
        </section>

        <section className="rounded-card border border-border bg-surface p-4">
          <h2 className="mb-1 font-display text-lg font-bold">Criar à mão</h2>
          <p className="mb-3 text-sm text-ink-muted">Cria um inquérito vazio e acrescenta as perguntas na página seguinte.</p>
          <FormAcao action={criarInqueritoAction} submit="Criar inquérito">
            <Campo label="Título" name="titulo" />
            <div>
              <label htmlFor="publico" className="text-sm font-semibold">
                Para quem
              </label>
              <select id="publico" name="publico" defaultValue="ESTUDANTES" className={SELECT}>
                <option value="ESTUDANTES">Estudantes</option>
                <option value="DELEGADOS">Delegados</option>
              </select>
            </div>
            <div>
              <label htmlFor="ambito" className="text-sm font-semibold">
                Âmbito
              </label>
              <select id="ambito" name="ambito" defaultValue="GERAL" className={SELECT}>
                <option value="GERAL">Geral</option>
                <option value="FACULDADE">Por faculdade</option>
              </select>
            </div>
            <div>
              <label htmlFor="faculdadeId" className="text-sm font-semibold">
                Faculdade (se por faculdade)
              </label>
              <select id="faculdadeId" name="faculdadeId" defaultValue="" className={SELECT}>
                <option value="">—</option>
                {faculdades.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.sigla}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <label htmlFor="descricao" className="text-sm font-semibold">
                Descrição (opcional)
              </label>
              <textarea id="descricao" name="descricao" rows={2} maxLength={1000} className="mt-1 w-full rounded-control border border-border bg-surface p-3 text-base" />
            </div>
          </FormAcao>
        </section>
      </div>

      <div className="overflow-x-auto rounded-card border border-border bg-surface">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border text-xs uppercase tracking-wide text-ink-muted">
            <tr>
              <th className="px-4 py-3">Inquérito</th>
              <th className="px-4 py-3">Público</th>
              <th className="px-4 py-3">Estado</th>
              <th className="px-4 py-3 text-right">Perguntas</th>
              <th className="px-4 py-3 text-right">Respostas</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((i) => (
              <tr key={i.id} className="border-b border-border last:border-0">
                <td className="px-4 py-2">
                  <Link href={`/gae/inqueritos/${i.id}`} className="font-semibold text-brand underline">
                    {i.titulo}
                  </Link>
                  <p className="font-mono text-xs text-ink-muted">
                    {i.referencia} · {i.ambito === "FACULDADE" ? i.faculdade : "Geral"} · {i.origem === "PDF" ? "de PDF" : "manual"}
                  </p>
                </td>
                <td className="px-4 py-2">{i.publico === "ESTUDANTES" ? "Estudantes" : "Delegados"}</td>
                <td className="px-4 py-2">
                  <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${ESTADO[i.estado]}`}>{ESTADO_LABEL[i.estado]}</span>
                </td>
                <td className="px-4 py-2 text-right tabular-nums">{i.perguntas}</td>
                <td className="px-4 py-2 text-right tabular-nums">{i.respostas}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && <p className="px-4 py-6 text-ink-muted">Ainda não há inquéritos.</p>}
      </div>
    </AppShell>
  );
}
