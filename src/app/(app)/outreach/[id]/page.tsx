import { CopyButton, MarkdownDownloadLink } from "@/components/packet-actions";
import { OutreachEditor } from "@/components/outreach-editor";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { getOutreachPacket } from "@/lib/data/queries";
import { getDataCapabilities } from "@/lib/data/capabilities";
import { hasSupabaseAdminEnv } from "@/lib/supabase/server";

type OutreachPageProps = {
  params: Promise<{ id: string }>;
};

export default async function OutreachPage({ params }: OutreachPageProps) {
  const { id } = await params;
  const packet = await getOutreachPacket(id);
  const capabilities = getDataCapabilities(hasSupabaseAdminEnv());

  if (!packet) {
    return <EmptyState title="Outreach packet unavailable" detail="Generate an outreach packet from an opportunity." />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Outreach packet"
        description="Review, edit when live storage is configured, copy, or download this human-approved draft. Contract Radar never sends email."
        actions={
          <>
            <CopyButton text={packet.short_email} label="Copy short email" />
            <MarkdownDownloadLink href={`/outreach/${id}/download`} />
          </>
        }
      />
      <Card className="border-amber-200 bg-amber-50 text-sm leading-6 text-amber-900">
        This draft must be human-approved before external use. Copy and Markdown export are manual handoff tools only.
      </Card>
      <Card>
        <OutreachEditor packet={packet} writable={capabilities.canEditPackets} />
      </Card>
    </div>
  );
}
