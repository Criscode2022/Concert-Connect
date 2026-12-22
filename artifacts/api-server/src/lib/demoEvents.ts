/**
 * The demo concerts (lib/db/seed/demo-concerts.sql) belong to this system account. An auth id is the
 * `sub` of a verified Neon Auth token, so nobody can sign in as it or create a demo concert by hand.
 */
export const DEMO_AUTH_ID = "system-conciergo-demo";

const DAY_MS = 24 * 60 * 60 * 1000;

/** The seed has one concert a week for eight weeks, so repeating every eight keeps them evenly spread. */
export const DEMO_CYCLE_MS = 56 * DAY_MS;

/**
 * A demo concert's date never goes stale: once it has started, it moves forward by whole cycles until it
 * is in the future again. Nothing is written; the stored date is only the starting point.
 */
export function nextDemoDate(stored: Date, now: Date): Date {
  const behind = now.getTime() - stored.getTime();
  if (behind < 0) return stored;
  const cycles = Math.floor(behind / DEMO_CYCLE_MS) + 1;
  return new Date(stored.getTime() + cycles * DEMO_CYCLE_MS);
}
