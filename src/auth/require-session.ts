import type { RequestHandler } from "express";
import type { Database } from "../db/database.js";
import { sendError } from "../errors.js";
import { readSessionCookie } from "./session-cookie.js";
import { findSessionWorker, type Role } from "./sessions.js";

/**
 * Lets only requests with a valid session through to the routes after it.
 * Stores the worker's id and role in `res.locals.workerId` and `res.locals.role`.
 */
export function requireSession(db: Database): RequestHandler {
  return (req, res, next) => {
    const token = readSessionCookie(req);
    const worker = token ? findSessionWorker(db, token) : undefined;
    if (!worker) {
      sendError(res, 401, "UNAUTHENTICATED", "Authentication required");
      return;
    }
    res.locals.workerId = worker.id;
    res.locals.role = worker.role;
    next();
  };
}

/** Lets only admins through. Must run after `requireSession`. */
export const requireAdmin: RequestHandler = (_req, res, next) => {
  const role: Role | undefined = res.locals.role;
  if (role !== "admin") {
    sendError(res, 403, "FORBIDDEN", "Only an admin can do this");
    return;
  }
  next();
};
