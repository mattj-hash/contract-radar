import type { RadarLane, RadarOpportunity, RadarPriority, RadarSource } from "@/lib/radar/types";

export const laneLabels: Record<RadarLane, string> = {
  bid_now: "Bid now",
  partner_path: "Prime partner path",
  capture_ahead: "Capture ahead",
  market_watch: "Market watch",
  adjacent: "Adjacent scope",
};

export const laneDescriptions: Record<RadarLane, string> = {
  bid_now: "Open, direct food-service or grocery operating opportunities.",
  partner_path: "Shelter and residential programs where a meal-service partnership may fit.",
  capture_ahead: "Official procurement forecasts worth preparing before release.",
  market_watch: "Recent food awards and incumbents that reveal the market and rebid cycle.",
  adjacent: "Kitchen, cafeteria, or facilities work that needs qualification before pursuit.",
};

export const sourceLabels: Record<RadarSource, string> = {
  nyc_city_record: "NYC City Record",
  passport_public: "PASSPort Public",
  mocs_procurement_plan: "MOCS plan",
};

export function formatRadarDate(value: string | null | undefined) {
  if (!value) return "Not published";
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return "Not published";
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12));
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "America/New_York",
  }).format(date);
}

export function formatRadarAmount(value: number | null | undefined) {
  if (value == null) return "Not published";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatRadarCount(value: number) {
  return new Intl.NumberFormat("en-US").format(value);
}

export function deadlineLabel(opportunity: RadarOpportunity) {
  if (opportunity.status === "released_no_deadline") return "Deadline in PASSPort";
  if (opportunity.lane === "capture_ahead") return `Starts ${formatRadarDate(opportunity.anticipatedStartAt)}`;
  if (opportunity.daysUntilDue == null) return formatRadarDate(opportunity.dueAt);
  if (opportunity.daysUntilDue < 0) return "Response period closed";
  if (opportunity.daysUntilDue === 0) return "Due today";
  if (opportunity.daysUntilDue === 1) return "1 day left";
  return `${formatRadarCount(opportunity.daysUntilDue)} days left`;
}

export function priorityTone(priority: RadarPriority): "danger" | "warning" | "accent" | "neutral" {
  if (priority === "critical") return "danger";
  if (priority === "high") return "warning";
  if (priority === "medium") return "accent";
  return "neutral";
}

export function laneTone(lane: RadarLane): "good" | "warning" | "accent" | "neutral" {
  if (lane === "bid_now") return "good";
  if (lane === "partner_path") return "accent";
  if (lane === "capture_ahead") return "warning";
  return "neutral";
}

export function compactText(value: string, limit = 180) {
  return value.length <= limit ? value : `${value.slice(0, limit - 1).trimEnd()}...`;
}
