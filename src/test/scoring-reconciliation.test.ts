import { describe, expect, it } from "vitest";
import {
  opportunityReconciliationAction,
  visitAllPages,
} from "@/lib/agents/scoring-reconciliation";

describe("scoring reconciliation", () => {
  it("visits every scoring page instead of stopping at the first page", async () => {
    const rows = ["a", "b", "c", "d", "e"];
    const visited: string[] = [];

    const result = await visitAllPages(
      2,
      async (from, to) => rows.slice(from, to + 1),
      async (page) => {
        visited.push(...page);
      },
    );

    expect(visited).toEqual(rows);
    expect(result).toEqual({ rowsVisited: 5, pagesVisited: 3 });
  });

  it("deletes an existing opportunity when current rules classify the contract as Ignore", () => {
    expect(opportunityReconciliationAction({ opportunityType: "Ignore" })).toBe("delete");
    expect(opportunityReconciliationAction({ opportunityType: "Direct Food Contract" })).toBe("upsert");
  });
});
