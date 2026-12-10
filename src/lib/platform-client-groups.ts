import type { CaseRecord } from "./platform-types";

type ClientCase = Pick<CaseRecord, "id" | "client" | "nationalId" | "phone" | "filings" | "customValues" | "status" | "statusSourceDate" | "priority" | "annotations"> & {
  history?: Pick<CaseRecord["history"][number], "action" | "detail" | "timestamp">[];
};
export type CaseClientGroup<T extends ClientCase> = { primary: T; cases: T[]; priority: boolean };

function personName(name: string) {
  return name.split("(", 1)[0].normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z]+/g, " ").trim();
}

function identitySignals(item: ClientCase) {
  const phone = item.phone?.replace(/\D/g, "").replace(/^57(?=3\d{9}$)/, "") ?? "";
  const numbers = [...(item.filings?.filter((entry) => entry.kind === "Judicial").map((entry) => entry.number) ?? []), item.customValues?.local_radicado ?? ""];
  const sameAct = (item.annotations ?? []).filter((note) => /^20\d{2}-\d{2}-\d{2}$/.test(note.date) && note.text.length >= 68 &&
    !/reservad|contras[eñ]|password|\bclave\b/i.test(`${note.reference} ${note.text}`) && /audiencia|demanda|petici[oó]n|radic|ejecutiv|sentencia|poder|costas/i.test(note.text));
  return [
    ...(/^3\d{9}$/.test(phone) ? [`phone:${phone}`] : []),
    ...[...new Set(numbers)].filter((number) => /^\d{12}(?:19|20)\d{9}$/.test(number)).map((number) => `filing:${number}`),
    ...sameAct.map((note) => `act:${note.date}:${note.text.trim().replace(/\s+/g, " ").toLowerCase()}`),
  ];
}

export function groupCasesByClient<T extends ClientCase>(cases: T[], annotationDates: ReadonlyMap<string, string>): Map<string, CaseClientGroup<T>> {
  const identities = new Map<string, T[]>();
  const documentedSignals = new Map<string, Set<string>>();
  const add = (key: string, item: T) => identities.set(key, [...(identities.get(key) ?? []), item]);
  const pending: { item: T; signals: string[] }[] = [];

  for (const item of cases) {
    const name = personName(item.client);
    if (!name.includes(" ") || /\b(?:por identificar|sin identificar|por confirmar|sin nombre)\b/.test(name)) {
      add(`case:${item.id}`, item);
      continue;
    }
    const signals = identitySignals(item).map((signal) => `${name}|${signal}`);
    const nationalId = item.nationalId?.replace(/[. ]/g, "") ?? "";
    if (!/^\d{5,11}$/.test(nationalId)) {
      pending.push({ item, signals });
      continue;
    }
    const identity = `document:${nationalId}|${name}`;
    add(identity, item);
    for (const signal of signals) {
      const keys = documentedSignals.get(signal) ?? new Set<string>();
      keys.add(identity);
      documentedSignals.set(signal, keys);
    }
  }

  const tentative = new Map<string, string>();
  for (const { item, signals } of pending) {
    const matches = new Set(signals.flatMap((signal) => [...(documentedSignals.get(signal) ?? [])]));
    const existing = matches.size === 1 ? [...matches][0] : signals.map((signal) => tentative.get(signal)).find(Boolean);
    const key = matches.size > 1 ? `case:${item.id}` : existing ?? `case:${item.id}`;
    add(key, item);
    if (!matches.size) for (const signal of signals) tentative.set(signal, key);
  }

  const phasePriority: Record<string, number> = { Expediente: 0, "Proceso judicial": 1, Costas: 2, "Proceso ejecutivo": 3 };
  const completed = (item: T) => Number(["Cerrado", "Costas cobradas"].includes(item.status));
  const recent = (item: T) => {
    const stageChange = item.history?.find((entry) => entry.timestamp && (entry.action === "Cambió etapa del expediente" || entry.action === "Actualizó expediente desde Telegram" && entry.detail.startsWith("Pestaña principal:")))?.timestamp;
    const annotation = Date.parse(annotationDates.get(item.id) ?? "");
    const status = Date.parse(item.statusSourceDate ?? "");
    return Math.max(Number.isFinite(annotation) ? annotation : 0, Number.isFinite(status) ? status : 0, Number.isFinite(stageChange) ? stageChange! : 0);
  };
  const lookup = new Map<string, CaseClientGroup<T>>();
  for (const members of identities.values()) {
    members.sort((a, b) => completed(a) - completed(b) || recent(b) - recent(a) ||
      (phasePriority[b.customValues?.local_tipo ?? ""] ?? 0) - (phasePriority[a.customValues?.local_tipo ?? ""] ?? 0) || a.id.localeCompare(b.id));
    const group = { primary: members[0], cases: members, priority: members.some((item) => item.priority) };
    for (const item of members) lookup.set(item.id, group);
  }
  return lookup;
}
