import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { network } from "hardhat";
import { getAddress, type Hex } from "viem";

const vectors = (JSON.parse(readFileSync(new URL("../vectors/texts.json", import.meta.url), "utf8")) as {
  approve: Record<string, string>[];
}).approve;

describe("ApprovalText", async () => {
  const { viem } = await network.create();
  const probe = await viem.deployContract("ApprovalProbe");

  for (const v of vectors) {
    it(`builds ${v.text.slice(0, 50)}…`, async () => {
      const text = await probe.read.approvalText([
        {
          chainId: BigInt(v.chainId),
          registry: getAddress(v.registry.toLowerCase()),
          guardian: getAddress(v.guardian.toLowerCase()),
          backupId: BigInt(v.backupId),
          requestId: BigInt(v.requestId),
          recoveryKeyHash: v.recoveryKeyHash.toLowerCase() as Hex,
          resealedHash: v.resealedHash.toLowerCase() as Hex,
          nonce: BigInt(v.nonce),
          expiry: BigInt(v.expiry),
        },
      ]);
      assert.equal(text, v.text);
    });
  }
});
