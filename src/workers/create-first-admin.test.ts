import { expect, onTestFinished, test } from "vitest";
import { openDatabase } from "../db/database.js";
import { workers } from "../db/schema.js";
import {
  createFirstAdmin,
  readAdminCredentials,
} from "./create-first-admin.js";

const password = "correct horse battery";

function openTestDatabase() {
  const db = openDatabase(":memory:");
  onTestFinished(() => {
    db.$client.close();
  });
  return db;
}

test("creates an admin with a lowercase username and no plain password", async () => {
  const db = openTestDatabase();

  await createFirstAdmin(
    db,
    readAdminCredentials({ ADMIN_USERNAME: "Olena", ADMIN_PASSWORD: password }),
  );

  const rows = db.select().from(workers).all();
  expect(rows).toMatchObject([{ username: "olena", role: "admin" }]);
  expect(JSON.stringify(rows)).not.toContain(password);
});

test("refuses to create a second admin", async () => {
  const db = openTestDatabase();
  await createFirstAdmin(db, { username: "olena", password });
  const before = db.select().from(workers).all();

  await expect(
    createFirstAdmin(db, { username: "taras", password }),
  ).rejects.toThrow("An admin already exists");

  expect(db.select().from(workers).all()).toEqual(before);
});

test.each([
  ["missing username", undefined, password, "ADMIN_USERNAME"],
  ["empty username", "", password, "ADMIN_USERNAME"],
  ["short username", "ol", password, "ADMIN_USERNAME"],
  ["long username", "o".repeat(33), password, "ADMIN_USERNAME"],
  ["username with a space", "olena k", password, "ADMIN_USERNAME"],
  ["username with a line break", "olena\n", password, "ADMIN_USERNAME"],
  ["non-Latin username", "олена", password, "ADMIN_USERNAME"],
  ["missing password", "olena", undefined, "ADMIN_PASSWORD"],
  ["empty password", "olena", "", "ADMIN_PASSWORD"],
  ["short password", "olena", "a".repeat(11), "ADMIN_PASSWORD"],
  ["password of six emoji", "olena", "🔑".repeat(6), "ADMIN_PASSWORD"],
  ["long password", "olena", "a".repeat(129), "ADMIN_PASSWORD"],
])("rejects a %s", (_case, username, password, variable) => {
  expect(() =>
    readAdminCredentials({
      ADMIN_USERNAME: username,
      ADMIN_PASSWORD: password,
    }),
  ).toThrow(`Invalid ${variable}`);
});

test.each([
  ["shortest", "o.1", "a".repeat(12)],
  ["longest", "o_-".padEnd(32, "x"), "a".repeat(128)],
])("accepts the %s username and password", (_case, username, password) => {
  expect(
    readAdminCredentials({
      ADMIN_USERNAME: username,
      ADMIN_PASSWORD: password,
    }),
  ).toEqual({ username, password });
});
