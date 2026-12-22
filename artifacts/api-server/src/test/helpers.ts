import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { readFile } from "node:fs/promises";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { sql } from "drizzle-orm";
import request from "supertest";
import { db, eventsTable, usersTable } from "@workspace/db";
import app from "../app";

const { publicKey, privateKey } = await generateKeyPair("EdDSA");
const stranger = await generateKeyPair("EdDSA");

/** Stands in for Neon Auth: the API downloads this key set and verifies real signatures with it. */
const jwksServer = createServer(async (_req, res) => {
  const jwk = { ...(await exportJWK(publicKey)), kid: "test", alg: "EdDSA" };
  res.setHeader("content-type", "application/json");
  res.end(JSON.stringify({ keys: [jwk] }));
});
await new Promise<void>((resolve) => jwksServer.listen(0, "127.0.0.1", resolve));
jwksServer.unref();
const issuer = `http://127.0.0.1:${(jwksServer.address() as AddressInfo).port}`;
process.env.NEON_AUTH_BASE_URL = `${issuer}/neondb/auth`;

type TokenOptions = { issuer?: string; expiresAt?: string; forged?: boolean };

export function tokenFor(name: string, options: TokenOptions = {}): Promise<string> {
  return new SignJWT({ name })
    .setProtectedHeader({ alg: "EdDSA", kid: "test" })
    .setSubject(`auth-${name}`)
    .setIssuer(options.issuer ?? issuer)
    .setIssuedAt()
    .setExpirationTime(options.expiresAt ?? "1h")
    .sign(options.forged ? stranger.privateKey : privateKey);
}

type Method = "get" | "post" | "put" | "delete";

/** A signed-in person. The API creates their row on the first request, as in production. */
export async function signIn(name: string) {
  const token = await tokenFor(name);
  const call = (method: Method, path: string, body?: object) => {
    const req = request(app)[method](`/api${path}`).set("Authorization", `Bearer ${token}`);
    return body ? req.send(body) : req;
  };
  const me = await call("get", "/users/me").expect(200);
  return { id: me.body.id as number, token, call };
}

export const guest = (method: Method, path: string) => request(app)[method](`/api${path}`);

export const daysFromNow = (days: number) => new Date(Date.now() + days * 24 * 60 * 60 * 1000);

export async function addEvent(createdByUserId: number, date: Date, title = "Concierto de prueba", genre = "Rock") {
  const [event] = await db
    .insert(eventsTable)
    .values({ title, artistName: title, venueName: "Sala", date, lat: 40, lng: -3, genre, createdByUserId })
    .returning();
  return event;
}

export async function seedDemoConcerts() {
  const file = new URL("../../../../lib/db/seed/demo-concerts.sql", import.meta.url);
  await db.execute(sql.raw(await readFile(file, "utf8")));
}

export async function clearDatabase() {
  await db.delete(usersTable); // everything else hangs from users and cascades
}
