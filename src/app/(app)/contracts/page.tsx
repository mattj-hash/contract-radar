import Link from "next/link";
import { Badge, Card, EmptyState, Field, PageHeader, inputClass } from "@/components/ui";
import { getContracts, type ContractFilters } from "@/lib/data/queries";
import { formatCurrency, formatDate, shortText } from "@/lib/utils";

type ContractsPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function ContractsPage({ searchParams }: ContractsPageProps) {
  const params = await searchParams;
  const filters = parseFilters(params);
  const contracts = await getContracts(filters);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Contract history"
        description="Search normalized Checkbook NYC contracts, prime contractors, visible subvendors, expiration dates, and historical opportunity scores."
      />
      <Card>
        <form className="grid gap-4 md:grid-cols-4">
          <Field label="Keyword">
            <input name="keyword" className={inputClass} defaultValue={stringParam(params["keyword"])} placeholder="food, shelter..." />
          </Field>
          <Field label="Agency">
            <input name="agency" className={inputClass} defaultValue={stringParam(params["agency"])} />
          </Field>
          <Field label="Prime vendor">
            <input name="primeVendor" className={inputClass} defaultValue={stringParam(params["primeVendor"])} />
          </Field>
          <Field label="Includes subvendors">
            <select name="includesSubvendors" className={inputClass} defaultValue={stringParam(params["includesSubvendors"])}>
              <option value="">Any</option>
              <option value="true">Yes</option>
              <option value="false">No</option>
            </select>
          </Field>
          <Field label="End from">
            <input name="endFrom" className={inputClass} type="date" defaultValue={stringParam(params["endFrom"])} />
          </Field>
          <Field label="End to">
            <input name="endTo" className={inputClass} type="date" defaultValue={stringParam(params["endTo"])} />
          </Field>
          <Field label="Min amount">
            <input name="amountFrom" className={inputClass} type="number" defaultValue={stringParam(params["amountFrom"])} />
          </Field>
          <Field label="Max amount">
            <input name="amountTo" className={inputClass} type="number" defaultValue={stringParam(params["amountTo"])} />
          </Field>
          <Field label="Min score">
            <input name="minScore" className={inputClass} type="number" min={0} max={100} defaultValue={stringParam(params["minScore"])} />
          </Field>
          <Field label="Max score">
            <input name="maxScore" className={inputClass} type="number" min={0} max={100} defaultValue={stringParam(params["maxScore"])} />
          </Field>
          <div className="md:col-span-4">
            <button type="submit" className="h-9 rounded-md bg-accent px-3 text-sm font-medium text-accent-foreground">
              Apply filters
            </button>
          </div>
        </form>
      </Card>
      <Card>
        {contracts.length === 0 ? (
          <EmptyState title="No contracts found" detail="Adjust filters or import Checkbook NYC contracts." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1100px] text-left text-sm">
              <thead className="border-b border-border text-xs uppercase tracking-wide text-muted">
                <tr>
                  <th className="py-3 pr-4">Contract ID</th>
                  <th className="py-3 pr-4">Agency</th>
                  <th className="py-3 pr-4">Prime vendor</th>
                  <th className="py-3 pr-4">Purpose</th>
                  <th className="py-3 pr-4">Amount</th>
                  <th className="py-3 pr-4">Dates</th>
                  <th className="py-3 pr-4">Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {contracts.map((contract) => (
                  <tr key={contract.id}>
                    <td className="py-3 pr-4 font-mono text-xs">
                      <Link href={`/contracts/${contract.id}`} className="text-accent hover:underline">
                        {contract.source_contract_id}
                      </Link>
                    </td>
                    <td className="py-3 pr-4">{contract.contracting_agency ?? "Unknown"}</td>
                    <td className="py-3 pr-4">{contract.prime_vendor_name}</td>
                    <td className="py-3 pr-4">{shortText(contract.purpose, 110)}</td>
                    <td className="py-3 pr-4">{formatCurrency(contract.current_amount)}</td>
                    <td className="py-3 pr-4 text-xs">
                      {formatDate(contract.start_date)} to {formatDate(contract.end_date)}
                    </td>
                    <td className="py-3 pr-4">
                      <div className="flex flex-wrap gap-1">
                        {contract.opportunity ? (
                          <>
                            <Badge tone={contract.opportunity.priority === "high" ? "danger" : "neutral"}>
                              {contract.opportunity.fit_score}
                            </Badge>
                            <Badge tone="accent">{contract.opportunity.status.replaceAll("_", " ")}</Badge>
                          </>
                        ) : (
                          <Badge>Unscored</Badge>
                        )}
                        {contract.includes_subvendors ? <Badge tone="accent">Has Subvendors</Badge> : null}
                      </div>
                    </td>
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

function parseFilters(params: Record<string, string | string[] | undefined>): ContractFilters {
  return {
    keyword: clean(params["keyword"]),
    agency: clean(params["agency"]),
    primeVendor: clean(params["primeVendor"]),
    endFrom: clean(params["endFrom"]),
    endTo: clean(params["endTo"]),
    amountFrom: numberParam(params["amountFrom"]),
    amountTo: numberParam(params["amountTo"]),
    minScore: numberParam(params["minScore"]),
    maxScore: numberParam(params["maxScore"]),
    includesSubvendors:
      clean(params["includesSubvendors"]) === "true"
        ? true
        : clean(params["includesSubvendors"]) === "false"
          ? false
          : undefined,
  };
}

function stringParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

function clean(value: string | string[] | undefined) {
  const text = stringParam(value).trim();
  return text.length > 0 ? text : undefined;
}

function numberParam(value: string | string[] | undefined) {
  const text = clean(value);
  if (!text) {
    return undefined;
  }
  const number = Number(text);
  return Number.isFinite(number) ? number : undefined;
}
