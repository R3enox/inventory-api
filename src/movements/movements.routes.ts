import { desc, eq } from "drizzle-orm";
import express, { Router } from "express";
import type { Database } from "../db/database.js";
import { movements, workers } from "../db/schema.js";
import { notFoundHandler, sendError, sendInvalid } from "../errors.js";
import { parseId } from "../parse-id.js";
import { isValidQuantity, quantityRule } from "../products/product-fields.js";
import { findProduct } from "../products/products-with-stock.js";
import {
  commentRule,
  isMovementType,
  isValidComment,
  movementTypeRule,
} from "./movement-fields.js";

/** Must be added after `requireSession`. */
export function movementsRoutes(db: Database): Router {
  const router = Router();

  router.post("/products/:id/movements", express.json(), (req, res, next) => {
    const { type, quantity, comment = null } = req.body ?? {};
    if (!isMovementType(type)) {
      sendInvalid(res, "type", movementTypeRule);
      return;
    }
    if (!isValidQuantity(quantity)) {
      sendInvalid(res, "quantity", quantityRule);
      return;
    }
    const trimmedComment = typeof comment === "string" ? comment.trim() : "";
    if (comment !== null && !isValidComment(trimmedComment)) {
      sendInvalid(res, "comment", `null or ${commentRule}`);
      return;
    }

    const productId = parseId(req.params.id);
    const workerId: number = res.locals.workerId;
    // One transaction, so the stock cannot change between the check and the insert.
    const result = db.transaction((tx) => {
      const product = productId && findProduct(tx, productId);
      if (!product) {
        return "NOT_FOUND";
      }
      if (type === "write_off" && quantity > product.stock) {
        return "INSUFFICIENT_STOCK";
      }
      const { id } = tx
        .insert(movements)
        .values({
          productId: product.id,
          type,
          quantity,
          comment: comment === null ? null : trimmedComment,
          workerId,
          createdAt: new Date(),
        })
        .returning({ id: movements.id })
        .get();
      return selectMovements(tx).where(eq(movements.id, id)).get();
    });
    if (result === "NOT_FOUND") {
      notFoundHandler(req, res, next);
      return;
    }
    if (result === "INSUFFICIENT_STOCK") {
      sendError(
        res,
        409,
        "INSUFFICIENT_STOCK",
        "There is not enough stock for this write-off",
      );
      return;
    }
    res.status(201).json(result);
  });

  router.get("/products/:id/movements", (req, res, next) => {
    const productId = parseId(req.params.id);
    if (!productId || !findProduct(db, productId)) {
      notFoundHandler(req, res, next);
      return;
    }
    const history = selectMovements(db)
      .where(eq(movements.productId, productId))
      .orderBy(desc(movements.createdAt), desc(movements.id))
      .all();
    res.json(history);
  });

  return router;
}

/** Selects movements in the form in which the API returns them. */
function selectMovements(db: Pick<Database, "select">) {
  return db
    .select({
      id: movements.id,
      productId: movements.productId,
      type: movements.type,
      quantity: movements.quantity,
      comment: movements.comment,
      worker: { id: workers.id, username: workers.username },
      createdAt: movements.createdAt,
    })
    .from(movements)
    .innerJoin(workers, eq(movements.workerId, workers.id));
}
