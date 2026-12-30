import express, { type Response, Router } from "express";
import { hashPassword } from "../auth/password.js";
import { requireAdmin } from "../auth/require-session.js";
import type { Database } from "../db/database.js";
import { workers } from "../db/schema.js";
import { sendError } from "../errors.js";
import {
  isValidPassword,
  isValidUsername,
  normalizeUsername,
  passwordRule,
  usernameRule,
} from "./credentials.js";

/** Must be added after `requireSession`. */
export function workersRoutes(db: Database): Router {
  const router = Router();

  router.post("/workers", requireAdmin, express.json(), async (req, res) => {
    const { username, password, role } = req.body ?? {};
    if (typeof username !== "string" || !isValidUsername(username)) {
      sendInvalid(res, "username", usernameRule);
      return;
    }
    if (typeof password !== "string" || !isValidPassword(password)) {
      sendInvalid(res, "password", passwordRule);
      return;
    }
    if (role !== "admin" && role !== "storekeeper") {
      sendInvalid(res, "role", "'admin' or 'storekeeper'");
      return;
    }

    const passwordHash = await hashPassword(password);
    // The unique index decides, so two simultaneous requests cannot both win.
    const [worker] = db
      .insert(workers)
      .values({
        username: normalizeUsername(username),
        passwordHash,
        role,
        createdAt: new Date(),
      })
      .onConflictDoNothing({ target: workers.username })
      .returning({
        id: workers.id,
        username: workers.username,
        role: workers.role,
      })
      .all();
    if (!worker) {
      sendError(res, 409, "USERNAME_TAKEN", "This username is taken");
      return;
    }
    res.status(201).json(worker);
  });

  return router;
}

function sendInvalid(res: Response, field: string, rule: string): void {
  sendError(res, 400, "VALIDATION_ERROR", `Invalid ${field}: expected ${rule}`);
}
