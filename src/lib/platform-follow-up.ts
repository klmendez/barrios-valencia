import type { PlatformSnapshot } from "./platform-types";

type Reason = { kind: "plazo" | "recordatorio" | "tarea" | "alerta"; label: string; date: string; time?: string };

export function caseFollowUps({ cases, tasks, alerts }: Pick<PlatformSnapshot, "cases" | "tasks" | "alerts">, today: string) {
  const horizon = new Date(`${today}T00:00:00Z`);
  horizon.setUTCDate(horizon.getUTCDate() + 7);
  const weekEnd = horizon.toISOString().slice(0, 10);
  const result = new Map<string, Reason[]>();

  for (const item of cases) {
    if (item.status === "Cerrado") continue;
    const reasons: Reason[] = [];
    const linkedTask = item.alertTaskId && tasks.some((task) => task.id === item.alertTaskId);
    const dismissed = item.alertDismissedKey === `${item.dueDate || ""}|${item.alertDate || ""}`;
    if (!linkedTask && !dismissed) {
      if (item.dueDate && item.dueDate <= weekEnd) reasons.push({ kind: "plazo", label: item.deadlineLabel || "Vencimiento del expediente", date: item.dueDate, time: item.dueTime });
      if (item.alertDate && item.alertDate !== item.dueDate && item.alertDate <= weekEnd) reasons.push({ kind: "recordatorio", label: item.alertMessage || "Alerta del expediente", date: item.alertDate });
      if (!item.dueDate && !item.alertDate && item.alert === "Atención prioritaria") reasons.push({ kind: "alerta", label: item.alertMessage || item.alert, date: "" });
    }
    for (const note of item.annotations ?? []) {
      if (note.reminderDate && note.reminderDate >= today && note.reminderDate <= weekEnd) reasons.push({ kind: "recordatorio", label: note.reference, date: note.reminderDate });
    }
    for (const alert of alerts) {
      if (alert.caseId === item.id && !alert.done && alert.date >= today && alert.date <= weekEnd) reasons.push({ kind: "recordatorio", label: alert.title, date: alert.date, time: alert.time });
    }
    for (const task of tasks) {
      if (task.caseId === item.id && !task.done && (!task.dueDate || task.dueDate <= weekEnd)) reasons.push({ kind: "tarea", label: task.title, date: task.dueDate, time: task.dueTime });
    }
    if (reasons.length) result.set(item.id, reasons.sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999") || (a.time || "").localeCompare(b.time || "")));
  }
  return result;
}

export function isScheduledFollowUp(reason: Reason) {
  return Boolean(reason.date) && reason.kind !== "tarea";
}
