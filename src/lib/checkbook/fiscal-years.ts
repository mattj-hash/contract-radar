const NYC_TIME_ZONE = "America/New_York";
const JULY = 7;

export function getCurrentNycFiscalYear(now: Date) {
  if (Number.isNaN(now.getTime())) {
    throw new Error("Cannot determine the NYC fiscal year from an invalid date.");
  }

  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: NYC_TIME_ZONE,
    year: "numeric",
    month: "numeric",
  }).formatToParts(now);
  const calendarYear = Number(parts.find((part) => part.type === "year")?.value);
  const calendarMonth = Number(parts.find((part) => part.type === "month")?.value);
  if (!Number.isInteger(calendarYear) || !Number.isInteger(calendarMonth)) {
    throw new Error("Cannot determine the NYC calendar date needed for fiscal-year options.");
  }

  return calendarMonth >= JULY ? calendarYear + 1 : calendarYear;
}

export function getNycFiscalYearOptions(now = new Date(), count = 6) {
  if (!Number.isInteger(count) || count < 1 || count > 20) {
    throw new Error(`Fiscal-year option count must be an integer from 1 to 20; received ${count}.`);
  }

  const currentFiscalYear = getCurrentNycFiscalYear(now);
  return Array.from({ length: count }, (_, index) => String(currentFiscalYear - index));
}
