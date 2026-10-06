# Migrations do PO Shalom — registro (conferido no banco real em 06/10/2026)

O histórico oficial está no banco: `supabase_migrations.schema_migrations` (coluna `statements`). Os arquivos abaixo são o registro, na ordem aplicada.
**Nunca reaplicar nada daqui em um banco que já os tem.**

| Versão | Nome | Arquivo no repositório |
|---|---|---|
| 20261005020805 | task01_rls_po | 20261005_task01_rls.sql |
| 20261005022843 | task02_schema_po | falta exportar |
| 20261005023249 | task03_identity_links_po | falta exportar |
| 20261005023313 | task03_fix_search_path | falta exportar |
| 20261005024815 | task03_hardening_po | falta exportar |
| 20261005183259 | task03b_funcoes_po | falta exportar |
| 20261005191001 | task04_integracao_pa | falta exportar |
| 20261005191657 | task05_integracao_wop | falta exportar |
| 20261005191709 | task05_fix_wop_digest | falta exportar |
| 20261005204525 | task04_fix_projection_pa | 20261005204525_task04_fix_projection_pa.sql |
| 20261005204541 | task04_harden_projection_rpc | 20261005204600_task04_harden_projection_rpc.sql |
| 20261005234238 | task05b_fechamento | falta exportar |
| 20261006142408 | task06a_niveis_area_po | falta exportar |
| 20261006145608 | task06b_integracao_benfeitor | 20261006145608_task06b_integracao_benfeitor.sql |
| 20261006154642 | task07_integracao_portal | 20261006154642_task07_integracao_portal.sql |
| 20261006162258 | task08_seguranca_integracoes | falta exportar |
| 20261006171046 | task08b_limites_e_rls_auto_enable | falta exportar |
| 20261006175458 | task08c_limite_usuario_ia | falta exportar |
| 20261006192720 | task08d_limite_todas_rpcs | falta exportar |
| 20261006215217 | task06b2_setores_e_projetos_benfeitor | 20261006210000_task06b2_setores_e_projetos_benfeitor.sql |
| 20261006215928 | task06d_catalogo_canonico | 20261006230000_task06d_catalogo_canonico.sql |
| 20261006220931 | task06b3_renomear_projetos_cb_benfeitor | falta exportar |

## OBSOLETAS (não rodar, não existem no histórico do banco)
- `20261005_create_poshalom_community_data.sql` — de outra ferramenta; cria tabelas "if not exists" e conflita com o schema atual.
- `20261005_move_admin_check_private.sql` — cria `private.is_admin`; o PO usa `public.po_is_admin()`.
Marcar as duas como obsoletas (renomear para `.obsoleta.sql` ou apagar do repositório) é decisão do dono.

## Como exportar as que faltam (sem reaplicar)
No SQL Editor do Supabase (projeto PO), uma por vez:
`select array_to_string(statements, E'\n') from supabase_migrations.schema_migrations where name = 'task02_schema_po';`
Copie o resultado para `supabase/migrations/<versão>_<nome>.sql`. Alternativa com a CLI: `supabase db pull` (gera um arquivo único do schema atual).
