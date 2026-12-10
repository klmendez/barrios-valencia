import { driveUploadChunkBytes, driveUploadKeyInput, maxCaseFileBytes, type CaseDocumentCommit } from "./platform-drive-documents";

const endpoint = "/api/plataforma/documentos";
type UploadReply = Partial<CaseDocumentCommit> & { uploadToken?: string; nextOffset?: number; error?: string };

class DriveUploadRequestError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function requestUpload(input: RequestInit): Promise<UploadReply> {
  const response = await fetch(endpoint, input);
  const result = await response.json().catch(() => null) as UploadReply | null;
  if (!response.ok || !result) throw new DriveUploadRequestError(result?.error || "No se pudo subir el archivo a Drive.", response.status);
  return result;
}

async function uploadKey(caseId: string, file: File, category: string) {
  const prefix = new TextEncoder().encode(driveUploadKeyInput(caseId, file.name, category));
  const bytes = new Uint8Array(prefix.byteLength + file.size);
  bytes.set(prefix);
  bytes.set(new Uint8Array(await file.arrayBuffer()), prefix.byteLength);
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(hash, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function uploadCaseDocumentToDrive(headers: Record<string, string>, caseId: string, file: File, category: string): Promise<CaseDocumentCommit> {
  if (!file.size || file.size > maxCaseFileBytes) throw new Error("Selecciona un archivo con contenido y de hasta 25 MB.");
  if (file.size <= driveUploadChunkBytes) {
    const form = new FormData();
    form.append("caseId", caseId);
    form.append("file", file);
    form.append("category", category);
    const result = await requestUpload({ method: "POST", headers, body: form });
    if (result.document) return result as CaseDocumentCommit;
    throw new Error("La plataforma no confirmó el documento.");
  }

  const key = await uploadKey(caseId, file, category);
  const initial = await requestUpload({
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({ caseId, category, name: file.name, type: file.type, size: file.size, uploadKey: key }),
  });
  if (initial.document) return initial as CaseDocumentCommit;
  if (!initial.uploadToken) throw new Error("La plataforma no pudo iniciar la subida por partes.");

  const auth = { ...headers, "X-BV-Upload-Token": initial.uploadToken };
  let offset = 0;
  let recovery = 0;
  while (offset < file.size) {
    const end = Math.min(offset + driveUploadChunkBytes, file.size);
    let next: UploadReply;
    try {
      next = await requestUpload({ method: "PUT", headers: { ...auth, "X-BV-Upload-Offset": String(offset) }, body: file.slice(offset, end) });
    } catch (error) {
      const recoverable = !(error instanceof DriveUploadRequestError) || error.status >= 500;
      if (!recoverable || recovery >= 2) throw error;
      recovery++;
      next = await requestUpload({ method: "PUT", headers: auth });
      if (next.nextOffset === offset) continue;
    }
    if (next.document) return next as CaseDocumentCommit;
    if (!Number.isSafeInteger(next.nextOffset) || next.nextOffset! <= offset || next.nextOffset! > end) throw new Error("Drive no confirmó el avance de la carga.");
    offset = next.nextOffset!;
  }
  const final = await requestUpload({ method: "PUT", headers: auth });
  if (final.document) return final as CaseDocumentCommit;
  throw new Error("Drive no confirmó la subida completa del archivo.");
}
