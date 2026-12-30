import express from "express";
import request from "supertest";
import { expect, onTestFinished, test, vi } from "vitest";
import { createApp } from "./app.js";
import { openDatabase } from "./db/database.js";
import { errorHandler } from "./errors.js";
import { createFirstAdmin } from "./workers/create-first-admin.js";

test("an unknown address returns 401 without a session and 404 with one", async () => {
  const db = openDatabase(":memory:");
  onTestFinished(() => {
    db.$client.close();
  });
  const credentials = { username: "olena", password: "correct horse battery" };
  await createFirstAdmin(db, credentials);
  const app = createApp(db);

  const anonymous = await request(app).get("/unknown");

  expect(anonymous.status).toBe(401);
  expect(anonymous.body).toEqual({
    error: { code: "UNAUTHENTICATED", message: "Authentication required" },
  });

  const login = await request(app).post("/auth/login").send(credentials);
  const response = await request(app)
    .get("/unknown")
    .set("Cookie", login.get("Set-Cookie") ?? []);

  expect(response.status).toBe(404);
  expect(response.body).toEqual({
    error: { code: "NOT_FOUND", message: "Resource not found" },
  });
});

test("an unexpected failure returns a 500 JSON error without its details", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  onTestFinished(() => log.mockRestore());
  const failure = new Error("secret detail");
  const app = express();
  app.get("/fail", () => {
    throw failure;
  });
  app.use(errorHandler);

  const response = await request(app).get("/fail");

  expect(response.status).toBe(500);
  expect(response.body).toEqual({
    error: { code: "INTERNAL_ERROR", message: "Internal server error" },
  });
  expect(log).toHaveBeenCalledWith(expect.anything(), failure);
});
