import { beforeEach, describe, expect, it } from "vitest";
import { addEvent, clearDatabase, daysFromNow, guest, signIn, tokenFor } from "./helpers";

beforeEach(clearDatabase);

describe("authentication", () => {
  it.each([
    ["get", "/users/me"],
    ["put", "/users/me"],
    ["get", "/users/1"],
    ["get", "/events/stats"],
    ["post", "/events"],
    ["delete", "/events/1"],
    ["post", "/events/1/attend"],
    ["delete", "/events/1/attend"],
    ["get", "/matches"],
    ["get", "/matches/1"],
    ["get", "/matches/1/messages"],
    ["post", "/matches/1/messages"],
  ] as const)("%s %s answers 401 without a session", async (method, path) => {
    await guest(method, path).expect(401);
  });

  it.each([
    ["signed with another key", { forged: true }],
    ["from another issuer", { issuer: "https://example.com" }],
    ["expired", { expiresAt: "-1h" }],
  ])("rejects a token %s", async (_label, options) => {
    const token = await tokenFor("Ana", options);
    await guest("get", "/users/me").set("Authorization", `Bearer ${token}`).expect(401);
  });

  it("creates a person's row once and reuses it", async () => {
    const first = await signIn("Ana");
    const second = await signIn("Ana");
    expect(second.id).toBe(first.id);
  });

  it("lets a guest with a bad token read the feed as a guest", async () => {
    const ana = await signIn("Ana");
    await addEvent(ana.id, daysFromNow(3));
    const token = await tokenFor("Ana", { forged: true });
    const res = await guest("get", "/events").set("Authorization", `Bearer ${token}`).expect(200);
    expect(res.body[0].isAttending).toBe(false);
  });
});

describe("ownership", () => {
  it("only lets the creator delete a concert", async () => {
    const [ana, blas] = [await signIn("Ana"), await signIn("Blas")];
    const event = await addEvent(ana.id, daysFromNow(3));

    await blas.call("delete", `/events/${event.id}`).expect(403);
    await guest("get", `/events/${event.id}`).expect(200);

    await ana.call("delete", `/events/${event.id}`).expect(204);
    await guest("get", `/events/${event.id}`).expect(404);
  });

  it("records the signed-in person as creator, whatever the body says", async () => {
    const [ana, blas] = [await signIn("Ana"), await signIn("Blas")];
    const res = await blas
      .call("post", "/events", {
        title: "Gira", artistName: "Banda", venueName: "Sala", date: daysFromNow(5).toISOString(),
        lat: 40, lng: -3, createdByUserId: ana.id, isDemo: true,
      })
      .expect(201);
    expect(res.body).toMatchObject({ createdByUserId: blas.id, attendeesCount: 1, isAttending: true, isDemo: false });
  });

  it("edits only the caller's own profile", async () => {
    const [ana, blas] = [await signIn("Ana"), await signIn("Blas")];
    await blas.call("put", "/users/me", { id: ana.id, authId: "auth-Ana", bio: "Hola" }).expect(200);

    const [anaNow, blasNow] = [await blas.call("get", `/users/${ana.id}`), await ana.call("get", `/users/${blas.id}`)];
    expect(anaNow.body.bio).toBeNull();
    expect(blasNow.body).toMatchObject({ bio: "Hola", authId: "auth-Blas" });
  });
});
