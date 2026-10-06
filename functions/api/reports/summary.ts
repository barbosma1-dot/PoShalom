// GET /api/reports/summary — resumo de eventos por missão (Pilar Financeiro).
// Tarefa 08: acesso servidor-a-servidor (Portal). Autenticação: Authorization: Bearer <chave de relatório do PO>
// (app 'portal', direction 'outbound', escopo 'report:read'). A chave NÃO é a service role: quem confere é o banco
// (RPC po_report_summary, hash SHA-256, limite de 30/min e auditoria). Esta Function usa só a anon key.
// Sem CORS: o endpoint não é feito para navegador.

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

export const onRequestGet = async (context: any) => {
  const { request, env } = context;

  const supabaseUrl = env.VITE_SUPABASE_URL || env.SUPABASE_URL;
  const anonKey = env.VITE_SUPABASE_ANON_KEY || env.SUPABASE_ANON_KEY;
  if (!supabaseUrl || !anonKey) return json({ error: "not_configured" }, 500);

  const header = request.headers.get("Authorization") || "";
  const key = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!key) return json({ error: "unauthorized" }, 401);

  try {
    const res = await fetch(`${supabaseUrl}/rest/v1/rpc/po_report_summary`, {
      method: "POST",
      headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ p_key: key }),
    });
    const body: any = await res.json().catch(() => null);
    if (!res.ok) {
      if (body?.code === "42501") return json({ error: "unauthorized" }, 401);
      if (body?.code === "54000") return json({ error: "rate_limited" }, 429);
      return json({ error: "upstream_error" }, 502);
    }
    return json(body);
  } catch {
    return json({ error: "upstream_unavailable" }, 502);
  }
};
