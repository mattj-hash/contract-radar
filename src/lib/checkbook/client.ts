import { createHash } from "node:crypto";
import { XMLBuilder, XMLParser } from "fast-xml-parser";
import { z } from "zod";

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

const PENDING_CONTRACT_RESPONSE_COLUMNS = [
  "contract_id",
  "purpose",
  "version",
  "parent_contract_id",
  "agency",
  "prime_vendor",
  "prime_vendor_mwbe_category",
  "original_amount",
  "current_amount",
  "start_date",
  "end_date",
  "received_date",
  "contract_type",
  "award_method",
  "industry",
  "document_code",
  "woman_owned_business",
  "emerging_business",
  "contract_class",
] as const;

const REGISTERED_REVENUE_RESPONSE_COLUMNS = [
  "contract_id",
  "purpose",
  "version",
  "parent_contract_id",
  "agency",
  "prime_vendor",
  "prime_vendor_mwbe_category",
  "original_amount",
  "current_amount",
  "start_date",
  "end_date",
  "registration_date",
  "contract_type",
  "award_method",
  "industry",
  "document_code",
  "woman_owned_business",
  "emerging_business",
  "contract_class",
  "year",
] as const;

const CANONICAL_CHECKBOOK_FIELDS = [
  ...CONTRACT_RESPONSE_COLUMNS,
  "prime_contract_industry",
  "received_date",
] as const;

export type CheckbookField = (typeof CANONICAL_CHECKBOOK_FIELDS)[number];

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
};

export type CheckbookPage = {
  requestXml: string;
  records: CheckbookRecord[];
  recordsFrom: number;
  maxRecords: number;
  compatibilityFallbackUsed: boolean;
};

export type CheckbookPaginatedResult = {
  pages: CheckbookPage[];
  records: CheckbookRecord[];
};

export type CheckbookPaginationOptions = {
  trustedOffline?: boolean;
  maxPages?: number;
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
      start?: string;
      end?: string;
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

const pagingSchema = z.object({
  records_from: z.number().int().min(1),
  max_records: z.number().int().min(1).max(1000),
});

const legacyUnsupportedColumns = ["sub_contract_registration_date", "year"] as const;

class CheckbookHttpError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly responseBody: string,
    readonly retriable: boolean,
  ) {
    super(message);
    this.name = "CheckbookHttpError";
  }
}

export function buildContractsRequestXml(
  params: CheckbookContractsParams,
  options: { legacyColumnCompatibility?: boolean } = {},
) {
  const recordsFrom = params.records_from ?? 1;
  const maxRecords = params.max_records ?? 1000;
  const paging = pagingSchema.safeParse({ records_from: recordsFrom, max_records: maxRecords });
  if (!paging.success) {
    throw new Error(`Invalid Checkbook paging parameters: ${z.prettifyError(paging.error)}`);
  }
  const criteria = buildCriteria(params);
  const responseColumns = getResponseColumns(params, options.legacyColumnCompatibility ?? false);

  return builder.build({
    request: {
      type_of_data: "Contracts",
      records_from: recordsFrom,
      max_records: maxRecords,
      search_criteria: {
        criteria,
      },
      response_columns: {
        column: responseColumns,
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

      const body = await response.text();
      if (response.ok) {
        const apiError = parseCheckbookApiError(body);
        if (apiError) {
          throw new CheckbookHttpError(`Checkbook API rejected request: ${apiError}`, 422, body, false);
        }
        return body;
      }

      const incapsulaThrottle = isIncapsulaThrottle(response.status, body);
      const retriable = response.status === 429 || response.status >= 500 || incapsulaThrottle;
      const httpError = new CheckbookHttpError(
        `Checkbook API ${retriable ? "temporary failure" : "rejected request"} (${response.status}): ${body.slice(0, 400)}`,
        response.status,
        body,
        retriable,
      );
      if (!retriable) {
        throw httpError;
      }
      lastError = httpError;
      if (attempt < maxAttempts) {
        await delay(retryDelayMs(attempt, response.headers.get("retry-after"), incapsulaThrottle));
      }
    } catch (error: unknown) {
      if (error instanceof CheckbookHttpError && !error.retriable) {
        throw error;
      }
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

export function parseCheckbookApiError(xml: string) {
  try {
    const parsed: unknown = parser.parse(xml);
    if (!isPlainObject(parsed) || !isPlainObject(parsed["response"])) {
      return null;
    }

    const response = parsed["response"];
    if (!isPlainObject(response["status"])) {
      return null;
    }

    const status = response["status"];
    const result = primitiveToString(status["result"])?.toLowerCase();
    if (result !== "error" && result !== "failure") {
      return null;
    }

    const descriptions = collectValuesForKey(status, "description");
    return descriptions.length > 0 ? descriptions.join("; ") : "unknown Checkbook XML error";
  } catch {
    return null;
  }
}

export async function fetchContractsPage(params: CheckbookContractsParams): Promise<CheckbookPage> {
  let requestXml = buildContractsRequestXml(params);
  let responseXml: string;
  let compatibilityFallbackUsed = false;

  try {
    responseXml = await postCheckbookXml(requestXml);
  } catch (error: unknown) {
    if (!isRequiredColumnCompatibilityError(error)) {
      throw error;
    }

    compatibilityFallbackUsed = true;
    requestXml = buildContractsRequestXml(params, { legacyColumnCompatibility: true });
    responseXml = await postCheckbookXml(requestXml);
  }

  return {
    requestXml,
    records: parseContractsResponse(responseXml),
    recordsFrom: params.records_from ?? 1,
    maxRecords: params.max_records ?? 1000,
    compatibilityFallbackUsed,
  };
}

export async function fetchContractsPaginated(
  params: CheckbookContractsParams,
  options: CheckbookPaginationOptions = {},
): Promise<CheckbookPaginatedResult> {
  const maxRecords = params.max_records ?? 1000;
  const maxPages = options.trustedOffline ? Math.max(1, Math.min(options.maxPages ?? 1, 100)) : 1;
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

function isRequiredColumnCompatibilityError(error: unknown) {
  if (!(error instanceof CheckbookHttpError) || ![400, 422].includes(error.status)) {
    return false;
  }

  const text = `${error.message} ${error.responseBody}`.toLowerCase();
  return (
    (text.includes("column") || text.includes("field") || text.includes("response")) &&
    legacyUnsupportedColumns.some((column) => text.includes(column))
  );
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

  addValueCriteria(criteria, "fiscal_year", params.fiscal_year);
  addValueCriteria(criteria, "agency_code", params.agency_code);
  addValueCriteria(criteria, "contract_id", params.contract_id);
  addValueCriteria(criteria, "purpose", params.purpose);
  addValueCriteria(criteria, "prime_vendor", params.prime_vendor);
  addValueCriteria(criteria, "vendor_code", params.vendor_code);

  if (typeof params.contract_includes_sub_vendors === "boolean") {
    addValueCriteria(
      criteria,
      "contract_includes_sub_vendors",
      params.contract_includes_sub_vendors ? "2" : "1",
    );
  }

  addRangeCriteria(criteria, "start_date", params.start_date_range);
  addRangeCriteria(criteria, "end_date", params.end_date_range);
  addRangeCriteria(criteria, "current_amount", params.current_amount_range);

  return criteria;
}

function getResponseColumns(params: CheckbookContractsParams, legacyColumnCompatibility: boolean) {
  if (params.status === "pending") {
    return PENDING_CONTRACT_RESPONSE_COLUMNS;
  }

  if (params.category === "revenue") {
    return REGISTERED_REVENUE_RESPONSE_COLUMNS;
  }

  return legacyColumnCompatibility
    ? CONTRACT_RESPONSE_COLUMNS.filter(
        (column) => !legacyUnsupportedColumns.some((legacyColumn) => legacyColumn === column),
      )
    : CONTRACT_RESPONSE_COLUMNS;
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
      ...(range.from ? { start: range.from } : {}),
      ...(range.to ? { end: range.to } : {}),
    });
  }
}

export function isIncapsulaThrottle(status: number, body: string) {
  if (status !== 403) {
    return false;
  }

  const normalizedBody = body.toLowerCase();
  return normalizedBody.includes("incapsula") || normalizedBody.includes("_incapsula_resource");
}

function retryDelayMs(attempt: number, retryAfter: string | null, incapsulaThrottle = false) {
  if (retryAfter) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds) && seconds > 0) {
      return Math.min(seconds * 1000, 20_000);
    }
  }

  const baseDelay = incapsulaThrottle ? 10_000 : 1000;
  return Math.min(baseDelay * 2 ** (attempt - 1), 30_000);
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

  if (
    CANONICAL_CHECKBOOK_FIELDS.some((column) => typeof value[column] !== "undefined") ||
    PENDING_CONTRACT_RESPONSE_COLUMNS.some((column) => typeof value[column] !== "undefined")
  ) {
    return [value];
  }

  return Object.values(value).flatMap(findRecordNodes);
}

function recordFromNode(node: Record<string, unknown>): CheckbookRecord {
  const raw = Object.fromEntries(
    Object.entries(node).map(([key, value]) => [key, primitiveToString(value)]),
  );
  const record: Partial<Record<CheckbookField, string>> = {};

  for (const column of CANONICAL_CHECKBOOK_FIELDS) {
    const value = firstPrimitiveValue(node, [column, ...(canonicalAliases[column] ?? [])]);
    if (value != null) {
      record[column] = value;
    }
  }

  return {
    ...record,
    raw,
  };
}

const canonicalAliases: Partial<Record<CheckbookField, readonly string[]>> = {
  prime_contract_id: ["contract_id"],
  prime_contract_version: ["version"],
  prime_contract_purpose: ["purpose"],
  prime_contract_original_amount: ["original_amount"],
  prime_contract_current_amount: ["current_amount"],
  prime_vendor_spent_to_date: ["spent_to_date"],
  prime_contract_start_date: ["start_date"],
  prime_contract_end_date: ["end_date"],
  prime_contracting_agency: ["agency", "other_government_entities"],
  prime_contract_type: ["contract_type"],
  prime_contract_award_method: ["award_method"],
  prime_contract_expense_category: ["expense_category"],
  prime_contract_industry: ["industry", "contract_industry"],
  prime_woman_owned_business: ["woman_owned_business"],
  prime_emerging_business: ["emerging_business"],
  mocs_registered: ["registration_date"],
};

function firstPrimitiveValue(node: Record<string, unknown>, keys: readonly string[]) {
  for (const key of keys) {
    const value = primitiveToString(node[key]);
    if (value != null) {
      return value;
    }
  }
  return null;
}

function collectValuesForKey(value: unknown, key: string): string[] {
  if (Array.isArray(value)) {
    return value.flatMap((item) => collectValuesForKey(item, key));
  }

  if (!isPlainObject(value)) {
    return [];
  }

  const direct = primitiveToString(value[key]);
  return [
    ...(direct ? [direct] : []),
    ...Object.entries(value)
      .filter(([nestedKey]) => nestedKey !== key)
      .flatMap(([, nestedValue]) => collectValuesForKey(nestedValue, key)),
  ];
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
