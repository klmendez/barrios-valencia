"use client";

import type { CustomCaseField } from "@/lib/platform-types";
import { caseField } from "./CaseSection";

type Props = { field: CustomCaseField; value: string; ariaLabel: string; compact?: boolean } & (
  { onSave: (value: string) => void; onDraftChange?: never } |
  { onSave?: never; onDraftChange: (value: string) => void }
);

export function CustomCaseInput({ field, value, onSave, onDraftChange, ariaLabel, compact = false }: Props) {
  const className = compact
    ? "h-7 w-36 border border-slate-200 bg-white px-1.5 text-[11px] text-slate-700 outline-none focus:border-[#315875]"
    : caseField;

  if (field.type === "select") return <select aria-label={ariaLabel} value={value} onChange={(event) => (onDraftChange ?? onSave)(event.target.value)} className={className}>
    <option value="">Sin definir</option>
    {value && !field.options.includes(value) && <option value={value}>{value}</option>}
    {field.options.map((option) => <option key={option} value={option}>{option}</option>)}
  </select>;

  return <input
    key={onDraftChange ? field.id : `${field.id}-${value}`}
    aria-label={ariaLabel}
    type={field.type}
    step={field.type === "number" ? "any" : undefined}
    value={onDraftChange ? value : undefined}
    defaultValue={onSave ? value : undefined}
    onChange={onDraftChange ? (event) => onDraftChange(event.currentTarget.value) : undefined}
    onBlur={onSave ? (event) => {
      const next = event.currentTarget.value.trim();
      if (next !== value) onSave(next);
    } : undefined}
    className={className}
    placeholder={field.type === "text" ? "Sin definir" : undefined}
  />;
}
