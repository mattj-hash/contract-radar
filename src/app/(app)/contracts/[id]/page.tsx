import Link from "next/link";
import { generateOutreachAction, generateProposalAction } from "@/app/actions";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { getContractDetail } from "@/lib/data/queries";
import { getDataCapabilities } from "@/lib/data/capabilities";
import { hasSupabaseAdminEnv } from "@/lib/supabase/server";
import { formatCurrency, formatDate, shortText, toTitleCase } from "@/lib/utils";

type ContractDetailProps = {
  params: Promise<{ id: string }>;
};

export default async function ContractDetailPage({ params }: ContractDetailProps) {
  const { id } = await params;
  const detail = await getContractDetail(id);
  const capabilities = getDataCapabilities(hasSupabaseAdminEnv());

  if (!detail) {
    return <EmptyState title="Contract unavailable" detail="Configure Supabase or import data to view contract details." />;
  }

  const primaryOpportunity = detail.opportunities[0];

  return (
    <div className="space-y-6">
      <PageHeader
        title={detail.contract.source_contract_id}
        description={detail.contract.purpose ?? "No purpose in Checkbook record."}
        actions={
          primaryOpportunity && capabilities.canGeneratePackets ? (
            <>
              <form action={generateOutreachAction}>
                <input type="hidden" name="opportunity_id" value={primaryOpportunity.id} />
                <button className="h-9 rounded-md bg-accent px-3 text-sm font-medium text-accent-foreground" type="submit">
                  Generate outreach packet
                </button>
              </form>
              <form action={generateProposalAction}>
                <input type="hidden" name="opportunity_id" value={primaryOpportunity.id} />
                <button className="h-9 rounded-md border border-border bg-white px-3 text-sm font-medium" type="submit">
                  Generate proposal packet
                </button>
              </form>
            </>
          ) : null
        }
      />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <h2 className="mb-4 text-sm font-semibold">Contract detail</h2>
          <dl className="grid gap-4 md:grid-cols-2">
            <Detail label="Prime contractor" value={detail.contract.prime_vendor_name} />
            <Detail label="Agency" value={detail.contract.contracting_agency ?? "Unknown"} />
            <Detail label="Current amount" value={formatCurrency(detail.contract.current_amount)} />
            <Detail label="Original amount" value={formatCurrency(detail.contract.original_amount)} />
            <Detail label="Start date" value={formatDate(detail.contract.start_date)} />
            <Detail label="End date" value={formatDate(detail.contract.end_date)} />
            <Detail label="Award method" value={detail.contract.award_method ?? "Unknown"} />
            <Detail label="Expense category" value={detail.contract.expense_category ?? "Unknown"} />
          </dl>
          <div className="mt-5 flex flex-wrap gap-2">
            <Badge tone="neutral">Evidence</Badge>
            {detail.contract.includes_subvendors ? <Badge tone="accent">Has Subvendors</Badge> : null}
            {primaryOpportunity ? <Badge tone="warning">{toTitleCase(primaryOpportunity.expiration_stage)}</Badge> : null}
          </div>
        </Card>
        <Card>
          <h2 className="mb-4 text-sm font-semibold">Raw evidence</h2>
          <pre className="max-h-80 overflow-auto rounded-md bg-zinc-950 p-3 text-xs leading-5 text-zinc-100">
            {JSON.stringify(detail.contract.raw_record, null, 2)}
          </pre>
        </Card>
      </div>
      <Card>
        <h2 className="mb-4 text-sm font-semibold">Visible subvendors</h2>
        {detail.subcontracts.length === 0 ? (
          <EmptyState title="No visible subvendors" detail="Checkbook does not show a subvendor row on this imported contract record." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b border-border text-xs uppercase tracking-wide text-muted">
                <tr>
                  <th className="py-3 pr-4">Subvendor</th>
                  <th className="py-3 pr-4">Purpose</th>
                  <th className="py-3 pr-4">Amount</th>
                  <th className="py-3 pr-4">End date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {detail.subcontracts.map((subcontract) => (
                  <tr key={subcontract.id}>
                    <td className="py-3 pr-4">{subcontract.sub_vendor_name}</td>
                    <td className="py-3 pr-4">{shortText(subcontract.sub_contract_purpose, 120)}</td>
                    <td className="py-3 pr-4">{formatCurrency(subcontract.sub_contract_current_amount)}</td>
                    <td className="py-3 pr-4">{formatDate(subcontract.sub_contract_end_date)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <Card>
        <h2 className="mb-4 text-sm font-semibold">Related opportunities</h2>
        {detail.opportunities.length === 0 ? (
          <EmptyState title="No opportunity record" detail="Run the scoring agent to create or update opportunities." />
        ) : (
          <div className="space-y-3">
            {detail.opportunities.map((opportunity) => (
              <Link key={opportunity.id} href={`/opportunities/${opportunity.id}`} className="block rounded-md border border-border p-4 hover:bg-zinc-50">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{opportunity.opportunity_type}</span>
                  <Badge tone={opportunity.priority === "high" ? "danger" : "neutral"}>{opportunity.fit_score}</Badge>
                  <Badge tone="accent">{opportunity.status.replaceAll("_", " ")}</Badge>
                </div>
                <p className="mt-2 text-sm text-muted">{opportunity.recommended_action}</p>
              </Link>
            ))}
          </div>
        )}
      </Card>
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
