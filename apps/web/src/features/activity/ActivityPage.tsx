import { useState } from "react";
import { usePublicClient, useWalletClient } from "wagmi";

import { RECOVERY_DELAY_SECONDS, REGISTRY_ADDRESS, registryAbi } from "../../chain/generated/contracts";
import { registryEvents } from "../../chain/registryEvents";
import { AddressFull } from "../../ui/AddressFull";
import { Notice } from "../../ui/Notice";
import { refusalMessage } from "../../ui/refusals";

interface Row {
  requestId: bigint;
  requestedAt: bigint;
  vetoed: boolean;
  approvals: number;
}

export function ActivityPage() {
  const publicClient = usePublicClient();
  const { data: walletClient } = useWalletClient();
  const [backupId, setBackupId] = useState("");
  const [owner, setOwner] = useState<string | null>(null);
  const [guardians, setGuardians] = useState<readonly string[]>([]);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [message, setMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  async function load() {
    if (!publicClient) return;
    setMessage(null);
    try {
      const id = BigInt(backupId);
      const b = await publicClient.readContract({ address: REGISTRY_ADDRESS, abi: registryAbi, functionName: "getBackup", args: [id] });
      setOwner(b.owner);
      setGuardians(b.guardians);
      const requests = (await registryEvents(publicClient, "RecoveryRequested")).filter((l) => l.args.backupId === id);
      setRows(
        await Promise.all(
          requests.map(async (l) => {
            const r = await publicClient.readContract({ address: REGISTRY_ADDRESS, abi: registryAbi, functionName: "getRequest", args: [id, l.args.requestId] });
            const approvals = [0, 1, 2].filter((i) => (r.approvals & (1 << i)) !== 0).length;
            return { requestId: l.args.requestId, requestedAt: BigInt(r.requestedAt), vetoed: r.vetoed, approvals };
          }),
        ),
      );
    } catch (err) {
      setMessage({ kind: "error", text: refusalMessage(err) });
    }
  }

  async function veto(requestId: bigint) {
    if (!publicClient || !walletClient) return setMessage({ kind: "error", text: "Connect QoreX first." });
    try {
      const { request } = await publicClient.simulateContract({
        address: REGISTRY_ADDRESS,
        abi: registryAbi,
        functionName: "veto",
        args: [BigInt(backupId), requestId],
        account: walletClient.account,
      });
      const hash = await walletClient.writeContract(request);
      await publicClient.waitForTransactionReceipt({ hash });
      setMessage({ kind: "success", text: `Request ${requestId} is cancelled (transaction ${hash}).` });
      await load();
    } catch (err) {
      setMessage({ kind: "error", text: refusalMessage(err) });
    }
  }

  const isOwner = owner && walletClient?.account.address.toLowerCase() === owner.toLowerCase();
  const now = BigInt(Math.floor(Date.now() / 1000));
  return (
    <section>
      <h1>Backup activity</h1>
      <div className="card row">
        <input aria-label="Backup number" placeholder="Backup number" inputMode="numeric" value={backupId} onChange={(e) => setBackupId(e.target.value.replace(/\D/g, ""))} style={{ maxWidth: 200 }} />
        <button disabled={!backupId} onClick={() => void load()}>
          Show
        </button>
      </div>
      {message && <Notice kind={message.kind}>{message.text}</Notice>}
      {owner && (
        <div className="card">
          <p>
            Owner <AddressFull address={owner} />
          </p>
          {guardians.map((g, i) => (
            <p key={g}>
              Guardian {i + 1} <AddressFull address={g} />
            </p>
          ))}
        </div>
      )}
      {rows?.length === 0 && <p className="muted">No recovery requests.</p>}
      {rows?.map((r) => {
        const opens = r.requestedAt + BigInt(RECOVERY_DELAY_SECONDS);
        return (
          <article className="card" key={r.requestId.toString()}>
            <strong>Request {r.requestId.toString()}</strong>
            <p className="muted">
              Made {new Date(Number(r.requestedAt) * 1000).toLocaleString()} ·{" "}
              {r.vetoed ? "cancelled by the owner" : opens > now ? `guardians can approve from ${new Date(Number(opens) * 1000).toLocaleString()}` : `${r.approvals} of 2 approvals`}
            </p>
            {isOwner && !r.vetoed && r.approvals < 2 && (
              <button className="secondary" onClick={() => void veto(r.requestId)}>
                This wasn't me: cancel it
              </button>
            )}
          </article>
        );
      })}
    </section>
  );
}
