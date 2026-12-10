"use client";

import { useState } from "react";
import { normalizeCaseCity } from "@/lib/case-filing.mjs";
import { normalizeClientEmail, normalizeClientNationalId } from "@/lib/client-contact";
import type { CaseRecord } from "@/lib/platform-types";
import { CaseFacts, CaseFormActions, CaseSection, caseField, caseLabel } from "./CaseSection";

const relationships = ["Madre", "Padre", "Hijo/a", "Hermano/a", "Cónyuge", "Otro familiar", "Otro"];
type ChangeHandler = (patch: Partial<CaseRecord>, action: string, detail?: string) => void;

function ContactEditor({ item, onChange, close }: { item: CaseRecord; onChange: ChangeHandler; close: () => void }) {
  const [error, setError] = useState("");
  return <form aria-label="Editar datos del cliente" noValidate className="grid gap-3 sm:grid-cols-2" onSubmit={(event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const client = String(data.get("client") || "").trim().toLocaleUpperCase("es-CO");
    const cityInput = String(data.get("clientCity") || "").trim();
    const clientCity = normalizeCaseCity(cityInput);
    const idInput = String(data.get("nationalId") || "").trim();
    const nationalId = idInput === (item.nationalId ?? "") ? idInput : normalizeClientNationalId(idInput);
    const phone = String(data.get("phone") || "").trim();
    const emailInput = String(data.get("email") || "").trim();
    const email = emailInput === (item.email ?? "") ? emailInput : normalizeClientEmail(emailInput);
    const message = !client ? "Escribe el nombre completo del cliente." : cityInput && !clientCity ? "Escribe una sola ciudad." : nationalId === null ? "Escribe una cédula de 5 a 11 dígitos." : email === null ? "Escribe una dirección de correo completa y válida." : "";
    if (message || nationalId === null || email === null) { setError(message); return; }
    const fields = { client, clientCity, nationalId, phone, email };
    const patch = Object.fromEntries(Object.entries(fields).filter(([key, value]) => value !== (item[key as keyof typeof fields] ?? "")));
    if (Object.keys(patch).length) onChange(patch, "Actualizó datos del cliente");
    close();
  }}>
    <label className={`${caseLabel} sm:col-span-2`}>Nombre completo<input autoFocus name="client" required defaultValue={item.client} className={caseField} /></label>
    <label className={caseLabel}>Cédula<input inputMode="numeric" name="nationalId" defaultValue={item.nationalId ?? ""} className={caseField} /></label>
    <label className={caseLabel}>Ciudad del cliente<input name="clientCity" defaultValue={item.clientCity ?? ""} className={caseField} /></label>
    <label className={caseLabel}>Celular del cliente<input type="tel" name="phone" defaultValue={item.phone ?? ""} className={caseField} /></label>
    <label className={caseLabel}>Correo electrónico<input type="email" name="email" defaultValue={item.email ?? ""} className={caseField} /></label>
    {error && <p role="alert" className="text-xs text-red-700 sm:col-span-2">{error}</p>}
    <div className="sm:col-span-2"><CaseFormActions onCancel={close} /></div>
  </form>;
}

function phoneLink(phone?: string) {
  return phone ? <a href={`tel:${phone.replace(/[^+\d]/g, "")}`} className="text-[#174778] hover:underline">{phone}</a> : undefined;
}

export function CaseContactDetails({ item, onChange }: { item: CaseRecord; onChange: ChangeHandler }) {
  const hasRelative = Boolean(item.relativeName || item.relativePhone || item.relativeRelationship);
  return <>
    <CaseSection title="Datos del cliente" actionLabel="Editar datos" renderEditor={(close) => <ContactEditor item={item} onChange={onChange} close={close} />}>
      <CaseFacts className="mt-3" items={[
        { label: "Nombre completo", value: item.client },
        { label: "Cédula", value: item.nationalId || "Sin cédula" },
        { label: "Ciudad del cliente", value: item.clientCity || "Por confirmar" },
        { label: "Celular del cliente", value: phoneLink(item.phone) },
        { label: "Correo electrónico", value: item.email ? <a href={`mailto:${item.email}`} className="text-[#174778] hover:underline">{item.email}</a> : undefined },
      ]} />
    </CaseSection>
    <CaseSection title="Contacto de familiar" actionLabel={hasRelative ? "Editar familiar" : "Agregar familiar"} renderEditor={(close) => <form aria-label="Datos del familiar" className="grid gap-3 sm:grid-cols-2" onSubmit={(event) => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      const relativeName = String(data.get("name") || "").trim();
      const relativePhone = String(data.get("phone") || "").trim();
      const relativeRelationship = String(data.get("relationship") || "");
      if (relativeName !== (item.relativeName ?? "") || relativePhone !== (item.relativePhone ?? "") || relativeRelationship !== (item.relativeRelationship ?? "")) onChange({ relativeName, relativePhone, relativeRelationship }, "Actualizó contacto de familiar");
      close();
    }}>
      <label className={`${caseLabel} sm:col-span-2`}>Nombre del familiar<input autoFocus name="name" defaultValue={item.relativeName ?? ""} className={caseField} /></label>
      <label className={caseLabel}>Celular del familiar<input type="tel" name="phone" defaultValue={item.relativePhone ?? ""} className={caseField} /></label>
      <label className={caseLabel}>Parentesco<select name="relationship" defaultValue={item.relativeRelationship ?? ""} className={caseField}><option value="">Seleccionar parentesco</option>{[...new Set([...relationships, item.relativeRelationship].filter(Boolean))].map((relation) => <option key={relation}>{relation}</option>)}</select></label>
      <div className="sm:col-span-2"><CaseFormActions onCancel={close} /></div>
    </form>}>
      {hasRelative ? <CaseFacts className="mt-3" items={[
        { label: "Nombre", value: item.relativeName },
        { label: "Celular", value: phoneLink(item.relativePhone) },
        { label: "Parentesco", value: item.relativeRelationship },
      ]} /> : <p className="mt-2 text-xs text-slate-500">Sin contacto de familiar registrado.</p>}
    </CaseSection>
  </>;
}
