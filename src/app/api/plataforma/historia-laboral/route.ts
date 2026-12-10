import { createClient } from "@supabase/supabase-js";
import { decryptHistoryLaborPassword, encryptHistoryLaborPassword } from "@/lib/history-labor-vault.mjs";
import type { CaseRecord } from "@/lib/platform-types";

export const runtime = "nodejs";

function response(body: object, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

async function protect(request: Request) {
  const authorization = request.headers.get("Authorization") || "";
  const caseId = new URL(request.url).searchParams.get("caso") || "";
  if (!/^Bearer [^\s]+$/.test(authorization)) return response({ error: "Inicia sesión en la plataforma." }, 401);
  if (!/^BV-[a-z0-9-]+$/i.test(caseId)) return response({ error: "Expediente inválido." }, 400);
  const endpoint = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const cipherKey = Buffer.from(process.env.HISTORY_LABOR_ENCRYPTION_KEY ?? "", "base64");
  if (!endpoint || !publicKey || cipherKey.length !== 32) return response({ error: "El acceso reservado requiere configuración." }, 503);
  const db = createClient(endpoint, publicKey, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false, autoRefreshToken: false } });
  const { data: session, error } = await db.auth.getUser(authorization.slice(7));
  if (error || !session.user) return response({ error: "La sesión no está disponible." }, 401);
  const member = await db.from("platform_members").select("user_id").eq("user_id", session.user.id).maybeSingle();
  if (member.error || !member.data) return response({ error: "Acceso reservado a miembros de la plataforma." }, 403);
  const state = await db.from("platform_state").select("data").eq("id", 1).maybeSingle();
  if (state.error || !state.data) return response({ error: "No se pudo verificar el expediente." }, 500);
  const cases: Pick<CaseRecord, "id" | "client" | "nationalId">[] = state.data.data.cases ?? [];
  const current = cases.find((item) => item.id === caseId);
  if (!current) return response({ error: "Expediente no encontrado." }, 404);
  const name = (value: string) => value.split("(", 1)[0].normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();
  const related = current.nationalId && name(current.client).includes(" ") ? cases.filter((item) => item.nationalId === current.nationalId && name(item.client) === name(current.client)).map((item) => item.id) : [caseId];
  return { db, caseId, cipherKey, related };
}

export async function GET(request: Request) {
  const context = await protect(request);
  if (context instanceof Response) return context;
  const reveal = new URL(request.url).searchParams.get("ver") === "1";
  const { data, error } = await context.db.from("platform_history_labor_passwords").select("case_id,ciphertext").in("case_id", context.related);
  if (error) return response({ error: "No se pudo consultar el acceso reservado." }, 500);
  if (!reveal || !data?.length) return response({ exists: Boolean(data?.length) });
  try {
    const current = data.find((item) => item.case_id === context.caseId);
    if (current) return response({ exists: true, password: decryptHistoryLaborPassword(current.ciphertext, current.case_id, context.cipherKey) });
    const passwords = new Set(data.map((item) => decryptHistoryLaborPassword(item.ciphertext, item.case_id, context.cipherKey)));
    if (passwords.size > 1) return response({ error: "Hay contraseñas distintas en las fichas del cliente. Confirma el valor con el documento." }, 409);
    return response({ exists: true, password: [...passwords][0] });
  } catch {
    return response({ error: "No se pudo recuperar la contraseña." }, 500);
  }
}

export async function PUT(request: Request) {
  const context = await protect(request);
  if (context instanceof Response) return context;
  const input: unknown = await request.json().catch(() => null);
  const password = input && typeof input === "object" && "password" in input ? input.password : null;
  if (typeof password !== "string" || !password.trim() || password.length > 256 || /[\r\n]/.test(password)) return response({ error: "Revisa el valor de la contraseña." }, 400);
  const updated_at = new Date().toISOString();
  const rows = context.related.map((id) => ({ case_id: id, ciphertext: encryptHistoryLaborPassword(password, id, context.cipherKey), updated_at }));
  const { error } = await context.db.from("platform_history_labor_passwords").upsert(rows);
  return error ? response({ error: "No se pudo guardar el acceso reservado." }, 500) : response({ exists: true });
}
