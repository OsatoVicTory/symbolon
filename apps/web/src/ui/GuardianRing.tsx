/**
 * The guardian ring: three equal envelopes around the sealed secret, the
 * two-of-three threshold drawn as two slots, and, when a recovery request
 * exists, the new device outside the ring with a line from each guardian who
 * approved it. Every mark comes from the props, which pages fill from the
 * registry's records and events; the table under it says the same in words.
 */
import { Ban, CircleCheck, CircleDashed, Hourglass, Loader, Lock, LockOpen, Mail, Smartphone } from "lucide-react";
import type { ReactNode } from "react";

import { STATUS, type StatusKind } from "./Status";
import { shortHex } from "./format";

export type NodeState = "empty" | "checking" | "found" | "missing" | "duplicate" | "sealed" | "approved";
export type DeviceState = "waiting" | "open" | "ready" | "vetoed" | "recovered";

export interface RingNode {
  address?: string;
  state: NodeState;
}

export interface RingProps {
  nodes: RingNode[];
  centre: "empty" | "sealed" | "recovered";
  device?: { state: DeviceState; approvals: number; label: string; caption?: string };
  /** The connected guardian's slot, highlighted as "You". */
  you?: number;
  selected?: number | null;
  onSelect?: (slot: number | null) => void;
  /** One-line state for screen readers. */
  summary: string;
  size?: "hero" | "page";
}

const NODE: Record<NodeState, { kind: StatusKind; word: string }> = {
  empty: { kind: "neutral", word: "Not yet" },
  checking: { kind: "neutral", word: "Checking…" },
  found: { kind: "success", word: "Card found" },
  missing: { kind: "danger", word: "No card yet" },
  duplicate: { kind: "danger", word: "Duplicate" },
  sealed: { kind: "sealed", word: "Sealed" },
  approved: { kind: "success", word: "Approved" },
};

const DEVICE: Record<DeviceState, { kind: StatusKind; word: string }> = {
  waiting: { kind: "pending", word: "Waiting period" },
  open: { kind: "pending", word: "Waiting for approvals" },
  ready: { kind: "success", word: "Ready to rebuild" },
  vetoed: { kind: "danger", word: "Cancelled by the owner" },
  recovered: { kind: "success", word: "Recovered" },
};

const STROKE: Record<StatusKind, string> = {
  success: "var(--color-success)",
  pending: "var(--color-pending)",
  warning: "var(--color-warning)",
  danger: "var(--color-danger)",
  sealed: "var(--color-sealed)",
  neutral: "var(--color-line-strong)",
};

// Positions in a 120 × 100 box: guardians at 12, 4 and 8 o'clock, the device below.
const POS = [
  { x: 60, y: 14 },
  { x: 98, y: 58 },
  { x: 22, y: 58 },
];
const CENTRE = { x: 60, y: 44 };
const DEVICE_POS = { x: 60, y: 89 };

function pct(p: { x: number; y: number }) {
  return { left: `${(p.x / 120) * 100}%`, top: `${p.y}%` };
}

export function GuardianRing({ nodes, centre, device, you, selected, onSelect, summary, size = "page" }: RingProps) {
  const approvals = device?.approvals ?? 0;
  return (
    <figure className="relative m-0 w-full">
      <div className={`relative mx-auto w-full ${size === "hero" ? "max-w-[640px]" : "max-w-[520px]"}`} style={{ aspectRatio: "6 / 5" }}>
        <svg viewBox="0 0 120 100" className="absolute inset-0 h-full w-full" role="img" aria-label={summary}>
          {/* The ring: "sealed to these three". */}
          <ellipse
            cx={CENTRE.x}
            cy={CENTRE.y + 2}
            rx={38}
            ry={30}
            fill="none"
            stroke={centre === "empty" ? "var(--color-line-strong)" : "rgb(44 229 107 / 0.35)"}
            strokeWidth={1}
            strokeDasharray={centre === "empty" ? "2 2" : undefined}
            vectorEffect="non-scaling-stroke"
          />
          {POS.map((p, i) => (
            <line
              key={i}
              x1={CENTRE.x}
              y1={CENTRE.y}
              x2={p.x}
              y2={p.y}
              stroke="var(--color-line-2)"
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
          ))}
          {device &&
            POS.map((p, i) => {
              const approved = nodes[i]?.state === "approved";
              const vetoed = device.state === "vetoed";
              if (vetoed) return null;
              return (
                <path
                  key={`d${i}`}
                  className={approved ? "ring-link" : undefined}
                  pathLength={1}
                  d={`M ${p.x} ${p.y} Q ${p.x} ${DEVICE_POS.y} ${DEVICE_POS.x} ${DEVICE_POS.y}`}
                  fill="none"
                  stroke={approved ? "var(--color-success)" : "var(--color-line-strong)"}
                  strokeWidth={approved ? 2 : 1}
                  strokeDasharray={approved ? undefined : "0.02 0.02"}
                  vectorEffect="non-scaling-stroke"
                />
              );
            })}
          {device?.state === "vetoed" && (
            <line
              x1={DEVICE_POS.x}
              y1={CENTRE.y + 18}
              x2={DEVICE_POS.x}
              y2={DEVICE_POS.y - 4}
              stroke="var(--color-danger)"
              strokeWidth={1}
              strokeDasharray="2 2"
              vectorEffect="non-scaling-stroke"
            />
          )}
        </svg>

        {/* Centre: the encrypted secret and the two threshold slots. */}
        <div
          className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full border bg-ground text-center"
          style={{
            ...pct(CENTRE),
            width: "26%",
            aspectRatio: "1",
            borderColor: centre === "recovered" ? "var(--color-success)" : centre === "sealed" ? "rgb(44 229 107 / 0.6)" : "var(--color-line-strong)",
            borderStyle: centre === "empty" ? "dashed" : "solid",
            boxShadow: centre === "empty" ? undefined : "0 0 32px rgb(44 229 107 / 0.15)",
          }}
        >
          {centre === "recovered" ? (
            <LockOpen aria-hidden className="size-[22%] text-success" />
          ) : (
            <Lock aria-hidden className={`size-[22%] ${centre === "sealed" ? "text-signal" : "text-muted"}`} />
          )}
          <span className="mt-1 font-mono text-[clamp(0.55rem,1.6vw,0.75rem)] text-ink-2">
            {centre === "recovered" ? "Recovered" : centre === "sealed" ? "Sealed" : "Not sealed"}
          </span>
          <span className="mt-1 flex gap-1" aria-hidden>
            {[0, 1].map((i) => (
              <span
                key={i}
                className={`inline-block size-[clamp(0.45rem,1.4vw,0.65rem)] rounded-full border ${
                  i < Math.min(approvals, 2) ? "border-success bg-success" : "border-line-strong"
                }`}
              />
            ))}
          </span>
          <span className="font-mono text-[clamp(0.5rem,1.4vw,0.68rem)] text-muted">any 2 of 3</span>
        </div>

        {nodes.map((n, i) => (
          <Node
            key={i}
            slot={i}
            node={n}
            you={you === i}
            selected={selected === i}
            onSelect={onSelect}
            style={pct(POS[i])}
          />
        ))}

        {device && (
          <div className="absolute -translate-x-1/2 -translate-y-1/2" style={{ ...pct(DEVICE_POS), width: "48%" }}>
            <DeviceNode device={device} />
          </div>
        )}
      </div>
    </figure>
  );
}

function Node({
  slot,
  node,
  you,
  selected,
  onSelect,
  style,
}: {
  slot: number;
  node: RingNode;
  you: boolean;
  selected: boolean;
  onSelect?: (slot: number | null) => void;
  style: { left: string; top: string };
}) {
  const s = NODE[node.state];
  const st = STATUS[s.kind];
  const Icon = node.state === "checking" ? Loader : node.state === "empty" ? CircleDashed : node.state === "missing" || node.state === "duplicate" ? Ban : node.state === "approved" ? CircleCheck : null;
  const body: ReactNode = (
    <>
      <span className="flex items-center gap-1.5">
        <Mail aria-hidden className={`size-4 shrink-0 ${st.text}`} />
        <span className="font-mono text-[0.7rem] font-medium tracking-wider text-ink">
          G{slot + 1}
          {you && <span className="ml-1 text-signal">· You</span>}
        </span>
      </span>
      <span className="block font-mono text-[clamp(0.6rem,1.5vw,0.72rem)] text-muted">{node.address ? shortHex(node.address) : "—"}</span>
      <span className={`mt-0.5 inline-flex items-center gap-1 font-mono text-[clamp(0.58rem,1.4vw,0.7rem)] ${st.text}`}>
        {Icon && <Icon aria-hidden size={11} />}
        {s.word}
      </span>
    </>
  );
  const cls = `ring-node absolute flex w-[31%] -translate-x-1/2 -translate-y-1/2 flex-col items-start rounded-lg border bg-surface px-2.5 py-2 text-left ${
    selected ? "ring-2 ring-signal/60" : ""
  } ${you ? "shadow-[0_0_24px_rgba(44,229,107,0.25)]" : ""}`;
  const borderStyle = {
    ...style,
    borderColor: STROKE[s.kind],
    borderStyle: node.state === "empty" || node.state === "missing" ? "dashed" : "solid",
  } as const;
  if (!onSelect) {
    return (
      <div className={cls} style={borderStyle}>
        {body}
      </div>
    );
  }
  return (
    <button
      type="button"
      className={`${cls} min-h-11 cursor-pointer hover:bg-raised`}
      style={borderStyle}
      aria-pressed={selected}
      aria-label={`Guardian ${slot + 1}${you ? " (you)" : ""}: ${s.word}${node.address ? `, ${node.address}` : ""}`}
      onClick={() => onSelect(selected ? null : slot)}
    >
      {body}
    </button>
  );
}

function DeviceNode({ device }: { device: NonNullable<RingProps["device"]> }) {
  const s = DEVICE[device.state];
  const st = STATUS[s.kind];
  const Icon = device.state === "vetoed" ? Ban : device.state === "ready" || device.state === "recovered" ? CircleCheck : Hourglass;
  return (
    <div
      className="flex flex-col items-center rounded-lg border bg-surface px-3 py-2 text-center"
      style={{ borderColor: STROKE[s.kind], borderStyle: device.state === "waiting" ? "dashed" : "solid" }}
    >
      <span className="flex items-center gap-1.5 font-mono text-[0.7rem] tracking-wider text-ink">
        <Smartphone aria-hidden size={14} className={st.text} />
        <span className={device.state === "vetoed" ? "line-through decoration-danger decoration-2" : ""}>New device {device.label}</span>
      </span>
      <span className={`mt-0.5 inline-flex items-center gap-1 font-mono text-[clamp(0.6rem,1.5vw,0.72rem)] ${st.text}`}>
        <Icon aria-hidden size={11} />
        {s.word}
        {device.state !== "vetoed" && ` · ${Math.min(device.approvals, 2)} of 2`}
      </span>
      {device.caption && <span className="font-mono text-[clamp(0.58rem,1.4vw,0.68rem)] text-muted">{device.caption}</span>}
    </div>
  );
}

