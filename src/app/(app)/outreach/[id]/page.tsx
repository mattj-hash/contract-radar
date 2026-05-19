import { CopyButton, MarkdownDownloadButton } from "@/components/packet-actions";
import { OutreachEditor } from "@/components/outreach-editor";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { getOutreachPacket } from "@/lib/data/queries";
import { outreachPacketMarkdown } from "@/lib/packets/markdown";

type OutreachPageProps = {
  params: Promise<{ id: string }>;
};

export default async function OutreachPage({ params }: OutreachPageProps) {
  const { id } = await params;
  const packet = await getOutreachPacket(id);

  if (!packet) {
    return <EmptyState title="Outreach packet unavailable" detail="Generate an outreach packet from an opportunity." />;
  }

  const markdown = outreachPacketMarkdown(packet);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Outreach packet"
        description="Review, edit, copy, and manually send. The app does not send email."
        actions={
          <>
            <CopyButton text={packet.short_email} label="Copy short email" />
            <MarkdownDownloadButton filename="contract-radar-outreach.md" markdown={markdown} />
          </>
        }
      />
      <Card className="border-amber-200 bg-amber-50 text-sm leading-6 text-amber-900">
        This draft must be human-approved before use. It uses [Name] when no manual contact exists and does not invent contacts.
      </Card>
      <Card>
        <OutreachEditor packet={packet} />
      </Card>
    </div>
  );
}
