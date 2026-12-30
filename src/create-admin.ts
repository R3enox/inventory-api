import { loadConfig } from "./config.js";
import { openDatabase } from "./db/database.js";
import {
  createFirstAdmin,
  readAdminCredentials,
} from "./workers/create-first-admin.js";

try {
  // Checked first, so that invalid input does not even open the database.
  const credentials = readAdminCredentials(process.env);
  const db = openDatabase(loadConfig(process.env).databasePath);
  try {
    await createFirstAdmin(db, credentials);
    console.log(`Admin "${credentials.username}" created`);
  } finally {
    db.$client.close();
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
