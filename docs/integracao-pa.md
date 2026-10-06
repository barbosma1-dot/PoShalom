# Contrato — PO ↔ PA Shalom (usuário, nível, função + projeção financeira)
Só o PO foi alterado. O PA lê; nunca escreve no PO. Chamar sempre do servidor (chave em variável de ambiente), nunca do navegador.

## RPCs
| RPC | Chave | Uso |
|---|---|---|
| `po_pa_identity(p_key, p_external_user)` | pa/outbound `identity:read` | nível, função, regional/missão do usuário no PO (`status: not_found` se sem vínculo) |
| `po_link_external_user(p_key, 'pa', id, email, funcao)` | pa/inbound `identity:link` | PA informa o usuário; PO cria vínculo **pendente** (e-mail lower confirmado nos dois lados) |
| `po_pa_projection(p_key, p_scope_type, p_scope_id, p_period_start, p_period_end, p_calculated_at, p_version)` | pa/outbound `projection:read` | snapshot financeiro (`data` sempre lista) |
| `po_pa_budget(p_key, p_year, p_scope, p_year_end)` | pa/outbound `budget:read` | orçamento por escopo/ano |
| `po_refresh_pa_projection(p_year)` | só admin (JWT) | recalcula e grava a projeção (`po_upsert_pa_projection`, idempotente por escopo+período+source+versão) |

Respostas: `api_version: 2026-10`, `calculated_at`, `version`. Erros: `42501` (chave/escopo/limite), `22023` (parâmetro), `54000` (abuso). Mensagens genéricas.

## Mapeamento PA → PO (`po_entity_links`)
`po_entity_links(app, entity_type, external_id, po_id)`; único por (app, entity_type, external_id); `entity_type` ∈ regional | mission | sector | event. **Meta, ação e tarefa não são entidades do PO**: pertencem ao PA e chegam ao PO só como escopo (missão/setor) ou, opcionalmente, evento.

| Objeto do PA | Campo do PA | Vínculo no PO (`app='pa'`) | Observação |
|---|---|---|---|
| Regional | `regionals.id` | `entity_type='regional'` | |
| Missão | `missions.id` (`goals.mission_id`, `actions.mission_id`, `tasks.mission_id`) | `'mission'` | meta/ação/tarefa herdam a missão |
| Setor | `actions.sector_id` | `'sector'` | **atenção**: no PA `sectors.name` é único e global; no PO setor pertence a uma missão. Vincular por (missão, nome); sem vínculo, a ação só aparece no nível de missão |
| Evento (opcional) | — | `'event'` | só se uma ação do PA representar um evento do PO |
| Meta (`goals`) | — | sem vínculo | escopo = missão da meta |
| Ação (`actions`) | — | sem vínculo | escopo = setor (se vinculado) ou missão |
| Tarefa (`tasks`) | — | sem vínculo | escopo = missão da tarefa |

Os vínculos são criados por admin do PO (hoje: 0 vínculos). Sem `po_entity_links`, `po_apply_external_role` recusa o papel com escopo.

## Donos dos campos
| Dado | Dono | Quem lê |
|---|---|---|
| Previsto/orçamento por missão/setor/evento/mês | **PO** | PA (projeção/orçamento) |
| Realizado do PO (`transactions`) | **PO** | PA (agregado na projeção) |
| Metas, ações, tarefas, status, responsáveis, `cost` de ação/tarefa | **PA** | PO não lê |
| Usuário (e-mail, nome) | origem: PA; **nível e função no PO: PO** | PA lê via `po_pa_identity` |
| Projeção (`po_integration_projection`) | **PO** (snapshot, nunca em `transactions`) | PA |

Regras: função é rótulo (nunca concede privilégio); nenhum papel externo vira admin; mapa `po_role_map` é identidade (mesmo nome → mesmo nível; `user` fora). Sem laço: o PO não reenvia ao PA o que recebeu dele.

## Exemplo
```
POST {PO_SUPABASE_URL}/rest/v1/rpc/po_pa_projection
apikey: <anon key>   Content-Type: application/json
{"p_key":"<PO_PA_KEY do ambiente>","p_scope_type":"mission","p_scope_id":"<uuid da missão>","p_period_start":"2026-01-01","p_period_end":"2026-12-31"}
→ {"api_version":"2026-10","calculated_at":"...","data":[{"scope_type":"mission","version":"...","projection":{...}}]}
```
Estado: projeção vazia até um admin rodar `po_refresh_pa_projection(2026)`. 0 transações no PO (realizado sem dado real).
