import { assistantSchedule } from "./assistant-dates";
import { normalizeAssistantText } from "./guided-assistant";
import { juanOwner } from "./platform-assigned-tasks";

export type AssistantEntryKind = "note" | "task" | "reminder" | "document";
export const entryLabels = { note: "anotación", task: "tarea", reminder: "recordatorio", document: "documento" };

export type AssistantEntryRequest = {
  kind: AssistantEntryKind;
  lookup: string;
  text: string;
  date: string;
  time: string;
  owner?: string;
  reminderDate?: string;
};

export type AssistantEntryDraft = AssistantEntryRequest & { id: string; caseId?: string };

export function assistantEntryRequest(message: string, today: string): AssistantEntryRequest | undefined {
  const question = normalizeAssistantText(message);
  if (/^\W*(?:que|cual(?:es)?|cuantos?|cuantas?|cuando|quien|hay|puedo ver|muestra|lista|ver|revisa)\b/.test(question)) return;
  const colon = message.match(/\s*:\s*(?=[^\s\d])/u);
  const cue = message.match(/\s+(?:diciendo(?: que)?|que(?: diga)?)\s+/iu);
  const separator = colon?.index !== undefined ? colon : cue;
  const head = separator ? message.slice(0, separator.index) : message;
  const command = normalizeAssistantText(head);
  const directNote = /\b(?:anota(?:me|r)?|apunta(?:me|r)?)\b/.test(command);
  const directReminder = /\b(?:recuerda(?:me)?|recordar(?:me)?|avisame|avisar(?:me)?)\b/.test(command);
  const action = command.match(/\b(?:crear?|creame|agregar?|agregame|anadir|anade|registra(?:r|me)?|deja(?:r|me)?|pon(?:er|me)?|programa(?:r|me)?|agenda(?:r|me)?|asigna(?:r|me)?|guarda(?:r|me)?|sub[ei]r?|adjunta(?:r|me)?|carga(?:r|me)?|nuev[oa])\s+(?:me\s+)?(?:(?:una?|el|la|los|las|unos|unas|este|esta)\s+)?(nota|anotacion|recordatorio|alerta|tarea|documentos?|archivos?|adjuntos?|pdfs?|fotos?)\b/)?.[1];
  const kind = directNote || action === "nota" || action === "anotacion" ? "note"
    : action === "tarea" ? "task"
      : action && /^(documento|archivo|adjunto|pdf|foto)s?$/.test(action) ? "document"
      : directReminder || action === "recordatorio" || action === "alerta" ? "reminder" : undefined;
  if (!kind) return;
  const body = separator ? message.slice(separator.index! + separator[0].length).trim() : "";
  const target = head.match(/\b(?:(?:en|sobre|del?|para|al)\s+)?(?:(?:el|la)\s+)?(?:caso|expediente)\s+(?:de[l]?\s+)?(.+)/iu);
  const relative = kind !== "note" ? assistantSchedule(message, today) : { date: today, time: "" };
  const ownerName = normalizeAssistantText(head).match(/\b(?:asign\w*\s+a|responsable\s*[:=]?|encargad[oa]\s*[:=]?)\s*(juan|jp|luis)\b/)?.[1];
  const owner = ownerName === "luis" ? "Luis Hernando Barrios" : ownerName ? juanOwner : undefined;

  const reminderBody = directReminder && target && target.index !== undefined
    ? head.slice(0, target.index).replace(/^.*?\b(?:recu[eé]rda(?:me)?|recordar(?:me)?|av[ií]sa(?:me)?|avisar(?:me)?)\s+/iu, "").trim()
    : "";
  const noteReminder = kind === "note" ? message.match(/\b(?:recu[eé]rdame|recordarme|recordatorio (?:para|el))\s+(.+)/iu)?.[1] : "";
  const documentTarget = kind === "document" ? head.match(/\bpara\s+(.+)$/iu)?.[1] : undefined;
  return { kind, lookup: target?.[1] || documentTarget || head, text: body || reminderBody, ...relative, owner, reminderDate: noteReminder ? assistantSchedule(noteReminder, today).date : undefined };
}

export function entryUsesSelectedCase(lookup: string) {
  const words = normalizeAssistantText(lookup).replace(/[¿?¡!.,:]+/g, "").trim();
  return /\b(?:este|ese) (?:caso|expediente)\b/.test(words) ||
    /^(?:por favor |quiero |necesito )?(?:(?:crear?|agregar?|anadir|dejar?|programar?|registrar?|guarda(?:r)?|sub[ei]r?|adjunta(?:r)?|carga(?:r)?|nuev[oa])(?: una?| el| la| los| las)? )?(?:anota(?:me|r)?|apunta(?:me|r)?|nota|anotacion|tarea|recordatorio|alerta|recuerdame|avisame|recordar|documentos?|archivos?|adjuntos?)$/.test(words);
}
