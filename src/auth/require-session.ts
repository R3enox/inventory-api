import type { RequestHandler } from "express";
import type { Database } from "../db/database.js";
import { sendError } from "../errors.js";
import { readSessionCookie } from "./session-cookie.js";
import { findSessionRole, type Role } from "./sessions.js";

/**
 * Lets only requests with a valid session through to the routes after it.
 * Stores the worker's role in `res.locals.role`.
 */
export function requireSession(db: Database): RequestHandler {
  return (req, res, next) => {
    const token = readSessionCookie(req);
    const role = token ? findSessionRole(db, token) : undefined;
    if (!role) {
      sendError(res, 401, "UNAUTHENTICATED", "Authentication required");
      return;
    }
    res.locals.role = role;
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
