export interface Config {
  port: number;
  databasePath: string;
  cookieSecure: boolean;
}

export function loadConfig(env: NodeJS.ProcessEnv): Config {
  return {
    port: parsePort(env.PORT || "3000"),
    databasePath: env.DATABASE_PATH || "./data/inventory.db",
    cookieSecure: parseCookieSecure(env.COOKIE_SECURE || "true"),
  };
}

function parsePort(value: string): number {
  const port = Number(value);
  if (!/^\d+$/.test(value) || port < 1 || port > 65535) {
    throw new Error(
      `Invalid PORT "${value}": expected an integer from 1 to 65535`,
    );
  }
  return port;
}

function parseCookieSecure(value: string): boolean {
  if (value !== "true" && value !== "false") {
    throw new Error(`Invalid COOKIE_SECURE "${value}": expected true or false`);
  }
  return value === "true";
}
