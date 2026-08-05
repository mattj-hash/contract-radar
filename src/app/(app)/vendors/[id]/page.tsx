import Link from "next/link";
import { ManualContactForm } from "@/components/manual-contact-form";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { getVendorDetail } from "@/lib/data/queries";
import { getDataCapabilities } from "@/lib/data/capabilities";
import { hasSupabaseAdminEnv } from "@/lib/supabase/server";
import { formatCurrency, formatDate, shortText } from "@/lib/utils";

type VendorPageProps = {
  params: Promise<{ id: string }>;
};

export default async function VendorDetailPage({ params }: VendorPageProps) {
  const { id } = await params;
  const detail = await getVendorDetail(id);
  const capabilities = getDataCapabilities(hasSupabaseAdminEnv());

  if (!detail) {
    return <EmptyState title="Vendor unavailable" detail="Configure Supabase or import data to view vendors." />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={detail.vendor.display_name}
        description="Vendor profile built from Checkbook NYC prime/subvendor records plus user-entered manual contacts."
      />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <h2 className="mb-4 text-sm font-semibold">Contracts as prime</h2>
          {detail.primeContracts.length === 0 ? (
            <EmptyState title="No prime contracts" detail="This vendor has not appeared as a prime in imported records." />
          ) : (
            <div className="space-y-3">
              {detail.primeContracts.map((contract) => (
                <Link key={contract.id} href={`/contracts/${contract.id}`} className="block rounded-md border border-border p-4 hover:bg-zinc-50">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium">{contract.source_contract_id}</span>
                    <Badge>{formatDate(contract.end_date)}</Badge>
                  </div>
                  <p className="mt-2 text-sm text-muted">{shortText(contract.purpose, 140)}</p>
                  <p className="mt-2 text-xs text-muted">{formatCurrency(contract.current_amount)}</p>
                </Link>
              ))}
            </div>
          )}
        </Card>
        <Card>
          <h2 className="mb-4 text-sm font-semibold">Manual contacts</h2>
          {detail.contacts.length === 0 ? (
            <p className="mb-4 rounded-md bg-amber-50 p-3 text-sm text-amber-900">
              Actual contact person is unknown. Add a verified manual contact after your own research.
            </p>
          ) : (
            <div className="mb-4 space-y-3">
              {detail.contacts.map((contact) => (
                <div key={contact.id} className="rounded-md border border-border p-3">
                  <div className="font-medium">{contact.name}</div>
                  <div className="text-sm text-muted">{contact.title ?? "No title"}</div>
                  <div className="mt-2 text-sm">{contact.email ?? "No email"}</div>
                  {contact.is_primary ? <Badge tone="good">Primary</Badge> : null}
                </div>
              ))}
            </div>
          )}
          <ManualContactForm vendorId={detail.vendor.id} writable={capabilities.canManageContacts} />
        </Card>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="mb-4 text-sm font-semibold">Visible subcontract patterns</h2>
          {detail.subcontracts.length === 0 ? (
            <EmptyState title="No visible subcontract rows" detail="No imported Checkbook rows show this vendor as a subvendor." />
          ) : (
            <div className="space-y-3">
              {detail.subcontracts.map((subcontract) => (
                <div key={subcontract.id} className="rounded-md border border-border p-4">
                  <div className="font-medium">{shortText(subcontract.sub_contract_purpose, 120)}</div>
                  <div className="mt-2 text-xs text-muted">
                    {formatCurrency(subcontract.sub_contract_current_amount)} / ends {formatDate(subcontract.sub_contract_end_date)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
        <Card>
          <h2 className="mb-4 text-sm font-semibold">Upcoming expiration timeline</h2>
          {detail.opportunities.length === 0 ? (
            <EmptyState title="No scored opportunities" detail="Run scoring to attach opportunity records to this vendor." />
          ) : (
            <div className="space-y-3">
              {detail.opportunities.map((opportunity) => (
                <Link key={opportunity.id} href={`/opportunities/${opportunity.id}`} className="block rounded-md border border-border p-4 hover:bg-zinc-50">
                  <div className="flex flex-wrap gap-2">
                    <Badge tone={opportunity.priority === "high" ? "danger" : "neutral"}>{opportunity.fit_score}</Badge>
                    <Badge tone="warning">{opportunity.expiration_stage}</Badge>
                  </div>
                  <p className="mt-2 text-sm font-medium">{opportunity.opportunity_type}</p>
                  <p className="mt-1 text-sm text-muted">{opportunity.recommended_action}</p>
                </Link>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
