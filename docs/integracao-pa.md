# Integração PO ↔ PA

## Status

A integração PA está aplicada no projeto Supabase do PO. O PO é o dono da projeção financeira calculada; a PA é consumidora somente leitura.

## Identidade e acesso

A identidade PA é resolvida pela RPC `po_pa_identity`, usando uma chave de integração e o vínculo externo da aplicação `pa`. O vínculo segue as regras de identidade da Tarefa 03 e não concede administração automaticamente.

A resposta de identidade inclui o usuário PO vinculado, função, nível de acesso sugerido, regional e missão quando disponíveis. Usuários sem vínculo retornam `status: not_found`.

## Chave de integração

A PA deve usar uma chave em `public.po_integration_keys` com:

- `app = 'pa'`;
- `active = true`;
- `revoked_at is null`;
- `scopes` contendo `projection:read`;
- `key_hash` igual ao SHA-256 da chave apresentada.

A chave bruta não é armazenada pelo PO.

## Projeção financeira

A tabela `public.po_integration_projection` guarda apenas fotografias financeiras calculadas pelo PO. Ela não é uma tabela de transações e não substitui `transactions`.

Cada registro contém:

- `scope_type`: `all`, `regional`, `mission` ou `sector`;
- `scope_id`: vazio para `all`, identificador do escopo nos demais casos;
- `period_start` e `period_end`;
- `calculated_at`;
- `source`;
- `version`;
- `projection` em JSONB;
- rastreabilidade de criação e atualização.

A combinação de escopo, período, origem e versão é única. A sincronização usa `po_upsert_pa_projection`, portanto repetir a mesma versão atualiza a fotografia em vez de criar duplicata.

## Leitura pela PA

A PA consulta `po_pa_projection` com a chave de integração e filtros opcionais:

- escopo (`p_scope_type` e `p_scope_id`);
- período (`p_period_start` e `p_period_end`);
- data mínima de cálculo (`p_calculated_at`);
- versão (`p_version`).

A função rejeita chave inválida, chave revogada, aplicação diferente de `pa` ou chave sem `projection:read`.

A PA não recebe permissão direta de escrita na tabela. A gravação é exclusiva do PO por RPC autenticada e protegida por `po_is_admin()`.

## Contrato de resposta

As RPCs retornam JSON com `api_version: 2026-10` e `calculated_at`. A leitura da projeção retorna `data` como lista, inclusive quando não há registros. Erros de autorização são genéricos e não revelam hashes, políticas ou detalhes internos.

## Validações realizadas

- `task04_integracao_pa` já estava aplicada.
- A tabela de projeção ausente foi criada pela migration `task04_fix_projection_pa`.
- RLS está habilitado.
- Existem quatro policies separadas para SELECT, INSERT, UPDATE e DELETE.
- A projeção está vazia após a criação; nenhum dado financeiro foi inventado.
- A RPC de gravação não é executável por `anon`.
- A leitura PA permanece disponível apenas mediante chave válida e escopo correto.
- Wop não foi alterado nesta tarefa.

## Riscos e pendências

Os avisos anteriores sobre `po_integration_keys` sem policies e outras RPCs de integração permanecem associados à Tarefa 08. Eles não foram ampliados nesta correção para evitar misturar escopos.
