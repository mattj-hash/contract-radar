import { z } from "zod";
import type { RangeParam } from "@/lib/checkbook/client";

const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "must use YYYY-MM-DD")
  .refine(isRealIsoDate, "must be a valid calendar date");

const optionalDateRangeSchema = z
  .object({
    from: isoDateSchema.optional(),
    to: isoDateSchema.optional(),
  })
  .refine((range) => !range.from || !range.to || range.from <= range.to, {
    message: "from must be on or before to",
  });

export function parseCheckbookEndDateRange(
  fromValue: string | undefined,
  toValue: string | undefined,
): RangeParam | undefined {
  const from = trimmedOrUndefined(fromValue);
  const to = trimmedOrUndefined(toValue);
  if (!from && !to) {
    return undefined;
  }

  const result = optionalDateRangeSchema.safeParse({
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
  });
  if (!result.success) {
    throw new Error(`Invalid Checkbook end-date range: ${z.prettifyError(result.error)}`);
  }
  return result.data;
}

export function formatCheckbookEndDateRange(range: RangeParam | undefined) {
  if (!range) {
    return "all end dates";
  }
  return `end dates ${range.from ?? "open"} to ${range.to ?? "open"}`;
}

function trimmedOrUndefined(value: string | undefined) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

function isRealIsoDate(value: string) {
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
