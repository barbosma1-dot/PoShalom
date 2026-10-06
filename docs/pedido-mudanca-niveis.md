# Pedido de mudança — níveis iguais ao PO em todos os apps (PA, Wop, Benfeitor, Portal)
Nenhum app foi alterado. Decisão do dono: todos usam os mesmos 5 níveis e o mesmo mapa função→nível do PO.

## Hierarquia (cada nível acima do seguinte)
Responsável Regional (acima de tudo, nunca admin) → coordenador regional → coordenador de missão → coordenador de setor → user.
Admin = técnico (3 oficiais), fora da hierarquia de funções.

## Função → nível (igual ao PO)
- regional_coordinator: Responsável Regional (sem restrição); Ecônomo Regional (Financeiro), Animador Apostólico Regional (Apostólico), Animador Formativo Regional (Formativo) — só a própria área.
- mission_coordinator: Responsável Local (sem restrição); Ecônomo Local (Financeiro), CAP (Apostólico), Formador Comunitário CVida e Coord. Colegiado CAL (Formativo) — só a própria área.
- sector_coordinator: os 20 Coord. de ministério, Secretaria Vocacional e Secretaria Comunitária (só o RL acima), e (a confirmar) Formador CAL, Coord. Casa CVida, Coord. Alimentação CVida, Ecônomo Casa CVida, Pastor Grupo de Oração.
- user: Núcleo, Membro.
Eventos e Comunicação são do ramo Apostólico.

## Mudança em cada app
Adotar `profiles.role` com os 5 valores e uma restrição de área (`financeiro|apostolico|formativo|nulo`), vinda do catálogo `funcoes-padrao.json`. Função continua sendo rótulo.

### Wop — transição dos papéis atuais
| Papel atual | Novo nível |
|---|---|
| admin | admin |
| regional_coordinator | regional_coordinator |
| coordinator (Coordenador de Missão) | mission_coordinator |
| ministry_coordinator | sector_coordinator |
| pastor | sector_coordinator |
| formador, nucleo, member | user (o nível real vem da função atribuída) |
Atualizar `roles: [...]` do menu em `App.tsx`, as policies/RPCs que citam `'coordinator'` (ex.: `migration_wop_group_types_dates.sql`) e os rótulos.

### PA
Já usa os 5 níveis; só adicionar a restrição de área e o catálogo de funções.

### Benfeitor e Portal
Mesmo contrato; o Portal usa `coordinator` em `all-users.ts` e `server.ts` e deve passar a usar os 5 níveis (tratar na Tarefa 07).
