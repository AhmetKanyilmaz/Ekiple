type UpcomingShift = { planned_start_at: string };

export function filterUpcomingShifts<T extends UpcomingShift>(
  shifts: readonly T[],
  now: Date,
) {
  return shifts.filter(
    (shift) => new Date(shift.planned_start_at).getTime() >= now.getTime(),
  );
}
