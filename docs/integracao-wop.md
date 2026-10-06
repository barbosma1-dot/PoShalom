# Contrato — PO ↔ Wop Sh (usuário, nível, função + orçamento)
Só o PO foi alterado. O Wop continua consumindo `po_integration_budget(p_key text, p_year integer) → jsonb` (contrato antigo, mantido; um teste de não-regressão confere a assinatura).

| RPC | Chave | Uso |
|---|---|---|
| `po_wop_identity(p_key, p_external_user)` | wop/outbound/`identity:read` | nível e função do usuário no PO |
| `po_link_external_user(p_key, 'wop', id, email, funcao)` | wop/inbound/`identity:link` | Wop informa o usuário; PO cria vínculo pendente |
| `po_wop_budget(p_key, p_year, p_scope, p_year_end)` | wop/outbound/`budget:read` | orçamento (substituto novo de `po_integration_budget`) |
| `po_integration_budget(p_key, p_year)` | chave legada "PA Shalom" (budget:read) | CONTRATO ANTIGO; migrar para `po_wop_budget` e então revogar a chave legada |

Dono: o PO é dono de previsto/realizado do orçamento; o Wop só lê. Identidade/papel de origem: Wop; nível/função no PO: PO.
Chamar sempre do servidor (variável de ambiente), nunca do navegador. Erros: 42501, 54000, 22023.
