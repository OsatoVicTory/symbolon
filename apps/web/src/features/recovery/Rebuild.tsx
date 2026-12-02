import { useState } from "react";
import { hexToBytes } from "viem";
import { usePublicClient } from "wagmi";

import { REGISTRY_ADDRESS, registryAbi } from "../../chain/generated/contracts";
import { registryEvents } from "../../chain/registryEvents";
import { openEnvelope, parseKeyFile } from "../../seal/keyFile";
import { MAX_KEY_FILE_BYTES, readSmallFile } from "../../seal/limits";
import { Notice } from "../../ui/Notice";
import { refusalMessage } from "../../ui/refusals";
import { parseShare, rebuildSecret } from "../backup/encryptAndSplit";
import { assertMatchesRequest } from "./recoveryKeyFile";

export function Rebuild() {
  const publicClient = usePublicClient();
  const [backupId, setBackupId] = useState("");
  const [requestId, setRequestId] = useState("");
  const [secret, setSecret] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function rebuild(file: File) {
    if (!publicClient) return;
    setBusy(true);
    setError(null);
    setSecret(null);
    try {
      const id = BigInt(backupId);
      const rid = BigInt(requestId);
      const { keys } = parseKeyFile(await readSmallFile(file, MAX_KEY_FILE_BYTES, "key file"), "symbolon-recovery-key");
      const req = await publicClient.readContract({ address: REGISTRY_ADDRESS, abi: registryAbi, functionName: "getRequest", args: [id, rid] });
      assertMatchesRequest(keys, req.recoveryKeyHash);
      const approved = (await registryEvents(publicClient, "Approved")).filter((l) => l.args.backupId === id && l.args.requestId === rid);
      if (approved.length < 2) throw new Error(`${approved.length} of 2 guardians have approved so far. Check again later.`);
      const [a, b] = approved.slice(0, 2).map((l) => parseShare(openEnvelope(hexToBytes(l.args.resealedShare), keys)));
      setSecret(await rebuildSecret(a, b));
    } catch (err) {
      setError(err instanceof Error && /guardians have approved/.test(err.message) ? err.message : refusalMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <h1>Rebuild the secret</h1>
      <div className="card">
        <label htmlFor="b">Backup number</label>
        <input id="b" inputMode="numeric" value={backupId} onChange={(e) => setBackupId(e.target.value.replace(/\D/g, ""))} />
        <label htmlFor="r">Request number</label>
        <input id="r" inputMode="numeric" value={requestId} onChange={(e) => setRequestId(e.target.value.replace(/\D/g, ""))} />
        <label htmlFor="k">Recovery key file</label>
        <input id="k" type="file" accept="application/json" disabled={busy || !backupId || !requestId} onChange={(e) => e.target.files?.[0] && void rebuild(e.target.files[0])} />
      </div>
      {error && <Notice kind="error">{error}</Notice>}
      {secret !== null && (
        <div className="card">
          <Notice kind="success">Rebuilt. Copy it somewhere safe; it disappears when you leave this page.</Notice>
          <pre style={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{secret}</pre>
          <button className="secondary" onClick={() => setSecret(null)}>
            Hide and clear
          </button>
        </div>
      )}
    </section>
  );
}
