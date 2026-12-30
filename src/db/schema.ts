import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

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
