import { eq, getTableColumns, sql } from "drizzle-orm";
import type { Database } from "../db/database.js";
import { movements, products } from "../db/schema.js";

/** Receipts minus write-offs. It is `0` for a product without movements. */
const stock = sql<number>`coalesce(sum(case ${movements.type} when 'receipt' then ${movements.quantity} else -${movements.quantity} end), 0)`;

/** Selects products with their stock. Accepts a transaction too. */
export function selectProducts(db: Pick<Database, "select">) {
  return db
    .select({ ...getTableColumns(products), stock })
    .from(products)
    .leftJoin(movements, eq(movements.productId, products.id))
    .groupBy(products.id);
}

export function findProduct(db: Pick<Database, "select">, id: number) {
  return selectProducts(db).where(eq(products.id, id)).get();
}

export type ProductWithStock = ReturnType<
  ReturnType<typeof selectProducts>["all"]
>[number];
