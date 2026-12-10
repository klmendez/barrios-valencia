"use client";

import { useState } from "react";
import { caseCounterparties, counterpartyKey, counterpartyLabel } from "@/lib/case-counterparties.mjs";

type Props = { options: string[]; value: string[]; onChange: (value: string[]) => void; onAdd: (value: string) => string[] };

export function CounterpartyPicker({ options, value, onChange, onAdd }: Props) {
  const [query, setQuery] = useState("");
  const term = counterpartyKey(query);
  const choices = caseCounterparties([...value, ...options]);
  const filtered = choices.filter((name) => counterpartyKey(name).includes(term));
  const canAdd = Boolean(term) && !choices.some((name) => counterpartyKey(name) === term);

  return <div className="min-w-0">
    <span className="block text-[11px] text-slate-500">Contrapartes</span>
    <details className="mt-1 border border-slate-300 bg-white text-xs">
      <summary className="cursor-pointer break-words px-2.5 py-2 text-slate-800">{counterpartyLabel(value) || "Seleccionar contrapartes"}</summary>
      <div className="border-t border-slate-200 px-2.5 py-2">
        <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Buscar o agregar contraparte" placeholder="Buscar o escribir un nombre" onKeyDown={(event) => { if (event.key === "Enter") event.preventDefault(); }} className="h-8 w-full border border-slate-300 px-2 text-xs" />
        <div className="mt-1 max-h-48 divide-y divide-slate-100 overflow-y-auto" role="group" aria-label="Contrapartes del expediente">
          {filtered.map((name) => <label key={name} className="flex cursor-pointer items-center gap-2 py-2 text-slate-700">
            <input type="checkbox" checked={value.includes(name)} onChange={(event) => onChange(event.target.checked ? caseCounterparties([...value, name]) : value.filter((party) => party !== name))} />
            {name}
          </label>)}
          {!filtered.length && <p className="py-2 text-slate-500">Sin coincidencias</p>}
        </div>
        {canAdd && <button type="button" onClick={() => {
          const added = onAdd(query);
          if (added.length) onChange(caseCounterparties([...value, ...added]));
          setQuery("");
        }} className="mt-2 border border-slate-300 px-2 py-1.5 font-medium text-[#315875] hover:bg-slate-50">Agregar «{query.trim()}» al catálogo</button>}
      </div>
    </details>
  </div>;
}
