import assert from "node:assert/strict";
import test from "node:test";
import { caseCounterparties, normalizeCounterpartyCatalog } from "../src/lib/case-counterparties.mjs";
import { parseCaseUpdate } from "../src/lib/guided-assistant.ts";
import { summarizeCaseFinance } from "../src/lib/platform-analytics.ts";
import { mergeConcurrentSnapshots } from "../src/lib/platform-concurrent-merge.ts";
import { initialPlatformSnapshot } from "../src/lib/platform-defaults.ts";

test("normalizes duplicate names and known combinations while preserving names containing y", () => {
  assert.deepEqual(normalizeCounterpartyCatalog(["ugpp", " UGPP ", "PORVENIR Y COLPENSIONES", "Apiarios y Bosques SAS"]), ["Apiarios y Bosques SAS", "Colpensiones", "Porvenir", "UGPP"]);
  assert.deepEqual(caseCounterparties("Colpensiones y médico demandado (nombre por confirmar)"), ["Colpensiones"]);
});

test("the assistant can select several registered counterparties", () => {
  assert.deepEqual(parseCaseUpdate("cambia las contrapartes a Colpensiones y Protección", [], [], ["Colpensiones", "Protección"], "Juan Valencia"), { field: "counterparty", value: "Colpensiones · Protección" });
});

test("joint cases contribute to collected fees once regardless of selection order", () => {
  const cases = [
    {id: "1", counterparty: ["Porvenir", "Colpensiones"], type: "Pensión", fees: "1200", paid: "900"},
    {id: "2", counterparty: "COLPENSIONES Y PORVENIR", type: "Pensión", fees: "600", paid: "400"},
  ];
  const groups = summarizeCaseFinance(cases, [{caseId: "1", amount: 900}, {caseId: "2", amount: 400}], "counterparty");
  assert.deepEqual(groups.map(({name, count, paid, paymentCount}) => ({name, count, paid, paymentCount})), [
    {name: "Colpensiones · Porvenir", count: 2, paid: 1300, paymentCount: 2},
  ]);
});

test("concurrent additions and removals preserve independent changes to an existing case", () => {
  const withParties = (counterparty) => ({ ...initialPlatformSnapshot, cases: [{ id: "1", counterparty }] });
  const base = withParties("COLPENSIONES Y PORVENIR");
  const local = withParties(["Porvenir", "UGPP"]);
  const remote = withParties(["Colpensiones", "Porvenir", "Protección"]);
  const result = mergeConcurrentSnapshots(base, local, remote);
  assert.deepEqual(result.conflicts, []);
  assert.deepEqual(result.snapshot.cases[0].counterparty, ["Porvenir", "Protección", "UGPP"]);
});
