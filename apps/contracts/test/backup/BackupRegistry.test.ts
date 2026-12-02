import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { network } from "hardhat";
import { bytesToHex, getAddress, hexToString, keccak256, toHex, type Address, type Hex } from "viem";

import { installPrecompiles, pqKey, type PqKey } from "../support/mldsa.js";

const DELAY = 300n;
const RECOVERY_KEY = toHex(new Uint8Array(1600).fill(5));
const SHARE = (i: number) => toHex(new Uint8Array(2490).fill(i));

describe("BackupRegistry", async () => {
  const conn = await network.create();
  const { viem, networkHelpers } = conn;
  const pq = await installPrecompiles(conn);
  const [owner, g1, g2, g3, newDevice, outsider] = await viem.getWalletClients();
  const guardians = [g1, g2, g3];
  const keys: PqKey[] = [pqKey(21), pqKey(22), pqKey(23)];
  for (let i = 0; i < 3; i++) await pq.register(guardians[i].account.address, keys[i]);
  const gAddr = guardians.map((g) => g.account.address) as [Address, Address, Address];

  const now = async () => BigInt(await networkHelpers.time.latest());

  async function setup() {
    const registry = await viem.deployContract("BackupRegistry", [DELAY]);
    for (const g of guardians) await registry.write.publishCard([toHex(`card of ${g.account.address}`)], { account: g.account });
    await registry.write.createBackup([gAddr, [SHARE(1), SHARE(2), SHARE(3)]], { account: owner.account });
    await registry.write.requestRecovery([1n, RECOVERY_KEY], { account: newDevice.account });
    return registry;
  }
  type Registry = Awaited<ReturnType<typeof setup>>;

  async function approval(registry: Registry, i: number, opts: { nonce?: bigint; expiry?: bigint; key?: PqKey; share?: Hex } = {}) {
    const share = opts.share ?? SHARE(10 + i);
    const nonce = opts.nonce ?? BigInt(i + 1);
    const expiry = opts.expiry ?? (await now()) + 600n;
    const text = hexToString(
      await registry.read.approvalText([1n, 0n, gAddr[i], keccak256(share), nonce, expiry]),
    );
    const sig = await pq.sign(opts.key ?? keys[i], text);
    return { args: [1n, 0n, share, nonce, expiry, sig] as const, account: guardians[i].account };
  }

  it("pins each guardian's key and share hash at creation", async () => {
    const registry = await setup();
    const b = await registry.read.getBackup([1n]);
    assert.equal(getAddress(b.owner), getAddress(owner.account.address));
    assert.deepEqual(b.guardianKeyHashes, keys.map((k) => keccak256(bytesToHex(k.publicKey))));
    assert.deepEqual(b.shareHashes, [keccak256(SHARE(1)), keccak256(SHARE(2)), keccak256(SHARE(3))]);
  });

  it("refuses a guardian with no card, duplicates, the owner and oversized shares", async () => {
    const registry = await viem.deployContract("BackupRegistry", [DELAY]);
    await viem.assertions.revertWithCustomError(
      registry.write.createBackup([gAddr, [SHARE(1), SHARE(2), SHARE(3)]]),
      registry,
      "NoCard",
    );
    for (const g of guardians) await registry.write.publishCard([toHex("card")], { account: g.account });
    await viem.assertions.revertWithCustomError(
      registry.write.createBackup([[gAddr[0], gAddr[0], gAddr[2]], [SHARE(1), SHARE(2), SHARE(3)]]),
      registry,
      "BadGuardians",
    );
    await viem.assertions.revertWithCustomError(
      registry.write.createBackup([[owner.account.address, gAddr[1], gAddr[2]], [SHARE(1), SHARE(2), SHARE(3)]]),
      registry,
      "BadGuardians",
    );
    await viem.assertions.revertWithCustomError(
      registry.write.createBackup([gAddr, [SHARE(1), toHex(new Uint8Array(16385)), SHARE(3)]]),
      registry,
      "ShareTooLarge",
    );
  });

  it("refuses a card over 8 KiB and a recovery key of the wrong size", async () => {
    const registry = await setup();
    await viem.assertions.revertWithCustomError(registry.write.publishCard([toHex(new Uint8Array(8193))]), registry, "CardTooLarge");
    await viem.assertions.revertWithCustomError(
      registry.write.requestRecovery([1n, toHex(new Uint8Array(1599))]),
      registry,
      "BadRecoveryKey",
    );
  });

  it("refuses approvals before the wait ends", async () => {
    const registry = await setup();
    const a = await approval(registry, 0);
    await viem.assertions.revertWithCustomError(registry.write.approve(a.args, { account: a.account }), registry, "TooEarly");
  });

  it("accepts two guardians' signed approvals after the wait", async () => {
    const registry = await setup();
    await networkHelpers.time.increase(Number(DELAY));
    for (const i of [0, 2]) {
      const a = await approval(registry, i);
      await viem.assertions.emitWithArgs(registry.write.approve(a.args, { account: a.account }), registry, "Approved", [
        1n,
        0n,
        getAddress(gAddr[i]),
        a.args[2],
      ]);
    }
    const r = await registry.read.getRequest([1n, 0n]);
    assert.equal(r.approvals, 0b101);
  });

  it("lets only the owner veto, and refuses approvals after a veto", async () => {
    const registry = await setup();
    await viem.assertions.revertWithCustomError(registry.write.veto([1n, 0n], { account: outsider.account }), registry, "NotOwner");
    await registry.write.veto([1n, 0n], { account: owner.account });
    await networkHelpers.time.increase(Number(DELAY));
    const a = await approval(registry, 0);
    await viem.assertions.revertWithCustomError(registry.write.approve(a.args, { account: a.account }), registry, "IsVetoed");
  });

  it("refuses a non-guardian, a forged signature and a signature for another share", async () => {
    const registry = await setup();
    await networkHelpers.time.increase(Number(DELAY));
    const a = await approval(registry, 0);
    await viem.assertions.revertWithCustomError(registry.write.approve(a.args, { account: outsider.account }), registry, "NotGuardian");
    const forged = await approval(registry, 1, { key: keys[0] });
    await viem.assertions.revertWithCustomError(registry.write.approve(forged.args, { account: forged.account }), registry, "BadSignature");
    const [b0, r0, , n0, e0, s0] = a.args;
    await viem.assertions.revertWithCustomError(
      registry.write.approve([b0, r0, SHARE(99), n0, e0, s0], { account: a.account }),
      registry,
      "BadSignature",
    );
  });

  it("refuses a second approval, a reused nonce and an expired or long-lived signature", async () => {
    const registry = await setup();
    await networkHelpers.time.increase(Number(DELAY));
    const a = await approval(registry, 0, { nonce: 9n });
    await registry.write.approve(a.args, { account: a.account });
    const again = await approval(registry, 0, { nonce: 10n });
    await viem.assertions.revertWithCustomError(registry.write.approve(again.args, { account: again.account }), registry, "AlreadyApproved");

    await registry.write.requestRecovery([1n, RECOVERY_KEY], { account: newDevice.account });
    await networkHelpers.time.increase(Number(DELAY));
    const text = async (nonce: bigint, expiry: bigint, share: Hex) =>
      hexToString(await registry.read.approvalText([1n, 1n, gAddr[0], keccak256(share), nonce, expiry]));
    const share = SHARE(50);
    const exp = (await now()) + 600n;
    const replay = await pq.sign(keys[0], await text(9n, exp, share));
    await viem.assertions.revertWithCustomError(
      registry.write.approve([1n, 1n, share, 9n, exp, replay], { account: g1.account }),
      registry,
      "NonceUsed",
    );
    const shortExp = (await now()) + 10n;
    const expired = await pq.sign(keys[0], await text(11n, shortExp, share));
    await networkHelpers.time.increase(30);
    await viem.assertions.revertWithCustomError(
      registry.write.approve([1n, 1n, share, 11n, shortExp, expired], { account: g1.account }),
      registry,
      "Expired",
    );
    const farExp = (await now()) + 7200n;
    const far = await pq.sign(keys[0], await text(12n, farExp, share));
    await viem.assertions.revertWithCustomError(
      registry.write.approve([1n, 1n, share, 12n, farExp, far], { account: g1.account }),
      registry,
      "ExpiryTooFar",
    );
  });

  it("refuses a guardian whose key changed after the backup", async () => {
    const registry = await setup();
    await networkHelpers.time.increase(Number(DELAY));
    const rotated = pqKey(29);
    await pq.register(gAddr[1], rotated);
    const a = await approval(registry, 1, { key: rotated });
    await viem.assertions.revertWithCustomError(registry.write.approve(a.args, { account: a.account }), registry, "GuardianKeyChanged");
    await pq.register(gAddr[1], keys[1]);
  });

  it("refuses a guardian whose key has no proof of possession at creation", async () => {
    const registry = await viem.deployContract("BackupRegistry", [DELAY]);
    for (const g of guardians) await registry.write.publishCard([toHex("card")], { account: g.account });
    await pq.register(gAddr[2], keys[2], { proven: false });
    await viem.assertions.revertWithCustomError(
      registry.write.createBackup([gAddr, [SHARE(1), SHARE(2), SHARE(3)]]),
      registry,
      "PossessionNotProven",
    );
    await pq.register(gAddr[2], keys[2]);
  });
});
