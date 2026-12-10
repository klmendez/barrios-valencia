"use client";

import { createClient } from "@supabase/supabase-js";
import { useState } from "react";
import { CaseFormActions, caseField, caseLabel, caseSecondaryButton } from "./CaseSection";

export function HistoryLaborPassword({ caseId }: { caseId: string }) {
  const [value, setValue] = useState("");
  const [next, setNext] = useState("");
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");

  const request = async (password?: string) => {
    setBusy(true);
    setFeedback("");
    try {
      const endpoint = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      if (!endpoint || !key) throw new Error("Inicia sesión en la plataforma compartida.");
      const { data } = await createClient(endpoint, key).auth.getSession();
      if (!data.session) throw new Error("Inicia sesión en la plataforma compartida.");
      const url = `/api/plataforma/historia-laboral?caso=${encodeURIComponent(caseId)}&ver=1`;
      const body = password === undefined ? undefined : JSON.stringify({ password });
      const result = await fetch(url, { method: body ? "PUT" : "GET", headers: { Authorization: `Bearer ${data.session.access_token}`, "Content-Type": "application/json" }, body, cache: "no-store" });
      const payload = await result.json();
      if (!result.ok) throw new Error(payload.error || "No se pudo acceder a la contraseña.");
      if (body) {
        setValue("");
        setNext("");
        setEditing(false);
        setFeedback("Contraseña guardada.");
      } else {
        setValue(payload.password ?? "");
        if (!payload.exists) setFeedback("Sin contraseña registrada.");
      }
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "No se pudo acceder a la contraseña.");
    } finally {
      setBusy(false);
    }
  };

  return <section className="border-t border-slate-200 py-4 sm:py-5">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="text-sm font-semibold text-[#10263c]">Contraseña HL</h3>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy || editing} onClick={() => value ? setValue("") : void request()} className={caseSecondaryButton}>{value ? "Ocultar contraseña" : "Ver contraseña"}</button>
        <button type="button" disabled={busy || editing} onClick={() => { setNext(""); setEditing(true); setValue(""); setFeedback(""); }} className={caseSecondaryButton}>Editar contraseña</button>
      </div>
    </div>
    {value && <input readOnly value={value} aria-label="Contraseña HL visible" autoComplete="off" className={caseField} />}
    {editing && <form aria-label="Cambiar contraseña de historia laboral" className="mt-3 space-y-3 rounded-lg border border-[#d8e6f4] bg-[#f7faff] p-3 sm:p-4" onSubmit={(event) => { event.preventDefault(); if (!busy && next.trim()) void request(next); }}>
      <label className={caseLabel}>Nueva contraseña HL
        <input autoFocus type="password" required value={next} onChange={(event) => setNext(event.target.value)} autoComplete="new-password" maxLength={256} className={caseField} />
      </label>
      <CaseFormActions onCancel={() => { setNext(""); setEditing(false); setFeedback(""); }} disabled={busy || !next.trim()} submitLabel="Guardar contraseña" />
    </form>}
    {feedback && <p role="status" className="mt-2 text-xs text-slate-600">{feedback}</p>}
  </section>;
}
