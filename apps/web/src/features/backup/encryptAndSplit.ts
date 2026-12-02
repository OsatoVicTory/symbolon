/**
 * Encrypt first, then split the key: the secret is encrypted with AES-256-GCM
 * under a random key K, and K is split 2-of-3 (Shamir). Each guardian's share
 * carries one key share plus the encrypted secret.
 */
import { combine, split } from "shamir-secret-sharing";

import { MAX_SECRET_BYTES, checkSize } from "../../seal/limits";

export interface GuardianShare {
  kind: "guardian-share";
  version: 1;
  backupId: string;
  index: number;
  keyShare: string;
  iv: string;
  encryptedSecret: string;
}

const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/** A copy backed by a plain ArrayBuffer, as WebCrypto's types require. */
function buf(b: Uint8Array): Uint8Array<ArrayBuffer> {
  return new Uint8Array(b);
}

async function aesKey(raw: Uint8Array): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", buf(raw), "AES-GCM", false, ["encrypt", "decrypt"]);
}

/** Three shares for the next backup id; any two rebuild the secret. */
export async function encryptAndSplit(secret: string, backupId: bigint): Promise<GuardianShare[]> {
  const plain = new TextEncoder().encode(secret);
  if (plain.length === 0) throw new Error("Enter the secret to back up.");
  checkSize(plain.length, MAX_SECRET_BYTES, "secret");
  const k = crypto.getRandomValues(new Uint8Array(32));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  try {
    const encrypted = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aesKey(k), plain));
    const keyShares = await split(k, 3, 2);
    return keyShares.map((share, index) => ({
      kind: "guardian-share",
      version: 1,
      backupId: backupId.toString(),
      index,
      keyShare: b64(share),
      iv: b64(iv),
      encryptedSecret: b64(encrypted),
    }));
  } finally {
    k.fill(0);
    plain.fill(0);
  }
}

export class SharesDontRebuildError extends Error {
  constructor() {
    super("These shares don't rebuild the secret.");
    this.name = "SharesDontRebuildError";
  }
}

/** Rebuilds the secret from two shares; a wrong or corrupted share is refused by AES-GCM. */
export async function rebuildSecret(a: GuardianShare, b: GuardianShare): Promise<string> {
  if (a.index === b.index || a.backupId !== b.backupId || a.iv !== b.iv || a.encryptedSecret !== b.encryptedSecret) {
    throw new SharesDontRebuildError();
  }
  const k = await combine([unb64(a.keyShare), unb64(b.keyShare)]);
  try {
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: buf(unb64(a.iv)) }, await aesKey(k), buf(unb64(a.encryptedSecret)));
    return new TextDecoder().decode(plain);
  } catch {
    throw new SharesDontRebuildError();
  } finally {
    k.fill(0);
  }
}

export function parseShare(bytes: Uint8Array): GuardianShare {
  let s: unknown;
  try {
    s = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new SharesDontRebuildError();
  }
  const g = s as Partial<GuardianShare>;
  if (g.kind !== "guardian-share" || g.version !== 1 || typeof g.keyShare !== "string" || typeof g.iv !== "string") {
    throw new SharesDontRebuildError();
  }
  return g as GuardianShare;
}

export function shareBytes(share: GuardianShare): Uint8Array {
  return new TextEncoder().encode(JSON.stringify(share));
}
