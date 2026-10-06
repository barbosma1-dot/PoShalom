# Catálogo canônico: regional, missão e setor (PO ↔ PA, Wop, Benfeitor, Portal)

## Regra de ouro
O **PO é o dono** dos nomes e dos ids de regional, missão e setor. Os outros apps **leem** o catálogo e **vinculam** os seus ids aos do PO. Nenhum app cria nome próprio de regional, missão ou setor. O vínculo é por id, nunca por nome.

Nome oficial: sem espaço nas pontas e sem espaço duplo. Exemplos: `Regional São Paulo`, `Guarulhos SP`, `Providência`.

## Dono de cada dado
| Dado | Dono | Os outros apps |
|---|---|---|
| Nome, id, área (financeiro/apostólico) de regional, missão, setor | PO | só leem |
| Id do app e o nome que o app usa hoje (`external_id`, `external_name`) | cada app | enviam ao PO |
| Aprovação do vínculo | admin do PO | — |

## Leitura do catálogo (PO → app)
RPC por app: `po_pa_catalog`, `po_wop_catalog`, `po_benfeitor_catalog`, `po_portal_catalog`.

- Parâmetro: `p_key text` (chave de integração, hash SHA-256 no PO).
- Chave: `app` = o app, `direction` = `outbound`, escopo `catalog:read`.
- Resposta:
```json
{ "api_version": "2026-10", "calculated_at": "...", "app": "wop",
  "regionals": [ { "id": "uuid", "name": "Regional São Paulo", "external_id": "R-1 ou null",
    "missions": [ { "id": "uuid", "name": "Guarulhos SP", "external_id": null,
      "sectors": [ { "id": "uuid", "name": "Providência", "area": "financeiro", "external_id": null } ] } ] } ] }
```
- `external_id` só aparece quando o vínculo está **aprovado**.
- Só dados organizacionais. Nenhum valor financeiro, pessoa ou e-mail.
- Erro: `unauthorized` (42501) para chave inválida, revogada, de outro app ou sem escopo.

## Vínculo (app → PO)
`po_link_entity(p_key, p_app, p_entity_type, p_external_id, p_external_name, p_po_id default null, p_parent_po_id default null)`

- Chave: `direction` = `inbound`, escopo `catalog:link`, do mesmo app informado em `p_app`.
- `p_entity_type`: `regional`, `mission` ou `sector`.
- `p_parent_po_id`: id da missão do PO; ajuda a achar o setor certo (o mesmo nome de setor existe em várias missões).
- Idempotente: repetir a chamada só atualiza `external_name`; não cria linha nova nem muda o status.

Resultado do primeiro envio:
| Situação | Status |
|---|---|
| Regional ou missão com nome idêntico (sem acento/caixa) e único | `approved` |
| Nome parecido (sem prefixo "Missão"/"Regional" e sem UF no fim) ou `p_po_id` informado | `suggested` (guarda `suggested_po_id`) |
| Setor sem missão pai, nome ambíguo ou sem candidato | `pending` |

Resposta: `{ link_id, status, po_id, suggested_po_id, created }`.

## Aprovação
Admin, na aba **Vínculos** do painel Admin, ou `po_review_entity_link(p_link_id, 'approve' | 'reject', p_po_id)`. Aprovar usa a sugestão se nenhuma entidade for escolhida. Rejeitar limpa o vínculo. Tudo vai para `po_audit_log`.

Só vínculos `approved` valem nas integrações (por exemplo, Benfeitor → projetos de Providência).

## Chaves
Emitir com `po_issue_integration_key(app, direction, scopes, nome)`. Escopos novos: `catalog:read` (saída) e `catalog:link` (entrada). A chave bruta fica só nas variáveis de ambiente do servidor do app; nunca no navegador nem no repositório.

## Exemplos
```sql
-- Wop lê o catálogo
select public.po_wop_catalog('posk_...');
-- Wop informa a missão "Guarulhos" (vira sugestão de "Guarulhos SP")
select public.po_link_entity('posk_...', 'wop', 'mission', 'abc-123', 'Guarulhos');
-- Setor Livraria da missão de Guarulhos
select public.po_link_entity('posk_...', 'wop', 'sector', 'set-9', 'Livraria', null, '<id da missão no PO>');
```

## Validação
`tests/po_task06d_tests.sql`: 8 grupos, rodados no banco real com rollback, resultado `TESTES_OK 8 testes`.
