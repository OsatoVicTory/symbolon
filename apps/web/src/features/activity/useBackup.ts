import { useCallback, useEffect, useRef, useState } from "react";
import { usePublicClient } from "wagmi";
import { qorechainTestnet } from "@qorechain/evm";

import { BackupMissingError, loadBackup, type BackupView } from "../../chain/backupEvents";

export const READ_FAILED = "We couldn't reach QoreChain just now. Your data is safe; try again.";

/** Reads one backup from the testnet, without a wallet. */
export function useBackup(backupId: bigint | null) {
  // Always read the testnet, whichever chain a connected wallet is on.
  const client = usePublicClient({ chainId: qorechainTestnet.id });
  const [data, setData] = useState<BackupView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const seq = useRef(0);

  const load = useCallback(
    async (fresh = false) => {
      if (!client || backupId === null) return;
      const mine = ++seq.current;
      setLoading(true);
      setError(null);
      try {
        const view = await loadBackup(client, backupId, { fresh });
        if (mine === seq.current) setData(view);
      } catch (err) {
        if (mine === seq.current) setError(err instanceof BackupMissingError ? err.message : READ_FAILED);
      } finally {
        if (mine === seq.current) setLoading(false);
      }
    },
    [client, backupId],
  );

  useEffect(() => {
    setData(null);
    void load();
  }, [load]);

  return { data, error, loading, reload: () => load(true) };
}

/** The current time in seconds, updated every few seconds for waiting periods. */
export function useNow(everyMs = 5000): number {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), everyMs);
    return () => clearInterval(t);
  }, [everyMs]);
  return now;
}
