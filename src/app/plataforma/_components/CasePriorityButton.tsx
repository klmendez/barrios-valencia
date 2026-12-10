export function CasePriorityButton({ client, active, onChange }: { client: string; active: boolean; onChange: () => void }) {
  const label = active ? `Quitar prioridad a ${client}` : `Marcar como importante a ${client}`;
  return <button type="button" aria-label={label} aria-pressed={active} title={label} onClick={onChange} className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded focus-visible:ring-2 focus-visible:ring-amber-600 ${active ? "text-amber-700 hover:bg-amber-100" : "text-slate-400 hover:bg-slate-100 hover:text-amber-700"}`}>
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill={active ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true"><path d="m12 3 2.7 5.47 6.03.88-4.36 4.25 1.03 6-5.4-2.84-5.4 2.84 1.03-6-4.36-4.25 6.03-.88L12 3Z" /></svg>
  </button>;
}
