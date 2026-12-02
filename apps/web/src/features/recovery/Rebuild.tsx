import { Eye } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { hexToBytes } from "viem";
import { usePublicClient } from "wagmi";

import { REGISTRY_ADDRESS, registryAbi } from "../../chain/generated/contracts";
import { registryEvents } from "../../chain/registryEvents";
import { openEnvelope, parseKeyFile } from "../../seal/keyFile";
import { MAX_KEY_FILE_BYTES, readSmallFile } from "../../seal/limits";
import { FilePicker } from "../../ui/FilePicker";
import { GuardianRing } from "../../ui/GuardianRing";
import { Notice } from "../../ui/Notice";
import { PageHead } from "../../ui/PageHead";
import { RecoveryTimeline } from "../../ui/RecoveryTimeline";
import { refusalMessage } from "../../ui/refusals";
import { ringFor } from "../../ui/ringState";
import { useBackup, useNow } from "../activity/useBackup";
import { parseShare, rebuildSecret } from "../backup/encryptAndSplit";
import { assertMatchesRequest } from "./recoveryKeyFile";

function Pick() {
  const navigate = useNavigate();
  const [b, setB] = useState("");
  const [r, setR] = useState("");
  function go(e: FormEvent) {
    e.preventDefault();
    if (b && r) navigate(`/recover/${b}/${r}`);
  }
  return (
    <section className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
      <PageHead eyebrow="New device" title="Rebuild your secret">
        Enter the backup and request numbers from when you asked to recover.
      </PageHead>
      <form className="panel grid gap-4 p-5 sm:grid-cols-[1fr_1fr_auto] sm:items-end" onSubmit={go}>
        <div>
          <label htmlFor="b" className="field-label">
            Backup number
          </label>
          <input id="b" className="field field-mono" inputMode="numeric" value={b} onChange={(e) => setB(e.target.value.replace(/\D/g, ""))} />
        </div>
        <div>
          <label htmlFor="r" className="field-label">
            Request number
          </label>
          <input id="r" className="field field-mono" inputMode="numeric" value={r} onChange={(e) => setR(e.target.value.replace(/\D/g, ""))} />
        </div>
        <button className="btn btn-primary" disabled={!b || !r}>
          Continue
        </button>
      </form>
    </section>
  );
}

export function Rebuild() {
  const params = useParams();
  const ok = (s?: string) => Boolean(s && /^\d{1,30}$/.test(s));
  if (!ok(params.backupId) || !ok(params.requestId)) return <Pick />;
  return <RebuildFor backupId={params.backupId!} requestId={params.requestId!} />;
}

function RebuildFor({ backupId, requestId }: { backupId: string; requestId: string }) {
  const publicClient = usePublicClient();
  const { data: backup, error: readError } = useBackup(BigInt(backupId));
  const now = useNow();
  const [file, setFile] = useState<File | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [shown, setShown] = useState(false);
  const [cleared, setCleared] = useState(false);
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
      const approved = (await registryEvents(publicClient, "Approved", { fresh: true })).filter((l) => l.args.backupId === id && l.args.requestId === rid);
      if (approved.length < 2) throw new Error(`${approved.length} of 2 guardians have approved so far. Check again later.`);
      const [a, b] = approved.slice(0, 2).map((l) => parseShare(openEnvelope(hexToBytes(l.args.resealedShare), keys)));
      setSecret(await rebuildSecret(a, b));
      setShown(false);
      setCleared(false);
    } catch (err) {
      setError(err instanceof Error && /guardians have approved/.test(err.message) ? err.message : refusalMessage(err));
    } finally {
      setBusy(false);
    }
  }

  function clear() {
    setSecret(null);
    setShown(false);
    setFile(null);
    setCleared(true);
  }

  const request = backup?.requests.find((r) => r.requestId.toString() === requestId);
  const recovered = secret !== null;

  return (
    <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <div className="grid gap-10 lg:grid-cols-[minmax(0,640px)_minmax(0,1fr)]">
        <div className="min-w-0">
          <PageHead eyebrow="New device" title="Rebuild your secret">
            Backup #{backupId} · request #{requestId}. Two approvals open it here, on this device only.
          </PageHead>
          {readError && <Notice kind="error">{readError}</Notice>}
          {backup && !request && <Notice kind="error">This recovery request doesn't exist.</Notice>}
          {request?.vetoed && <Notice kind="error">The owner cancelled this recovery request.</Notice>}
          {request && !request.vetoed && request.approvedSlots.length < 2 && (
            <Notice kind="pending">
              {request.approvedSlots.length} of 2 approvals. Rebuilding opens when {request.approvedSlots.length === 0 ? "two guardians approve" : "a second guardian approves"}.
            </Notice>
          )}
          {request && !request.vetoed && request.approvedSlots.length >= 2 && !recovered && !cleared && (
            <Notice kind="success">2 of 2 approvals ✓ Ready to rebuild.</Notice>
          )}

          {request && (
            <div className="panel my-6 p-5">
              <RecoveryTimeline request={request} now={now} recovered={recovered || cleared} />
            </div>
          )}

          {!recovered && !cleared && (
            <div className="space-y-4">
              <FilePicker
                label="Pick your recovery key file"
                hint="The file this device saved when you asked to recover."
                disabled={busy}
                picked={file?.name ?? null}
                onFile={setFile}
              />
              <button type="button" className="btn btn-primary" disabled={busy || !file || request?.vetoed} onClick={() => file && void rebuild(file)}>
                {busy ? "Rebuilding…" : "Rebuild my secret"}
              </button>
              {error && <Notice kind="error">{error}</Notice>}
            </div>
          )}

          {recovered && (
            <div className="panel space-y-4 p-5">
              <Notice kind="success">Recovered. Integrity check passed. Copy it somewhere safe; it disappears when you leave this page.</Notice>
              <div className="rounded-lg border border-line-strong bg-ground p-4">
                {shown ? (
                  <pre className="font-mono text-lg break-words whitespace-pre-wrap text-ink">{secret}</pre>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span aria-hidden className="font-mono text-lg tracking-widest text-muted">
                      ●●●●●●●●●●●●●●●●
                    </span>
                    <button type="button" className="btn btn-secondary" onClick={() => setShown(true)}>
                      <Eye aria-hidden size={16} /> Show my secret
                    </button>
                  </div>
                )}
              </div>
              <div className="flex flex-wrap gap-3">
                <button type="button" className="btn btn-secondary" onClick={() => void navigator.clipboard?.writeText(secret ?? "")}>
                  Copy
                </button>
                <button type="button" className="btn btn-primary" onClick={clear}>
                  Done — clear it
                </button>
              </div>
              <p className="text-sm text-muted">Copied text stays on your clipboard until you copy something else.</p>
            </div>
          )}
          {cleared && (
            <Notice kind="success">
              Cleared. Your secret is no longer on this page. Advice: move your funds to a fresh wallet, then make a new backup.
            </Notice>
          )}
        </div>
        {backup && request && (
          <aside className="lg:pt-24" aria-label="This backup's guardians">
            <div className="panel p-5 lg:sticky lg:top-36">
              <GuardianRing {...ringFor(backup, request, now, { recovered: recovered || cleared })} />
            </div>
          </aside>
        )}
      </div>
    </section>
  );
}
