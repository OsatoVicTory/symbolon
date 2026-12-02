/** Shows an account's post-quantum signing key and encryption key on chain. */
import { fetchKemKey } from "@qorechain/qoreseal/network";
import { evmToQor, fetchPqcStatus } from "@qorechain/sdk";

import { NETWORK } from "../hybridTx.js";

export async function status(address: string, log: (line: string) => void = console.log): Promise<void> {
  const qor = address.startsWith("0x") ? evmToQor(address) : address;
  const pqc = await fetchPqcStatus({ rest: NETWORK.rest, address: qor });
  const kem = await fetchKemKey({ rest: NETWORK.rest, address: qor });
  log(`Account:          ${qor}`);
  log(`Signing key:      ${pqc.registered ? "registered (ML-DSA-87)" : "not registered"}`);
  log(`Encryption key:   ${kem.registered ? `registered (${kem.algorithmName ?? kem.algorithmId}, ${kem.publicKey?.length} bytes)` : "not registered"}`);
}
