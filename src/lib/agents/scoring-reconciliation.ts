import type { ScoreResult } from "@/lib/agents/scoring";

export type PageVisitResult = {
  rowsVisited: number;
  pagesVisited: number;
};

export async function visitAllPages<T>(
  pageSize: number,
  fetchPage: (from: number, to: number) => Promise<T[]>,
  visitPage: (rows: T[]) => Promise<void>,
): Promise<PageVisitResult> {
  let rowsVisited = 0;
  let pagesVisited = 0;
  let from = 0;

  while (true) {
    const rows = await fetchPage(from, from + pageSize - 1);
    if (rows.length === 0) {
      return { rowsVisited, pagesVisited };
    }

    await visitPage(rows);
    rowsVisited += rows.length;
    pagesVisited += 1;
    if (rows.length < pageSize) {
      return { rowsVisited, pagesVisited };
    }
    from += pageSize;
  }
}

export function opportunityReconciliationAction(
  score: Pick<ScoreResult, "opportunityType">,
): "delete" | "upsert" {
  return score.opportunityType === "Ignore" ? "delete" : "upsert";
}
