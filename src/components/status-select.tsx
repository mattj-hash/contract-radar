"use client";

import { useState, useTransition } from "react";
import { updateOpportunityStatusAction } from "@/app/actions";
import { OPPORTUNITY_STATUSES, type OpportunityStatus } from "@/lib/database.types";

export function StatusSelect({
  opportunityId,
  status,
  writable,
}: {
  opportunityId: string;
  status: OpportunityStatus;
  writable: boolean;
}) {
  const [current, setCurrent] = useState(status);
  const [isPending, startTransition] = useTransition();

  return (
    <select
      value={current}
      disabled={isPending || !writable}
      title={writable ? "Update opportunity status" : "Status updates are disabled in snapshot mode"}
      className="h-8 rounded-md border border-border bg-white px-2 text-xs"
      aria-label="Opportunity status"
      onChange={(event) => {
        const next = event.target.value as OpportunityStatus;
        setCurrent(next);
        startTransition(async () => {
          const result = await updateOpportunityStatusAction(opportunityId, next);
          if (!result.ok) {
            setCurrent(status);
          }
        });
      }}
    >
      {OPPORTUNITY_STATUSES.map((item) => (
        <option key={item} value={item}>
          {item.replaceAll("_", " ")}
        </option>
      ))}
    </select>
  );
}
