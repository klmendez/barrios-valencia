export const juanOwner = "Juan Valencia";

export function displayPlatformPerson(name: string) {
  return name === juanOwner ? "Juan Pablo Valencia" : name;
}

export function juanAssignment(text: string): string {
  const marker = /\b(?:J\.?\s*P\.?|Juan Pablo(?: Valencia)?)\s+(?:debe(?:rá)?|tiene que|va(?: a)?|por favor|se encarga de)\s+([^\n.;…]+)|\ba\s+(?:J\.?\s*P\.?|Juan Pablo(?: Valencia)?)\s+(?:para que|que)\s+([^\n.;…]+)/gi;
  for (const match of text.matchAll(marker)) {
    const action = (match[1] || match[2]).split(/,|\s+(?:pero|cuando|después|porque|hoy)\b/i)[0].trim();
    const subsequent = text.slice(match.index + match[0].length).normalize("NFD").replace(/\p{M}/gu, "");
    if (/\b(?:ya (?:lo |la )?hizo|ya (?:se )?radico|ya la envio|se completo)\b/i.test(subsequent)) continue;
    const object = text.slice(0, match.index).match(/\b(?:la |el )(petición|demanda|recurso|liquidación)\s*$/i);
    if (object && /^(?:la |lo )?radi(?:c|qu)\w*$/i.test(action)) return `Radicar ${object[0].trim().toLocaleLowerCase()}`;
    if (/^(?:la |lo )?(?:organice|organizar|radi(?:c|qu)\w*|revis\w*|hag[ae]|hacer?|ahcer|prepare?|preparar|present\w*|env[ií]\w*|solicit\w*|contact\w*|llam\w*|apel\w*|repon\w*|corr[ie]\w*|notifi\w*|verifi\w*|entreg\w*|contest\w*|liquid\w*)\b/i.test(action) && (match[1] || action.includes(" ") || object)) return action.charAt(0).toLocaleUpperCase() + action.slice(1);
  }
  return "";
}

export function assignmentDeadline(text: string): string {
  const match = text.match(/\b(?:plazo hasta(?: el)?|fecha l[ií]mite|a m[aá]s tardar(?: el)?)\s*:?\s*(?:(\d{4})-(\d{2})-(\d{2})|(\d{1,2})\/(\d{1,2})\/(\d{4}))\b/i);
  if (!match) return "";
  const date = match[1] ? `${match[1]}-${match[2]}-${match[3]}` : `${match[6]}-${match[5].padStart(2, "0")}-${match[4].padStart(2, "0")}`;
  const parsed = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().startsWith(date) ? date : "";
}
