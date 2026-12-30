import { and, asc, eq, ne } from "drizzle-orm";
import express, { Router } from "express";
import { requireAdmin } from "../auth/require-session.js";
import type { Database } from "../db/database.js";
import { movements, products } from "../db/schema.js";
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

  router.patch<{ id: string }>(
    "/products/:id",
    requireAdmin,
    express.json(),
    (req, res, next) => {
      // A field that was not sent is `undefined` and stays the same.
      const { name, sku, unit, minimumStock } = req.body ?? {};
      if ([name, sku, unit, minimumStock].every((v) => v === undefined)) {
        sendError(
          res,
          400,
          "VALIDATION_ERROR",
          "Expected at least one of name, sku, unit and minimumStock",
        );
        return;
      }
      const trimmedName = typeof name === "string" ? name.trim() : "";
      if (name !== undefined && !isValidName(trimmedName)) {
        sendInvalid(res, "name", nameRule);
        return;
      }
      if (sku !== undefined && (typeof sku !== "string" || !isValidSku(sku))) {
        sendInvalid(res, "sku", skuRule);
        return;
      }
      if (unit !== undefined && !isUnit(unit)) {
        sendInvalid(res, "unit", unitRule);
        return;
      }
      if (
        minimumStock !== undefined &&
        minimumStock !== null &&
        !isValidQuantity(minimumStock)
      ) {
        sendInvalid(res, "minimumStock", `null or ${quantityRule}`);
        return;
      }

      const id = parseId(req.params.id);
      // One transaction, so nothing can change between the checks and the update.
      const result = db.transaction((tx) => {
        const product = id && findProduct(tx, id);
        if (!product) {
          return "NOT_FOUND";
        }
        if (
          unit !== undefined &&
          unit !== product.unit &&
          hasMovements(tx, product.id)
        ) {
          return "UNIT_LOCKED";
        }
        const newSku = sku === undefined ? undefined : normalizeSku(sku);
        if (newSku !== undefined && isSkuOfAnother(tx, newSku, product.id)) {
          return "SKU_TAKEN";
        }
        const changes = {
          name: name === undefined ? undefined : trimmedName,
          sku: newSku,
          unit,
          minimumStock,
        };
        const changed = tx
          .update(products)
          .set(changes)
          .where(eq(products.id, product.id))
          .returning()
          .get();
        return { ...changed, stock: product.stock };
      });
      if (result === "NOT_FOUND") {
        notFoundHandler(req, res, next);
        return;
      }
      if (result === "UNIT_LOCKED") {
        sendError(
          res,
          409,
          "UNIT_LOCKED",
          "The unit of a product with movements cannot change",
        );
        return;
      }
      if (result === "SKU_TAKEN") {
        sendError(res, 409, "SKU_TAKEN", "This SKU is taken");
        return;
      }
      res.json(toProductResponse(result));
    },
  );

  router.delete<{ id: string }>(
    "/products/:id",
    requireAdmin,
    (req, res, next) => {
      const id = parseId(req.params.id);
      // One transaction, so no movement can appear between the check and the deletion.
      const result = db.transaction((tx) => {
        const product = id && findProduct(tx, id);
        if (!product) {
          return "NOT_FOUND";
        }
        if (hasMovements(tx, product.id)) {
          return "PRODUCT_HAS_MOVEMENTS";
        }
        tx.delete(products).where(eq(products.id, product.id)).run();
        return "DELETED";
      });
      if (result === "NOT_FOUND") {
        notFoundHandler(req, res, next);
        return;
      }
      if (result === "PRODUCT_HAS_MOVEMENTS") {
        sendError(
          res,
          409,
          "PRODUCT_HAS_MOVEMENTS",
          "A product with movements cannot be deleted",
        );
        return;
      }
      res.status(204).end();
    },
  );

  return router;
}

function hasMovements(db: Pick<Database, "select">, productId: number) {
  const movement = db
    .select({ id: movements.id })
    .from(movements)
    .where(eq(movements.productId, productId))
    .limit(1)
    .get();
  return movement !== undefined;
}

/** Whether a product other than `productId` has this SKU. Expects a normalized SKU. */
function isSkuOfAnother(
  db: Pick<Database, "select">,
  sku: string,
  productId: number,
) {
  const other = db
    .select({ id: products.id })
    .from(products)
    .where(and(eq(products.sku, sku), ne(products.id, productId)))
    .get();
  return other !== undefined;
}

function toProductResponse(product: ProductWithStock) {
  const { stock, minimumStock } = product;
  return {
    ...product,
    needsReordering: minimumStock !== null && stock < minimumStock,
  };
}
