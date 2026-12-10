"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export const casePrimaryButton = "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg bg-[#16467a] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#10375f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#16467a] disabled:opacity-50";
export const caseSecondaryButton = "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-[#c5d8ed] bg-white px-3 py-1.5 text-xs font-semibold text-[#174778] hover:bg-[#edf5fe] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#16467a] disabled:opacity-50";
export const caseField = "mt-1.5 block min-h-9 w-full min-w-0 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[13px] text-slate-900 outline-none placeholder:text-slate-400 focus:border-[#38689b] focus:ring-2 focus:ring-[#dbeafe]";
export const caseLabel = "block min-w-0 text-xs font-medium text-slate-600";

type Props = {
  title: string;
  id?: string;
  action?: ReactNode;
  actionLabel?: string;
  initiallyOpen?: boolean;
  renderEditor?: (close: () => void) => ReactNode;
  children?: ReactNode;
};

export function CaseSection({ title, id, action, actionLabel, initiallyOpen = false, renderEditor, children }: Props) {
  const [open, setOpen] = useState(initiallyOpen);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(open);
  const editorId = useId();
  const close = () => setOpen(false);
  useEffect(() => {
    if (wasOpen.current && !open) triggerRef.current?.focus({ preventScroll: true });
    wasOpen.current = open;
  }, [open]);

  return <section id={id} className="scroll-mt-3 border-t border-slate-200 py-4 sm:py-5">
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <h3 className="text-sm font-semibold text-[#10263c]">{title}</h3>
      <div className="flex flex-wrap items-center gap-2">
        {action}
        {renderEditor && actionLabel && <button ref={triggerRef} type="button" aria-expanded={open} aria-controls={open ? editorId : undefined} onClick={() => open ? close() : setOpen(true)} className={caseSecondaryButton}>
          {open ? "Cerrar formulario" : actionLabel}
        </button>}
      </div>
    </div>
    {open && renderEditor && <div id={editorId} className="mt-3 rounded-lg border border-[#d8e6f4] bg-[#f7faff] p-3 sm:p-4">{renderEditor(close)}</div>}
    {children}
  </section>;
}

export function CaseFormActions({ onCancel, submitLabel = "Guardar", disabled }: { onCancel: () => void; submitLabel?: string; disabled?: boolean }) {
  return <div className="flex flex-wrap justify-end gap-2">
    <button type="button" onClick={onCancel} className={caseSecondaryButton}>Cancelar</button>
    <button type="submit" disabled={disabled} className={casePrimaryButton}>{submitLabel}</button>
  </div>;
}

export function CaseFacts({ items, className }: { items: { label: string; value: ReactNode }[]; className?: string }) {
  return <dl className={cn("grid grid-cols-2 gap-x-4 gap-y-3", className)}>
    {items.map(({ label, value }) => <div key={label} className="min-w-0">
      <dt className="text-[11px] font-medium leading-tight text-slate-500">{label}</dt>
      <dd className="mt-1 break-words text-xs font-medium leading-relaxed text-slate-800">{value || "—"}</dd>
    </div>)}
  </dl>;
}
