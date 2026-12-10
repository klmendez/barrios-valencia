import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (context.parentURL?.includes("/src/lib/") && /^\.\/[^.]+$/.test(specifier)) {
      return nextResolve(specifier + ".ts", context);
    }
    return nextResolve(specifier, context);
  },
});
const { assistantToday, assistantSchedule, assistantDateRange } = await import("../src/lib/assistant-dates.ts");
const { answerAssistantAgenda, answerAssistantCase, answerAssistantStatistics, findAssistantCases, caseQuestionTopic } = await import("../src/lib/assistant-case-data.ts");
const { assistantEntryRequest } = await import("../src/lib/assistant-entries.ts");
const { invalidOrMissingCaseFields, intakeCounterparties, intakeDuplicate, looksLikeCaseIntake, patchCaseIntake, readCaseIntake } = await import("../src/lib/assistant-intake.ts");
const { applyDriveDocumentCommit, googleDriveFolderId } = await import("../src/lib/platform-drive-documents.ts");
hooks.deregister();

const first = {
  id: "BV-010", client: "MARÍA DEL RÍO", nationalId: "12348001", owners: ["Juan Valencia", "Luis Hernando Barrios"],
  type: "Pensión de vejez", status: "Demanda radicada", counterparty: ["Colpensiones", "Protección"],
  customValues: { local_tipo: "Proceso judicial" }, notes: [], history: [], fees: "3000000", paid: "1000000",
  clientCity: "Popayán", filingCity: "Cali", alertDate: "", dueDate: "2026-12-14",
  annotations: [
    { date: "2026-12-15", text: "Fecha futura", reference: "Conversación" },
    { date: "2026-12-08", text: "Se presentó el poder.", reference: "Radicación" },
    { date: "2026-12-06", text: "Contraseña HL EJEMPLO-RESERVADO", reference: "Historia laboral" },
  ],
};
const second = {
  ...first, id: "BV-011", nationalId: "123480019", owners: ["Juan Valencia"], status: "Cerrado", dueDate: "",
  counterparty: ["Porvenir"], paid: "", fees: "", annotations: [], customValues: { local_tipo: "Expediente" },
};
const third = {
  ...second, id: "BV-012", client: "LUCÍA VEGA", nationalId: "21234567", status: "Esperando respuesta", owners: ["Luis Hernando Barrios"],
};
const context = {
  today: "2026-12-10", user: "Juan Valencia", clientKey: (id) => id,
  cases: [first, second, third],
  tasks: [
    { id: "t1", title: "Revisar anexos", caseId: first.id, owner: "Juan Valencia", dueDate: "2026-12-11", done: false },
    { id: "t2", title: "Ya se presentó", caseId: first.id, owner: "Juan Valencia", dueDate: "2026-12-11", done: true },
  ],
  alerts: [
    { id: "a1", title: "Revisión de oficio", caseId: first.id, owner: "Juan Valencia", date: "2026-12-11", time: "09:00", done: false },
    { id: "a2", title: "Evento anterior", caseId: first.id, owner: "Juan Valencia", date: "2026-12-09", done: false },
  ],
  payments: [
    { caseId: first.id, amount: 500000, date: "2026-12-04" },
    { caseId: first.id, amount: 500000, date: "2026-11-04" },
  ],
  documents: [],
};

test("identifica por apellidos o cédula exacta y conserva coincidencias múltiples", () => {
  assert.deepEqual(findAssistantCases(context.cases, "¿En qué va DEL RIO?").map((item) => item.id), ["BV-010", "BV-011"]);
  assert.deepEqual(findAssistantCases(context.cases, "¿En qué va el caso de la cédula 12.348.001?").map((item) => item.id), ["BV-010"]);
  assert.deepEqual(findAssistantCases(context.cases, "BV-12").map((item) => item.id), ["BV-012"]);
  assert.deepEqual(findAssistantCases(context.cases, "cédula 123480"), []);
});

test("distingue estado, notas, ciudades y fechas pendientes documentadas", () => {
  const progress = answerAssistantCase(first, "progress", context);
  assert.match(progress, /Estado · Demanda radicada/);
  assert.match(progress, /08\/12\/2026.*Se presentó el poder/);
  assert.match(progress, /Próxima fecha.*11\/12\/2026/);
  assert.doesNotMatch(progress, /Fecha futura/);
  const notes = answerAssistantCase(first, "notes", context);
  assert.match(notes, /reservado/);
  assert.doesNotMatch(notes, /EJEMPLO-RESERVADO/);
  assert.match(answerAssistantCase(first, "cities", context), /Ciudad del cliente · Popayán\nCiudad del trámite · Cali/);
  assert.equal(caseQuestionTopic("¿Cuándo vence?"), "deadlines");
});

test("cuenta casos y clientes según su unidad y usa los abonos del período solicitado", () => {
  assert.match(answerAssistantStatistics("¿Cuántos casos tienen?", context), /^3 casos registrados/);
  assert.match(answerAssistantStatistics("¿Cuántos casos cerrados hay?", context), /^1 caso/);
  assert.match(answerAssistantStatistics("¿Cuántos casos tengo?", context), /^2 casos.*\nJuan Pablo Valencia/s);
  assert.match(answerAssistantStatistics("Estadísticas por contraparte", context), /Colpensiones · 1 caso[\s\S]*Protección · 1 caso/);
  assert.match(answerAssistantStatistics("¿Cuánto hemos recaudado este mes?", context), /500\.000/);
  assert.match(answerAssistantStatistics("¿Cuánto hemos recaudado?", context), /1\.000\.000/);
  const sameClient = { ...context, clientKey: (id) => id === second.id ? first.id : id };
  assert.match(answerAssistantStatistics("¿Cuántos clientes tienen?", sameClient), /^2 clientes registrados en 3 expedientes/);
});

test("consulta la agenda por fecha y separa tareas de recordatorios", () => {
  const reminder = answerAssistantAgenda("¿Qué recordatorios tengo mañana?", context);
  assert.match(reminder.text, /^1 recordatorio programado el 11\/12\/2026/);
  assert.match(reminder.text, /Revisión de oficio/);
  assert.doesNotMatch(reminder.text, /Evento anterior|Revisar anexos/);
  const task = answerAssistantAgenda("¿Qué tareas tengo mañana?", context);
  assert.match(task.text, /1 tarea pendiente.*11\/12\/2026/);
  assert.match(task.text, /Revisar anexos/);
  assert.doesNotMatch(task.text, /Ya se presentó|Revisión de oficio/);
  assert.doesNotMatch(answerAssistantCase(first, "reminders", context), /Revisar anexos/);
});

test("separa la fecha de una anotación de su recordatorio explícito", () => {
  const draft = assistantEntryRequest("Anota para María del Río: Se radicó el 08/12/2026. Recuérdame el 15 de enero de 2027.", context.today);
  assert.equal(draft.kind, "note");
  assert.equal(draft.date, "2026-12-10");
  assert.equal(draft.reminderDate, "2027-01-15");
  assert.match(draft.text, /Se radicó el 08\/12\/2026/);
  assert.equal(assistantEntryRequest("¿Qué tareas tiene María?", context.today), undefined);
  assert.equal(assistantEntryRequest("Crear tarea para María: redactar recordatorio al cliente", context.today).kind, "task");
});

test("usa el día de Bogotá y no ajusta fechas inválidas", () => {
  assert.equal(assistantToday(new Date("2026-12-11T01:00:00.000Z")), "2026-12-10");
  assert.deepEqual(assistantSchedule("Mañana a las 2:30 p. m.", context.today), { date: "2026-12-11", time: "14:30" });
  assert.equal(assistantSchedule("31/02/2027", context.today).date, "");
  assert.deepEqual(assistantDateRange("esta semana", context.today), { start: "2026-12-07", end: "2026-12-13", label: "del 07/12/2026 al 13/12/2026" });
});

const intakeOptions = {
  cases: context.cases,
  processTypes: ["Pensión de vejez", "Reliquidación pensional", "Indemnización sustitutiva"],
  counterparties: ["Colpensiones", "Protección"],
  statuses: ["Prospecto", "Esperando respuesta"],
  owner: "Juan Valencia",
};

test("prepara un expediente completo a partir de un mensaje con varios campos", () => {
  const pasted = [
    "Nombre: Paula Hernández",
    "Cédula: 79.432.100",
    "Celular: +57 300 999 0000",
    "Tipo de proceso: Reliquidación pensional",
    "Contrapartes: Colpensiones y Protección",
    "Estado: Esperando respuesta",
    "Etapa: judicial",
    "Ciudad del cliente: Popayán",
    "Ciudad del trámite: Cali",
    "Correo: cliente@example.com",
    "Responsable: Luis",
    "Asunto: Estudio de los soportes del trámite",
  ].join("\n");
  assert.equal(looksLikeCaseIntake(pasted), true);
  const draft = readCaseIntake(pasted, null, intakeOptions);
  assert.deepEqual(invalidOrMissingCaseFields(draft), []);
  assert.equal(draft.client, "Paula Hernández");
  assert.equal(draft.nationalId, "79432100");
  assert.equal(draft.phone, "+573009990000");
  assert.equal(draft.counterparty, "Colpensiones · Protección");
  assert.deepEqual(intakeCounterparties(draft.counterparty), ["Colpensiones", "Protección"]);
  assert.equal(draft.stage, "Proceso judicial");
  assert.equal(draft.status, "Esperando respuesta");
  assert.equal(draft.clientCity, "Popayán");
  assert.equal(draft.filingCity, "Cali");
  assert.equal(draft.owner, "Luis Hernando Barrios");
  assert.equal(draft.email, "cliente@example.com");
  assert.equal(draft.subject, "Estudio de los soportes del trámite");
});

test("reutiliza solo el contacto de una cédula y lo actualiza si se corrige la identificación", () => {
  const caseRecord = { ...first, phone: "3001000001", email: "contacto@example.com", filings: [{ number: "76001310501520260020300" }] };
  const draft = readCaseIntake("12.348.001", {}, { ...intakeOptions, cases: [caseRecord] });
  assert.equal(draft.client, first.client);
  assert.equal(draft.phone, "3001000001");
  assert.equal(draft.type, undefined);
  assert.equal(draft.counterparty, undefined);
  const change = patchCaseIntake({ ...draft, phone: "3001000002" }, { nationalId: "99990002" });
  assert.equal(change.client, undefined);
  assert.equal(change.email, undefined);
  assert.equal(change.phone, "3001000002");
  assert.equal(intakeDuplicate({ filingNumber: "760013105015-20260020300" }, [caseRecord])?.id, first.id);
  assert.equal(assistantEntryRequest("Adjunta un documento al caso BV-010", context.today)?.kind, "document");
});

test("registra un archivo de Drive una vez y conserva el enlace anterior del expediente", () => {
  const folder = "https://drive.google.com/drive/folders/abcd_123";
  const document = { id: "D-drive-file1", caseId: first.id, name: "Poder.pdf", category: "Poder", driveFileId: "file1" };
  const commit = { document, driveFolderUrl: folder, history: { undo: { documentId: document.id } } };
  const snapshot = { ...context, cases: [{ ...first, driveUrl: "https://example.com/carpeta" }, second], documents: [] };
  const next = applyDriveDocumentCommit(snapshot, commit);
  assert.equal(next.cases[0].driveUrl, "https://example.com/carpeta");
  assert.equal(next.cases[0].driveFolderUrl, folder);
  assert.equal(next.cases[1], second);
  assert.deepEqual(applyDriveDocumentCommit(next, commit), next);
  assert.equal(googleDriveFolderId("https://drive.google.com/drive/u/0/folders/abcd_123?usp=sharing"), "abcd_123");
  assert.equal(googleDriveFolderId("https://other.example/drive/folders/abcd_123"), "");
});
