"use client";

import { caseStages } from "@/lib/case-presentation";
import { invalidOrMissingCaseFields, type IntakeDraft } from "@/lib/assistant-intake";
import { displayPlatformPerson, juanOwner } from "@/lib/platform-assigned-tasks";
import type { CaseRecord } from "@/lib/platform-types";
import { CaseFormActions, caseField, caseLabel } from "./CaseSection";

type Props = {
  draft: IntakeDraft;
  statuses: string[];
  processTypes: string[];
  counterparties: string[];
  user: string;
  duplicate?: CaseRecord;
  onChange: (patch: Partial<IntakeDraft>) => void;
  onCancel: () => void;
  onCreate: () => void;
  onOpenDuplicate: (item: CaseRecord) => void;
};

export function AssistantCaseForm({ draft, statuses, processTypes, counterparties, user, duplicate, onChange, onCancel, onCreate, onOpenDuplicate }: Props) {
  const missing = invalidOrMissingCaseFields(draft);
  return <section aria-labelledby="bv-intake-title" className="mt-4 border-t border-slate-200 pt-3">
    <h3 id="bv-intake-title" className="mb-3 text-sm font-semibold text-[#10263c]">Borrador del caso</h3>
    <form aria-label="Crear expediente desde el asistente" noValidate className="space-y-3" onSubmit={(event) => { event.preventDefault(); if (!missing.length && !duplicate) onCreate(); }}>
      <label className={caseLabel}>Nombre del cliente<input name="client" value={draft.client ?? ""} onChange={(event) => onChange({ client: event.target.value })} required className={caseField} /></label>
      <div className="grid grid-cols-2 gap-2.5">
        <label className={caseLabel}>Cédula<input inputMode="numeric" name="nationalId" value={draft.nationalId ?? ""} onChange={(event) => onChange({ nationalId: event.target.value })} required className={caseField} /></label>
        <label className={caseLabel}>Celular<input type="tel" name="phone" value={draft.phone ?? ""} onChange={(event) => onChange({ phone: event.target.value })} required className={caseField} /></label>
      </div>
      <label className={caseLabel}>Tipo de proceso
        <input name="type" list="bv-intake-process-options" value={draft.type ?? ""} onChange={(event) => onChange({ type: event.target.value, indemnityStage: undefined })} required className={caseField} />
        <datalist id="bv-intake-process-options">{processTypes.map((item) => <option value={item} key={item} />)}</datalist>
      </label>
      <label className={caseLabel}>Contrapartes
        <input name="counterparty" list="bv-intake-party-options" value={draft.counterparty ?? ""} onChange={(event) => onChange({ counterparty: event.target.value })} placeholder="Separa varias con punto y coma" required className={caseField} />
        <datalist id="bv-intake-party-options">{counterparties.map((item) => <option value={item} key={item} />)}</datalist>
      </label>
      <div className="grid gap-2.5">
        <label className={caseLabel}>Estado inicial<select aria-label="Estado inicial" value={draft.status || "Prospecto"} onChange={(event) => onChange({ status: event.target.value })} className={caseField}>{[...new Set(["Prospecto", ...statuses, ...(draft.status ? [draft.status] : [])])].map((item) => <option key={item}>{item}</option>)}</select></label>
        <label className={caseLabel}>Pestaña<select aria-label="Pestaña" value={draft.stage || caseStages[0].stored} onChange={(event) => onChange({ stage: event.target.value })} className={caseField}>{caseStages.map((item) => <option key={item.id} value={item.stored}>{item.id}</option>)}</select></label>
      </div>
      <details className="border-y border-slate-200 py-2.5">
        <summary className="cursor-pointer text-xs font-semibold text-[#174778]">Ciudades, radicación y contacto</summary>
        <div className="mt-2.5 grid grid-cols-2 gap-2.5">
          <label className={caseLabel}>Ciudad del cliente<input value={draft.clientCity ?? ""} onChange={(event) => onChange({ clientCity: event.target.value })} className={caseField} /></label>
          <label className={caseLabel}>Ciudad del trámite<input value={draft.filingCity ?? ""} onChange={(event) => onChange({ filingCity: event.target.value })} className={caseField} /></label>
          <label className={`${caseLabel} col-span-2`}>Radicación<input value={draft.filingNumber ?? ""} onChange={(event) => onChange({ filingNumber: event.target.value })} className={caseField} /></label>
          <label className={`${caseLabel} col-span-2`}>Correo electrónico<input type="email" value={draft.email ?? ""} onChange={(event) => onChange({ email: event.target.value })} className={caseField} /></label>
          <label className={`${caseLabel} col-span-2`}>Asunto<textarea rows={2} value={draft.subject ?? ""} onChange={(event) => onChange({ subject: event.target.value })} className={caseField} /></label>
          <label className={`${caseLabel} col-span-2`}>Responsable<select aria-label="Responsable" value={draft.owner || user} onChange={(event) => onChange({ owner: event.target.value })} className={caseField}>{[...new Set([user, juanOwner, "Luis Hernando Barrios"])].map((item) => <option value={item} key={item}>{displayPlatformPerson(item)}</option>)}</select></label>
          <label className={`${caseLabel} col-span-2`}>Nombre del familiar<input value={draft.relativeName ?? ""} onChange={(event) => onChange({ relativeName: event.target.value })} className={caseField} /></label>
          <label className={caseLabel}>Celular del familiar<input type="tel" value={draft.relativePhone ?? ""} onChange={(event) => onChange({ relativePhone: event.target.value })} className={caseField} /></label>
          <label className={caseLabel}>Parentesco<input value={draft.relativeRelationship ?? ""} onChange={(event) => onChange({ relativeRelationship: event.target.value })} className={caseField} /></label>
        </div>
      </details>
      {duplicate && <p className="text-xs text-slate-700">La radicación ya figura en <button type="button" onClick={() => onOpenDuplicate(duplicate)} className="font-semibold text-[#174778] underline">{duplicate.id} · {duplicate.client}</button>.</p>}
      <div className="sticky bottom-0 border-t border-slate-200 bg-white py-2">
        <CaseFormActions onCancel={onCancel} disabled={Boolean(missing.length || duplicate)} submitLabel="Confirmar y crear" />
      </div>
    </form>
  </section>;
}
