/** Size limits checked before anything is parsed, opened or decrypted. */

export const MAX_CARD_BYTES = 8 * 1024;
export const MAX_SHARE_BYTES = 16 * 1024;
export const MAX_KEY_FILE_BYTES = 64 * 1024;
export const MAX_SECRET_BYTES = 4 * 1024;

/** Every envelope Symbolon makes or opens uses this purpose string. */
export const SEAL_PURPOSE = "symbolon/v1";
export const COSMOS_CHAIN_ID = "qorechain-diana";

export class TooLargeError extends Error {
  constructor(what: string, limit: number) {
    super(`The ${what} is larger than ${limit} bytes.`);
    this.name = "TooLargeError";
  }
}

export function checkSize(bytes: number, limit: number, what: string): void {
  if (bytes > limit) throw new TooLargeError(what, limit);
}

/** Reads a user-picked file as text, refusing it before reading if it is too large. */
export async function readSmallFile(file: Blob, limit: number, what: string): Promise<string> {
  checkSize(file.size, limit, what);
  const text = await file.text();
  checkSize(new TextEncoder().encode(text).length, limit, what);
  return text;
}
