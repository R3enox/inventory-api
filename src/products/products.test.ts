import request from "supertest";
import { expect, onTestFinished, test } from "vitest";
import { createApp } from "../app.js";
import { openDatabase } from "../db/database.js";
import { createFirstAdmin } from "../workers/create-first-admin.js";

const olena = { username: "olena", password: "correct horse battery" };
const taras = { username: "taras", password: "purple monkey dishwasher" };
const greenTea = {
  name: "Green tea",
  sku: "tea-01",
  unit: "g",
  minimumStock: 500,
};

type App = ReturnType<typeof createApp>;

/** Logs in and returns the `session=<token>` part of the Set-Cookie header. */
async function logInCookie(app: App, credentials: typeof olena) {
  const response = await request(app).post("/auth/login").send(credentials);
  const cookie = response.get("Set-Cookie")?.[0]?.split(";")[0];
  if (!cookie) {
    throw new Error("The response sets no cookie");
  }
  return cookie;
}

async function setUp() {
  const db = openDatabase(":memory:");
  onTestFinished(() => {
    db.$client.close();
  });
  await createFirstAdmin(db, olena);
  const app = createApp(db);
  const admin = await logInCookie(app, olena);
  await request(app)
    .post("/workers")
    .set("Cookie", admin)
    .send({ ...taras, role: "storekeeper" });
  return { app, admin, storekeeper: await logInCookie(app, taras) };
}

function get(app: App, cookie: string, path: string) {
  return request(app).get(path).set("Cookie", cookie);
}

function addProduct(app: App, cookie: string, body?: object) {
  return request(app).post("/products").set("Cookie", cookie).send(body);
}

test("an admin adds a product", async () => {
  const { app, admin } = await setUp();

  const response = await addProduct(app, admin, greenTea);

  expect(response.status).toBe(201);
  expect(response.body).toEqual({
    id: expect.any(Number),
    name: "Green tea",
    sku: "TEA-01",
    unit: "g",
    minimumStock: 500,
    stock: 0,
    needsReordering: true,
  });
});

test.each([undefined, null])(
  "a product with the minimum stock %s never needs reordering",
  async (minimumStock) => {
    const { app, admin } = await setUp();

    const response = await addProduct(app, admin, {
      ...greenTea,
      minimumStock,
    });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      minimumStock: null,
      needsReordering: false,
    });
  },
);

test("all workers see all products sorted by SKU, and any single product", async () => {
  const { app, admin, storekeeper } = await setUp();
  for (const cookie of [admin, storekeeper]) {
    const empty = await get(app, cookie, "/products");
    expect(empty.status).toBe(200);
    expect(empty.body).toEqual([]);
  }

  const tea = await addProduct(app, admin, greenTea);
  const cup = await addProduct(app, admin, {
    name: "Cup",
    sku: "CUP-01",
    unit: "pcs",
  });

  for (const cookie of [admin, storekeeper]) {
    const list = await get(app, cookie, "/products");
    expect(list.status).toBe(200);
    expect(list.body).toEqual([cup.body, tea.body]);

    const single = await get(app, cookie, `/products/${tea.body.id}`);
    expect(single.status).toBe(200);
    expect(single.body).toEqual(tea.body);
  }
});

test.each([
  "999",
  "0",
  "-1",
  "1.5",
  "1e0",
  "0x1",
  "%201",
  "abc",
  "9".repeat(400),
  "%zz",
])("the product id %s returns 404", async (id) => {
  const { app, admin, storekeeper } = await setUp();
  // Its id is 1, so an id that is read too loosely would find it.
  expect((await addProduct(app, admin, greenTea)).body.id).toBe(1);

  for (const cookie of [admin, storekeeper]) {
    const response = await get(app, cookie, `/products/${id}`);

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: { code: "NOT_FOUND", message: "Resource not found" },
    });
  }
});

test("a request without a session cannot see or add products", async () => {
  const { app, admin } = await setUp();

  for (const response of [
    await get(app, "", "/products"),
    await get(app, "", "/products/1"),
    await addProduct(app, "", greenTea),
  ]) {
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHENTICATED");
  }
  expect((await get(app, admin, "/products")).body).toEqual([]);
});

test("a storekeeper cannot add a product", async () => {
  const { app, admin, storekeeper } = await setUp();

  // The role is checked before the body, so an invalid body gives 403 too.
  for (const body of [greenTea, {}]) {
    const response = await addProduct(app, storekeeper, body);

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("FORBIDDEN");
  }
  expect((await get(app, admin, "/products")).body).toEqual([]);
});

test.each([
  ["the unit pcs", { unit: "pcs" }, { unit: "pcs" }],
  ["the unit ml", { unit: "ml" }, { unit: "ml" }],
  ["spaces around the name", { name: "  Green tea " }, { name: "Green tea" }],
  ["a name of 1 character", { name: "T" }, { name: "T" }],
  [
    "a name of 200 characters and spaces around it",
    { name: ` ${"🍵".repeat(200)} ` },
    { name: "🍵".repeat(200) },
  ],
  ["an SKU of 1 character", { sku: "a" }, { sku: "A" }],
  ["an SKU of 64 characters", { sku: "a".repeat(64) }, { sku: "A".repeat(64) }],
  ["every kind of SKU character", { sku: "aZ09._-/" }, { sku: "AZ09._-/" }],
  ["the lowest minimum stock", { minimumStock: 1 }, { minimumStock: 1 }],
  [
    "the highest minimum stock",
    { minimumStock: 1_000_000_000 },
    { minimumStock: 1_000_000_000 },
  ],
])("an admin adds a product with %s", async (_case, fields, expected) => {
  const { app, admin } = await setUp();

  const response = await addProduct(app, admin, { ...greenTea, ...fields });

  expect(response.status).toBe(201);
  expect(response.body).toMatchObject(expected);
});

test("an SKU is unique in any letter case", async () => {
  const { app, admin } = await setUp();
  const added = await addProduct(app, admin, greenTea);

  for (const sku of ["tea-01", "TEA-01", "Tea-01"]) {
    const response = await addProduct(app, admin, {
      name: "Black tea",
      sku,
      unit: "g",
    });

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: { code: "SKU_TAKEN", message: "This SKU is taken" },
    });
  }
  expect((await get(app, admin, "/products")).body).toEqual([added.body]);
});

test.each([
  ["no name", { ...greenTea, name: undefined }, "name"],
  ["a non-string name", { ...greenTea, name: 5 }, "name"],
  ["an empty name", { ...greenTea, name: "" }, "name"],
  ["a name of spaces", { ...greenTea, name: "   " }, "name"],
  ["a long name", { ...greenTea, name: "t".repeat(201) }, "name"],
  ["no SKU", { ...greenTea, sku: undefined }, "sku"],
  ["a non-string SKU", { ...greenTea, sku: 5 }, "sku"],
  ["an empty SKU", { ...greenTea, sku: "" }, "sku"],
  ["a long SKU", { ...greenTea, sku: "t".repeat(65) }, "sku"],
  ["a space in the SKU", { ...greenTea, sku: "tea 01" }, "sku"],
  ["a line break after the SKU", { ...greenTea, sku: "tea-01\n" }, "sku"],
  ["a non-Latin letter in the SKU", { ...greenTea, sku: "чай-01" }, "sku"],
  ["no unit", { ...greenTea, unit: undefined }, "unit"],
  ["a non-string unit", { ...greenTea, unit: ["g"] }, "unit"],
  ["an unknown unit", { ...greenTea, unit: "kg" }, "unit"],
  ["a unit in uppercase", { ...greenTea, unit: "G" }, "unit"],
  ["the minimum stock 0", { ...greenTea, minimumStock: 0 }, "minimumStock"],
  ["a negative minimum", { ...greenTea, minimumStock: -1 }, "minimumStock"],
  ["a fractional minimum", { ...greenTea, minimumStock: 1.5 }, "minimumStock"],
  ["a string minimum", { ...greenTea, minimumStock: "5" }, "minimumStock"],
  [
    "a too high minimum",
    { ...greenTea, minimumStock: 1_000_000_001 },
    "minimumStock",
  ],
  ["an array instead of an object", [greenTea], "name"],
  ["no body", undefined, "name"],
])("adding a product with %s returns 400", async (_case, body, field) => {
  const { app, admin } = await setUp();

  const response = await addProduct(app, admin, body);

  expect(response.status).toBe(400);
  expect(response.body.error.code).toBe("VALIDATION_ERROR");
  expect(response.body.error.message).toContain(`Invalid ${field}`);
  expect((await get(app, admin, "/products")).body).toEqual([]);
});
