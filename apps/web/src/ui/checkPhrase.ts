/**
 * The check phrase: the first twelve hex characters of a request's
 * recoveryKeyHash, in three groups of four. The new device and the guardian's
 * page show it from the same on-chain value, so the owner can read it out on
 * a call. It helps people compare; the contract still binds every approval to
 * the full hash.
 */
export function checkPhrase(recoveryKeyHash: string): string {
  const hex = recoveryKeyHash.toLowerCase().replace(/^0x/, "");
  if (!/^[0-9a-f]{64}$/.test(hex)) throw new Error("A check phrase needs a 32-byte hash.");
  return [0, 4, 8].map((i) => hex.slice(i, i + 4).toUpperCase()).join(" · ");
}
