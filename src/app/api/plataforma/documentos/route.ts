import { Readable } from "node:stream";
import type { SupabaseClient } from "@supabase/supabase-js";
import { assistantToday } from "@/lib/assistant-dates";
import { CaseDriveError, serializeCaseDrive, uploadFileForCase } from "@/lib/case-drive-server";
import { decodeDriveUploadSession, startCaseDriveUpload, writeCaseDriveChunk } from "@/lib/case-drive-resumable";
import { getDriveClient } from "@/lib/google-drive-server";
import { applyDriveDocumentCommit, driveUploadChunkBytes, maxCaseFileBytes, type CaseDocumentCommit } from "@/lib/platform-drive-documents";
import { platformApiResponse as json, requirePlatformMember } from "@/lib/platform-server-auth";
import type { DocumentRecord, PlatformSnapshot } from "@/lib/platform-types";

export const runtime = "nodejs";

async function readState(db: SupabaseClient) {
  const { data, error } = await db.from("platform_state").select("revision,data").eq("id", 1).single();
  const snapshot = data?.data as PlatformSnapshot | undefined;
  if (error || !snapshot || !Array.isArray(snapshot.cases) || !Array.isArray(snapshot.documents)) {
    throw new CaseDriveError("No se pudo consultar el expediente.", 503);
  }
  return { revision: Number(data.revision), snapshot };
}

async function saveUploadedDocument(db: SupabaseClient, upload: Omit<CaseDocumentCommit, "previousRevision" | "revision">) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const { snapshot, revision } = await readState(db);
    const item = snapshot.cases.find((entry) => entry.id === upload.document.caseId);
    if (!item) throw new CaseDriveError("El expediente ya no está disponible en la plataforma.", 404);
    const existing = snapshot.documents.find((entry) => entry.id === upload.document.id);
    if (existing) {
      const history = item.history.find((entry) => entry.undo?.documentId === existing.id) ?? upload.history;
      return { ...upload, document: existing, history, previousRevision: revision, revision };
    }
    const commit = { ...upload, previousRevision: revision, revision };
    const next = applyDriveDocumentCommit(snapshot, commit);
    const { data, error } = await db.rpc("save_platform_state", { expected_revision: revision, next_data: next });
    if (!error) return { ...commit, revision: Number(data) };
    if (!error.message.includes("revision_conflict")) break;
  }
  throw new CaseDriveError("El archivo quedó en Drive. Reintenta para registrarlo en el expediente.", 409);
}

async function registerDriveUpload(db: SupabaseClient, caseId: string, owner: string, category: string, stored: Awaited<ReturnType<typeof uploadFileForCase>>) {
  const now = new Date();
  const document: DocumentRecord = {
    id: `D-drive-${stored.driveFileId}`, caseId, category, name: stored.name, url: stored.url,
    addedAt: assistantToday(now), by: owner, driveFileId: stored.driveFileId,
  };
  return saveUploadedDocument(db, {
    document,
    driveFolderUrl: stored.driveFolderUrl,
    history: {
      at: now.toLocaleString("es-CO", { timeZone: "America/Bogota" }),
      timestamp: now.getTime(),
      by: owner,
      action: "Subió documento a Drive",
      detail: `${document.name} · ${category}`,
      undo: { documentId: document.id },
    },
  });
}

const validCase = (caseId: string) => /^BV-[\w-]{1,80}$/i.test(caseId);
const documentCategory = (snapshot: PlatformSnapshot, requested: string) => snapshot.documentCategories?.includes(requested) ? requested : "Otros";

export async function POST(request: Request) {
  try {
    const member = await requirePlatformMember(request);
    if (member instanceof Response) return member;
    const drive = getDriveClient("cases");
    if (!drive) return json({ error: "La conexión de Google Drive requiere configuración." }, 503);
    const length = Number(request.headers.get("Content-Length"));
    if (request.headers.get("Content-Type")?.includes("application/json")) {
      if (length > 4096) return json({ error: "Descripción del archivo inválida." }, 400);
      const input = await request.json().catch(() => null);
      if (!input || typeof input.caseId !== "string" || !validCase(input.caseId) || typeof input.name !== "string" || !input.name.trim() || input.name.length > 512 ||
        typeof input.type !== "string" || !Number.isInteger(input.size) || input.size < 1 || input.size > maxCaseFileBytes ||
        typeof input.uploadKey !== "string" || !/^[0-9a-f]{64}$/.test(input.uploadKey)) {
        return json({ error: "Selecciona un expediente y un archivo de hasta 25 MB." }, 400);
      }
      const { caseId, name, type, size, uploadKey } = input as { caseId: string; name: string; type: string; size: number; uploadKey: string };
      return await serializeCaseDrive(caseId, async () => {
        const { snapshot } = await readState(member.db);
        const item = snapshot.cases.find((entry) => entry.id === caseId);
        if (!item) return json({ error: "El expediente debe estar guardado en la plataforma antes de adjuntar documentos." }, 404);
        const category = documentCategory(snapshot, String(input.category || ""));
        const result = await startCaseDriveUpload(drive, item, member.name, { name, type, size, uploadKey, category });
        return result.stored
          ? json(await registerDriveUpload(member.db, caseId, member.name, category, result.stored))
          : json({ uploadToken: result.uploadToken });
      });
    }
    if (length > driveUploadChunkBytes + 128 * 1024) return json({ error: "Vuelve a seleccionar el archivo para subirlo por partes." }, 413);
    const form = await request.formData().catch(() => null);
    const caseId = String(form?.get("caseId") || "").trim();
    const file = form?.get("file");
    if (!validCase(caseId) || !(file instanceof File) || !file.size) return json({ error: "Selecciona un expediente y un archivo válido." }, 400);
    if (file.size > driveUploadChunkBytes) return json({ error: "Vuelve a seleccionar el archivo para subirlo por partes." }, 413);

    return await serializeCaseDrive(caseId, async () => {
      const { snapshot } = await readState(member.db);
      const item = snapshot.cases.find((entry) => entry.id === caseId);
      if (!item) return json({ error: "El expediente debe estar guardado en la plataforma antes de adjuntar documentos." }, 404);
      const category = documentCategory(snapshot, String(form?.get("category") || ""));
      const stored = await uploadFileForCase(drive, item, file, category);
      const commit = await registerDriveUpload(member.db, caseId, member.name, category, stored);
      return json(commit);
    });
  } catch (error) {
    return error instanceof CaseDriveError ? json({ error: error.message }, error.status) : json({ error: "Drive no pudo completar la subida. Vuelve a intentar." }, 502);
  }
}

export async function PUT(request: Request) {
  try {
    const member = await requirePlatformMember(request);
    if (member instanceof Response) return member;
    const drive = getDriveClient("cases");
    if (!drive) return json({ error: "La conexión de Google Drive requiere configuración." }, 503);
    const session = decodeDriveUploadSession(request.headers.get("X-BV-Upload-Token") || "", member.name);
    const start = request.headers.get("X-BV-Upload-Offset");
    if (Number(request.headers.get("Content-Length")) > driveUploadChunkBytes) return json({ error: "El fragmento es demasiado grande." }, 413);
    const bytes = await request.arrayBuffer();
    const result = await writeCaseDriveChunk(drive, session, start === null ? null : Number(start), bytes);
    if (!result.stored) return json({ nextOffset: result.nextOffset });
    const commit = await registerDriveUpload(member.db, session.caseId, member.name, session.category, result.stored);
    return json(commit);
  } catch (error) {
    return error instanceof CaseDriveError ? json({ error: error.message }, error.status) : json({ error: "Se interrumpió la subida a Drive. Puedes volver a intentarla." }, 502);
  }
}

export async function GET(request: Request) {
  try {
    const member = await requirePlatformMember(request);
    if (member instanceof Response) return member;
    const id = new URL(request.url).searchParams.get("documento") || "";
    if (!/^D-drive-[\w-]+$/.test(id)) return json({ error: "Documento inválido." }, 400);
    const drive = getDriveClient("cases");
    if (!drive) return json({ error: "La conexión de Google Drive requiere configuración." }, 503);
    const { snapshot } = await readState(member.db);
    const document = snapshot.documents.find((entry) => entry.id === id && snapshot.cases.some((item) => item.id === entry.caseId));
    if (!document?.driveFileId || document.id !== "D-drive-" + document.driveFileId) return json({ error: "Documento no disponible." }, 404);
    const { data: metadata } = await drive.files.get({ fileId: document.driveFileId, fields: "appProperties,trashed", supportsAllDrives: true });
    if (metadata.trashed || metadata.appProperties?.bvCaseId !== document.caseId || !metadata.appProperties?.bvUploadKey) return json({ error: "Documento no disponible." }, 404);
    const { data } = await drive.files.get({ fileId: document.driveFileId, alt: "media", supportsAllDrives: true }, { responseType: "stream" });
    return new Response(Readable.toWeb(data) as ReadableStream, {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(document.name).replace(/['()]/g, (value) => "%" + value.charCodeAt(0).toString(16))}`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return error instanceof CaseDriveError ? json({ error: error.message }, error.status) : json({ error: "No se pudo descargar el archivo de Drive." }, 502);
  }
}
