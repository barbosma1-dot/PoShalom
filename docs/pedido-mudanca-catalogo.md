# Pedido de mudança: usar o catálogo canônico do PO (PA, Wop, Benfeitor, Portal)

Os projetos abaixo **não foram alterados**. Cada um deve fazer a mudança por conta própria.

## O que cada app deve fazer
1. Pedir ao PO uma chave de **leitura** (`catalog:read`) e uma de **vínculo** (`catalog:link`), uma por app. Guardar só em variável de ambiente do servidor.
2. Chamar `po_<app>_catalog` e exibir o **nome oficial do PO** para regional, missão e setor.
3. Guardar o id do PO (`po_id`) ao lado do id local de cada regional, missão e setor.
4. Enviar os próprios ids e nomes com `po_link_entity` e esperar a aprovação do admin do PO.
5. Parar de aceitar nome livre para regional, missão e setor. Escolher sempre de uma lista vinda do catálogo.

Contrato completo: `docs/integracao-catalogo.md`.

## Nomes observados hoje e o nome oficial
| App | Como chama hoje (visto no código) | Nome oficial no PO |
|---|---|---|
| Benfeitor da Paz | `Guarulhos` | `Guarulhos SP` |
| PA Shalom | `Missão Guarulhos` (comentário do código) | `Guarulhos SP` |
| Portal Shalom | `Guarulhos-Centro`, `Guarulhos-SP` | `Guarulhos SP` |
| Wop Sh | confirmar na leitura do banco | `Guarulhos SP` |
| Regional | `Regional Sul`, e outras | `Regional Sul`, `Regional São Paulo` |

Setores com nome oficial: Providência, Financeiro, Setores Produtivos, Jurídico, Lanchonete, Livraria, Estrutura CEV, PJJ, Pastoreio, Primeiro Anúncio, Artes, Liturgia, Música, Teatro e Dança, Produção, Evangelização, Servos de Seminário, Oração e Aconselhamento, Intercessão, Promoção Humana, Eventos, Comunicação.

## Por app
- **Benfeitor:** a missão já está vinculada (`Guarulhos`, aprovada). Passar a exibir `Guarulhos SP`. Os setores do Benfeitor (Comunhão de Bens, Benfeitoria) continuam sendo itens do projeto em Providência, não setores.
- **PA:** na tabela de missões/setores, acrescentar a coluna `po_id uuid` e preenchê-la com o retorno de `po_link_entity`.
- **Wop:** acrescentar `po_id` nas tabelas de missão e setor; migration de papéis continua pendente (ver `pedido-mudanca-niveis.md`).
- **Portal:** trocar os nomes livres (`Guarulhos-Centro`, `Guarulhos-SP`) pela lista do catálogo; entra na Tarefa 07.

Trecho sugerido (qualquer app, servidor):
```ts
const cat = await rpc('po_wop_catalog', { p_key: env.PO_CATALOG_READ_KEY });
// montar a lista de seleção a partir de cat.regionals[].missions[].sectors[]
await rpc('po_link_entity', { p_key: env.PO_CATALOG_LINK_KEY, p_app: 'wop',
  p_entity_type: 'mission', p_external_id: String(m.id), p_external_name: m.nome });
```
