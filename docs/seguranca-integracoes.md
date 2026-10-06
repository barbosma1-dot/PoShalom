# Segurança das integrações — estado e checklist de rotação

## Estado (banco, 06/10/2026)
- RPCs executáveis por `anon` (protegidas por chave em hash SHA-256 + limite de uso + auditoria): po_integration_budget, po_link_external_user, po_pa_*, po_wop_*, po_benfeitor_{identity,ingest,projection}, po_portal_{identity,sso_issue}, po_report_summary. `po_sso_redeem` só pela service role do próprio PO (Function `/api/sso/redeem`). `rls_auto_enable` não é mais executável por anon.
- Chaves existentes: pa/outbound, pa/inbound, wop/outbound, wop/inbound e a LEGADA "PA Shalom" (budget:read, sem app/direção). **Não existem ainda chaves de benfeitor nem de portal.**
- Testes: `tests/po_task08r_tests.sql` (34 verificações, TESTES_OK, rollback).

## Checklist de rotação e credenciais
1. Emitir as chaves que faltam (admin logado, SQL Editor ou tela do PO). Escopos aceitos pelo banco: inbound = `identity:link`; Benfeitor inbound também `snapshot:write`; Portal inbound também `sso:issue`; outbound = `budget:read`, `projection:read`, `identity:read`; Portal outbound também `report:read`.
   Exemplos: `select po_issue_integration_key('benfeitor','inbound',array['identity:link','snapshot:write'],'Benfeitor');` · `select po_issue_integration_key('benfeitor','outbound',array['identity:read','projection:read'],'Benfeitor leitura');` · `select po_issue_integration_key('portal','inbound',array['identity:link','sso:issue'],'Portal');` · `select po_issue_integration_key('portal','outbound',array['identity:read','report:read'],'Portal leitura');`
   A chave bruta aparece UMA vez: guarde direto na variável de ambiente do servidor do app; nunca em arquivo ou chat.
2. Rotacionar (`po_rotate_integration_key(id)`) qualquer chave que já tenha passado por chat, e-mail ou repositório; revogar com `po_revoke_integration_key(id)`.
3. Migrar PA/Wop para as chaves novas e então revogar a legada "PA Shalom".
4. Revogar os 6 códigos de acesso antigos (comprometidos) e gerar novos.
5. Conferir que a `SUPABASE_SERVICE_ROLE_KEY` existe só nas variáveis do Cloudflare Pages do PO (usada apenas em `/api/sso/redeem`); se já apareceu em algum lugar, regenerar no Supabase.
6. Varredura do repositório por segredos (arquivos de dump, `.env`, firebase-applet-config) e rotação do que for achado. Resíduos Firebase (`firebase-blueprint.json`, `firestore.rules`): só registrados, remover quando o dono decidir.
7. Confirmar os 3 admins oficiais (há 3 admins no banco) e tratar os 2 perfis sem vínculo.
