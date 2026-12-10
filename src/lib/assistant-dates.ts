import { normalizeAssistantText } from "./guided-assistant";

const bogotaDay = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Bogota",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const months = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const weekdays = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"];
const asDate = (year: string, month: string, day: string) => `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;

export const assistantToday = (now = new Date()) => bogotaDay.format(now);

export function validAssistantDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export const validAssistantTime = (value: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
export const assistantDateLabel = (value: string) => validAssistantDate(value) ? value.split("-").reverse().join("/") : value;

function afterDays(today: string, days: number) {
  const date = new Date(`${today}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function assistantSchedule(text: string, today: string) {
  const question = normalizeAssistantText(text);
  const iso = question.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0];
  const numeric = question.match(/\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b/);
  const written = question.match(new RegExp(`\\b(\\d{1,2}) de (${months.join("|")})(?: de (\\d{4}))?\\b`));
  const weekday = question.match(new RegExp(`\\b(?:el|este|proximo) (${weekdays.join("|")})\\b`))?.[1];
  let date = "";
  if (iso) date = iso;
  else if (numeric) date = asDate(numeric[3], numeric[2], numeric[1]);
  else if (written) {
    const month = String(months.indexOf(written[2]) + 1);
    const year = today.slice(0, 4);
    date = asDate(written[3] || year, month, written[1]);
    if (!written[3] && date < today) date = asDate(String(Number(year) + 1), month, written[1]);
  } else if (/\bpasado manana\b/.test(question)) date = afterDays(today, 2);
  else if (/\bmanana\b/.test(question) && !/\b(?:de|en) la manana\b/.test(question)) date = afterDays(today, 1);
  else if (/\bhoy\b/.test(question)) date = today;
  else if (weekday) {
    const offset = (weekdays.indexOf(weekday) - new Date(`${today}T00:00:00Z`).getUTCDay() + 7) % 7;
    date = afterDays(today, offset || (question.includes("proximo " + weekday) ? 7 : 0));
  }

  const timeMatch = question.match(/\b(?:a las?\s+|hora\s*:?\s*)(\d{1,2})(?::([0-5]\d))?\s*(?:([ap])\.?\s*m\.?)?(?![\d:])/)
    ?? question.match(/\b(\d{1,2}):([0-5]\d)\s*(?:([ap])\.?\s*m\.?)?(?![\d:])/);
  let time = "";
  if (timeMatch) {
    const hour = Number(timeMatch[1]);
    const meridian = timeMatch[3];
    if (!meridian || (hour >= 1 && hour <= 12)) {
      const hours = meridian ? hour % 12 + (meridian === "p" ? 12 : 0) : hour;
      time = `${String(hours).padStart(2, "0")}:${timeMatch[2] || "00"}`;
    }
  }
  return { date: validAssistantDate(date) ? date : "", time: validAssistantTime(time) ? time : "" };
}

export type AssistantDateRange = { start: string; end: string; label: string };

export function assistantDateRange(text: string, today: string): AssistantDateRange | null {
  const question = normalizeAssistantText(text);
  if (/\b(?:esta semana|proxima semana|semana pasada)\b/.test(question)) {
    const weekday = new Date(`${today}T00:00:00Z`).getUTCDay();
    const offset = question.includes("proxima semana") ? 7 : question.includes("semana pasada") ? -7 : 0;
    const start = afterDays(today, -((weekday + 6) % 7) + offset);
    const end = afterDays(start, 6);
    return { start, end, label: `del ${assistantDateLabel(start)} al ${assistantDateLabel(end)}` };
  }
  if (/\b(?:este mes|mes pasado)\b/.test(question)) {
    const first = new Date(`${today.slice(0, 7)}-01T00:00:00Z`);
    if (question.includes("mes pasado")) first.setUTCMonth(first.getUTCMonth() - 1);
    const start = first.toISOString().slice(0, 10);
    first.setUTCMonth(first.getUTCMonth() + 1, 0);
    const end = first.toISOString().slice(0, 10);
    return { start, end, label: `del ${assistantDateLabel(start)} al ${assistantDateLabel(end)}` };
  }
  if (/\bproximos (?:siete|7) dias\b/.test(question)) {
    const end = afterDays(today, 7);
    return { start: today, end, label: `hasta el ${assistantDateLabel(end)}` };
  }
  const date = /\bayer\b/.test(question) ? afterDays(today, -1) : assistantSchedule(question, today).date;
  if (date) return { start: date, end: date, label: `el ${assistantDateLabel(date)}` };
  const explicitYear = question.match(/\b(?:en|durante|del ano) (20\d{2})\b/)?.[1];
  const year = explicitYear ?? (/\bano pasado\b/.test(question) ? String(Number(today.slice(0, 4)) - 1) : /\beste ano\b/.test(question) ? today.slice(0, 4) : "");
  return year ? { start: `${year}-01-01`, end: `${year}-12-31`, label: `en ${year}` } : null;
}
