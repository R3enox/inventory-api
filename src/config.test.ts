import { expect, test } from "vitest";
import { loadConfig } from "./config.js";

test("uses defaults when no variables are set", () => {
  expect(loadConfig({})).toEqual({
    port: 3000,
    databasePath: "./data/inventory.db",
    cookieSecure: true,
  });
});

test("treats empty variables as not set", () => {
  expect(
    loadConfig({ PORT: "", DATABASE_PATH: "", COOKIE_SECURE: "" }),
  ).toEqual({
    port: 3000,
    databasePath: "./data/inventory.db",
    cookieSecure: true,
  });
});

test("reads values from the environment", () => {
  expect(
    loadConfig({
      PORT: "8080",
      DATABASE_PATH: "/tmp/shop.db",
      COOKIE_SECURE: "false",
    }),
  ).toEqual({
    port: 8080,
    databasePath: "/tmp/shop.db",
    cookieSecure: false,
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

test("accepts COOKIE_SECURE true", () => {
  expect(loadConfig({ COOKIE_SECURE: "true" }).cookieSecure).toBe(true);
});

test.each(["TRUE", "0", "no", " false"])(
  "rejects invalid COOKIE_SECURE %s",
  (value) => {
    expect(() => loadConfig({ COOKIE_SECURE: value })).toThrow(
      `Invalid COOKIE_SECURE "${value}": expected true or false`,
    );
  },
);
