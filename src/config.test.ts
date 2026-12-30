import { expect, test } from "vitest";
import { loadConfig } from "./config.js";

test("uses defaults when no variables are set", () => {
  expect(loadConfig({})).toEqual({
    port: 3000,
    databasePath: "./data/inventory.db",
  });
});

test("treats empty variables as not set", () => {
  expect(loadConfig({ PORT: "", DATABASE_PATH: "" })).toEqual({
    port: 3000,
    databasePath: "./data/inventory.db",
  });
});

test("reads values from the environment", () => {
  expect(loadConfig({ PORT: "8080", DATABASE_PATH: "/tmp/shop.db" })).toEqual({
    port: 8080,
    databasePath: "/tmp/shop.db",
  });
});

test.each(["abc", "0", "65536", "-1", "80.5", "3000x"])(
  "rejects invalid PORT %s",
  (port) => {
    expect(() => loadConfig({ PORT: port })).toThrow(
      `Invalid PORT "${port}": expected an integer from 1 to 65535`,
    );
  },
);
