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
 *  3. Menu "Site financeiro" > "Ativar atualização automática (a cada hora)".
 *  4. Publique cada aba SITE_* como CSV e cole os links em js/config.js do site (modo 'csv').
 */

var INICIO = '2026-01-01';          // o site ignora tudo antes desta data
var PREFIXO = 'SITE_';
var PALAVRAS_CURTAS = ['DE', 'DA', 'DO', 'DOS', 'DAS', 'E', 'LTDA', 'ME', 'EIRELI', 'EPP', 'MEI', 'SA', 'S.A.', 'S/A', '&', '-'];

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Site financeiro')
    .addItem('Atualizar abas do site', 'atualizarAbasDoSite')
    .addItem('Ativar atualização automática (a cada hora)', 'ativarAtualizacaoAutomatica')
    .addItem('Desativar atualização automática', 'desativarAtualizacaoAutomatica')
    .addToUi();
}

function ativarAtualizacaoAutomatica() {
  desativarAtualizacaoAutomatica();
  ScriptApp.newTrigger('atualizarAbasDoSite').timeBased().everyHours(1).create();
  aviso_('Atualização automática ativada: as abas SITE_* serão refeitas a cada hora.');
}
function desativarAtualizacaoAutomatica() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'atualizarAbasDoSite') ScriptApp.deleteTrigger(t); });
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

function detalhada_(tab, fuso) {
  var ix = indice_(tab.head), out = [['Mês', 'Data do pagamento', 'data_texto', 'Código', 'Cliente', 'Tipo', 'Valor', 'linha_origem']];
  tab.rows.forEach(function (r, k) {
    if (r.every(function (c) { return c === '' || c === null; })) return;
    var d = data_(pega_(r, ix, 'Data do pagamento'), fuso); if (!mantem_(d)) return;
    out.push([data_(pega_(r, ix, 'Mês'), fuso).iso, d.iso, d.texto, inteiro_(pega_(r, ix, 'Código')), mascara_(pega_(r, ix, 'Cliente')), String(pega_(r, ix, 'Tipo')).trim(), dinheiro_(pega_(r, ix, 'Valor')), k + 2]);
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
  saidas.AVISOS = avisos_(src, fuso);
  return saidas;
}

/* ---------------------------- acesso às Planilhas ---------------------------- */

var ABAS_ORIGEM = ['FINANCEIRO', 'RECEITA RECORRENTE', 'ASSINATURAS', 'TICKET MÉDIO', 'ARRECADAÇÃO DETALHADA', 'CANCELAMENTOS', 'INSTALAÇÕES', 'RETENÇÃO', 'DESCONTO', 'EQUIPAMENTOS', 'SPC'];

function lerAba_(ss, nome) {
  var sh = ss.getSheetByName(nome);
  if (!sh) throw new Error('Aba não encontrada: ' + nome);
  var v = sh.getDataRange().getValues();
  return { head: v[0].map(function (h) { return String(h); }), rows: v.slice(1) };
}

function escreveAba_(ss, nome, matriz) {
  var sh = ss.getSheetByName(nome) || ss.insertSheet(nome);
  sh.clearContents();
  var cols = matriz[0].length;
  // colunas de data e de texto ficam como texto simples, para a planilha não converter de volta em data
  var fmt = matriz[0].map(function (h) { var n = normaliza_(h); return (n === 'data' || n === 'mes' || n === 'datadopagamento' || n === 'ativacao' || n === 'datatexto') ? '@' : null; });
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

function atualizarAbasDoSite() {
  var ss = SpreadsheetApp.getActive(), fuso = ss.getSpreadsheetTimeZone();
  var src = {}; ABAS_ORIGEM.forEach(function (n) { src[n] = lerAba_(ss, n); });
  var saidas = montaAbas_(src, fuso), resumo = [], invalidas = [];
  Object.keys(saidas).forEach(function (k) {
    var n = escreveAba_(ss, PREFIXO + k, saidas[k]); resumo.push(k + ': ' + n);
    var cab = saidas[k][0], iT = cab.indexOf('data_texto'), iL = cab.indexOf('linha_origem');
    saidas[k].slice(1).forEach(function (r) { if (iT >= 0 && r[iT]) invalidas.push(k + ' linha ' + r[iL] + ' (' + r[iT] + ')'); });
  });
  aviso_('Abas SITE_* atualizadas. ' + resumo.join(' | ') + (invalidas.length ? ' | DATAS INVÁLIDAS: ' + invalidas.slice(0, 12).join('; ') : ' | Nenhuma data inválida.'));
  return { saidas: saidas, invalidas: invalidas };
}
