const emailPattern = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*\.[a-z]{2,}$/i;

export function normalizeClientEmail(value: string): string | null {
  const email = value.trim();
  if (!email) return "";
  const [local, domain] = email.split("@");
  if (!emailPattern.test(email) || email.includes("..") || local.startsWith(".") || local.endsWith(".")) return null;
  return `${local}@${domain.toLocaleLowerCase()}`;
}

export function normalizeClientNationalId(value: string): string | null {
  const input = value.trim();
  if (!/^[0-9][0-9. ]*[0-9]$/.test(input)) return null;
  const digits = input.replace(/\D/g, "");
  return /^[0-9]{5,11}$/.test(digits) ? digits : null;
}
