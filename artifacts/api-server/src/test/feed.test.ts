import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEMO_CYCLE_MS, nextDemoDate } from "../lib/demoEvents";
import { addEvent, clearDatabase, daysFromNow, guest, seedDemoConcerts, signIn } from "./helpers";

beforeEach(clearDatabase);
afterEach(() => vi.useRealTimers());

const feed = async (query = "") => (await guest("get", `/events${query}`).expect(200)).body as any[];

describe("events feed", () => {
  it("lists upcoming concerts, soonest first, and leaves past ones out", async () => {
    const ana = await signIn("Ana");
    await addEvent(ana.id, daysFromNow(20), "Lejano");
    await addEvent(ana.id, daysFromNow(-1), "Pasado");
    await addEvent(ana.id, daysFromNow(2), "Cercano");
    expect((await feed()).map((e) => e.title)).toEqual(["Cercano", "Lejano"]);
  });

  it("keeps a past concert reachable, with its RSVPs and matches", async () => {
    const [ana, blas] = [await signIn("Ana"), await signIn("Blas")];
    const past = await addEvent(ana.id, daysFromNow(-30), "Pasado");
    for (const person of [ana, blas]) await person.call("post", `/events/${past.id}/attend`).expect(200);

    const res = await guest("get", `/events/${past.id}`).expect(200);
    expect(res.body).toMatchObject({ date: past.date.toISOString(), attendeesCount: 2, isDemo: false });
    expect((await ana.call("get", "/matches")).body).toHaveLength(1);
  });

  it("filters by genre", async () => {
    const ana = await signIn("Ana");
    await addEvent(ana.id, daysFromNow(2), "Uno", "Jazz");
    await addEvent(ana.id, daysFromNow(3), "Dos", "Rock");
    expect((await feed("?genre=Jazz")).map((e) => e.title)).toEqual(["Uno"]);
  });

  it("marks what the caller is attending, and nothing for a guest", async () => {
    const [ana, blas] = [await signIn("Ana"), await signIn("Blas")];
    const event = await addEvent(ana.id, daysFromNow(2));
    await ana.call("post", `/events/${event.id}/attend`);
    expect((await ana.call("get", "/events")).body[0]).toMatchObject({ isAttending: true, attendeesCount: 1 });
    expect((await blas.call("get", "/events")).body[0].isAttending).toBe(false);
    expect((await feed())[0].isAttending).toBe(false);
  });

  it("returns at most 50 concerts, the soonest ones", async () => {
    const ana = await signIn("Ana");
    for (let day = 60; day >= 1; day--) await addEvent(ana.id, daysFromNow(day), `Día ${day}`);
    const events = await feed();
    expect(events).toHaveLength(50);
    expect(events[0].title).toBe("Día 1");
    expect(events[49].title).toBe("Día 50");
  });
});

describe("demo concerts", () => {
  it("are eight labelled concerts in the future, and seeding again adds nothing", async () => {
    await seedDemoConcerts();
    await seedDemoConcerts();
    const events = await feed();
    expect(events).toHaveLength(8);
    expect(events.every((e) => e.isDemo && e.attendeesCount === 0)).toBe(true);
    expect(events.every((e) => Date.parse(e.date) > Date.now())).toBe(true);
  });

  it.each([30, 56, 400, 3650])("are all still upcoming %i days later", async (days) => {
    await seedDemoConcerts();
    vi.useFakeTimers({ toFake: ["Date"], now: daysFromNow(days) });
    const events = await feed();
    const dates = events.map((e) => Date.parse(e.date));
    expect(events).toHaveLength(8);
    expect(Math.min(...dates)).toBeGreaterThan(Date.now());
    expect(Math.max(...dates)).toBeLessThanOrEqual(Date.now() + DEMO_CYCLE_MS);
    expect(dates).toEqual([...dates].sort((a, b) => a - b));

    const detail = await guest("get", `/events/${events[0].id}`).expect(200);
    expect(detail.body.date).toBe(events[0].date);
  });

  it("count as upcoming in the stats, but their account does not count as a person", async () => {
    const ana = await signIn("Ana");
    await seedDemoConcerts();
    await addEvent(ana.id, daysFromNow(-1));
    const stats = (await ana.call("get", "/events/stats").expect(200)).body;
    expect(stats).toMatchObject({ totalEvents: 9, upcomingEvents: 8, totalUsers: 1 });
  });

  it("move on exactly when they start", () => {
    const start = new Date("2026-01-01T20:00:00Z");
    expect(nextDemoDate(start, new Date(start.getTime() - 1))).toEqual(start);
    expect(nextDemoDate(start, start)).toEqual(new Date(start.getTime() + DEMO_CYCLE_MS));
  });
});
