// Tarefa 08: autenticação obrigatória nos 4 endpoints /api/gemini/*.
// Exige sessão Supabase válida (Authorization: Bearer <access_token do usuário>) e um perfil existente em
// public.profiles (conferido com o próprio token do usuário, sob RLS). Mesma origem apenas: sem CORS.
// Limite por usuário em memória (melhor esforço, por instância); o teto real de custo é a cota da chave Gemini.

const MAX_BODY_BYTES = 8 * 1024 * 1024; // imagem base64 do Scanner
const LIMIT = 20;
const WINDOW_MS = 60_000;
const hits = new Map<string, number[]>();

const json = (body: unknown, status: number) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

function overLimit(key: string): boolean {
  const now = Date.now();
  const list = (hits.get(key) || []).filter((t) => now - t < WINDOW_MS);
  if (list.length >= LIMIT) {
    hits.set(key, list);
    return true;
  }
  list.push(now);
  hits.set(key, list);
  if (hits.size > 5000) for (const k of hits.keys()) { hits.delete(k); break; }
  return false;
}

export const onRequest = async (context: any) => {
  const { request, env, next } = context;

  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const origin = request.headers.get("Origin");
  if (origin && origin !== new URL(request.url).origin) return json({ error: "forbidden_origin" }, 403);

  const len = Number(request.headers.get("Content-Length") || 0);
  if (len > MAX_BODY_BYTES) return json({ error: "payload_too_large" }, 413);

  const supabaseUrl = env.VITE_SUPABASE_URL || env.SUPABASE_URL;
  const anonKey = env.VITE_SUPABASE_ANON_KEY || env.SUPABASE_ANON_KEY;
  if (!supabaseUrl || !anonKey) return json({ error: "auth_not_configured" }, 500);

  const header = request.headers.get("Authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token) return json({ error: "unauthorized" }, 401);

  try {
    const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: { apikey: anonKey, Authorization: `Bearer ${token}` },
    });
    if (!userRes.ok) return json({ error: "unauthorized" }, 401);
    const user: any = await userRes.json();
    if (!user?.id) return json({ error: "unauthorized" }, 401);

    const profRes = await fetch(
      `${supabaseUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(user.id)}&select=id&limit=1`,
      { headers: { apikey: anonKey, Authorization: `Bearer ${token}` } }
    );
    const rows: any = profRes.ok ? await profRes.json() : [];
    if (!Array.isArray(rows) || rows.length === 0) return json({ error: "forbidden" }, 403);

    if (overLimit(user.id)) return json({ error: "rate_limited" }, 429);
  } catch {
    return json({ error: "auth_unavailable" }, 503);
  }

  const response: Response = await next();
  const headers = new Headers(response.headers);
  for (const h of [...headers.keys()]) if (h.toLowerCase().startsWith("access-control-")) headers.delete(h);
  headers.set("Cache-Control", "no-store");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
};
