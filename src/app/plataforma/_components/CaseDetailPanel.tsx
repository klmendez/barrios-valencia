"use client";

import { useEffect, useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import { counterpartyLabel } from "@/lib/case-counterparties.mjs";
import { caseStages, primaryCaseStage, statusStyle } from "@/lib/case-presentation";
import { formatCaseAmount } from "@/lib/platform-analytics";
import { displayPlatformPerson } from "@/lib/platform-assigned-tasks";
import type { CaseRecord } from "@/lib/platform-types";
import { cn } from "@/lib/utils";
import { CaseFacts, caseField } from "./CaseSection";

const detailTabs = ["Propiedades", "Historial", "Documentos", "Tareas", "Pagos", "Datos del cliente"] as const;
export type CaseDetailTab = (typeof detailTabs)[number];

type Props = {
  item: CaseRecord;
  related: CaseRecord[];
  tab: CaseDetailTab;
  statuses: string[];
  statusColor?: string;
  focusDeadline: boolean;
  overlayOpen: boolean;
  onTabChange: (tab: CaseDetailTab) => void;
  onStageChange: (stage: string) => void;
  onStatusChange: (status: string) => void;
  onRelatedCase: (caseId: string) => void;
  onRequestDelete: () => void;
  onClose: () => void;
  children: ReactNode;
};

function dateLabel(date: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? date.split("-").reverse().join("/") : date;
}

export function CaseDetailPanel({ item, related, tab, statuses, statusColor, focusDeadline, overlayOpen, onTabChange, onStageChange, onStatusChange, onRelatedCase, onRequestDelete, onClose, children }: Props) {
  const panel = useRef<HTMLElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const tabIds = useRef(new Map<CaseDetailTab, HTMLButtonElement>());
  const stage = primaryCaseStage(item);
  const current = detailTabs.indexOf(tab);
  const headingId = `case-title-${item.id}`;
  const summaryId = `case-summary-${item.id}`;
  const tabId = (index: number) => `case-tab-${item.id}-${index}`;
  const contentId = `case-content-${item.id}`;

  useEffect(() => {
    const opener = document.activeElement;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    close.current?.focus({ preventScroll: true });
    return () => {
      document.body.style.overflow = previous;
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  useLayoutEffect(() => {
    if (scroll.current) scroll.current.scrollTop = 0;
  }, [tab]);

  useEffect(() => {
    if (tab !== "Propiedades" || !focusDeadline) return;
    const frame = requestAnimationFrame(() => {
      const section = scroll.current?.querySelector<HTMLElement>("#bv-case-deadline");
      section?.scrollIntoView({ block: "start" });
      section?.querySelector<HTMLInputElement>('input[name="deadlineLabel"]')?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [focusDeadline, tab]);

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (overlayOpen || event.defaultPrevented) return;
    if (event.key === "Escape") {
      event.stopPropagation();
      onClose();
    }
    if (event.key !== "Tab") return;
    const buttons = Array.from(panel.current?.querySelectorAll<HTMLElement>("button, a[href], input, select, textarea, summary, [tabindex]") ?? [])
      .filter((target) => target.tabIndex >= 0 && !target.matches(":disabled") && target.getClientRects().length > 0);
    const first = buttons[0];
    const last = buttons.at(-1);
    if (event.shiftKey && document.activeElement === first && last) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last && first) {
      event.preventDefault();
      first.focus();
    }
  };

  return <div className="fixed inset-0 z-[55] bg-[#0d2238]/35" onMouseDown={(event) => { if (event.target === event.currentTarget && !overlayOpen) onClose(); }}>
    <aside ref={panel} inert={overlayOpen} role="dialog" aria-modal="true" aria-labelledby={headingId} onKeyDown={onKeyDown} className="absolute inset-y-0 right-0 flex min-h-0 w-full max-w-[740px] flex-col bg-white shadow-2xl sm:border-l sm:border-slate-200">
      <header className="shrink-0 border-b border-[#dae6f2] bg-[#f6faff] px-4 pt-3 sm:px-6 sm:pt-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="font-mono text-[11px] font-medium text-[#315875]">{item.id}</p>
            <h2 id={headingId} className="mt-0.5 break-words text-lg font-semibold leading-tight text-[#10263c] sm:text-[22px]">{item.client}</h2>
            <p className="mt-1 truncate text-xs text-slate-600" title={[item.type, counterpartyLabel(item.counterparty)].filter(Boolean).join(" · ")}>{[item.type, counterpartyLabel(item.counterparty)].filter(Boolean).join(" · ")}</p>
          </div>
          <button ref={close} type="button" onClick={onClose} aria-label="Cerrar ficha" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#c5d8ed] bg-white text-[#224d78] hover:bg-[#eaf3fd] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#16467a]">
            <svg viewBox="0 0 24 24" className="h-[17px] w-[17px]" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
          </button>
        </div>
        <div role="tablist" aria-label="Secciones del expediente" className="mt-3 grid grid-cols-3 gap-1.5 pb-3 pt-0.5 sm:flex sm:flex-wrap sm:gap-2">
          {detailTabs.map((name, index) => <button key={name} ref={(node) => { if (node) tabIds.current.set(name, node); else tabIds.current.delete(name); }} type="button" id={tabId(index)} role="tab" aria-selected={tab === name} aria-controls={contentId} tabIndex={tab === name ? 0 : -1} onClick={() => onTabChange(name)} onKeyDown={(event) => {
            const next = event.key === "ArrowRight" ? (index + 1) % detailTabs.length : event.key === "ArrowLeft" ? (index + detailTabs.length - 1) % detailTabs.length : event.key === "Home" ? 0 : event.key === "End" ? detailTabs.length - 1 : -1;
            if (next < 0) return;
            event.preventDefault();
            onTabChange(detailTabs[next]);
            tabIds.current.get(detailTabs[next])?.focus();
          }} className={cn("min-h-9 min-w-0 rounded-full border px-1.5 py-0.5 text-xs font-semibold leading-tight focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#16467a] sm:px-3.5", tab === name ? "border-[#16467a] bg-[#16467a] text-white" : "border-[#c9dcef] bg-[#eaf3fd] text-[#174778] hover:border-[#82a8cd] hover:bg-[#e2effd]")}>{name}</button>)}
        </div>
      </header>
      <div ref={scroll} className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain px-4 sm:px-6">
        <section aria-labelledby={summaryId} className="pb-4 pt-4 sm:pb-5">
          <h3 id={summaryId} className="text-sm font-semibold text-[#10263c]">Resumen del expediente</h3>
          <CaseFacts className="mt-3 sm:grid-cols-3" items={[
            { label: "Estado", value: <select aria-label="Estado" value={item.status} onChange={(event) => onStatusChange(event.target.value)} style={statusStyle(item.status, statusColor)} className="block min-h-8 w-full min-w-0 rounded-md border border-l-4 px-1.5 py-1 text-xs font-semibold leading-tight outline-offset-2">
              {[...new Set([item.status, ...statuses])].filter(Boolean).map((status) => <option key={status}>{status}</option>)}
            </select> },
            { label: "Responsable", value: item.owners.map(displayPlatformPerson).join(", ") || "Sin responsable" },
            { label: "Vencimiento", value: item.dueDate ? <time dateTime={item.dueDate}>{dateLabel(item.dueDate)}</time> : "Sin fecha" },
            { label: "Alerta", value: [item.alert, item.alertDate ? dateLabel(item.alertDate) : ""].filter(Boolean).join(" · ") },
            { label: "Honorarios", value: formatCaseAmount(item.fees, "Por definir") },
            { label: "Pagado", value: formatCaseAmount(item.paid, "Sin pagos") },
          ]} />
          <div className="mt-3 grid grid-cols-2 items-start gap-x-4 rounded-md border border-[#dce8f4] bg-[#f5f9fe] px-3 py-2.5">
            <CaseFacts className="grid-cols-1" items={[{ label: "Última actividad", value: item.history[0]?.at || "Sin actividad" }]} />
            <label className="block min-w-0 text-[11px] font-medium leading-tight text-slate-500">Pestaña
              <select aria-label="Pestaña" value={caseStages.find((entry) => entry.id === stage)?.stored} onChange={(event) => onStageChange(event.target.value)} className={cn(caseField, "mt-1 min-h-8 border-[#c5d8ed] py-1 text-xs font-medium text-[#174778]")}>
                {caseStages.map((entry) => <option key={entry.id} value={entry.stored}>{entry.id}</option>)}
              </select>
            </label>
          </div>
          {item.statusSourceDate && <p className="mt-2 text-[11px] text-slate-500">Estado documentado el <time dateTime={item.statusSourceDate}>{dateLabel(item.statusSourceDate)}</time></p>}
        </section>
        {related.length > 1 && <details className="border-t border-slate-200 py-3">
          <summary className="cursor-pointer text-xs font-semibold text-[#174778]">Expedientes del cliente · {related.length}</summary>
          <ul className="mt-2 divide-y divide-slate-100">{related.map((record) => <li key={record.id}>
            <button type="button" aria-current={record.id === item.id ? "true" : undefined} onClick={() => onRelatedCase(record.id)} className={cn("w-full rounded px-1.5 py-2 text-left text-xs text-[#174778] hover:bg-[#edf5fe]", record.id === item.id && "bg-[#edf5fe] font-semibold")}>{record.id} · {record.type} <span className="text-[11px] font-normal text-slate-500">· {primaryCaseStage(record)}</span></button>
          </li>)}</ul>
        </details>}
        <div role="tabpanel" id={contentId} aria-labelledby={tabId(current)}>{children}</div>
        <footer className="flex justify-end border-t border-slate-200 py-3">
          <button type="button" onClick={onRequestDelete} className="min-h-9 rounded-md px-2 text-xs font-medium text-red-700 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2">Eliminar caso</button>
        </footer>
      </div>
    </aside>
  </div>;
}
