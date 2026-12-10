"use client";

import { useState, type FormEvent } from "react";
import { caseCounterparties, counterpartyLabel } from "@/lib/case-counterparties.mjs";
import { normalizeCaseCity } from "@/lib/case-filing.mjs";
import { visibleCaseText } from "@/lib/case-text";
import { displayPlatformPerson, juanOwner } from "@/lib/platform-assigned-tasks";
import type { CalendarAlertRecord, CaseAnnotation, CaseRecord, CustomCaseField, TaskRecord } from "@/lib/platform-types";
import { CaseFilings } from "./CaseFilings";
import { CaseAnnotations } from "./CaseNotes";
import { CaseFacts, CaseFormActions, CaseSection, caseField, caseLabel, caseSecondaryButton } from "./CaseSection";
import { CounterpartyPicker } from "./CounterpartyPicker";
import { CustomCaseInput } from "./CustomCaseInput";

type CaseChange = (patch: Partial<CaseRecord>, action: string, detail?: string) => void;

type Props = {
  item: CaseRecord;
  today: string;
  fields: CustomCaseField[];
  counterparties: string[];
  processTypes: string[];
  calendarAlerts: CalendarAlertRecord[];
  alertTask?: TaskRecord;
  editingDeadline: boolean;
  onChange: CaseChange;
  onAddAnnotation: (draft: Omit<CaseAnnotation, "by">) => void;
  onAddCounterparty: (name: string) => string[];
  onApplyAlertAsTask: () => void;
  onOpenTasks: () => void;
};

const owners = [juanOwner, "Luis Hernando Barrios"];
const alertLevels = ["Sin alerta", "Vence pronto", "Vence hoy", "En seguimiento", "Atención prioritaria", "Revisar con cuidado"];
const shortDate = (value: string) => value.split("-").reverse().join("/");

function ClassificationEditor({ item, counterparties, processTypes, onAddCounterparty, onChange, close }: Pick<Props, "item" | "counterparties" | "processTypes" | "onAddCounterparty" | "onChange"> & { close: () => void }) {
  const [parties, setParties] = useState(() => caseCounterparties(item.counterparty));
  const [error, setError] = useState("");

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const originalClientCity = String(data.get("clientCity") || "").trim();
    const originalFilingCity = String(data.get("filingCity") || "").trim();
    const clientCity = normalizeCaseCity(originalClientCity);
    const filingCity = normalizeCaseCity(originalFilingCity);
    if ((originalClientCity && !clientCity) || (originalFilingCity && !filingCity)) {
      setError("Escribe una sola ciudad en cada campo.");
      return;
    }
    const type = String(data.get("type") || item.type);
    const counterpartyNote = String(data.get("counterpartyNote") || "").trim();
    const patch: Partial<CaseRecord> = {};
    const amended: string[] = [];
    if (counterpartyLabel(parties) !== counterpartyLabel(item.counterparty)) {
      patch.counterparty = parties;
      amended.push("Contrapartes");
    }
    if (type !== item.type) { patch.type = type; amended.push("Tipo de proceso"); }
    if (clientCity !== (item.clientCity ?? "")) { patch.clientCity = clientCity; amended.push("Ciudad del cliente"); }
    if (filingCity !== (item.filingCity ?? "")) { patch.filingCity = filingCity; amended.push("Ciudad del trámite"); }
    if (counterpartyNote !== (item.counterpartyNote ?? "")) { patch.counterpartyNote = counterpartyNote; amended.push("Datos de la contraparte"); }
    if (amended.length) onChange(patch, "Actualizó clasificación", amended.join(", "));
    close();
  };

  return <form aria-label="Editar clasificación del caso" onSubmit={save} className="grid gap-3 sm:grid-cols-2">
    <CounterpartyPicker options={counterparties} value={parties} onChange={setParties} onAdd={onAddCounterparty} />
    <label className={caseLabel}>Tipo de proceso<select name="type" defaultValue={item.type} className={caseField}>{[...new Set([item.type, ...processTypes])].filter(Boolean).map((type) => <option key={type}>{type}</option>)}</select></label>
    <label className={caseLabel}>Ciudad del cliente<input name="clientCity" defaultValue={item.clientCity ?? ""} className={caseField} placeholder="Por confirmar" /></label>
    <label className={caseLabel}>Ciudad del trámite<input name="filingCity" defaultValue={item.filingCity ?? ""} className={caseField} placeholder="Por confirmar" /></label>
    {item.counterpartyNote && <label className={`${caseLabel} sm:col-span-2`}>Datos de la contraparte por confirmar<textarea name="counterpartyNote" defaultValue={item.counterpartyNote} rows={2} className={caseField} /></label>}
    {error && <p role="alert" className="text-xs text-red-700 sm:col-span-2">{error}</p>}
    <div className="sm:col-span-2"><CaseFormActions onCancel={close} /></div>
  </form>;
}

function CustomFieldsEditor({ item, fields, onChange, close }: Pick<Props, "item" | "fields" | "onChange"> & { close: () => void }) {
  const [draft, setDraft] = useState<Record<string, string>>({});
  return <form aria-label="Editar campos personalizados" className="grid gap-3 sm:grid-cols-2" onSubmit={(event) => {
    event.preventDefault();
    const values = { ...item.customValues };
    const amended: string[] = [];
    for (const field of fields) {
      const value = draft[field.id]?.trim();
      if (value === undefined || value === (item.customValues?.[field.id] ?? "")) continue;
      values[field.id] = value;
      amended.push(field.name);
    }
    if (amended.length) onChange({ customValues: values }, "Actualizó campos personalizados", amended.join(", "));
    close();
  }}>
    {fields.map((field) => <label key={field.id} className={caseLabel}>{field.name}
      <CustomCaseInput field={field} value={draft[field.id] ?? item.customValues?.[field.id] ?? ""} onDraftChange={(value) => setDraft((previous) => ({ ...previous, [field.id]: value }))} ariaLabel={field.name} />
    </label>)}
    <div className="sm:col-span-2"><CaseFormActions onCancel={close} /></div>
  </form>;
}

export function CaseProperties({ item, today, fields, counterparties, processTypes, calendarAlerts, alertTask, editingDeadline, onChange, onAddAnnotation, onAddCounterparty, onApplyAlertAsTask, onOpenTasks }: Props) {
  const subject = visibleCaseText(item.caseSubject ?? "");
  const hasAlert = Boolean(item.alert && item.alert !== "Sin alerta" || item.alertDate || item.dueDate || item.deadlineLabel?.trim() || item.alertMessage?.trim());
  return <>
    <CaseAnnotations notes={item.notes} annotations={item.annotations} today={today} onAdd={onAddAnnotation} />
    <CaseFilings records={item.filings} notes={item.filingNotes} legacy={item.customValues?.local_radicado} onChange={(filings) => onChange({ filings }, "Actualizó radicaciones", filings.map((entry) => entry.number).join(" · "))} />
    <CaseSection title="Clasificación del caso" actionLabel="Editar clasificación" renderEditor={(close) => <ClassificationEditor item={item} counterparties={counterparties} processTypes={processTypes} onAddCounterparty={onAddCounterparty} onChange={onChange} close={close} />}>
      <CaseFacts className="mt-3" items={[
        { label: "Contrapartes", value: counterpartyLabel(item.counterparty) || "Por confirmar" },
        { label: "Tipo de proceso", value: item.type },
        { label: "Ciudad del cliente", value: item.clientCity || "Por confirmar" },
        { label: "Ciudad del trámite", value: item.filingCity || "Por confirmar" },
      ]} />
      {item.counterpartySourceReference && <p className="mt-3 text-[11px] text-slate-500">Fuente de las contrapartes · {item.counterpartySourceReference}{item.counterpartySourceDate ? ` · ${shortDate(item.counterpartySourceDate)}` : ""}</p>}
      {item.counterpartyNote && <p className="mt-1 whitespace-pre-wrap break-words text-xs text-slate-600">{item.counterpartyNote}</p>}
    </CaseSection>
    <CaseSection title="Detalle del asunto" actionLabel={subject ? "Editar detalle" : "Agregar detalle"} renderEditor={(close) => <form aria-label="Editar detalle del asunto" className="space-y-3" onSubmit={(event) => {
      event.preventDefault();
      const value = String(new FormData(event.currentTarget).get("subject") || "").trim();
      if (value !== subject) onChange({ caseSubject: value }, "Actualizó el detalle del asunto", value || "Sin detalle");
      close();
    }}>
      <label className={caseLabel}>Detalle del asunto<textarea autoFocus name="subject" defaultValue={subject} rows={3} className={caseField} /></label>
      <CaseFormActions onCancel={close} />
    </form>}>
      <p className="mt-2 whitespace-pre-wrap break-words text-[13px] leading-5 text-slate-600">{subject || "Sin detalle registrado."}</p>
    </CaseSection>
    <CaseSection title="Responsables" actionLabel={item.owners.length ? "Editar responsables" : "Asignar responsable"} renderEditor={(close) => <form aria-label="Editar responsables" className="space-y-3" onSubmit={(event) => {
      event.preventDefault();
      const selected = new FormData(event.currentTarget).getAll("owner").map(String);
      const next = [...selected, ...item.owners.filter((owner) => !owners.includes(owner))];
      if (next.length !== item.owners.length || next.some((owner) => !item.owners.includes(owner))) onChange({ owners: next }, "Actualizó responsables", next.map(displayPlatformPerson).join(", ") || "Sin responsable");
      close();
    }}>
      <div className="flex flex-wrap gap-x-4 gap-y-3">{owners.map((owner) => <label key={owner} className="flex cursor-pointer items-center gap-2 text-xs text-slate-700"><input type="checkbox" name="owner" value={owner} defaultChecked={item.owners.includes(owner)} />{displayPlatformPerson(owner)}</label>)}</div>
      <CaseFormActions onCancel={close} />
    </form>}>
      <p className="mt-2 text-xs text-slate-600">{item.owners.map(displayPlatformPerson).join(", ") || "Sin responsable asignado."}</p>
    </CaseSection>
    <CaseSection id="bv-case-deadline" title="Alertas y plazos" actionLabel={hasAlert ? "Editar alerta" : "Agregar alerta"} initiallyOpen={editingDeadline} renderEditor={(close) => <form aria-label="Configurar alerta" className="grid gap-3 sm:grid-cols-2" onSubmit={(event) => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      const alert = String(data.get("alert") || "Sin alerta");
      const alertDate = String(data.get("alertDate") || "");
      const dueDate = String(data.get("dueDate") || "");
      const dueTime = String(data.get("dueTime") || "");
      const deadlineLabel = String(data.get("deadlineLabel") || "").trim();
      const alertMessage = String(data.get("alertMessage") || "").trim();
      const changedSchedule = alertDate !== item.alertDate || dueDate !== item.dueDate || dueTime !== (item.dueTime ?? "");
      if (changedSchedule || alert !== item.alert || deadlineLabel !== (item.deadlineLabel ?? "") || alertMessage !== (item.alertMessage ?? "")) {
        onChange({ alert, alertDate, dueDate, dueTime, deadlineLabel, alertMessage }, changedSchedule ? "Actualizó fecha de alerta o vencimiento" : "Actualizó alerta del expediente", [deadlineLabel, dueDate, dueTime, alertDate !== dueDate ? alertDate : ""].filter(Boolean).join(" · ") || alert);
      }
      close();
    }}>
      <label className={`${caseLabel} sm:col-span-2`}>Plazo / hito del proceso<input autoFocus name="deadlineLabel" defaultValue={item.deadlineLabel ?? ""} placeholder="Vence término para presentar demanda" className={caseField} /></label>
      <label className={caseLabel}>Fecha límite<input type="date" name="dueDate" defaultValue={item.dueDate} className={caseField} /></label>
      <label className={caseLabel}>Hora del vencimiento (opcional)<input type="time" name="dueTime" defaultValue={item.dueTime ?? ""} className={caseField} /></label>
      <label className={caseLabel}>Nivel de atención<select name="alert" defaultValue={item.alert || "Sin alerta"} className={caseField}>{[...new Set([...alertLevels, item.alert])].filter(Boolean).map((level) => <option key={level}>{level}</option>)}</select></label>
      <label className={caseLabel}>Avisarme del plazo el<input type="date" name="alertDate" defaultValue={item.alertDate ?? ""} className={caseField} /></label>
      <label className={`${caseLabel} sm:col-span-2`}>Instrucción para Inicio<textarea name="alertMessage" defaultValue={item.alertMessage ?? ""} rows={2} className={caseField} /></label>
      <div className="sm:col-span-2"><CaseFormActions onCancel={close} submitLabel="Guardar alerta" /></div>
    </form>}>
      {hasAlert ? <>
        <CaseFacts className="mt-3" items={[
          { label: "Fecha límite", value: item.dueDate ? `${shortDate(item.dueDate)}${item.dueTime ? ` · ${item.dueTime}` : ""}` : "Sin fecha" },
          { label: "Recordatorio", value: item.alertDate ? shortDate(item.alertDate) : "Sin fecha" },
        ]} />
        {item.deadlineLabel && <p className="mt-2 break-words text-xs font-medium text-slate-700">{item.deadlineLabel}</p>}
        {item.alertMessage && <p className="mt-1 whitespace-pre-wrap break-words text-xs text-slate-600">{item.alertMessage}</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={onApplyAlertAsTask} className={caseSecondaryButton}>{alertTask ? "Actualizar tarea de alerta" : "Aplicar como tarea"}</button>
          {alertTask && <button type="button" onClick={onOpenTasks} className={caseSecondaryButton}>Ver tarea vinculada</button>}
        </div>
      </> : <p className="mt-2 text-xs text-slate-500">Sin alertas ni plazos registrados.</p>}
      {calendarAlerts.length > 0 && <ul aria-label="Alertas del calendario" className="mt-3 divide-y divide-slate-100 border-t border-slate-100">
        {calendarAlerts.map((alert) => <li key={alert.id} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-2 text-xs">
          <span className="font-medium text-slate-700">{alert.title}</span>
          <span className="text-[11px] text-slate-500">{shortDate(alert.date)} · {displayPlatformPerson(alert.owner)} · {alert.done ? `Completada${alert.completedBy ? ` por ${displayPlatformPerson(alert.completedBy)}` : ""}` : "Pendiente"}{alert.url && <a href={alert.url} target="_blank" rel="noreferrer" className="ml-2 text-[#174778] underline">Abrir enlace</a>}</span>
        </li>)}
      </ul>}
    </CaseSection>
    {fields.length > 0 && <CaseSection title="Campos personalizados" actionLabel="Editar campos" renderEditor={(close) => <CustomFieldsEditor item={item} fields={fields} onChange={onChange} close={close} />}>
      <CaseFacts className="mt-3" items={fields.map((field) => ({ label: field.name, value: item.customValues?.[field.id] }))} />
    </CaseSection>}
  </>;
}
