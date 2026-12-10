import type { CaseRecord } from "./platform-types";

export const caseStages = [
  { id: "Expedientes", stored: "Expediente", color: "#0f766e", tint: "#ccfbf1" },
  { id: "Procesos judiciales", stored: "Proceso judicial", color: "#1d4ed8", tint: "#dbeafe" },
  { id: "Ejecutivos", stored: "Proceso ejecutivo", color: "#6d28d9", tint: "#ede9fe" },
  { id: "Costas", stored: "Costas", color: "#9a3412", tint: "#ffedd5" },
] as const;

export function primaryCaseStage(item: Pick<CaseRecord, "stageTabs" | "customValues">) {
  return caseStages.find((stage) => stage.stored === item.customValues?.local_tipo)?.id ??
    caseStages.find((stage) => stage.id === item.stageTabs?.[0])?.id ?? "Expedientes";
}

export function statusStyle(status: string, custom?: string) {
  let tone = "#475569";
  if (/costas cobradas|cerrado|cumplimiento|sentencia/i.test(status)) tone = "#166534";
  else if (/pendiente|esperando|subsanaci|confirmar/i.test(status)) tone = "#9a3412";
  else if (/recurso|consulta|ejecutivo/i.test(status)) tone = "#6d28d9";
  else if (/radicad|admitid|audiencia|contestaci/i.test(status)) tone = "#1d4ed8";
  return { color: tone, backgroundColor: `color-mix(in srgb, ${custom ?? tone} 22%, white)`, borderColor: custom ? `color-mix(in srgb, ${custom} 60%, ${tone})` : tone };
}
