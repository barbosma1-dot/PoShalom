# Contrato — identidade comum (PA, Wop, Benfeitor, Portal ↔ PO)

## Princípios
- **Nível de acesso** = `profiles.role`: admin, regional_coordinator, mission_coordinator, sector_coordinator, user. **Função** = rótulo do cargo (`po_funcoes`, 38 itens, mesma ordem nos 5 apps). Função NUNCA concede privilégio.
- Os 4 apps usam os MESMOS 5 níveis. `po_role_map` é identidade (12 linhas: pa/wop/benfeitor/portal × regional/mission/sector). Nunca admin; "user" fica fora do mapa.
- Nível sugerido pelas funções (só sugestão, aplicada apenas por admin): regional_coordinator 4, mission_coordinator 5, sector_coordinator 27, user 2.
- Restrição de área (financeiro | apostolico | formativo | nulo): quem tem área só vê setores da sua área. Eventos e Comunicação = Apostólico.
- Vínculo por e-mail normalizado (lower) confirmado nos dois lados; conflito fica pendente de aprovação do gestor.

## Donos dos dados
| Dado | Dono |
|---|---|
| Nível (role), escopo, área, função do usuário no PO | PO |
| Catálogo de funções | PO (`funcoes-padrao.json` é o contrato único) |
| Identidade/papel no app de origem | app de origem (o PO só lê/vincula) |

## RPCs (todas exigem chave; ver docs/seguranca-integracoes.md)
| RPC | Quem chama | Chave (app/direção/escopo) |
|---|---|---|
| `po_link_external_user(p_key, p_app, p_external_user_id, p_email, p_funcao)` | servidor do app | `<app>`/inbound/`identity:link` |
| `po_<app>_identity(p_key, p_external_user)` (pa, wop, benfeitor, portal) | servidor do app | `<app>`/outbound/`identity:read` |
| `po_approve_link / po_reject_link / po_revoke_link(p_link_id…)` | admin/gestor logado | sessão do PO |
| `po_set_link_funcao(p_link_id, p_funcao)`, `po_set_user_funcao(p_user, p_funcao, p_on)` | admin | sessão do PO |
| `po_apply_external_role(p_link_id, p_external_role, p_entity_type, p_external_entity_id)` | admin | sessão do PO |
| `po_apply_funcao_nivel(p_user, p_funcao, p_entity_type, p_entity_id)` | admin | sessão do PO |

Função desconhecida em `po_link_external_user`: o vínculo é criado sem função e a auditoria registra `FUNCAO_DESCONHECIDA` (não bloqueia).
Erros: `42501` chave/escopo inválido ou sem permissão; `54000` limite de uso excedido; `22023` parâmetro inválido.

## Transição de papéis do Wop (pedido de mudança, o Wop não foi alterado)
coordinator→mission_coordinator; ministry_coordinator e pastor→sector_coordinator; formador, nucleo, member→user (nível real pela função); admin e regional_coordinator iguais. Detalhes em `docs/pedido-mudanca-niveis.md`.
