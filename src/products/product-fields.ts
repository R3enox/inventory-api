import type { products } from "../db/schema.js";

type Unit = typeof products.$inferSelect.unit;

export const nameRule = "1 to 200 characters";
export const skuRule =
  "1 to 64 characters: Latin letters, digits, '.', '_', '-' and '/'";
export const unitRule = "'pcs', 'g' or 'ml'";
export const quantityRule = "a whole number from 1 to 1000000000";

/** Expects a name without spaces around it. */
export function isValidName(name: string): boolean {
  // Spread counts characters; `length` counts an emoji as two.
  const { length } = [...name];
  return length >= 1 && length <= 200;
}

export function isValidSku(sku: string): boolean {
  return /^[A-Za-z0-9._/-]{1,64}$/.test(sku);
}

/** SKUs are stored in this form, so their letter case does not matter. */
export function normalizeSku(sku: string): string {
  return sku.toUpperCase();
}

export function isUnit(value: unknown): value is Unit {
  return value === "pcs" || value === "g" || value === "ml";
}

export function isValidQuantity(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= 1_000_000_000
  );
}
