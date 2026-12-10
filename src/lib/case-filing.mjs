/** @param {string} text */
export function filingNumbers(text) {
  const groups = text.match(/(?<!\d)\d(?:[ .\u00a0-]*\d){9,22}(?![ .\u00a0-]*\d)/g) ?? [];
  const found = groups.map((value) => {
    const digits = value.replace(/\D/g, "");
    if (/^\d{12}(?:19|20)\d{2}\d{7}$/.test(digits)) return { number: digits, kind: "Judicial" };
    const petition = value.match(/^((?:19|20)\d{2})\s*[_-]\s*(\d{5,10})$/);
    return petition ? { number: `${petition[1]}-${petition[2]}`, kind: "Administrativo" } : null;
  });
  return found.filter((item) => item !== null).filter((item, index, all) => all.findIndex((other) => other.number === item.number) === index);
}

const cities = Object.fromEntries([
  "Popayán", "Cali", "Barranquilla", "Bogotá", "Cartagena", "Jamundí", "Santander de Quilichao", "Medellín", "Palmira", "Cúcuta", "Pasto", "Piendamó", "El Tambo", "Guapi", "Pereira", "Manizales", "Bucaramanga", "Villavicencio", "Ibagué", "Neiva", "Florencia", "Buenaventura", "Cartago", "Patía", "Silvia", "Timbío", "Corinto", "Puerto Tejada", "Miranda", "Padilla", "Caloto",
].map((name) => [cityKey(name), name]));

/** @param {string} value */
function cityKey(value) {
  return value.toLocaleLowerCase("es-CO").normalize("NFD").replace(/\p{M}/gu, "").trim().replace(/[.,]+$/g, "").replace(/\s+/g, " ");
}

/** @param {string} value */
export function normalizeCaseCity(value) {
  const key = cityKey(value);
  if (key === "popaya") return "Popayán";
  if (["bogota dc", "bogota d.c", "santafe de bogota"].includes(key)) return "Bogotá";
  if (key === "santiago de cali") return "Cali";
  if (cities[key]) return cities[key];
  return /^[\p{L}][\p{L} -]{1,60}$/u.test(value.trim()) && !/\b(?:o|por definir|pendiente|sin ciudad|no se|ninguna|no aplica)\b/.test(key)
    ? value.toLocaleLowerCase("es-CO").trim().split(/\s+/).map((word, index) => index && ["de", "del", "la", "las", "el", "los"].includes(word) ? word : word.charAt(0).toLocaleUpperCase() + word.slice(1)).join(" ")
    : "";
}

/** @param {string} text */
export function caseCitiesFromText(text) {
  const boundary = String.raw`(?=\s+(?:y\s+)?(?:ciudad|contrapartes?|radicaci[oó]n|radicado|tipo|estado|c[eé]dula|celular|responsable)\b|[;,|.\n]|$)`;
  const find = (/** @type {string} */ label) => {
    const match = text.match(new RegExp(label + String.raw`\s*[:=]?\s*(?:en\s+|a\s+)?([\p{L}][\p{L} -]{1,62}?)` + boundary, "iu"));
    return match ? normalizeCaseCity(match[1]) : "";
  };
  return {
    clientCity: find(String.raw`\b(?:ciudad (?:del cliente|de (?:residencia|origen))|(?:vive|reside) en|(?:cliente|persona) (?:es )?de)\b`),
    filingCity: find(String.raw`\b(?:ciudad (?:del tr[aá]mite|de (?:la demanda|radicaci[oó]n))|(?:presentar|radicar|tramitar) (?:la demanda )?en|(?:la demanda|el tr[aá]mite) (?:es )?en)\b`),
  };
}
