import { generateSealKeys } from "@qorechain/qoreseal";
import { keccak256 } from "viem";
import { describe, expect, it } from "vitest";

import { recoveryPublicKey } from "../src/features/recovery/recoveryKeyFile";
import { checkPhrase } from "../src/ui/checkPhrase";

describe("check phrase", () => {
  it("shows the first twelve hex characters of the hash in three groups", () => {
    expect(checkPhrase("0x7f3a09c2e1d4" + "0".repeat(52))).toBe("7F3A · 09C2 · E1D4");
  });

  it("is the same for the same recovery key and differs for another", () => {
    const a = keccak256(recoveryPublicKey(generateSealKeys()));
    const b = keccak256(recoveryPublicKey(generateSealKeys()));
    expect(checkPhrase(a)).toBe(checkPhrase(a.toUpperCase().replace("0X", "0x")));
    expect(checkPhrase(a)).not.toBe(checkPhrase(b));
  });

  it("refuses anything but a 32-byte hash", () => {
    expect(() => checkPhrase("0x1234")).toThrow(/32-byte/);
  });
});
