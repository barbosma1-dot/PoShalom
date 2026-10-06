# Pedido de mudança — Benfeitor da Paz (o PO NÃO alterou o Benfeitor)
1. **Snapshot agregado para o PO.** Rodar `docs/pedido-mudanca-benfeitor-snapshot.sql` no SQL Editor do Supabase do Benfeitor ("BP e CB"). Cria `benfeitor_integration_po_snapshot(p_key, p_year)` (só leitura, só agregados por missão/mês, protegida por `benfeitor_integration_check`). Confirmar antes: OBRA_10 soma na comunhão e a competência é `data_recebimento`.
2. **Chave de leitura** do Benfeitor (a mesma família de `benfeitor_integration_check`), guardada só como variável de ambiente do PO (`BENFEITOR_READ_KEY`). A rotina é do PO (`/api/integrations/benfeitor-sync`); o Benfeitor não precisa chamar o PO.
3. Adotar os 5 níveis do PO, a restrição de área e o catálogo de funções (`pedido-mudanca-niveis.md`, `pedido-mudanca-catalogo.md`). Função é rótulo.
4. Enviar `po_link_external_user` (chave inbound `identity:link`) quando um usuário entrar, para o vínculo por e-mail.
5. Achado para a Tarefa 08: há uma chave de integração fixa no código de `functions/api/[[path]].ts` (configuração do Wop). Mover para variável de ambiente e rotacionar. Valor não reproduzido.
Pré-requisitos no PO: chave inbound `snapshot:write` emitida (já existe 1 chave ativa do Benfeitor) e vínculos de missão aprovados em `po_entity_links`.
