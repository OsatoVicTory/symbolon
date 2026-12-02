import { describe, expect, it } from "vitest";

import { encryptAndSplit, parseShare, rebuildSecret, shareBytes } from "../src/features/backup/encryptAndSplit";

const SECRET = "demo data: abandon ability able about above absent absorb abstract absurd abuse access accident";

describe("encrypt, split and rebuild", () => {
  it("makes three shares; any two rebuild the secret", async () => {
    const shares = await encryptAndSplit(SECRET, 7n);
    expect(shares).toHaveLength(3);
    expect(shares.every((s) => s.backupId === "7")).toBe(true);
    for (const [a, b] of [[0, 1], [0, 2], [1, 2]]) {
      expect(await rebuildSecret(shares[a], shares[b])).toBe(SECRET);
    }
  });

  it("never puts the secret in a share in the clear", async () => {
    const shares = await encryptAndSplit(SECRET, 1n);
    for (const s of shares) expect(new TextDecoder().decode(shareBytes(s))).not.toContain("abandon");
  });

  it("refuses one share twice, shares of different backups and a corrupted share", async () => {
    const a = await encryptAndSplit(SECRET, 1n);
    const b = await encryptAndSplit(SECRET, 1n);
    await expect(rebuildSecret(a[0], a[0])).rejects.toThrow(/don't rebuild/);
    await expect(rebuildSecret(a[0], b[1])).rejects.toThrow(/don't rebuild/);
    const bad = { ...a[1], keyShare: btoa(String.fromCharCode(...new Uint8Array(33).fill(1))) };
    await expect(rebuildSecret(a[0], bad)).rejects.toThrow(/don't rebuild/);
  });

  it("round-trips a share through its bytes and refuses junk", async () => {
    const [s] = await encryptAndSplit(SECRET, 2n);
    expect(parseShare(shareBytes(s))).toEqual(s);
    expect(() => parseShare(new TextEncoder().encode("{}"))).toThrow();
    expect(() => parseShare(new TextEncoder().encode("not json"))).toThrow();
  });

  it("refuses an empty or oversized secret", async () => {
    await expect(encryptAndSplit("", 1n)).rejects.toThrow(/Enter the secret/);
    await expect(encryptAndSplit("x".repeat(4097), 1n)).rejects.toThrow(/larger than/);
  });
});
