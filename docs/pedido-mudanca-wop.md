# Pedido de mudança — Wop Sh (o Wop NÃO foi alterado)
## 1. Transição de papéis
| Papel atual | Novo nível |
|---|---|
| admin | admin (igual) |
| regional_coordinator | regional_coordinator (igual) |
| coordinator | mission_coordinator |
| ministry_coordinator, pastor | sector_coordinator |
| formador, nucleo, member | user (nível real vem da função atribuída) |
Adotar também `area` (financeiro|apostolico|formativo|nulo) do catálogo de funções.

## 2. Servidor (functions/api/integrations)
Variáveis: `PO_SUPABASE_URL`, `PO_SUPABASE_ANON_KEY`, `PO_WOP_KEY` (outbound: identity:read, budget:read), `PO_WOP_LINK_KEY` (inbound: identity:link).
```ts
const call = (name: string, body: object, env: any) =>
  fetch(`${env.PO_SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: { apikey: env.PO_SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }).then(r => { if (!r.ok) throw new Error(`PO ${name}: ${r.status}`); return r.json(); });

const budget = await call('po_wop_budget', { p_key: env.PO_WOP_KEY, p_year: 2026 }, env); // substitui po_integration_budget
const who = await call('po_wop_identity', { p_key: env.PO_WOP_KEY, p_external_user: userId }, env);
```
## 3. Migração do orçamento
`po_integration_budget(p_key, p_year)` continua funcionando (contrato antigo). Trocar para `po_wop_budget` com a chave `wop/outbound`; só depois de confirmar quem consome, pedir a revogação da chave legada "PA Shalom".
