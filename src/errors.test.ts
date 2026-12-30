import express from "express";
import request from "supertest";
import { expect, onTestFinished, test, vi } from "vitest";
import { createApp } from "./app.js";
import { openDatabase } from "./db/database.js";
import { errorHandler } from "./errors.js";

test("an unknown address returns a 404 JSON error", async () => {
  const db = openDatabase(":memory:");
  onTestFinished(() => {
    db.$client.close();
  });

  const response = await request(createApp(db)).get("/unknown");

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
