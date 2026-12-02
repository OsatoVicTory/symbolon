/**
 * The key file a guardian loads in the browser to open their share. It holds
 * only the 32-byte seed both encryption key pairs derive from, never the
 * mnemonic, and is written readable by its owner only.
 */
import { existsSync, writeFileSync } from "node:fs";

export const KEY_FILE_KIND = "symbolon-key-file";

export interface KeyFile {
  kind: typeof KEY_FILE_KIND;
  version: 1;
  chainId: string;
  address: string;
  /** Hex of the 32-byte seed. */
  seed: string;
}

export function keyFileJson(chainId: string, address: string, seed: Uint8Array): string {
  if (seed.length !== 32) throw new Error("A key file seed is 32 bytes");
  const file: KeyFile = { kind: KEY_FILE_KIND, version: 1, chainId, address, seed: Buffer.from(seed).toString("hex") };
  return `${JSON.stringify(file, null, 2)}\n`;
}

export function writeKeyFile(path: string, json: string, overwrite = false): void {
  if (existsSync(path) && !overwrite) throw new Error(`${path} already exists; move it away first.`);
  writeFileSync(path, json, { mode: 0o600 });
}
