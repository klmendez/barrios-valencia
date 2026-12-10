"use client";

import { filingNumbers } from "@/lib/case-filing.mjs";
import type { CaseFiling } from "@/lib/platform-types";
import { CaseFormActions, CaseSection, caseField, caseLabel } from "./CaseSection";

export function CaseFilings({ records, notes, legacy, onChange }: { records?: CaseFiling[]; notes?: string[]; legacy?: string; onChange: (entries: CaseFiling[]) => void }) {
  const entries = records ?? (legacy ? [{ number: legacy, kind: "Radicación" }] : []);

  return <CaseSection id="bv-case-filings" title="Radicación" actionLabel="Agregar radicación" renderEditor={(close) => <form aria-label="Nueva radicación" className="space-y-3" onSubmit={(event) => {
    event.preventDefault();
    const input = event.currentTarget.elements.namedItem("number");
    if (!(input instanceof HTMLInputElement)) return;
    const fields = new FormData(event.currentTarget);
    const cleaned = input.value.trim();
    const parsed = filingNumbers(cleaned);
    const validReference = /^[\dA-Za-z -]+$/.test(cleaned) && /\d/.test(cleaned);
    const category = String(fields.get("category") ?? "Automático");
    const date = String(fields.get("date") || "") || undefined;
    const additions = parsed.length ? parsed : validReference ? [{ number: cleaned, kind: "Referencia abreviada" }] : [];
    const newEntries = additions.filter((entry) => !entries.some((existing) => existing.number === entry.number)).map((entry) => ({ ...entry, kind: category === "Automático" ? entry.kind : category, date }));
    if (!newEntries.length) {
      input.setCustomValidity(additions.length ? "La radicación ya está en este expediente." : "Escribe un número de radicación o su referencia.");
      input.reportValidity();
      return;
    }
    onChange([...entries, ...newEntries]);
    close();
  }}>
    <label className={caseLabel}>Número o referencia<input autoFocus name="number" required maxLength={100} onInput={(event) => event.currentTarget.setCustomValidity("")} className={caseField} /></label>
    <div className="grid gap-3 sm:grid-cols-2">
      <label className={caseLabel}>Clase<select name="category" className={caseField}><option>Automático</option><option>Judicial</option><option>Administrativo</option><option>Referencia abreviada</option></select></label>
      <label className={caseLabel}>Fecha<input type="date" name="date" className={caseField} /></label>
    </div>
    <CaseFormActions onCancel={close} submitLabel="Guardar radicación" />
  </form>}>
    {!entries.length && !notes?.length && <p className="mt-2 text-xs text-slate-500">Sin radicaciones registradas.</p>}
    {entries.length > 0 && <ul className="mt-2 divide-y divide-slate-100">
      {entries.map((entry, index) => <li key={`${entry.number}-${entry.stage ?? ""}-${index}`} className="flex flex-wrap items-start justify-between gap-x-3 py-2 text-xs">
        <div className="min-w-0">
          {entry.url ? <a href={entry.url} target="_blank" rel="noreferrer" className="break-all font-mono font-medium text-[#315875] hover:underline">{entry.number} ↗</a> : <span className="break-all font-mono font-medium text-slate-900">{entry.number}</span>}
          <p className="mt-0.5 text-[11px] text-slate-500">{[entry.kind, entry.stage, entry.date?.split("-").reverse().join("/"), entry.note].filter(Boolean).join(" · ")}</p>
        </div>
        <button type="button" aria-label={`Quitar radicación ${entry.number}`} onClick={() => onChange(entries.filter((_, i) => i !== index))} className="text-[11px] text-slate-600 hover:underline">Quitar</button>
      </li>)}
    </ul>}
    {notes?.length ? <div className="mt-2 border-t border-slate-100 pt-2 text-xs text-slate-600"><h4 className="font-medium">Observaciones de radicación</h4><ul className="mt-1 space-y-1">{notes.map((note) => <li key={note} className="break-words">{note}</li>)}</ul></div> : null}
  </CaseSection>;
}
