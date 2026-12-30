import express, { type Express } from "express";
import { loginRoutes, logoutRoutes } from "./auth/auth.routes.js";
import { requireSession } from "./auth/require-session.js";
import type { Database } from "./db/database.js";
import { errorHandler, notFoundHandler } from "./errors.js";
import { healthRoutes } from "./health/health.routes.js";
import { movementsRoutes } from "./movements/movements.routes.js";
import { productsRoutes } from "./products/products.routes.js";
import { workersRoutes } from "./workers/workers.routes.js";

export function createApp(
  db: Database,
  { cookieSecure = true }: { cookieSecure?: boolean } = {},
): Express {
  const app = express();

  // Available without authentication.
  app.use(healthRoutes(db));
  app.use(loginRoutes(db, cookieSecure));

  // Every route added below requires a valid session.
  app.use(requireSession(db));
  app.use(logoutRoutes(db, cookieSecure));
  app.use(workersRoutes(db));
  app.use(productsRoutes(db));
  app.use(movementsRoutes(db));

  // Must stay last: they handle whatever the routes above did not.
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
