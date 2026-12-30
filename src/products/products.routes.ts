import { asc, eq } from "drizzle-orm";
import express, { type Response, Router } from "express";
import { requireAdmin } from "../auth/require-session.js";
import type { Database } from "../db/database.js";
import { products } from "../db/schema.js";
import { notFoundHandler, sendError } from "../errors.js";
import {
  isUnit,
  isValidName,
  isValidQuantity,
  isValidSku,
  nameRule,
  normalizeSku,
  quantityRule,
  skuRule,
  unitRule,
} from "./product-fields.js";

/** Must be added after `requireSession`. */
export function productsRoutes(db: Database): Router {
  const router = Router();

  router.get("/products", (_req, res) => {
    const all = db.select().from(products).orderBy(asc(products.sku)).all();
    res.json(all.map(toProductResponse));
  });

  router.get("/products/:id", (req, res, next) => {
    const id = parseId(req.params.id);
    const product =
      id && db.select().from(products).where(eq(products.id, id)).get();
    if (!product) {
      notFoundHandler(req, res, next);
      return;
    }
    res.json(toProductResponse(product));
  });

  router.post("/products", requireAdmin, express.json(), (req, res) => {
    const { name, sku, unit, minimumStock = null } = req.body ?? {};
    const trimmedName = typeof name === "string" ? name.trim() : "";
    if (!isValidName(trimmedName)) {
      sendInvalid(res, "name", nameRule);
      return;
    }
    if (typeof sku !== "string" || !isValidSku(sku)) {
      sendInvalid(res, "sku", skuRule);
      return;
    }
    if (!isUnit(unit)) {
      sendInvalid(res, "unit", unitRule);
      return;
    }
    if (minimumStock !== null && !isValidQuantity(minimumStock)) {
      sendInvalid(res, "minimumStock", `null or ${quantityRule}`);
      return;
    }

    // The unique index decides whether the SKU is taken.
    const [product] = db
      .insert(products)
      .values({
        name: trimmedName,
        sku: normalizeSku(sku),
        unit,
        minimumStock,
      })
      .onConflictDoNothing({ target: products.sku })
      .returning()
      .all();
    if (!product) {
      sendError(res, 409, "SKU_TAKEN", "This SKU is taken");
      return;
    }
    res.status(201).json(toProductResponse(product));
  });

  return router;
}

/** Returns `undefined` unless the id is a positive integer. */
function parseId(id: string): number | undefined {
  return /^[1-9][0-9]*$/.test(id) ? Number(id) : undefined;
}

function toProductResponse(product: typeof products.$inferSelect) {
  // There are no movements yet, so the stock of every product is 0.
  const stock = 0;
  const { minimumStock } = product;
  return {
    ...product,
    stock,
    needsReordering: minimumStock !== null && stock < minimumStock,
  };
}

function sendInvalid(res: Response, field: string, rule: string): void {
  sendError(res, 400, "VALIDATION_ERROR", `Invalid ${field}: expected ${rule}`);
}
