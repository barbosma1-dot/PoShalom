# Pedido de mudança — Benfeitor da Paz (o PO NÃO alterou o Benfeitor)
1. Adotar os 5 níveis do PO, a restrição de área e o catálogo `funcoes-padrao.json` (função é rótulo).
2. No servidor/Function do Benfeitor (nunca no navegador), com a chave em variável de ambiente `PO_BENFEITOR_INGEST_KEY`, enviar o realizado agregado:
```ts
const r = await fetch(`${SUPABASE_URL_PO}/rest/v1/rpc/po_benfeitor_ingest`, {
  method: 'POST',
  headers: { apikey: PO_ANON_KEY, Authorization: `Bearer ${PO_ANON_KEY}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({
    p_key: process.env.PO_BENFEITOR_INGEST_KEY, p_year: 2026, p_version: 'v1', p_calculated_at: new Date().toISOString(),
    p_origin: 'benfeitor',
    p_rows: [{ mission_id: '<id da missão no Benfeitor>', mission_name: '…', month: 1, kind: 'comunhao', previsto: 0, realizado: 0 }]
  })
});
```
Só agregados; qualquer campo fora da lista do contrato é rejeitado.
3. Enviar também `po_link_external_user` (chave inbound `identity:link`) quando um usuário entrar, para o vínculo por e-mail.
4. Pré-requisito no PO: emitir as chaves do Benfeitor e criar os vínculos de missão em `po_entity_links`.
