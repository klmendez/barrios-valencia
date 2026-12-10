"use client";

import { useState } from "react";
import type { DocumentRecord } from "@/lib/platform-types";
import { displayPlatformPerson } from "@/lib/platform-assigned-tasks";
import { CaseFormActions, CaseSection, caseField, caseLabel, caseSecondaryButton } from "./CaseSection";
import { CaseDriveUpload, type DriveUpload } from "./CaseDriveUpload";

type DocumentDraft = Pick<DocumentRecord, "name" | "category" | "url">;

function readUrl(input: HTMLInputElement) {
  const url = input.value.trim();
  if (!/^https?:\/\//i.test(url)) {
    input.setCustomValidity("Escribe un enlace que empiece por https:// o http://.");
    input.reportValidity();
    return "";
  }
  return url;
}

export function CaseDocuments({ documents, categories, driveUrl, driveFolderUrl, onAddDocument, onSaveDrive, onUpload, onDownload }: {
  documents: DocumentRecord[];
  categories: string[];
  driveUrl: string;
  driveFolderUrl?: string;
  onAddDocument: (draft: DocumentDraft) => void;
  onSaveDrive: (url: string) => void;
  onUpload?: DriveUpload;
  onDownload?: (document: DocumentRecord) => Promise<void>;
}) {
  const [feedback, setFeedback] = useState("");
  const [downloadId, setDownloadId] = useState("");
  const [uploadOpen, setUploadOpen] = useState(false);
  const download = async (document: DocumentRecord) => {
    if (!onDownload || downloadId) return;
    setDownloadId(document.id);
    setFeedback("");
    try { await onDownload(document); }
    catch (error) { setFeedback(error instanceof Error ? error.message : "No se pudo descargar el documento."); }
    finally { setDownloadId(""); }
  };
  return <>
    <CaseSection title="Documentos del expediente" action={onUpload && <button type="button" aria-expanded={uploadOpen} onClick={() => { setFeedback(""); setUploadOpen(!uploadOpen); }} className={caseSecondaryButton}>{uploadOpen ? "Cerrar subida" : "Subir archivos"}</button>} actionLabel="Agregar documento" renderEditor={(close) => <form aria-label="Nuevo documento" className="grid gap-3 sm:grid-cols-2" onSubmit={(event) => {
      event.preventDefault();
      const fields = new FormData(event.currentTarget);
      const name = String(fields.get("name") ?? "").trim();
      const input = event.currentTarget.elements.namedItem("url");
      const url = input instanceof HTMLInputElement ? readUrl(input) : "";
      if (!name || !url) return;
      onAddDocument({ name, url, category: String(fields.get("category") || categories[0] || "Otros") });
      close();
    }}>
      <label className={caseLabel}>Nombre<input autoFocus required name="name" className={caseField} placeholder="Poder firmado" /></label>
      <label className={caseLabel}>Categoría<select name="category" defaultValue={categories.includes("Historia laboral") ? "Historia laboral" : categories[0] || "Otros"} className={caseField}>{(categories.length ? categories : ["Otros"]).map((category) => <option key={category}>{category}</option>)}</select></label>
      <label className={`${caseLabel} sm:col-span-2`}>Enlace del documento<input required type="url" name="url" onInput={(event) => event.currentTarget.setCustomValidity("")} className={caseField} placeholder="https://…" /></label>
      <div className="sm:col-span-2"><CaseFormActions onCancel={close} submitLabel="Guardar documento" /></div>
    </form>}>
      {uploadOpen && onUpload && <div className="my-3 rounded-lg border border-[#d8e6f4] bg-[#f7faff] p-3"><CaseDriveUpload categories={categories} onUpload={onUpload} onCancel={() => setUploadOpen(false)} onComplete={(count) => {
        setUploadOpen(false);
        setFeedback(count === 1 ? "Archivo guardado en Drive." : `${count} archivos guardados en Drive.`);
      }} /></div>}
      {feedback && <p role="status" className="mt-2 text-xs text-slate-700">{feedback}</p>}
      {documents.length ? <ul className="mt-2 divide-y divide-slate-100">
        {documents.map((document) => <li key={document.id} className="flex min-w-0 items-start gap-3 py-3">
          <svg viewBox="0 0 24 24" className="mt-0.5 h-5 w-5 shrink-0 text-[#38689b]" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><path d="M6 3h8l4 4v14H6zM14 3v5h4M9 13h6m-6 4h6" /></svg>
          <div className="min-w-0 flex-1">
            <a href={document.url} target="_blank" rel="noreferrer" className="break-words text-[13px] font-semibold text-[#174778] hover:underline">{document.name} ↗</a>
            <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">{[document.category, document.addedAt, displayPlatformPerson(document.by)].filter(Boolean).join(" · ")}</p>
          </div>
          {document.driveFileId && onDownload && <button type="button" onClick={() => void download(document)} disabled={Boolean(downloadId)} aria-label={`Descargar ${document.name}`} className="shrink-0 text-xs font-semibold text-[#174778] hover:underline disabled:opacity-50">{downloadId === document.id ? "Descargando…" : "Descargar"}</button>}
        </li>)}
      </ul> : <p className="mt-2 text-xs text-slate-500">Todavía no hay documentos registrados.</p>}
    </CaseSection>
    <CaseSection title="Carpeta de Google Drive" actionLabel={driveUrl ? "Cambiar carpeta" : "Vincular carpeta"} renderEditor={(close) => <form aria-label="Vincular carpeta de Drive" className="space-y-3" onSubmit={(event) => {
      event.preventDefault();
      const input = event.currentTarget.elements.namedItem("drive");
      const url = input instanceof HTMLInputElement ? readUrl(input) : "";
      if (!url) return;
      onSaveDrive(url);
      close();
    }}>
      <label className={caseLabel}>Enlace de la carpeta<input autoFocus name="drive" type="url" required defaultValue={driveUrl} onInput={(event) => event.currentTarget.setCustomValidity("")} className={caseField} placeholder="https://drive.google.com/…" /></label>
      <CaseFormActions onCancel={close} submitLabel="Guardar carpeta" />
    </form>}>
      <div className="mt-2 flex flex-wrap gap-3">
        {driveUrl && <a href={driveUrl} target="_blank" rel="noreferrer" className="break-words text-xs font-semibold text-[#174778] hover:underline">Abrir carpeta vinculada ↗</a>}
        {driveFolderUrl && driveFolderUrl !== driveUrl && <a href={driveFolderUrl} target="_blank" rel="noreferrer" className="break-words text-xs font-semibold text-[#174778] hover:underline">Abrir carpeta de archivos en Drive ↗</a>}
        {!driveUrl && !driveFolderUrl && <p className="text-xs text-slate-500">La carpeta se crea al subir el primer documento.</p>}
      </div>
    </CaseSection>
  </>;
}
