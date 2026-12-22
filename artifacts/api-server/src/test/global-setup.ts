import type { TestProject } from "vitest/node";
import * as schema from "@workspace/db/schema";
import { generateDrizzleJson, generateMigration } from "drizzle-kit/api";

declare module "vitest" {
  export interface ProvidedContext {
    createTables: string;
  }
}

/** Turns lib/db/src/schema into SQL once per run; every test file then creates its own database with it. */
export default async function setup(project: TestProject) {
  const statements = await generateMigration(generateDrizzleJson({}), generateDrizzleJson(schema));
  project.provide("createTables", statements.join("\n"));
}
