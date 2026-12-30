import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import SQLite from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";

// Resolves to the project root from both src/db and dist/db.
const migrationsFolder = fileURLToPath(
  new URL("../../drizzle", import.meta.url),
);

export type Database = ReturnType<typeof openDatabase>;

/** Opens the SQLite database at `path` (or ":memory:") and applies pending migrations. */
export function openDatabase(path: string) {
  mkdirSync(dirname(path), { recursive: true });
  const db = drizzle(new SQLite(path));
  migrate(db, { migrationsFolder });
  return db;
}
