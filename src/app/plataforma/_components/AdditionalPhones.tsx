"use client";

import { CaseFormActions, CaseSection, caseField, caseLabel } from "./CaseSection";

export function AdditionalPhones({ phones, labels, primary, relative, onSave }: { phones: string[]; labels?: Record<string, string>; primary?: string; relative?: string; onSave: (phones: string[]) => void }) {
  return <CaseSection title="Otros teléfonos de contacto" actionLabel="Agregar teléfono" renderEditor={(close) => <form aria-label="Nuevo teléfono de contacto" className="space-y-3" onSubmit={(event) => {
    event.preventDefault();
    const input = event.currentTarget.elements.namedItem("phone");
    if (!(input instanceof HTMLInputElement)) return;
    const value = input.value.trim();
    const digits = value.replace(/\D/g, "");
    const listed = [primary, relative, ...phones].some((phone) => phone?.replace(/\D/g, "") === digits);
    if (digits.length < 7 || digits.length > 15 || listed) {
      input.setCustomValidity(listed ? "El teléfono ya está registrado en esta ficha." : "Escribe un número de 7 a 15 dígitos.");
      input.reportValidity();
      return;
    }
    onSave([...phones, value]);
    close();
  }}>
    <label className={caseLabel}>Teléfono adicional<input autoFocus required name="phone" type="tel" onInput={(event) => event.currentTarget.setCustomValidity("")} className={caseField} /></label>
    <CaseFormActions onCancel={close} submitLabel="Guardar teléfono" />
  </form>}>
    {phones.length === 0 && <p className="mt-2 text-xs text-slate-500">Sin teléfonos adicionales.</p>}
    {phones.length > 0 && <ul className="mt-2 divide-y divide-slate-100">
      {phones.map((phone) => <li key={phone} className="flex items-center justify-between gap-2 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-x-3">
          <a href={`tel:${phone.replace(/[^+\d]/g, "")}`} className="font-medium text-[#315875] hover:underline">{phone}</a>
          <span className="text-[11px] text-slate-500">{labels?.[phone] || "Contacto alterno"}</span>
        </div>
        <button type="button" aria-label={`Quitar el teléfono ${phone}`} onClick={() => onSave(phones.filter((number) => number !== phone))} className="px-2 py-1 text-slate-600 hover:bg-slate-100">Quitar</button>
      </li>)}
    </ul>}
  </CaseSection>;
}
