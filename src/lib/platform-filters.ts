import { counterpartyLabel } from "./case-counterparties.mjs";
import type { CounterpartyValue } from "./platform-types";

export type SearchableCase = {
  id: string;
  client: string;
  clientCity?: string;
  filingCity?: string;
  filings?: { number: string }[];
  nationalId?: string;
  phone?: string;
  additionalPhones?: string[];
  email?: string;
  relativeName?: string;
  relativePhone?: string;
  relativeRelationship?: string;
  counterparty: CounterpartyValue;
  type: string;
  caseSubject?: string;
  status: string;
  customValues?: Record<string, string>;
  owners: string[];
  alert: string;
  alertDate: string;
  dueDate: string;
  annotations?: { reminderDate?: string }[];
  history: { timestamp?: number }[];
};

export type DatedPayment = { caseId: string; date: string };

export function latestAnnotationDate(annotations: readonly { date: string }[] | undefined, through: string) {
  return (annotations ?? []).reduce((latest, { date }) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date <= latest || date > through) return latest;
    const parsed = new Date(`${date}T00:00:00Z`);
    return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date ? date : latest;
  }, "");
}

export function sortCasesByLatestAnnotation<T extends { id: string }>(cases: readonly T[], dates: ReadonlyMap<string, string>, order: "recent" | "oldest" = "recent") {
  return [...cases].sort((a, b) => {
    const first = dates.get(a.id) || "";
    const second = dates.get(b.id) || "";
    if (first === second) return 0;
    if (!first) return 1;
    if (!second) return -1;
    return order === "recent" ? second.localeCompare(first) : first.localeCompare(second);
  });
}

export function caseMatchesQuery(item: SearchableCase, query: string) {
  const fold = (value: string) => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("es");
  const term = fold(query.trim());
  if (!term) return true;
  const digitQuery = term.replace(/\D/g, "");
  if (/^[\d\s.-]+$/.test(term) && digitQuery.length >= 7 && item.filings?.some((entry) => entry.number.replace(/\D/g, "").includes(digitQuery))) return true;
  return fold(`${item.id} ${item.client} ${item.clientCity ?? ""} ${item.filingCity ?? ""} ${item.filings?.map((entry) => entry.number).join(" ") ?? ""} ${item.nationalId ?? ""} ${item.phone ?? ""} ${item.additionalPhones?.join(" ") ?? ""} ${item.email ?? ""} ${item.relativeName ?? ""} ${item.relativePhone ?? ""} ${item.relativeRelationship ?? ""} ${counterpartyLabel(item.counterparty)} ${item.type} ${item.caseSubject ?? ""} ${item.status} ${Object.values(item.customValues ?? {}).join(" ")} ${item.owners.join(" ")} ${item.alert} ${item.alertDate} ${item.dueDate}`).includes(term);
}

export function caseMatchesOwner(item: SearchableCase, ownerPrefix: string) {
  return item.owners.some((owner) => owner.startsWith(ownerPrefix));
}

export function caseHasEventOnDate(item: SearchableCase, payments: DatedPayment[], date: string) {
  return item.dueDate === date || item.alertDate === date || (item.annotations ?? []).some((annotation) => annotation.reminderDate === date) || payments.some((payment) => payment.caseId === item.id && payment.date === date) || item.history.some((entry) => entry.timestamp && new Date(entry.timestamp).toLocaleDateString("sv-SE") === date);
}
