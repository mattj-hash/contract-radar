import { getAuthenticatedUserEmail, getOutreachPacket } from "@/lib/data/queries";
import { outreachPacketMarkdown } from "@/lib/packets/markdown";
import { hasSupabaseEnv } from "@/lib/supabase/server";

type DownloadRouteProps = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: Request, { params }: DownloadRouteProps) {
  if (hasSupabaseEnv() && !(await getAuthenticatedUserEmail())) {
    return new Response("Authentication required.", { status: 401 });
  }

  const { id } = await params;
  const packet = await getOutreachPacket(id);
  if (!packet) {
    return new Response("Outreach packet not found.", { status: 404 });
  }

  return markdownDownload(outreachPacketMarkdown(packet), "contract-radar-outreach.md");
}

function markdownDownload(markdown: string, filename: string) {
  return new Response(markdown, {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Content-Type": "text/markdown; charset=utf-8",
    },
  });
}
