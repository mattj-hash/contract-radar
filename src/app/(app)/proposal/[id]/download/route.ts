import { getAuthenticatedUserEmail, getProposalPacket } from "@/lib/data/queries";
import { proposalPacketMarkdown } from "@/lib/packets/markdown";
import { hasSupabaseEnv } from "@/lib/supabase/server";

type DownloadRouteProps = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: Request, { params }: DownloadRouteProps) {
  if (hasSupabaseEnv() && !(await getAuthenticatedUserEmail())) {
    return new Response("Authentication required.", { status: 401 });
  }

  const { id } = await params;
  const packet = await getProposalPacket(id);
  if (!packet) {
    return new Response("Proposal packet not found.", { status: 404 });
  }

  return new Response(proposalPacketMarkdown(packet), {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Disposition": 'attachment; filename="contract-radar-proposal.md"',
      "Content-Type": "text/markdown; charset=utf-8",
    },
  });
}
