/** @param {string} name */
export function counterpartyKey(name) {
  return name.normalize("NFD").replace(/\p{M}/gu, "").trim().replace(/\s+/g, " ").toLocaleLowerCase("es");
}

const registeredNames = new Map([
  "Clínica La Estancia", "Colfondos", "Colmena", "Colpatria", "Colpensiones", "Dumian", "Elena Ceballos",
  "Ferromiscelánea", "FOMAG", "Gobernación del Cauca", "Hospital San Juan de Dios de Cali",
  "Junta Nacional de Calificación de Invalidez", "Medimás EPS", "Ministerio de Defensa Nacional", "Nueva EPS",
  "Obeymar Cubillos", "Porvenir", "Protección", "Sandra Liliana Gutiérrez", "Servientrega", "Skandia", "UGPP",
].map((name) => [counterpartyKey(name), name]));

/** @type {Map<string, string[]>} */
const legacyGroups = new Map([
  ["dumian y estancia", ["Dumian", "Clínica La Estancia"]],
  ["obeymar cubillos y otros cali cali", ["Obeymar Cubillos"]],
  ["medimas - y una ips", ["Medimás EPS"]],
  ["colpensiones y medico demandado (nombre por confirmar)", ["Colpensiones"]],
  ["ingeniero caicedo (nombre por confirmar)", []],
]);

/** @param {string} name */
export function normalizeCounterpartyName(name) {
  const clean = name.trim().replace(/\s+/g, " ");
  if (["medimas", "eps medimas"].includes(counterpartyKey(clean))) return "Medimás EPS";
  return registeredNames.get(counterpartyKey(clean)) ?? clean;
}

/** @param {string} value */
function legacyNames(value) {
  const legacy = legacyGroups.get(counterpartyKey(value));
  if (legacy) return legacy;
  const parts = value.split(/\s+(?:y|e)\s+|,\s*/i).map(normalizeCounterpartyName).filter(Boolean);
  return parts.length > 1 && parts.every((name) => registeredNames.has(counterpartyKey(name))) ? parts : [value];
}

/** @param {string | string[]=} value */
export function caseCounterparties(value) {
  const names = typeof value === "string" ? legacyNames(value) : value ?? [];
  /** @type {Map<string, string>} */
  const unique = new Map();
  for (const name of names) {
    const clean = normalizeCounterpartyName(name);
    if (clean && !unique.has(counterpartyKey(clean))) unique.set(counterpartyKey(clean), clean);
  }
  return [...unique.values()].sort((a, b) => a.localeCompare(b, "es"));
}

/** @param {string | string[]=} value */
export function counterpartyLabel(value) {
  return caseCounterparties(value).join(" · ");
}

/** @param {string[]} catalog */
export function normalizeCounterpartyCatalog(catalog) {
  return caseCounterparties(catalog.flatMap(legacyNames));
}
