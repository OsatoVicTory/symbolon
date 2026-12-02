/** A full address in groups of four characters, so people can compare it. */
export function AddressFull({ address, className = "" }: { address: string; className?: string }) {
  const hex = address.startsWith("0x") ? address.slice(2) : address;
  const groups = [...(address.startsWith("0x") ? ["0x"] : []), ...(hex.match(/.{1,4}/g) ?? [hex])];
  return (
    <code className={`font-mono text-[0.9em] break-all text-ink-2 ${className}`} title={address}>
      {groups.join(" ")}
    </code>
  );
}
