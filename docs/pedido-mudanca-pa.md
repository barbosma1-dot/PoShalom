# Pedido de mudança — PA Shalom (o PA NÃO foi alterado)
Objetivo: o PA passa a consumir o PO com chaves próprias e os 5 níveis. Todo o código roda no servidor do PA (Function), chave em variável de ambiente.

## 1. Variáveis de ambiente (servidor do PA)
`PO_SUPABASE_URL`, `PO_SUPABASE_ANON_KEY` (pública), `PO_PA_KEY` (outbound: identity:read, projection:read, budget:read), `PO_PA_LINK_KEY` (inbound: identity:link). Chaves brutas só aqui; se houver dúvida de quem as guardou, rotacionar com `po_rotate_integration_key`.

## 2. Trecho de servidor (Cloudflare Function / Express)
```ts
async function poRpc(name: string, body: Record<string, unknown>, env: any) {
  const r = await fetch(`${env.PO_SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: { apikey: env.PO_SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`PO ${name}: ${r.status}`); // não repassar o corpo ao navegador
  return r.json();
}
// identidade: nível/função
const id = await poRpc('po_pa_identity', { p_key: env.PO_PA_KEY, p_external_user: userId }, env);
// informar usuário (vínculo pendente)
await poRpc('po_link_external_user', { p_key: env.PO_PA_LINK_KEY, p_app: 'pa', p_external_user_id: userId, p_email: email.toLowerCase(), p_funcao: funcaoCodigo }, env);
// projeção
const proj = await poRpc('po_pa_projection', { p_key: env.PO_PA_KEY, p_scope_type: 'mission', p_scope_id: poMissionId }, env);
```

## 3. Níveis
`users.role` do PA passa a usar os 5 valores do PO (admin, regional_coordinator, mission_coordinator, sector_coordinator, user) e `area` (financeiro|apostolico|formativo|nulo), vinda do catálogo de 38 funções. Função = rótulo. Nenhum papel do PA vira admin do PO.

## 4. Vínculos de entidade
Pedir ao admin do PO para cadastrar `po_entity_links` (app='pa') de regionais, missões e setores (ver docs/integracao-pa.md). Setores do PA são globais por nome; vincular por (missão, nome).

## 5. Chave legada
Migrar qualquer uso de `po_integration_budget` (chave legada "PA Shalom") para `po_pa_budget` e só então pedir a revogação da legada.
