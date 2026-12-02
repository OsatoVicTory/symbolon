import { useState } from "react";
import { bytesToHex, hexToBytes, keccak256, type Hex } from "viem";
import { usePublicClient, useWalletClient } from "wagmi";

import { useNative } from "../../app/Layout";
import { REGISTRY_ADDRESS, registryAbi } from "../../chain/generated/contracts";
import { registryEvents } from "../../chain/registryEvents";
import { signText } from "../../qorex/wallet";
import { openEnvelope, parseKeyFile } from "../../seal/keyFile";
import { MAX_KEY_FILE_BYTES, readSmallFile } from "../../seal/limits";
import { Notice } from "../../ui/Notice";
import { refusalMessage } from "../../ui/refusals";
import { approvalText, randomNonce } from "./approvalText";
import { resealToRecoveryKey } from "./reseal";

/** How long a signed approval stays valid; the registry allows at most an hour. */
const SIGNATURE_LIFETIME_SECONDS = 600n;

export function GuardianApprove() {
  const publicClient = usePublicClient();
  const { data: walletClient } = useWalletClient();
  const { address: nativeAddress, connect } = useNative();
  const [backupId, setBackupId] = useState("");
  const [requestId, setRequestId] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  async function approve(file: File) {
    if (!publicClient || !walletClient) return setResult({ kind: "error", text: "Connect QoreX first." });
    setBusy(true);
    setResult(null);
    try {
      const id = BigInt(backupId);
      const rid = BigInt(requestId);
      const guardian = walletClient.account.address;
      const backup = await publicClient.readContract({ address: REGISTRY_ADDRESS, abi: registryAbi, functionName: "getBackup", args: [id] });
      const slot = backup.guardians.findIndex((g) => g.toLowerCase() === guardian.toLowerCase());
      if (slot < 0) throw Object.assign(new Error("Only this backup's guardians can approve."), { name: "NotEligibleError" });
      const req = await publicClient.readContract({ address: REGISTRY_ADDRESS, abi: registryAbi, functionName: "getRequest", args: [id, rid] });
      if (req.vetoed) throw Object.assign(new Error("The owner cancelled this recovery request."), { name: "NotEligibleError" });

      const { keys } = parseKeyFile(await readSmallFile(file, MAX_KEY_FILE_BYTES, "key file"), "symbolon-key-file");
      const created = (await registryEvents(publicClient, "BackupCreated")).find((l) => l.args.backupId === id);
      const requested = (await registryEvents(publicClient, "RecoveryRequested")).find((l) => l.args.backupId === id && l.args.requestId === rid);
      if (!created || !requested) throw new Error("missing events");
      const sealed = hexToBytes(created.args.sealedShares[slot]);
      if (keccak256(sealed) !== backup.shareHashes[slot]) throw new Error("share hash mismatch");
      const share = openEnvelope(sealed, keys);
      const resealed = resealToRecoveryKey(share, requested.args.recoveryKey);
      share.fill(0);

      const block = await publicClient.getBlock();
      const nonce = randomNonce();
      const expiry = block.timestamp + SIGNATURE_LIFETIME_SECONDS;
      const text = approvalText({
        chainId: 9800n,
        registry: REGISTRY_ADDRESS,
        guardian,
        backupId: id,
        requestId: rid,
        recoveryKeyHash: req.recoveryKeyHash,
        resealedHash: keccak256(resealed),
        nonce,
        expiry,
      });
      const signer = nativeAddress ?? (await connect());
      if (!signer) return;
      const signature = await signText(signer, text);
      const { request } = await publicClient.simulateContract({
        address: REGISTRY_ADDRESS,
        abi: registryAbi,
        functionName: "approve",
        args: [id, rid, bytesToHex(resealed) as Hex, nonce, expiry, signature],
        account: walletClient.account,
      });
      const hash = await walletClient.writeContract(request);
      await publicClient.waitForTransactionReceipt({ hash });
      setResult({ kind: "success", text: `Approved (transaction ${hash}). Your part is sealed to the new device's recovery key only.` });
    } catch (err) {
      setResult({ kind: "error", text: refusalMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <h1>Approve a recovery</h1>
      <p className="muted">
        Check with the owner that the request is theirs first. Approving opens your part with your key file, here in the page,
        re-seals it to the new device's recovery key, and signs the approval with your post-quantum key in QoreX.
      </p>
      <div className="card">
        <label htmlFor="b">Backup number</label>
        <input id="b" inputMode="numeric" value={backupId} onChange={(e) => setBackupId(e.target.value.replace(/\D/g, ""))} />
        <label htmlFor="r">Request number</label>
        <input id="r" inputMode="numeric" value={requestId} onChange={(e) => setRequestId(e.target.value.replace(/\D/g, ""))} />
        <label htmlFor="k">Your key file</label>
        <input id="k" type="file" accept="application/json" disabled={busy || !backupId || !requestId} onChange={(e) => e.target.files?.[0] && void approve(e.target.files[0])} />
      </div>
      {result && <Notice kind={result.kind}>{result.text}</Notice>}
    </section>
  );
}
