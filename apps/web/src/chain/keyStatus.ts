/**
 * Reads an account's post-quantum key from the 0x…0a02 precompile. Fails
 * closed: an inactive precompile (empty answer) or a malformed answer is an
 * error, never "has a key".
 */
import { decodeFunctionResult, encodeFunctionData, parseAbi, type Address, type PublicClient } from "viem";

export const PQC_KEY_STATUS: Address = "0x0000000000000000000000000000000000000a02";
const abi = parseAbi([
  "function pqcKeyStatus(address account) view returns (bool registered, uint8 algorithmId, bytes pubkey, bool possessionProven)",
]);

export interface KeyStatus {
  registered: boolean;
  algorithmId: number;
  pubkeyBytes: number;
  possessionProven: boolean;
  /** Registered, ML-DSA-87 and proven: the registry will accept this key. */
  canSign: boolean;
}

export async function readKeyStatus(client: Pick<PublicClient, "call">, account: Address): Promise<KeyStatus> {
  const { data } = await client.call({
    to: PQC_KEY_STATUS,
    data: encodeFunctionData({ abi, functionName: "pqcKeyStatus", args: [account] }),
  });
  if (!data || data === "0x") throw new Error("The post-quantum key check isn't available on this network.");
  const [registered, algorithmId, pubkey, possessionProven] = decodeFunctionResult({
    abi,
    functionName: "pqcKeyStatus",
    data,
  });
  const pubkeyBytes = (pubkey.length - 2) / 2;
  return {
    registered,
    algorithmId,
    pubkeyBytes,
    possessionProven,
    canSign: registered && algorithmId === 1 && pubkeyBytes > 0 && possessionProven,
  };
}
