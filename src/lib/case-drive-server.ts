import { createHash } from "node:crypto";
import { Readable } from "node:stream";
import type { drive_v3 } from "googleapis";
import { driveUploadKeyInput, googleDriveFolderId, safeDriveEntryName } from "./platform-drive-documents";
import type { CaseRecord } from "./platform-types";

const folderMime = "application/vnd.google-apps.folder";
const fileFields = "id,name,webViewLink,mimeType,trashed,capabilities(canAddChildren)";
const operations = new Map<string, Promise<void>>();

export class CaseDriveError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function serializeCaseDrive<T>(key: string, run: () => Promise<T>): Promise<T> {
  const previous = operations.get(key) ?? Promise.resolve();
  let release!: () => void;
  const gate = new Promise<void>((done) => { release = done; });
  const lock = previous.then(() => gate);
  operations.set(key, lock);
  await previous;
  try { return await run(); }
  finally {
    release();
    if (operations.get(key) === lock) operations.delete(key);
  }
}

function failureCode(error: unknown) {
  if (!error || typeof error !== "object") return 0;
  if ("response" in error && error.response && typeof error.response === "object" && "status" in error.response) return Number(error.response.status);
  return "code" in error ? Number(error.code) : 0;
}

async function checkFolder(drive: drive_v3.Drive, id: string) {
  const { data } = await drive.files.get({ fileId: id, fields: fileFields, supportsAllDrives: true });
  if (data.trashed || data.mimeType !== folderMime || !data.capabilities?.canAddChildren) throw new CaseDriveError("La cuenta conectada requiere permiso para subir a esa carpeta de Drive.", 403);
  let cursor: string | undefined;
  do {
    const { data: shared } = await drive.permissions.list({ fileId: id, fields: "nextPageToken,permissions(type)", pageToken: cursor, supportsAllDrives: true, pageSize: 100 });
    if (shared.permissions?.some((entry) => entry.type === "anyone")) throw new CaseDriveError("La carpeta tiene acceso público. Usa una carpeta privada para el expediente.", 409);
    cursor = shared.nextPageToken || undefined;
  } while (cursor);
  return data;
}

async function searchDrive(drive: drive_v3.Drive, query: string) {
  const { data } = await drive.files.list({
    q: `trashed = false and ${query}`,
    fields: `files(${fileFields})`,
    spaces: "drive",
    supportsAllDrives: true,
    includeItemsFromAllDrives: true,
    pageSize: 10,
    orderBy: "createdTime",
  });
  return data.files?.[0];
}

async function createFolder(drive: drive_v3.Drive, name: string, appProperties: Record<string, string>, parent?: string) {
  const { data } = await drive.files.create({
    requestBody: { name, mimeType: folderMime, appProperties, ...(parent ? { parents: [parent] } : {}) },
    fields: fileFields,
    supportsAllDrives: true,
    ignoreDefaultVisibility: true,
  });
  if (!data.id) throw new CaseDriveError("Drive no confirmó la creación de la carpeta.", 502);
  return data;
}

async function workspaceFolder(drive: drive_v3.Drive) {
  const configured = process.env.GOOGLE_DRIVE_CASES_FOLDER_ID?.trim();
  if (configured) return checkFolder(drive, googleDriveFolderId(configured) || configured);
  return serializeCaseDrive("case-folder-root", async () => {
    const found = await searchDrive(drive, `mimeType = '${folderMime}' and appProperties has { key='bvArea' and value='internal-cases' }`);
    if (found?.id) return checkFolder(drive, found.id);
    return createFolder(drive, "Expedientes Barrios Valencia", { bvArea: "internal-cases" });
  });
}

async function caseFolder(drive: drive_v3.Drive, item: CaseRecord) {
  const saved = googleDriveFolderId(item.driveFolderUrl || "");
  if (saved) return checkFolder(drive, saved);
  const legacy = googleDriveFolderId(item.driveUrl || "");
  if (legacy) {
    try { return await checkFolder(drive, legacy); }
    catch (error) {
      if (!(error instanceof CaseDriveError) && ![403, 404].includes(failureCode(error))) throw error;
    }
  }
  const root = await workspaceFolder(drive);
  if (!root.id || !/^[\w-]+$/.test(root.id)) throw new CaseDriveError("Drive no confirmó la carpeta de expedientes.", 502);
  const found = await searchDrive(drive, `mimeType = '${folderMime}' and '${root.id}' in parents and appProperties has { key='bvCaseId' and value='${item.id}' }`);
  if (found?.id) return checkFolder(drive, found.id);
  return createFolder(drive, safeDriveEntryName(`${item.id} · ${item.client}`, item.id), { bvCaseId: item.id }, root.id);
}

function observedLink(file: drive_v3.Schema$File) {
  if (file.webViewLink?.startsWith("https://")) return file.webViewLink;
  throw new CaseDriveError("Drive guardó el archivo, pero aún falta confirmar su enlace. Vuelve a intentar.", 502);
}

export async function prepareCaseDriveFile(drive: drive_v3.Drive, item: CaseRecord, filename: string, uploadKey: string) {
  const folder = await caseFolder(drive, item);
  if (!folder.id || !/^[\w-]+$/.test(folder.id)) throw new CaseDriveError("Drive no confirmó la carpeta del expediente.", 502);
  const folderInfo = folder.webViewLink ? folder : (await drive.files.get({ fileId: folder.id, fields: fileFields, supportsAllDrives: true })).data;
  const driveFolderUrl = observedLink(folderInfo);
  const prior = await searchDrive(drive, `'${folder.id}' in parents and appProperties has { key='bvUploadKey' and value='${uploadKey}' }`);
  return { folderId: folder.id, driveFolderUrl, name: safeDriveEntryName(filename, "Documento"), prior };
}

export async function verifiedCaseDriveFile(drive: drive_v3.Drive, stored: drive_v3.Schema$File, name: string, driveFolderUrl: string) {
  if (!stored.id) throw new CaseDriveError("Drive no confirmó la subida del archivo.", 502);
  const fileInfo = stored.webViewLink ? stored : (await drive.files.get({ fileId: stored.id, fields: fileFields, supportsAllDrives: true })).data;
  return { driveFileId: stored.id, url: observedLink(fileInfo), name: stored.name || name, driveFolderUrl };
}

export async function uploadFileForCase(drive: drive_v3.Drive, item: CaseRecord, file: File, category: string) {
  const bytes = Buffer.from(await file.arrayBuffer());
  const uploadKey = createHash("sha256").update(driveUploadKeyInput(item.id, file.name, category)).update(bytes).digest("hex");
  const { folderId, driveFolderUrl, name, prior } = await prepareCaseDriveFile(drive, item, file.name, uploadKey);
  const stored = prior ?? (await drive.files.create({
    requestBody: { name, parents: [folderId], appProperties: { bvUploadKey: uploadKey, bvCaseId: item.id } },
    media: { mimeType: file.type && !file.type.startsWith("application/vnd.google-apps.") ? file.type : "application/octet-stream", body: Readable.from(bytes) },
    fields: fileFields,
    supportsAllDrives: true,
    ignoreDefaultVisibility: true,
  })).data;
  return verifiedCaseDriveFile(drive, stored, name, driveFolderUrl);
}
