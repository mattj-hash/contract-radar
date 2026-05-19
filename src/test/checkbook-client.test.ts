import { describe, expect, it } from "vitest";
import {
  buildContractsRequestXml,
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
    expect(xml).toContain("<column>prime_contract_id</column>");
    expect(xml).toContain("<column>sub_contract_reference_id</column>");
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

  it("normalizes Checkbook amount and date edge cases", () => {
    expect(parseCheckbookAmount("$1,250,000")).toBe(1250000);
    expect(parseCheckbookAmount("not a number")).toBeNull();
    expect(parseCheckbookDate("2026-10-31")).toBe("2026-10-31");
    expect(parseCheckbookDate("")).toBeNull();
  });
});
