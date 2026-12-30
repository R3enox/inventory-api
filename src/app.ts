import express, { type Express } from "express";
import type { Database } from "./db/database.js";
import { errorHandler, notFoundHandler } from "./errors.js";
import { healthRoutes } from "./health/health.routes.js";

export function createApp(db: Database): Express {
  const app = express();

  app.use(healthRoutes(db));

  // Must stay last: they handle whatever the routes above did not.
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
