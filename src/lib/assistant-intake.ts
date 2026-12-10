import { caseCounterparties, counterpartyLabel } from "./case-counterparties.mjs";
import { filingNumbers, normalizeCaseCity } from "./case-filing.mjs";
import { caseStages } from "./case-presentation";
import { normalizeClientEmail, normalizeClientNationalId } from "./client-contact";
import { extractCaseDraft, nextMissingCaseField, normalizeAssistantText, questionForCaseDraft, type CaseDraft, type RequiredCaseField } from "./guided-assistant";
import type { CaseRecord } from "./platform-types";

type ContactFields = Pick<CaseDraft, "client" | "phone" | "clientCity"> & {
  email?: string;
  relativeName?: string;
  relativePhone?: string;
  relativeRelationship?: string;
};

export type IntakeDraft = CaseDraft & ContactFields & {
  stage?: string;
  status?: string;
  subject?: string;
  copiedContact?: { nationalId: string; fields: ContactFields };
};

type IntakeOptions = { cases: CaseRecord[]; processTypes: string[]; counterparties: string[]; statuses: string[]; owner: string };

const labels = {
  client: "nombre completo|nombre del cliente|cliente|nombre",
  nationalId: "c[eé]dula(?: del cliente)?|c\\.?c\\.?|identificaci[oó]n",
  phone: "celular del cliente|tel[eé]fono del cliente|cel\\.?|celular|tel[eé]fono|whatsapp",
  email: "correo electr[oó]nico|correo del cliente|correo|e-?mail",
  clientCity: "ciudad del cliente|ciudad de residencia|residencia|municipio del cliente",
  filingCity: "ciudad del tr[aá]mite|ciudad de la demanda|ciudad de radicaci[oó]n|ciudad judicial",
  type: "tipo de proceso|tipo de tr[aá]mite|tipo|tr[aá]mite|proceso",
  counterparty: "contrapartes?|entidad(?:es)? demandada[s]?|demandad[ao]s?",
  owner: "responsable principal|responsable|abogado",
  status: "estado inicial|estado",
  stage: "pesta[ñn]a del expediente|pesta[ñn]a|etapa",
  filingNumber: "n[uú]mero de radicaci[oó]n|n[uú]mero de radicado|radicaci[oó]n|radicado",
  subject: "detalle del asunto|detalle del caso|descripcion|descripci[oó]n|asunto|detalle",
  relativeName: "nombre del familiar|familiar",
  relativePhone: "celular del familiar|tel[eé]fono del familiar",
  relativeRelationship: "parentesco",
} as const;

type IntakeField = keyof typeof labels;
const fields = Object.entries(labels).map(([key, pattern]) => ({ key: key as IntakeField, pattern: new RegExp(`^(?:${pattern})$`, "iu"), source: pattern }));
const labelMatcher = new RegExp(`(?:^|(?<=[\\s;,]))(${fields.map((field) => field.source).join("|")})\\s*[:=]\\s*`, "giu");
const requestedFields: RequiredCaseField[] = ["client", "nationalId", "phone", "type", "counterparty"];
const fieldNames: Record<RequiredCaseField, string> = { client: "nombre", nationalId: "cédula", phone: "celular", type: "tipo de proceso", counterparty: "contrapartes" };
const contactFields: Array<keyof ContactFields> = ["client", "phone", "email", "clientCity", "relativeName", "relativePhone", "relativeRelationship"];

function labeledValues(text: string) {
  const values: Partial<Record<IntakeField, string>> = {};
  const matches = [...text.matchAll(labelMatcher)];
  matches.forEach((match, index) => {
    const field = fields.find((entry) => entry.pattern.test(match[1]));
    const value = text.slice(match.index + match[0].length, matches[index + 1]?.index ?? text.length).trim().replace(/[;,]+$/, "").trim();
    if (field && value) values[field.key] = value;
  });
  return values;
}

const matchingLabel = (value: string | undefined, options: string[]) => value && options.find((option) => normalizeAssistantText(option) === normalizeAssistantText(value));
const phoneValue = (value: string) => value.trim().replace(/[()\s.-]/g, "");
const validPhone = (value: string | undefined) => Boolean(value && /^\+?\d{7,15}$/.test(phoneValue(value)));
const fullEmail = /[\w.!#$%&'*+/=?^_`{|}~-]+@[\w.-]+\.[A-Za-z]{2,}/;

export function intakeCounterparties(value: string) {
  return caseCounterparties(value.split(/[·;]+/).flatMap((entry) => caseCounterparties(entry)));
}

export function looksLikeCaseIntake(text: string) {
  const data = labeledValues(text);
  return Boolean(data.nationalId && (data.client || data.phone) && (data.client && data.phone || data.type || data.counterparty));
}

export function invalidOrMissingCaseFields(draft: IntakeDraft) {
  return requestedFields.filter((field) => {
    if (field === "nationalId") return !normalizeClientNationalId(draft.nationalId || "");
    if (field === "phone") return !validPhone(draft.phone);
    if (field === "type") return /^(?:pension|indemnizacion|proceso|demanda)$/.test(normalizeAssistantText(draft.type ?? "")) || nextMissingCaseField({ ...draft, client: "Cliente", nationalId: "12345", phone: "3001234567", counterparty: "Entidad" }) === "type";
    if (field === "counterparty") return !intakeCounterparties(draft.counterparty || "").length;
    return !draft[field]?.trim();
  });
}

export function caseIntakeMessage(draft: IntakeDraft) {
  const fields = invalidOrMissingCaseFields(draft);
  const reused = draft.copiedContact && Object.keys(draft.copiedContact.fields).length ? "Completé el contacto disponible de esa cédula. " : "";
  if (!fields.length) return reused + "El borrador está listo. Puedes corregir un dato y confirmar la creación.";
  const otherFields = fields.length > 1 ? new Intl.ListFormat("es-CO", { type: "conjunction" }).format(fields.map((field) => fieldNames[field])) : "";
  if (draft.indemnityStage) return reused + questionForCaseDraft(draft, "type");
  return reused + (otherFields ? `Falta completar ${otherFields}. Puedes enviarlo todo en un mensaje o editar el borrador.` : questionForCaseDraft(draft, fields[0]));
}

export function patchCaseIntake(previous: IntakeDraft, patch: Partial<IntakeDraft>) {
  const prior = { ...previous };
  if (patch.nationalId !== undefined && prior.copiedContact && normalizeClientNationalId(patch.nationalId) !== prior.copiedContact.nationalId) {
    for (const key of contactFields) if (prior[key] === prior.copiedContact.fields[key]) delete prior[key];
    delete prior.copiedContact;
  }
  return { ...prior, ...patch };
}

export function readCaseIntake(text: string, previous: IntakeDraft | null, options: IntakeOptions): IntakeDraft {
  const input = labeledValues(text);
  const awaiting = previous ? invalidOrMissingCaseFields(previous)[0] : undefined;
  const parsed = extractCaseDraft(text, options.processTypes, options.counterparties, awaiting, options.owner, previous?.indemnityStage);
  const explicitType = input.type ? extractCaseDraft(input.type, options.processTypes, options.counterparties, "type") : undefined;
  const recognizedType = explicitType?.type || matchingLabel(input.type, options.processTypes);
  const type = recognizedType || (input.type && !explicitType?.indemnityStage ? input.type : undefined);
  const email = input.email || text.match(fullEmail)?.[0];
  const namedOwner = normalizeAssistantText(input.owner || "");
  const owner = /\b(?:juan|jp)\b/.test(namedOwner) ? "Juan Valencia" : /\bluis\b/.test(namedOwner) ? "Luis Hernando Barrios" : undefined;
  const stageInput = normalizeAssistantText(input.stage || "");
  const stageAlias = stageInput === "ejecutivo" ? "Proceso ejecutivo" : stageInput === "judicial" ? "Proceso judicial" : "";
  const stage = caseStages.find((entry) => [entry.id, entry.stored].some((label) => normalizeAssistantText(label) === stageInput))?.stored || stageAlias;
  const status = matchingLabel(input.status, options.statuses) || input.status;
  const parties = input.counterparty ? counterpartyLabel(intakeCounterparties(input.counterparty)) : parsed.counterparty;
  const bareId = !previous?.nationalId && awaiting !== "phone" ? normalizeClientNationalId(text) : null;
  const id = input.nationalId || parsed.nationalId || bareId;
  const nationalId = id ? normalizeClientNationalId(id) || id : undefined;
  const prior = patchCaseIntake(previous ?? {}, nationalId ? { nationalId } : {});
  const draft: IntakeDraft = {
    ...prior,
    ...parsed,
    ...(input.client ? { client: input.client } : {}),
    ...(nationalId ? { nationalId } : {}),
    ...(input.phone ? { phone: phoneValue(input.phone) } : awaiting === "phone" && validPhone(text) ? { phone: phoneValue(text) } : {}),
    ...(email ? { email: normalizeClientEmail(email) ?? email } : {}),
    ...(input.clientCity ? { clientCity: input.clientCity } : {}),
    ...(input.filingCity ? { filingCity: input.filingCity } : {}),
    ...(input.filingNumber ? { filingNumber: input.filingNumber } : {}),
    ...(input.subject ? { subject: input.subject } : {}),
    ...(input.relativeName ? { relativeName: input.relativeName } : {}),
    ...(input.relativePhone ? { relativePhone: phoneValue(input.relativePhone) } : {}),
    ...(input.relativeRelationship ? { relativeRelationship: input.relativeRelationship } : {}),
    ...(type ? { type, indemnityStage: undefined } : {}),
    ...(explicitType?.indemnityStage ? { type: undefined, indemnityStage: explicitType.indemnityStage } : {}),
    ...(parties ? { counterparty: parties } : {}),
    ...(status ? { status } : {}),
    ...(stage ? { stage } : {}),
    owner: owner ?? parsed.owner ?? prior.owner ?? options.owner,
  };
  if (draft.clientCity) draft.clientCity = normalizeCaseCity(draft.clientCity) || draft.clientCity;
  if (draft.filingCity) draft.filingCity = normalizeCaseCity(draft.filingCity) || draft.filingCity;
  if (!draft.nationalId || !normalizeClientNationalId(draft.nationalId)) return draft;
  const matches = options.cases.filter((item) => normalizeClientNationalId(item.nationalId ?? "") === draft.nationalId);
  const nameKey = (name: string) => normalizeAssistantText(name).replace(/\s+/g, " ");
  const names = new Set(matches.map((item) => nameKey(item.client)));
  if (names.size !== 1 || draft.client && !names.has(nameKey(draft.client))) return draft;
  const copied = { ...draft.copiedContact?.fields };
  const related = matches[0];
  for (const field of contactFields) {
    if (draft[field] || !related[field]) continue;
    draft[field] = related[field];
    copied[field] = related[field];
  }
  if (Object.keys(copied).length) draft.copiedContact = { nationalId: draft.nationalId, fields: copied };
  return draft;
}

export function intakeDuplicate(draft: IntakeDraft, cases: CaseRecord[]) {
  const supplied = filingNumbers(draft.filingNumber || "").map((entry) => entry.number);
  if (!supplied.length) return undefined;
  return cases.find((item) => {
    const recorded = (item.filings ?? []).map((entry) => entry.number);
    const prior = filingNumbers(item.customValues?.local_radicado || "").map((entry) => entry.number);
    return supplied.some((number) => recorded.includes(number) || prior.includes(number));
  });
}
