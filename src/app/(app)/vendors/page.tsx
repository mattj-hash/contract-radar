import Link from "next/link";
import { Badge, Card, EmptyState, Field, PageHeader, inputClass } from "@/components/ui";
import { getVendors, type VendorFilters } from "@/lib/data/queries";
import { formatCurrency, formatDate } from "@/lib/utils";

type VendorsPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function VendorsPage({ searchParams }: VendorsPageProps) {
  const params = await searchParams;
  const filters = parseFilters(params);
  const result = await getVendors(filters);
  const firstResult = result.total === 0 ? 0 : (result.page - 1) * result.pageSize + 1;
  const lastResult = Math.min(result.page * result.pageSize, result.total);
  const pageCount = Math.max(1, Math.ceil(result.total / result.pageSize));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Prime map"
        description="Prime contractors and visible subvendors normalized from Checkbook NYC history. Manual contacts are entered by the user only."
      />
      <Card>
        <form className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="w-full max-w-xl">
            <Field label="Vendor name">
              <input name="query" className={inputClass} defaultValue={filters.query ?? ""} placeholder="Search a prime or subvendor" />
            </Field>
          </div>
          <div className="flex gap-2">
            <button type="submit" className="h-10 rounded-md bg-accent px-4 text-sm font-medium text-accent-foreground">
              Search
            </button>
            <Link href="/vendors" className="inline-flex h-10 items-center rounded-md border border-border bg-white px-4 text-sm font-medium">
              Reset
            </Link>
          </div>
        </form>
      </Card>
      <Card className="p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold">Vendor portfolio</h2>
            <p className="mt-1 text-xs text-muted">
              Showing {firstResult.toLocaleString()}-{lastResult.toLocaleString()} of {result.total.toLocaleString()}
            </p>
          </div>
          <Badge>{result.total.toLocaleString()} matches</Badge>
        </div>
        {result.items.length === 0 ? (
          <div className="p-5">
            <EmptyState title="No vendors found" detail="Adjust the search or import Checkbook NYC contracts." />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1000px] text-left text-sm">
              <thead className="border-b border-border text-xs uppercase tracking-wide text-muted">
                <tr>
                  <th className="px-5 py-3">Vendor</th>
                  <th className="py-3 pr-4">Prime contracts</th>
                  <th className="py-3 pr-4">Total current amount</th>
                  <th className="py-3 pr-4">Expiring contracts</th>
                  <th className="py-3 pr-4">High-score opportunities</th>
                  <th className="py-3 pr-4">Visible subvendor rows</th>
                  <th className="py-3 pr-5">Last seen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {result.items.map((vendor) => (
                  <tr key={vendor.id}>
                    <td className="px-5 py-3 pr-4">
                      <Link href={`/vendors/${vendor.id}`} className="font-medium text-accent hover:underline">
                        {vendor.display_name}
                      </Link>
                      <div className="mt-1 flex gap-1">
                        {vendor.mwbe_category ? <Badge>{vendor.mwbe_category}</Badge> : null}
                      </div>
                    </td>
                    <td className="py-3 pr-4">{vendor.totalContracts}</td>
                    <td className="py-3 pr-4">{formatCurrency(vendor.totalCurrentAmount)}</td>
                    <td className="py-3 pr-4">{vendor.expiringContracts}</td>
                    <td className="py-3 pr-4">{vendor.highScoreOpportunities}</td>
                    <td className="py-3 pr-4">{vendor.subvendorCount}</td>
                    <td className="py-3 pr-5">{formatDate(vendor.last_seen_at.slice(0, 10))}</td>
                  </tr>
                ))}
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

function parseFilters(params: Record<string, string | string[] | undefined>): VendorFilters {
  const query = stringParam(params["query"]);
  const page = Number(stringParam(params["page"]));
  return {
    query: query || undefined,
    page: Number.isInteger(page) && page >= 1 ? page : 1,
  };
}

function pageHref(filters: VendorFilters, page: number) {
  const params = new URLSearchParams();
  if (filters.query) params.set("query", filters.query);
  params.set("page", String(page));
  return `/vendors?${params.toString()}`;
}

function stringParam(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}
