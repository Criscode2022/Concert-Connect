import { inject, vi } from "vitest";

// The routes run against a real Postgres engine (PGlite, in this process) with the tables from
// lib/db/src/schema. Each test file gets its own empty database; no DATABASE_URL is ever read.
vi.mock("@workspace/db", async () => {
  const schema = await import("@workspace/db/schema");
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");

  const client = new PGlite();
  await client.exec(inject("createTables"));
  return { ...schema, db: drizzle(client, { schema }) };
});
