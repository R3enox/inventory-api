import type { movements } from "../db/schema.js";

type MovementType = typeof movements.$inferSelect.type;

export const movementTypeRule = "'receipt' or 'write_off'";
export const commentRule = "1 to 500 characters";

export function isMovementType(value: unknown): value is MovementType {
  return value === "receipt" || value === "write_off";
}

/** Expects a comment without spaces around it. */
export function isValidComment(comment: string): boolean {
  // Spread counts characters; `length` counts an emoji as two.
  const { length } = [...comment];
  return length >= 1 && length <= 500;
}
