export const usernameRule =
  "3 to 32 characters: Latin letters, digits, '.', '_' and '-'";
export const passwordRule = "12 to 128 characters";

export function isValidUsername(username: string): boolean {
  return /^[A-Za-z0-9._-]{3,32}$/.test(username);
}

export function isValidPassword(password: string): boolean {
  // Spread counts characters; `length` counts an emoji as two.
  const { length } = [...password];
  return length >= 12 && length <= 128;
}

/** Usernames are stored in this form, so their letter case does not matter. */
export function normalizeUsername(username: string): string {
  return username.toLowerCase();
}
