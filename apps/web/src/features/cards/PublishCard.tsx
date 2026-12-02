import { useState } from "react";
import { bytesToHex } from "viem";
import { usePublicClient, useWalletClient } from "wagmi";

import { REGISTRY_ADDRESS, registryAbi } from "../../chain/generated/contracts";
import { cardBytesFromFile } from "../../seal/cards";
import { MAX_CARD_BYTES, readSmallFile } from "../../seal/limits";
import { Notice } from "../../ui/Notice";
import { refusalMessage } from "../../ui/refusals";

export function PublishCard() {
  const publicClient = usePublicClient();
  const { data: walletClient } = useWalletClient();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  async function publish(file: File) {
    if (!publicClient || !walletClient) return setResult({ kind: "error", text: "Connect QoreX first." });
    setBusy(true);
    setResult(null);
    try {
      const bytes = cardBytesFromFile(await readSmallFile(file, MAX_CARD_BYTES, "card"));
      const { request } = await publicClient.simulateContract({
        address: REGISTRY_ADDRESS,
        abi: registryAbi,
        functionName: "publishCard",
        args: [bytesToHex(bytes)],
        account: walletClient.account,
      });
      const hash = await walletClient.writeContract(request);
      await publicClient.waitForTransactionReceipt({ hash });
      setResult({ kind: "success", text: `Your card is published (transaction ${hash}). Owners can now pick you as a guardian.` });
    } catch (err) {
      setResult({ kind: "error", text: err instanceof Error && /Symbolon card/.test(err.message) ? err.message : refusalMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <h1>Become a guardian</h1>
      <ol>
        <li>
          On your own computer, run the key tool: <code>pnpm --filter keys keys register</code>. It asks for your recovery phrase
          (hidden, never saved), registers your encryption key on chain, and writes <code>card.json</code> and your key file.
        </li>
        <li>Keep the key file private. You load it here only when you approve a recovery.</li>
        <li>Publish your card from the account it belongs to:</li>
      </ol>
      <div className="card">
        <label htmlFor="card">card.json</label>
        <input id="card" type="file" accept="application/json" disabled={busy} onChange={(e) => e.target.files?.[0] && void publish(e.target.files[0])} />
      </div>
      {result && <Notice kind={result.kind}>{result.text}</Notice>}
    </section>
  );
}
