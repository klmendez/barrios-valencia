// Some older case notes mix access credentials with case history. Keep the
// original record protected, but do not display a credential in a case view.
export function visibleCaseText(value: string): string {
  if (/contrase[nñ�a]|\b(?:password|passwd)\b|\bclave\s+(?:de\s+)?(?:acceso|correo|colpensiones|historia|hl|usuario)\b/i.test(value)) {
    return "Este texto contiene datos de acceso y está reservado en el registro original.";
  }
  return value;
}
