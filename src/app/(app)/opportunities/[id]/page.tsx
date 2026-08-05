import Link from "next/link";
import { generateOutreachAction, generateProposalAction } from "@/app/actions";
import { ManualContactForm } from "@/components/manual-contact-form";
import { StatusSelect } from "@/components/status-select";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { getOpportunityDetail } from "@/lib/data/queries";
import { getDataCapabilities } from "@/lib/data/capabilities";
import { hasSupabaseAdminEnv } from "@/lib/supabase/server";
import { formatCurrency, formatDate, shortText, toTitleCase } from "@/lib/utils";

type OpportunityPageProps = {
  params: Promise<{ id: string }>;
};

export default async function OpportunityDetailPage({ params }: OpportunityPageProps) {
  const { id } = await params;
  const detail = await getOpportunityDetail(id);
  const capabilities = getDataCapabilities(hasSupabaseAdminEnv());

  if (!detail) {
    return <EmptyState title="Opportunity unavailable" detail="Configure Supabase or run scoring to view opportunities." />;
  }

  const evidence = detail.opportunity.evidence;

  return (
    <div className="space-y-6">
      <PageHeader
        title={detail.opportunity.opportunity_type}
        description={detail.opportunity.recommended_action ?? "Review the Checkbook evidence before taking action."}
        actions={capabilities.canGeneratePackets ? (
          <>
            <form action={generateOutreachAction}>
              <input type="hidden" name="opportunity_id" value={detail.opportunity.id} />
              <button type="submit" className="h-9 rounded-md bg-accent px-3 text-sm font-medium text-accent-foreground">
                Generate outreach packet
              </button>
            </form>
            <form action={generateProposalAction}>
              <input type="hidden" name="opportunity_id" value={detail.opportunity.id} />
              <button type="submit" className="h-9 rounded-md border border-border bg-white px-3 text-sm font-medium">
                Generate proposal packet
              </button>
            </form>
          </>
        ) : null}
      />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="mb-4 flex flex-wrap gap-2">
            <Badge tone={detail.opportunity.priority === "high" ? "danger" : "neutral"}>
              {toTitleCase(detail.opportunity.priority)}
            </Badge>
            <Badge tone="accent">{detail.opportunity.fit_score} fit</Badge>
            <Badge tone="good">{detail.opportunity.food_probability}% food probability</Badge>
            <Badge tone="warning">{detail.opportunity.expiration_stage}</Badge>
            {detail.contacts.length === 0 ? <Badge tone="warning">Needs Manual Contact</Badge> : null}
            {detail.contract?.includes_subvendors ? <Badge tone="accent">Has Subvendors</Badge> : null}
          </div>
          <dl className="grid gap-4 md:grid-cols-2">
            <Detail label="Prime contractor" value={detail.contract?.prime_vendor_name ?? "Unknown"} />
            <Detail label="Agency" value={detail.contract?.contracting_agency ?? "Unknown"} />
            <Detail label="Contract ID" value={detail.contract?.source_contract_id ?? "Unknown"} />
            <Detail label="End date" value={formatDate(detail.contract?.end_date)} />
            <Detail label="Current amount" value={formatCurrency(detail.contract?.current_amount)} />
            <Detail label="Recommended target role" value={detail.opportunity.recommended_target_role ?? "Manual research needed"} />
          </dl>
          <p className="mt-5 rounded-md bg-amber-50 p-3 text-sm text-amber-900">
            Actual contact person is {detail.contacts.length === 0 ? "unknown. Add a verified manual contact before sending." : "available from manual entry. Review before sending."}
          </p>
        </Card>
        <Card>
          <h2 className="mb-4 text-sm font-semibold">Pipeline</h2>
          <StatusSelect
            opportunityId={detail.opportunity.id}
            status={detail.opportunity.status}
            writable={capabilities.canUpdatePipeline}
          />
        </Card>
      </div>
      <Card>
        <h2 className="mb-4 text-sm font-semibold">Evidence and score breakdown</h2>
        <pre className="overflow-auto rounded-md bg-zinc-950 p-3 text-xs leading-5 text-zinc-100">
          {JSON.stringify(evidence, null, 2)}
        </pre>
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="mb-4 text-sm font-semibold">Manual contacts</h2>
          {detail.contract?.prime_vendor_id ? (
            <>
              {detail.contacts.length === 0 ? (
                <p className="mb-4 rounded-md bg-amber-50 p-3 text-sm text-amber-900">
                  No manual contact exists. Outreach will use [Name] until the user adds verified contact details.
                </p>
              ) : (
                <div className="mb-4 space-y-3">
                  {detail.contacts.map((contact) => (
                    <div key={contact.id} className="rounded-md border border-border p-3">
                      <div className="font-medium">{contact.name}</div>
                      <div className="text-sm text-muted">{contact.title ?? "No title"}</div>
                      <div className="mt-2 text-sm">{contact.email ?? "No email"}</div>
                    </div>
                  ))}
                </div>
              )}
              <ManualContactForm
                vendorId={detail.contract.prime_vendor_id}
                writable={capabilities.canManageContacts}
              />
            </>
          ) : (
            <EmptyState title="No prime vendor id" detail="This contract row did not resolve to a vendor record." />
          )}
        </Card>
        <Card>
          <h2 className="mb-4 text-sm font-semibold">Visible subvendors</h2>
          {detail.subcontracts.length === 0 ? (
            <EmptyState title="No visible subvendors" detail="Checkbook has no visible subvendor rows for this imported contract record." />
          ) : (
            <div className="space-y-3">
              {detail.subcontracts.map((subcontract) => (
                <div key={subcontract.id} className="rounded-md border border-border p-3">
                  <div className="font-medium">{subcontract.sub_vendor_name}</div>
                  <p className="mt-1 text-sm text-muted">{shortText(subcontract.sub_contract_purpose, 120)}</p>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="mb-4 text-sm font-semibold">Outreach packets</h2>
          {detail.outreachPackets.length === 0 ? (
            <EmptyState title="No outreach packet" detail="Generate a draft from the opportunity evidence." />
          ) : (
            <div className="space-y-2">
              {detail.outreachPackets.map((packet) => (
                <Link key={packet.id} href={`/outreach/${packet.id}`} className="block rounded-md border border-border p-3 hover:bg-zinc-50">
                  {packet.subject}
                </Link>
              ))}
            </div>
          )}
        </Card>
        <Card>
          <h2 className="mb-4 text-sm font-semibold">Proposal packets</h2>
          {detail.proposalPackets.length === 0 ? (
            <EmptyState title="No proposal packet" detail="Generate a skeleton before a confirmed proposal conversation." />
          ) : (
            <div className="space-y-2">
              {detail.proposalPackets.map((packet) => (
                <Link key={packet.id} href={`/proposal/${packet.id}`} className="block rounded-md border border-border p-3 hover:bg-zinc-50">
                  {packet.title}
                </Link>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-muted">{label}</dt>
      <dd className="mt-1 text-sm text-foreground">{value}</dd>
    </div>
  );
}
