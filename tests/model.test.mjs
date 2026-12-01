// Testes do modelo (sem dados reais): node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const FM = require('../js/model.js');
const { F, build, analyze, analisaCobranca, zerosDiff } = FM;

const cfg = { inicio: '2026-01', feriados: [], grupoBrisanet: [], sva: [] };
const mes = (i) => `2026-${String(i).padStart(2, '0')}-01`;
const dias = (m, n) => Array.from({ length: n }, (_, i) => `${m}-${String(i + 1).padStart(2, '0')}`);

/* 4 meses fechados (jan a abr) e maio em andamento (até o dia 10) */
function bruto({ canc = [] } = {}) {
  const FINANCEIRO = [1, 2, 3, 4].map((i) => ({ data: mes(i), faturamento: 1000, arrecadacao: 900, inadimplencia: 40, arrecadacao_pf: 100, arrecadacao_pj: 800, outros_pj: 800, grupo_brisanet: 0, boleto: 880, cartao: 20 }));
  FINANCEIRO.push({ data: mes(5), faturamento: 0 });
  const EXTRATO = [];
  for (const m of ['2026-01', '2026-02', '2026-03', '2026-04']) for (const d of dias(m, new Date(2026, +m.slice(5), 0).getDate())) EXTRATO.push({ data: d, boleto: 28, cartao: 1, total: 29 });
  for (const d of dias('2026-05', 10)) EXTRATO.push({ data: d, boleto: 28, cartao: 1, total: 29 });
  const TICKET_MEDIO = [1, 2, 3, 4].map((i) => ({ data: mes(i), ticket_inst_pj: 80, ticket_mens_pj: 70, ticket_pj: 150, ticket_inst_pf: 99.9, ticket_mens_pf: 55, ticket_pf: 154.9 }));
  return { FINANCEIRO, EXTRATO, TICKET_MEDIO, CANCELAMENTOS: canc, ASSINATURAS: [], DETALHADA: [] };
}
const cancel = (m, id, n, extra) => Array.from({ length: n }, () => ({ data: `${m}-10`, id, cliente: 'CLI*** ' + id, tipo: 'PJ', motivo: 'ENCERRAMENTO', cidade: 'Fortaleza', uf: 'Ceará', plano: 'FROTA', valor: 50, ...extra }));

test('formatadores', () => {
  assert.equal(F.brl(1234.5), 'R$ 1.234,50');
  assert.equal(F.pct(0.1234), '12,3%');
  assert.equal(F.pct0(0.5), '50%');
  assert.equal(F.mes('2026-03'), 'mar/2026');
});

test('EXTRATO manda na arrecadação e o mês em andamento aparece como vigente', () => {
  const M = build(bruto(), cfg);
  assert.deepEqual(M.months, ['2026-01', '2026-02', '2026-03', '2026-04']);
  assert.equal(M.fin['2026-01'].arr, 29 * 31, 'soma diária do extrato');
  const v = M.vigente;
  assert.ok(v, 'tem mês vigente');
  assert.equal(v.m, '2026-05'); assert.equal(v.dia, 10); assert.equal(v.arr, 290);
  assert.ok(v.projecao > v.arr, 'projeção maior que o acumulado');
  assert.equal(v.antAteDia, 290, 'abril até o dia 10');
});

test('tickets: mensalidade e instalação ficam separadas (nada de soma)', () => {
  const A = analyze(build(bruto(), cfg), '2026-01', '2026-04'), s = A.serie[0];
  assert.equal(s.ticketMensPf, 55); assert.equal(s.ticketInstPf, 99.9); assert.equal(s.ticketMensPj, 70); assert.equal(s.ticketInstPj, 80);
  assert.equal(s.ticketPf, undefined); assert.equal(s.ticketPj, undefined);
});

test('pico de cancelamentos concentrado em um cliente', () => {
  const canc = [].concat(cancel('2026-01', 1, 10), cancel('2026-02', 2, 12), cancel('2026-03', 3, 11), cancel('2026-04', 4, 9), cancel('2026-04', 99, 90), cancel('2026-04', 5, 10));
  const A = analyze(build(bruto({ canc }), cfg), '2026-01', '2026-04');
  assert.equal(A.picoCanc.length, 1);
  const p = A.picoCanc[0];
  assert.equal(p.m, '2026-04'); assert.equal(p.n, 109); assert.equal(p.top[0].cod, 99);
  assert.ok(p.concentrado && p.top1 > 0.8);
});

test('pico espalhado: não aponta um cliente só', () => {
  const canc = [].concat(cancel('2026-01', 1, 10), cancel('2026-02', 2, 10), cancel('2026-03', 3, 10));
  for (let i = 0; i < 40; i++) canc.push(...cancel('2026-04', 100 + i, 3));
  const A = analyze(build(bruto({ canc }), cfg), '2026-01', '2026-04');
  assert.equal(A.picoCanc.length, 1);
  assert.equal(A.picoCanc[0].concentrado, false);
  assert.equal(A.picoCanc[0].clientes, 40);
});

test('sem pico: mês normal não gera alerta', () => {
  const canc = [].concat(cancel('2026-01', 1, 10), cancel('2026-02', 2, 12), cancel('2026-03', 3, 11), cancel('2026-04', 4, 9));
  assert.equal(analyze(build(bruto({ canc }), cfg), '2026-01', '2026-04').picoCanc.length, 0);
});

test('cobrança: prazos por coorte, só médias e clientes sem código contam como sem pagamento', () => {
  const linha = (entrada, canal, ok, dias, ate = '2026-11-30') => ({ tipo: 'PF', entrada, atraso_entrada: 10, valor: 100, canal, contato: canal ? entrada : '', n_voz: 1, n_chat: 0, dias_lista: 1, codigo_ok: ok,
    pagou: dias == null ? '' : entrada.replace(/..$/, (d) => String(+d + dias).padStart(2, '0')), valor_pago: 100, dias_entrada: dias == null ? '' : dias, dias_contato: dias == null ? '' : dias, canal_pagou: dias == null ? '' : 'voz', observado_ate: ate });
  const c = analisaCobranca([linha('2026-11-10', 'voz', 1, 1), linha('2026-11-10', 'voz', 1, 3), linha('2026-11-10', 'voz', 1, null), linha('2026-11-10', 'voz', 0, null), linha('2026-11-29', 'voz', 1, null)]);
  assert.equal(c.contatados.n, 5); assert.equal(c.contatados.comCod, 4); assert.equal(c.contatados.pagos, 2);
  assert.equal(c.contatados.mediaDias, 2, 'média simples de 1 e 3 dias');
  assert.equal(c.contatados.c3.n, 4, 'quem entrou em 29/11 ainda não tem 3 dias de acompanhamento; o cliente sem código conta como sem pagamento');
  assert.equal(c.contatados.c3.pagos, 2);
  assert.equal(c.semCod, 1); assert.equal(c.contatados.pct, 0.4, '2 pagaram de 5 clientes (inclui o sem código)'); assert.equal(c.contatados.pctCod, 0.5, '2 de 4 com código');
  assert.equal(JSON.stringify(c).includes('mediana'), false);
});

test('cobrança: PF sem cobrança é detalhado por SPC e cancelamento (sem nomes)', () => {
  const l = (entrada, atraso, spc, canc, cont) => ({ tipo: 'PF', entrada, atraso_entrada: atraso, valor: 100, canal: '', contato: '', n_voz: 0, n_chat: 0, dias_lista: 1, codigo_ok: 0, pagou: '', valor_pago: '', dias_entrada: '', dias_contato: '', canal_pagou: '', no_spc: spc, cancelado: canc, contingente: cont, observado_ate: '2026-11-30' });
  const c = analisaCobranca([l('2026-11-13', 200, 1, 1, 1), l('2026-11-13', 300, 1, 0, 0), l('2026-11-13', 250, 0, 1, 0), l('2026-11-13', 365, 0, 0, 0)]);
  const d = c.semDet;
  assert.equal(d.n, 4); assert.equal(d.acima180, 4); assert.equal(d.atrasoMin, 200); assert.equal(d.atrasoMax, 365);
  assert.equal(d.spc, 2); assert.equal(d.canc, 2); assert.equal(d.cont, 1);
  assert.equal(d.ambos, 1); assert.equal(d.soSpc, 1); assert.equal(d.soCanc, 1); assert.equal(d.nenhum, 1);
  assert.equal(d.ambos + d.soSpc + d.soCanc + d.nenhum, d.n, 'os quatro grupos fecham o total');
  assert.equal(d.f1, 2, '181 a 270 dias'); assert.equal(d.f2, 2, 'mais de 270 dias');
});

test('mês em andamento fica fora dos meses fechados e vira linha parcial', () => {
  const M = build(bruto(), cfg), A = analyze(M, '2026-01', '2026-04');
  assert.equal(M.parcial, '2026-05'); assert.equal(M.fin['2026-05'], undefined);
  assert.ok(A.parcial && A.parcial._parcial && A.parcial.m === '2026-05');
  assert.equal(A.parcial.arr, 290); assert.equal(A.serie.length, 4);
});

test('SPC em 3 grupos: todo cliente no SPC conta como cancelado', () => {
  const l = (spc, canc) => ({ tipo: 'PF', entrada: '2026-11-13', atraso_entrada: 300, valor: 100, canal: '', contato: '', n_voz: 0, n_chat: 0, dias_lista: 1, codigo_ok: 0, pagou: '', valor_pago: '', dias_entrada: '', dias_contato: '', canal_pagou: '', no_spc: spc, cancelado: canc, contingente: 0, observado_ate: '2026-11-30' });
  const d = analisaCobranca([l(1, 0), l(1, 1), l(0, 1), l(0, 0)]).PF.semDet;
  assert.equal(d.gCancSpc, 2); assert.equal(d.gCancSemSpc, 1); assert.equal(d.gNaoCanc, 1);
  assert.equal(d.gCancSpc + d.gCancSemSpc + d.gNaoCanc, d.n);
});

test('cobrança PJ tem o mesmo bloco, compara antes/depois do discador e amostra pequena é marcada', () => {
  const l = (tipo, entrada, dias, canal = '') => ({ tipo, entrada, atraso_entrada: 10, valor: 100, canal, contato: canal ? entrada : '', n_voz: canal ? 1 : 0, n_chat: 0, dias_lista: 1, codigo_ok: 1, pagou: dias == null ? '' : entrada, valor_pago: dias == null ? '' : 100, dias_entrada: dias == null ? '' : dias, dias_contato: dias == null ? '' : dias, canal_pagou: '', no_spc: 0, cancelado: 0, contingente: 0, observado_ate: '2026-12-20' });
  const c = analisaCobranca([l('PF', '2026-11-10', 1, 'voz'), l('PJ', '2026-11-10', 2), l('PJ', '2026-11-11', null), l('PJ', '2026-12-02', 1, 'voz'), l('PJ', '2026-12-02', null, 'voz')], null, { discadorPJdesde: '2026-12-01', recuperacaoPorPagamentosDesde: '2026-12-01' });
  assert.equal(c.PJ.pf.n, 4); assert.equal(c.PJ.depoisDiscador.n, 2); assert.equal(c.PJ.depoisDiscador.pagos, 1);
  assert.ok(c.PJ.canais.every((x) => x.pequeno === (x.c7.n < 20 && x.c3.n < 20)));
  assert.equal(c.recup.length, 1); assert.equal(c.recup[0].PJ.valor, 200); assert.equal(c.recup[0].PJ.pago, 100);
  assert.equal(c.PF.pf.n, 1);
});

test('R$ 0,00: quem entrou e quem saiu em relação ao mês anterior', () => {
  const pay = (cod, m, v) => ({ cod, m, v, d: `${m}-10`, tipo: 'PJ' });
  const M = { pay: [pay(1, '2026-03', 0), pay(2, '2026-03', 0), pay(1, '2026-04', 0), pay(3, '2026-04', 0), pay(4, '2026-04', 50)], zeros: [{ cod: 1, nome: 'A' }, { cod: 2, nome: 'B' }, { cod: 3, nome: 'C' }] };
  const d = zerosDiff(M, '2026-04');
  assert.deepEqual(d.novos.map((x) => x.cod), [3]); assert.deepEqual(d.saiu.map((x) => x.cod), [2]); assert.equal(d.total, 2);
});

test('projeção padrão: Grupo já pago entra como está e o resto mistura base e ritmo', () => {
  const FINANCEIRO = [], EXTRATO = [], DETALHADA = [], meses = ['2026-01', '2026-02', '2026-03', '2026-04'];
  const cfgG = { inicio: '2026-01', feriados: [], grupoBrisanet: [154], sva: [] };
  for (const m of meses) { FINANCEIRO.push({ data: `${m}-01`, faturamento: 100, arrecadacao: 100, inadimplencia: 1 }); const n = new Date(2026, +m.slice(5), 0).getDate(); for (const d of dias(m, n)) EXTRATO.push({ data: d, boleto: 10, cartao: 0, total: d.endsWith('-01') ? 10 + 1000 : 10 }); DETALHADA.push({ datadopagamento: `${m}-01`, codigo: 154, cliente: 'GRUPO', tipo: 'PJ', valor: 1000 }); }
  FINANCEIRO.push({ data: '2026-05-01', faturamento: 0 }); for (const d of dias('2026-05', 12)) EXTRATO.push({ data: d, boleto: 10, cartao: 0, total: d.endsWith('-01') ? 10 + 1000 : 10 }); DETALHADA.push({ datadopagamento: '2026-05-01', codigo: 154, cliente: 'GRUPO', tipo: 'PJ', valor: 1000 });
  const M = build({ FINANCEIRO, EXTRATO, TICKET_MEDIO: [], CANCELAMENTOS: [], ASSINATURAS: [], DETALHADA, INSTALACOES: [] }, cfgG);
  const p = FM.projecaoMes(M, '2026-05', 12);
  assert.ok(p && p.padrao != null, 'tem projeção padrão');
  assert.ok(Math.abs(p.gExp - 1000) < 1e-6, 'Grupo já pago (R$ 1.000) entra como está');
  assert.ok(p.padrao > 1250 && p.padrao < 1500, 'Grupo 1000 + resto ~ 31 dias × 10');
  assert.ok(p.peso > 0 && p.peso < 1);
  const bt = FM.backtestProjecao(M, [8, 12]); assert.ok(bt === null || bt.mapePadrao < 0.2);
  assert.ok(FM.trajetoria({ arr: 100, dia: 2, diasMes: 3, curva: [0.2, 0.5, 1] }, 400).at(-1).v === 400, 'trajetória termina na projeção');
});

test('mês em andamento com faturamento e inadimplência lançados mostra a % na linha parcial', () => {
  const b = bruto(); b.FINANCEIRO[b.FINANCEIRO.length - 1] = { data: mes(5), faturamento: 1000, arrecadacao: 290, inadimplencia: 50 };
  const A = analyze(build(b, cfg), '2026-01', '2026-04');
  assert.equal(A.parcial.fat, 1000); assert.equal(A.parcial.inadAb, 50); assert.equal(A.parcial.inadAbPct, 0.05);
  assert.equal(A.serie.length, 4, 'o mês em andamento continua fora dos meses fechados');
});

test('projeção: se o Grupo ainda não pagou, usa o valor típico em vez de zerar', () => {
  const FINANCEIRO = [], EXTRATO = [], DETALHADA = [], meses = ['2026-01', '2026-02', '2026-03', '2026-04'];
  const cfgG = { inicio: '2026-01', feriados: [], grupoBrisanet: [154], sva: [] };
  for (const m of meses) { FINANCEIRO.push({ data: `${m}-01`, faturamento: 100, arrecadacao: 100, inadimplencia: 1 }); const n = new Date(2026, +m.slice(5), 0).getDate(); for (const d of dias(m, n)) EXTRATO.push({ data: d, boleto: 10, cartao: 0, total: d.endsWith('-15') ? 1010 : 10 }); DETALHADA.push({ datadopagamento: `${m}-15`, codigo: 154, cliente: 'GRUPO', tipo: 'PJ', valor: 1000 }); }
  FINANCEIRO.push({ data: '2026-05-01', faturamento: 0 }); for (const d of dias('2026-05', 12)) EXTRATO.push({ data: d, boleto: 10, cartao: 0, total: 10 });
  const M = build({ FINANCEIRO, EXTRATO, TICKET_MEDIO: [], CANCELAMENTOS: [], ASSINATURAS: [], DETALHADA, INSTALACOES: [] }, cfgG);
  const p = FM.projecaoMes(M, '2026-05', 12);
  assert.ok(p && p.padrao != null);
  assert.ok(Math.abs(p.gExp - 1000) < 1e-6, 'Grupo ainda não pagou: entra o valor típico (R$ 1.000), não zero');
  assert.deepEqual(p.grupoAguardando, ['154']);
  assert.ok(p.padrao > 1250, 'a projeção não perde o Grupo');
});

test('mês corrente: extrato completo sem fechamento segue em andamento até 10 dias depois; com fechamento ou depois do prazo, fecha', () => {
  const montar = (extra) => {
    const b = bruto(); b.FINANCEIRO[b.FINANCEIRO.length - 1] = { data: mes(5), faturamento: 1000, arrecadacao: 31 * 29, inadimplencia: 10 };
    b.EXTRATO = b.EXTRATO.filter((r) => !r.data.startsWith('2026-05')).concat(dias('2026-05', 31).map((d) => ({ data: d, boleto: 28, cartao: 1, total: 29 })));
    if (extra) b.RESUMO_ANUAL = [{ data: mes(5), inadimplencia_total: 100, reducao: 20 }];
    return b;
  };
  const a = build(montar(false), { ...cfg, hoje: '2026-06-01' });
  assert.ok(a.vigente && a.vigente.parcial && a.vigente.aguardaFech, 'dia 1/6: maio ainda em andamento (sem fechamento)');
  assert.equal(a.parcial, '2026-05'); assert.equal(a.hoje, '2026-06-01');
  assert.equal(build(montar(false), { ...cfg, hoje: '2026-06-20' }).vigente, null, 'passou do prazo: fecha');
  assert.equal(build(montar(true), { ...cfg, hoje: '2026-06-01' }).vigente, null, 'com RESUMO_ANUAL lançado: fecha');
  const b = build(bruto(), { ...cfg, hoje: '2026-06-01' });
  assert.ok(b.vigente.parcial && !b.vigente.aguardaFech && b.vigente.atrasoDias === 22, 'extrato até 10/5: em andamento e 22 dias de atraso');
});
