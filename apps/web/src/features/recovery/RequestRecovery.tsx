import { useState } from "react";
import { Link } from "react-router-dom";
import { parseEventLogs } from "viem";
import { usePublicClient, useWalletClient } from "wagmi";

import { RECOVERY_DELAY_SECONDS, REGISTRY_ADDRESS, registryAbi } from "../../chain/generated/contracts";
import { Notice } from "../../ui/Notice";
import { refusalMessage } from "../../ui/refusals";
import { newRecoveryKey } from "./recoveryKeyFile";

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export function RequestRecovery() {
  const publicClient = usePublicClient();
  const { data: walletClient } = useWalletClient();
  const [backupId, setBackupId] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  async function request() {
    if (!publicClient || !walletClient) return setResult({ kind: "error", text: "Connect QoreX to pay for the request." });
    setBusy(true);
    setResult(null);
    try {
      const id = BigInt(backupId);
      const key = newRecoveryKey();
      download(`symbolon-recovery-key-${id}.json`, key.fileJson);
      const { request } = await publicClient.simulateContract({
        address: REGISTRY_ADDRESS,
        abi: registryAbi,
        functionName: "requestRecovery",
        args: [id, key.publicKey],
        account: walletClient.account,
      });
      const hash = await walletClient.writeContract(request);
      const receipt = await publicClient.waitForTransactionReceipt({ hash });
      const [ev] = parseEventLogs({ abi: registryAbi, logs: receipt.logs, eventName: "RecoveryRequested" });
      const mins = Math.round(RECOVERY_DELAY_SECONDS / 60);
      setResult({
        kind: "success",
        text: `Request ${ev?.args.requestId ?? ""} for backup ${id} is recorded (transaction ${hash}). Your guardians can approve in ${mins} minutes. Keep the recovery key file you just saved.`,
      });
    } catch (err) {
      setResult({ kind: "error", text: refusalMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <h1>Recover on a new device</h1>
      <p className="muted">
        This page makes a fresh recovery key and saves it as a file. Your guardians re-seal their parts to it, and only that file can
        open them. The owner is notified by the activity page and can cancel a request they didn't make.
      </p>
      <div className="card">
        <label htmlFor="b">Backup number</label>
        <input id="b" inputMode="numeric" value={backupId} onChange={(e) => setBackupId(e.target.value.replace(/\D/g, ""))} />
        <p>
          <button disabled={busy || !backupId} onClick={() => void request()}>
            Make a recovery key and request
          </button>
        </p>
      </div>
      {result && <Notice kind={result.kind}>{result.text}</Notice>}
      <p>
        Guardians approved? <Link to="/recover/rebuild">Rebuild the secret</Link>.
      </p>
    </section>
  );
}
