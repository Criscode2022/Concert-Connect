import { beforeEach, describe, expect, it } from "vitest";
import { addEvent, clearDatabase, daysFromNow, signIn } from "./helpers";

beforeEach(clearDatabase);

async function threePeopleAndAConcert() {
  const [ana, blas, cleo] = [await signIn("Ana"), await signIn("Blas"), await signIn("Cleo")];
  const event = await addEvent(ana.id, daysFromNow(7));
  return { ana, blas, cleo, event };
}

const pairs = (matches: { userId1: number; userId2: number }[]) => matches.map((m) => [m.userId1, m.userId2]);

describe("matching on RSVP", () => {
  it("matches nobody while one person is going", async () => {
    const { ana, event } = await threePeopleAndAConcert();
    const res = await ana.call("post", `/events/${event.id}/attend`).expect(200);
    expect(res.body).toMatchObject({ attendeesCount: 1, isAttending: true });
    expect((await ana.call("get", "/matches")).body).toEqual([]);
  });

  it("matches a new attendee with everyone already going, and each side sees the other", async () => {
    const { ana, blas, cleo, event } = await threePeopleAndAConcert();
    // Highest id first, so the pair has to be reordered before it is stored.
    for (const person of [cleo, ana, blas]) await person.call("post", `/events/${event.id}/attend`).expect(200);

    const anas = (await ana.call("get", "/matches")).body;
    expect(anas.map((m: any) => m.otherUser.name).sort()).toEqual(["Blas", "Cleo"]);
    expect(pairs(anas)).toEqual(expect.arrayContaining([[ana.id, blas.id], [ana.id, cleo.id]]));
    expect((await cleo.call("get", "/matches")).body).toHaveLength(2);
    expect(anas[0].event).toMatchObject({ id: event.id, attendeesCount: 3, isAttending: true });
  });

  it("does not duplicate an RSVP or a match when the request is repeated", async () => {
    const { ana, blas, event } = await threePeopleAndAConcert();
    for (const person of [ana, blas, ana, blas]) await person.call("post", `/events/${event.id}/attend`).expect(200);

    const matches = (await ana.call("get", "/matches")).body;
    expect(matches).toHaveLength(1);
    expect(matches[0].event.attendeesCount).toBe(2);
  });

  it("does not match people who go to different concerts", async () => {
    const { ana, blas, event } = await threePeopleAndAConcert();
    const other = await addEvent(ana.id, daysFromNow(8), "Otro");
    await ana.call("post", `/events/${event.id}/attend`).expect(200);
    await blas.call("post", `/events/${other.id}/attend`).expect(200);
    expect((await ana.call("get", "/matches")).body).toEqual([]);
  });

  it("removes only that person's matches for that concert when they cancel", async () => {
    const { ana, blas, cleo, event } = await threePeopleAndAConcert();
    const other = await addEvent(ana.id, daysFromNow(8), "Otro");
    for (const person of [ana, blas, cleo]) await person.call("post", `/events/${event.id}/attend`);
    for (const person of [ana, blas]) await person.call("post", `/events/${other.id}/attend`);

    await blas.call("delete", `/events/${event.id}/attend`).expect(204);

    const blass = (await blas.call("get", "/matches")).body;
    expect(blass.map((m: any) => m.eventId)).toEqual([other.id]);
    const cleos = (await cleo.call("get", "/matches")).body;
    expect(cleos.map((m: any) => m.otherUser.name)).toEqual(["Ana"]);
  });

  it("answers 404 for a concert that does not exist", async () => {
    const ana = await signIn("Ana");
    await ana.call("post", "/events/999999/attend").expect(404);
  });
});
