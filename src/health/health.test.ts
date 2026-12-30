import request from "supertest";
import { expect, onTestFinished, test, vi } from "vitest";
import { createApp } from "../app.js";
import { openDatabase } from "../db/database.js";

test("GET /health returns 200 when the database responds", async () => {
  const db = openDatabase(":memory:");
  onTestFinished(() => {
    db.$client.close();
  });

  const response = await request(createApp(db)).get("/health");

  expect(response.status).toBe(200);
  expect(response.body).toEqual({ status: "ok" });
});

test("GET /health returns 503 and logs the cause when the database fails", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  onTestFinished(() => log.mockRestore());
  const db = openDatabase(":memory:");
  db.$client.close();

  const response = await request(createApp(db)).get("/health");

  expect(response.status).toBe(503);
  expect(response.body).toEqual({ status: "error" });
  expect(log).toHaveBeenCalled();
});
