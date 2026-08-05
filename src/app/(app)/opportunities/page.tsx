import Link from "next/link";
import { Badge, Card, EmptyState, Field, PageHeader, inputClass } from "@/components/ui";
import { StatusSelect } from "@/components/status-select";
import { getOpportunities, type OpportunityFilters } from "@/lib/data/queries";
import { getDataCapabilities } from "@/lib/data/capabilities";
import { OPPORTUNITY_STATUSES, type OpportunityStatus } from "@/lib/database.types";
import { hasSupabaseAdminEnv } from "@/lib/supabase/server";
import { formatCurrency, formatDate, shortText, toTitleCase } from "@/lib/utils";

type OpportunitiesPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function OpportunitiesPage({ searchParams }: OpportunitiesPageProps) {
  const params = await searchParams;
  const filters = parseFilters(params);
  const result = await getOpportunities(filters);
  const capabilities = getDataCapabilities(hasSupabaseAdminEnv());
  const firstResult = result.total === 0 ? 0 : (result.page - 1) * result.pageSize + 1;
  const lastResult = Math.min(result.page * result.pageSize, result.total);
  const pageCount = Math.max(1, Math.ceil(result.total / result.pageSize));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Opportunities"
        description="Prioritized Checkbook-derived capture pipeline. Contacts stay explicitly unknown until a user adds a verified person."
      />
      <Card>
        <form className="grid gap-4 md:grid-cols-4">
          <Field label="Pipeline status">
            <select name="status" className={inputClass} defaultValue={filters.status ?? ""}>
              <option value="">All statuses</option>
              {OPPORTUNITY_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {status.replaceAll("_", " ")}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Priority">
            <select name="priority" className={inputClass} defaultValue={filters.priority ?? ""}>
              <option value="">All priorities</option>
              <option value="high">high</option>
              <option value="medium">medium</option>
              <option value="low">low</option>
            </select>
          </Field>
          <Field label="Minimum score">
            <input
              name="minScore"
              className={inputClass}
              type="number"
              min={0}
              max={100}
              defaultValue={filters.minScore ?? ""}
            />
          </Field>
          <div className="flex items-end gap-2">
            <button type="submit" className="h-10 rounded-md bg-accent px-4 text-sm font-medium text-accent-foreground">
              Apply filters
            </button>
            <Link href="/opportunities" className="inline-flex h-10 items-center rounded-md border border-border bg-white px-4 text-sm font-medium">
              Reset
            </Link>
          </div>
        </form>
      </Card>
      <Card className="p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold">Capture queue</h2>
            <p className="mt-1 text-xs text-muted">
              Showing {firstResult.toLocaleString()}-{lastResult.toLocaleString()} of {result.total.toLocaleString()}
            </p>
          </div>
          <Badge>{result.total.toLocaleString()} matches</Badge>
        </div>
        {result.items.length === 0 ? (
          <div className="p-5">
            <EmptyState title="No opportunities found" detail="Adjust the pipeline filters or run a Checkbook import and scoring pass." />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1180px] text-left text-sm">
              <thead className="border-b border-border text-xs uppercase tracking-wide text-muted">
                <tr>
                  <th className="px-5 py-3">Signal</th>
                  <th className="py-3 pr-4">Opportunity</th>
                  <th className="py-3 pr-4">Prime / agency</th>
                  <th className="py-3 pr-4">Timing</th>
                  <th className="py-3 pr-4">Amount</th>
                  <th className="py-3 pr-4">Contact</th>
                  <th className="py-3 pr-5">Pipeline</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {result.items.map((opportunity) => {
                  const isDirectEvidence = ["Direct Food Contract", "Known Food Subvendor Present", "Incumbent Replacement Watch"].includes(
                    opportunity.opportunity_type,
                  );
                  const daysUntilEnd = opportunity.days_until_end;

                  return (
                    <tr key={opportunity.id} className="align-top">
                      <td className="px-5 py-4">
                        <div className="flex w-24 flex-wrap gap-1">
                          <Badge tone={opportunity.priority === "high" ? "danger" : "neutral"}>
                            {toTitleCase(opportunity.priority)}
                          </Badge>
                          <Badge tone="accent">{opportunity.fit_score}</Badge>
                          <Badge tone={isDirectEvidence ? "good" : "neutral"}>
                            {isDirectEvidence ? "Evidence" : "Inference"}
                          </Badge>
                        </div>
                      </td>
                      <td className="max-w-sm py-4 pr-4">
                        <Link href={`/opportunities/${opportunity.id}`} className="font-medium text-foreground hover:underline">
                          {opportunity.opportunity_type}
                        </Link>
                        <p className="mt-1 text-xs leading-5 text-muted">{shortText(opportunity.contract?.purpose, 150)}</p>
                        <div className="mt-2 flex flex-wrap gap-1">
                          {opportunity.contract?.includes_subvendors ? <Badge tone="accent">Has Subvendors</Badge> : null}
                          {daysUntilEnd != null && daysUntilEnd >= 0 && daysUntilEnd <= 180 ? (
                            <Badge tone="warning">Expiring Soon</Badge>
                          ) : null}
                        </div>
                      </td>
                      <td className="max-w-xs py-4 pr-4">
                        <div className="font-medium">{opportunity.contract?.prime_vendor_name ?? "Unknown prime"}</div>
                        <div className="mt-1 text-xs leading-5 text-muted">
                          {opportunity.contract?.contracting_agency ?? "Unknown agency"}
                        </div>
                      </td>
                      <td className="py-4 pr-4">
                        <div>{formatDate(opportunity.contract?.end_date)}</div>
                        <div className="mt-1 text-xs text-muted">{toTitleCase(opportunity.expiration_stage)}</div>
                        <div className="mt-1 text-xs text-muted">
                          {daysUntilEnd == null ? "Date unknown" : daysUntilEnd >= 0 ? `${daysUntilEnd} days left` : `${Math.abs(daysUntilEnd)} days ago`}
                        </div>
                      </td>
                      <td className="py-4 pr-4">{formatCurrency(opportunity.contract?.current_amount)}</td>
                      <td className="py-4 pr-4">
                        {opportunity.contactCount === 0 ? (
                          <Badge tone="warning">Needs Manual Contact</Badge>
                        ) : (
                          <Badge tone="good">{opportunity.contactCount} verified</Badge>
                        )}
                      </td>
                      <td className="py-4 pr-5">
                        <StatusSelect
                          opportunityId={opportunity.id}
                          status={opportunity.status}
                          writable={capabilities.canUpdatePipeline}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {result.total > result.pageSize ? (
          <div className="flex items-center justify-between border-t border-border px-5 py-4 text-sm">
            <span className="text-muted">Page {result.page.toLocaleString()} of {pageCount.toLocaleString()}</span>
            <div className="flex gap-2">
              {result.page > 1 ? (
                <Link href={pageHref(filters, result.page - 1)} className="rounded-md border border-border bg-white px-3 py-2 font-medium">
                  Previous
                </Link>
              ) : null}
              {result.page < pageCount ? (
                <Link href={pageHref(filters, result.page + 1)} className="rounded-md border border-border bg-white px-3 py-2 font-medium">
                  Next
                </Link>
              ) : null}
            </div>
          </div>
        ) : null}
      </Card>
    </div>
  );
}

function parseFilters(params: Record<string, string | string[] | undefined>): OpportunityFilters {
  const status = stringParam(params["status"]);
  const priority = stringParam(params["priority"]);

  return {
    status: OPPORTUNITY_STATUSES.includes(status as OpportunityStatus) ? (status as OpportunityStatus) : undefined,
    priority: priority === "high" || priority === "medium" || priority === "low" ? priority : undefined,
    minScore: numberParam(params["minScore"], 0, 100),
    page: numberParam(params["page"], 1) ?? 1,
  };
}

function pageHref(filters: OpportunityFilters, page: number) {
  const params = new URLSearchParams();
  if (filters.status) params.set("status", filters.status);
  if (filters.priority) params.set("priority", filters.priority);
  if (typeof filters.minScore === "number") params.set("minScore", String(filters.minScore));
  params.set("page", String(page));
  return `/opportunities?${params.toString()}`;
}

function stringParam(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

function numberParam(value: string | string[] | undefined, min: number, max = Number.MAX_SAFE_INTEGER) {
  const text = stringParam(value);
  if (!text) {
    return undefined;
  }
  const parsed = Number(text);
  return Number.isInteger(parsed) && parsed >= min && parsed <= max ? parsed : undefined;
}
