import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { approvalText, randomNonce } from "../src/features/approve/approvalText";

const vectors = JSON.parse(
  readFileSync(new URL("../../contracts/test/vectors/texts.json", import.meta.url), "utf8"),
) as { approve: Record<string, string>[] };

describe("approval texts", () => {
  for (const v of vectors.approve) {
    it(`matches the shared vector ${v.text.slice(0, 44)}…`, () => {
      expect(
        approvalText({
          chainId: BigInt(v.chainId),
          registry: v.registry,
          guardian: v.guardian,
          backupId: BigInt(v.backupId),
          requestId: BigInt(v.requestId),
          recoveryKeyHash: v.recoveryKeyHash,
          resealedHash: v.resealedHash,
          nonce: BigInt(v.nonce),
          expiry: BigInt(v.expiry),
        }),
      ).toBe(v.text);
    });
  }

  it("refuses malformed fields", () => {
    const base = vectors.approve[0];
    const a = {
      chainId: 9800n,
      registry: base.registry,
      guardian: base.guardian,
      backupId: 1n,
      requestId: 0n,
      recoveryKeyHash: base.recoveryKeyHash,
      resealedHash: base.resealedHash,
      nonce: 1n,
      expiry: 1n,
    };
    expect(() => approvalText({ ...a, guardian: "0x12" })).toThrow(/address/);
    expect(() => approvalText({ ...a, resealedHash: "0x12" })).toThrow(/hash/);
    expect(() => approvalText({ ...a, nonce: -1n })).toThrow(/negative/);
  });

  it("draws different nonces", () => {
    expect(randomNonce()).not.toBe(randomNonce());
  });
});
