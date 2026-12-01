/* BASE FIXA — cobrança de PJ ANTES do discador (não editar; é a referência para comparar depois de 01/12/2026).
   Foto tirada em 30/11/2026 sobre a lista de inadimplentes PJ cobrada manualmente. Fonte: aba COBRANCA (anônima).
   Base principal: TODOS os clientes da lista (quem não tem código, isto é, sem pagamento encontrado em 2026, conta como "não pagou").
   A foto original, só com os clientes com código identificado, fica em baseCodigo. */
window.BASELINE_PJ = {
  tirada: '2026-11-30', obs: 'PJ cobrados manualmente, sem discador',
  n: 57, comCodigo: 48, pagaram: 20, pct: 20 / 57, mediaDias: 5.4,
  c3: { n: 51, pagos: 8, pct: 8 / 51 }, c7: { n: 46, pagos: 8, pct: 8 / 46 },
  baseCodigo: { n: 57, comCodigo: 48, pagaram: 20, pct: 20 / 48, mediaDias: 5.4, c3: { n: 42, pagos: 8, pct: 8 / 42 }, c7: { n: 37, pagos: 8, pct: 8 / 37 } },
};
