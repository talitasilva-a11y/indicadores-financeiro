/**
 * Atualizar abas do site (Google Sheets / Apps Script)
 * ------------------------------------------------------------------
 * Lê as abas da planilha "INDICADORES | SITE FINANCEIRO" e gera abas SITE_* prontas para o site:
 *   - nomes de clientes MASCARADOS (3 primeiras letras de cada palavra) e código preservado;
 *   - só dados de 2026 em diante (INICIO);
 *   - permanência em meses calculada pela data de ativação até o cancelamento;
 *   - datas conferidas: linha com data inválida (ex.: 27/02/0206) é mantida sem data, com o texto original
 *     e o número da linha da planilha, para o site avisar qual linha corrigir;
 *   - na aba SPC, marca as inclusões cujo nome casa com cancelamento por contingente.
 * As abas originais NÃO são alteradas. Publique só as abas SITE_* (Arquivo > Compartilhar > Publicar na web).
 *
 * COMO INSTALAR
 *  1. Na planilha: Extensões > Apps Script. Apague o conteúdo e cole este arquivo. Salvar.
 *  2. Execute "atualizarAbasDoSite" uma vez e autorize o acesso.
 *  3. Menu "Site financeiro" > "Ativar atualização automática (a cada 10 minutos)": o script só refaz as abas quando a planilha mudou.
 *  4. Publique cada aba SITE_* como CSV (UMA POR UMA, nunca o documento inteiro) e cole os links em js/config.js do site (modo 'csv').
 *
 * PRIVACIDADE: DISCADOR VOZ, DISCADOR CHAT e INADIMPLÊNCIA DETALHADA têm nome, telefone e documento sem máscara.
 * Elas NUNCA podem ser publicadas. O script gera só SITE_COBRANCA (anônima: sem nome, documento nem telefone).
 */

var INICIO = '2026-01-01';          // o site ignora tudo antes desta data
var PREFIXO = 'SITE_';
var PALAVRAS_CURTAS = ['DE', 'DA', 'DO', 'DOS', 'DAS', 'E', 'LTDA', 'ME', 'EIRELI', 'EPP', 'MEI', 'SA', 'S.A.', 'S/A', '&', '-'];

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Site financeiro')
    .addItem('Atualizar abas do site', 'atualizarAbasDoSite')
    .addItem('Ativar atualização automática (a cada 10 minutos)', 'ativarAtualizacaoAutomatica')
    .addItem('Desativar atualização automática', 'desativarAtualizacaoAutomatica')
    .addToUi();
}

function ativarAtualizacaoAutomatica() {
  desativarAtualizacaoAutomatica();
  ScriptApp.newTrigger('atualizarSeMudou').timeBased().everyMinutes(10).create();
  aviso_('Atualização automática ativada: a cada 10 minutos o script confere a planilha e refaz as abas SITE_* só se algo mudou.');
}
function desativarAtualizacaoAutomatica() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (['atualizarAbasDoSite', 'atualizarSeMudou'].indexOf(t.getHandlerFunction()) >= 0) ScriptApp.deleteTrigger(t); });
}

/* ---------------------------- funções puras (sem Planilhas) ---------------------------- */

function normaliza_(s) { return String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, ''); }

function mascara_(nome) {
  var s = String(nome == null ? '' : nome).replace(/\s+/g, ' ').trim();
  if (!s || s === '(PF)') return '';
  if (s.indexOf('*') >= 0) return s;
  return s.split(' ').map(function (w) {
    return (PALAVRAS_CURTAS.indexOf(w.toUpperCase()) >= 0 || w.length <= 3) ? w : w.slice(0, 3) + new Array(w.length - 2).join('*');
  }).join(' ');
}

function nomeNorm_(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim().toUpperCase(); }

function pad_(n) { return (n < 10 ? '0' : '') + n; }

/** Retorna {iso: 'aaaa-mm-dd' | '', texto: texto original quando a data é inválida}. */
function data_(v, fuso) {
  if (v === null || v === undefined || v === '') return { iso: '', texto: '' };
  if (Object.prototype.toString.call(v) === '[object Date]') {
    if (isNaN(v.getTime())) return { iso: '', texto: 'data inválida' };
    var iso = Utilities.formatDate(v, fuso, 'yyyy-MM-dd'), ano = Number(iso.slice(0, 4));
    return ano >= 2000 && ano <= 2100 ? { iso: iso, texto: '' } : { iso: '', texto: Utilities.formatDate(v, fuso, 'dd/MM/yyyy') };
  }
  var s = String(v).trim(), m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m && Number(m[3]) >= 2000 && Number(m[3]) <= 2100 && Number(m[2]) >= 1 && Number(m[2]) <= 12 && Number(m[1]) >= 1 && Number(m[1]) <= 31) return { iso: m[3] + '-' + pad_(Number(m[2])) + '-' + pad_(Number(m[1])), texto: '' };
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m && Number(m[1]) >= 2000 && Number(m[1]) <= 2100) return { iso: m[1] + '-' + m[2] + '-' + m[3], texto: '' };
  return { iso: '', texto: s };
}

function dinheiro_(v) {
  if (v === null || v === undefined || v === '') return '';
  if (typeof v === 'number') return v;
  var s = String(v).replace(/R\$/g, '').replace(/[^0-9,.\-]/g, '');
  if (!s) return '';
  s = s.indexOf(',') >= 0 ? s.replace(/\./g, '').replace(',', '.') : s;
  var x = parseFloat(s);
  return isNaN(x) ? '' : x;
}

function idValido_(v) {
  if (v === null || v === undefined || v === '') return '';
  if (typeof v === 'number') return isFinite(v) && Math.floor(v) === v ? v : '';
  var t = String(v).trim();
  if (/^\d+$/.test(t)) return parseInt(t, 10);
  if (/^\d{1,3}(\.\d{3})+$/.test(t)) return parseInt(t.replace(/\./g, ''), 10);
  return '';
}
function inteiro_(v) { return idValido_(v); }

function meses_(isoAtivacao, isoCancel) {
  if (!isoAtivacao || !isoCancel) return '';
  var a = Date.parse(isoAtivacao + 'T00:00:00Z'), c = Date.parse(isoCancel + 'T00:00:00Z');
  return Math.round(((c - a) / 86400000 / 30.44) * 10) / 10;
}

/** Acesso às colunas por nome (sem acento e sem diferenciar maiúsculas). */
function indice_(head) { var o = {}; head.forEach(function (h, i) { o[normaliza_(h)] = i; }); return o; }
function pega_(row, ix, nome) { var i = ix[normaliza_(nome)]; return i === undefined ? '' : row[i]; }

/** Tenta cada nome alternativo de coluna e devolve o primeiro que existir. */
function pegaAlt_(row, ix, nomes) { for (var i = 0; i < nomes.length; i++) { var j = ix[normaliza_(nomes[i])]; if (j !== undefined) return row[j]; } return ''; }
/** Para com erro claro quando falta uma coluna (nunca descarta dados em silêncio). grupos = [[nome, alternativa...], ...] */
function exigeColunas_(tab, rot, grupos) {
  var ix = indice_(tab.head), falta = [];
  grupos.forEach(function (g) { if (!g.some(function (n) { return ix[normaliza_(n)] !== undefined; })) falta.push(g[0]); });
  if (falta.length) throw new Error('Aba ' + rot + ': não encontrei a(s) coluna(s) ' + falta.join(', ') + '. Colunas existentes: ' + tab.head.filter(String).slice(0, 15).join(', '));
}

/** Mantém linhas cuja data é inválida (para avisar) ou >= INICIO. */
function mantem_(d) { return d.iso === '' || d.iso >= INICIO; }

/* ---------------------------- transformações por aba ---------------------------- */

function mensal_(tab, fuso) {
  // Abas mensais (FINANCEIRO, RECEITA RECORRENTE, ASSINATURAS, TICKET MÉDIO): copia as colunas, data em texto
  var ix = indice_(tab.head), iData = ix['data'];
  var ultima = tab.head.length; while (ultima > 0 && String(tab.head[ultima - 1]).trim() === '') ultima--;
  var out = [tab.head.slice(0, ultima).map(String).concat(['data_texto', 'linha_origem'])];
  tab.rows.forEach(function (r, k) {
    if (r.every(function (c) { return c === '' || c === null; })) return;
    var d = data_(r[iData], fuso);
    var vals = r.slice(0, ultima).map(function (c, j) { return j === iData ? d.iso : (Object.prototype.toString.call(c) === '[object Date]' ? data_(c, fuso).iso : c); });
    out.push(vals.concat([d.texto, k + 2]));
  });
  return out;
}

var ALT_DET = { mes: ['Mês', 'Mes'], cod: ['Código', 'Codigo'], cliente: ['Cliente'], tipo: ['Tipo'], data: ['Data do pagamento', 'Pagamento', 'Data pagamento'], valor: ['Valor', 'Valor (R$)', 'Valor R$'] };

function detalhada_(tab, fuso) {
  exigeColunas_(tab, 'ARRECADAÇÃO DETALHADA', [ALT_DET.mes, ALT_DET.cod, ALT_DET.cliente, ALT_DET.tipo, ALT_DET.data, ALT_DET.valor]);
  var ix = indice_(tab.head), out = [['Mês', 'Data do pagamento', 'data_texto', 'Código', 'Cliente', 'Tipo', 'Valor', 'linha_origem']];
  tab.rows.forEach(function (r, k) {
    if (r.every(function (c) { return c === '' || c === null; })) return;
    var d = data_(pegaAlt_(r, ix, ALT_DET.data), fuso); if (!mantem_(d)) return;
    out.push([data_(pegaAlt_(r, ix, ALT_DET.mes), fuso).iso, d.iso, d.texto, inteiro_(pegaAlt_(r, ix, ALT_DET.cod)), mascara_(pegaAlt_(r, ix, ALT_DET.cliente)), String(pegaAlt_(r, ix, ALT_DET.tipo)).trim(), dinheiro_(pegaAlt_(r, ix, ALT_DET.valor)), k + 2]);
  });
  return out;
}

/** EXTRATO: arrecadação total por dia (boleto + transferência, cartão e total). */
function extrato_(tab, fuso) {
  var g = [['Data'], ['Boleto + transferência', 'Boleto', 'Boleto e transferencia'], ['Cartão', 'Cartao'], ['Total']];
  exigeColunas_(tab, 'EXTRATO', g);
  var ix = indice_(tab.head), out = [['data', 'data_texto', 'boleto', 'cartao', 'total', 'linha_origem']];
  tab.rows.forEach(function (r, k) {
    if (vazia_(r)) return;
    var d = data_(pegaAlt_(r, ix, g[0]), fuso); if (!mantem_(d)) return;
    out.push([d.iso, d.texto, dinheiro_(pegaAlt_(r, ix, g[1])), dinheiro_(pegaAlt_(r, ix, g[2])), dinheiro_(pegaAlt_(r, ix, g[3])), k + 2]);
  });
  return out;
}

/* ---- COBRANÇA (anônima): quanto tempo o cliente leva para pagar depois de entrar na lista e de ser cobrado ---- */
function chaveNome_(s) { return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim(); }
/** Chave de nome sem sufixo societário e sem ordem (casamento aproximado, só quando o resultado é único). */
function chaveNome2_(s) { return chaveNome_(s).split(' ').filter(function (t) { return t && ['LTDA', 'ME', 'EPP', 'EIRELI', 'SA', 'S', 'A'].indexOf(t) < 0; }).sort().join(' '); }
function tel9_(v) { return String(typeof v === 'number' ? Math.round(v) : (v == null ? '' : v)).replace(/\D/g, '').slice(-9); }
function difDias_(a, b) { return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000); }
function maxAte_(lista, limite) { var m = ''; lista.forEach(function (x) { if (x <= limite && x > m) m = x; }); return m; }

var COBRANCA_CAB = ['tipo', 'entrada', 'atraso_entrada', 'valor', 'canal', 'contato', 'n_voz', 'n_chat', 'dias_lista', 'codigo_ok', 'pagou', 'valor_pago', 'dias_entrada', 'dias_contato', 'canal_pagou', 'no_spc', 'cancelado', 'contingente', 'observado_ate', 'pago_por_nome'];

/** Uma linha por cliente que entrou na lista. NÃO sai nome, documento nem telefone: só tipo, datas, valores e canal. */
function cobranca_(src, fuso) {
  var lista = src['INADIMPLÊNCIA DETALHADA'], voz = src['DISCADOR VOZ'], chat = src['DISCADOR CHAT'], det = src['ARRECADAÇÃO DETALHADA'];
  var gL = [['Data do relatório', 'Data relatorio'], ['Cliente'], ['Documento'], ['Atraso (dias)', 'Atraso'], ['Valor (R$)', 'Valor']];
  var gV = [['Nome do Cliente', 'Cliente', 'Nome'], ['Id do Cliente', 'Id', 'Código', 'Codigo'], ['Telefone'], ['Data']];
  var gC = [['CLIENTE', 'Nome do Cliente', 'Nome'], ['TELEFONE'], ['Data']];
  exigeColunas_(lista, 'INADIMPLÊNCIA DETALHADA', gL); exigeColunas_(voz, 'DISCADOR VOZ', gV); exigeColunas_(chat, 'DISCADOR CHAT', gC);
  var iL = indice_(lista.head), iV = indice_(voz.head), iC = indice_(chat.head), iD = indice_(det.head);
  var pag = {}, nomeCods = {}, pagN = {}, pagN2 = {}, ultimo = '';
  var porData = function (a, b) { return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0; };
  det.rows.forEach(function (r) {
    var cod = inteiro_(pegaAlt_(r, iD, ALT_DET.cod)), dia = data_(pegaAlt_(r, iD, ALT_DET.data), fuso).iso, val = dinheiro_(pegaAlt_(r, iD, ALT_DET.valor));
    if (!dia) return;
    if (dia > ultimo) ultimo = dia;
    var n = chaveNome_(pegaAlt_(r, iD, ALT_DET.cliente));
    if (cod !== '') { nomeCods[n] = nomeCods[n] || {}; nomeCods[n][cod] = true; }
    // pagamento de R$ 0,00 não é pagamento (não entrou dinheiro)
    if (!(val > 0)) return;
    if (cod !== '') (pag[cod] = pag[cod] || []).push([dia, val]);
    // por nome (inclusive linhas sem código): serve a quem está na lista sem código
    if (n) {
      (pagN[n] = pagN[n] || []).push([dia, val]);
      var n2 = chaveNome2_(n); pagN2[n2] = pagN2[n2] || { nomes: {}, pags: [] }; pagN2[n2].nomes[n] = true; pagN2[n2].pags.push([dia, val]);
    }
  });
  Object.keys(pag).forEach(function (c) { pag[c].sort(porData); });
  Object.keys(pagN).forEach(function (c) { pagN[c].sort(porData); });
  Object.keys(pagN2).forEach(function (c) { pagN2[c].pags.sort(porData); });
  var vozDias = {}, vozId = {}, telId = {};
  voz.rows.forEach(function (r) {
    var n = chaveNome_(pegaAlt_(r, iV, gV[0])), dia = data_(pegaAlt_(r, iV, gV[3]), fuso).iso, id = inteiro_(pegaAlt_(r, iV, gV[1]));
    if (!n || !dia) return;
    (vozDias[n] = vozDias[n] || {})[dia] = true;
    if (id !== '') { vozId[n] = id; telId[tel9_(pegaAlt_(r, iV, gV[2]))] = id; }
  });
  var chatDias = {}, chatTel = {};
  chat.rows.forEach(function (r) {
    var n = chaveNome_(pegaAlt_(r, iC, gC[0])), dia = data_(pegaAlt_(r, iC, gC[2]), fuso).iso;
    if (!n || !dia) return;
    (chatDias[n] = chatDias[n] || {})[dia] = true; (chatTel[n] = chatTel[n] || []).push(tel9_(pegaAlt_(r, iC, gC[1])));
  });
  // marcas por nome (só para cruzar; os nomes não saem na aba): SPC (inclusão), CANCELAMENTOS e contingentes
  var mSpc = {}, mCanc = {}, mCont = {};
  var tc = src['CANCELAMENTOS'], ts = src['SPC'];
  if (tc) { var ic = indice_(tc.head); tc.rows.forEach(function (r) { var n = chaveNome_(pega_(r, ic, 'cliente')); if (!n) return; mCanc[n] = true; if (nomeNorm_(pega_(r, ic, 'motivo')) === 'CONTINGENTE') mCont[n] = true; }); }
  if (ts) { var is = indice_(ts.head); ts.rows.forEach(function (r) { var n = chaveNome_(pega_(r, is, 'nome')); if (n && nomeNorm_(pega_(r, is, 'situacao')).indexOf('INCL') === 0) mSpc[n] = true; }); }
  var cli = {}, ordem = [];
  lista.rows.forEach(function (r) {
    var n = chaveNome_(pegaAlt_(r, iL, gL[1])), dia = data_(pegaAlt_(r, iL, gL[0]), fuso).iso;
    if (!n || !dia) return;
    if (!cli[n]) { cli[n] = { pj: false, dias: {} }; ordem.push(n); }
    var c = cli[n];
    if (String(pegaAlt_(r, iL, gL[2])).replace(/\D/g, '').length === 14) c.pj = true;
    var x = c.dias[dia] = c.dias[dia] || { valor: 0, atraso: 0 };
    var v = dinheiro_(pegaAlt_(r, iL, gL[4])); x.valor += v === '' ? 0 : v;
    var a = dinheiro_(pegaAlt_(r, iL, gL[3])); a = a === '' ? 0 : Math.trunc(a); if (a > x.atraso) x.atraso = a;
  });
  var out = [COBRANCA_CAB];
  ordem.forEach(function (n) {
    var c = cli[n], dias = Object.keys(c.dias).sort(), entrada = dias[0], x = c.dias[entrada];
    var cod = vozId[n] !== undefined ? vozId[n] : '';
    if (cod === '') { var tl = chatTel[n] || []; for (var i = 0; i < tl.length; i++) { if (telId[tl[i]] !== undefined) { cod = telId[tl[i]]; break; } } }
    if (cod === '' && nomeCods[n] && Object.keys(nomeCods[n]).length === 1) cod = Number(Object.keys(nomeCods[n])[0]);
    var vd = Object.keys(vozDias[n] || {}).sort(), cd = Object.keys(chatDias[n] || {}).sort(), todos = vd.concat(cd).sort(), contato = todos.length ? todos[0] : '';
    var canal = vd.length && cd.length ? 'voz+chat' : vd.length ? 'voz' : cd.length ? 'chat' : '';
    var pagou = '', valPago = '', canalPagou = '', diasE = '', diasC = '', porNome = 0;
    if (cod !== '') {
      var ps = pag[cod] || [];
      for (var k = 0; k < ps.length; k++) { if (ps[k][0] >= entrada) { pagou = ps[k][0]; valPago = ps[k][1]; break; } }
    } else {
      // sem código: procura o pagamento pelo nome na ARRECADAÇÃO DETALHADA (1 = mesmo nome; 2 = nome parecido, só quando único)
      var pn = pagN[n] || [], g2 = pagN2[chaveNome2_(n)];
      for (var k2 = 0; k2 < pn.length; k2++) { if (pn[k2][0] >= entrada) { pagou = pn[k2][0]; valPago = pn[k2][1]; porNome = 1; break; } }
      if (!pagou && g2 && Object.keys(g2.nomes).length === 1) { for (var k3 = 0; k3 < g2.pags.length; k3++) { if (g2.pags[k3][0] >= entrada) { pagou = g2.pags[k3][0]; valPago = g2.pags[k3][1]; porNome = 2; break; } } }
    }
    if (pagou) {
      var lv = maxAte_(vd, pagou), lc = maxAte_(cd, pagou), ult = lv > lc ? lv : lc;
      canalPagou = ult === '' ? '' : (lv === lc ? 'voz+chat' : ult === lv ? 'voz' : 'chat');
      diasE = difDias_(entrada, pagou); diasC = contato ? difDias_(contato, pagou) : '';
    }
    out.push([c.pj ? 'PJ' : 'PF', entrada, x.atraso, Math.round(x.valor * 100) / 100, canal, contato, vd.length, cd.length, dias.length, cod === '' ? 0 : 1, pagou, valPago, diasE, diasC, pagou ? canalPagou : '', mSpc[n] ? 1 : 0, mCanc[n] ? 1 : 0, mCont[n] ? 1 : 0, ultimo, porNome]);
  });
  return out;
}

function simples_(tab, fuso, colunas, extras) {
  // colunas: [{nome, tipo}] tipo: 'texto' | 'data' | 'dinheiro' | 'inteiro' | 'mascara'
  var ix = indice_(tab.head), cab = ['data', 'data_texto'].concat(colunas.map(function (c) { return c.saida || c.nome; })).concat(extras ? extras.cab : []).concat(['linha_origem']);
  var out = [cab];
  tab.rows.forEach(function (r, k) {
    if (r.every(function (c) { return c === '' || c === null; })) return;
    var d = data_(pega_(r, ix, 'data'), fuso); if (!mantem_(d)) return;
    var vals = colunas.map(function (c) {
      var v = pega_(r, ix, c.nome);
      if (c.tipo === 'dinheiro') return dinheiro_(v); if (c.tipo === 'inteiro') return inteiro_(v); if (c.tipo === 'mascara') return mascara_(v); if (c.tipo === 'data') return data_(v, fuso).iso;
      return v === null || v === undefined ? '' : (typeof v === 'string' ? v.trim() : v);
    });
    var ex = extras ? extras.fn(r, ix, d, fuso) : [];
    out.push([d.iso, d.texto].concat(vals).concat(ex).concat([k + 2]));
  });
  return out;
}

function vazia_(r) { return r.every(function (c) { return c === '' || c === null; }); }
function dtBR_(d) { return d.iso ? d.iso.slice(8, 10) + '/' + d.iso.slice(5, 7) + '/' + d.iso.slice(0, 4) : (d.texto || ''); }
function cidBase_(c) { var m = String(c).match(/^(.*[a-zà-ú])(CE|RN|PB|PE|SP)$/); return m ? m[1] : String(c); }

/** Confere os dados e devolve a matriz da aba SITE_AVISOS (aba, linha, código, data, tipo, mensagem). */
function avisos_(src, fuso) {
  var out = [['aba', 'linha', 'codigo', 'data', 'tipo', 'mensagem']], UF = [];
  function add(aba, lin, tipo, msg, cod, dt) { out.push([aba, lin, cod === null || cod === undefined ? '' : cod, dt || '', tipo, msg || '']); }
  function varre(origem, rot, opt) {
    var tab = src[origem], ix = indice_(tab.head);
    tab.rows.forEach(function (r, k) {
      if (vazia_(r)) return;
      var lin = k + 2, d = data_(pega_(r, ix, 'data'), fuso), dt = dtBR_(d), cod = '';
      if (opt.id) { var raw = pega_(r, ix, 'id'); if (raw !== '' && raw !== null) { var iv = idValido_(raw); if (iv === '') add(rot, lin, 'Código inválido (o Excel/Sheets transformou em data)', 'valor lido: ' + String(raw).slice(0, 19), '', dt); else cod = iv; } }
      (opt.texto || []).forEach(function (c) { var v = pega_(r, ix, c); if (typeof v === 'string' && ['', '-'].indexOf(v.trim()) < 0) add(rot, lin, 'Número salvo como texto (' + c + ')', '"' + v.trim() + '"', cod, dt); });
      if (opt.uf) { var cid = String(pega_(r, ix, 'cidade') || '').trim(), uf = String(pega_(r, ix, 'uf') || '').trim(); if (cid && uf) UF.push([rot, lin, cod, dt, cid, uf]); }
      if (opt.extra) opt.extra(r, ix, lin, cod, dt);
    });
  }
  varre('CANCELAMENTOS', 'CANCELAMENTOS', { id: 1, texto: ['valor'], uf: 1, extra: function (r, ix, lin, cod, dt) { if (dinheiro_(pega_(r, ix, 'valor')) === 0 && String(pega_(r, ix, 'motivo')).trim().toUpperCase() !== 'POC') add('CANCELAMENTOS', lin, 'Mensalidade zerada', '', cod, dt); } });
  varre('INSTALAÇÕES', 'INSTALAÇÕES', { texto: ['valor_mensalidade', 'valor_intalacao'] });
  varre('RETENÇÃO', 'RETENÇÃO', { id: 1, uf: 1 });
  varre('DESCONTO', 'DESCONTO', { id: 1, texto: ['valor'], uf: 1 });
  varre('EQUIPAMENTOS', 'EQUIPAMENTOS', { id: 1, texto: ['valor'], uf: 1, extra: function (r, ix, lin, cod, dt) { var mo = pega_(r, ix, 'motivo'); if (typeof mo === 'string' && mo.trim() && dinheiro_(pega_(r, ix, 'valor')) === '') add('EQUIPAMENTOS', lin, 'Equipamento sem valor', '', cod, dt); } });
  varre('SPC', 'SPC', { texto: ['valor'], extra: function (r, ix, lin, cod, dt) {
    var su = nomeNorm_(pega_(r, ix, 'situacao')), fx = String(pega_(r, ix, 'tempo_recuperacao') || '').trim();
    if (su !== 'INCLUSÃO' && su !== 'EXCLUSÃO') add('SPC', lin, 'Sem situação (inclusão ou exclusão)', 'valor ' + pega_(r, ix, 'valor'), '', dt);
    else if (su === 'INCLUSÃO' && fx) add('SPC', lin, 'Inclusão com faixa de recuperação preenchida', fx, '', dt);
    else if (su === 'EXCLUSÃO' && !fx) add('SPC', lin, 'Exclusão sem faixa de recuperação', '', '', dt);
  } });
  if (src['EXTRATO']) {
    var et = src['EXTRATO'], ex = indice_(et.head), vistos = {};
    et.rows.forEach(function (r, k) {
      if (vazia_(r)) return;
      var d = data_(pegaAlt_(r, ex, ['Data']), fuso), b = dinheiro_(pegaAlt_(r, ex, ['Boleto + transferência', 'Boleto'])), c = dinheiro_(pegaAlt_(r, ex, ['Cartão', 'Cartao'])), t = dinheiro_(pegaAlt_(r, ex, ['Total']));
      if (d.iso && vistos[d.iso]) add('EXTRATO', k + 2, 'Dia repetido no extrato', d.iso, '', dtBR_(d));
      if (d.iso) vistos[d.iso] = true;
      if (b !== '' && c !== '' && t !== '' && Math.abs((b + c) - t) > 0.01) add('EXTRATO', k + 2, 'Total diferente de boleto + cartão', (b + c).toFixed(2) + ' x ' + t.toFixed(2), '', dtBR_(d));
    });
  }
  var cnt = {};
  UF.forEach(function (u) { var k = normaliza_(cidBase_(u[4])); cnt[k] = cnt[k] || {}; cnt[k][u[5]] = (cnt[k][u[5]] || 0) + 1; });
  UF.forEach(function (u) {
    var k = normaliza_(cidBase_(u[4])), ufs = Object.keys(cnt[k]);
    if (/^(.*[a-zà-ú])(CE|RN|PB|PE|SP)$/.test(u[4])) add(u[0], u[1], 'Nome de cidade com sigla colada', '"' + u[4] + '"', u[2], u[3]);
    if (ufs.length > 1) {
      ufs.sort(function (a, b) { return cnt[k][b] - cnt[k][a]; });
      var empate = cnt[k][ufs[0]] === cnt[k][ufs[1]], maj = ufs[0];
      if (empate) add(u[0], u[1], 'Cidade com estados diferentes (sem predominante)', u[4] + ': ' + u[5], u[2], u[3]);
      else if (u[5] !== maj) add(u[0], u[1], 'Cidade com estado diferente do predominante', u[4] + ': ' + u[5] + ' (predominante: ' + maj + ')', u[2], u[3]);
    }
  });
  return out;
}

/** Monta todas as abas SITE_* a partir das abas lidas (objeto {nome: {head, rows}}). */
function montaAbas_(src, fuso) {
  var saidas = {};
  saidas.FINANCEIRO = mensal_(src['FINANCEIRO'], fuso);
  saidas.RECEITA_RECORRENTE = mensal_(src['RECEITA RECORRENTE'], fuso);
  saidas.ASSINATURAS = mensal_(src['ASSINATURAS'], fuso);
  saidas.TICKET_MEDIO = mensal_(src['TICKET MÉDIO'], fuso);
  saidas.DETALHADA = detalhada_(src['ARRECADAÇÃO DETALHADA'], fuso);

  // nomes (sem máscara) de clientes contingentes e cancelados, para marcar o SPC
  var cix = indice_(src['CANCELAMENTOS'].head), contNomes = {}, cancNomes = {};
  src['CANCELAMENTOS'].rows.forEach(function (r) {
    var n = nomeNorm_(pega_(r, cix, 'cliente')); if (!n) return;
    cancNomes[n] = true; if (nomeNorm_(pega_(r, cix, 'motivo')) === 'CONTINGENTE') contNomes[n] = true;
  });

  saidas.CANCELAMENTOS = simples_(src['CANCELAMENTOS'], fuso, [
    { nome: 'id', tipo: 'inteiro' }, { nome: 'cliente', tipo: 'mascara' }, { nome: 'tipo' }, { nome: 'motivo' }, { nome: 'cidade' }, { nome: 'uf' }, { nome: 'plano' }, { nome: 'cvc' }, { nome: 'status' }, { nome: 'valor', tipo: 'dinheiro' },
    { nome: 'ativacao', tipo: 'data' }, { nome: 'clv', tipo: 'dinheiro' },
  ], { cab: ['permanencia_meses'], fn: function (r, ix, d, f) { return [meses_(data_(pega_(r, ix, 'ativacao'), f).iso, d.iso)]; } });
  saidas.INSTALACOES = simples_(src['INSTALAÇÕES'], fuso, [{ nome: 'cliente', tipo: 'mascara' }, { nome: 'tipo' }, { nome: 'plano' }]);
  saidas.RETENCAO = simples_(src['RETENÇÃO'], fuso, [{ nome: 'id', tipo: 'inteiro' }, { nome: 'tipo' }, { nome: 'motivo' }, { nome: 'cidade' }, { nome: 'plano' }]);
  saidas.DESCONTO = simples_(src['DESCONTO'], fuso, [{ nome: 'id', tipo: 'inteiro' }, { nome: 'cliente', tipo: 'mascara' }, { nome: 'tipo' }, { nome: 'motivo' }, { nome: 'cidade' }, { nome: 'valor', tipo: 'dinheiro' }]);
  saidas.EQUIPAMENTOS = simples_(src['EQUIPAMENTOS'], fuso, [{ nome: 'id', tipo: 'inteiro' }, { nome: 'cliente', tipo: 'mascara' }, { nome: 'tipo' }, { nome: 'motivo' }, { nome: 'valor', tipo: 'dinheiro' }]);
  saidas.SPC = simples_(src['SPC'], fuso, [{ nome: 'nome', tipo: 'mascara' }, { nome: 'tipo' }, { nome: 'valor', tipo: 'dinheiro' }, { nome: 'situacao' }, { nome: 'tempo_recuperacao' }], {
    cab: ['casa_contingente', 'casa_cancelamento'],
    fn: function (r, ix) { var n = nomeNorm_(pega_(r, ix, 'nome')), inc = nomeNorm_(pega_(r, ix, 'situacao')).indexOf('INCL') === 0; return [inc && contNomes[n] ? 1 : 0, inc && cancNomes[n] ? 1 : 0]; },
  });
  if (src['EXTRATO']) saidas.EXTRATO = extrato_(src['EXTRATO'], fuso);
  if (src['INADIMPLÊNCIA DETALHADA'] && src['DISCADOR VOZ'] && src['DISCADOR CHAT']) saidas.COBRANCA = cobranca_(src, fuso);
  saidas.AVISOS = avisos_(src, fuso);
  return saidas;
}

/* ---------------------------- acesso às Planilhas ---------------------------- */

var ABAS_ORIGEM = ['FINANCEIRO', 'RECEITA RECORRENTE', 'ASSINATURAS', 'TICKET MÉDIO', 'ARRECADAÇÃO DETALHADA', 'CANCELAMENTOS', 'INSTALAÇÕES', 'RETENÇÃO', 'DESCONTO', 'EQUIPAMENTOS', 'SPC'];
// abas opcionais: se não existirem, as abas SITE_ correspondentes simplesmente não são geradas
var ABAS_OPCIONAIS = ['EXTRATO', 'INADIMPLÊNCIA DETALHADA', 'DISCADOR VOZ', 'DISCADOR CHAT'];

function lerAba_(ss, nome, opcional) {
  var sh = ss.getSheetByName(nome);
  if (!sh) { if (opcional) return null; throw new Error('Aba não encontrada: ' + nome); }
  var v = sh.getDataRange().getValues();
  return { head: v[0].map(function (h) { return String(h); }), rows: v.slice(1) };
}

function escreveAba_(ss, nome, matriz) {
  var sh = ss.getSheetByName(nome) || ss.insertSheet(nome);
  sh.clearContents();
  var cols = matriz[0].length;
  // colunas de data e de texto ficam como texto simples, para a planilha não converter de volta em data
  var fmt = matriz[0].map(function (h) { var n = normaliza_(h); return (n === 'data' || n === 'mes' || n === 'datadopagamento' || n === 'ativacao' || n === 'datatexto' || n === 'entrada' || n === 'contato' || n === 'pagou' || n === 'observadoate') ? '@' : null; });
  fmt.forEach(function (f, j) { if (f) sh.getRange(1, j + 1, Math.max(matriz.length, 1), 1).setNumberFormat('@'); });
  sh.getRange(1, 1, matriz.length, cols).setValues(matriz);
  sh.getRange(1, 1, 1, cols).setFontWeight('bold');
  sh.setFrozenRows(1);
  return matriz.length - 1;
}

function aviso_(msg) {
  try { SpreadsheetApp.getActive().toast(msg, 'Site financeiro', 8); } catch (e) { /* sem interface (gatilho) */ }
  Logger.log(msg);
}

/** Assinatura do conteúdo lido (para o gatilho só trabalhar quando a planilha mudou). */
function assinatura_(src) {
  var h = 0, n = 0;
  Object.keys(src).sort().forEach(function (k) {
    if (!src[k]) return;
    var t = k + JSON.stringify(src[k].rows); n += t.length;
    for (var i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0;
  });
  return n + ':' + h;
}

function atualizarAbasDoSite() { return executa_(true); }   // menu: sempre refaz
function atualizarSeMudou() { return executa_(false); }     // gatilho: só refaz se algo mudou

function executa_(forcar) {
  var ss = SpreadsheetApp.getActive(), fuso = ss.getSpreadsheetTimeZone();
  var src = {}; ABAS_ORIGEM.forEach(function (n) { src[n] = lerAba_(ss, n); });
  ABAS_OPCIONAIS.forEach(function (n) { var a = lerAba_(ss, n, true); if (a) src[n] = a; });
  var sig = assinatura_(src), props = PropertiesService.getScriptProperties();
  if (!forcar && props.getProperty('ASSINATURA') === sig) { Logger.log('Sem mudanças desde a última atualização.'); return { saidas: null, invalidas: [] }; }
  var saidas = montaAbas_(src, fuso), resumo = [], invalidas = [];
  Object.keys(saidas).forEach(function (k) {
    var n = escreveAba_(ss, PREFIXO + k, saidas[k]); resumo.push(k + ': ' + n);
    var cab = saidas[k][0], iT = cab.indexOf('data_texto'), iL = cab.indexOf('linha_origem');
    saidas[k].slice(1).forEach(function (r) { if (iT >= 0 && r[iT]) invalidas.push(k + ' linha ' + r[iL] + ' (' + r[iT] + ')'); });
  });
  props.setProperty('ASSINATURA', sig);
  aviso_('Abas SITE_* atualizadas. ' + resumo.join(' | ') + (invalidas.length ? ' | DATAS INVÁLIDAS: ' + invalidas.slice(0, 12).join('; ') : ' | Nenhuma data inválida.'));
  return { saidas: saidas, invalidas: invalidas };
}
