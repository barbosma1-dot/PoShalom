// POST /api/integrations/wop-sync[?force=1|?full=1|?dry=1] — o PO recebe do Wop (hub) usuários, nível, área e o catálogo (regional, missão, setor).
// O Wop é o dono do catálogo: o banco do PO liga e cria regional/missão/setor a partir do feed (catalog_changed no retorno).
// Variáveis de ambiente (Cloudflare Pages do PO; segredos nunca no front):
//   WOP_SUPABASE_URL, WOP_SUPABASE_ANON_KEY, WOP_SYNC_KEY (chave do app "po" emitida no Wop com hub_issue_key),
//   SUPABASE_SERVICE_ROLE_KEY (já usada pelo SSO do PO), VITE_SUPABASE_URL/SUPABASE_URL e VITE_SUPABASE_ANON_KEY/SUPABASE_ANON_KEY.
//   PO_USERS_SOURCE=wop liga a aplicação de verdade. Sem essa variável (ou com outro valor) o PO NÃO aplica nada
//   (rollback = apagar a variável e republicar). A simulação (?dry=1) funciona antes de ligar.
// Quem pode chamar: qualquer usuário logado faz a sincronização normal (o banco limita a 1 por minuto);
// force/full/dry só administrador do PO. Mesma origem, sem CORS. Erros da fonte nunca vão ao navegador.

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

const PAGE_LIMIT = 200;
const MAX_PAGES = 10;

async function wopRpc(env: any, fn: string, args: Record<string, unknown>): Promise<any> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const base = String(env.WOP_SUPABASE_URL).replace(/\/+$/, "");
    const res = await fetch(`${base}/rest/v1/rpc/${fn}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: env.WOP_SUPABASE_ANON_KEY,
        Authorization: `Bearer ${env.WOP_SUPABASE_ANON_KEY}`,
      },
      body: JSON.stringify({ p_key: env.WOP_SYNC_KEY, ...args }),
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error(`wop_${res.status}`); // nunca repassar o corpo da fonte
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export const onRequestPost = async (context: any) => {
  const { request, env } = context;

  const origin = request.headers.get("Origin");
  if (origin && origin !== new URL(request.url).origin) return json({ error: "forbidden_origin" }, 403);

  const poUrl = String(env.VITE_SUPABASE_URL || env.SUPABASE_URL || "").replace(/\/+$/, "");
  const poAnon = env.VITE_SUPABASE_ANON_KEY || env.SUPABASE_ANON_KEY;
  const poService = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!poUrl || !poAnon || !poService) return json({ error: "not_configured" }, 500);
  if (!String(env.WOP_SUPABASE_URL || "").startsWith("https://") || !env.WOP_SUPABASE_ANON_KEY || !env.WOP_SYNC_KEY) {
    return json({ error: "Sincronização com o Wop não configurada.", configured: false }, 503);
  }

  const header = request.headers.get("Authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token) return json({ error: "unauthorized" }, 401);

  const q = new URL(request.url).searchParams;
  const force = q.get("force") === "1";
  const full = q.get("full") === "1";
  const dry = q.get("dry") === "1";

  const service = async (fn: string, args: Record<string, unknown>) => {
    const res = await fetch(`${poUrl}/rest/v1/rpc/${fn}`, {
      method: "POST",
      headers: { apikey: poService, Authorization: `Bearer ${poService}`, "Content-Type": "application/json" },
      body: JSON.stringify(args),
    });
    const body: any = await res.json().catch(() => null);
    if (!res.ok) throw new Error(`${fn}:${String(body?.message || res.status)}`.slice(0, 120));
    return body;
  };

  try {
    // 1. quem chama: usuário logado de verdade (conferido no Supabase do PO)
    const who = await fetch(`${poUrl}/auth/v1/user`, { headers: { apikey: poAnon, Authorization: `Bearer ${token}` } });
    if (!who.ok) return json({ error: "unauthorized" }, 401);
    const me: any = await who.json().catch(() => null);
    const uid: string | undefined = me?.id;
    if (!uid) return json({ error: "unauthorized" }, 401);

    // 2. force/full/dry só administrador do PO (conferido pelo banco com o token do próprio usuário)
    const adm = await fetch(`${poUrl}/rest/v1/rpc/po_is_admin`, {
      method: "POST",
      headers: { apikey: poAnon, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: "{}",
    });
    const isAdmin = adm.ok && (await adm.json().catch(() => false)) === true;
    if ((force || full || dry) && !isAdmin) return json({ error: "Apenas o administrador pode forçar ou simular." }, 403);

    // 3. simulação: lê o snapshot do Wop e aplica numa subtransação que é desfeita
    if (dry) {
      try {
        const snap = await wopRpc(env, "wop_po_snapshot_full", {});
        const sim = await service("po_wop_dry_run", { p_snap: snap });
        return json({ ok: true, dry: true, ...sim });
      } catch {
        return json({ error: "Não foi possível simular a sincronização com o Wop." }, 502);
      }
    }

    // 4. sem PO_USERS_SOURCE=wop nada é aplicado (rollback por variável)
    if (String(env.PO_USERS_SOURCE || "").trim().toLowerCase() !== "wop") {
      return json({ ok: true, skipped: "fonte_nao_wop" });
    }

    const readMe = async () => {
      const res = await fetch(`${poUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(uid)}&select=role,regional_id,mission_id,area`, {
        headers: { apikey: poService, Authorization: `Bearer ${poService}` },
      });
      const rows: any = await res.json().catch(() => null);
      return Array.isArray(rows) && rows[0] ? JSON.stringify(rows[0]) : null;
    };
    const before = await readMe();

    const claim = await service("po_wop_sync_claim", { p_force: force || full });
    if (!claim) return json({ error: "Sincronização indisponível." }, 500);
    if (!claim.run) return json({ ok: true, skipped: claim.reason });

    let mode = "changes";
    let cursor = Number(claim.cursor) || 0;
    const totals = { pages: 0, events: 0, users_changed: 0, catalog_changed: 0, errors: 0 };
    let failure: string | null = null;

    const runSnapshot = async () => {
      mode = "snapshot";
      const snap = await wopRpc(env, "wop_po_snapshot_full", {});
      const applied = await service("po_wop_apply_snapshot", { p_snap: snap });
      totals.users_changed += applied?.users_changed ?? 0;
      totals.catalog_changed += applied?.catalog_changed ?? 0;
      totals.errors += applied?.errors ?? 0;
      cursor = Number(snap?.cursor) || cursor;
    };

    try {
      if (full || !claim.has_snapshot) {
        await runSnapshot();
      } else {
        for (let page = 0; page < MAX_PAGES; page++) {
          const d = await wopRpc(env, "wop_po_changes", { p_since: cursor, p_limit: PAGE_LIMIT });
          if (d?.full_resync_required) { await runSnapshot(); break; }
          if (!Array.isArray(d?.events)) throw new Error("resposta_invalida");
          totals.pages++;
          totals.events += d.events.length;
          const applied = await service("po_wop_apply_events", { p_events: d.events, p_next_cursor: Number(d.next_cursor) });
          totals.users_changed += applied?.users_changed ?? 0;
          totals.catalog_changed += applied?.catalog_changed ?? 0;
          if ((applied?.errors ?? 0) > 0) { totals.errors += applied.errors; break; } // cursor não avançou
          cursor = Number(d.next_cursor) || cursor;
          if (!d.has_more) break;
        }
      }
    } catch (e: any) {
      failure = String(e?.message || "erro").slice(0, 120);
    }

    const status = failure ? "erro" : totals.errors > 0 ? "parcial" : "ok";
    await service("po_wop_sync_finish", { p_status: status, p_error: failure, p_mode: mode, p_counts: totals }).catch(() => null);
    if (failure) return json({ error: "Não foi possível sincronizar com o Wop.", mode }, 502);

    const after = await readMe();
    return json({ ok: status === "ok", status, mode, cursor, ...totals, me_changed: before !== null && after !== null ? before !== after : false });
  } catch {
    return json({ error: "Sincronização indisponível." }, 500);
  }
};
