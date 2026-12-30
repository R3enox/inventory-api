import { eq } from "drizzle-orm";
import express, { Router } from "express";
import type { Database } from "../db/database.js";
import { workers } from "../db/schema.js";
import { sendError } from "../errors.js";
import { normalizeUsername } from "../workers/credentials.js";
import { verifyPassword } from "./password.js";
import {
  clearSessionCookie,
  readSessionCookie,
  setSessionCookie,
} from "./session-cookie.js";
import { endSession, startSession } from "./sessions.js";

export function loginRoutes(db: Database, cookieSecure: boolean): Router {
  const router = Router();

  router.post("/auth/login", express.json(), async (req, res) => {
    const { username, password } = req.body ?? {};
    if (typeof username !== "string" || typeof password !== "string") {
      sendError(
        res,
        400,
        "VALIDATION_ERROR",
        "username and password must be strings",
      );
      return;
    }

    const worker = db
      .select()
      .from(workers)
      .where(eq(workers.username, normalizeUsername(username)))
      .get();
    const passwordMatches = await verifyPassword(
      password,
      worker?.passwordHash,
    );
    if (!worker || !passwordMatches) {
      sendError(
        res,
        401,
        "INVALID_CREDENTIALS",
        "Invalid username or password",
      );
      return;
    }

    const token = startSession(db, worker.id, readSessionCookie(req));
    setSessionCookie(res, token, cookieSecure);
    res.json({ id: worker.id, username: worker.username, role: worker.role });
  });

  return router;
}

/** Must be added after `requireSession`. */
export function logoutRoutes(db: Database, cookieSecure: boolean): Router {
  const router = Router();

  router.post("/auth/logout", (req, res) => {
    const token = readSessionCookie(req);
    if (token) {
      endSession(db, token);
    }
    clearSessionCookie(res, cookieSecure);
    res.status(204).end();
  });

  return router;
}
