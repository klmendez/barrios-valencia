import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test from "node:test";
import { caseCitiesFromText, filingNumbers, normalizeCaseCity } from "../src/lib/case-filing.mjs";
import { extractCaseDraft, parseCaseUpdate } from "../src/lib/guided-assistant.ts";
import { caseMatchesQuery } from "../src/lib/platform-filters.ts";
import { decryptHistoryLaborPassword, encryptHistoryLaborPassword } from "../src/lib/history-labor-vault.mjs";

test("preserves long filing digits and recognizes administrative identifiers", () => {
  assert.deepEqual(filingNumbers("19001310500 2 20260000800 SIUGJ; 2026-1979614 del 2 feb 2026"), [
    { number: "19001310500220260000800", kind: "Judicial" },
    { number: "2026-1979614", kind: "Administrativo" },
  ]);
  assert.deepEqual(filingNumbers("1,90E+22"), []);
  assert.equal(caseMatchesQuery({filings: [{number: "19001310500220260000800"}]}, "19001310500 2 20260000800"), true);
});

test("the guided assistant separates the client and filing cities", () => {
  assert.equal(normalizeCaseCity("Cali o Popayán"), "");
  assert.deepEqual(caseCitiesFromText("Ciudad del cliente: POPAYA y ciudad del trámite: CALI"), { clientCity: "Popayán", filingCity: "Cali" });
  const draft = extractCaseDraft("Contraparte: UGPP; Ciudad del cliente: Bogota; ciudad del trámite: POPAYAN. Radicado 2026-1979614", [], ["UGPP"]);
  assert.deepEqual([draft.clientCity, draft.filingCity, draft.filingNumber], ["Bogotá", "Popayán", "2026-1979614"]);
  assert.equal(draft.counterparty, "UGPP");
  assert.deepEqual(parseCaseUpdate("cambia ciudad del trámite a CALI", [], [], [], "Juan Valencia"), { field: "filingCity", value: "Cali" });
});

test("password ciphertext is bound to the corresponding case", () => {
  const key = randomBytes(32);
  const password = "prueba-reservada con espacios";
  const encrypted = encryptHistoryLaborPassword(password, "BV-1", key);
  assert.equal(decryptHistoryLaborPassword(encrypted, "BV-1", key), password);
  assert.throws(() => decryptHistoryLaborPassword(encrypted, "BV-2", key));
  assert.throws(() => decryptHistoryLaborPassword(encrypted, "BV-1", randomBytes(32)));
});
