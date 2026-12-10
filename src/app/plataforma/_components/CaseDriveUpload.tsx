"use client";

import { useState } from "react";
import { maxCaseFileBytes, type CaseDocumentCommit } from "@/lib/platform-drive-documents";
import { caseField, caseLabel, casePrimaryButton, caseSecondaryButton } from "./CaseSection";

export type DriveUpload = (file: File, category: string) => Promise<CaseDocumentCommit>;

export function CaseDriveUpload({ categories, onUpload, onCancel, onComplete }: {
  categories: string[];
  onUpload: DriveUpload;
  onCancel: () => void;
  onComplete: (count: number) => void;
}) {
  const [files, setFiles] = useState<File[]>([]);
  const [category, setCategory] = useState(categories.includes("Otros") ? "Otros" : categories[0] || "Otros");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const options = categories.length ? categories : ["Otros"];

  return <form aria-label="Subir archivos a Google Drive" className="space-y-3" onSubmit={async (event) => {
    event.preventDefault();
    if (!files.length || busy) return;
    setError("");
    if (files.some((file) => file.size > maxCaseFileBytes || !file.size)) {
      setError("Selecciona archivos con contenido y de hasta 25 MB cada uno.");
      return;
    }
    setBusy(true);
    let completed = 0;
    try {
      for (const file of files) {
        setProgress(`Subiendo ${completed + 1} de ${files.length} a Drive…`);
        await onUpload(file, category);
        completed++;
        setFiles(files.slice(completed));
      }
      setProgress("");
      onComplete(completed);
    } catch (failure) {
      const message = failure instanceof Error ? failure.message : "No se pudo completar la subida.";
      setError(completed ? `Se guardaron ${completed} de ${files.length} archivos. ${message}` : message);
      setProgress("");
    } finally { setBusy(false); }
  }}>
    <label className={caseLabel}>Archivos del expediente
      <input name="files" type="file" multiple disabled={busy} onChange={(event) => { setFiles(Array.from(event.currentTarget.files ?? [])); setError(""); }} className={`${caseField} file:mr-2 file:rounded file:border-0 file:bg-[#eaf3fd] file:px-2 file:py-1 file:font-semibold file:text-[#174778]`} />
    </label>
    <label className={caseLabel}>Categoría
      <select aria-label="Categoría" value={category} disabled={busy} onChange={(event) => setCategory(event.target.value)} className={caseField}>{options.map((item) => <option key={item}>{item}</option>)}</select>
    </label>
    {files.length > 0 && <ul aria-label="Archivos por subir" className="max-h-28 divide-y divide-slate-100 overflow-auto text-xs text-slate-700">{files.map((file, index) => <li key={index} className="break-all py-1.5">{file.name}</li>)}</ul>}
    {progress && <p role="status" className="text-xs text-[#174778]">{progress}</p>}
    {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
    <div className="flex flex-wrap justify-end gap-2">
      <button type="button" disabled={busy} onClick={onCancel} className={caseSecondaryButton}>Cancelar</button>
      <button type="submit" disabled={!files.length || busy} className={casePrimaryButton}>Subir a Drive</button>
    </div>
  </form>;
}
