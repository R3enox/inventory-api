import {
  type AnySQLiteColumn,
  index,
  integer,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";

// After a change, run `npm run db:generate`.

export const workers = sqliteTable("workers", {
  id: integer("id").primaryKey(),
  username: text("username").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: text("role", { enum: ["admin", "storekeeper"] }).notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
});

export const sessions = sqliteTable("sessions", {
  tokenHash: text("token_hash").primaryKey(),
  workerId: integer("worker_id")
    .notNull()
    .references(() => workers.id, { onDelete: "cascade" }),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
});

export const products = sqliteTable("products", {
  id: integer("id").primaryKey(),
  name: text("name").notNull(),
  sku: text("sku").notNull().unique(),
  unit: text("unit", { enum: ["pcs", "g", "ml"] }).notNull(),
  minimumStock: integer("minimum_stock"),
});

/** Rows are never changed or deleted: see docs/adr/0003-immutable-movements.md. */
export const movements = sqliteTable(
  "movements",
  {
    id: integer("id").primaryKey(),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id),
    type: text("type", { enum: ["receipt", "write_off"] }).notNull(),
    quantity: integer("quantity").notNull(),
    comment: text("comment"),
    /** The movement that this one reverses. Unique, so it is reversed only once. */
    reversesId: integer("reverses_id")
      .unique()
      .references((): AnySQLiteColumn => movements.id),
    workerId: integer("worker_id")
      .notNull()
      .references(() => workers.id),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [index("movements_product_id_index").on(table.productId)],
);
