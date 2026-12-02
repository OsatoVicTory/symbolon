/**
 * Sets a guardian up: registers the account's ML-DSA-87 key (with its proof
 * of possession) if missing, registers its ML-KEM-1024 key, signs its
 * encryption card, and writes card.json and the key file.
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";

import { deriveSealKeys, signRecipientCard, type RecipientCard } from "@qorechain/qoreseal";
import { fetchKemKey } from "@qorechain/qoreseal/network";
import {
  buildRegisterPqcKeyMsg,
  deriveUnifiedAccount,
  fetchPqcStatus,
  isRegisteredPqcKey,
  msg,
  signProofOfPossession,
} from "@qorechain/sdk";

import { NETWORK, broadcast, waitFor } from "../hybridTx.js";
import { keyFileJson, writeKeyFile } from "../keyFileWriter.js";

const ML_KEM_1024 = 2;

function hexToBytes(hex: string): Uint8Array {
  return Uint8Array.from(Buffer.from(hex.replace(/^0x/, ""), "hex"));
}

function sameBytes(a: Uint8Array | undefined, b: Uint8Array): boolean {
  return !!a && a.length === b.length && a.every((x, i) => x === b[i]);
}

export interface RegisterResult {
  address: string;
  evmAddress: string;
  card: RecipientCard;
  cardPath: string;
  keyFilePath: string;
  transactions: string[];
}

export async function register(opts: {
  mnemonic: string;
  index?: number;
  outDir: string;
  log?: (line: string) => void;
}): Promise<RegisterResult> {
  const log = opts.log ?? console.log;
  const index = opts.index ?? 0;
  const account = await deriveUnifiedAccount(opts.mnemonic, index);
  const transactions: string[] = [];
  log(`Account ${account.cosmos} (${account.evm})`);

  const pqc = await fetchPqcStatus({ rest: NETWORK.rest, address: account.cosmos });
  if (!pqc.registered) {
    const proofOfPossession = signProofOfPossession({ chainId: NETWORK.chainId, account: account.cosmos, keypair: account.pqc });
    const tx = await broadcast(account, "classical", [buildRegisterPqcKeyMsg(account.cosmos, { pqcKeypair: account.pqc, proofOfPossession })]);
    transactions.push(tx);
    log(`Registered the post-quantum signing key: ${tx}`);
    await waitFor(async () => (await fetchPqcStatus({ rest: NETWORK.rest, address: account.cosmos })).registered);
  } else if (isRegisteredPqcKey(pqc, account.pqc.publicKey) === false) {
    throw new Error("This account's registered post-quantum key isn't the one this recovery phrase gives. Use the phrase QoreX shows for it.");
  }

  const keys = deriveSealKeys({ mnemonic: opts.mnemonic, index });
  const kem = await fetchKemKey({ rest: NETWORK.rest, address: account.cosmos });
  if (!sameBytes(kem.publicKey, keys.mlkemPublicKey)) {
    const tx = await broadcast(account, "hybrid", [
      msg.pqc.registerKemKey({ sender: account.cosmos, algorithmId: ML_KEM_1024, publicKey: keys.mlkemPublicKey }),
    ]);
    transactions.push(tx);
    log(`Registered the encryption key (ML-KEM-1024): ${tx}`);
    await waitFor(async () => sameBytes((await fetchKemKey({ rest: NETWORK.rest, address: account.cosmos })).publicKey, keys.mlkemPublicKey));
  } else {
    log("The encryption key is already registered.");
  }

  const card = signRecipientCard({
    chainId: NETWORK.chainId,
    address: account.cosmos,
    keys,
    classicalKey: { type: "eth_secp256k1", privateKey: hexToBytes(account.privateKey), publicKey: hexToBytes(account.publicKey) },
    pqKey: { secretKey: account.pqc.secretKey },
  });
  const cardPath = join(opts.outDir, "card.json");
  writeFileSync(cardPath, `${JSON.stringify(card, null, 2)}\n`);
  const keyFilePath = join(opts.outDir, `${account.cosmos}.symbolon-key.json`);
  writeKeyFile(keyFilePath, keyFileJson(NETWORK.chainId, account.cosmos, keys.seed), true);
  log(`Wrote ${cardPath} (publish it in the app) and ${keyFilePath} (keep it private).`);
  return { address: account.cosmos, evmAddress: account.evm, card, cardPath, keyFilePath, transactions };
}
