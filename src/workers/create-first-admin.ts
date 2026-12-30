import { eq } from "drizzle-orm";
import { hashPassword } from "../auth/password.js";
import type { Database } from "../db/database.js";
import { workers } from "../db/schema.js";
import {
  isValidPassword,
  isValidUsername,
  normalizeUsername,
  passwordRule,
  usernameRule,
} from "./credentials.js";

interface Credentials {
  username: string;
  password: string;
}

/** Reads the first admin's credentials and checks them against the rules. */
export function readAdminCredentials(env: NodeJS.ProcessEnv): Credentials {
  const { ADMIN_USERNAME = "", ADMIN_PASSWORD = "" } = env;
  if (!isValidUsername(ADMIN_USERNAME)) {
    throw new Error(`Invalid ADMIN_USERNAME: expected ${usernameRule}`);
  }
  if (!isValidPassword(ADMIN_PASSWORD)) {
    throw new Error(`Invalid ADMIN_PASSWORD: expected ${passwordRule}`);
  }
  return {
    username: normalizeUsername(ADMIN_USERNAME),
    password: ADMIN_PASSWORD,
  };
}

/** Creates the first admin. Fails if any admin already exists. */
export async function createFirstAdmin(
  db: Database,
  { username, password }: Credentials,
): Promise<void> {
  const passwordHash = await hashPassword(password);
  db.transaction((tx) => {
    if (tx.select().from(workers).where(eq(workers.role, "admin")).get()) {
      throw new Error("An admin already exists");
    }
    tx.insert(workers)
      .values({ username, passwordHash, role: "admin", createdAt: new Date() })
      .run();
  });
}
