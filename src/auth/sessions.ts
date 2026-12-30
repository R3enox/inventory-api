import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, lte } from "drizzle-orm";
import type { Database } from "../db/database.js";
import { sessions, workers } from "../db/schema.js";

export const sessionLifetimeMs = 7 * 24 * 60 * 60 * 1000;

export type Role = typeof workers.$inferSelect.role;

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/**
 * Starts a session for the worker and returns its token. Deletes the session
 * of `replacedToken`, if there is one, and all expired sessions.
 */
export function startSession(
  db: Database,
  workerId: number,
  replacedToken: string | undefined,
): string {
  const token = randomBytes(32).toString("base64url");
  const now = Date.now();
  db.transaction((tx) => {
    tx.delete(sessions)
      .where(lte(sessions.expiresAt, new Date(now)))
      .run();
    if (replacedToken) {
      tx.delete(sessions)
        .where(eq(sessions.tokenHash, hashToken(replacedToken)))
        .run();
    }
    tx.insert(sessions)
      .values({
        tokenHash: hashToken(token),
        workerId,
        expiresAt: new Date(now + sessionLifetimeMs),
      })
      .run();
  });
  return token;
}

export function endSession(db: Database, token: string): void {
  db.delete(sessions)
    .where(eq(sessions.tokenHash, hashToken(token)))
    .run();
}

/** Returns the worker with this token, if its session is valid. */
export function findSessionWorker(
  db: Database,
  token: string,
): { id: number; role: Role } | undefined {
  return db
    .select({ id: workers.id, role: workers.role })
    .from(sessions)
    .innerJoin(workers, eq(sessions.workerId, workers.id))
    .where(
      and(
        eq(sessions.tokenHash, hashToken(token)),
        gt(sessions.expiresAt, new Date()),
      ),
    )
    .get();
}
