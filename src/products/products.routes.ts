import { asc } from "drizzle-orm";
import express, { Router } from "express";
import { requireAdmin } from "../auth/require-session.js";
import type { Database } from "../db/database.js";
import { products } from "../db/schema.js";
import { notFoundHandler, sendError, sendInvalid } from "../errors.js";
import { parseId } from "../parse-id.js";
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
import {
  findProduct,
  type ProductWithStock,
  selectProducts,
} from "./products-with-stock.js";

/** Must be added after `requireSession`. */
export function productsRoutes(db: Database): Router {
  const router = Router();

  router.get("/products", (_req, res) => {
    const all = selectProducts(db).orderBy(asc(products.sku)).all();
    res.json(all.map(toProductResponse));
  });

  router.get("/products/:id", (req, res, next) => {
    const id = parseId(req.params.id);
    const product = id && findProduct(db, id);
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
    res.status(201).json(toProductResponse({ ...product, stock: 0 }));
  });

  return router;
}

function toProductResponse(product: ProductWithStock) {
  const { stock, minimumStock } = product;
  return {
    ...product,
    needsReordering: minimumStock !== null && stock < minimumStock,
  };
}
