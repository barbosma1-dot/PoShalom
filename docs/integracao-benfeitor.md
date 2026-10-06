# Contrato — PO ↔ Benfeitor da Paz
LGPD: só dados AGREGADOS (sem valores individuais, CPF ou nomes).

## Donos
- Previsto e realizado de **comunhão de bens** e **Benfeitoria**: Benfeitor. O PO guarda em `po_benfeitor_snapshot` (somente leitura; nunca em `transactions`).
- Necessidades, orçamento e realizado do PO: PO.

## RPCs
| RPC | Chave | Função |
|---|---|---|
| `po_benfeitor_identity(p_key, p_external_user)` | benfeitor/outbound/`identity:read` | nível e função |
| `po_link_external_user(p_key,'benfeitor',…)` | benfeitor/inbound/`identity:link` | vínculo por e-mail |
| `po_benfeitor_projection(p_key, p_scope_type, p_scope_id, p_period_start, p_period_end, p_calculated_at, p_version)` | benfeitor/outbound (projection:read) | PO → Benfeitor: projeção do PO |
| `po_benfeitor_ingest(p_key, p_year, p_version, p_calculated_at, p_rows, p_origin='benfeitor')` | benfeitor/inbound/`snapshot:write` | Benfeitor → PO: realizado agregado |
| `po_benfeitor_reconcile(p_year, p_mission)` | sessão do PO | lado a lado PO × Benfeitor por missão/mês (por escopo) |

## Ingestão (`p_rows`: lista, até 5000 itens)
Campos permitidos por item: `mission_id` (id da missão no Benfeitor), `mission_name`, `month` (1–12), `kind` (`comunhao` | `benfeitoria`), `previsto`, `realizado`, `realizado_10`, `realizado_5`, `lancamentos` (inteiro). Qualquer outro campo é rejeitado (22023).
Regras: `p_origin` deve ser `'benfeitor'` (anti-laço); `p_year` 2000–2100; `p_version` obrigatória; `p_calculated_at` não pode estar no futuro. Idempotente por (ano, mês, missão, tipo): só substitui se `calculated_at` for igual ou mais novo. Limite: 30 chamadas por minuto por chave.
Missões do Benfeitor sem vínculo em `po_entity_links` (app='benfeitor', entity_type='mission') são aceitas, contadas como "sem vínculo" e só o admin as vê.
