/**
 * Signs and broadcasts QoreChain native messages from a unified account:
 * hybrid (secp256k1 + ML-DSA-87) once the account has a post-quantum key,
 * classical only for the key registration itself.
 */
import { StargateClient } from "@cosmjs/stargate";
import { EthNativeSigner, type UnifiedAccount } from "@qorechain/sdk";

export const NETWORK = {
  chainId: "qorechain-diana",
  rest: process.env.QORE_REST ?? "https://api-testnet.qore.host",
  rpc: process.env.QORE_RPC ?? "https://rpc-testnet.qore.host",
} as const;

const FEE = { amount: [{ denom: "uqor", amount: "100000" }], gas: "800000" };

type Messages = Parameters<EthNativeSigner["sign"]>[0]["messages"];

async function accountSequence(address: string): Promise<{ accountNumber: bigint; sequence: bigint }> {
  const res = await fetch(`${NETWORK.rest}/cosmos/auth/v1beta1/accounts/${address}`);
  if (res.status === 404) throw new Error(`${address} has no QOR yet. Fund it first.`);
  if (!res.ok) throw new Error(`Account lookup failed: HTTP ${res.status}`);
  const body = (await res.json()) as { account?: Record<string, unknown> };
  const acc = (body.account?.base_account ?? body.account ?? {}) as Record<string, string>;
  return { accountNumber: BigInt(acc.account_number ?? "0"), sequence: BigInt(acc.sequence ?? "0") };
}

export async function broadcast(account: UnifiedAccount, mode: "hybrid" | "classical", messages: Messages): Promise<string> {
  const signer = new EthNativeSigner(account, { signMode: mode, rest: NETWORK.rest });
  const transport = await StargateClient.connect(NETWORK.rpc);
  try {
    const res = await signer.signAndBroadcast(transport, {
      chainId: NETWORK.chainId,
      ...(await accountSequence(account.cosmos)),
      fee: FEE,
      messages,
    });
    if (res.code !== 0) throw new Error(`The chain refused the transaction (code ${res.code}): ${res.rawLog ?? ""}`);
    return res.transactionHash;
  } finally {
    transport.disconnect();
  }
}

/** Waits until `check` passes, polling every few seconds (a block is about 6 s). */
export async function waitFor(check: () => Promise<boolean>, tries = 10): Promise<void> {
  for (let i = 0; i < tries; i++) {
    if (await check()) return;
    await new Promise((r) => setTimeout(r, 3000));
  }
  throw new Error("The chain hasn't shown the change yet. Run `status` in a minute.");
}
