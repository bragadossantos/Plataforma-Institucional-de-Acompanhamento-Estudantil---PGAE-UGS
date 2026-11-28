import { logAudit } from "@/lib/audit";
import { authApi } from "@/lib/auth-api";
import { getSql } from "@/lib/db";
import { GAE_ROLES } from "@/lib/rbac";
import { paraPdfInquerito } from "@/lib/relatorio-situacao";

export const dynamic = "force-dynamic";

const data = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
const num = (v: string | null) => (v && /^\d+$/.test(v) ? Number(v) : null);

export async function GET(request: Request) {
  const a = await authApi(GAE_ROLES);
  if (!a.ok) return a.response;

  const q = new URL(request.url).searchParams;
  const id = num(q.get("id"));
  if (id === null) return Response.json({ erro: "Indique o inquérito (?id=)." }, { status: 400 });

  const pdf = await paraPdfInquerito(getSql(), id, { faculdadeId: num(q.get("faculdade")), de: data(q.get("de")), ate: data(q.get("ate")) });
  if (!pdf) return Response.json({ erro: "Inquérito não encontrado." }, { status: 404 });

  await logAudit({ actorId: a.user.id, actorRole: a.user.role, acao: "EXPORTAR_PDF_INQUERITO", entidade: "inquerito", entidadeId: id });
  return new Response(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="pgae-inquerito-${id}-${new Date().toISOString().slice(0, 10)}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
