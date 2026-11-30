// Testes do script do Google Sheets (rodado em Node, sem a planilha): node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const ctx = { console, Logger: { log() {} } };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(new URL('../ferramentas/atualizar-abas-do-site.gs', import.meta.url), 'utf8') + '\nthis.api = { cobranca_, detalhada_, extrato_, montaAbas_, exigeColunas_ };', ctx);
const { cobranca_, detalhada_, extrato_, exigeColunas_ } = ctx.api;

const det = (cab) => ({ head: cab, rows: [['2026-11-01', 7, 'ANA SOUZA', 'PF', '2026-11-18', 59.9, ''], ['2026-11-01', 8, 'BRUNO LIMA', 'PF', '2026-11-27', 49.9, '']] });
const CAB = ['Mês', 'Código', 'Cliente', 'Tipo', 'Data do pagamento', 'Valor', 'Justificativa'];

test('ARRECADAÇÃO DETALHADA aceita os cabeçalhos novos (Pagamento, Valor (R$))', () => {
  const novo = det(['Mês', 'Código', 'Cliente', 'Tipo', 'Pagamento', 'Valor (R$)', 'Justificativa']);
  const out = detalhada_(novo, 'America/Fortaleza');
  assert.equal(out.length, 3); assert.equal(out[1][1], '2026-11-18'); assert.equal(out[1][6], 59.9);
});

test('falta de coluna dá erro claro (nada de descartar linhas em silêncio)', () => {
  assert.throws(() => detalhada_(det(['Mês', 'Código', 'Cliente', 'Tipo', 'Qualquer coisa', 'Valor']), 'America/Fortaleza'), /não encontrei a\(s\) coluna\(s\) Data do pagamento/);
  assert.throws(() => exigeColunas_({ head: ['a'] }, 'X', [['b']]), /Aba X/);
});

test('EXTRATO vira SITE_EXTRATO', () => {
  const out = extrato_({ head: ['Data', 'Boleto + transferência', 'Cartão', 'Total'], rows: [['2026-11-03', 100, 5, 105], ['', '', '', '']] }, 'America/Fortaleza');
  assert.deepEqual(Array.from(out[0]), ['data', 'data_texto', 'boleto', 'cartao', 'total', 'linha_origem']);
  assert.equal(out.length, 2); assert.equal(out[1][4], 105);
});

test('SITE_COBRANCA é anônima e calcula o prazo até pagar', () => {
  const lista = { head: ['Data do relatório', 'Faixa de atraso', 'Cliente', 'Documento', 'Fatura', 'Vencimento', 'Atraso (dias)', 'Valor (R$)', 'Cidade', 'Estado'], rows: [
    ['2026-11-17', 'Até 60 dias', 'Ana Souza', '123.456.789-09', 1, '2026-11-10', 7, 59.9, 'Fortaleza', 'CE'],
    ['2026-11-17', 'Até 60 dias', 'Bruno Lima', '987.654.321-00', 2, '2026-11-01', 16, 49.9, 'Fortaleza', 'CE'],
    ['2026-11-18', 'Até 60 dias', 'Ana Souza', '123.456.789-09', 1, '2026-11-10', 8, 59.9, 'Fortaleza', 'CE'],
    ['2026-11-17', 'Até 60 dias', 'Empresa X LTDA', '12.345.678/0001-90', 3, '2026-11-01', 16, 500, 'Fortaleza', 'CE']] };
  const voz = { head: ['Nome do Cliente', 'Id do Cliente', 'Telefone', 'Data'], rows: [['Ana Souza', 7, 85999990001, '2026-11-17'], ['Bruno Lima', 8, 85999990002, '2026-11-17'], ['Ana Souza', 7, 85999990001, '2026-11-18']] };
  const chat = { head: ['CLIENTE', 'TELEFONE', 'Data'], rows: [['Ana Souza', 5585999990001, '2026-11-18']] };
  const canc = { head: ['data', 'id', 'cliente', 'motivo'], rows: [['2026-10-02', 8, 'Bruno Lima', 'CONTINGENTE']] };
  const spc = { head: ['data', 'nome', 'tipo', 'valor', 'situacao'], rows: [['2026-10-05', 'Empresa X Ltda', 'PJ', 500, 'INCLUSÃO'], ['2026-10-06', 'Ana Souza', 'PF', 10, 'EXCLUSÃO']] };
  const out = cobranca_({ 'INADIMPLÊNCIA DETALHADA': lista, 'DISCADOR VOZ': voz, 'DISCADOR CHAT': chat, 'ARRECADAÇÃO DETALHADA': det(CAB), CANCELAMENTOS: canc, SPC: spc }, 'America/Fortaleza');
  const h = out[0], linha = (i) => Object.fromEntries(h.map((k, j) => [k, out[i][j]]));
  assert.equal(out.length, 4, 'um cliente por linha');
  const ana = linha(1), bruno = linha(2), pj = linha(3);
  assert.equal(ana.tipo, 'PF'); assert.equal(ana.canal, 'voz+chat'); assert.equal(ana.dias_entrada, 1); assert.equal(ana.canal_pagou, 'voz+chat'); assert.equal(ana.dias_lista, 2);
  assert.equal(bruno.dias_entrada, 10); assert.equal(bruno.canal, 'voz');
  assert.equal(pj.tipo, 'PJ'); assert.equal(pj.canal, ''); assert.equal(pj.codigo_ok, 0);
  assert.equal(bruno.cancelado, 1); assert.equal(bruno.contingente, 1); assert.equal(bruno.no_spc, 0);
  assert.equal(pj.no_spc, 1, 'inclusão no SPC marca o cliente'); assert.equal(ana.no_spc, 0, 'exclusão do SPC não marca'); assert.equal(ana.cancelado, 0);
  const texto = JSON.stringify(out);
  for (const proibido of ['Ana', 'Bruno', 'Empresa', '123.456', '12.345', '85999', 'LTDA']) assert.equal(texto.includes(proibido), false, 'vazou: ' + proibido);
});
