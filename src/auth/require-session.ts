import type { RequestHandler } from "express";
import type { Database } from "../db/database.js";
import { sendError } from "../errors.js";
import { readSessionCookie } from "./session-cookie.js";
import { isValidSession } from "./sessions.js";

/** Lets only requests with a valid session through to the routes after it. */
export function requireSession(db: Database): RequestHandler {
  return (req, res, next) => {
    const token = readSessionCookie(req);
    if (!token || !isValidSession(db, token)) {
      sendError(res, 401, "UNAUTHENTICATED", "Authentication required");
      return;
    }
    next();
  };
}
