type Props = { total: number; page: number; pageSize: number; onPageChange: (page: number) => void };

export function PageControls({ total, page, pageSize, onPageChange }: Props) {
  if (total <= pageSize) return null;

  const pageCount = Math.ceil(total / pageSize);
  const first = page * pageSize + 1;
  const last = Math.min(total, first + pageSize - 1);
  const buttonClass = "border border-slate-300 px-2.5 py-1.5 text-[#315875] hover:bg-slate-50 disabled:opacity-40";

  return <nav aria-label="Paginación de registros" className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 py-2 text-xs text-slate-600">
    <span aria-live="polite" className="tabular-nums">{first}–{last} de {total} · Página {page + 1} de {pageCount}</span>
    <div className="flex gap-2">
      <button type="button" disabled={page === 0} onClick={() => onPageChange(page - 1)} className={buttonClass}>Anterior</button>
      <button type="button" disabled={page === pageCount - 1} onClick={() => onPageChange(page + 1)} className={buttonClass}>Siguiente</button>
    </div>
  </nav>;
}
