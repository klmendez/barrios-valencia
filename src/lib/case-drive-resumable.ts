import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import type { drive_v3 } from "googleapis";
import { CaseDriveError, prepareCaseDriveFile, verifiedCaseDriveFile } from "./case-drive-server";
import { driveAccessToken } from "./google-drive-server";
import { driveUploadChunkBytes } from "./platform-drive-documents";
import type { CaseRecord } from "./platform-types";

export type DriveUploadSession = {
  caseId: string;
  member: string;
  category: string;
  name: string;
  size: number;
  uploadKey: string;
  folderId: string;
  driveFolderUrl: string;
  sessionUrl: string;
  expiresAt: number;
};

const transport = "https://www.googleapis.com/upload/drive/v3/files";

function sessionKey() {
  const secret = process.env.GOOGLE_CASES_CLIENT_SECRET || process.env.GOOGLE_CLIENT_SECRET;
  if (!secret) throw new CaseDriveError("La conexión de Google Drive requiere configuración.", 503);
  return createHash("sha256").update("barrios-valencia:drive-upload-session:v1:").update(secret).digest();
}

function isDriveSessionUrl(value: string) {
  const url = new URL(value);
  return ["https://www.googleapis.com", "https://content.googleapis.com"].includes(url.origin) &&
    url.pathname === "/upload/drive/v3/files" && url.searchParams.has("upload_id");
}

function encodeSession(session: DriveUploadSession) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", sessionKey(), nonce);
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(session)), cipher.final()]);
  return Buffer.concat([nonce, cipher.getAuthTag(), ciphertext]).toString("base64url");
}

export function decodeDriveUploadSession(token: string, member: string): DriveUploadSession {
  try {
    if (token.length > 4096) throw new Error();
    const encoded = Buffer.from(token, "base64url");
    const decipher = createDecipheriv("aes-256-gcm", sessionKey(), encoded.subarray(0, 12));
    decipher.setAuthTag(encoded.subarray(12, 28));
    const decrypted = Buffer.concat([decipher.update(encoded.subarray(28)), decipher.final()]);
    const session = JSON.parse(decrypted.toString("utf8")) as DriveUploadSession;
    if (session.member !== member || session.expiresAt <= Date.now() || !isDriveSessionUrl(session.sessionUrl)) throw new Error();
    return session;
  } catch {
    throw new CaseDriveError("Esta subida ya no está disponible. Vuelve a intentarla.", 410);
  }
}

export async function startCaseDriveUpload(
  drive: drive_v3.Drive,
  item: CaseRecord,
  member: string,
  input: { name: string; type: string; size: number; uploadKey: string; category: string },
) {
  const { folderId, driveFolderUrl, name, prior } = await prepareCaseDriveFile(drive, item, input.name, input.uploadKey);
  if (prior) return { stored: await verifiedCaseDriveFile(drive, prior, name, driveFolderUrl) };
  const access = await driveAccessToken();
  if (!access) throw new CaseDriveError("La conexión de Google Drive requiere configuración.", 503);
  const query = new URLSearchParams({
    uploadType: "resumable", supportsAllDrives: "true", ignoreDefaultVisibility: "true",
    fields: "id,name,webViewLink,parents,appProperties,size",
  });
  const type = /^[\w.+-]+\/[\w.+-]+$/.test(input.type) && !input.type.startsWith("application/vnd.google-apps.") ? input.type : "application/octet-stream";
  const response = await fetch(`${transport}?${query}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${access}`, "Content-Type": "application/json",
      "X-Upload-Content-Type": type, "X-Upload-Content-Length": String(input.size),
    },
    body: JSON.stringify({ name, parents: [folderId], appProperties: { bvCaseId: item.id, bvUploadKey: input.uploadKey } }),
    signal: AbortSignal.timeout(25_000),
    redirect: "manual",
  });
  const sessionUrl = response.headers.get("location");
  if (!response.ok || !sessionUrl || !isDriveSessionUrl(sessionUrl)) throw new CaseDriveError("Drive no pudo iniciar la subida. Vuelve a intentarla.", 502);
  return {
    uploadToken: encodeSession({
      caseId: item.id, member, category: input.category, name, size: input.size, uploadKey: input.uploadKey,
      folderId, driveFolderUrl, sessionUrl, expiresAt: Date.now() + 60 * 60 * 1000,
    }),
  };
}

export async function writeCaseDriveChunk(drive: drive_v3.Drive, session: DriveUploadSession, offset: number | null, bytes: ArrayBuffer) {
  const end = offset === null ? 0 : offset + bytes.byteLength;
  if (offset === null ? bytes.byteLength !== 0
    : !Number.isSafeInteger(offset) || offset < 0 || !bytes.byteLength || bytes.byteLength > driveUploadChunkBytes || end > session.size ||
      (end < session.size && bytes.byteLength % (256 * 1024) !== 0)) {
    throw new CaseDriveError("El fragmento del archivo no es válido.", 400);
  }
  const range = offset === null ? `bytes */${session.size}` : `bytes ${offset}-${end - 1}/${session.size}`;
  const response = await fetch(session.sessionUrl, {
    method: "PUT",
    headers: { "Content-Length": String(bytes.byteLength), "Content-Range": range },
    body: bytes,
    signal: AbortSignal.timeout(40_000),
    redirect: "manual",
  });
  if (response.status === 308) {
    const received = response.headers.get("range")?.match(/^bytes=0-(\d+)$/i)?.[1];
    return { nextOffset: received ? Number(received) + 1 : 0 };
  }
  if (!response.ok) throw new CaseDriveError(
    response.status === 404 ? "Drive cerró la sesión de subida. Vuelve a iniciar la carga." : "Se interrumpió la subida a Drive.",
    response.status === 404 ? 410 : 502,
  );
  const file = await response.json() as drive_v3.Schema$File;
  if (Number(file.size) !== session.size || !file.parents?.includes(session.folderId) ||
    file.appProperties?.bvCaseId !== session.caseId || file.appProperties.bvUploadKey !== session.uploadKey) {
    throw new CaseDriveError("Drive no confirmó el archivo en el expediente correcto.", 502);
  }
  return { stored: await verifiedCaseDriveFile(drive, file, session.name, session.driveFolderUrl) };
}
