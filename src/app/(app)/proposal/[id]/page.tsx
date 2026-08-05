import { CopyButton, MarkdownDownloadLink } from "@/components/packet-actions";
import { ProposalEditor } from "@/components/proposal-editor";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { getProposalPacket } from "@/lib/data/queries";
import { proposalPacketMarkdown } from "@/lib/packets/markdown";
import { getDataCapabilities } from "@/lib/data/capabilities";
import { hasSupabaseAdminEnv } from "@/lib/supabase/server";

type ProposalPageProps = {
  params: Promise<{ id: string }>;
};

export default async function ProposalPage({ params }: ProposalPageProps) {
  const { id } = await params;
  const packet = await getProposalPacket(id);
  const capabilities = getDataCapabilities(hasSupabaseAdminEnv());

  if (!packet) {
    return <EmptyState title="Proposal packet unavailable" detail="Generate a proposal skeleton from an opportunity." />;
  }

  const markdown = proposalPacketMarkdown(packet);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Proposal packet"
        description="Editable Markdown-ready proposal skeleton. No resident counts, site addresses, menus, or pricing are fabricated."
        actions={
          <>
            <CopyButton text={markdown} label="Copy Markdown" />
            <MarkdownDownloadLink href={`/proposal/${id}/download`} />
          </>
        }
      />
      <Card className="border-amber-200 bg-amber-50 text-sm leading-6 text-amber-900">
        This skeleton is based on Checkbook evidence and a local template only. Add pricing, scope, menus, and site details manually after confirmation.
      </Card>
      <Card>
        <ProposalEditor packet={packet} writable={capabilities.canEditPackets} />
      </Card>
    </div>
  );
}
