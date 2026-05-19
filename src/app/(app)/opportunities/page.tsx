import Link from "next/link";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { StatusSelect } from "@/components/status-select";
import { getOpportunities } from "@/lib/data/queries";
import { formatCurrency, formatDate, shortText, toTitleCase } from "@/lib/utils";

export default async function OpportunitiesPage() {
  const opportunities = await getOpportunities();
  const groups = groupByStatus(opportunities);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Opportunities"
        description="Pipeline table for deterministic Checkbook-derived opportunities. Contacts remain manual until the user adds verified people."
      />
      {opportunities.length === 0 ? (
        <Card>
          <EmptyState title="No opportunities yet" detail="Run an import and scoring pass to populate the pipeline." />
        </Card>
      ) : (
        <div className="grid gap-4 xl:grid-cols-3">
          {Array.from(groups.entries()).map(([status, items]) => (
            <Card key={status} className="p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold">{status.replaceAll("_", " ")}</h2>
                <Badge>{items.length}</Badge>
              </div>
              <div className="space-y-3">
                {items.map((opportunity) => (
                  <article key={opportunity.id} className="rounded-md border border-border bg-white p-4">
                    <div className="flex flex-wrap gap-1">
                      <Badge tone={opportunity.priority === "high" ? "danger" : "neutral"}>
                        {toTitleCase(opportunity.priority)}
                      </Badge>
                      <Badge tone="accent">{opportunity.fit_score}</Badge>
                      {opportunity.contactCount === 0 ? <Badge tone="warning">Needs Manual Contact</Badge> : null}
                    </div>
                    <Link href={`/opportunities/${opportunity.id}`} className="mt-3 block font-medium text-foreground hover:underline">
                      {opportunity.opportunity_type}
                    </Link>
                    <p className="mt-2 text-sm text-muted">{shortText(opportunity.contract?.purpose, 120)}</p>
                    <dl className="mt-3 grid gap-2 text-xs text-muted">
                      <div>
                        <dt className="font-medium text-foreground">Prime</dt>
                        <dd>{opportunity.contract?.prime_vendor_name ?? "Unknown"}</dd>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <dt className="font-medium text-foreground">End</dt>
                          <dd>{formatDate(opportunity.contract?.end_date)}</dd>
                        </div>
                        <div>
                          <dt className="font-medium text-foreground">Amount</dt>
                          <dd>{formatCurrency(opportunity.contract?.current_amount)}</dd>
                        </div>
                      </div>
                    </dl>
                    <div className="mt-3">
                      <StatusSelect opportunityId={opportunity.id} status={opportunity.status} />
                    </div>
                  </article>
                ))}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

function groupByStatus(items: Awaited<ReturnType<typeof getOpportunities>>) {
  const grouped = new Map<string, typeof items>();

  for (const item of items) {
    const current = grouped.get(item.status) ?? [];
    current.push(item);
    grouped.set(item.status, current);
  }

  return grouped;
}
