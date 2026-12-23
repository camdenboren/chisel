// SPDX-FileCopyrightText: Camden Boren
// SPDX-License-Identifier: GPL-3.0-or-later

export function toDateInputValue(iso: string | null | undefined): string {
  const parsed = iso ? new Date(iso) : new Date();
  const d = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

const WEEKDAY_INDEX: Record<string, number> = {
  monday: 0,
  tuesday: 1,
  wednesday: 2,
  thursday: 3,
  friday: 4,
  saturday: 5,
  sunday: 6,
};

function localDate(iso: string | null | undefined): Date {
  const parsed = iso ? new Date(iso) : new Date();
  const d = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12, 0, 0);
}

// A program always starts at the beginning of a week (Monday). A selected
// start date in the middle of a week rolls forward to the next Monday.
export function programWeekStart(iso: string | null | undefined): Date {
  const d = localDate(iso);
  const daysUntilMonday = (8 - d.getDay()) % 7;
  d.setDate(d.getDate() + daysUntilMonday);
  return d;
}

export function programWorkoutDate(
  iso: string | null | undefined,
  weekIdx: number,
  dayName: string,
  fallbackDayIdx = 0,
): Date {
  const d = programWeekStart(iso);
  const weekday = WEEKDAY_INDEX[dayName.trim().toLowerCase()] ?? fallbackDayIdx;
  d.setDate(d.getDate() + weekIdx * 7 + weekday);
  return d;
}

export function fromDateInputValue(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return new Date().toISOString();
  const date = new Date(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
    12,
    0,
    0,
  );
  if (Number.isNaN(date.getTime())) return new Date().toISOString();
  return date.toISOString();
}
