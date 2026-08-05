import { z } from "zod";
import type { RadarInput } from "@/lib/radar/types";

export const CITY_RECORD_DATASET_ID = "dg92-zbpx";
export const CITY_RECORD_CURRENT_SOLICITATIONS_VIEW_ID = "3khw-qi8f";
export const CITY_RECORD_DATASET_URL = `https://data.cityofnewyork.us/d/${CITY_RECORD_DATASET_ID}`;
export const CITY_RECORD_API_BASE = "https://data.cityofnewyork.us/resource";

const cityRecordRowSchema = z
  .object({
    request_id: z.union([z.string(), z.number()]),
    start_date: z.string().optional(),
    end_date: z.string().optional(),
    agency_name: z.string().optional(),
    type_of_notice_description: z.string().optional(),
    category_description: z.string().optional(),
    short_title: z.string().optional(),
    selection_method_description: z.string().optional(),
    section_name: z.string().optional(),
    pin: z.string().optional(),
    due_date: z.string().optional(),
    contact_name: z.string().optional(),
    contact_phone: z.string().optional(),
    email: z.string().optional(),
    contract_amount: z.union([z.string(), z.number()]).optional(),
    additional_description_1: z.string().optional(),
    additional_description_2: z.string().optional(),
    additional_description_3: z.string().optional(),
    other_info_1: z.string().optional(),
    other_info_2: z.string().optional(),
    other_info_3: z.string().optional(),
    vendor_name: z.string().optional(),
    printout_1: z.string().optional(),
    document_links: z
      .union([
        z.string(),
        z.object({ url: z.string(), description: z.string().optional() }),
      ])
      .optional(),
  })
  .passthrough();

export type CityRecordRow = z.infer<typeof cityRecordRowSchema>;

const selectedFields = [
  "request_id",
  "start_date",
  "end_date",
  "agency_name",
  "type_of_notice_description",
  "category_description",
  "short_title",
  "selection_method_description",
  "section_name",
  "pin",
  "due_date",
  "contact_name",
  "contact_phone",
  "email",
  "contract_amount",
  "additional_description_1",
  "additional_description_2",
  "additional_description_3",
  "other_info_1",
  "other_info_2",
  "other_info_3",
  "vendor_name",
  "printout_1",
  "document_links",
].join(",");

export type CityRecordQuery = {
  datasetId: string;
  where: string;
  order?: string | undefined;
  limit?: number | undefined;
};

export function buildCityRecordQueryUrl(query: CityRecordQuery) {
  const url = new URL(`${CITY_RECORD_API_BASE}/${query.datasetId}.json`);
  url.searchParams.set("$select", selectedFields);
  url.searchParams.set("$where", query.where);
  url.searchParams.set("$order", query.order ?? "start_date DESC");
  url.searchParams.set("$limit", String(query.limit ?? 10_000));
  return url;
}

export function buildCurrentSolicitationsQuery(asOf = new Date()) {
  const today = dateOnly(asOf);
  const recentCutoff = dateOnly(addDays(asOf, -730));
  const horizon = dateOnly(addDays(asOf, 540));

  return buildCityRecordQueryUrl({
    datasetId: CITY_RECORD_CURRENT_SOLICITATIONS_VIEW_ID,
    where: `start_date >= '${recentCutoff}T00:00:00.000' AND due_date >= '${today}T00:00:00.000' AND due_date <= '${horizon}T23:59:59.999'`,
    order: "due_date ASC",
    limit: 5_000,
  });
}

export function buildRecentAwardsQuery(asOf = new Date()) {
  const recentCutoff = dateOnly(addDays(asOf, -550));

  return buildCityRecordQueryUrl({
    datasetId: CITY_RECORD_DATASET_ID,
    where: `section_name='Procurement' AND type_of_notice_description in ('Award','Intent to Award') AND start_date >= '${recentCutoff}T00:00:00.000'`,
    order: "start_date DESC",
    limit: 10_000,
  });
}

export async function fetchCityRecordRadarInputs(asOf = new Date()) {
  const [solicitations, awards] = await Promise.all([
    fetchCityRecordRows(buildCurrentSolicitationsQuery(asOf)),
    fetchCityRecordRows(buildRecentAwardsQuery(asOf)),
  ]);

  return {
    fetchedAt: new Date().toISOString(),
    solicitations: solicitations.map(toRadarInput),
    awards: awards.map(toRadarInput),
  };
}

export async function fetchCityRecordRows(url: URL): Promise<CityRecordRow[]> {
  const headers = new Headers({ Accept: "application/json" });
  const appToken = process.env["NYC_OPEN_DATA_APP_TOKEN"]?.trim();
  if (appToken) headers.set("X-App-Token", appToken);

  const response = await fetch(url, {
    headers,
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) {
    throw new Error(`NYC Open Data returned ${response.status} for ${url.pathname}.`);
  }

  const payload: unknown = await response.json();
  const result = z.array(cityRecordRowSchema).safeParse(payload);
  if (!result.success) {
    throw new Error(`NYC Open Data response did not match the City Record schema: ${result.error.message}`);
  }
  return result.data;
}

export function toRadarInput(row: CityRecordRow): RadarInput {
  const requestId = String(row.request_id);
  const noticeType = cleanText(row.type_of_notice_description) || "Solicitation";
  const isAward = noticeType.toLowerCase().includes("award");
  const summaryParts = [
    row.additional_description_1,
    row.additional_description_2,
    row.additional_description_3,
    row.other_info_1,
    row.other_info_2,
    row.other_info_3,
  ]
    .map((value) => htmlToText(value))
    .filter(Boolean);
  const summary = truncate(summaryParts.join(" ") || htmlToText(row.printout_1) || cleanText(row.short_title), 4_000);
  const contactName = nullableText(row.contact_name);
  const contactEmail = nullableText(row.email);
  const contactPhone = nullableText(row.contact_phone);
  const hasContact = Boolean(contactName || contactEmail || contactPhone);

  return {
    id: `city-record-${requestId}`,
    source: "nyc_city_record",
    sourceRecordId: requestId,
    sourceUrl: `${CITY_RECORD_API_BASE}/${CITY_RECORD_DATASET_ID}.json?request_id=${encodeURIComponent(requestId)}`,
    kind: isAward ? "award" : "solicitation",
    status: isAward ? "awarded" : "open",
    title: cleanText(row.short_title) || `City Record notice ${requestId}`,
    agency: cleanText(row.agency_name) || "Unknown NYC agency",
    summary,
    category: nullableText(row.category_description),
    program: null,
    procurementMethod: nullableText(row.selection_method_description),
    pin: nullableText(row.pin),
    publishedAt: nullableText(row.start_date),
    dueAt: isAward ? null : nullableText(row.due_date),
    anticipatedStartAt: null,
    anticipatedEndAt: null,
    amount: parseAmount(row.contract_amount),
    incumbentVendor: isAward ? nullableText(row.vendor_name) : null,
    contact: hasContact
      ? {
          name: contactName,
          email: contactEmail,
          phone: contactPhone,
          provenance: "official_notice",
        }
      : null,
    documentUrls: parseDocumentUrls(row.document_links),
  };
}

function htmlToText(value: string | undefined) {
  if (!value) return "";
  return cleanText(
    value
      .replace(/<br\s*\/?\s*>/gi, " ")
      .replace(/<\/p>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;|&#160;/gi, " ")
      .replace(/&amp;/gi, "&")
      .replace(/&quot;|&#34;/gi, '"')
      .replace(/&#39;|&apos;/gi, "'")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code))),
  );
}

function cleanText(value: string | undefined | null) {
  return (value ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function nullableText(value: string | undefined | null) {
  const cleaned = cleanText(value);
  return cleaned || null;
}

function parseAmount(value: string | number | undefined) {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (!value) return null;
  const parsed = Number(value.replace(/[$,\s]/g, ""));
  return Number.isFinite(parsed) ? parsed : null;
}

function parseDocumentUrls(value: CityRecordRow["document_links"]) {
  const raw = typeof value === "string" ? value : value?.url;
  if (!raw) return [];
  return raw
    .replaceAll("&amp;", "&")
    .split(/,(?=https?:\/\/)/)
    .map((url) => url.trim())
    .filter((url) => url.startsWith("https://") || url.startsWith("http://"));
}

function truncate(value: string, length: number) {
  return value.length <= length ? value : `${value.slice(0, length - 3).trimEnd()}...`;
}

function dateOnly(value: Date) {
  return value.toISOString().slice(0, 10);
}

function addDays(value: Date, days: number) {
  return new Date(value.getTime() + days * 86_400_000);
}
