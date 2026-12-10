"use client";

import { useState } from "react";
import type { CaseAnnotation } from "@/lib/platform-types";
import { visibleCaseText } from "@/lib/case-text";
import { PageControls } from "./PageControls";
import { CaseFormActions, CaseSection, caseField, caseLabel } from "./CaseSection";

const themes = [
  { label: "Todas", pattern: null },
  { label: "Tareas y plazos", pattern: /pendiente|plazo|vencimiento|a más tardar|recordatori|\bjp\s+(?:debe|va|tiene que)|\ba jp para que\b/i },
  { label: "Actuaciones", pattern: /audienci|radicaci|sentenci|apelaci|tutela|notificaci|contestaci|mandamiento de pago/i },
  { label: "Pagos y costas", pattern: /pago|pag[oó]|abono|honorari|costa[s]?/i },
  { label: "Documentos", pattern: /enlace|document|anex(?:o|a)|certificaci|expediente (?:administrativo|digital)|historia laboral|cetil/i },
  { label: "Contacto", pattern: /contacto|celular|teléfono|whatsapp|correo electrónico|cédula/i },
];
const formatDate = (date: string) => date.split("-").reverse().join("/");

type AnnotationDraft = Omit<CaseAnnotation, "by">;

export function CaseAnnotations({ notes, annotations, today, onAdd }: { notes: string[]; annotations?: CaseAnnotation[]; today: string; onAdd: (draft: AnnotationDraft) => void }) {
  return <CaseSection title="Anotaciones" actionLabel="Agregar anotación" renderEditor={(close) => <form aria-label="Nueva anotación" className="space-y-3" onSubmit={(event) => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const text = String(fields.get("text") ?? "").trim();
    const date = String(fields.get("date") ?? "");
    if (text.length < 3 || !date) return;
    onAdd({ text, date, reference: String(fields.get("reference") ?? "").trim() || "Anotación", reminderDate: String(fields.get("reminderDate") || "") || undefined });
    close();
  }}>
    <div className="grid gap-3 sm:grid-cols-2">
      <label className={caseLabel}>¿A qué refiere?<input autoFocus required name="reference" className={caseField} placeholder="Llamada, radicación, audiencia…" /></label>
      <label className={caseLabel}>Fecha de la anotación<input type="date" name="date" required defaultValue={today} className={caseField} /></label>
    </div>
    <label className={caseLabel}>Texto de la anotación<textarea name="text" required minLength={3} rows={4} className={caseField} /></label>
    <label className={`${caseLabel} max-w-xs`}>Recordarme esta anotación el<input type="date" name="reminderDate" className={caseField} /></label>
    <CaseFormActions onCancel={close} submitLabel="Guardar anotación" />
  </form>}>
    <CaseNotes notes={notes} annotations={annotations} />
  </CaseSection>;
}

export function CaseNotes({ notes, annotations = [] }: { notes: string[]; annotations?: CaseAnnotation[] }) {
  const [theme, setTheme] = useState("Todas");
  const [query, setQuery] = useState("");
  const [pageIndex, setPageIndex] = useState(0);
  const represented = new Set(annotations.map((item) => `${item.date} · ${item.reference}: ${item.text}${item.reminderDate ? ` · Recordarme ${item.reminderDate}` : ""}`));
  const otherNotes = notes.filter((note) => !represented.has(note));
  if (!annotations.length && !otherNotes.length) return <p className="mt-2 text-xs text-slate-400">Aún no hay anotaciones.</p>;

  const filter = themes.find((item) => item.label === theme)?.pattern;
  const term = query.toLocaleLowerCase().trim();
  const items = [
    ...[...annotations].sort((a, b) => b.date.localeCompare(a.date)).map((item) => ({ ...item, text: visibleCaseText(item.text) })),
    ...otherNotes.map((text) => ({ date: "", reference: "", text: visibleCaseText(text), reminderDate: undefined })),
  ].filter((item) => {
    const searchable = `${item.reference} ${item.date} ${item.text}`;
    return (!filter || filter.test(searchable) || theme === "Tareas y plazos" && item.reminderDate) && searchable.toLocaleLowerCase().includes(term);
  });
  const pageSize = 12;
  const page = Math.min(pageIndex, Math.max(0, Math.ceil(items.length / pageSize) - 1));

  return <div className="mt-2 divide-y divide-slate-100">
    <div className="flex flex-wrap items-center gap-2 py-2">
      <select aria-label="Tipo de anotación" value={theme} onChange={(event) => { setTheme(event.target.value); setPageIndex(0); }} className={`${caseField} mt-0 w-auto text-xs`}>
        {themes.map((item) => <option key={item.label}>{item.label}</option>)}
      </select>
      <input type="search" aria-label="Buscar en anotaciones" placeholder="Buscar en anotaciones" value={query} onChange={(event) => { setQuery(event.target.value); setPageIndex(0); }} className={`${caseField} mt-0 flex-1 text-xs`} />
    </div>
    {!items.length && <p className="py-2 text-xs text-slate-500">No hay anotaciones que coincidan.</p>}
    {items.slice(page * pageSize, (page + 1) * pageSize).map((item, index) => <article key={`${item.date}-${index}`} className="py-3 text-[13px] text-slate-700">
      {item.date && <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-500"><time className="font-medium text-[#235481]" dateTime={item.date}>{formatDate(item.date)}</time><span>{item.reference}</span>{item.reminderDate && <span>Recordatorio · <time dateTime={item.reminderDate}>{formatDate(item.reminderDate)}</time></span>}</div>}
      <p className="mt-1 whitespace-pre-wrap break-words leading-5">{item.text}</p>
    </article>)}
    <PageControls total={items.length} page={page} pageSize={pageSize} onPageChange={setPageIndex} />
  </div>;
}
