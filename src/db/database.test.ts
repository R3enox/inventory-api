import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sql } from "drizzle-orm";
import { expect, onTestFinished, test } from "vitest";
import { openDatabase } from "./database.js";

test("creates the missing directory and database file, and can reopen it", () => {
  const root = mkdtempSync(join(tmpdir(), "inventory-api-"));
  onTestFinished(() => rmSync(root, { recursive: true }));
  const path = join(root, "nested", "inventory.db");

  openDatabase(path).$client.close();
  expect(existsSync(path)).toBe(true);

  const reopened = openDatabase(path);
  onTestFinished(() => {
    reopened.$client.close();
  });
  expect(reopened.get(sql`select 1 as value`)).toEqual({ value: 1 });
});
