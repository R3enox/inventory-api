/** Reads an id from the address. Returns `undefined` unless the id is a positive integer. */
export function parseId(id: string): number | undefined {
  return /^[1-9][0-9]*$/.test(id) ? Number(id) : undefined;
}
