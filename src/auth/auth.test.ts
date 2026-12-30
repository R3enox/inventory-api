import request from "supertest";
import { expect, onTestFinished, test, vi } from "vitest";
import { createApp } from "../app.js";
import { openDatabase } from "../db/database.js";
import { sessions, workers } from "../db/schema.js";
import { createFirstAdmin } from "../workers/create-first-admin.js";

const password = "correct horse battery";
const day = 24 * 60 * 60 * 1000;

async function setUp(options?: Parameters<typeof createApp>[1]) {
  const db = openDatabase(":memory:");
  onTestFinished(() => {
    db.$client.close();
  });
  await createFirstAdmin(db, { username: "olena", password });
  return { db, app: createApp(db, options) };
}

type App = ReturnType<typeof createApp>;

function logIn(app: App, cookie = "") {
  return request(app)
    .post("/auth/login")
    .set("Cookie", cookie)
    .send({ username: "olena", password });
}

/** The `session=<token>` part of the response's Set-Cookie header. */
function sessionCookie(response: request.Response): string {
  const cookie = response.get("Set-Cookie")?.[0]?.split(";")[0];
  if (!cookie) {
    throw new Error("The response sets no cookie");
  }
  return cookie;
}

const unauthenticated = {
  error: { code: "UNAUTHENTICATED", message: "Authentication required" },
};

test("login returns the worker and sets a seven-day session cookie", async () => {
  const { app } = await setUp();

  const response = await logIn(app);

  expect(response.status).toBe(200);
  expect(response.body).toEqual({
    id: expect.any(Number),
    username: "olena",
    role: "admin",
  });
  const setCookie = response.get("Set-Cookie") ?? [];
  expect(setCookie).toHaveLength(1);
  const [token, ...attributes] = (setCookie[0] ?? "").split("; ");
  expect(token).toMatch(/^session=.{43,}$/);
  expect(attributes).toEqual(
    expect.arrayContaining([
      "HttpOnly",
      "Secure",
      "SameSite=Strict",
      "Path=/",
      "Max-Age=604800",
    ]),
  );
});

test("the session cookie has no Secure attribute when it is turned off", async () => {
  const { app } = await setUp({ cookieSecure: false });

  const response = await logIn(app);

  expect(response.status).toBe(200);
  expect(response.get("Set-Cookie")?.[0]).toMatch(/^session=/);
  expect(response.get("Set-Cookie")?.[0]).not.toMatch(/secure/i);
});

test("login ignores the letter case of the username", async () => {
  const { app } = await setUp();

  const response = await request(app)
    .post("/auth/login")
    .send({ username: "OLena", password });

  expect(response.status).toBe(200);
  expect(response.body.username).toBe("olena");
});

test("a wrong password and an unknown username give the same 401", async () => {
  const { app } = await setUp();

  for (const credentials of [
    { username: "olena", password: "wrong password" },
    { username: "nobody", password },
  ]) {
    const response = await request(app).post("/auth/login").send(credentials);

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      error: {
        code: "INVALID_CREDENTIALS",
        message: "Invalid username or password",
      },
    });
    expect(response.get("Set-Cookie")).toBeUndefined();
  }
});

test.each([
  ["no username", { password }],
  ["no password", { username: "olena" }],
  ["a non-string username", { username: 1, password }],
  ["a non-string password", { username: "olena", password: [password] }],
  ["an array instead of an object", [{ username: "olena", password }]],
  ["no body", undefined],
])("login with %s returns 400", async (_case, body) => {
  const { app } = await setUp();

  const response = await request(app).post("/auth/login").send(body);

  expect(response.status).toBe(400);
  expect(response.body.error.code).toBe("VALIDATION_ERROR");
});

test.each(["{", "null"])(
  "login with the JSON body %s returns 400",
  async (body) => {
    const { app } = await setUp();

    const response = await request(app)
      .post("/auth/login")
      .type("json")
      .send(body);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  },
);

test("the database contains no plain password or token", async () => {
  const { db, app } = await setUp();

  const token = sessionCookie(await logIn(app)).replace("session=", "");

  const stored = JSON.stringify([
    db.select().from(workers).all(),
    db.select().from(sessions).all(),
  ]);
  expect(db.select().from(sessions).all()).toHaveLength(1);
  expect(stored).not.toContain(password);
  expect(stored).not.toContain(token);
});

function getUnknown(app: App, cookie = "") {
  return request(app).get("/unknown").set("Cookie", cookie);
}

test.each([
  ["no cookie", ""],
  ["an unknown token", "session=unknown"],
  ["an empty token", "session="],
  ["another cookie only", "theme=dark"],
])("a request with %s returns 401", async (_case, cookie) => {
  const { app } = await setUp();

  const response = await getUnknown(app, cookie);

  expect(response.status).toBe(401);
  expect(response.body).toEqual(unauthenticated);
});

test("a session cookie is found among other cookies", async () => {
  const { app } = await setUp();
  const cookie = sessionCookie(await logIn(app));

  const response = await getUnknown(app, `theme=dark; ${cookie}; lang=uk`);

  expect(response.status).toBe(404);
});

test("a session ends seven days after login even if it was used", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  onTestFinished(() => {
    vi.useRealTimers();
  });
  const { app } = await setUp();
  const loggedInAt = Date.now();
  const cookie = sessionCookie(await logIn(app));

  vi.setSystemTime(loggedInAt + 7 * day - 1);
  expect((await getUnknown(app, cookie)).status).toBe(404);

  vi.setSystemTime(loggedInAt + 7 * day);
  const response = await getUnknown(app, cookie);
  expect(response.status).toBe(401);
  expect(response.body).toEqual(unauthenticated);
});

test("a worker can have sessions on several clients", async () => {
  const { app } = await setUp();

  const first = sessionCookie(await logIn(app));
  const second = sessionCookie(await logIn(app));

  expect((await getUnknown(app, first)).status).toBe(404);
  expect((await getUnknown(app, second)).status).toBe(404);
});

test("login replaces the session that the request carries", async () => {
  const { db, app } = await setUp();
  const other = sessionCookie(await logIn(app));
  const old = sessionCookie(await logIn(app));

  const current = sessionCookie(await logIn(app, old));

  expect((await getUnknown(app, old)).status).toBe(401);
  expect((await getUnknown(app, current)).status).toBe(404);
  expect((await getUnknown(app, other)).status).toBe(404);
  expect(db.select().from(sessions).all()).toHaveLength(2);
});

test("a failed login keeps the session that the request carries", async () => {
  const { app } = await setUp();
  const cookie = sessionCookie(await logIn(app));

  await request(app)
    .post("/auth/login")
    .set("Cookie", cookie)
    .send({ username: "olena", password: "wrong password" });

  expect((await getUnknown(app, cookie)).status).toBe(404);
});

test("login deletes expired sessions and keeps the valid ones", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  onTestFinished(() => {
    vi.useRealTimers();
  });
  const { db, app } = await setUp();
  const start = Date.now();
  await logIn(app);
  vi.setSystemTime(start + day);
  const valid = sessionCookie(await logIn(app));

  vi.setSystemTime(start + 7 * day);
  await logIn(app);

  expect(db.select().from(sessions).all()).toHaveLength(2);
  expect((await getUnknown(app, valid)).status).toBe(404);
});

function logOut(app: App, cookie = "") {
  return request(app).post("/auth/logout").set("Cookie", cookie);
}

test("logout ends the session and clears the cookie", async () => {
  const { app } = await setUp();
  const cookie = sessionCookie(await logIn(app));

  const response = await logOut(app, cookie);

  expect(response.status).toBe(204);
  expect(response.text).toBe("");
  const setCookie = response.get("Set-Cookie") ?? [];
  expect(setCookie).toHaveLength(1);
  const [cleared, ...attributes] = (setCookie[0] ?? "").split("; ");
  expect(cleared).toBe("session=");
  expect(attributes).toEqual(
    expect.arrayContaining([
      "HttpOnly",
      "Secure",
      "SameSite=Strict",
      "Path=/",
      "Expires=Thu, 01 Jan 1970 00:00:00 GMT",
    ]),
  );
  const afterLogout = await getUnknown(app, cookie);
  expect(afterLogout.status).toBe(401);
  expect(afterLogout.body).toEqual(unauthenticated);
});

test("logout without a valid session returns 401", async () => {
  const { app } = await setUp();
  const loggedOut = sessionCookie(await logIn(app));
  await logOut(app, loggedOut);

  for (const cookie of ["", loggedOut]) {
    const response = await logOut(app, cookie);

    expect(response.status).toBe(401);
    expect(response.body).toEqual(unauthenticated);
  }
});

test("logout keeps the worker's sessions on other clients", async () => {
  const { db, app } = await setUp();
  const other = sessionCookie(await logIn(app));
  const [otherSession] = db.select().from(sessions).all();
  const current = sessionCookie(await logIn(app));

  await logOut(app, current);

  const response = await getUnknown(app, other);
  expect(response.status).toBe(404);
  expect(response.body.error.code).toBe("NOT_FOUND");
  expect(db.select().from(sessions).all()).toEqual([otherSession]);
});
