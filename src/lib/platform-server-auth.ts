import { createClient } from "@supabase/supabase-js";

export const platformApiResponse = (body: object, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function requirePlatformMember(request: Request) {
  const authorization = request.headers.get("Authorization") || "";
  if (!/^Bearer [^\s]+$/.test(authorization)) return platformApiResponse({ error: "Inicia sesión en la plataforma." }, 401);
  const endpoint = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!endpoint || !publicKey) return platformApiResponse({ error: "La conexión de la plataforma requiere configuración." }, 503);
  const db = createClient(endpoint, publicKey, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false, autoRefreshToken: false } });
  const { data: session, error } = await db.auth.getUser(authorization.slice(7));
  if (error || !session.user) return platformApiResponse({ error: "La sesión no está disponible." }, 401);
  const member = await db.from("platform_members").select("display_name").eq("user_id", session.user.id).maybeSingle();
  if (member.error || !member.data?.display_name) return platformApiResponse({ error: "Acceso reservado a miembros de la plataforma." }, 403);
  return { db, name: String(member.data.display_name) };
}
