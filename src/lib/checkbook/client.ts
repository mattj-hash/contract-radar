import { createHash } from "node:crypto";
import { XMLBuilder, XMLParser } from "fast-xml-parser";

export const CHECKBOOK_API_URL = "https://www.checkbooknyc.com/api";

export const CONTRACT_RESPONSE_COLUMNS = [
  "prime_contract_id",
  "contract_includes_sub_vendors",
  "prime_vendor",
  "prime_vendor_mwbe_category",
  "prime_contract_purpose",
  "prime_contract_original_amount",
  "prime_contract_current_amount",
  "prime_vendor_spent_to_date",
  "prime_contract_start_date",
  "prime_contract_end_date",
  "prime_contracting_agency",
  "prime_contract_version",
  "parent_contract_id",
  "document_code",
  "prime_contract_type",
  "prime_contract_award_method",
  "prime_contract_expense_category",
  "prime_woman_owned_business",
  "prime_emerging_business",
  "mocs_registered",
  "contract_class",
  "sub_vendor",
  "sub_vendor_mwbe_category",
  "sub_contract_purpose",
  "sub_contract_status",
  "sub_contract_industry",
  "sub_contract_current_amount",
  "sub_contract_original_amount",
  "sub_vendor_paid_to_date",
  "sub_contract_start_date",
  "sub_contract_end_date",
  "sub_contract_registration_date",
  "sub_contract_reference_id",
  "year",
] as const;

export type CheckbookField = (typeof CONTRACT_RESPONSE_COLUMNS)[number];

export type CheckbookRecord = Partial<Record<CheckbookField, string>> & {
  raw: Record<string, string | null>;
};

export type CheckbookStatus = "registered" | "pending";
export type CheckbookCategory = "expense" | "revenue" | "all";

export type RangeParam = {
  from?: string | undefined;
  to?: string | undefined;
};

export type CheckbookContractsParams = {
  status: CheckbookStatus;
  category: CheckbookCategory;
  fiscal_year?: string | undefined;
  records_from?: number | undefined;
  max_records?: number | undefined;
  agency_code?: string | undefined;
  contract_id?: string | undefined;
  purpose?: string | undefined;
  prime_vendor?: string | undefined;
  vendor_code?: string | undefined;
  start_date_range?: RangeParam | undefined;
  end_date_range?: RangeParam | undefined;
  current_amount_range?: RangeParam | undefined;
  contract_includes_sub_vendors?: boolean | undefined;
  max_pages?: number | undefined;
};

export type CheckbookPage = {
  requestXml: string;
  records: CheckbookRecord[];
  recordsFrom: number;
  maxRecords: number;
};

export type CheckbookPaginatedResult = {
  pages: CheckbookPage[];
  records: CheckbookRecord[];
};

type CriteriaNode =
  | {
      name: string;
      type: "value";
      value: string;
    }
  | {
      name: string;
      type: "range";
      from?: string;
      to?: string;
    };

const parser = new XMLParser({
  ignoreAttributes: false,
  trimValues: true,
  parseTagValue: false,
  parseAttributeValue: false,
});

const builder = new XMLBuilder({
  format: true,
  ignoreAttributes: false,
  suppressEmptyNode: true,
});

export function buildContractsRequestXml(params: CheckbookContractsParams) {
  const recordsFrom = params.records_from ?? 1;
  const maxRecords = params.max_records ?? 1000;
  const criteria = buildCriteria(params);

  return builder.build({
    request: {
      type_of_data: "Contracts",
      records_from: recordsFrom,
      max_records: maxRecords,
      search_criteria: {
        criteria,
      },
      response_columns: {
        column: CONTRACT_RESPONSE_COLUMNS.filter(
          (column) => column !== "year" && column !== "sub_contract_registration_date",
        ),
      },
    },
  });
}

export async function postCheckbookXml(xml: string) {
  const url = process.env["CHECKBOOK_API_URL"] ?? CHECKBOOK_API_URL;
  const maxAttempts = 3;
  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/xml",
          Accept: "application/xml,text/xml,*/*",
          "User-Agent": "Contract Radar MVP data loader",
        },
        body: xml,
        signal: AbortSignal.timeout(30_000),
      });

      if (response.ok) {
        return response.text();
      }

      if (response.status >= 400 && response.status < 500 && response.status !== 429) {
        const body = await response.text();
        throw new Error(`Checkbook API rejected request (${response.status}): ${body.slice(0, 400)}`);
      }

      const retryAfter = response.headers.get("retry-after");
      await delay(retryDelayMs(attempt, retryAfter));
      lastError = new Error(`Checkbook API temporary failure (${response.status})`);
    } catch (error: unknown) {
      lastError = error instanceof Error ? error : new Error("Unknown Checkbook API error");
      if (attempt < maxAttempts) {
        await delay(retryDelayMs(attempt, null));
      }
    }
  }

  throw lastError ?? new Error("Checkbook API request failed");
}

export function parseContractsResponse(xml: string) {
  const parsed: unknown = parser.parse(xml);
  const nodes = findRecordNodes(parsed);
  return nodes.map(recordFromNode);
}

export async function fetchContractsPage(params: CheckbookContractsParams): Promise<CheckbookPage> {
  const requestXml = buildContractsRequestXml(params);
  const responseXml = await postCheckbookXml(requestXml);

  return {
    requestXml,
    records: parseContractsResponse(responseXml),
    recordsFrom: params.records_from ?? 1,
    maxRecords: params.max_records ?? 1000,
  };
}

export async function fetchContractsPaginated(
  params: CheckbookContractsParams,
): Promise<CheckbookPaginatedResult> {
  const maxRecords = params.max_records ?? 1000;
  const maxPages = params.max_pages ?? 25;
  const pages: CheckbookPage[] = [];
  const records: CheckbookRecord[] = [];
  let recordsFrom = params.records_from ?? 1;

  for (let pageNumber = 1; pageNumber <= maxPages; pageNumber += 1) {
    const page = await fetchContractsPage({
      ...params,
      records_from: recordsFrom,
      max_records: maxRecords,
    });
    pages.push(page);
    records.push(...page.records);

    if (page.records.length < maxRecords) {
      break;
    }

    recordsFrom += maxRecords;
  }

  return { pages, records };
}

export function getCheckbookField(record: CheckbookRecord, field: CheckbookField) {
  const value = record[field];
  if (value == null) {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function parseCheckbookAmount(value: string | null | undefined) {
  if (!value) {
    return null;
  }

  const cleaned = value.replace(/[$,\s]/g, "");
  const amount = Number(cleaned);
  return Number.isFinite(amount) ? amount : null;
}

export function parseCheckbookDate(value: string | null | undefined) {
  if (!value) {
    return null;
  }

  const trimmed = value.trim();
  const date = new Date(trimmed);
  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return date.toISOString().slice(0, 10);
}

export function parseCheckbookBoolean(value: string | null | undefined) {
  if (!value) {
    return false;
  }

  return ["y", "yes", "true", "1"].includes(value.trim().toLowerCase());
}

export function createContractSourceHash(record: CheckbookRecord) {
  return hashParts([
    getCheckbookField(record, "prime_contract_id"),
    getCheckbookField(record, "prime_contract_version"),
    getCheckbookField(record, "prime_vendor"),
    getCheckbookField(record, "sub_vendor"),
    getCheckbookField(record, "sub_contract_reference_id"),
    getCheckbookField(record, "year"),
  ]);
}

export function createSubcontractSourceHash(record: CheckbookRecord) {
  return hashParts([
    getCheckbookField(record, "prime_contract_id"),
    getCheckbookField(record, "prime_contract_version"),
    getCheckbookField(record, "prime_vendor"),
    getCheckbookField(record, "sub_vendor"),
    getCheckbookField(record, "sub_contract_reference_id"),
    getCheckbookField(record, "sub_contract_purpose"),
    getCheckbookField(record, "year"),
  ]);
}

function buildCriteria(params: CheckbookContractsParams) {
  const criteria: CriteriaNode[] = [
    { name: "status", type: "value", value: params.status },
    { name: "category", type: "value", value: params.category },
  ];

  addValueCriteria(criteria, "year", params.fiscal_year);
  addValueCriteria(criteria, "agency_code", params.agency_code);
  addValueCriteria(criteria, "prime_contract_id", params.contract_id);
  addValueCriteria(criteria, "purpose", params.purpose);
  addValueCriteria(criteria, "prime_vendor", params.prime_vendor);
  addValueCriteria(criteria, "vendor_code", params.vendor_code);

  if (typeof params.contract_includes_sub_vendors === "boolean") {
    addValueCriteria(
      criteria,
      "contract_includes_sub_vendors",
      params.contract_includes_sub_vendors ? "Y" : "N",
    );
  }

  addRangeCriteria(criteria, "prime_contract_start_date", params.start_date_range);
  addRangeCriteria(criteria, "prime_contract_end_date", params.end_date_range);
  addRangeCriteria(criteria, "prime_contract_current_amount", params.current_amount_range);

  return criteria;
}

function addValueCriteria(criteria: CriteriaNode[], name: string, value: string | undefined) {
  const trimmed = value?.trim();
  if (trimmed) {
    criteria.push({ name, type: "value", value: trimmed });
  }
}

function addRangeCriteria(criteria: CriteriaNode[], name: string, range: RangeParam | undefined) {
  if (range?.from || range?.to) {
    criteria.push({
      name,
      type: "range",
      ...(range.from ? { from: range.from } : {}),
      ...(range.to ? { to: range.to } : {}),
    });
  }
}

function retryDelayMs(attempt: number, retryAfter: string | null) {
  if (retryAfter) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds) && seconds > 0) {
      return Math.min(seconds * 1000, 20_000);
    }
  }

  return Math.min(1000 * 2 ** (attempt - 1), 8000);
}

function delay(ms: number) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function findRecordNodes(value: unknown): Record<string, unknown>[] {
  if (Array.isArray(value)) {
    return value.flatMap(findRecordNodes);
  }

  if (!isPlainObject(value)) {
    return [];
  }

  if (CONTRACT_RESPONSE_COLUMNS.some((column) => typeof value[column] !== "undefined")) {
    return [value];
  }

  return Object.values(value).flatMap(findRecordNodes);
}

function recordFromNode(node: Record<string, unknown>): CheckbookRecord {
  const raw: Record<string, string | null> = {};
  const record: Partial<Record<CheckbookField, string>> = {};

  for (const column of CONTRACT_RESPONSE_COLUMNS) {
    const value = primitiveToString(node[column]);
    raw[column] = value;
    if (value != null) {
      record[column] = value;
    }
  }

  return {
    ...record,
    raw,
  };
}

function primitiveToString(value: unknown) {
  if (value == null) {
    return null;
  }

  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }

  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }

  return null;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hashParts(parts: Array<string | null>) {
  return createHash("sha256")
    .update(parts.map((part) => part ?? "").join("|"))
    .digest("hex");
}
