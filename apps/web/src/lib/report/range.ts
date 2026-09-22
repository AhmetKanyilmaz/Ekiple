import { ApiProblem } from "@/lib/api/problem";

export function validateReportRange(from: string, to: string) {
  const start = new Date(`${from}T00:00:00Z`);
  const end = new Date(`${to}T00:00:00Z`);
  if (
    Number.isNaN(start.getTime()) ||
    Number.isNaN(end.getTime()) ||
    end < start
  ) {
    throw new ApiProblem("INVALID_REQUEST", 400);
  }
  const maximumEnd = new Date(start);
  maximumEnd.setUTCFullYear(maximumEnd.getUTCFullYear() + 1);
  if (end >= maximumEnd)
    throw new ApiProblem("INVALID_REQUEST", 400, { maximumRangeMonths: 12 });
  return { start, end };
}

export function istanbulDayBounds(from: string, to: string) {
  const nextDay = new Date(`${to}T00:00:00Z`);
  nextDay.setUTCDate(nextDay.getUTCDate() + 1);
  return {
    fromTimestamp: `${from}T00:00:00+03:00`,
    toTimestampExclusive: `${nextDay.toISOString().slice(0, 10)}T00:00:00+03:00`,
  };
}
