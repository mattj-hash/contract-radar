import { describe, expect, it } from "vitest";
import {
  buildContractsRequestXml,
  isIncapsulaThrottle,
  parseCheckbookApiError,
  parseCheckbookAmount,
  parseCheckbookDate,
  parseContractsResponse,
} from "@/lib/checkbook/client";

describe("Checkbook NYC contracts client", () => {
  it("builds the required XML request shape with records_from", () => {
    const xml = buildContractsRequestXml({
      status: "registered",
      category: "expense",
      records_from: 1,
      max_records: 1000,
      fiscal_year: "2026",
      contract_includes_sub_vendors: true,
      end_date_range: { from: "2026-01-01", to: "2026-12-31" },
    });

    expect(xml).toContain("<type_of_data>Contracts</type_of_data>");
    expect(xml).toContain("<records_from>1</records_from>");
    expect(xml).not.toContain("<record_from>");
    expect(xml).toContain("<max_records>1000</max_records>");
    expect(xml).toContain("<name>status</name>");
    expect(xml).toContain("<value>registered</value>");
    expect(xml).toContain("<name>fiscal_year</name>");
    expect(xml).not.toContain("<name>year</name>");
    expect(xml).toContain("<name>end_date</name>");
    expect(xml).toContain("<start>2026-01-01</start>");
    expect(xml).toContain("<end>2026-12-31</end>");
    expect(xml).not.toContain("<name>prime_contract_end_date</name>");
    expect(xml).not.toContain("<from>");
    expect(xml).not.toContain("<to>");
    expect(xml).toContain("<name>contract_includes_sub_vendors</name>");
    expect(xml).toContain("<value>2</value>");
    expect(xml).toContain("<column>prime_contract_id</column>");
    expect(xml).toContain("<column>sub_contract_reference_id</column>");
    expect(xml).toContain("<column>sub_contract_registration_date</column>");
    expect(xml).toContain("<column>year</column>");
  });

  it("uses Checkbook's documented criteria names for contract and range filters", () => {
    const xml = buildContractsRequestXml({
      status: "pending",
      category: "expense",
      contract_id: "CT-123",
      start_date_range: { from: "2025-01-01", to: "2025-12-31" },
      current_amount_range: { from: "1000000", to: "5000000" },
      contract_includes_sub_vendors: false,
    });

    expect(xml).toContain("<name>contract_id</name>");
    expect(xml).not.toContain("<name>prime_contract_id</name>");
    expect(xml).toContain("<name>start_date</name>");
    expect(xml).toContain("<name>current_amount</name>");
    expect(xml).toContain("<value>1</value>");
  });

  it("recognizes only Incapsula 403 pages as retryable WAF throttles", () => {
    expect(isIncapsulaThrottle(403, "Request unsuccessful. Incapsula incident ID: 123")).toBe(true);
    expect(isIncapsulaThrottle(403, '<iframe src="/_Incapsula_Resource">')).toBe(true);
    expect(isIncapsulaThrottle(403, "Forbidden")).toBe(false);
    expect(isIncapsulaThrottle(500, "Incapsula")).toBe(false);
  });

  it("parses tolerant XML records with missing fields and entities", () => {
    const xml = `<response>
      <result_records>
        <record>
          <prime_contract_id>CT-1</prime_contract_id>
          <prime_vendor>Meals &amp; More Inc.</prime_vendor>
          <prime_contract_purpose>Prepared meals &amp; nutrition</prime_contract_purpose>
          <prime_contract_current_amount>$1,250,000</prime_contract_current_amount>
          <prime_contract_end_date>2026-10-31</prime_contract_end_date>
          <year>2026</year>
        </record>
        <record>
          <prime_contract_id>CT-2</prime_contract_id>
          <prime_vendor></prime_vendor>
        </record>
      </result_records>
    </response>`;

    const records = parseContractsResponse(xml);

    expect(records).toHaveLength(2);
    expect(records[0]?.prime_vendor).toBe("Meals & More Inc.");
    expect(records[0]?.prime_contract_purpose).toBe("Prepared meals & nutrition");
    expect(records[1]?.prime_vendor).toBeUndefined();
  });

  it("normalizes pending response fields and preserves the raw source record", () => {
    const xml = `<response>
      <status><result>success</result></status>
      <result_records>
        <contract_transactions>
          <transaction>
            <contract_id>PENDING-1</contract_id>
            <prime_vendor>Pending Meals LLC</prime_vendor>
            <purpose>Emergency feeding services</purpose>
            <agency>Department of Homeless Services</agency>
            <version>3</version>
            <current_amount>$2,000,000</current_amount>
            <start_date>2026-01-01</start_date>
            <end_date>2027-01-01</end_date>
            <received_date>2026-07-15</received_date>
            <industry>Human Services</industry>
            <pin>07126PENDING</pin>
          </transaction>
        </contract_transactions>
      </result_records>
    </response>`;

    const [record] = parseContractsResponse(xml);

    expect(record?.prime_contract_id).toBe("PENDING-1");
    expect(record?.prime_contract_purpose).toBe("Emergency feeding services");
    expect(record?.prime_contracting_agency).toBe("Department of Homeless Services");
    expect(record?.prime_contract_version).toBe("3");
    expect(record?.prime_contract_current_amount).toBe("$2,000,000");
    expect(record?.prime_contract_industry).toBe("Human Services");
    expect(record?.received_date).toBe("2026-07-15");
    expect(record?.raw["pin"]).toBe("07126PENDING");
    expect(record?.raw["contract_id"]).toBe("PENDING-1");
  });

  it("requests the documented flat response columns for pending contracts", () => {
    const xml = buildContractsRequestXml({ status: "pending", category: "expense" });

    expect(xml).toContain("<column>contract_id</column>");
    expect(xml).toContain("<column>purpose</column>");
    expect(xml).toContain("<column>received_date</column>");
    expect(xml).not.toContain("<column>prime_contract_id</column>");
    expect(xml).not.toContain("<column>sub_vendor</column>");
  });

  it("surfaces API-level XML errors returned with a successful HTTP status", () => {
    const xml = `<response><status><result>error</result><messages><message><code>1001</code><description>Invalid response column</description></message></messages></status></response>`;

    expect(parseCheckbookApiError(xml)).toBe("Invalid response column");
    expect(parseCheckbookApiError("<response><status><result>success</result></status></response>")).toBeNull();
  });

  it("keeps the legacy column fallback explicit and narrowly scoped", () => {
    const xml = buildContractsRequestXml(
      { status: "registered", category: "expense" },
      { legacyColumnCompatibility: true },
    );

    expect(xml).not.toContain("<column>sub_contract_registration_date</column>");
    expect(xml).not.toContain("<column>year</column>");
    expect(xml).toContain("<column>sub_contract_reference_id</column>");
    expect(xml).toContain("<column>prime_contract_end_date</column>");
  });

  it("normalizes Checkbook amount and date edge cases", () => {
    expect(parseCheckbookAmount("$1,250,000")).toBe(1250000);
    expect(parseCheckbookAmount("not a number")).toBeNull();
    expect(parseCheckbookDate("2026-10-31")).toBe("2026-10-31");
    expect(parseCheckbookDate("")).toBeNull();
  });
});
