import assert from "node:assert/strict";
import test from "node:test";
import { caseHasEventOnDate, caseMatchesOwner, caseMatchesQuery, latestAnnotationDate, sortCasesByLatestAnnotation } from "../src/lib/platform-filters.ts";
import { resolveCaseType } from "../src/lib/case-type-catalog.ts";

const expediente = {
  id: "BV-123",
  client: "ANA PÉREZ",
  nationalId: "123456",
  phone: "3001234567",
  counterparty: "Colpensiones",
  type: "Pensión de vejez",
  status: "Pendiente",
  owners: ["Juan Valencia"],
  alert: "Sin alerta",
  alertDate: "",
  dueDate: "",
  annotations: [],
  history: [],
};

test("a new case is searchable by client, ID, type and counterparty", () => {
  for (const term of ["ana pérez", "BV-123", "pensión", "colpensiones", "123456"]) {
    assert.equal(caseMatchesQuery(expediente, term), true, term);
  }
  assert.equal(caseMatchesQuery(expediente, "UGPP"), false);
  assert.equal(caseMatchesOwner(expediente, "Juan"), true);
  assert.equal(caseMatchesOwner(expediente, "Luis"), false);
  assert.equal(caseMatchesQuery({ ...expediente, customValues: { "CF-1": "Demanda presentada" } }, "demanda presentada"), true);
});

test("today includes linked due dates, reminders and payments", () => {
  const date = "2026-10-07";
  assert.equal(caseHasEventOnDate(expediente, [], date), false);
  assert.equal(caseHasEventOnDate({ ...expediente, dueDate: date }, [], date), true);
  assert.equal(caseHasEventOnDate({ ...expediente, annotations: [{ reminderDate: date }] }, [], date), true);
  assert.equal(caseHasEventOnDate(expediente, [{ caseId: expediente.id, date }], date), true);
  assert.equal(caseHasEventOnDate(expediente, [{ caseId: "otro", date }], date), false);
});

test("the registry keeps a single label for known spelling variants", () => {
  const catalog = ["Nulidad de traslado", "Pensión de vejez", "Nulidad de afiliación"];
  assert.equal(resolveCaseType(" NULIDAD  TRASALDO ", catalog), "Nulidad de traslado");
  assert.equal(resolveCaseType("pension vejez", catalog), "Pensión de vejez");
  assert.equal(resolveCaseType("NULIDAD DE AFILIACION", catalog), "Nulidad de afiliación");
  assert.equal(resolveCaseType("Ineficacia de traslado", catalog), "Ineficacia de traslado");
});

test("the case search finds the original detail after its type is standardized", () => {
  const item = { ...expediente, type: "Reliquidación", caseSubject: "RELIQUIDACIÓN 80 % LEY 33" };
  assert.equal(caseMatchesQuery(item, "reliquidacion"), true);
  assert.equal(caseMatchesQuery(item, "ley 33"), true);
});

test("recent case updates use the latest dated annotation and keep undated cases last", () => {
  const older = { id: "older", annotations: [{ date: "2026-01-15", reminderDate: "2026-12-10" }] };
  const newer = { id: "newer", annotations: [{ date: "2027-11-05" }, { date: "2026-06-01" }, { date: "2026-03-01" }] };
  const undated = { id: "undated", annotations: [{ date: "2026-11-31" }], dueDate: "2026-12-11" };
  const cases = [older, undated, newer];
  const dates = new Map(cases.map((item) => [item.id, latestAnnotationDate(item.annotations, "2026-12-09")]));
  assert.equal(dates.get("older"), "2026-01-15");
  assert.equal(dates.get("undated"), "");
  assert.deepEqual(sortCasesByLatestAnnotation(cases, dates).map((item) => item.id), ["newer", "older", "undated"]);
  assert.deepEqual(sortCasesByLatestAnnotation(cases, dates, "oldest").map((item) => item.id), ["older", "newer", "undated"]);
});
