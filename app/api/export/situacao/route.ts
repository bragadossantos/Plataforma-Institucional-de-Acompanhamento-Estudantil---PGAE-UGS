import { logAudit } from "@/lib/audit";
import { authApi } from "@/lib/auth-api";
import { getSql } from "@/lib/db";
import { GAE_ROLES } from "@/lib/rbac";
import { montarSituacao, paraPdfSituacao } from "@/lib/relatorio-situacao";

export const dynamic = "force-dynamic";

export async function GET() {
  const a = await authApi(GAE_ROLES);
  if (!a.ok) return a.response;

  const s = await montarSituacao(getSql());
  await logAudit({ actorId: a.user.id, actorRole: a.user.role, acao: "EXPORTAR_PDF_SITUACAO", entidade: "relatorio", metadados: { ocorrencias: s.ocorrencias.total } });

  return new Response(Buffer.from(await paraPdfSituacao(s)), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="pgae-relatorio-situacao-${new Date().toISOString().slice(0, 10)}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
