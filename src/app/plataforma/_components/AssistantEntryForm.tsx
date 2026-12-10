"use client";

import { useState } from "react";
import { validAssistantDate, validAssistantTime } from "@/lib/assistant-dates";
import type { AssistantEntryDraft } from "@/lib/assistant-entries";
import { displayPlatformPerson, juanOwner } from "@/lib/platform-assigned-tasks";
import type { CaseRecord, TaskRecord } from "@/lib/platform-types";
import { CaseFormActions, caseField, caseLabel } from "./CaseSection";

export type AssistantEntryValues = {
  text: string;
  date: string;
  time: string;
  owner: string;
  priority: TaskRecord["priority"];
  reference: string;
  reminderDate: string;
};

const labels = {
  note: { title: "Nueva anotación", submit: "Guardar anotación" },
  task: { title: "Nueva tarea", submit: "Crear tarea" },
  reminder: { title: "Nuevo recordatorio", submit: "Guardar recordatorio" },
};

export function AssistantEntryForm({ draft, item, today, user, onSave, onCancel }: {
  draft: AssistantEntryDraft & { kind: Exclude<AssistantEntryDraft["kind"], "document"> };
  item: CaseRecord;
  today: string;
  user: string;
  onSave: (values: AssistantEntryValues) => boolean;
  onCancel: () => void;
}) {
  const [error, setError] = useState("");
  const note = draft.kind === "note";
  const task = draft.kind === "task";
  const reminder = draft.kind === "reminder";
  const label = labels[draft.kind];
  return <section className="mt-4 border-t border-slate-200 pt-3">
    <h3 className="text-sm font-semibold text-[#10263c]">{label.title}</h3>
    <p className="mb-3 mt-1 break-words text-xs text-slate-600">{item.client} · {item.id}</p>
    <form aria-label={label.title} className="space-y-3" onSubmit={(event) => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      const read = (name: string) => String(data.get(name) ?? "").trim();
      const values: AssistantEntryValues = {
        text: read("text"), date: read("date"), time: read("time"), owner: read("owner") || user,
        priority: (read("priority") || "Media") as TaskRecord["priority"],
        reference: read("reference") || "Anotación", reminderDate: read("reminderDate"),
      };
      if (values.text.length < 3) { setError("Escribe el contenido antes de guardar."); return; }
      if ((!task || values.date) && !validAssistantDate(values.date)) { setError("Selecciona una fecha válida."); return; }
      if (reminder && values.date < today || values.reminderDate && (!validAssistantDate(values.reminderDate) || values.reminderDate < today)) {
        setError("Selecciona hoy o una fecha posterior para el recordatorio.");
        return;
      }
      if (values.time && (!validAssistantTime(values.time) || !values.date)) { setError("Indica la fecha para usar esa hora."); return; }
      if (!onSave(values)) setError("Este expediente ya no está disponible.");
    }}>
      {note && <label className={caseLabel}>Asunto de la anotación<input name="reference" defaultValue="Anotación" className={caseField} /></label>}
      <div>
        <label htmlFor="bv-assistant-entry-text" className={caseLabel}>{note ? "Texto de la anotación" : task ? "Tarea" : "Qué recordar"}</label>
        {note ? <textarea id="bv-assistant-entry-text" name="text" rows={3} minLength={3} required defaultValue={draft.text} className={caseField} />
          : <input id="bv-assistant-entry-text" name="text" required minLength={3} defaultValue={draft.text} className={caseField} />}
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <label className={caseLabel}>{note ? "Fecha de la anotación" : task ? "Fecha límite" : "Fecha del recordatorio"}
          <input type="date" name="date" required={!task} min={reminder ? today : undefined} defaultValue={draft.date} className={caseField} />
        </label>
        {note ? <label className={caseLabel}>Recordarme el <span className="font-normal">(opcional)</span><input type="date" name="reminderDate" min={today} defaultValue={draft.reminderDate ?? ""} className={caseField} /></label>
          : <label className={caseLabel}>Hora <span className="font-normal">(opcional)</span><input type="time" name="time" defaultValue={draft.time} className={caseField} /></label>}
      </div>
      {!note && <div className={task ? "grid grid-cols-2 gap-2.5" : ""}>
        <label className={caseLabel}>Responsable
          <select name="owner" defaultValue={draft.owner || user} className={caseField}>
            {[...new Set([user, juanOwner, "Luis Hernando Barrios"])].map((owner) => <option key={owner} value={owner}>{displayPlatformPerson(owner)}</option>)}
          </select>
        </label>
        {task && <label className={caseLabel}>Prioridad<select name="priority" defaultValue="Media" className={caseField}><option>Alta</option><option>Media</option><option>Baja</option></select></label>}
      </div>}
      {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
      <CaseFormActions onCancel={onCancel} submitLabel={label.submit} />
    </form>
  </section>;
}
