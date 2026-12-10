export const unspecifiedCaseType = "Tipo sin especificar";

export function catalogKey(value: string) {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("es")
    .replace(/[^a-z0-9]+/g, " ").trim();
}

const equivalents: Record<string, string> = {
  "nulidad traslado": "Nulidad de traslado",
  "nulidad de traslado": "Nulidad de traslado",
  "nulidad de trasladoq": "Nulidad de traslado",
  "nulidad tralado": "Nulidad de traslado",
  "nulidad trasaldo": "Nulidad de traslado",
  "nulidad trslado": "Nulidad de traslado",
  "pension vejez": "Pensión de vejez",
  "pension de vejez": "Pensión de vejez",
  "pension invalidez": "Pensión de invalidez",
  "pension de invalidez": "Pensión de invalidez",
  "pension sobreviviente": "Pensión de sobrevivientes",
  "pension sobrevivientes": "Pensión de sobrevivientes",
  "pension de sobreviviente": "Pensión de sobrevivientes",
  "pension de sobrevivientes": "Pensión de sobrevivientes",
  "sobrevivientes": "Pensión de sobrevivientes",
  "reli": "Reliquidación",
  "reliqui": "Reliquidación",
  "reliquidacio": "Reliquidación",
  "reliquidacion": "Reliquidación",
  "reliqudacion": "Reliquidación",
  "rliquidacion": "Reliquidación",
  "rlqidacion": "Reliquidación",
  "indemnizacion sustitutiva": "Indemnización sustitutiva",
  "reliquidacion pensional": "Reliquidación pensional",
  "correccion de historia laboral": "Corrección de historia laboral",
  "correccion historia laboral": "Corrección de historia laboral",
};

export function resolveCaseType(value: string, catalog: readonly string[]) {
  const label = value.trim().replace(/\s+/g, " ");
  const preferred = equivalents[catalogKey(label)] ?? label;
  return catalog.find((type) => catalogKey(type) === catalogKey(preferred)) ?? preferred;
}
