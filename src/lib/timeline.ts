export type Tone = 'leave' | 'sick' | 'full' | 'half' | 'ssp' | 'neutral';
export interface Segment { from: string; to: string; label: string; tone: Tone }

const DAY = 86_400_000;
const day = (d: string) => Date.parse(`${d}T00:00:00Z`);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Returns a function mapping an ISO date to an x position in 0..width-1 across from..to inclusive. */
export function layout(from: string, to: string, width: number): (date: string) => number {
  const start = day(from);
  const days = Math.round((day(to) - start) / DAY);
  if (!(days > 0)) throw new Error(`Timeline "to" (${to}) must be after "from" (${from})`);
  return (date) => Math.round(((day(date) - start) / DAY) * ((width - 1) / days));
}

/** First day of each month that falls inside from..to. When the range runs
 *  into another year, January is labelled with its year ("2027") instead. */
export function monthTicks(from: string, to: string): { date: string; label: string }[] {
  const ticks: { date: string; label: string }[] = [];
  const end = day(to);
  const s = new Date(day(from));
  const years = s.getUTCFullYear() !== new Date(end).getUTCFullYear();
  let y = s.getUTCFullYear();
  let m = s.getUTCDate() === 1 ? s.getUTCMonth() : s.getUTCMonth() + 1;
  for (;; m++) {
    if (m > 11) { m = 0; y++; }
    const t = Date.UTC(y, m, 1);
    if (t > end) break;
    ticks.push({ date: new Date(t).toISOString().slice(0, 10), label: years && m === 0 ? String(y) : MONTHS[m] });
  }
  return ticks;
}

export function checkSegment(s: Segment): void {
  if (day(s.to) < day(s.from)) throw new Error(`Timeline segment "${s.label}" ends before it starts (${s.from} to ${s.to})`);
}
