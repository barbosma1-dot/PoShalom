# Integração PO ↔ Portal Shalom

## Status
Aplicada no banco do PO (migration `task07_integracao_portal`, versão 20261006154642). Teste `tests/po_task07_tests.sql`: TESTES_OK 7 testes (rodado no banco real em 06/10/2026, com rollback).
Escopo: identidade, nível, função e SSO. Nenhum dado financeiro passa pelo Portal.

## Donos dos dados
| Dado | Dono | Quem só lê |
|---|---|---|
| Usuário (e-mail), nível (`profiles.role`), função (`po_user_funcoes`) no PO | PO | Portal (leitura) |
| Autenticação do Portal (login, sessão do Portal) | Portal | PO |
| Código SSO (`po_sso_codes`) e sessão do PO | PO | — |
| Autorização "quem pode abrir qual app" (`authorizations`) | Portal | PO |

Vínculo por e-mail normalizado (`lower(btrim())`), nunca por nome. Admin do PO (técnico) **nunca** entra por SSO externo.

## Chaves (tabela `po_integration_keys`, só hash sha256)
| Uso | app | direction | scopes |
|---|---|---|---|
| Portal lê identidade | `portal` | `outbound` | `identity:read` |
| Portal pede código SSO | `portal` | `inbound` | `sso:issue` |

`sso:issue` só é aceito para `portal`/`inbound` (`po_key_scopes_ok`). Emitir com `po_issue_integration_key`, guardar a chave só em variável de ambiente do servidor do Portal (Functions). Nunca usar a service role do PO no Portal.

## RPCs
Todas via `POST {SUPABASE_URL_PO}/rest/v1/rpc/<nome>` com `apikey` = anon key do PO (a chave de integração vai no corpo, não no cabeçalho).

### `po_portal_identity(p_key text, p_external_user text) → jsonb`
Retorna usuário PO vinculado, nível, função, regional/missão. Sem vínculo: `{"status":"not_found"}`. Chave inválida/de outro app/de outro escopo: erro `unauthorized` (42501).

### `po_portal_sso_issue(p_key text, p_email text) → jsonb`
Chamada pelo **servidor** do Portal, depois de validar a sessão e a autorização do usuário no Portal.
| status | significado |
|---|---|
| `ok` | `{"status":"ok","code":"possso_<48 hex>","expires_in":60}` |
| `not_found` | e-mail sem perfil no PO |
| `admin_not_allowed` | perfil admin (bloqueado e auditado `SSO_BLOCKED`) |
| `rate_limited` | mais de 5 códigos/min para o mesmo usuário |
| `invalid_email` | e-mail vazio |
Código: 60 s, uso único, guardado só como hash; auditado (`SSO_ISSUE`).

### `po_sso_redeem(p_code text) → jsonb` (somente service_role)
Não é chamada pelo Portal nem pelo navegador. É chamada por `POST /api/sso/redeem` do próprio PO. Erro `invalid_or_expired` para código usado, expirado, inexistente ou de admin. Auditoria `SSO_REDEEM`.

## Fluxo SSO
1. Usuário clica no app PO dentro do Portal. O servidor do Portal valida a sessão do Portal e a autorização.
2. Servidor do Portal chama `po_portal_sso_issue` (chave `sso:issue`).
3. Portal redireciona para `https://poshalom.pages.dev/?sso_code=<code>`. O código vale 60 s e não é token de sessão.
4. O PO remove `sso_code` da barra de endereço **antes** de qualquer chamada, e faz `POST /api/sso/redeem {code}`.
5. A Function (service role do PO, só no servidor) chama `po_sso_redeem`, gera `hashed_token` e responde `{token_hash,email}`.
6. O navegador chama `supabase.auth.verifyOtp({token_hash, type:'magiclink'})` e a sessão do PO é criada. O perfil/nível vem de `profiles` (RLS normal).

`POST /api/sso/redeem`: 200 `{token_hash,email}`; 400 corpo inválido; 401 `invalid_or_expired`; 500 `sso_not_configured` / `sso_failed`. Resposta com `Cache-Control: no-store`; sem CORS (mesma origem).

Variáveis do PO (Functions): `VITE_SUPABASE_URL` (ou `SUPABASE_URL`), `SUPABASE_SERVICE_ROLE_KEY`.

## Mapeamento de papéis (`po_role_map`, app `portal`)
`regional_coordinator`, `mission_coordinator`, `sector_coordinator` mapeiam para si mesmos. Nenhuma linha concede `admin` ou `user`. O Portal deixa de usar `coordinator` (ver `docs/pedido-mudanca-portal.md`).

## Compatibilidade
O login por `access_token`/`refresh_token` na URL (fluxo antigo do Portal via magic link com service role do PO) continua aceito no `AuthContext` apenas até o Portal migrar; remoção na Tarefa 08.

## Exemplo (servidor do Portal)
```ts
const r = await fetch(`${PO_URL}/rest/v1/rpc/po_portal_sso_issue`, {
  method: 'POST',
  headers: { apikey: PO_ANON_KEY, 'Content-Type': 'application/json' },
  body: JSON.stringify({ p_key: env.PO_SSO_ISSUE_KEY, p_email: user.email }),
});
const out = await r.json();
if (out.status !== 'ok') return jsonResponse({ error: out.status }, 403);
return jsonResponse({ actionLink: `${poUrl}/?sso_code=${out.code}` });
```
