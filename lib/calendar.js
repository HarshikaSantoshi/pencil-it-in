/** Calendar maths, in UTC so a server's time zone never shifts a day. */

export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const DAYS_MON = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const DAYS_SUN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export const dim = (year, m) => new Date(Date.UTC(year, m + 1, 0)).getUTCDate(); // m: 0-11
export const dow = (year, m, d) => new Date(Date.UTC(year, m, d)).getUTCDay(); // 0 = Sunday

/** Column (0-6) of a weekday, for weeks starting on Monday or Sunday. */
export const col = (weekday, weekStart) => (weekStart === "sun" ? weekday : (weekday + 6) % 7);

/** Rows of a month grid: arrays of 7 day numbers (0 = outside the month). */
export function monthGrid(year, m, weekStart) {
  const first = col(dow(year, m, 1), weekStart);
  const n = dim(year, m);
  const cells = [...Array(first).fill(0), ...Array.from({ length: n }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(0);
  const rows = [];
  for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7));
  return rows;
}

const addDays = (d, n) => new Date(d.getTime() + n * 86400000);
export const key = (d) => d.toISOString().slice(0, 10);

/**
 * The year's weeks. A week belongs to the month its Thursday falls in, so the
 * week of Jan 1 can start in late December, and every day of the year is on
 * exactly one weekly page.
 */
export function weeks(year, weekStart) {
  let d = new Date(Date.UTC(year, 0, 1));
  while (col(d.getUTCDay(), weekStart) !== 0) d = addDays(d, -1);
  const out = [];
  let n = 1;
  while (d.getUTCFullYear() <= year) {
    const days = Array.from({ length: 7 }, (_, i) => addDays(d, i));
    if (days.some((x) => x.getUTCFullYear() === year)) {
      const thursday = days.find((x) => x.getUTCDay() === 4);
      const month = thursday.getUTCFullYear() < year ? 0 : thursday.getUTCFullYear() > year ? 11 : thursday.getUTCMonth();
      out.push({ n: n++, days, month, id: `w-${key(days[0])}` });
    }
    d = addDays(d, 7);
  }
  return out;
}

export function rangeLabel(days) {
  const a = days[0];
  const b = days[6];
  const ma = MONTHS[a.getUTCMonth()].slice(0, 3);
  const mb = MONTHS[b.getUTCMonth()].slice(0, 3);
  return ma === mb ? `${ma} ${a.getUTCDate()} – ${b.getUTCDate()}` : `${ma} ${a.getUTCDate()} – ${mb} ${b.getUTCDate()}`;
}
