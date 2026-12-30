import { createApp } from "./app.js";
import { loadConfig } from "./config.js";
import { openDatabase } from "./db/database.js";
import { closeServer } from "./shutdown.js";

const config = loadConfig(process.env);
const db = openDatabase(config.databasePath);

const server = createApp(db, config).listen(config.port, (error) => {
  if (error) {
    throw error;
  }
  console.log(`Server listening on port ${config.port}`);
});

async function shutdown(): Promise<void> {
  await closeServer(server, 5000);
  db.$client.close();
}

process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
