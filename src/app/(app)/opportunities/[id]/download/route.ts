import { getRadarOpportunity } from "@/lib/radar/data";
import { buildOutreachPacketMarkdown, buildProposalSkeletonMarkdown } from "@/lib/radar/markdown";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const opportunity = await getRadarOpportunity(id);
  if (!opportunity) return new Response("Opportunity not found", { status: 404 });

  const packet = new URL(request.url).searchParams.get("packet");
  const proposal = packet === "proposal";
  const body = proposal ? buildProposalSkeletonMarkdown(opportunity) : buildOutreachPacketMarkdown(opportunity);
  const filename = `${proposal ? "proposal" : "outreach"}-${slug(opportunity.pin ?? opportunity.title)}.md`;

  return new Response(body, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}

function slug(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 64) || "contract-radar";
}
