import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const authorization = request.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return json({ error: "Inicia sesión para continuar." }, 401);

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const inviteCode = Deno.env.get("CLAN_INVITE_CODE");
  if (!url || !anonKey || !serviceKey || !inviteCode) return json({ error: "El acceso de miembros no está configurado." }, 503);

  try {
    const token = authorization.slice("Bearer ".length);
    const userClient = createClient(url, anonKey, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${token}` } } });
    const { data: userData, error: userError } = await userClient.auth.getUser(token);
    if (userError || !userData.user) return json({ error: "La sesión ha caducado. Vuelve a entrar." }, 401);

    const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: attempt } = await admin.from("clan_invite_attempts").select("attempts,locked_until").eq("user_id", userData.user.id).maybeSingle();
    if (attempt?.locked_until && new Date(attempt.locked_until).getTime() > Date.now()) {
      return json({ error: "Demasiados intentos. Prueba de nuevo dentro de 15 minutos." }, 429);
    }

    const body = await request.json().catch(() => ({}));
    if (typeof body.code !== "string" || body.code.trim().length < 4 || body.code.trim() !== inviteCode) {
      const attempts = (attempt?.attempts || 0) + 1;
      await admin.from("clan_invite_attempts").upsert({
        user_id: userData.user.id,
        attempts: attempts >= 5 ? 0 : attempts,
        locked_until: attempts >= 5 ? new Date(Date.now() + 15 * 60 * 1000).toISOString() : null,
        updated_at: new Date().toISOString(),
      });
      return json({ error: "La clave de invitación no es válida." }, 403);
    }

    await admin.from("clan_invite_attempts").delete().eq("user_id", userData.user.id);
    const { data: profile, error } = await admin.from("profiles")
      .update({ role: "member" })
      .eq("id", userData.user.id)
      .eq("role", "user")
      .select("id,display_name,role")
      .maybeSingle();
    if (error) return json({ error: "No se pudo activar el perfil de miembro." }, 500);
    if (!profile) {
      const { data: existing } = await admin.from("profiles").select("role").eq("id", userData.user.id).maybeSingle();
      if (existing?.role === "member") return json({ role: "member", message: "La cuenta ya pertenece al clan." }, 200);
      return json({ error: "No se encontró el perfil de la cuenta." }, 404);
    }
    return json({ role: profile.role, display_name: profile.display_name }, 200);
  } catch {
    return json({ error: "No se pudo comprobar la invitación." }, 400);
  }
});

function json(body: Record<string, unknown>, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
