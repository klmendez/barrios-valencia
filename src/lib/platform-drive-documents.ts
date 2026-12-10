import type { CaseHistoryEntry, CaseRecord, DocumentRecord, PlatformSnapshot } from "./platform-types";

export const maxCaseFileBytes = 25 * 1024 * 1024;
export const driveUploadChunkBytes = 4 * 1024 * 1024;

export const safeDriveEntryName = (name: string, fallback: string) => name.replace(/[\\/:*?"<>|\p{Cc}]/gu, "-").trim().slice(0, 180) || fallback;
export const driveUploadKeyInput = (caseId: string, name: string, category: string) => JSON.stringify([caseId, safeDriveEntryName(name, "Documento"), category]);

export type CaseDocumentCommit = {
  document: DocumentRecord;
  driveFolderUrl: string;
  history: CaseHistoryEntry;
  previousRevision: number;
  revision: number;
};

export function googleDriveFolderId(link: string) {
  try {
    const url = new URL(link);
    if (url.origin !== "https://drive.google.com") return "";
    const id = url.pathname.match(/^\/drive\/(?:u\/\d+\/)?folders\/([\w-]+)\/?$/)?.[1]
      ?? (url.pathname === "/open" ? url.searchParams.get("id") : "");
    return id && /^[\w-]+$/.test(id) ? id : "";
  } catch { return ""; }
}

export function addDriveDocumentToCase(item: CaseRecord, commit: CaseDocumentCommit): CaseRecord {
  if (item.id !== commit.document.caseId) return item;
  const stableFolder = item.driveFolderUrl || commit.driveFolderUrl;
  const history = item.history.some((entry) => entry.undo?.documentId === commit.document.id)
    ? item.history : [commit.history, ...item.history];
  return { ...item, driveUrl: item.driveUrl || stableFolder, driveFolderUrl: stableFolder, history };
}

export function addDriveDocument(documents: DocumentRecord[], document: DocumentRecord) {
  return documents.some((entry) => entry.id === document.id) ? documents : [document, ...documents];
}

export function applyDriveDocumentCommit(snapshot: PlatformSnapshot, commit: CaseDocumentCommit): PlatformSnapshot {
  if (!snapshot.cases.some((item) => item.id === commit.document.caseId)) return snapshot;
  return {
    ...snapshot,
    cases: snapshot.cases.map((item) => addDriveDocumentToCase(item, commit)),
    documents: addDriveDocument(snapshot.documents, commit.document),
  };
}
