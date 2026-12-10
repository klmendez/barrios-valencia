import assert from "node:assert/strict";
import test from "node:test";
import { groupCasesByClient } from "../src/lib/platform-client-groups.ts";
import { primaryCaseStage } from "../src/lib/case-presentation.ts";

test("a person has one stage while retaining all related cases and priority", () => {
  const start = { id: "BV-1", client: "Ana López", nationalId: "12345678", status: "Seguimiento de expediente", customValues: { local_tipo: "Expediente" }, priority: true };
  const current = { id: "BV-2", client: "ANA LOPEZ", nationalId: "12.345.678", status: "Trámite ejecutivo iniciado", customValues: { local_tipo: "Proceso ejecutivo" }, stageTabs: ["Procesos judiciales", "Ejecutivos", "Costas"] };
  const groups = groupCasesByClient([start, current], new Map([[start.id, "2026-01-01"], [current.id, "2026-02-01"]]));
  assert.deepEqual(groups.get(start.id), groups.get(current.id));
  assert.equal(groups.get(start.id).cases.length, 2);
  assert.equal(groups.get(start.id).priority, true);
  assert.equal(primaryCaseStage(groups.get(start.id).primary), "Ejecutivos");
});

test("identical dated case activity can link records without a document", () => {
  const annotations = [{date: "2026-01-15", reference: "Seguimiento", text: "Hoy se radicó la demanda y se corrigió el escrito de notificación al juzgado."}];
  const a = {id: "BV-1", client: "Ana López", annotations, status: "Demanda radicada"};
  const b = {id: "BV-2", client: "ANA LOPEZ", annotations, status: "Demanda admitida"};
  const c = {id: "BV-3", client: "Ana López", status: "Prospecto"};
  const groups = groupCasesByClient([a, b, c], new Map());
  assert.notEqual(groups.get(a.id), groups.get(c.id));
  assert.equal(groups.get(a.id), groups.get(b.id));
});

test("matching names and contact do not override conflicting identity documents", () => {
  const a = {id: "BV-1", client: "Ana López", phone: "3001002000", nationalId: "12345678", status: "Prospecto"};
  const b = {...a, id: "BV-2", nationalId: "22345678"};
  const c = {...a, id: "BV-3", nationalId: ""};
  const groups = groupCasesByClient([a, b, c], new Map());
  assert.equal(new Set(groups.values()).size, 3);
});

test("moving an active case to a different tab outranks a same-day case annotation", () => {
  const notes = new Map([["old", "2026-12-09"], ["moved", "2026-12-09"]]);
  const old = {id: "old", client: "Ana López", nationalId: "12345678", status: "Demanda admitida", customValues: {local_tipo: "Proceso ejecutivo"}};
  const moved = {...old, id: "moved", customValues: {local_tipo: "Expediente"}, history: [{timestamp: Date.parse("2026-12-09T14:00:00Z"), action: "Cambió etapa del expediente", detail: "Expedientes"}]};
  const groups = groupCasesByClient([old, moved], notes);
  assert.equal(groups.get(old.id).primary.id, moved.id);
  assert.equal(primaryCaseStage(groups.get(old.id).primary), "Expedientes");
});
