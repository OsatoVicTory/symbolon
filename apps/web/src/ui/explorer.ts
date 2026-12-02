import { qorechainTestnet } from "@qorechain/evm";

/** The explorer named by the testnet's chain definition. */
export const EXPLORER_URL = qorechainTestnet.blockExplorers?.default.url ?? "https://explore.qore.network";

export const txUrl = (hash: string) => `${EXPLORER_URL}/tx/${hash}`;
export const addressUrl = (address: string) => `${EXPLORER_URL}/address/${address}`;
