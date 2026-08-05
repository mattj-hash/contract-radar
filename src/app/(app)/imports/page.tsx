import { ImportForm } from "@/components/import-form";
import { Badge, Card, EmptyState, PageHeader, SetupNotice } from "@/components/ui";
import { getDashboardData, getImportHistory } from "@/lib/data/queries";
import { formatDate } from "@/lib/utils";
import { getDataCapabilities } from "@/lib/data/capabilities";
import { getNycFiscalYearOptions } from "@/lib/checkbook/fiscal-years";
import { hasSupabaseAdminEnv } from "@/lib/supabase/server";

export default async function ImportsPage() {
  const [dashboard, imports] = await Promise.all([getDashboardData(), getImportHistory()]);
  const capabilities = getDataCapabilities(hasSupabaseAdminEnv());
  const fiscalYears = getNycFiscalYearOptions();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Imports"
        description="Run controlled Checkbook NYC contract imports. This is the app's only external data source."
      />
      {!dashboard.hasSupabase ? <SetupNotice /> : null}
      <Card>
        <h2 className="mb-4 text-sm font-semibold">Run import</h2>
        <ImportForm writable={capabilities.canImport} fiscalYears={fiscalYears} />
      </Card>
      <Card>
        <h2 className="mb-4 text-sm font-semibold">Import history</h2>
        {imports.length === 0 ? (
          <EmptyState title="No import jobs yet" detail="Run an import to create a job record and score contracts." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[800px] text-left text-sm">
              <thead className="border-b border-border text-xs uppercase tracking-wide text-muted">
                <tr>
                  <th className="py-3 pr-4">Created</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3 pr-4">Records</th>
                  <th className="py-3 pr-4">Fiscal year</th>
                  <th className="py-3 pr-4">Filters</th>
                  <th className="py-3 pr-4">Error</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {imports.map((job) => (
                  <tr key={job.id}>
                    <td className="py-3 pr-4">{formatDate(job.created_at.slice(0, 10))}</td>
                    <td className="py-3 pr-4">
                      <Badge tone={job.status === "succeeded" ? "good" : job.status === "failed" ? "danger" : "warning"}>
                        {job.status}
                      </Badge>
                    </td>
                    <td className="py-3 pr-4">{job.response_record_count ?? 0}</td>
                    <td className="py-3 pr-4">{job.fiscal_year ?? "default"}</td>
                    <td className="py-3 pr-4">
                      {job.status_filter ?? "any"} / {job.category_filter ?? "any"}
                    </td>
                    <td className="py-3 pr-4 text-red-700">{job.error_message ?? ""}</td>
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
