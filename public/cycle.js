// All the date and cycle math lives here. The page and the tests both use it.

const oneDay = 86400000;
const pad = (n) => String(n).padStart(2, "0");

// Days are kept as text, like "2026-01-31", so time zones cannot shift them
export const toNumber = (day) => Date.parse(`${day}T00:00:00Z`) / oneDay;
export const toDay = (number) => new Date(number * oneDay).toISOString().slice(0, 10);
export const addDays = (day, count) => toDay(toNumber(day) + count);
export const daysBetween = (from, to) => toNumber(to) - toNumber(from);
export const localToday = (now = new Date()) =>
  `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

export function isDay(day) {
  return typeof day === "string" && /^20\d\d-\d\d-\d\d$/.test(day)
    && !Number.isNaN(Date.parse(`${day}T00:00:00Z`)) && toDay(toNumber(day)) === day;
}

// Find the first and last day of each period. Spotting alone does not count.
// A gap of one or two days is still the same period.
export function findPeriods(entries) {
  const periods = [];
  const days = entries.filter((entry) => entry.flow >= 2).map((entry) => entry.day).sort();
  for (const day of days) {
    const last = periods.at(-1);
    if (last && daysBetween(last.end, day) <= 3) last.end = day;
    else periods.push({ start: day, end: day });
  }
  return periods;
}

const average = (list) => list.reduce((sum, n) => sum + n, 0) / list.length;

// Work out where someone is in their cycle and guess what comes next
export function readCycle(entries, settings, today) {
  const periods = findPeriods(entries.filter((entry) => entry.day <= today));
  const starts = periods.map((period) => period.start);

  // Use the start date from settings unless a logged period already covers it
  const typed = settings.lastStart;
  if (typed && typed <= today && !starts.some((day) => Math.abs(daysBetween(day, typed)) <= 10)) {
    starts.push(typed);
    starts.sort();
  }

  // Very short or long gaps usually mean a missed log, so leave them out
  const lengths = starts.slice(1)
    .map((day, i) => ({ start: starts[i], days: daysBetween(starts[i], day) }))
    .filter((cycle) => cycle.days >= 15 && cycle.days <= 60);
  const recent = lengths.slice(-6).map((cycle) => cycle.days);
  const length = recent.length ? Math.round(average(recent)) : settings.cycleLength;

  // The less steady the cycle, the wider the range of dates
  let spread = 3;
  if (recent.length >= 2) {
    const mean = average(recent);
    const deviation = Math.sqrt(average(recent.map((n) => (n - mean) ** 2)));
    spread = Math.min(7, Math.max(2, Math.ceil(deviation)));
  }

  const result = { periods, starts, lengths, length, spread, start: starts.at(-1) ?? null };
  if (!result.start) return { ...result, day: null, phase: "sprout", next: null };

  const day = daysBetween(result.start, today) + 1;
  const next = addDays(result.start, length);
  const flowToday = entries.some((entry) => entry.day === today && entry.flow >= 2);
  return {
    ...result,
    day,
    phase: flowToday ? "rest" : phaseFor(day, length, settings.periodLength),
    next: { early: addDays(next, -spread), likely: next, late: addDays(next, spread) },
    daysAway: daysBetween(today, next),
    isLate: today > addDays(next, spread),
  };
}

// Ovulation is usually about 14 days before the next period
export function phaseFor(day, length, periodLength) {
  const middle = Math.max(length - 14, periodLength + 2);
  if (day <= periodLength) return "rest";
  if (day < middle - 2) return "sprout";
  if (day <= middle + 2) return "bloom";
  return "shed";
}

// Look for symptoms that showed up around this cycle day in at least two past cycles
export function findPatterns(entries, cycle) {
  if (!cycle.day) return [];
  const seen = new Map();
  for (const entry of entries) {
    const start = cycle.starts.findLast((day) => day <= entry.day);
    if (!start || start === cycle.start) continue;
    const day = daysBetween(start, entry.day) + 1;
    if (Math.abs(day - cycle.day) > 1) continue;
    for (const id of entry.symptoms) seen.set(id, (seen.get(id) ?? new Set()).add(start));
  }
  return [...seen].filter(([, starts]) => starts.size >= 2)
    .sort((a, b) => b[1].size - a[1].size)
    .map(([id, starts]) => ({ id, cycles: starts.size }));
}
