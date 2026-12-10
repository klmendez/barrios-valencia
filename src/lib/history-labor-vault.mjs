import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/** @param {string} secret @param {string} caseId @param {Buffer} key */
export function encryptHistoryLaborPassword(secret, caseId, key) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(caseId, "utf8"));
  const ciphertext = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString("base64url");
}

/** @param {string} encrypted @param {string} caseId @param {Buffer} key */
export function decryptHistoryLaborPassword(encrypted, caseId, key) {
  const bytes = Buffer.from(encrypted, "base64url");
  const decipher = createDecipheriv("aes-256-gcm", key, bytes.subarray(0, 12));
  decipher.setAAD(Buffer.from(caseId, "utf8"));
  decipher.setAuthTag(bytes.subarray(12, 28));
  return Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString("utf8");
}
