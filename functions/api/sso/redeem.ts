import { createClient } from "@supabase/supabase-js";

// POST /api/sso/redeem  { code }  →  { token_hash, email }
// Troca o código de uso único (emitido pelo PO a pedido do Portal) por um token_hash que o
// navegador valida com supabase.auth.verifyOtp({ token_hash, type: 'magiclink' }).
// A service role do PRÓPRIO PO fica só aqui (servidor/Functions), nunca no navegador.

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

export const onRequestPost = async (context: any) => {
  const { request, env } = context;
  const url = env.VITE_SUPABASE_URL || env.SUPABASE_URL;
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return json({ error: "sso_not_configured" }, 500);

  let code = "";
  try {
    const body: any = await request.json();
    code = typeof body?.code === "string" ? body.code.trim() : "";
  } catch {
    return json({ error: "invalid_request" }, 400);
  }
  if (!/^possso_[0-9a-f]{48}$/.test(code)) return json({ error: "invalid_or_expired" }, 401);

  const admin = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });

  const { data, error } = await admin.rpc("po_sso_redeem", { p_code: code });
  if (error || !data?.email) return json({ error: "invalid_or_expired" }, 401);

  const { data: link, error: linkError } = await admin.auth.admin.generateLink({
    type: "magiclink",
    email: data.email,
  });
  const tokenHash = link?.properties?.hashed_token;
  if (linkError || !tokenHash) return json({ error: "sso_failed" }, 500);

  return json({ token_hash: tokenHash, email: data.email });
};
