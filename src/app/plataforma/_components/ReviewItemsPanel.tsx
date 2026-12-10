"use client";

import { createClient } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { visibleCaseText } from "@/lib/case-text";
import { PageControls } from "./PageControls";

type PendingItem = { source_section: string; source_row: number; content: string[] };
type PossibleLink = { source_row: number; case_id: string; content: string[] };

export function ReviewItemsPanel({ cases }: { cases: { id: string; client: string }[] }) {
  const [items, setItems] = useState<PendingItem[]>([]);
  const [links, setLinks] = useState<PossibleLink[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [pages, setPages] = useState<Record<string, number>>({});

  useEffect(() => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) return;
    const supabase = createClient(url, key);
    let mounted = true;
    void Promise.all([
      supabase.from("platform_review_items").select("source_section,source_row,content").order("source_row"),
      supabase.from("platform_case_material").select("source_row,case_id,content").eq("relationship", "posible_relacion").order("source_row"),
    ]).then(([pending, possible]) => {
      if (!mounted) return;
      if (pending.error || possible.error) setError("No se pudieron cargar los registros pendientes. Inicia sesión en la plataforma compartida.");
      else { setItems(pending.data ?? []); setLinks(possible.data ?? []); }
      setLoading(false);
    });
    return () => { mounted = false; };
  }, []);

  const reviewRows = (rows: PendingItem[], section: string) => {
    const pageSize = 25;
    const page = Math.min(pages[section] ?? 0, Math.max(0, Math.ceil(rows.length / pageSize) - 1));
    return <div className="divide-y divide-slate-200">
    {rows.slice(page * pageSize, (page + 1) * pageSize).map((item) => {
      const candidates = [...new Set((item.content[0] + " " + (item.content[1] ?? "")).match(/\bBV-\d+\b/g) ?? [])]
        .map((id) => cases.find((entry) => entry.id === id))
        .filter((entry) => entry !== undefined);
      return <details key={`${item.source_section}-${item.source_row}`} className="py-2">
        <summary className="cursor-pointer py-1 font-medium text-[#10263C]">{candidates.length === 1 ? `${candidates[0].client} · ${candidates[0].id}` : `${item.source_section} · registro ${item.source_row}`}</summary>
        <ul className="space-y-1 py-2 text-slate-600">{item.content.map((line, index) => <li key={index} className="whitespace-pre-wrap break-words">{visibleCaseText(line)}</li>)}</ul>
        {candidates.map((candidate) => <a key={candidate.id} href={`/plataforma?caso=${encodeURIComponent(candidate.id)}`} className="mr-4 inline-block py-1 font-medium text-[#315875] hover:underline">{candidate.client} · {candidate.id}</a>)}
      </details>;
    })}
    <PageControls total={rows.length} page={page} pageSize={pageSize} onPageChange={(index) => setPages((current) => ({ ...current, [section]: index }))} />
  </div>;
  };
  const identities = items.filter((item) => item.content[0]?.startsWith("Identificar"));
  const reviewSections = ["Radicaciones por comprobar", "Ciudades por comprobar", "Accesos HL por comprobar", "Encargos por confirmar", "Contrapartes por comprobar", "Obligaciones por comprobar", "Documentos por comprobar", "Contactos por comprobar", "Fechas por comprobar", "Pagos por comprobar"];
  const relationships = items.filter((item) => !reviewSections.includes(item.source_section) && !item.content[0]?.startsWith("Identificar"));

  return <div className="space-y-6 py-3 text-xs">
    {loading && !error && <p className="text-slate-500">Cargando registros pendientes…</p>}
    {error && <p role="alert" className="text-red-700">{error}</p>}
    {!loading && !error && <>
      <section><h3 className="border-b border-slate-200 pb-2 text-sm font-semibold">Personas o asuntos por identificar · {identities.length}</h3>{reviewRows(identities, "Identificar")}</section>
      <section><h3 className="border-b border-slate-200 pb-2 text-sm font-semibold">Vínculos y radicados por comprobar · {relationships.length}</h3>{reviewRows(relationships, "Vínculos")}</section>
      {reviewSections.map((title) => {
        const rows = items.filter((item) => item.source_section === title);
        return rows.length > 0 && <section key={title}><h3 className="border-b border-slate-200 pb-2 text-sm font-semibold">{title} · {rows.length}</h3>{reviewRows(rows, title)}</section>;
      })}
      {links.length > 0 && <section><h3 className="border-b border-slate-200 pb-2 text-sm font-semibold">Relaciones por confirmar · {links.length}</h3><p className="py-2 text-slate-500">Confirma que las costas correspondan al mismo asunto.</p>
        <div className="divide-y divide-slate-200">{links.map((link) => <details key={link.source_row} className="py-2"><summary className="cursor-pointer py-1 font-medium text-[#10263C]">{cases.find((item) => item.id === link.case_id)?.client ?? link.case_id} · {link.case_id}</summary><ul className="space-y-1 py-2 text-slate-600">{link.content.map((line, index) => <li key={index} className="whitespace-pre-wrap break-words">{visibleCaseText(line)}</li>)}</ul></details>)}</div>
      </section>}
    </>}
  </div>;
}
