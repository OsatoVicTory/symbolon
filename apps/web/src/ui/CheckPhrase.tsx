import { checkPhrase } from "./checkPhrase";

/** The check phrase, large and in monospace, the same on every screen. */
export function CheckPhrase({ recoveryKeyHash, size = "lg" }: { recoveryKeyHash: string; size?: "lg" | "sm" }) {
  const phrase = checkPhrase(recoveryKeyHash);
  return (
    <span
      className={`inline-block rounded-md border border-line-strong bg-ground px-3 py-1 font-mono font-medium tracking-[0.06em] text-ink ${size === "lg" ? "text-2xl" : "text-sm"}`}
      aria-label={`Check phrase ${phrase.replace(/ · /g, ", ").split("").join(" ")}`}
    >
      {phrase}
    </span>
  );
}
