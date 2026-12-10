import { assistantDateLabel, assistantDateRange, assistantToday, validAssistantDate } from "./assistant-dates";
import { caseCounterparties, counterpartyLabel } from "./case-counterparties.mjs";
import { caseStages, primaryCaseStage } from "./case-presentation";
import { visibleCaseText } from "./case-text";
import { normalizeClientNationalId } from "./client-contact";
import { normalizeAssistantText } from "./guided-assistant";
import { amountValue, formatCaseAmount, formatCOP, hasDocumentedOpenStatus, outstandingFeeBalance } from "./platform-analytics";
import { displayPlatformPerson, juanOwner } from "./platform-assigned-tasks";
import type { CaseRecord, PlatformSnapshot } from "./platform-types";

type SnapshotData = Pick<PlatformSnapshot, "cases" | "tasks" | "alerts" | "payments" | "documents">;
export type AssistantData = SnapshotData & {
  today: string;
  user: string;
  clientKey: (caseId: string) => string;
};

export type AssistantCaseTopic = "progress" | "notes" | "filings" | "parties" | "owners" | "cities" | "finance" | "tasks" | "agenda" | "reminders" | "deadlines" | "documents" | "contact" | "history";

const words = (text: string) => normalizeAssistantText(text).replace(/[^a-z0-9]+/g, " ").trim();
const hasPhrase = (text: string, term: string) => Boolean(term) && ` ${text} `.includes(` ${term} `);
const displayText = (text: string, limit = 240) => {
  const value = visibleCaseText(text.trim()).replace(/\s+/g, " ");
  return value.length > limit ? value.slice(0, limit).trimEnd() + "…" : value;
};
const plural = (total: number, one: string, many = one + "s") => `${total} ${total === 1 ? one : many}`;
const code = (text: string) => text.replace(/^0+(?=\d)/, "");

function nameWords(text: string) {
  return words(text)
    .replace(/\b(?:buenos dias|buenas tardes|buenas noches|por favor|me puedes|me podria|puedes|podrias|me dices|a las? \d{1,2}(?: \d{2})?(?: am| pm)?)\b/g, " ")
    .split(/\s+/)
    .filter((word) => /^[a-z]{2,}$/.test(word) && !ignoredWords.has(word));
}

const ignoredWords = new Set(
  "hola yo mi mis me nos se de del el la las los le con contra en al para por a un una su sus es son hay fue han ha hizo hecho paso tenemos tiene tienen tengo va van como que cual cuales cuanto cuantos cuanta cuantas quien quienes cuando donde esta este ese esa esto eso favor quiero necesito dime decir ver revisar revisa consulta consultar buscar busca busque encuentre encontrar mostrar muestra saber informacion resumen avance avanzo situacion estado etapa sigue falta faltan actual ultimo ultima ultimos ultimas caso casos expediente expedientes cliente clientes senor senora senorita don dona nombre apellido apellidos cedula cc documento documentos identificacion numero novedad novedades anotacion anotaciones nota notas historia historial cambios movimiento movimientos radicado radicados radicacion radico proceso procesos judicial tramite tramita ciudad ciudades vive reside origen demandado demandada contraparte contrapartes respondio responsable responsables asignado asignada asignadas lleva pago pagos paga pagado pagada pagados pagadas honorario honorarios abono abonos cobrado cobrar debe saldo total pendiente pendientes tareas tarea alerta alertas recordatorios recordatorio vencimiento vence vencen plazo plazos audiencia audiencias familiar contacto celular telefono correos correo email direccion carpeta carpetas abrir abre crear crea actualizar actualiza modifica cambiar cambia editar agregar agrega anadir anade registrar registra deja dejar anota anotame anotar apunte apunta apuntar guardar guarda nueva nuevo hacer haz programa programar programame recuerdame avisa avisame recordar recordarme hoy manana ayer pasado lunes martes miercoles jueves viernes sabado domingo proximo proximos proxima proximas dias dia mes semana fecha llamame llamar listo sobre algo".split(" "),
);

export function hasCaseReference(text: string) {
  return /\d{5,}|\bbv\s*[- ]|\b(?:cedula|cc|identificacion)\s*:?[ .]*\d/.test(normalizeAssistantText(text)) || nameWords(text).length > 0;
}

export function findAssistantCases(cases: CaseRecord[], text: string): CaseRecord[] {
  const normalized = normalizeAssistantText(text);
  const ids = [...normalized.matchAll(/\bbv\s*-?\s*(\d+)\b/g)].map((match) => code(match[1]));
  if (ids.length) {
    return cases.filter((item) => ids.includes(code(item.id.replace(/^bv\s*-?\s*/i, ""))));
  }
  const labeled = normalized.match(/\b(?:cedula|cc|identificacion|documento)\s*(?:numero|nro|no\.)?\s*[:#]?\s*(\d(?:[. \u00a0]*\d){4,10})(?![. \u00a0]*\d)/)?.[1];
  const normalizeId = (value: string) => normalizeClientNationalId(value.replace(/\s+/g, " "));
  const numbers = (normalized.match(/\b\d(?:[. \u00a0]*\d){4,10}(?![. \u00a0]*\d)\b/g) ?? []).map(normalizeId).filter(Boolean);
  if (labeled || numbers.length) {
    const candidates = labeled ? [normalizeId(labeled)].filter(Boolean) : numbers;
    const byId = cases.filter((item) => item.nationalId && candidates.includes(normalizeId(item.nationalId)));
    if (byId.length || labeled || !nameWords(text).length) return byId;
  }
  const question = words(text);
  const nameKeys = cases.map((item) => ({ item, name: words(item.client.split("(", 1)[0]) }));
  const full = nameKeys.filter(({ name }) => name.includes(" ") && hasPhrase(question, name));
  if (full.length) return full.map(({ item }) => item);
  const terms = nameWords(text);
  if (!terms.length) return [];
  return nameKeys.filter(({ name }) => {
    const parts = name.split(" ");
    return terms.every((term) => parts.some((part) => part === term || term.length >= 4 && part.startsWith(term)));
  }).map(({ item }) => item);
}

export function caseQuestionTopic(text: string): AssistantCaseTopic | undefined {
  const question = words(text);
  if (/\b(honorarios|recaudo|cobrado|abonos?|saldo|pagos?|pag[oó]|pagado|cobrar)\b/.test(question)) return "finance";
  if (/\b(radicad[oa]s?|radicacion|numero de proceso)\b/.test(question)) return "filings";
  if (/\b(contrapartes?|demandad[oa]s?|contra quien)\b/.test(question)) return "parties";
  if (/\b(responsables?|quien lleva|quien esta a cargo|asignado a quien)\b/.test(question)) return "owners";
  if (/\b(ciudad(?:es)?|vive|reside|donde se (?:tramita|lleva|presenta|radico))\b/.test(question)) return "cities";
  if (/\b(anotacion(?:es)?|notas?)\b/.test(question)) return "notes";
  if (/\b(historial|movimientos?|cambios?|actividad)\b/.test(question)) return "history";
  const task = /\btareas?\b/.test(question);
  const reminder = /\b(recordatorios?|alertas?)\b/.test(question);
  const deadline = /\b(plazos?|vence[nr]?|vencimientos?|audiencias?)\b/.test(question);
  if (task || reminder || deadline) {
    if (task && !reminder) return "tasks";
    if (reminder && !task && !deadline) return "reminders";
    if (deadline && !reminder && !task) return "deadlines";
    return "agenda";
  }
  if (/\b(que sigue|que falta|que hay pendiente|que pendientes)\b/.test(question)) return "agenda";
  if (/\b(documentos?|carpeta|enlaces?|adjuntos?)\b/.test(question) && !/\bdocumento\s+\d/.test(question)) return "documents";
  if (/\b(contacto|celular(?:es)?|telefonos?|correos?|email|familiar)\b/.test(question)) return "contact";
  if (/\b(casos?|expedientes?|estado|avance|novedad(?:es)?|en que va|como va|en que quedo|busca|buscar|consulta|resumen)\b/.test(question)) return "progress";
}

function recentNotes(item: CaseRecord, today: string) {
  return (item.annotations ?? [])
    .filter((entry) => validAssistantDate(entry.date) && entry.date <= today)
    .sort((a, b) => b.date.localeCompare(a.date));
}

type AgendaItem = { caseId: string; title: string; date: string; time?: string; owner?: string; kind: "plazo" | "recordatorio" | "tarea" };

function pendingAgenda(data: AssistantData): AgendaItem[] {
  const caseIds = new Set(data.cases.map((item) => item.id));
  const links = new Set(data.tasks.map((task) => `${task.caseId}/${task.id}`));
  const caseEvents = data.cases.filter((item) => item.status !== "Cerrado").flatMap((item) => {
    const reminders: AgendaItem[] = (item.annotations ?? []).filter((note) => note.reminderDate).map((note) => ({
      caseId: item.id, title: note.reference || "Revisar anotación", date: note.reminderDate!, kind: "recordatorio",
    }));
    if (links.has(`${item.id}/${item.alertTaskId}`) || item.alertDismissedKey === `${item.dueDate || ""}|${item.alertDate || ""}`) return reminders;
    if (item.dueDate) reminders.push({ caseId: item.id, title: item.deadlineLabel || "Vencimiento del expediente", date: item.dueDate, time: item.dueTime, kind: "plazo" });
    if (item.alertDate && item.alertDate !== item.dueDate) reminders.push({
      caseId: item.id, title: item.alertMessage || "Alerta del expediente", date: item.alertDate, kind: "recordatorio",
    });
    return reminders;
  });
  const rows: AgendaItem[] = [
    ...caseEvents,
    ...data.tasks.filter((task) => !task.done).map((task) => ({
      caseId: task.caseId, title: task.title, date: task.dueDate, time: task.dueTime, owner: task.owner, kind: "tarea" as const,
    })),
    ...data.alerts.filter((alert) => !alert.done).map((alert) => ({
      caseId: alert.caseId, title: alert.title, date: alert.date, time: alert.time, owner: alert.owner, kind: "recordatorio" as const,
    })),
  ];
  return rows.filter((row) => caseIds.has(row.caseId))
    .sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999") || (a.time || "").localeCompare(b.time || ""));
}

function agendaLine(row: AgendaItem, today: string) {
  const date = row.date ? assistantDateLabel(row.date) + (row.time ? " a las " + row.time : "") : "Sin fecha";
  const overdue = row.date && row.date < today && row.kind !== "recordatorio" ? " · fecha vencida" : "";
  return `${date} · ${displayText(row.title, 125)}${row.owner ? " · " + displayPlatformPerson(row.owner) : ""}${overdue}`;
}

function summarizeRows<T>(rows: T[], format: (row: T) => string, limit = 6) {
  return rows.slice(0, limit).map((row) => "• " + format(row)).concat(rows.length > limit ? [`… y ${rows.length - limit} más.`] : []).join("\n");
}

export function answerAssistantCase(item: CaseRecord, topic: AssistantCaseTopic, data: AssistantData, question = ""): string {
  const header = `${item.client} · ${item.id}`;
  const byCase = <T extends { caseId: string }>(items: T[]) => items.filter((entry) => entry.caseId === item.id);
  const notes = recentNotes(item, data.today);
  const noteLine = (note: (typeof notes)[number]) => `${assistantDateLabel(note.date)} · ${displayText(note.reference, 60)} — ${displayText(note.text)}`;
  const status = item.status || "Sin estado documentado";
  const range = assistantDateRange(question, data.today);
  const inRange = (date: string) => !range || date >= range.start && date <= range.end;
  const agenda = () => byCase(pendingAgenda(data)).filter((row) => inRange(row.date) && (range || row.kind !== "recordatorio" || row.date >= data.today));
  switch (topic) {
    case "notes":
      return `${header}\n${notes.length ? summarizeRows(notes, noteLine, 4) : item.notes.length ? summarizeRows(item.notes, (note) => displayText(note), 4) : "Sin anotaciones registradas."}`;
    case "filings": {
      const filings = item.filings?.map((row) => [row.number, row.kind, row.date ? assistantDateLabel(row.date) : ""].filter(Boolean).join(" · ")) ?? [];
      const legacy = item.customValues?.local_radicado;
      const records = [...filings, ...(!filings.length && legacy ? [legacy] : []), ...(item.filingNotes ?? [])];
      return `${header}\n${records.length ? summarizeRows(records, (row) => displayText(row)) : "Sin radicación registrada."}`;
    }
    case "parties":
      return `${header}\nContrapartes · ${counterpartyLabel(item.counterparty) || "Por confirmar"}${item.counterpartyNote ? "\n" + displayText(item.counterpartyNote) : ""}`;
    case "owners":
      return `${header}\nResponsable · ${item.owners.map(displayPlatformPerson).join(", ") || "Sin asignar"}`;
    case "cities":
      return `${header}\nCiudad del cliente · ${item.clientCity || "Por confirmar"}\nCiudad del trámite · ${item.filingCity || "Por confirmar"}`;
    case "finance": {
      const payments = byCase(data.payments).filter((payment) => inRange(payment.date)).sort((a, b) => b.date.localeCompare(a.date));
      if (range) {
        const total = payments.reduce((sum, payment) => sum + payment.amount, 0);
        return `${header}\n${plural(payments.length, "abono registrado", "abonos registrados")} ${range.label} · ${formatCOP(total)}${payments.length ? "\n" + summarizeRows(payments, (payment) => `${assistantDateLabel(payment.date)} · ${formatCOP(payment.amount)}`) : ""}`;
      }
      const balance = outstandingFeeBalance(item.fees, item.paid);
      return `${header}\nHonorarios · ${formatCaseAmount(item.fees, "Por definir")}\nPagado · ${formatCOP(amountValue(item.paid))}\nSaldo · ${balance === null ? "Por definir" : formatCOP(balance)}${payments.length ? "\nÚltimo abono · " + formatCOP(payments[0].amount) + " el " + assistantDateLabel(payments[0].date) : ""}`;
    }
    case "tasks": {
      const rows = agenda().filter((row) => row.kind === "tarea");
      const done = byCase(data.tasks).filter((task) => task.done).length;
      return `${header}\n${plural(rows.length, "tarea pendiente", "tareas pendientes")} y ${plural(done, "completada")}.${rows.length ? "\n" + summarizeRows(rows, (row) => agendaLine(row, data.today)) : ""}`;
    }
    case "reminders":
    case "deadlines":
    case "agenda": {
      const rows = agenda().filter((row) => topic === "reminders" ? row.kind === "recordatorio"
        : topic === "deadlines" ? row.kind === "plazo" || row.kind === "recordatorio" && /audiencia/i.test(row.title) : true);
      const label = topic === "reminders" ? "recordatorios" : topic === "deadlines" ? "plazos o audiencias" : "tareas, plazos o recordatorios";
      return `${header}\n${rows.length ? summarizeRows(rows, (row) => agendaLine(row, data.today)) : `Sin ${label} pendientes registrados${range ? " " + range.label : ""}.`}`;
    }
    case "documents": {
      const documents = byCase(data.documents);
      return `${header}\n${documents.length ? summarizeRows(documents, (document) => `${displayText(document.name)} · ${displayText(document.category)}`) : "Sin documentos vinculados."}${item.driveUrl ? "\nTiene carpeta de Drive vinculada." : ""}`;
    }
    case "contact": {
      const phones = [...new Set([item.phone, item.relativePhone, ...(item.additionalPhones ?? [])].filter(Boolean))];
      return `${header}\nTeléfonos registrados · ${phones.join(", ") || "Sin teléfono"}\nCorreo · ${item.email || "Sin correo"}`;
    }
    case "history":
      return `${header}\n${item.history.length ? summarizeRows(item.history, (row) => `${row.at} · ${displayText(row.action, 80)} · ${displayPlatformPerson(row.by)}`, 5) : "Sin cambios registrados."}`;
    default: {
      const next = agenda().find((event) => event.date && event.date >= data.today);
      const latest = notes[0];
      return [
        header,
        `Estado · ${status}${item.statusSourceDate ? " · documentado el " + assistantDateLabel(item.statusSourceDate) : ""}`,
        `Pestaña · ${primaryCaseStage(item)}`,
        `Tipo de proceso · ${item.type || "Por definir"}`,
        ...(item.caseSubject ? [`Asunto · ${displayText(item.caseSubject)}`] : []),
        `Contrapartes · ${counterpartyLabel(item.counterparty) || "Por confirmar"}`,
        `Responsable · ${item.owners.map(displayPlatformPerson).join(", ") || "Sin asignar"}`,
        latest ? `Última anotación · ${noteLine(latest)}` : item.notes.length ? "Anotación sin fecha · " + displayText(item.notes[0]) : "Sin anotaciones registradas.",
        next ? `Próxima fecha · ${agendaLine(next, data.today)}` : item.dueDate ? `Vencimiento registrado · ${assistantDateLabel(item.dueDate)}` : "Sin próximo plazo fechado.",
      ].join("\n");
    }
  }
}

const singularWords = (value: string) => words(value)
  .replace(/\b(indemnizacion|pension|reliquidacion|radicacion)es\b/g, "$1")
  .replace(/\b([a-z]+[oa])s\b/g, "$1");

function mentionedOptions(text: string, options: string[]) {
  const unique = [...new Set(options)].filter(Boolean).sort((a, b) => b.length - a.length);
  let remaining = ` ${singularWords(text)} `;
  return unique.filter((option) => {
    const phrase = ` ${singularWords(option)} `;
    if (!remaining.includes(phrase)) return false;
    remaining = remaining.replace(phrase, " ");
    return true;
  });
}

function requestedOwner(question: string, user: string) {
  if (/\b(?:mis|mios|mias|tengo|a mi cargo|asignad[oa]s? a mi)\b/.test(question)) return user;
  if (/\b(?:juan|jp)\b/.test(question)) return juanOwner;
  if (/\bluis\b/.test(question)) return "Luis Hernando Barrios";
  return "";
}

export function answerAssistantStatistics(text: string, data: AssistantData): string | undefined {
  const question = words(text);
  const caseCount = /\b(?:casos?|expedientes?|clientes?|procesos?|pensiones|indemnizaciones|reliquidaciones|demandas)\b/.test(question);
  const wantsQuantity = /\b(?:cuant[oa]s?|total|numero|cantidad|porcentaje|cuenta|contar|contamos)\b/.test(question);
  const listCases = /\b(?:cuales (?:son )?(?:los )?|(?:muestra|lista)(?:me)? (?:los )?)\b(?:casos|expedientes|procesos)\b/.test(question);
  const group = question.match(/\b(?:por|en cada|de cada) (estado|tipo|contraparte|entidad|responsable|abogado|etapa|pestana|ciudad)\b/)?.[1];
  const report = /\b(?:estadis?ticas?|distribucion|cifras|indicadores|balance general|mas casos)\b/.test(question);
  const monetary = /\b(?:recaudo|honorarios|cobrado|recaudado|recaudar|cobrar|abonos?|saldo|pagos?|pagado|pagaron|ingresos)\b/.test(question);
  if (!report && !group && !listCases && !(wantsQuantity && (caseCount || monetary || /\b(?:activos|cerrados|prospectos|ejecutivos)\b/.test(question)))) return;

  const owner = requestedOwner(question, data.user);
  const partyOptions = data.cases.flatMap((item) => caseCounterparties(item.counterparty));
  const parties = mentionedOptions(question, partyOptions);
  const types = mentionedOptions(question, data.cases.map((item) => item.type));
  const city = mentionedOptions(question, data.cases.flatMap((item) => [item.clientCity || "", item.filingCity || ""]))[0];
  const filingCity = /\b(?:tramite|radicad[oa]s?|demanda|judicial)\b/.test(question);
  const active = /\b(?:activ[oa]s?|abiert[oa]s?)\b/.test(question);
  const closed = /\b(?:cerrad[oa]s?|cerraron|cerrados)\b/.test(question);
  const states = mentionedOptions(question, data.cases.map((item) => item.status));
  const stage = caseStages.find((item) => item.id !== "Expedientes" && [item.id, item.stored].some((label) => hasPhrase(singularWords(question), singularWords(label))));
  const paidCases = caseCount && /\b(?:pagad[oa]s?|pagos?|abonos?|pagaron)\b/.test(question) && !/\bpor (?:pago|fecha)\b/.test(question);
  const settledOnly = /\b(?:pagad[oa]s?|completamente pagad[oa]s?)\b/.test(question);
  const missingId = /\bsin (?:cedula|identificacion)\b/.test(question);
  const missingParty = /\bsin contraparte\b/.test(question);
  if (!parties.length && /\b(?:contra|contraparte es)\s+[a-z]/.test(question)) return "Indícame el nombre de la contraparte como aparece en el catálogo.";

  const range = assistantDateRange(text, data.today);
  const paymentsInRange = range && paidCases ? new Set(data.payments.filter((payment) => payment.date >= range.start && payment.date <= range.end).map((payment) => payment.caseId)) : null;
  const scopes = [
    owner && displayPlatformPerson(owner),
    ...parties.map((party) => "Contraparte " + party),
    ...types,
    city && `${filingCity ? "Ciudad del trámite" : "Ciudad del cliente"} ${city}`,
    active && "Activos con estado documentado",
    closed && "Cerrados",
    ...states.filter((state) => !closed || state !== "Cerrado"),
    stage?.id,
    missingId && "Sin cédula",
    missingParty && "Sin contraparte",
  ].filter(Boolean);
  const scopeCases = data.cases.filter((item) => {
    if (owner && !item.owners.includes(owner)) return false;
    if (parties.length && !parties.some((party) => caseCounterparties(item.counterparty).includes(party))) return false;
    if (types.length && !types.includes(item.type)) return false;
    if (city && (filingCity ? item.filingCity : item.clientCity) !== city) return false;
    if (stage && primaryCaseStage(item) !== stage.id) return false;
    if (!range || monetary) return true;
    const dayInRange = (day: string) => day >= range.start && day <= range.end;
    const creation = /\b(?:nuev[oa]s?|crearon|cread[oa]s?|abrieron|registraron)\b/.test(question);
    return item.history.some((entry) => {
      if (!entry.timestamp || !Number.isFinite(entry.timestamp) || creation && entry.action !== "Caso creado") return false;
      return dayInRange(assistantToday(new Date(entry.timestamp)));
    }) || !creation && (dayInRange(item.statusSourceDate ?? "") || (item.annotations ?? []).some((note) => dayInRange(note.date)));
  });
  const cases = scopeCases.filter((item) => {
    if (closed && item.status !== "Cerrado" || active && !hasDocumentedOpenStatus(item.status)) return false;
    if (states.length && !states.includes(item.status)) return false;
    if (missingId && item.nationalId || missingParty && caseCounterparties(item.counterparty).length) return false;
    return !paidCases || ((paymentsInRange ? paymentsInRange.has(item.id) : amountValue(item.paid) > 0) && (!settledOnly || outstandingFeeBalance(item.fees, item.paid) === 0));
  });
  const scope = scopes.length ? "\n" + scopes.join(" · ") : "";
  const clients = new Set(cases.map((item) => data.clientKey(item.id))).size;

  if (group) {
    const counts = new Map<string, number>();
    for (const item of cases) {
      const names = group === "estado" ? [item.status] : group === "tipo" ? [item.type]
        : group === "contraparte" || group === "entidad" ? caseCounterparties(item.counterparty)
          : group === "responsable" || group === "abogado" ? item.owners.map(displayPlatformPerson)
            : group === "ciudad" ? [filingCity ? item.filingCity : item.clientCity] : [primaryCaseStage(item)];
      for (const name of new Set(names.length ? names : ["Sin registrar"])) counts.set(name || "Sin registrar", (counts.get(name || "Sin registrar") ?? 0) + 1);
    }
    const sorted = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "es"));
    const breakdown = summarizeRows(sorted, ([label, count]) => `${label} · ${plural(count, "caso")}`, 10);
    const multi = ["responsable", "abogado", "contraparte", "entidad"].includes(group) ? "\nUn caso puede figurar en más de un grupo." : "";
    return `${plural(cases.length, "caso")} por ${group}${scope}${breakdown ? "\n" + breakdown + multi : ""}`;
  }
  if (/\bporcentaje\b/.test(question)) {
    const base = !closed && !active && !states.length && !paidCases && !missingId && !missingParty ? data.cases.length : scopeCases.length;
    if (!base) return "Sin casos registrados para calcular el porcentaje.";
    const percentage = new Intl.NumberFormat("es-CO", { style: "percent", maximumFractionDigits: 1 }).format(cases.length / base);
    return `${percentage} · ${cases.length} de ${plural(base, "caso")}${scope}`;
  }
  if (listCases && (scopes.length || range)) {
    const list = summarizeRows(cases, (item) => `${item.client} · ${item.id} · ${item.status}`);
    return `${plural(cases.length, "caso")}${scope}${list ? "\n" + list : ""}`;
  }
  if (listCases && !wantsQuantity && !report && !monetary) return;

  const keys = new Set(cases.map((item) => item.id));
  const payments = data.payments.filter((payment) => keys.has(payment.caseId) && (!range || payment.date >= range.start && payment.date <= range.end));
  const paid = range ? payments.reduce((sum, payment) => sum + payment.amount, 0) : cases.reduce((sum, item) => sum + amountValue(item.paid), 0);
  const fees = cases.reduce((sum, item) => sum + amountValue(item.fees), 0);
  const balances = cases.flatMap((item) => {
    const balance = outstandingFeeBalance(item.fees, item.paid);
    return balance === null ? [] : [balance];
  });
  const balance = balances.reduce((sum, current) => sum + current, 0);
  if (monetary && !caseCount && !report) {
    if (/\b(?:cuantos|cuantas|numero|cantidad)\b/.test(question) && /\b(?:pagos|abonos)\b/.test(question)) return `${plural(payments.length, "abono registrado", "abonos registrados")}${range ? " " + range.label : ""}.${scope}`;
    if (/\b(?:saldo|cobrar|adeudan|por pagar)\b/.test(question)) return `Saldo pendiente en honorarios definidos · ${formatCOP(balance)}.${scope}`;
    if (/\bhonorarios\b/.test(question) && !/\b(?:pagos?|pagado|abonos?|recaudo|recaudado|cobrado|ingresos)\b/.test(question)) return `Honorarios acordados · ${formatCOP(fees)}.${scope}`;
    return `Recaudo registrado · ${formatCOP(paid)}${range ? " " + range.label : ""}.${scope}`;
  }

  if (/\bclientes\b/.test(question) && wantsQuantity && !report) return `${plural(clients, "cliente registrado", "clientes registrados")} en ${plural(cases.length, "expediente")}.${scope}`;
  if (report) return [
    `${plural(cases.length, "caso registrado", "casos registrados")} · ${plural(clients, "cliente")}${scope}`,
    `Activos con estado documentado · ${cases.filter((item) => hasDocumentedOpenStatus(item.status)).length}`,
    `Cerrados · ${cases.filter((item) => item.status === "Cerrado").length}`,
    `Honorarios acordados · ${formatCOP(fees)}`,
    `Recaudo registrado · ${formatCOP(paid)}${range ? " " + range.label : ""}`,
    `Saldo pendiente en honorarios definidos · ${formatCOP(balance)}`,
  ].join("\n");
  const suffix = paidCases ? (settledOnly ? " con honorarios totalmente pagados" : " con pagos registrados") + (range ? " " + range.label : "")
    : range ? (/\b(?:nuev[oa]s?|crearon|cread[oa]s?|abrieron|registraron)\b/.test(question) ? " creados " : " con actividad registrada ") + range.label : " registrados";
  return `${plural(cases.length, "caso")}${suffix}.${scope}`;
}

export function answerAssistantAgenda(text: string, data: AssistantData) {
  const question = words(text);
  const owner = requestedOwner(question, data.user);
  const range = assistantDateRange(text, data.today);
  const overdue = /\b(?:vencid[oa]s?|atrasad[oa]s?)\b/.test(question);
  const topic = caseQuestionTopic(text);
  const onlyTasks = topic === "tasks";
  const onlyReminders = topic === "reminders";
  const onlyDeadlines = topic === "deadlines";
  const caseIndex = new Map(data.cases.map((item) => [item.id, item]));
  const rows = pendingAgenda(data).filter((row) => {
    if (onlyTasks && row.kind !== "tarea" || onlyReminders && row.kind !== "recordatorio") return false;
    if (onlyDeadlines && !(row.kind === "plazo" || row.kind === "recordatorio" && /audiencia/i.test(row.title))) return false;
    if (owner && (row.owner ? row.owner !== owner : !caseIndex.get(row.caseId)?.owners.includes(owner))) return false;
    if (range) return row.date >= range.start && row.date <= range.end;
    if (overdue) return row.kind !== "recordatorio" && Boolean(row.date) && row.date < data.today;
    return row.kind !== "recordatorio" || row.date >= data.today;
  });
  const label = onlyTasks ? plural(rows.length, "tarea pendiente", "tareas pendientes") : onlyReminders ? plural(rows.length, "recordatorio programado", "recordatorios programados") : plural(rows.length, "pendiente registrado", "pendientes registrados");
  const list = summarizeRows(rows, (row) => `${agendaLine(row, data.today)}\n   ${caseIndex.get(row.caseId)?.client} · ${row.caseId}`);
  return { text: `${label}${range ? " " + range.label : ""}${owner ? " · " + displayPlatformPerson(owner) : ""}.${list ? "\n" + list : ""}`, caseIds: [...new Set(rows.slice(0, 6).map((item) => item.caseId))] };
}
