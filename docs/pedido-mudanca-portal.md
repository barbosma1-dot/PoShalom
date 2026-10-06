# Pedido de mudança ao Portal Shalom (NÃO aplicado; o Portal não foi alterado)

Origem: Tarefa 07 do PO. Contrato: `docs/integracao-portal.md`.

## 1. SSO do PO por código de uso único
Arquivo: `functions/api/sso/generate-link.ts` (e equivalente em `server.ts`).
Hoje o Portal usa a **service role do PO** (`SUPABASE_SERVICE_KEY_POSHALOM`) para `auth.admin.generateLink` e devolve um `action_link` com token. Para `appId === 'poshalom'`, trocar por:
```ts
if (appId === 'poshalom') {
  const poUrl = context.env.SUPABASE_URL_POSHALOM;
  const r = await fetch(`${poUrl}/rest/v1/rpc/po_portal_sso_issue`, {
    method: 'POST',
    headers: { apikey: context.env.SUPABASE_ANON_KEY_POSHALOM, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_key: context.env.PO_SSO_ISSUE_KEY, p_email: user.email }),
  });
  const out = await r.json();
  if (!r.ok || out.status !== 'ok') return jsonResponse({ error: 'Acesso ao PO não liberado.' }, 403);
  return jsonResponse({ actionLink: `${config.defaultUrl}/?sso_code=${out.code}` });
}
```
Novas variáveis (só no servidor/Functions): `SUPABASE_ANON_KEY_POSHALOM`, `PO_SSO_ISSUE_KEY` (chave `sso:issue`, emitida por `po_issue_integration_key('portal','inbound',array['sso:issue'],'Portal SSO')`). Depois remover `SUPABASE_SERVICE_KEY_POSHALOM` do Portal e **rotacionar** essa chave.

## 2. Papel `coordinator` → 5 níveis do PO
- `functions/api/admin/all-users.ts` (linha ~113) e `server.ts` (linha ~544): hoje só reconhecem `coordinator|coordenador`. Passar a reconhecer `regional_coordinator`, `mission_coordinator`, `sector_coordinator` (rótulos: Coordenador Regional / de Missão / de Setor), manter `user` → Membro e `admin` → Administrador. Dado legado `coordinator` deve ser tratado como `mission_coordinator` apenas se um gestor aprovar.
- Nenhum papel externo gera admin no PO.

## 3. Admin fixo por e-mail (para a Tarefa 08)
`_shared.ts` tem e-mail administrador fixo em código e fallback de autorizações. Mover para tabela (`admins`/`authorizations`). Fora do escopo da 07; registrado.
