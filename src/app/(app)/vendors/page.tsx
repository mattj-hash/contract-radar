import Link from "next/link";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { getVendors } from "@/lib/data/queries";
import { formatCurrency, formatDate } from "@/lib/utils";

export default async function VendorsPage() {
  const vendors = await getVendors();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Vendors"
        description="Prime contractors and visible subvendors normalized from Checkbook NYC records. Manual contacts are entered by the user only."
      />
      <Card>
        {vendors.length === 0 ? (
          <EmptyState title="No vendors yet" detail="Import Checkbook NYC contracts or load the seed data." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1000px] text-left text-sm">
              <thead className="border-b border-border text-xs uppercase tracking-wide text-muted">
                <tr>
                  <th className="py-3 pr-4">Vendor</th>
                  <th className="py-3 pr-4">Prime contracts</th>
                  <th className="py-3 pr-4">Total current amount</th>
                  <th className="py-3 pr-4">Expiring contracts</th>
                  <th className="py-3 pr-4">High-score opportunities</th>
                  <th className="py-3 pr-4">Visible subvendor rows</th>
                  <th className="py-3 pr-4">Last seen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {vendors.map((vendor) => (
                  <tr key={vendor.id}>
                    <td className="py-3 pr-4">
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
                    <td className="py-3 pr-4">{formatDate(vendor.last_seen_at.slice(0, 10))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
