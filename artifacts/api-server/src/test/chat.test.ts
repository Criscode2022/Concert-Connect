import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { io, type Socket } from "socket.io-client";
import app from "../app";
import { initChatSocket } from "../lib/chatSocket";
import { addEvent, clearDatabase, daysFromNow, signIn, tokenFor } from "./helpers";

let server: Server;
const sockets: Socket[] = [];

beforeAll(async () => {
  server = createServer(app);
  initChatSocket(server);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
});
afterAll(() => new Promise((resolve) => server.close(resolve)));
beforeEach(clearDatabase);
afterEach(() => sockets.splice(0).forEach((socket) => socket.disconnect()));

/** Resolves with the open socket, or rejects with the reason the server gave. */
function connect(auth: { token?: string; matchId?: number }): Promise<Socket> {
  const { port } = server.address() as AddressInfo;
  const socket = io(`http://127.0.0.1:${port}`, { path: "/api/socket.io", auth, reconnection: false, forceNew: true });
  sockets.push(socket);
  return new Promise((resolve, reject) => {
    socket.on("connect", () => resolve(socket));
    socket.on("connect_error", reject);
  });
}

async function matchedPairAndStranger() {
  const [ana, blas, cleo] = [await signIn("Ana"), await signIn("Blas"), await signIn("Cleo")];
  const event = await addEvent(ana.id, daysFromNow(7));
  for (const person of [ana, blas]) await person.call("post", `/events/${event.id}/attend`).expect(200);
  const matchId = (await ana.call("get", "/matches")).body[0].id as number;
  return { ana, blas, cleo, event, matchId };
}

describe("chat over HTTP", () => {
  it("delivers messages in order, trimmed, with their sender", async () => {
    const { ana, blas, matchId } = await matchedPairAndStranger();
    await ana.call("post", `/matches/${matchId}/messages`, { content: "  ¿Quedamos antes?  " }).expect(201);
    await blas.call("post", `/matches/${matchId}/messages`, { content: "Sí, a las ocho" }).expect(201);

    const messages = (await blas.call("get", `/matches/${matchId}/messages`).expect(200)).body;
    expect(messages.map((m: any) => [m.senderAuthId, m.content])).toEqual([
      ["auth-Ana", "¿Quedamos antes?"],
      ["auth-Blas", "Sí, a las ocho"],
    ]);
    expect((await blas.call("get", "/matches")).body[0]).toMatchObject({
      unreadCount: 1,
      lastMessage: { content: "Sí, a las ocho" },
    });
  });

  it.each([{}, { content: "" }, { content: "   " }])("rejects an empty message: %j", async (body) => {
    const { ana, matchId } = await matchedPairAndStranger();
    await ana.call("post", `/matches/${matchId}/messages`, body).expect(400);
  });

  it("keeps a third person out of the match, its history and its chat", async () => {
    const { cleo, ana, matchId } = await matchedPairAndStranger();
    await cleo.call("get", `/matches/${matchId}`).expect(403);
    await cleo.call("get", `/matches/${matchId}/messages`).expect(403);
    await cleo.call("post", `/matches/${matchId}/messages`, { content: "Hola" }).expect(403);
    expect((await ana.call("get", `/matches/${matchId}/messages`)).body).toEqual([]);
  });

  it("closes the chat for both when one cancels, and coming back starts an empty one", async () => {
    const { ana, blas, event, matchId } = await matchedPairAndStranger();
    await ana.call("post", `/matches/${matchId}/messages`, { content: "Hola" }).expect(201);
    await blas.call("delete", `/events/${event.id}/attend`).expect(204);

    for (const person of [ana, blas]) {
      await person.call("get", `/matches/${matchId}/messages`).expect(404);
      await person.call("post", `/matches/${matchId}/messages`, { content: "¿Sigues ahí?" }).expect(404);
    }

    await blas.call("post", `/events/${event.id}/attend`).expect(200);
    const again = (await ana.call("get", "/matches")).body[0];
    expect((await ana.call("get", `/matches/${again.id}/messages`)).body).toEqual([]);
  });
});

describe("live chat", () => {
  it("sends a new message to the other person's open chat", async () => {
    const { ana, blas, matchId } = await matchedPairAndStranger();
    const socket = await connect({ token: blas.token, matchId });
    const received = new Promise<any>((resolve) => socket.on("new_message", resolve));
    const sent = await ana.call("post", `/matches/${matchId}/messages`, { content: "Hola" }).expect(201);
    expect(await received).toEqual(sent.body);
  });

  it("refuses a third person, a forged token and a missing token", async () => {
    const { ana, cleo, matchId } = await matchedPairAndStranger();
    await expect(connect({ token: cleo.token, matchId })).rejects.toThrow("Forbidden");
    await expect(connect({ token: await tokenFor("Ana", { forged: true }), matchId })).rejects.toThrow("Invalid token");
    await expect(connect({ matchId })).rejects.toThrow("Missing token or matchId");
    await expect(connect({ token: ana.token, matchId: matchId + 1 })).rejects.toThrow("Forbidden");
  });
});
