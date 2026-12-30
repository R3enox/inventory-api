import {
  randomBytes,
  type ScryptOptions,
  scrypt,
  timingSafeEqual,
} from "node:crypto";

const saltLength = 16;
const keyLength = 32;
// An OWASP-recommended set that needs only 16 MiB of memory per hash.
// Changing it makes every stored hash invalid.
const options: ScryptOptions = { N: 2 ** 14, r: 8, p: 5 };

function deriveKey(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, keyLength, options, (error, key) => {
      if (error) {
        reject(error);
      } else {
        resolve(key);
      }
    });
  });
}

/** Returns `<salt>:<key>`, both in hex. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(saltLength);
  const key = await deriveKey(password, salt);
  return `${salt.toString("hex")}:${key.toString("hex")}`;
}

/**
 * Checks a password against a stored hash. Without a hash the result is always
 * false, but it takes as long, so timing does not reveal unknown usernames.
 */
export async function verifyPassword(
  password: string,
  storedHash: string | undefined,
): Promise<boolean> {
  if (storedHash === undefined) {
    await deriveKey(password, Buffer.alloc(saltLength));
    return false;
  }
  const [salt = "", key = ""] = storedHash.split(":");
  const actual = await deriveKey(password, Buffer.from(salt, "hex"));
  return timingSafeEqual(actual, Buffer.from(key, "hex"));
}
