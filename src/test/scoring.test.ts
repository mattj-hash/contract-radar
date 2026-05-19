import { describe, expect, it } from "vitest";
import { classifyExpirationStage, scoreContract } from "@/lib/agents/scoring";

const today = new Date("2026-05-18T12:00:00Z");

describe("opportunity scoring", () => {
  it("classifies direct food contracts as high-probability opportunities", () => {
    const result = scoreContract(
      {
        source_contract_id: "CT-FOOD",
        prime_vendor_name: "Fresh City Meals",
        contracting_agency: "DEPARTMENT OF HOMELESS SERVICES",
        purpose: "Prepared meals and emergency feeding for shelter residents",
        expense_category: "Human Services",
        award_method: "Competitive RFP",
        contract_type: "Requirements",
        current_amount: 2_000_000,
        end_date: "2026-12-31",
        includes_subvendors: false,
        subcontracts: [],
      },
      today,
    );

    expect(result.opportunityType).toBe("Direct Food Contract");
    expect(result.fitScore).toBeGreaterThanOrEqual(80);
    expect(result.foodProbability).toBeGreaterThanOrEqual(80);
    expect(result.recommendedTargetRole).toBe("Procurement Lead or Contracting Officer");
  });

  it("detects known food subvendors and incumbent replacement watches", () => {
    const result = scoreContract(
      {
        source_contract_id: "CT-SUB",
        prime_vendor_name: "Safe Harbor",
        contracting_agency: "DEPARTMENT OF SOCIAL SERVICES",
        purpose: "Operate family shelter and residential support services",
        expense_category: "Human Services",
        award_method: "Renewal",
        contract_type: "Human Services",
        current_amount: 9_000_000,
        end_date: "2026-10-31",
        includes_subvendors: true,
        subcontracts: [
          {
            sub_vendor_name: "Borough Meal Partners",
            sub_contract_purpose: "Catering and prepared meals",
          },
        ],
      },
      today,
    );

    expect(result.opportunityType).toBe("Incumbent Replacement Watch");
    expect(result.evidence.subvendorSignal).toBe(true);
    expect(result.evidence.matchedFoodKeywords).toContain("catering");
  });

  it("classifies shelter contracts without visible food subvendors as likely hidden opportunities", () => {
    const result = scoreContract(
      {
        source_contract_id: "CT-HIDDEN",
        prime_vendor_name: "Queens Shelter Operator",
        contracting_agency: "DEPARTMENT OF HOMELESS SERVICES",
        purpose: "Emergency family shelter operations and residential case management",
        expense_category: "Human Services",
        award_method: "Competitive Sealed Proposals",
        contract_type: "Human Services",
        current_amount: 7_000_000,
        end_date: "2026-12-15",
        includes_subvendors: false,
        subcontracts: [],
      },
      today,
    );

    expect(result.opportunityType).toBe("Likely Food Subcontract");
    expect(result.evidence.inferences.join(" ")).toContain("no visible food subvendor");
  });

  it("ignores unrelated construction contracts", () => {
    const result = scoreContract(
      {
        source_contract_id: "CT-ROAD",
        prime_vendor_name: "Bridge Repair",
        contracting_agency: "DEPARTMENT OF TRANSPORTATION",
        purpose: "Bridge reconstruction and structural steel repair",
        expense_category: "Construction",
        award_method: "Low Bid",
        contract_type: "Construction",
        current_amount: 12_000_000,
        end_date: "2028-01-01",
        includes_subvendors: false,
        subcontracts: [],
      },
      today,
    );

    expect(result.opportunityType).toBe("Ignore");
    expect(result.foodProbability).toBeLessThan(20);
  });

  it("does not put stale expired contracts into active capture windows", () => {
    expect(classifyExpirationStage(-180)).toBe("expired_recently");
    expect(classifyExpirationStage(-181)).toBe("watch");
  });
});
