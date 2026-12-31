import request from "supertest";
import { expect, onTestFinished, test, vi } from "vitest";
import { createApp } from "../app.js";
import { openDatabase } from "../db/database.js";
import { createFirstAdmin } from "../workers/create-first-admin.js";

const olena = { username: "olena", password: "correct horse battery" };
const taras = { username: "taras", password: "purple monkey dishwasher" };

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

/** Creates an admin, a storekeeper and two products: tea and cups. */
async function setUp() {
  const db = openDatabase(":memory:");
  onTestFinished(() => {
    db.$client.close();
  });
  await createFirstAdmin(db, olena);
  const app = createApp(db);
  const admin = await logInCookie(app, olena);
  const added = await request(app)
    .post("/workers")
    .set("Cookie", admin)
    .send({ ...taras, role: "storekeeper" });
  const tea = await request(app)
    .post("/products")
    .set("Cookie", admin)
    .send({ name: "Green tea", sku: "TEA-01", unit: "g", minimumStock: 5 });
  const cup = await request(app)
    .post("/products")
    .set("Cookie", admin)
    .send({ name: "Cup", sku: "CUP-01", unit: "pcs" });
  return {
    app,
    admin,
    storekeeper: await logInCookie(app, taras),
    storekeeperId: added.body.id as number,
    teaId: tea.body.id as number,
    cupId: cup.body.id as number,
  };
}

function get(app: App, cookie: string, path: string) {
  return request(app).get(path).set("Cookie", cookie);
}

function record(
  app: App,
  cookie: string,
  productId: number | string,
  body?: object,
) {
  return request(app)
    .post(`/products/${productId}/movements`)
    .set("Cookie", cookie)
    .send(body);
}

test("every worker records a movement under their own name", async () => {
  const { app, admin, storekeeper, storekeeperId, teaId } = await setUp();

  for (const [cookie, username] of [
    [admin, "olena"],
    [storekeeper, "taras"],
  ] as const) {
    const response = await record(app, cookie, teaId, {
      type: "receipt",
      quantity: 10,
      comment: "Delivery",
      worker: { id: 999, username: "somebody" },
      workerId: 999,
    });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      id: expect.any(Number),
      productId: teaId,
      type: "receipt",
      quantity: 10,
      comment: "Delivery",
      reversesId: null,
      worker: { id: expect.any(Number), username },
      createdAt: expect.stringMatching(
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/,
      ),
    });
    expect(response.body.worker.id === storekeeperId).toBe(
      username === "taras",
    );
  }
});

function history(app: App, cookie: string, productId: number | string) {
  return get(app, cookie, `/products/${productId}/movements`);
}

test("movements change the stock of their product only", async () => {
  const { app, admin, storekeeper, teaId, cupId } = await setUp();
  await record(app, admin, cupId, { type: "receipt", quantity: 3 });

  await record(app, storekeeper, teaId, { type: "receipt", quantity: 10 });
  const writeOff = await record(app, storekeeper, teaId, {
    type: "write_off",
    quantity: 4,
  });

  expect(writeOff.status).toBe(201);
  expect(writeOff.body).toMatchObject({ type: "write_off", quantity: 4 });
  const tea = await get(app, admin, `/products/${teaId}`);
  expect(tea.status).toBe(200);
  expect(tea.body.stock).toBe(6);
  const list = await get(app, admin, "/products");
  expect(list.status).toBe(200);
  expect(list.body).toMatchObject([
    { id: cupId, stock: 3 },
    { id: teaId, stock: 6 },
  ]);
});

test("a product needs reordering only below its minimum stock", async () => {
  const { app, admin, teaId } = await setUp();
  await record(app, admin, teaId, { type: "receipt", quantity: 6 });

  for (const [stock, needsReordering] of [
    [6, false],
    [5, false],
    [4, true],
  ]) {
    const response = await get(app, admin, `/products/${teaId}`);
    expect(response.body).toMatchObject({
      minimumStock: 5,
      stock,
      needsReordering,
    });
    await record(app, admin, teaId, { type: "write_off", quantity: 1 });
  }
});

test("all workers see the movements of a product from newest to oldest", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  onTestFinished(() => {
    vi.useRealTimers();
  });
  const { app, admin, storekeeper, teaId, cupId } = await setUp();
  const start = Date.now();
  const receipt = { type: "receipt", quantity: 1 };

  vi.setSystemTime(start + 2000);
  const newest = await record(app, admin, teaId, receipt);
  await record(app, admin, cupId, receipt);
  // The clock went back, so the ids do not follow the time.
  vi.setSystemTime(start + 1000);
  const sameTimeLowerId = await record(app, storekeeper, teaId, receipt);
  const sameTimeHigherId = await record(app, admin, teaId, receipt);

  expect(newest.body.createdAt).toBe(new Date(start + 2000).toISOString());
  for (const cookie of [admin, storekeeper]) {
    const response = await history(app, cookie, teaId);
    expect(response.status).toBe(200);
    expect(response.body).toEqual([
      newest.body,
      sameTimeHigherId.body,
      sameTimeLowerId.body,
    ]);
  }
});

test("the history of a product without movements is empty", async () => {
  const { app, admin, teaId, cupId } = await setUp();
  await record(app, admin, cupId, { type: "receipt", quantity: 1 });

  const response = await history(app, admin, teaId);

  expect(response.status).toBe(200);
  expect(response.body).toEqual([]);
});

test("a write-off can bring the stock to exactly 0", async () => {
  const { app, admin, teaId } = await setUp();
  await record(app, admin, teaId, { type: "receipt", quantity: 10 });

  const response = await record(app, admin, teaId, {
    type: "write_off",
    quantity: 10,
  });

  expect(response.status).toBe(201);
  expect((await get(app, admin, `/products/${teaId}`)).body.stock).toBe(0);
});

test("a write-off of more than the stock changes nothing", async () => {
  const { app, admin, storekeeper, teaId, cupId } = await setUp();
  // The stock of another product does not help.
  await record(app, admin, cupId, { type: "receipt", quantity: 100 });
  await record(app, admin, teaId, { type: "receipt", quantity: 10 });
  const productBefore = await get(app, admin, `/products/${teaId}`);
  const historyBefore = await history(app, admin, teaId);

  for (const cookie of [admin, storekeeper]) {
    const response = await record(app, cookie, teaId, {
      type: "write_off",
      quantity: 11,
    });

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: {
        code: "INSUFFICIENT_STOCK",
        message: "There is not enough stock for this write-off",
      },
    });
  }
  const productAfter = await get(app, admin, `/products/${teaId}`);
  expect(productAfter.body).toEqual(productBefore.body);
  expect((await history(app, admin, teaId)).body).toEqual(historyBefore.body);
});

test.each(["999", "0", "-1", "1.5", "1e0", "%201", "abc", "%zz"])(
  "movements of the product id %s return 404",
  async (id) => {
    const { app, admin, storekeeper, teaId } = await setUp();
    // An id that is read too loosely would find this product.
    expect(teaId).toBe(1);

    for (const cookie of [admin, storekeeper]) {
      for (const response of [
        await history(app, cookie, id),
        await record(app, cookie, id, { type: "receipt", quantity: 1 }),
        // The product is checked before the stock.
        await record(app, cookie, id, { type: "write_off", quantity: 1 }),
      ]) {
        expect(response.status).toBe(404);
        expect(response.body).toEqual({
          error: { code: "NOT_FOUND", message: "Resource not found" },
        });
      }
    }
    expect((await history(app, admin, teaId)).body).toEqual([]);
  },
);

test("a request without a session cannot see or record movements", async () => {
  const { app, admin, teaId } = await setUp();

  for (const response of [
    await history(app, "", teaId),
    await record(app, "", teaId, { type: "receipt", quantity: 1 }),
    // The session is checked before the body and the product.
    await record(app, "", 999, {}),
  ]) {
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHENTICATED");
  }
  expect((await history(app, admin, teaId)).body).toEqual([]);
});

const receipt = { type: "receipt", quantity: 10 };

test.each([
  ["no comment", {}, { comment: null }],
  ["the comment null", { comment: null }, { comment: null }],
  ["a comment of 1 character", { comment: "D" }, { comment: "D" }],
  [
    "a comment of 500 characters and spaces around it",
    { comment: ` ${"🍵".repeat(500)} ` },
    { comment: "🍵".repeat(500) },
  ],
  ["the lowest quantity", { quantity: 1 }, { quantity: 1 }],
  [
    "the highest quantity",
    { quantity: 1_000_000_000 },
    { quantity: 1_000_000_000 },
  ],
])("workers record a movement with %s", async (_case, fields, expected) => {
  const { app, admin, storekeeper, teaId } = await setUp();

  for (const cookie of [admin, storekeeper]) {
    const response = await record(app, cookie, teaId, {
      ...receipt,
      ...fields,
    });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject(expected);
  }
});

test.each([
  ["no type", { ...receipt, type: undefined }, "type"],
  ["an unknown type", { ...receipt, type: "reversal" }, "type"],
  ["a non-string type", { ...receipt, type: ["receipt"] }, "type"],
  ["no quantity", { ...receipt, quantity: undefined }, "quantity"],
  ["the quantity null", { ...receipt, quantity: null }, "quantity"],
  ["the quantity 0", { ...receipt, quantity: 0 }, "quantity"],
  ["a negative quantity", { ...receipt, quantity: -1 }, "quantity"],
  ["a fractional quantity", { ...receipt, quantity: 1.5 }, "quantity"],
  ["a string quantity", { ...receipt, quantity: "5" }, "quantity"],
  ["a too high quantity", { ...receipt, quantity: 1_000_000_001 }, "quantity"],
  ["a non-string comment", { ...receipt, comment: 5 }, "comment"],
  ["an empty comment", { ...receipt, comment: "" }, "comment"],
  ["a comment of spaces", { ...receipt, comment: "   " }, "comment"],
  ["a long comment", { ...receipt, comment: "d".repeat(501) }, "comment"],
  ["no body", undefined, "type"],
])("a movement with %s returns 400", async (_case, body, field) => {
  const { app, admin, teaId } = await setUp();

  // The body is checked before the product, so an unknown product gives 400 too.
  for (const productId of [teaId, 999]) {
    const response = await record(app, admin, productId, body);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
    expect(response.body.error.message).toContain(`Invalid ${field}`);
  }
  expect((await history(app, admin, teaId)).body).toEqual([]);
});

function reverse(
  app: App,
  cookie: string,
  movementId: number | string,
  body: object = { comment: "Wrong quantity" },
) {
  return request(app)
    .post(`/movements/${movementId}/reversal`)
    .set("Cookie", cookie)
    .send(body);
}

test.each([
  ["receipt", "write_off"],
  ["write_off", "receipt"],
])("every worker reverses a %s of another worker", async (type, opposite) => {
  const { app, admin, storekeeper, teaId, cupId } = await setUp();
  await record(app, admin, cupId, { type: "receipt", quantity: 3 });
  await record(app, admin, teaId, { type: "receipt", quantity: 20 });

  for (const [author, reverser, username] of [
    [storekeeper, admin, "olena"],
    [admin, storekeeper, "taras"],
  ] as const) {
    const historyBefore = await history(app, admin, teaId);
    const original = await record(app, author, teaId, {
      type,
      quantity: 10,
      comment: "Delivery",
    });

    const response = await reverse(app, reverser, original.body.id, {
      comment: " Wrong quantity ",
      // Only the comment comes from the body.
      type,
      quantity: 1,
      productId: cupId,
      workerId: 999,
    });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      id: expect.any(Number),
      productId: teaId,
      type: opposite,
      quantity: 10,
      comment: "Wrong quantity",
      reversesId: original.body.id,
      worker: { id: expect.any(Number), username },
      createdAt: expect.stringMatching(
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/,
      ),
    });
    expect(response.body.worker.id).not.toBe(original.body.worker.id);
    expect((await get(app, admin, `/products/${teaId}`)).body.stock).toBe(20);
    expect((await history(app, admin, teaId)).body).toEqual([
      response.body,
      original.body,
      ...historyBefore.body,
    ]);
  }
  expect((await get(app, admin, `/products/${cupId}`)).body.stock).toBe(3);
});

/** Records a receipt of 10 and a write-off of 8 and returns their ids. */
async function recordReceiptAndWriteOff(
  app: App,
  cookie: string,
  productId: number,
) {
  const receipt = await record(app, cookie, productId, {
    type: "receipt",
    quantity: 10,
  });
  const writeOff = await record(app, cookie, productId, {
    type: "write_off",
    quantity: 8,
  });
  return {
    receiptId: receipt.body.id as number,
    writeOffId: writeOff.body.id as number,
  };
}

test("a receipt, a write-off and a reversal can each be reversed only once", async () => {
  const { app, admin, storekeeper, teaId } = await setUp();
  const { receiptId, writeOffId } = await recordReceiptAndWriteOff(
    app,
    admin,
    teaId,
  );
  const ofWriteOff = await reverse(app, admin, writeOffId);
  const ofReceipt = await reverse(app, admin, receiptId);
  const ofReversal = await reverse(app, storekeeper, ofReceipt.body.id);
  expect(ofWriteOff.status).toBe(201);
  expect(ofReceipt.status).toBe(201);
  expect(ofReversal.status).toBe(201);
  expect(ofReversal.body).toMatchObject({
    type: "receipt",
    quantity: 10,
    reversesId: ofReceipt.body.id,
  });
  // The stock is 1: too low to reverse the receipt even if it were allowed.
  await record(app, admin, teaId, { type: "write_off", quantity: 9 });
  const historyBefore = await history(app, admin, teaId);

  for (const id of [receiptId, writeOffId, ofReceipt.body.id]) {
    for (const cookie of [admin, storekeeper]) {
      const response = await reverse(app, cookie, id);

      expect(response.status).toBe(409);
      expect(response.body).toEqual({
        error: {
          code: "ALREADY_REVERSED",
          message: "This movement has already been reversed",
        },
      });
    }
  }
  // The body is checked before the earlier reversal.
  expect((await reverse(app, admin, receiptId, {})).status).toBe(400);
  expect((await get(app, admin, `/products/${teaId}`)).body.stock).toBe(1);
  expect((await history(app, admin, teaId)).body).toEqual(historyBefore.body);
});

test("a reversal cannot make the stock negative", async () => {
  const { app, admin, storekeeper, teaId, cupId } = await setUp();
  // The stock of another product does not help.
  await record(app, admin, cupId, { type: "receipt", quantity: 100 });
  const { receiptId, writeOffId } = await recordReceiptAndWriteOff(
    app,
    admin,
    teaId,
  );
  const historyBefore = await history(app, admin, teaId);

  for (const cookie of [admin, storekeeper]) {
    const response = await reverse(app, cookie, receiptId);

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: {
        code: "INSUFFICIENT_STOCK",
        message: "There is not enough stock for this reversal",
      },
    });
  }
  expect((await get(app, admin, `/products/${teaId}`)).body.stock).toBe(2);
  expect((await history(app, admin, teaId)).body).toEqual(historyBefore.body);

  expect((await reverse(app, admin, writeOffId)).status).toBe(201);
  expect((await reverse(app, admin, receiptId)).status).toBe(201);
  expect((await get(app, admin, `/products/${teaId}`)).body.stock).toBe(0);
});

test.each(["999", "0", "-1", "1.5", "1e0", "%201", "abc", "%zz"])(
  "a reversal of the movement id %s returns 404",
  async (id) => {
    const { app, admin, storekeeper, teaId } = await setUp();
    const original = await record(app, admin, teaId, receipt);
    // An id that is read too loosely would find this movement.
    expect(original.body.id).toBe(1);

    for (const cookie of [admin, storekeeper]) {
      const response = await reverse(app, cookie, id);

      expect(response.status).toBe(404);
      expect(response.body).toEqual({
        error: { code: "NOT_FOUND", message: "Resource not found" },
      });
    }
    expect((await history(app, admin, teaId)).body).toEqual([original.body]);
  },
);

test("a request without a session cannot reverse a movement", async () => {
  const { app, admin, teaId } = await setUp();
  const original = await record(app, admin, teaId, receipt);

  for (const response of [
    await reverse(app, "", original.body.id),
    // The session is checked before the body and the movement.
    await reverse(app, "", 999, {}),
  ]) {
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHENTICATED");
  }
  expect((await history(app, admin, teaId)).body).toEqual([original.body]);
});

test.each([
  ["1 character", "D", "D"],
  [
    "500 characters and spaces around it",
    ` ${"🍵".repeat(500)} `,
    "🍵".repeat(500),
  ],
])("a reversal accepts a comment of %s", async (_case, comment, expected) => {
  const { app, admin, teaId } = await setUp();
  const original = await record(app, admin, teaId, receipt);

  const response = await reverse(app, admin, original.body.id, { comment });

  expect(response.status).toBe(201);
  expect(response.body.comment).toBe(expected);
});

test.each([
  ["no comment", {}],
  ["the comment null", { comment: null }],
  ["a non-string comment", { comment: 5 }],
  ["an empty comment", { comment: "" }],
  ["a comment of spaces", { comment: "   " }],
  ["a long comment", { comment: "d".repeat(501) }],
])("a reversal with %s returns 400", async (_case, body) => {
  const { app, admin, teaId } = await setUp();
  const original = await record(app, admin, teaId, receipt);

  // The body is checked before the movement, so an unknown movement gives 400 too.
  for (const id of [original.body.id, 999]) {
    const response = await reverse(app, admin, id, body);

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: {
        code: "VALIDATION_ERROR",
        message: "Invalid comment: expected 1 to 500 characters",
      },
    });
  }
  expect((await history(app, admin, teaId)).body).toEqual([original.body]);
});
