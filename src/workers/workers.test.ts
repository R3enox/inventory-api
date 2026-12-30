import request from "supertest";
import { expect, onTestFinished, test } from "vitest";
import { createApp } from "../app.js";
import { openDatabase } from "../db/database.js";
import { workers } from "../db/schema.js";
import { createFirstAdmin } from "./create-first-admin.js";

const adminPassword = "correct horse battery";
const taras = {
  username: "taras",
  password: "purple monkey dishwasher",
  role: "storekeeper",
};

type App = ReturnType<typeof createApp>;

function logIn(app: App, username: string, password: string) {
  return request(app).post("/auth/login").send({ username, password });
}

/** Logs in and returns the `session=<token>` part of the Set-Cookie header. */
async function logInCookie(app: App, username: string, password: string) {
  const response = await logIn(app, username, password);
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
  await createFirstAdmin(db, { username: "olena", password: adminPassword });
  const app = createApp(db);
  return { db, app, admin: await logInCookie(app, "olena", adminPassword) };
}

function addWorker(app: App, cookie: string, body?: object) {
  return request(app).post("/workers").set("Cookie", cookie).send(body);
}

test.each(["storekeeper", "admin"])(
  "an admin adds a worker with the role %s, who can log in",
  async (role) => {
    const { app, admin } = await setUp();

    const response = await addWorker(app, admin, { ...taras, role });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      id: expect.any(Number),
      username: "taras",
      role,
    });
    const login = await logIn(app, "taras", taras.password);
    expect(login.status).toBe(200);
    expect(login.body).toEqual(response.body);
  },
);

test("a storekeeper cannot add a worker", async () => {
  const { app, admin } = await setUp();
  await addWorker(app, admin, taras);
  const storekeeper = await logInCookie(app, "taras", taras.password);
  const ivan = { ...taras, username: "ivan" };

  // The role is checked before the body, so an invalid body gives 403 too.
  for (const body of [ivan, {}]) {
    const response = await addWorker(app, storekeeper, body);

    expect(response.status).toBe(403);
    expect(response.body).toEqual({
      error: {
        code: "FORBIDDEN",
        message: "Only an admin can do this",
      },
    });
  }
  expect((await logIn(app, "ivan", ivan.password)).status).toBe(401);
});

test("a request without a cookie cannot add a worker", async () => {
  const { app } = await setUp();

  const response = await addWorker(app, "", taras);

  expect(response.status).toBe(401);
  expect(response.body.error.code).toBe("UNAUTHENTICATED");
  expect((await logIn(app, "taras", taras.password)).status).toBe(401);
});

test("a username is stored in lowercase and is unique in any letter case", async () => {
  const { app, admin } = await setUp();

  const added = await addWorker(app, admin, { ...taras, username: "Taras" });
  expect(added.status).toBe(201);
  expect(added.body.username).toBe("taras");

  for (const username of ["taras", "TARAS"]) {
    const response = await addWorker(app, admin, {
      username,
      password: "another long password",
      role: "admin",
    });

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: { code: "USERNAME_TAKEN", message: "This username is taken" },
    });
  }
  const login = await logIn(app, "taras", taras.password);
  expect(login.body).toEqual(added.body);
});

test.each([
  ["no username", { ...taras, username: undefined }, "username"],
  ["a non-string username", { ...taras, username: 12345 }, "username"],
  ["a short username", { ...taras, username: "ta" }, "username"],
  ["a long username", { ...taras, username: "t".repeat(33) }, "username"],
  ["a forbidden character", { ...taras, username: "taras k" }, "username"],
  ["no password", { ...taras, password: undefined }, "password"],
  [
    "a non-string password",
    { ...taras, password: [taras.password] },
    "password",
  ],
  ["a short password", { ...taras, password: "a".repeat(11) }, "password"],
  ["a long password", { ...taras, password: "a".repeat(129) }, "password"],
  ["no role", { ...taras, role: undefined }, "role"],
  ["a non-string role", { ...taras, role: ["admin"] }, "role"],
  ["an unknown role", { ...taras, role: "owner" }, "role"],
  ["an array instead of an object", [taras], "username"],
  ["no body", undefined, "username"],
])("adding a worker with %s returns 400", async (_case, body, field) => {
  const { app, admin } = await setUp();

  const response = await addWorker(app, admin, body);

  expect(response.status).toBe(400);
  expect(response.body.error.code).toBe("VALIDATION_ERROR");
  expect(response.body.error.message).toContain(`Invalid ${field}`);
});

test("the database contains no plain password of an added worker", async () => {
  const { db, app, admin } = await setUp();

  await addWorker(app, admin, taras);

  const rows = db.select().from(workers).all();
  expect(rows).toHaveLength(2);
  expect(JSON.stringify(rows)).not.toContain(taras.password);
});
