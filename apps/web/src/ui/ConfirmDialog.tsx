import * as Dialog from "@radix-ui/react-dialog";
import type { ReactNode } from "react";

/** A focus-trapped confirmation that restates exactly what will happen. */
export function ConfirmDialog(props: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  children: ReactNode;
  keepLabel: string;
  confirmLabel: string;
  onConfirm: () => void;
  danger?: boolean;
}) {
  return (
    <Dialog.Root open={props.open} onOpenChange={props.onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm" />
        <Dialog.Content className="fade-in fixed top-1/2 left-1/2 z-50 w-[min(92vw,520px)] -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-line-strong bg-surface p-6 text-ink shadow-2xl">
          <Dialog.Title className="text-xl font-semibold">{props.title}</Dialog.Title>
          <Dialog.Description asChild>
            <div className="mt-3 space-y-2 text-[0.9375rem] leading-relaxed text-ink-2">{props.children}</div>
          </Dialog.Description>
          <div className="mt-6 flex flex-wrap justify-end gap-3">
            <Dialog.Close asChild>
              <button className="btn btn-secondary">{props.keepLabel}</button>
            </Dialog.Close>
            <button className={`btn ${props.danger ? "btn-danger" : "btn-primary"}`} onClick={props.onConfirm}>
              {props.confirmLabel}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
