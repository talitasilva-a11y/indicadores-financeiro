/* Interface do painel — Indicadores financeiros (Agility Soluções) */
(function () {
  'use strict';
  const FM = window.FinModel, F = FM.F, C = window.Charts, PAL = C.PAL, cfg = window.SITE_CONFIG;
  const { build, analyze, diagnostico } = FM;
  let M = null, A = null, de = null, ate = null, redraw = [], R = null, raw = null;

  /* ---------- DOM helpers ---------- */
  function h(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    if (attrs) for (const k of Object.keys(attrs)) { if (k === 'class') e.className = attrs[k]; else if (k === 'text') e.textContent = attrs[k]; else if (attrs[k] != null) e.setAttribute(k, attrs[k]); }
    kids.flat().forEach((c) => { if (c == null || c === false) return; e.append(c.nodeType ? c : document.createTextNode(String(c))); });
    return e;
  }
  const $ = (s) => document.querySelector(s);
  const tagNodes = (tags) => (tags || []).map((t) => h('span', { class: 'tag ' + (t === 'SVA' ? 'tag-sva' : 'tag-grupo'), text: t }));
  const tagTxt = (tags) => (tags && tags.length ? ' [' + tags.join(', ') + ']' : '');
  const tone = (v, bom) => (v == null || v === 0 ? 'neu' : v * (bom || 1) > 0 ? 'bom' : 'ruim');
  const colCod = { h: 'Código', f: (r) => (r.cod != null ? r.cod : r.id != null ? r.id : r.k), cls: 'cod' };
  const colNome = (key) => ({ h: 'Cliente', f: (r) => r[key || 'nome'] || '-', p: (r) => (r[key || 'nome'] || '-') + tagTxt(r.tags), node: (r) => h('span', null, r[key || 'nome'] || '-', ' ', tagNodes(r.tags)) });

  /* ---------- registro do relatório (PDF) ---------- */
  function newReport() { R = { sections: [] }; }
  function startSection(id, title) { const s = { id, title, items: [] }; R.sections.push(s); return s; }

  function section(id, title, desc) {
    const sec = h('section', { class: 'sec', id }, h('h2', { text: title }), desc ? h('p', { class: 'sec-desc', text: desc }) : null);
    const rs = startSection(id, title);
    if (desc) rs.items.push({ type: 'text', text: desc, estilo: 'desc' });
    return { sec, rs };
  }
  function card(title, body, nota, cls) { return h('div', { class: 'card ' + (cls || '') }, title ? h('h3', { text: title }) : null, body, nota ? h('p', { class: 'nota', text: nota }) : null); }
  function chartCard(S, title, drawFn, o) {
    o = o || {};
    const box = h('div', { class: 'chart', style: `min-height:${o.H || 250}px` });
    const legend = o.legend ? h('div', { class: 'leg' }, o.legend.map(([n, c]) => h('span', { style: `--sw:${c}`, text: n }))) : null;
    const el = card(title, h('div', null, legend, box), o.nota, o.cls);
    redraw.push(() => drawFn(box)); S.rs.items.push({ type: 'chart', title, el: box, draw: drawFn, H: o.H || 250, legenda: o.legend || null, nota: o.nota });
    S.pending.push(() => drawFn(box));
    return el;
  }
  function tableCard(S, title, cols, rows, o) {
    o = o || {};
    const thead = h('thead', null, h('tr', null, cols.map((c) => h('th', { class: c.n ? 'n' : '' , text: c.h }))));
    const tb = h('tbody');
    if (!rows.length) tb.append(h('tr', null, h('td', { colspan: cols.length, class: 'vazio', text: o.vazio || 'Nenhum registro no período.' })));
    rows.forEach((r) => tb.append(h('tr', null, cols.map((c) => { const t = c.f(r); const cl = [c.n ? 'n' : '', c.tone ? 'tone-' + c.tone(r) : '', c.cls || ''].join(' ').trim(); return h('td', { class: cl }, c.node ? c.node(r) : (t == null ? '-' : t)); }))));
    const tabela = h('div', { class: 'tw' }, h('table', { class: 'tab' }, thead, tb));
    const body = rows.length > (o.max || 8) ? h('details', { class: 'tabdet' }, h('summary', { text: `Ver tabela (${rows.length} linhas)` }), tabela) : tabela;
    S.rs.items.push({ type: 'table', title, head: cols.map((c) => c.h), rows: rows.map((r) => cols.map((c) => { const t = c.p ? c.p(r) : c.f(r); return t == null ? '-' : String(t); })), align: cols.map((c) => (c.n ? 'right' : 'left')), nota: o.nota });
    return card(title, body, o.nota, o.cls);
  }
  function text(S, lines, title) {
    const ul = h('ul', { class: 'diag' }, lines.map((l) => h('li', { text: l })));
    S.rs.items.push({ type: 'bullets', title, lines });
    return card(title, ul);
  }
  function note(S, str) { S.rs.items.push({ type: 'text', text: str, estilo: 'nota' }); return h('p', { class: 'nota blk', text: str }); }

  /* KPIs em formato de painel: valor, variação e minigráfico mensal */
  function sparkSvg(arr) {
    if (!arr) return null; const ok = arr.filter((x) => x != null && isFinite(x)); if (ok.length < 2) return null;
    const lo = Math.min(...ok), hi = Math.max(...ok), W = 84, H = 26, p = 3, n = arr.length, ns = 'http://www.w3.org/2000/svg';
    const xs = (i) => p + (i * (W - 2 * p)) / Math.max(1, n - 1), ys = (v) => (hi === lo ? H / 2 : H - p - ((v - lo) / (hi - lo)) * (H - 2 * p));
    let d = ''; let last = null; arr.forEach((v, i) => { if (v == null || !isFinite(v)) return; d += (d ? 'L' : 'M') + xs(i).toFixed(1) + ' ' + ys(v).toFixed(1); last = [xs(i), ys(v)]; });
    const svg = document.createElementNS(ns, 'svg'); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('width', W); svg.setAttribute('height', H); svg.setAttribute('class', 'spark');
    const path = document.createElementNS(ns, 'path'); path.setAttribute('d', d); path.setAttribute('fill', 'none'); path.setAttribute('stroke', '#7063F0'); path.setAttribute('stroke-width', '2'); svg.append(path);
    if (last) { const c = document.createElementNS(ns, 'circle'); c.setAttribute('cx', last[0]); c.setAttribute('cy', last[1]); c.setAttribute('r', '2.6'); c.setAttribute('fill', '#FF7029'); svg.append(c); }
    return svg;
  }
  function kpiGrid(S, items, title) {
    const g = h('div', { class: 'kpis' });
    items.forEach((k) => g.append(h('div', { class: 'kpi' }, h('div', { class: 'kpi-l', text: k.l }), h('div', { class: 'kpi-main' }, h('div', { class: 'kpi-v', text: k.v }), sparkSvg(k.spark)), h('div', { class: 'kpi-s ' + (k.t || 'neu'), text: k.s || '' }))));
    S.rs.items.push({ type: 'kpis', title, items });
    return g;
  }
  const cmpTxt = () => (A.cmp ? (A.cmp.tipo === 'mes' ? `último mês vs ${A.cmp.rotulo}` : `vs ${A.cmp.rotulo}`) : '');
  function dRel(key, bom) { if (!A.cmp) return { s: '', t: 'neu' }; const a = A.ka[key], b = A.kb[key]; const d = FM.U.div(a - b, b); return { s: `${F.pctS(d)} ${cmpTxt()}`, t: tone(a - b, bom) }; }
  function dPP(key, bom) { if (!A.cmp) return { s: '', t: 'neu' }; const a = A.ka[key], b = A.kb[key]; return { s: `${F.pp(a - b)} ${cmpTxt()}`, t: tone(a - b, bom) }; }

  /* ---------- seções ---------- */
  function secResumo() {
    const S = section('resumo', 'Resumo do período', `${F.per(A.ms)} · ${A.n} ${A.n === 1 ? 'mês' : 'meses'}${A.cmp ? ' · comparação: ' + (A.cmp.tipo === 'mes' ? 'último mês contra o mês anterior' : 'período anterior (' + F.per(A.cmp.base) + ')') : ''}`); S.pending = [];
    const k = A.k, a = dRel('arr', 1), f = dRel('fat', 1), ini = dRel('inadIni', -1);
    const e = dPP('efic', 1), i = dPP('inadIniPct', -1), r = dPP('recupPct', 1), ab = dPP('inadAbPct', -1), g = dPP('grupoPct', 1), p = dPP('pfPct', 1), pj = dPP('pjPct', 1), s = dPP('svaPct', 1), ch = dPP('churn', -1);
    const ca = dRel('cancel', -1), ins = dRel('inst', 1), j = (...x) => x.filter(Boolean).join(' · ');
    const itensK = [
      { l: 'Arrecadação (extrato)', v: F.brl(k.arr), s: j(`Média mensal ${F.brl(k.media)}`, a.s), t: a.t }, { l: 'Faturamento', v: F.brl(k.fat), s: j(`Média mensal ${F.brl(k.fat / A.n)}`, f.s), t: f.t },
      { l: 'Inadimplência inicial', v: F.brl(k.inadIni), s: j(`Média mensal ${F.brl(k.inadIni / A.n)}`, `${F.pct(k.inadIniPct)} do faturamento`, ini.s), t: ini.t },
      { l: 'Arrecadado / faturado', v: F.pct(k.efic), s: e.s, t: e.t },
      { l: 'Recuperado depois', v: F.brl(k.recup), s: j(`${F.pct(k.recupPct)} da inad. inicial`, r.s), t: r.t },
      { l: 'Inadimplência em aberto', v: F.brl(k.inadAb), s: j(`${F.pct(k.inadAbPct)} do faturamento`, ab.s), t: ab.t },
      { l: 'PJ (todos os clientes)', v: F.pct(k.pjPct), s: j(F.brl(k.pj), pj.s), t: pj.t }, { l: 'Pessoa física', v: F.pct(k.pfPct), s: j(F.brl(k.pf), p.s), t: p.t },
      { l: 'Grupo Brisanet', v: F.pct(k.grupoPct), s: j(`${F.pct(k.grupoPctPj)} dos PJ`, g.s), t: g.t }, { l: 'SVA (Rosa Master)', v: F.pct2(k.svaPct), s: j(F.brl(k.sva), s.s), t: s.t },
      { l: 'Cancelamentos', v: F.n(k.cancel), s: j('cada linha da aba é um equipamento', ca.s), t: ca.t }, { l: 'Instalações', v: F.n(k.inst), s: ins.s, t: ins.t },
      { l: 'Churn médio mensal', v: F.pct2(k.churn), s: ch.s, t: ch.t },
      { l: 'Contingentes cancelados (clientes)', v: F.n(A.cont.clientes), s: `${F.n(A.cont.episodios)} cancelamentos · ${F.n(A.cont.estoqueFim == null ? 0 : A.cont.estoqueFim)} em carteira no fim do período` },
    ];
    const SP = { 'Arrecadação (extrato)': 'arr', Faturamento: 'fat', 'Inadimplência inicial': 'inadIni', 'Arrecadado / faturado': 'efic', 'Recuperado depois': 'recup', 'Inadimplência em aberto': 'inadAb', 'PJ (todos os clientes)': 'pjPct', 'Pessoa física': 'pfPct', 'Grupo Brisanet': 'grupoPct', 'SVA (Rosa Master)': 'svaPct', Cancelamentos: 'cancel', Instalações: 'inst', 'Churn médio mensal': 'churn' };
    itensK.forEach((k) => { if (SP[k.l]) k.spark = A.serie.map((x) => x[SP[k.l]]); else if (k.l.startsWith('Contingentes')) k.spark = A.contSerie.map((c) => c.episodios); });
    S.sec.append(kpiGrid(S, itensK));
    if (A.cmp && A.cmp.aviso) S.sec.append(note(S, A.cmp.aviso));
    S.sec.append(h('div', { class: 'grid2' }, text(S, diagnostico(M, A), 'Por que a arrecadação variou'), text(S, A.atencao.length ? A.atencao.map((x) => `${x.nivel === 'alto' ? 'Alto' : x.nivel === 'médio' ? 'Médio' : 'Baixo'}: ${x.texto}`) : ['Nenhum ponto de atenção automático para o período.'], 'Pontos de atenção')));
    return S;
  }

  function secAnual() {
    const S = section('anual', 'Visão anual', 'Valores oficiais da aba FINANCEIRO, mês a mês.'); S.pending = [];
    const rows = A.serie.map((s) => ({ ...s, x: s.m }));
    const g = h('div', { class: 'grid2' });
    g.append(chartCard(S, 'Faturamento x arrecadação', (el) => C.line(el, { rows, series: [{ key: 'fat', label: 'Faturamento', color: PAL.laranja }, { key: 'arr', label: 'Arrecadação', color: PAL.violeta }], fmt: F.brlC, fmtTip: F.brl, label: 'Faturamento e arrecadação por mês' }), { legend: [['Faturamento', PAL.laranja], ['Arrecadação', PAL.violeta]] }));
    g.append(chartCard(S, 'Composição da arrecadação', (el) => C.bars(el, { rows, stacked: true, series: [{ key: 'pf', label: 'Pessoa física', color: PAL.violeta }, { key: 'outrosPj', label: 'PJ demais', color: PAL.violetaClaro }, { key: 'grupo', label: 'Grupo Brisanet', color: PAL.laranja }], fmt: F.brlC, fmtTip: F.brl, label: 'Arrecadação por segmento e mês' }), { legend: [['Pessoa física', PAL.violeta], ['PJ demais', PAL.violetaClaro], ['Grupo Brisanet', PAL.laranja]], nota: 'Só identifica o peso de cada grupo; a arrecadação total não é desmembrada.' }));
    g.append(chartCard(S, 'Inadimplência inicial: recuperada x em aberto', (el) => C.bars(el, { rows, stacked: true, series: [{ key: 'recup', label: 'Recuperado depois', color: PAL.violeta }, { key: 'inadAb', label: 'Em aberto', color: PAL.laranja }], fmt: F.brlC, fmtTip: F.brl, label: 'Inadimplência inicial dividida em recuperado e em aberto' }), { legend: [['Recuperado depois', PAL.violeta], ['Em aberto', PAL.laranja]] }));
    g.append(chartCard(S, 'Arrecadado sobre faturado', (el) => C.line(el, { rows, series: [{ key: 'efic', label: 'Arrecadado / faturado', color: PAL.violeta }], fmt: (v) => F.pct(v), fmtTip: F.pct, label: 'Percentual arrecadado sobre faturado por mês' })));
    g.append(chartCard(S, 'Arrecadação acumulada no ano', (el) => C.line(el, { rows, zero: true, series: [{ key: 'acum', label: 'Acumulado', color: PAL.grafite }], fmt: F.brlC, fmtTip: F.brl, label: 'Arrecadação acumulada' })));
    g.append(chartCard(S, 'Boleto x cartão', (el) => C.bars(el, { rows, stacked: true, series: [{ key: 'boleto', label: 'Boleto', color: PAL.violeta }, { key: 'cartao', label: 'Cartão', color: PAL.laranja }], fmt: F.brlC, fmtTip: F.brl, label: 'Arrecadação por boleto e cartão' }), { legend: [['Boleto', PAL.violeta], ['Cartão', PAL.laranja]] }));
    S.sec.append(g);
    S.sec.append(tableCard(S, 'Composição da arrecadação e forma de pagamento, mês a mês', [
      { h: 'Mês', f: (r) => F.mes(r.m) }, { h: 'Pessoa física', n: 1, f: (r) => F.brl(r.pf) }, { h: 'PJ demais', n: 1, f: (r) => F.brl(r.outrosPj) }, { h: 'Grupo Brisanet', n: 1, f: (r) => F.brl(r.grupo) }, { h: 'Total', n: 1, f: (r) => F.brl(r.arr) }, { h: 'Boleto', n: 1, f: (r) => F.brl(r.boleto) }, { h: 'Cartão', n: 1, f: (r) => F.brl(r.cartao) },
    ], A.serie, { nota: 'Valores de todos os segmentos dos gráficos acima, inclusive os que não cabem escritos dentro das barras.' }));
    S.sec.append(tableCard(S, 'Resumo mês a mês', [
      { h: 'Mês', f: (r) => F.mes(r.m) }, { h: 'Faturamento', n: 1, f: (r) => F.brl(r.fat) }, { h: 'Arrecadação', n: 1, f: (r) => F.brl(r.arr) },
      { h: 'Var. vs mês anterior', n: 1, f: (r) => { const i = A.serie.indexOf(r); const prev = i > 0 ? A.serie[i - 1].arr : (M.fin[FM.U.addM(r.m, -1)] || {}).arr; return prev ? F.pctS((r.arr - prev) / prev) : '-'; }, tone: (r) => { const i = A.serie.indexOf(r); const prev = i > 0 ? A.serie[i - 1].arr : (M.fin[FM.U.addM(r.m, -1)] || {}).arr; return prev ? tone(r.arr - prev, 1) : 'neu'; } },
      { h: 'Inad. inicial', n: 1, f: (r) => F.brl(r.inadIni) }, { h: 'Recuperado', n: 1, f: (r) => F.brl(r.recup) }, { h: 'Em aberto', n: 1, f: (r) => F.brl(r.inadAb) }, { h: 'Arrec./fat.', n: 1, f: (r) => F.pct(r.efic) },
    ], A.serie));
    S.sec.append(tableCard(S, 'Trimestres', [{ h: 'Trimestre', f: (r) => r.q }, { h: 'Meses', n: 1, f: (r) => r.meses }, { h: 'Faturamento', n: 1, f: (r) => F.brl(r.fat) }, { h: 'Arrecadação', n: 1, f: (r) => F.brl(r.arr) }, { h: 'Média mensal', n: 1, f: (r) => F.brl(r.media) }, { h: 'Arrec./fat.', n: 1, f: (r) => F.pct(r.efic) }, { h: 'Grupo Brisanet', n: 1, f: (r) => F.pct(r.grupoPct) }], A.trimestres, { nota: 'Trimestres com menos de 3 meses de dados mostram só os meses disponíveis.' }));
    return S;
  }

  function secParticipacao() {
    const S = section('participacao', 'Grupo Brisanet, SVA e pessoa física', 'Percentuais calculados sobre o total da aba FINANCEIRO. Grupo Brisanet = Brisanet, S&L e 4J. SVA = Rosa Master.'); S.pending = [];
    const rows = A.serie.map((s) => ({ ...s, x: s.m }));
    const g = h('div', { class: 'grid2' });
    g.append(chartCard(S, 'Participação na arrecadação total', (el) => C.line(el, { rows, zero: true, series: [{ key: 'grupoPct', label: 'Grupo Brisanet', color: PAL.laranja }, { key: 'pfPct', label: 'Pessoa física', color: PAL.violeta }, { key: 'svaPct', label: 'SVA', color: PAL.grafite }], fmt: (v) => F.pct(v), fmtTip: F.pct2, label: 'Participação de Grupo Brisanet, pessoa física e SVA' }), { legend: [['Grupo Brisanet', PAL.laranja], ['Pessoa física', PAL.violeta], ['SVA', PAL.grafite]] }));
    g.append(chartCard(S, 'Grupo Brisanet sobre todos os PJ', (el) => C.line(el, { rows, zero: true, series: [{ key: 'grupoPctPj', label: 'Grupo Brisanet / PJ', color: PAL.laranja }], fmt: (v) => F.pct(v), fmtTip: F.pct, label: 'Grupo Brisanet como percentual dos PJ' })));
    S.sec.append(g);
    S.sec.append(tableCard(S, 'Pessoa física e PJ, mês a mês', [
      { h: 'Mês', f: (r) => F.mes(r.m) }, { h: 'Arrecadação total', n: 1, f: (r) => F.brl(r.arr) },
      { h: 'PF', n: 1, f: (r) => F.brl(r.pf) }, { h: 'PF % total', n: 1, f: (r) => F.pct(r.pfPct) }, { h: 'PJ', n: 1, f: (r) => F.brl(r.pj) }, { h: 'PJ % total', n: 1, f: (r) => F.pct(r.pjPct) },
      { h: 'PF ÷ PJ', n: 1, f: (r) => F.pct(r.pfSobrePj) },
    ], A.serie, { nota: 'PF ÷ PJ: quanto a pessoa física arrecada para cada R$ 1,00 de PJ.' }));
    S.sec.append(tableCard(S, 'Grupo Brisanet e SVA, mês a mês', [
      { h: 'Mês', f: (r) => F.mes(r.m) }, { h: 'Arrecadação total', n: 1, f: (r) => F.brl(r.arr) },
      { h: 'Grupo Brisanet', n: 1, f: (r) => F.brl(r.grupo) }, { h: 'Grupo % total', n: 1, f: (r) => F.pct(r.grupoPct) }, { h: 'Grupo % PJ', n: 1, f: (r) => F.pct(r.grupoPctPj) },
      { h: 'SVA', n: 1, f: (r) => F.brl(r.sva) }, { h: 'SVA % total', n: 1, f: (r) => F.pct2(r.svaPct) },
    ], A.serie, { nota: 'O valor do SVA vem da aba ARRECADAÇÃO DETALHADA (código 17123); o percentual usa o total da aba FINANCEIRO.' }));
    return S;
  }

  function secPJ() {
    const S = section('pj', 'Clientes PJ', 'Quem pagou, quem parou, quem pagou a mais e o que pode cair no mês seguinte. Fonte: ARRECADAÇÃO DETALHADA.'); S.pending = [];
    const b = A.pjBridge, nm = (r) => r.nome;
    const nameNode = (r) => h('span', null, r.nome, ' ', tagNodes(r.tags));
    const cols = (lab, hab) => [colCod, colNome()].concat(hab ? [{ h: 'Dia habitual de pagamento', n: 1, f: (r) => (r.hab == null ? '-' : F.n1(r.hab)) }] : []).concat([{ h: lab.base, n: 1, f: (r) => F.brl(r.base) }, { h: lab.atual, n: 1, f: (r) => F.brl(r.atual) }, { h: 'Variação', n: 1, f: (r) => F.brlS(r.delta), tone: (r) => tone(r.delta, 1) }]);
    if (b) {
      const lab = { base: F.per(A.cmp.base), atual: F.per(A.cmp.atual) };
      S.sec.append(h('div', { class: 'grid2' },
        chartCard(S, 'Ponte da arrecadação PJ', (el) => C.waterfall(el, { steps: [{ label: lab.base, value: b.total.base, total: true }, { label: 'Pararam de pagar', value: b.total.parou }, { label: 'Pagaram menos', value: b.total.menos }, { label: 'Pagaram mais', value: b.total.mais }, { label: 'Novos pagantes', value: b.total.novo }, { label: lab.atual, value: b.total.atual, total: true }], label: 'Ponte da arrecadação PJ entre os períodos' }), { nota: 'O eixo não começa em zero para as variações aparecerem. Parte de quem aparece como "parou" pode ter pago só depois do fim do período.' }),
        tableCard(S, 'Resumo da ponte', [{ h: 'Situação', f: (r) => r.s }, { h: 'Clientes', n: 1, f: (r) => F.n(r.n) }, { h: 'Impacto', n: 1, f: (r) => F.brlS(r.v), tone: (r) => tone(r.v, 1) }], [
          { s: 'Pararam de pagar', n: b.parou.length, v: b.total.parou }, { s: 'Pagaram menos', n: b.menos.length, v: b.total.menos }, { s: 'Pagaram mais', n: b.mais.length, v: b.total.mais }, { s: 'Novos pagantes', n: b.novo.length, v: b.total.novo }, { s: 'Total', n: b.parou.length + b.menos.length + b.mais.length + b.novo.length, v: b.total.delta }]),
      ));
      S.sec.append(h('div', { class: 'grid2' },
        tableCard(S, 'Pagaram no período anterior e deixaram de pagar', [colCod, colNome(),
          { h: 'Costuma pagar', f: (r) => (r.hab == null ? '-' : `por volta do dia ${Math.round(r.hab)} (entre ${Math.round(r.diaMin)} e ${Math.round(r.diaMax)})`) },
          { h: 'Último pagamento', f: (r) => F.data(r.ultimo) }, { h: 'Deixou de entrar', n: 1, f: (r) => F.brl(-r.delta), tone: () => 'ruim' }, { h: 'Situação', f: (r) => r.sit || '-' }], b.parou.slice(0, 15), { nota: (b.parou.length > 15 ? `Mostrando 15 de ${b.parou.length} clientes. ` : '') + 'Costuma pagar = dia do mês em que o cliente pagou nos meses anteriores (média dos dias, com o menor e o maior). Situação compara com os meses seguintes da base.' }),
        tableCard(S, 'Pagaram menos', cols(lab), b.menos.slice(0, 15)),
        tableCard(S, 'Pagaram mais', cols(lab), b.mais.slice(0, 15)),
        tableCard(S, 'Novos pagantes (não pagaram no período anterior)', cols(lab), b.novo.slice(0, 15)),
      ));
    } else S.sec.append(note(S, 'Escolha um período com pelo menos 2 meses (ou um mês que tenha mês anterior) para ver a ponte e as listas de quem parou ou pagou a mais.'));
    const cel = (o) => (o.n ? `${F.n(o.n)} · ${F.brl(-o.v)}` : '-');
    S.sec.append(tableCard(S, 'Quem deixou de pagar de um mês para o outro', [
      { h: 'Transição', f: (r) => `${F.mesC(r.de)} para ${F.mesC(r.para)}` }, { h: 'Deixaram de pagar', f: (r) => cel({ n: r.b.parou.length, v: r.b.total.parou }) },
      { h: 'Voltaram a pagar depois', f: (r) => cel(r.voltaram) }, { h: 'Pararam de vez', f: (r) => cel(r.deVez) }, { h: 'Ainda sem pagar no último mês', f: (r) => cel(r.aguardando) },
    ], A.pjTrans, { nota: 'Cada célula mostra a quantidade de clientes e o valor que pagavam no mês anterior. "Pararam de vez": não pagaram em nenhum mês seguinte da base. "Ainda sem pagar no último mês": podem pagar no mês seguinte, ainda fora da base.' }));
    S.sec.append(tableCard(S, 'Resultado do PJ de um mês para o outro', [
      { h: 'Transição', f: (r) => `${F.mesC(r.de)} para ${F.mesC(r.para)}` }, { h: 'Deixaram de pagar', n: 1, f: (r) => F.brlS(r.b.total.parou), tone: (r) => tone(r.b.total.parou, 1) },
      { h: 'Começaram ou voltaram a pagar', n: 1, f: (r) => F.brlS(r.b.total.novo), tone: (r) => tone(r.b.total.novo, 1) }, { h: 'Pagaram mais', n: 1, f: (r) => F.brlS(r.b.total.mais), tone: (r) => tone(r.b.total.mais, 1) },
      { h: 'Pagaram menos', n: 1, f: (r) => F.brlS(r.b.total.menos), tone: (r) => tone(r.b.total.menos, 1) }, { h: '= Variação do PJ', n: 1, f: (r) => F.brlS(r.b.total.delta), tone: (r) => tone(r.b.total.delta, 1) },
    ], A.pjTrans, { nota: 'A soma das quatro colunas do meio é a variação da arrecadação PJ de um mês para o outro (pela data de pagamento).' }));
    S.sec.append(tableCard(S, 'Pagamentos acima do padrão do próprio cliente', [
      colCod, colNome(), { h: 'Mês', f: (r) => F.mes(r.m) }, { h: 'Pagou', n: 1, f: (r) => F.brl(r.valor) }, { h: 'Média nos outros meses', n: 1, f: (r) => F.brl(r.media) }, { h: 'Acima da média', n: 1, f: (r) => F.brlS(r.excesso), tone: () => 'neu' },
    ], A.atipicos.slice(0, 15), { vazio: 'Nenhum pagamento PJ ficou 50% acima da média do cliente (com diferença mínima de R$ 500).', nota: 'Critério: pagamento mensal maior que 1,5 vez a média dos outros meses do cliente, com diferença de pelo menos R$ 500. Pode ser fatura acumulada ou cobrança extra.' }));
    S.sec.append(tableCard(S, 'Mudança no dia habitual de pagamento (PJ)', [
      colCod, colNome(), { h: 'Mês', f: (r) => F.mes(r.m) }, { h: 'Dia habitual (média)', n: 1, f: (r) => F.n1(r.hab) }, { h: 'Dia em que pagou', n: 1, f: (r) => F.n1(r.dia) }, { h: 'Diferença (dias)', n: 1, f: (r) => F.nS(Math.round(r.dif)), tone: () => 'neu' }, { h: 'Valor', n: 1, f: (r) => F.brl(r.valor) },
    ], A.mudaDia.slice(0, 20), { vazio: 'Nenhum cliente PJ mudou o dia habitual de pagamento em 7 dias ou mais.', nota: 'Dia habitual = média do dia do mês em que o cliente pagou nos outros meses (clientes com pelo menos 3 meses de pagamento). Quem antecipa ou atrasa pode parecer que "parou" ou "pagou a mais" na virada do mês.' }));
    // fim de mês
    S.sec.append(h('div', { class: 'grid2' },
      tableCard(S, 'PJ que pagaram no fim do mês e podem entrar no mês seguinte', [{ h: 'Pagos em', f: (r) => F.mes(r.m) }, { h: 'Clientes', n: 1, f: (r) => F.n(r.clientes) }, { h: 'Valor', n: 1, f: (r) => F.brl(r.v) }, { h: 'Deve entrar em', f: (r) => (r.v ? F.mes(r.entra) : '-') }], A.fimMesResumo, { nota: 'O crédito no extrato cai no próximo dia útil (fins de semana e feriados, inclusive os do Ceará, empurram). O total do mês não é alterado: os clientes só são destacados.' }),
      chartCard(S, 'Valor PJ que pode entrar no mês seguinte', (el) => C.bars(el, { rows: A.fimMesResumo.map((r) => ({ ...r, x: r.m })), series: [{ key: 'v', label: 'Valor', color: PAL.laranja }], fmt: F.brlC, fmtTip: F.brl, label: 'Valor pago por PJ no fim do mês que entra no mês seguinte' }), { H: 220 }),
    ));
    S.sec.append(tableCard(S, 'Clientes PJ de fim de mês no período', [{ h: 'Data do pagamento', f: (r) => F.data(r.d) }, colCod, colNome(), { h: 'Valor', n: 1, f: (r) => F.brl(r.v) }, { h: 'Entra no extrato em', f: (r) => F.data(r.extrato) }],
      A.fimMes.slice().sort((a, b) => b.v - a.v).slice(0, 40), { nota: A.fimMes.length > 40 ? `Mostrando os 40 maiores de ${A.fimMes.length} pagamentos.` : '' }));
    // concentração
    S.sec.append(h('div', { class: 'grid2' },
      chartCard(S, 'Maiores clientes PJ no período', (el) => C.hbar(el, { rows: A.top.slice(0, 10).map((c) => ({ label: c.nome, value: c.v, color: c.tags.includes('SVA') ? PAL.grafite : c.tags.length ? PAL.laranja : PAL.violeta, extra: [['Valor', F.brl(c.v)], ['% da arrecadação', F.pct(c.pct)], ['Meses pagando', String(c.meses)]].concat(c.tags.length ? [['Identificação', c.tags.join(', ')]] : []) })), fmt: F.brl, label: 'Dez maiores clientes PJ' }), { H: 260, nota: 'Laranja: Grupo Brisanet. Grafite: SVA.' }),
      tableCard(S, 'Concentração', [colCod, colNome(), { h: 'Valor', n: 1, f: (r) => F.brl(r.v) }, { h: '% da arrecadação', n: 1, f: (r) => F.pct(r.pct) }], A.top.slice(0, 10), { nota: `${F.n(A.nPjPagantes)} clientes PJ pagaram no período. Os 3 maiores somam ${F.pct(A.top3)} e os 10 maiores ${F.pct(A.top10)} da arrecadação.` }),
    ));
    return S;
  }

  function secPF() {
    const S = section('pf', 'Pessoa física', 'Volume de pagantes e valor médio por pagamento. Fonte: ARRECADAÇÃO DETALHADA.'); S.pending = [];
    const rows = A.serie.map((s) => ({ ...s, x: s.m }));
    S.sec.append(h('div', { class: 'grid2' },
      chartCard(S, 'Clientes PF que pagaram', (el) => C.bars(el, { rows, series: [{ key: 'pagantesPF', label: 'Pagantes PF', color: PAL.violeta }], fmt: F.n, label: 'Clientes pessoa física que pagaram por mês' }), { nota: 'Clientes distintos com pagamento acima de R$ 0,00 no mês.' }),
      chartCard(S, 'Valor médio por pagamento PF', (el) => C.line(el, { rows, series: [{ key: 'ticketPagPF', label: 'Média por pagamento', color: PAL.laranja }], fmt: (v) => 'R$ ' + Math.round(v), fmtTip: F.brl2, label: 'Valor médio por pagamento PF' })),
    ));
    S.sec.append(tableCard(S, 'Pessoa física mês a mês', [{ h: 'Mês', f: (r) => F.mes(r.m) }, { h: 'Arrecadação PF (oficial)', n: 1, f: (r) => F.brl(r.pf) }, { h: 'Pagantes', n: 1, f: (r) => F.n(r.pagantesPF) }, { h: 'Pagamentos', n: 1, f: (r) => F.n(r.pagamentosPF) }, { h: 'Média por pagamento', n: 1, f: (r) => F.brl2(r.ticketPagPF) }, { h: 'Em aberto PF', n: 1, f: (r) => F.brl(r.inadPf) }, { h: 'Instalações PF', n: 1, f: (r) => F.n(r.instPf) }, { h: 'Cancelamentos PF', n: 1, f: (r) => F.n(r.cancelPf) }], A.serie, { nota: 'Quando os pagantes caem e a média por pagamento fica estável, a queda da arrecadação PF vem de volume (menos clientes), não de preço.' }));
    return S;
  }

  function secContingentes() {
    const S = section('contingentes', 'Contingentes: perda de arrecadação', 'Contingente é o cliente com 3 mensalidades em atraso que será cancelado por inadimplência. A perda conta o período de inadimplência, do mês seguinte ao último pagamento até o mês do cancelamento. Depois do cancelamento, o cliente pode pagar a dívida ou reativar e voltar a pagar.'); S.pending = [];
    const c = A.cont, rows = A.contSerie.map((s) => ({ ...s, x: s.m }));
    S.sec.append(kpiGrid(S, [
      { l: 'Contingentes cancelados no período', v: F.n(c.clientes), s: `${F.n(c.episodios)} cancelamentos · ${F.n(c.placas)} placas` },
      { l: 'Mensalidades que deixaram de entrar', v: F.brl(c.naoEntrouPeriodo), s: 'soma dos meses em atraso, até o cancelamento' },
      { l: 'Dívida estimada até o cancelamento', v: F.brl(c.atraso), s: `mensalidade × meses em atraso (média ${F.n1(c.mediaMesesAtraso)} meses)` },
      { l: 'Paga ou recuperada depois', v: F.brl(c.recup), s: `${F.n(c.nPagou)} pagaram a dívida · ${F.n(c.nReativou)} reativaram`, t: 'bom' },
      { l: 'Sem recuperação', v: F.brl(c.semRecup), s: `${F.n(c.nSem)} cancelamentos sem pagamento depois`, t: c.semRecup > 0 ? 'ruim' : 'bom' },
      { l: 'Reativaram e voltaram a pagar', v: F.n(c.nReativou), s: `${F.brl(c.reativMens)} de mensalidade por mês`, t: 'bom' },
      { l: 'Contingentes em carteira no fim do período', v: c.estoqueFim == null ? '-' : F.n(c.estoqueFim), s: 'ainda a cancelar (aba ASSINATURAS)' },
    ]));
    S.sec.append(h('div', { class: 'grid2' },
      chartCard(S, 'Mensalidades que deixaram de entrar por mês (clientes em atraso)', (el) => C.bars(el, { rows, series: [{ key: 'naoEntrou', label: 'Mensalidades em atraso', color: PAL.laranja }], fmt: F.brlC, fmtTip: F.brl, label: 'Mensalidades que deixaram de entrar por mês' }), { nota: 'Soma das mensalidades dos clientes que, naquele mês, já estavam sem pagar e ainda não tinham sido cancelados.' }),
      chartCard(S, 'Acumulado desde janeiro', (el) => C.line(el, { rows, zero: true, series: [{ key: 'acumulado', label: 'Acumulado', color: PAL.laranja }], fmt: F.brlC, fmtTip: F.brl, label: 'Acumulado das mensalidades que deixaram de entrar' })),
      chartCard(S, 'Dívida dos cancelamentos do mês: paga x sem recuperação', (el) => C.bars(el, { rows, stacked: true, series: [{ key: 'recup', label: 'Paga ou recuperada', color: PAL.violeta }, { key: 'semRecup', label: 'Sem recuperação', color: PAL.laranja }], fmt: F.brlC, fmtTip: F.brl, label: 'Dívida paga e sem recuperação por mês de cancelamento' }), { legend: [['Paga ou recuperada', PAL.violeta], ['Sem recuperação', PAL.laranja]] }),
      chartCard(S, 'Contingentes em carteira no fim do mês', (el) => C.bars(el, { rows, series: [{ key: 'estoque', label: 'Em carteira no fim do mês', color: PAL.laranja }], fmt: F.n, label: 'Contingentes em carteira no fim de cada mês' }), { nota: 'Quantidade informada na aba ASSINATURAS: quem já é contingente e ainda não foi cancelado.' }),
      chartCard(S, 'Clientes em atraso x cancelamentos no mês', (el) => C.bars(el, { rows, series: [{ key: 'emAtraso', label: 'Clientes em atraso no mês', color: PAL.violeta }, { key: 'episodios', label: 'Cancelamentos no mês', color: PAL.laranja }], fmt: F.n, label: 'Clientes em atraso e cancelamentos por mês' }), { legend: [['Clientes em atraso no mês', PAL.violeta], ['Cancelamentos no mês', PAL.laranja]] }),
    ));
    S.sec.append(tableCard(S, 'Cancelamentos por contingência, mês a mês', [
      { h: 'Mês', f: (r) => F.mes(r.m) }, { h: 'Cancelamentos', n: 1, f: (r) => F.n(r.episodios) }, { h: 'Clientes', n: 1, f: (r) => F.n(r.clientes) }, { h: 'Mensalidade', n: 1, f: (r) => F.brl(r.mens) }, { h: 'Dívida estimada', n: 1, f: (r) => F.brl(r.atraso) }, { h: 'Paga ou recuperada', n: 1, f: (r) => F.brl(r.recup) }, { h: 'Sem recuperação', n: 1, f: (r) => F.brl(r.semRecup) }, { h: 'Reativaram', n: 1, f: (r) => F.n(r.reativaram) }, { h: 'Mensalidade reativada', n: 1, f: (r) => F.brl(r.reativMens) },
    ], A.contSerie));
    S.sec.append(tableCard(S, 'Clientes em atraso e valor que deixou de entrar', [
      { h: 'Mês', f: (r) => F.mes(r.m) }, { h: 'Clientes em atraso', n: 1, f: (r) => F.n(r.emAtraso) }, { h: 'Deixou de entrar no mês', n: 1, f: (r) => F.brl(r.naoEntrou) }, { h: 'Acumulado desde jan', n: 1, f: (r) => F.brl(r.acumulado) }, { h: 'Contingentes em carteira (fim do mês)', n: 1, f: (r) => F.n(r.estoque) },
    ], A.contSerie));
    S.sec.append(tableCard(S, 'O que aconteceu depois do cancelamento', [{ h: 'Situação', f: (r) => r.s }, { h: 'Cancelamentos', n: 1, f: (r) => F.n(r.n) }, { h: 'Dívida estimada', n: 1, f: (r) => F.brl(r.div) }, { h: 'Paga ou recuperada', n: 1, f: (r) => F.brl(r.rec) }],
      [{ s: 'Pagaram a dívida (pagaram em 1 mês)', n: c.nPagou, div: c.dividaPagou, rec: c.recupPagou }, { s: 'Reativaram (pagaram em 2 ou mais meses)', n: c.nReativou, div: c.dividaReativou, rec: c.recupReativou }, { s: 'Sem pagamento depois', n: c.nSem, div: c.dividaSem, rec: 0 }],
      { nota: `Reativaram: voltaram ${F.brl(c.reativMens)} de mensalidade por mês. O valor pago é limitado à dívida de cada cancelamento; o que passa disso é pagamento normal de mensalidade.` }));
    S.sec.append(h('div', { class: 'grid2' },
      chartCard(S, 'Cidades com mais contingentes', (el) => C.hbar(el, { rows: c.cidades.map((x) => ({ label: x.k, value: x.n, extra: [['Cancelamentos', F.n(x.n)], ['Mensalidade', F.brl(x.v)]] })), fmt: F.n, label: 'Cidades com mais contingentes', color: PAL.laranja }), { H: 260 }),
      tableCard(S, 'Planos dos contingentes', [{ h: 'Plano', f: (r) => r.k }, { h: 'Cancelamentos', n: 1, f: (r) => F.n(r.n) }, { h: 'Mensalidade', n: 1, f: (r) => F.brl(r.v) }, { h: 'Mensalidade média', n: 1, f: (r) => F.brl(r.v / r.n) }], c.planos.slice(0, 8)),
    ));
    S.sec.append(tableCard(S, 'Maiores valores sem recuperação', [
      { h: 'Código', f: (r) => r.id, cls: 'cod' }, { h: 'Cliente', f: (r) => r.nome || r.tipo }, { h: 'Cancelado em', f: (r) => F.data(r.d) }, { h: 'Parou de pagar em', f: (r) => F.mes(r.stopReal) + (r.antesInicio ? ' (antes do site)' : '') }, { h: 'Meses em atraso', n: 1, f: (r) => F.n(r.mesesAtraso) }, { h: 'Depois do cancelamento', f: (r) => r.situacao },
      { h: 'Mensalidade', n: 1, f: (r) => F.brl(r.mens) }, { h: 'Dívida', n: 1, f: (r) => F.brl(r.atraso) }, { h: 'Paga', n: 1, f: (r) => F.brl(r.recup) }, { h: 'Sem recuperação', n: 1, f: (r) => F.brl(r.semRecup) },
    ], A.contLista));
    const prem = [
      'Cada cancelamento do cliente é um episódio: ele pode pagar, reativar, virar contingente e cancelar de novo. Cancelamentos do mesmo cliente com menos de 30 dias entre si contam como um só episódio.',
      `Mensalidade = valor das linhas contingentes na aba CANCELAMENTOS. Dívida estimada = mensalidade × meses em atraso (do mês seguinte ao último pagamento até o mês do cancelamento). Pagou a dívida = pagou em um único mês depois do cancelamento; reativou = voltou a pagar em 2 ou mais meses.`,
      `${F.n(c.deRegistro)} cancelamentos têm a data em que o cliente parou de pagar tirada dos pagamentos. Para ${F.n(c.estimado)} não há pagamento anterior ao cancelamento na base, e o período foi estimado em ${M.nAtraso} mensalidades (mês do cancelamento e os ${M.nAtraso - 1} anteriores)${c.semPag ? `; ${F.n(c.semPag)} deles não têm nenhum pagamento em 2026` : ''}.`,
      c.mediaMesesDesdeUltimo != null ? `Entre o último pagamento e o cancelamento passam em média ${F.n1(c.mediaMesesDesdeUltimo)} meses.` : null,
      c.antesInicio ? `${F.n(c.antesInicio)} cancelamentos começaram a atrasar antes de janeiro: a dívida considera o período completo, mas os gráficos mensais só mostram a partir de janeiro.` : null,
      A.spc.temFlag ? `Cruzamento com o SPC (por nome): ${F.n(A.spc.incContingente)} das ${F.n(A.spc.inc.length)} inclusões do período são de clientes contingentes (${F.brl(A.spc.incContingenteV)}).` : null,
      A.equipN ? `Equipamentos perdidos: ${F.n(A.equipN)} aparelhos no período, ${F.n(A.equipContingente)} de clientes contingentes.` : null,
    ].filter(Boolean);
    S.sec.append(text(S, prem, 'Como o cálculo foi feito'));
    return S;
  }

  function secCarteira() {
    const S = section('carteira', 'Carteira: instalações, cancelamentos e churn', 'Cruzamento entre o que entra e o que sai da base. Fontes: INSTALAÇÕES, CANCELAMENTOS, RETENÇÃO, ASSINATURAS, RECEITA RECORRENTE e TICKET MÉDIO.'); S.pending = [];
    const rows = A.serie.map((s) => ({ ...s, x: s.m }));
    S.sec.append(h('div', { class: 'grid2' },
      chartCard(S, 'Instalações x cancelamentos', (el) => C.bars(el, { rows, series: [{ key: 'inst', label: 'Instalações', color: PAL.violeta }, { key: 'cancel', label: 'Cancelamentos', color: PAL.laranja }], fmt: F.n, label: 'Instalações e cancelamentos por mês' }), { legend: [['Instalações', PAL.violeta], ['Cancelamentos', PAL.laranja]] }),
      chartCard(S, 'Saldo de placas (instalações menos cancelamentos)', (el) => C.bars(el, { rows, signColor: true, series: [{ key: 'saldo', label: 'Saldo de placas', color: PAL.violeta }], fmt: F.n, label: 'Saldo de placas por mês' }), { legend: [['Saldo positivo', PAL.violeta], ['Saldo negativo', PAL.laranja]] }),
      chartCard(S, 'Mensalidade das placas canceladas', (el) => C.bars(el, { rows, series: [{ key: 'cancelMens', label: 'Mensalidade cancelada', color: PAL.laranja }], fmt: F.brlC, fmtTip: F.brl, label: 'Mensalidade das placas canceladas por mês' }), { nota: 'Soma da mensalidade das placas canceladas no mês (aba CANCELAMENTOS). A aba INSTALAÇÕES não traz mensalidade dos planos PJ, por isso não há saldo em reais.' }),
      chartCard(S, 'Churn mensal', (el) => C.line(el, { rows, zero: true, series: [{ key: 'churnPf', label: 'PF', color: PAL.violeta }, { key: 'churnPj', label: 'PJ', color: PAL.laranja }, { key: 'churn', label: 'Geral', color: PAL.grafite }], fmt: (v) => F.pct(v), fmtTip: F.pct2, label: 'Churn mensal PF, PJ e geral' }), { legend: [['PF', PAL.violeta], ['PJ', PAL.laranja], ['Geral', PAL.grafite]] }),
    ));
    S.sec.append(tableCard(S, 'Instalações x cancelamentos, mês a mês', [
      { h: 'Mês', f: (r) => F.mes(r.m) }, { h: 'Instalações', n: 1, f: (r) => F.n(r.inst) }, { h: 'Cancelamentos', n: 1, f: (r) => F.n(r.cancel) }, { h: 'Saldo de placas', n: 1, f: (r) => F.nS(r.saldo), tone: (r) => tone(r.saldo, 1) }, { h: 'Mensalidade cancelada', n: 1, f: (r) => F.brl(r.cancelMens) },
    ], A.serie));
    S.sec.append(tableCard(S, 'Cancelamentos por tipo, retenções e base ativa', [
      { h: 'Mês', f: (r) => F.mes(r.m) }, { h: 'Cancel. PF', n: 1, f: (r) => F.n(r.cancelPf) }, { h: 'Cancel. PJ', n: 1, f: (r) => F.n(r.cancelPj) }, { h: 'Cancel. Brisanet', n: 1, f: (r) => F.n(r.cancelBris) }, { h: 'Retenções', n: 1, f: (r) => F.n(r.ret) }, { h: 'Ativos (fim do mês)', n: 1, f: (r) => F.n(r.ativo) }, { h: 'Churn', n: 1, f: (r) => F.pct2(r.churn) },
    ], A.serie));
    const mot = A.motivos.slice(0, 12), comp = A.cmp && A.cmp.tipo === 'periodo';
    S.sec.append(h('div', { class: 'grid2' },
      chartCard(S, 'Motivos de cancelamento', (el) => C.hbar(el, { rows: mot.slice(0, 10).map((x) => ({ label: x.k, value: x.n, extra: [['Placas', F.n(x.n)], ['Mensalidade', F.brl(x.v)]].concat(comp && x.nBase != null ? [['No comparativo', F.n(x.nBase)]] : []) })), fmt: F.n, label: 'Motivos de cancelamento no período' }), { H: 270 }),
      tableCard(S, 'Cancelamentos por motivo', [{ h: 'Motivo', f: (r) => r.k }, { h: 'Placas', n: 1, f: (r) => F.n(r.n) }].concat(comp ? [{ h: 'Comparativo', n: 1, f: (r) => (r.nBase == null ? '-' : F.n(r.nBase)) }] : []).concat([{ h: 'Mensalidade', n: 1, f: (r) => F.brl(r.v) }]), mot, { nota: comp ? 'Comparativo = placas no período de comparação.' : '' }),
      chartCard(S, 'Cidades com mais cancelamentos', (el) => C.hbar(el, { rows: A.cidades.slice(0, 10).map((x) => ({ label: x.k, value: x.n, extra: [['Placas', F.n(x.n)], ['Mensalidade', F.brl(x.v)]] })), fmt: F.n, label: 'Cidades com mais cancelamentos', color: PAL.laranja }), { H: 270 }),
      tableCard(S, 'Cancelamentos por plano', [{ h: 'Plano', f: (r) => r.k }, { h: 'Placas', n: 1, f: (r) => F.n(r.n) }, { h: 'Mensalidade (soma)', n: 1, f: (r) => F.brl(r.v) }, { h: 'Mensalidade média', n: 1, f: (r) => F.brl(r.v / r.n) }], A.planos.slice(0, 10)),
    ));
    S.sec.append(tableCard(S, 'Clientes PJ com muitas placas canceladas', [colCod, colNome(), { h: 'Placas', n: 1, f: (r) => F.n(r.n) }, { h: '% dos cancelamentos', n: 1, f: (r) => F.pct(r.n / A.cancTotal) }, { h: 'Mensalidade', n: 1, f: (r) => F.brl(r.v) }], A.cancClientes.slice(0, 10), { vazio: 'Nenhum cliente com 5 ou mais placas canceladas no período.', nota: 'Um único cliente pode explicar um pico de cancelamentos de um mês.' }));
    S.sec.append(h('div', { class: 'grid2' },
      chartCard(S, 'Receita recorrente PJ', (el) => C.bars(el, { rows, stacked: true, series: [{ key: 'mensalidade', label: 'Mensalidade PJ', color: PAL.violeta }, { key: 'instalacao', label: 'Instalação PJ', color: PAL.laranja }], fmt: F.brlC, fmtTip: F.brl, label: 'Receita recorrente PJ por mês' }), { legend: [['Mensalidade PJ', PAL.violeta], ['Instalação PJ', PAL.laranja]], nota: 'A aba RECEITA RECORRENTE é só de clientes PJ.' }),
      chartCard(S, 'Ticket médio', (el) => C.line(el, { rows, series: [{ key: 'ticketPj', label: 'PJ', color: PAL.violeta }, { key: 'ticketPf', label: 'PF', color: PAL.laranja }], fmt: (v) => 'R$ ' + Math.round(v), fmtTip: F.brl2, label: 'Ticket médio PJ e PF' }), { legend: [['PJ', PAL.violeta], ['PF', PAL.laranja]] }),
      tableCard(S, 'Retenção por motivo', [{ h: 'Motivo', f: (r) => r.k }, { h: 'Retenções', n: 1, f: (r) => F.n(r.n) }, { h: '%', n: 1, f: (r) => F.pct(r.n / A.retMotivos.reduce((s, x) => s + x.n, 0)) }], A.retMotivos.slice(0, 8)),
      tableCard(S, 'Instalações por plano', [{ h: 'Plano', f: (r) => r.k }, { h: 'Instalações', n: 1, f: (r) => F.n(r.n) }], A.instPlanos.slice(0, 8)),
    ));
    S.sec.append(tableCard(S, 'Receita recorrente PJ, mês a mês', [{ h: 'Mês', f: (r) => F.mes(r.m) }, { h: 'Mensalidade PJ', n: 1, f: (r) => F.brl(r.mensalidade) }, { h: 'Instalação PJ', n: 1, f: (r) => F.brl(r.instalacao) }, { h: 'Total', n: 1, f: (r) => F.brl((r.mensalidade || 0) + (r.instalacao || 0)) }, { h: 'Ticket médio PJ', n: 1, f: (r) => F.brl(r.ticketPj) }, { h: 'Ticket médio PF', n: 1, f: (r) => F.brl(r.ticketPf) }], A.serie));
    return S;
  }

  function secPerm() {
    const S = section('permanencia', 'Permanência e CLV dos cancelados', 'Permanência = meses entre a ativação e o cancelamento (calculada pelas datas). CLV = quanto o cliente pagou enquanto esteve na base (por placa cancelada, como está na planilha).'); S.pending = [];
    const p = A.perm, cc = p.cont, dd = p.demais;
    S.sec.append(kpiGrid(S, [
      { l: 'Permanência média: contingentes', v: `${F.n1(cc.perm)} meses`, s: `${F.n(cc.n)} placas` }, { l: 'Permanência média: demais cancelados', v: `${F.n1(dd.perm)} meses`, s: `${F.n(dd.n)} placas` }, { l: 'Permanência média: todos', v: `${F.n1(p.todos.perm)} meses`, s: `${F.n(p.todos.n)} placas` },
      { l: 'CLV médio por placa: contingentes', v: F.brl(cc.clvMedio), s: `total ${F.brl(cc.clvTotal)}` }, { l: 'CLV médio por placa: demais', v: F.brl(dd.clvMedio), s: `total ${F.brl(dd.clvTotal)}` }, { l: 'Mensalidade média: contingentes', v: F.brl(cc.mens), s: `demais ${F.brl(dd.mens)}` },
    ]));
    const rows = p.faixas.map((f) => ({ ...f, x: f.faixa }));
    S.sec.append(h('div', { class: 'grid2' },
      chartCard(S, 'Em que faixa de permanência o cliente cancela', (el) => C.bars(el, { rows, series: [{ key: 'pctDemais', label: 'Demais cancelados', color: PAL.violeta }, { key: 'pctCont', label: 'Contingentes', color: PAL.laranja }], fmt: (v) => F.pct(v), fmtTip: F.pct, xfmt: (x) => x, tipTitle: (x) => x, label: 'Distribuição dos cancelados por faixa de permanência' }), { legend: [['Demais cancelados', PAL.violeta], ['Contingentes', PAL.laranja]], nota: 'Percentual de cada grupo (contingentes x demais).' }),
      tableCard(S, 'Faixas de permanência', [{ h: 'Faixa', f: (r) => r.faixa }, { h: 'Contingentes', n: 1, f: (r) => F.n(r.cont) }, { h: '% contingentes', n: 1, f: (r) => F.pct(r.pctCont) }, { h: 'Demais', n: 1, f: (r) => F.n(r.demais) }, { h: '% demais', n: 1, f: (r) => F.pct(r.pctDemais) }], p.faixas),
    ));
    S.sec.append(h('div', { class: 'grid2' },
      tableCard(S, 'Por plano', [{ h: 'Plano', f: (r) => r.k }, { h: 'Placas', n: 1, f: (r) => F.n(r.n) }, { h: 'Permanência média (meses)', n: 1, f: (r) => F.n1(r.perm) }, { h: 'CLV médio', n: 1, f: (r) => F.brl(r.clv) }, { h: 'Mensalidade média', n: 1, f: (r) => F.brl(r.mens) }], p.planos),
      tableCard(S, 'Por motivo de cancelamento', [{ h: 'Motivo', f: (r) => r.k }, { h: 'Placas', n: 1, f: (r) => F.n(r.n) }, { h: 'Permanência média (meses)', n: 1, f: (r) => F.n1(r.perm) }, { h: 'CLV médio', n: 1, f: (r) => F.brl(r.clv) }], p.motivos),
    ));
    S.sec.append(note(S, `${F.n(p.semDado)} placas canceladas no período ficaram fora desta análise por não terem data de ativação (por exemplo, cancelamentos Brisanet). A coluna tempo_medio_permanencia da planilha não é usada, porque várias linhas têm valores incoerentes com as datas; a permanência é calculada pela data de ativação e pela data do cancelamento.`));
    return S;
  }

  function secCobranca() {
    const c = M.cob;
    const S = section('cobranca', 'Cobrança: quanto tempo o cliente leva para pagar', c ? `Clientes da lista de inadimplentes de ${F.data(c.inicio)} em diante, cruzados com a ARRECADAÇÃO DETALHADA (pagamentos até ${F.data(c.ate)}). Todas as médias são médias simples.` : 'Sem dados de cobrança.'); S.pending = [];
    if (!c) { S.sec.append(note(S, 'Preencha as abas INADIMPLÊNCIA DETALHADA, DISCADOR VOZ e DISCADOR CHAT (com a coluna Data) e atualize os dados.')); return S; }
    const dm = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
    const ct = c.contatados, sm = c.semContato, pj = c.pj;
    S.sec.append(kpiGrid(S, [
      { l: 'Clientes PF na lista', v: F.n(c.pf.n), s: `${F.n(ct.n)} cobrados por voz/chat · ${F.n(sm.n)} sem cobrança` },
      { l: 'PF cobrados: pagaram em até 3 dias', v: F.pct(ct.c3.pct), s: `${F.n(ct.c3.pagos)} de ${F.n(ct.c3.n)} com 3 dias ou mais de acompanhamento` },
      { l: 'PF cobrados: pagaram em até 7 dias', v: F.pct(ct.c7.pct), s: `${F.n(ct.c7.pagos)} de ${F.n(ct.c7.n)} com 7 dias ou mais de acompanhamento` },
      { l: 'PF cobrados: tempo médio até pagar', v: ct.mediaDias == null ? '-' : F.n1(ct.mediaDias) + ' dias', s: `média entre os ${F.n(ct.pagos)} que já pagaram, desde a 1ª cobrança` },
      { l: 'Valor médio em aberto (PF)', v: F.brl(c.pf.valor), s: 'por cliente, no dia em que entrou na lista' },
      { l: 'PJ na lista (sem discador)', v: F.n(pj.n), s: `${F.pct(pj.pct)} já pagaram · média ${pj.mediaDias == null ? '-' : F.n1(pj.mediaDias)} dias` },
      { l: 'PF sem cobrança (dívidas antigas)', v: F.pct(sm.pct), s: `${F.n(sm.pagos)} de ${F.n(sm.comCod)} pagaram; entraram na lista antes do discador` },
    ], 'Cobrança'));

    const cores = { voz: PAL.violeta, chat: PAL.violetaClaro, vozchat: PAL.laranja, sem: '#9AA0B4' };
    const gr = c.grupos.filter((g) => c.dist.some((d) => (d[g.k + 'T'] || 0) >= 10));
    const omitidos = c.grupos.filter((g) => !gr.includes(g));
    S.sec.append(h('div', { class: 'grid2' },
      chartCard(S, 'Quando o cliente paga (clientes com 7 dias ou mais de acompanhamento)', (el) => C.bars(el, { rows: c.dist, series: gr.map((g) => ({ key: g.k, label: g.label, color: cores[g.k] })), fmt: F.pct, fmtTip: F.pct, xfmt: (x) => x, label: 'Percentual de clientes por prazo até pagar' }),
        { legend: gr.map((g) => [g.label, cores[g.k]]), nota: omitidos.length ? `Grupos com menos de 10 clientes nesse recorte ficam fora do gráfico: ${omitidos.map((g) => g.label).join(', ')}.` : 'Prazo contado desde a primeira cobrança (ou desde a entrada na lista, para quem não foi cobrado).' }),
      chartCard(S, 'Clientes PF por dia de entrada na lista: pagaram x ainda não', (el) => C.bars(el, { rows: c.porDia.map((r) => ({ ...r, x: r.d })), stacked: true, series: [{ key: 'pagos', label: 'Já pagaram', color: PAL.violeta }, { key: 'naoPagos', label: 'Ainda não pagaram', color: PAL.laranja }], fmt: F.n, fmtTip: F.n, xfmt: dm, label: 'Clientes por dia de entrada' }),
        { legend: [['Já pagaram', PAL.violeta], ['Ainda não pagaram', PAL.laranja]], nota: 'Só clientes com código identificado. Quem entrou nos últimos dias ainda tem pouco tempo para pagar.' }),
    ));

    const pct = (g, k) => (g[k].n ? `${F.pct(g[k].pct)} (${F.n(g[k].pagos)}/${F.n(g[k].n)})` : '-');
    const linhaSeg = (label, g) => ({ label, g });
    const linhas = c.canais.map((x) => linhaSeg(x.label, x)).concat([linhaSeg('PF sem cobrança', sm), linhaSeg('PJ (sem discador)', pj)]);
    S.sec.append(tableCard(S, 'Por canal de cobrança', [
      { h: 'Grupo', f: (r) => r.label }, { h: 'Clientes', n: 1, f: (r) => F.n(r.g.n) }, { h: 'Com código', n: 1, f: (r) => F.n(r.g.comCod) }, { h: 'Já pagaram', n: 1, f: (r) => `${F.n(r.g.pagos)} (${F.pct(r.g.pct)})` },
      { h: 'Média de dias até pagar', n: 1, f: (r) => (r.g.mediaDias == null ? '-' : F.n1(r.g.mediaDias)) }, { h: 'Pagaram em até 3 dias', n: 1, f: (r) => pct(r.g, 'c3') }, { h: 'Pagaram em até 7 dias', n: 1, f: (r) => pct(r.g, 'c7') },
    ], linhas, { nota: 'Prazo desde a primeira cobrança (voz/chat) ou desde a entrada na lista (sem cobrança e PJ). As colunas "em até N dias" só contam clientes com N dias ou mais de acompanhamento. "Só voz" é formado, em boa parte, por quem entrou nos últimos dias: compare grupos com cuidado.', max: 10 }));
    S.sec.append(h('div', { class: 'grid2' },
      tableCard(S, 'Canal da última cobrança antes do pagamento (PF)', [{ h: 'Canal', f: (r) => r.label }, { h: 'Pagamentos', n: 1, f: (r) => F.n(r.n) }, { h: '% dos pagamentos', n: 1, f: (r) => F.pct(r.pct) }, { h: 'Média de dias desde a 1ª cobrança', n: 1, f: (r) => (r.media == null ? '-' : F.n1(r.media)) }], c.ultCobranca, { nota: 'Atribui o pagamento ao canal da cobrança mais recente feita até o dia do pagamento (cobrança no mesmo dia conta).', max: 10 }),
      tableCard(S, 'Por tempo de atraso na entrada (PF)', [{ h: 'Atraso quando entrou na lista', f: (r) => r.x }, { h: 'Clientes', n: 1, f: (r) => F.n(r.n) }, { h: 'Cobrados', n: 1, f: (r) => F.n(r.contatados) }, { h: 'Já pagaram', n: 1, f: (r) => F.pct(r.pct) }, { h: 'Média de dias até pagar', n: 1, f: (r) => (r.mediaDias == null ? '-' : F.n1(r.mediaDias)) }], c.porAtraso, { nota: 'Agrupado pelos dias de atraso, não pelo nome da faixa da lista.', max: 10 }),
    ));
    S.sec.append(tableCard(S, 'Por dia de entrada na lista (PF)', [{ h: 'Entrou em', f: (r) => F.data(r.d) }, { h: 'Clientes', n: 1, f: (r) => F.n(r.n) }, { h: 'Com código', n: 1, f: (r) => F.n(r.comCod) }, { h: 'Já pagaram', n: 1, f: (r) => F.n(r.pagos) }, { h: '% pagou', n: 1, f: (r) => F.pct(r.pct) }, { h: 'Pagou em até 3 dias', n: 1, f: (r) => (r.pct3 == null ? 'acompanhando' : F.pct(r.pct3)) }, { h: 'Média de dias até pagar', n: 1, f: (r) => (r.media == null ? '-' : F.n1(r.media)) }], c.porDia, { max: 8 }));
    S.sec.append(text(S, [
      'Como ler: o cliente entra na lista de inadimplentes, é cobrado por voz e/ou chat e, quando aparece um pagamento dele na ARRECADAÇÃO DETALHADA, conta o tempo desde a primeira cobrança. Quem não aparece pagando ainda não pagou até a data de corte.',
      'A data do pagamento é a do crédito no extrato. Quem paga num dia pode ser creditado no seguinte, então o prazo de 0 a 3 dias pode incluir pagamentos feitos antes da cobrança.',
      'Quem recebeu voz e chat é, em geral, quem não pagou depois da primeira ligação: a comparação entre canais descreve os grupos, não mede o efeito de cada canal.',
      'PJ não passa pelo discador. Os PF sem cobrança entraram na lista em 13/11 (dívidas antigas), antes de o discador começar.',
      `${F.n(c.semCod)} de ${F.n(c.total)} clientes não têm código identificável e ficam fora das taxas. O nome do cliente nunca é publicado nesta página: a aba de cobrança é anônima.`,
    ], 'Leitura e cuidados'));
    return S;
  }

  function secOutros() {
    const S = section('outros', 'Descontos, equipamentos perdidos, SPC e pagamentos de R$ 0,00', 'Itens que reduzem ou recuperam arrecadação.'); S.pending = [];
    const rows = A.serie.map((s) => ({ ...s, x: s.m }));
    S.sec.append(h('div', { class: 'grid2' },
      chartCard(S, 'Descontos concedidos', (el) => C.bars(el, { rows, series: [{ key: 'desc', label: 'Valor', color: PAL.laranja }], fmt: F.brlC, fmtTip: F.brl, label: 'Descontos concedidos por mês' }), { nota: A.descAtipico.length ? `${F.mes(A.descAtipico[0].m)} destoa dos demais meses.` : '' }),
      tableCard(S, 'Descontos por motivo', [{ h: 'Motivo', f: (r) => r.k }, { h: 'Qtd', n: 1, f: (r) => F.n(r.n) }, { h: 'Valor', n: 1, f: (r) => F.brl(r.v) }], A.descMotivos.slice(0, 10), { nota: `Total no período: ${F.brl(A.descTotal)} em ${F.n(A.descN)} descontos.` }),
    ));
    S.sec.append(tableCard(S, 'Maiores descontos por cliente', [colCod, colNome(), { h: 'Descontos', n: 1, f: (r) => F.n(r.n) }, { h: 'Valor', n: 1, f: (r) => F.brl(r.v) }], A.descClientes, { vazio: 'Nenhum desconto no período.' }));
    S.sec.append(h('div', { class: 'grid2' },
      tableCard(S, 'Equipamentos desconsiderados (perdidos), por motivo', [{ h: 'Motivo', f: (r) => r.k }, { h: 'Aparelhos', n: 1, f: (r) => F.n(r.n) }, { h: 'Valor', n: 1, f: (r) => F.brl(r.v) }], A.equipMotivos.slice(0, 8), { nota: `Total perdido: ${F.brl(A.equipTotal)} em ${F.n(A.equipN)} aparelhos${A.equipSemValor ? `; ${A.equipSemValor} sem valor lançado` : ''}.${A.equipMesesSem.length ? ' Sem equipamento perdido em ' + A.equipMesesSem.map(F.mes).join(', ') + '.' : ''}` }),
      chartCard(S, 'Equipamentos perdidos por mês', (el) => C.bars(el, { rows, series: [{ key: 'equip', label: 'Valor perdido', color: PAL.laranja }], fmt: F.brlC, fmtTip: F.brl, label: 'Valor de equipamentos perdidos por mês' })),
      chartCard(S, 'SPC: incluído x excluído', (el) => C.bars(el, { rows, series: [{ key: 'spcInc', label: 'Incluído', color: PAL.laranja }, { key: 'spcExc', label: 'Excluído (pago)', color: PAL.violeta }], fmt: F.brlC, fmtTip: F.brl, label: 'Valores incluídos e excluídos do SPC por mês' }), { legend: [['Incluído', PAL.laranja], ['Excluído (pago)', PAL.violeta]], nota: `Excluído ÷ incluído no período: ${F.pct(A.spc.recPct)}. Não é taxa de recuperação: parte das exclusões é de inclusões feitas antes do período.` }),
      tableCard(S, 'Exclusões do SPC por tempo de recuperação', [{ h: 'Faixa', f: (r) => r.k }, { h: 'Exclusões', n: 1, f: (r) => F.n(r.n) }, { h: 'Valor', n: 1, f: (r) => F.brl(r.v) }], A.spc.faixas),
    ));
    S.sec.append(h('div', { class: 'grid2' },
      chartCard(S, 'Pagamentos de R$ 0,00 por mês', (el) => C.bars(el, { rows, series: [{ key: 'zeros', label: 'Lançamentos de R$ 0,00', color: PAL.violeta }], fmt: F.n, label: 'Pagamentos de R$ 0,00 por mês' }), { nota: `${F.n(A.zerosTotal)} lançamentos no período (${F.pct(A.zerosPct)} dos pagamentos).` }),
      tableCard(S, 'Clientes com mais lançamentos de R$ 0,00', [
        colCod, colNome(), { h: 'Tipo', f: (r) => r.tipo }, { h: 'Lançamentos', n: 1, f: (r) => F.n(r.nPer) }, { h: 'Só R$ 0,00 no período', f: (r) => (r.soZero ? 'sim' : 'não') }, { h: 'Cancelado', f: (r) => (r.contingente ? 'contingente' : r.cancelado ? 'sim' : 'não') }, { h: 'Justificativa', f: (r) => r.just || '-' },
      ], A.zeros.slice(0, 20), { nota: 'A justificativa vem da aba opcional JUSTIFICATIVAS (colunas codigo e justificativa).' }),
    ));
    return S;
  }

  function secRitmo() {
    const S = section('ritmo', 'Ritmo de arrecadação ao longo do mês', 'Como a arrecadação se distribui pelos dias e o que isso permite projetar. Fonte: ARRECADAÇÃO DETALHADA (data do pagamento) e dias úteis do calendário.'); S.pending = [];
    const r = A.ritmo, curva = r.curva.map((v, i) => ({ x: String(i + 1), v })), rows = A.serie.map((s) => ({ ...s, x: s.m }));
    S.sec.append(h('div', { class: 'grid2' },
      chartCard(S, 'Quanto da arrecadação entra até cada dia (média dos meses)', (el) => C.line(el, { rows: curva, zero: true, labelOnly: (x, i) => [4, 9, 14, 19, 24, 27, 30].includes(i), series: [{ key: 'v', label: '% acumulado', color: PAL.violeta }], fmt: (v) => F.pct(v), fmtTip: F.pct, xfmt: (x) => x, tipTitle: (x) => `Até o dia ${x}`, label: 'Percentual acumulado da arrecadação por dia do mês' }), { nota: 'Média simples dos meses completos da base. Valores escritos nos dias 5, 10, 15, 20, 25, 28 e 31.' }),
      chartCard(S, 'Valor médio recebido por dia da semana', (el) => C.bars(el, { rows: r.semana.map((x) => ({ ...x, x: x.dia })), series: [{ key: 'media', label: 'Média por dia', color: PAL.laranja }], fmt: F.brlC, fmtTip: F.brl, xfmt: (x) => x, tipTitle: (x) => x, label: 'Valor médio recebido por dia da semana' }), { nota: 'Dividido pelo número de dias daquele tipo no período.' }),
      chartCard(S, 'Arrecadação por dia útil', (el) => C.bars(el, { rows, series: [{ key: 'arrDiaUtil', label: 'Arrecadação por dia útil', color: PAL.violeta }], fmt: F.brlC, fmtTip: F.brl, label: 'Arrecadação por dia útil em cada mês' }), { nota: 'Arrecadação do mês (extrato) dividida pelos dias úteis, sem fins de semana e feriados (inclusive os do Ceará).' }),
      tableCard(S, 'Dias úteis e arrecadação por dia útil', [{ h: 'Mês', f: (x) => F.mes(x.m) }, { h: 'Dias úteis', n: 1, f: (x) => F.n(x.diasUteis) }, { h: 'Arrecadação', n: 1, f: (x) => F.brl(x.arr) }, { h: 'Por dia útil', n: 1, f: (x) => F.brl(x.arrDiaUtil) }, { h: 'Var. vs mês anterior', n: 1, f: (x) => F.pctS(x.varDiaUtil), tone: (x) => tone(x.varDiaUtil, 1) }], A.serie, { nota: 'Compara os meses tirando o efeito do calendário: um mês com menos dias úteis arrecada menos sem que o desempenho tenha piorado.' }),
    ));
    S.sec.append(h('div', { class: 'grid2' },
      tableCard(S, 'Marcos do mês', [{ h: 'Até o dia', f: (x) => x.dia }, { h: '% acumulado (média)', n: 1, f: (x) => F.pct(x.pct) }], r.marcos),
      tableCard(S, '1 a 15 x 16 a 31', [{ h: 'Mês', f: (x) => F.mes(x.m) }, { h: '1 a 15', n: 1, f: (x) => F.brl(x.h1) }, { h: '16 a 31', n: 1, f: (x) => F.brl(x.h2) }, { h: '% na 1ª quinzena', n: 1, f: (x) => F.pct(x.pct1) }], r.meses, { nota: `Média: ${F.brl(r.mediaH1)} na 1ª quinzena e ${F.brl(r.mediaH2)} na 2ª (${F.pct(r.mediaPct1)} na 1ª).` }),
    ));
    if (r.projecao) S.sec.append(text(S, [`Em ${F.mes(r.projecao.m)}, até o dia ${r.projecao.ate} entraram ${F.brl(r.projecao.acumulado)}. Pela curva média (${F.pct(r.projecao.fracao)} do mês até esse dia), a projeção de fechamento é ${F.brl(r.projecao.valor)}.`], 'Projeção do mês em andamento'));
    else S.sec.append(note(S, `A projeção do mês em andamento aparece quando a aba ARRECADAÇÃO DETALHADA tiver pagamentos de um mês ainda incompleto. Hoje o último mês da base (${F.mes(r.lastPayM)}) está completo.`));
    return S;
  }

  function secCruzamentos() {
    const S = section('cruzamentos', 'Cruzamentos e leitura', 'Leitura automática da relação entre os indicadores, com regras fixas e grau de confiança. Com poucos meses de dados, é indício, não prova.'); S.pending = [];
    const lista = h('div', { class: 'ins' }, A.insights.map((i) => h('div', { class: 'ins-i' }, h('div', { class: 'ins-t' }, i.titulo, h('span', { class: 'conf conf-' + i.conf.normalize('NFD').replace(/[\u0300-\u036f]/g, ''), text: 'confiança ' + i.conf })), h('p', { text: i.texto }), h('p', { class: 'nota', text: 'Como ler: ' + i.como }))));
    S.sec.append(card('Leitura dos cruzamentos', lista, 'Cada leitura mostra os números do período e o limite da conclusão. Relação forte não prova causa.'));
    S.rs.items.push({ type: 'insights', title: 'Leitura dos cruzamentos', items: A.insights.map((i) => ({ titulo: i.titulo, texto: i.texto, como: i.como, conf: i.conf })) });
    // cruzar indicadores à escolha
    const cr = window.__CROSS__ = window.__CROSS__ || { a: 'inst', b: 'cancel', incluir: false };
    if (!A.indic.some((i) => i.k === cr.a)) cr.a = 'arr'; if (!A.indic.some((i) => i.k === cr.b)) cr.b = 'inadAb';
    const mk = (val, fn) => { const sel = h('select', { 'aria-label': 'Indicador' }, A.indic.map((i) => h('option', { value: i.k, text: i.l }))); sel.value = val; sel.addEventListener('change', () => fn(sel.value)); return sel; };
    const out = h('div');
    const inc = h('input', { type: 'checkbox', id: 'cross-inc' }); inc.checked = !!cr.incluir; inc.addEventListener('change', () => { cr.incluir = inc.checked; });
    const caixa = h('div', { class: 'cross-bar' }, h('label', { class: 'campo2' }, 'Indicador A', mk(cr.a, (v) => { cr.a = v; draw(); })), h('label', { class: 'campo2' }, 'Indicador B', mk(cr.b, (v) => { cr.b = v; draw(); })), h('label', { class: 'campo2 chk' }, inc, 'Incluir este cruzamento no relatório'));
    function draw() {
      const r = FM.cruzar(A, cr.a, cr.b); out.replaceChildren();
      if (!r) return;
      out.append(h('p', { class: 'cross-txt', text: r.texto }));
      if (r.n >= 3 && cr.a !== cr.b) {
        const box = h('div', { class: 'chart', style: 'min-height:250px' }); out.append(h('div', { class: 'leg' }, h('span', { style: `--sw:${PAL.violeta}`, text: r.a.l + ' (índice, 1º mês = 100)' }), h('span', { style: `--sw:${PAL.laranja}`, text: r.b.l + ' (índice, 1º mês = 100)' })), box);
        const rows = r.meses.map((m, i) => ({ x: m, a: r.idxA[i], b: r.idxB[i] }));
        C.line(box, { rows, series: [{ key: 'a', label: r.a.l + ' (índice)', color: PAL.violeta }, { key: 'b', label: r.b.l + ' (índice)', color: PAL.laranja }], fmt: (v) => F.n(v), fmtTip: (v) => F.n1(v), label: `${r.a.l} e ${r.b.l}, índice base 100` });
        const fv = (i, v) => (i.f === 'brl' ? F.brl(v) : i.f === 'pct' ? F.pct2(v) : F.n1(v));
        const tb = h('tbody', null, r.meses.map((m, i) => h('tr', null, h('td', { text: F.mes(m) }), h('td', { class: 'n', text: fv(r.a, r.valA[i]) }), h('td', { class: 'n', text: fv(r.b, r.valB[i]) }))));
        out.append(h('div', { class: 'tw' }, h('table', { class: 'tab' }, h('thead', null, h('tr', null, h('th', { text: 'Mês' }), h('th', { class: 'n', text: r.a.l }), h('th', { class: 'n', text: r.b.l }))), tb)));
        out.append(h('p', { class: 'nota', text: `Confiança da leitura: ${r.conf}. O índice coloca os dois indicadores na mesma escala (primeiro mês = 100) para comparar o ritmo de cada um.` }));
      }
    }
    S.sec.append(card('Cruzar indicadores', h('div', null, caixa, out)));
    S.pending.push(draw); redraw.push(draw);
    return S;
  }

  function secQualidade() {
    const S = section('qualidade', 'Qualidade dos dados', 'O que o site corrigiu, ignorou ou encontrou de diferente entre as abas.'); S.pending = [];
    const q = M.quality.map((x) => (x.nivel === 'aviso' ? 'Atenção: ' : '') + x.texto);
    q.push('Valores em branco ou R$ 0,00 na aba detalhada foram tratados como R$ 0,00.');
    q.push('A permanência dos cancelados é calculada pelas datas de ativação e cancelamento.');
    if (!q.some((t) => t.startsWith('Atenção'))) q.unshift('Nenhuma data inválida encontrada nas abas lidas.');
    S.sec.append(text(S, q, 'Avisos'));
    S.sec.append(tableCard(S, 'Aba FINANCEIRO (extrato) x soma da ARRECADAÇÃO DETALHADA (data do pagamento)', [{ h: 'Mês', f: (r) => F.mes(r.m) }, { h: 'Oficial (FINANCEIRO)', n: 1, f: (r) => F.brl(r.oficial) }, { h: 'Soma do detalhado', n: 1, f: (r) => F.brl(r.detalhado) }, { h: 'Diferença', n: 1, f: (r) => F.brlS(r.dif) }], A.conf, { nota: 'Os gráficos usam sempre o valor oficial. A diferença vem principalmente do atraso entre a data do pagamento e a entrada no extrato.' }));
    return S;
  }
  function secDefs() {
    const S = section('definicoes', 'Definições', null); S.pending = [];
    const l = [
      'Arrecadação (oficial) = valor da aba FINANCEIRO, que traz os dados do extrato. Inadimplência inicial = faturamento menos arrecadação. Recuperado = parte da inadimplência paga depois. Em aberto = o que segue sem pagamento.',
      'Comparação: período anterior com a mesma quantidade de meses. Quando não existe (início em jan/2026), compara o último mês do período com o mês anterior.',
      'Médias são sempre médias simples dos meses (nunca mediana).',
      'Cores: roxo = positivo ou melhoria; laranja = negativo ou piora.',
      'Valores em reais aparecem sempre com centavos, sem arredondar. Só a escala dos eixos dos gráficos é abreviada.',
      'Nomes de clientes são mascarados (3 primeiras letras de cada palavra); o código identifica o cliente.',
      'Grupo Brisanet = Brisanet, S&L Locadora e 4J Telecom. SVA = Rosa Master. Só são identificados: a arrecadação não é desmembrada.',
      'Pagamentos que podem entrar no mês seguinte: PJ que pagaram em dia cujo crédito no extrato cai no próximo dia útil do mês seguinte (fins de semana e feriados empurram).',
      `Contingente: cliente com ${M.nAtraso} mensalidades em atraso que será cancelado por inadimplência. A perda conta só do mês seguinte ao último pagamento até o cancelamento.`,
      'Permanência: meses entre a ativação e o cancelamento. CLV: quanto o cliente pagou enquanto esteve na base.',
      'Equipamentos: aparelhos desconsiderados (perdidos), com o valor perdido.',
    ];
    S.sec.append(text(S, l, null));
    return S;
  }

  /* ---------- páginas do painel ---------- */
  const PAGINAS = [
    { id: 'visao', t: 'Visão geral', s: ['resumo', 'anual'] }, { id: 'participacao', t: 'Grupo Brisanet e SVA', s: ['participacao'] }, { id: 'pj', t: 'Clientes PJ', s: ['pj'] },
    { id: 'pf', t: 'Pessoa física', s: ['pf'] }, { id: 'contingentes', t: 'Contingentes', s: ['contingentes'] }, { id: 'carteira', t: 'Carteira', s: ['carteira'] }, { id: 'cobranca', t: 'Cobrança', s: ['cobranca'] },
    { id: 'permanencia', t: 'Permanência e CLV', s: ['permanencia'] }, { id: 'outros', t: 'Descontos, perdas e SPC', s: ['outros'] }, { id: 'ritmo', t: 'Ritmo do mês', s: ['ritmo'] },
    { id: 'cruzamentos', t: 'Cruzamentos', s: ['cruzamentos'] }, { id: 'qualidade', t: 'Dados', s: ['qualidade', 'definicoes'] },
  ];
  let paginaAtual = 'visao';
  function ativaPagina(id, silencioso) {
    if (!PAGINAS.some((p) => p.id === id)) id = 'visao'; paginaAtual = id;
    document.querySelectorAll('.pagina').forEach((p) => p.classList.toggle('oculta', p.id !== 'pg-' + id));
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('on', b.dataset.p === id));
    if (!silencioso) window.scrollTo({ top: 0 });
  }

  /* ---------- montagem ---------- */
  function render() {
    redraw = []; newReport();
    A = analyze(M, de, ate);
    const main = $('#conteudo'); main.replaceChildren();
    const secs = [secResumo(), secAnual(), secParticipacao(), secPJ(), secPF(), secContingentes(), secCarteira(), secCobranca(), secPerm(), secOutros(), secRitmo(), secCruzamentos(), secQualidade(), secDefs()];
    const byId = Object.fromEntries(secs.map((S) => [S.rs.id, S.sec])), tabs = $('#tabs'); tabs.replaceChildren();
    PAGINAS.forEach((p) => { const pg = h('div', { class: 'pagina', id: 'pg-' + p.id }); p.s.forEach((id) => byId[id] && pg.append(byId[id])); main.append(pg); const b = h('button', { type: 'button', class: 'tab-btn', text: p.t }); b.dataset.p = p.id; b.addEventListener('click', () => ativaPagina(p.id)); tabs.append(b); });
    secs.forEach((S) => S.pending.forEach((f) => f()));
    ativaPagina(paginaAtual, true);
    window.__REPORT__ = { R, A, M, de, ate, cfg };
    $('#periodo-texto').textContent = `${F.per(A.ms)}`;
    $('#rodape-dados').textContent = rodapeTexto();
  }
  function fillSelects() {
    const opts = M.months.map((m) => h('option', { value: m, text: F.mes(m) }));
    ['sel-de', 'sel-ate'].forEach((id) => { const s = $('#' + id); s.replaceChildren(...opts.map((o) => o.cloneNode(true))); });
    $('#sel-de').value = de; $('#sel-ate').value = ate;
  }
  function setPeriod(a, b) { de = a; ate = b; if (de > ate) [de, ate] = [ate, de]; $('#sel-de').value = de; $('#sel-ate').value = ate; render(); }
  function initControls() {
    $('#sel-de').addEventListener('change', (e) => setPeriod(e.target.value, $('#sel-ate').value));
    $('#sel-ate').addEventListener('change', (e) => setPeriod($('#sel-de').value, e.target.value));
    document.querySelectorAll('[data-atalho]').forEach((b) => b.addEventListener('click', () => {
      const a = b.getAttribute('data-atalho'), last = M.months[M.months.length - 1], i = M.months.length - 1;
      if (a === 'ano') setPeriod(M.months[0], last); else setPeriod(M.months[Math.max(0, i - (+a - 1))], last);
    }));
    let t; window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(() => redraw.forEach((f) => f()), 150); });
    $('#btn-atualizar').addEventListener('click', () => start(true));
    $('#btn-pdf').addEventListener('click', abrirRelatorio);
    $('#rel-cancelar').addEventListener('click', () => { $('#modal-rel').hidden = true; });
    document.querySelectorAll('input[name="rel-modo"]').forEach((r) => r.addEventListener('change', () => { $('#rel-custom').hidden = document.querySelector('input[name="rel-modo"]:checked').value !== 'personalizado'; }));
    $('#rel-gerar').addEventListener('click', () => {
      const modo = document.querySelector('input[name="rel-modo"]:checked').value;
      const secoes = [...document.querySelectorAll('#rel-secoes input:checked')].map((i) => i.value);
      const opts = { modo, secoes, tabelas: $('#rel-tabelas').checked, cruzamento: $('#rel-cross').checked };
      $('#modal-rel').hidden = true; window.gerarPdf(opts);
    });
  }

  function abrirRelatorio() {
    const ctx = window.__REPORT__; if (!ctx) return;
    $('#rel-periodo').textContent = F.per(ctx.A.ms);
    $('#rel-secoes').replaceChildren(...ctx.R.sections.filter((s) => s.id !== 'definicoes').map((s) => h('label', { class: 'chk' }, h('input', { type: 'checkbox', value: s.id, checked: 'checked' }), s.title)));
    const cr = window.__CROSS__, ind = (k) => (ctx.A.indic.find((i) => i.k === k) || {}).l;
    $('#rel-cross-txt').textContent = cr ? `${ind(cr.a)} x ${ind(cr.b)}` : '-'; $('#rel-cross').checked = !!(cr && cr.incluir); $('#rel-cross-lin').hidden = !cr;
    $('#rel-custom').hidden = document.querySelector('input[name="rel-modo"]:checked').value !== 'personalizado';
    $('#modal-rel').hidden = false;
  }

  /* ---------- carga de dados ---------- */
  function parseCSV(textv) {
    const rows = []; let row = [], cur = '', q = false;
    for (let i = 0; i < textv.length; i++) {
      const ch = textv[i];
      if (q) { if (ch === '"') { if (textv[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
      else if (ch === '"') q = true; else if (ch === ',') { row.push(cur); cur = ''; } else if (ch === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; } else if (ch !== '\r') cur += ch;
    }
    if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
    const head = rows.shift() || []; return rows.filter((r) => r.some((x) => x !== '')).map((r) => { const o = {}; head.forEach((k, i) => { o[k] = r[i] === '' ? null : r[i]; }); return o; });
  }
  /* Reconhece cada aba publicada pelo cabeçalho: a ordem dos links no config.js não importa. [chave, colunas obrigatórias, colunas proibidas] */
  const CSV_REGRAS = [
    ['COBRANCA', ['diasentrada', 'canal'], []], ['EXTRATO', ['boleto', 'cartao', 'total'], ['cliente']],
    ['DETALHADA', ['codigo', 'cliente', 'tipo', 'valor'], ['motivo']], ['FINANCEIRO', ['faturamento', 'arrecadacao', 'arrecadacaopf'], []],
    ['ASSINATURAS', ['ativopf', 'ativopj'], []], ['TICKET_MEDIO', ['ticketpf', 'ticketpj'], []], ['RECEITA_RECORRENTE', ['instalacao', 'mensalidade'], ['faturamento']],
    ['CANCELAMENTOS', ['clv', 'motivo', 'cliente'], []], ['SPC', ['situacao'], []], ['AVISOS', ['aba', 'mensagem'], []],
    ['DESCONTO', ['motivo', 'cidade', 'valor', 'cliente'], ['clv', 'uf', 'situacao']], ['EQUIPAMENTOS', ['motivo', 'valor', 'cliente'], ['cidade', 'clv', 'situacao']],
    ['RETENCAO', ['motivo', 'cidade', 'plano'], ['cliente', 'valor']], ['INSTALACOES', ['plano', 'cliente'], ['motivo', 'valor']], ['JUSTIFICATIVAS', ['codigo', 'justificativa'], []],
  ];
  function classificaCsv(rows) {
    const cols = new Set(Object.keys(rows[0] || {}).map(FM.U.norm));
    const r = CSV_REGRAS.find(([, req, no]) => req.every((c) => cols.has(c)) && !no.some((c) => cols.has(c)));
    return r ? r[0] : null;
  }
  async function lerCsv(url) {
    const r = await fetch(url, { cache: 'no-store' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return parseCSV(await r.text());
  }
  let fonte = { tipo: 'local', quando: null, avisos: [] };
  async function loadRaw() {
    const local = window.__DADOS__ || null, modo = cfg.modo || 'local';
    const lista = Array.isArray(cfg.csv) ? cfg.csv.map((u) => [null, u]) : Object.entries(cfg.csv || {});
    if (modo === 'local' || !lista.length) {
      if (!local) throw new Error('Arquivo data/dados.js não encontrado.');
      fonte = { tipo: 'local', quando: local._meta && local._meta.gerado_em, avisos: [] }; return local;
    }
    const out = {}, falhas = [];
    await Promise.all(lista.map(async ([k, url]) => {
      try {
        const rows = await lerCsv(url), key = k || classificaCsv(rows);
        if (!key) { falhas.push('uma aba publicada não foi reconhecida pelo cabeçalho'); return; }
        if (out[key]) { falhas.push(`aba ${key} aparece em mais de um link`); return; }
        out[key] = rows;
      } catch (e) { falhas.push(`${k || 'link'}: ${e.message}`); }
    }));
    const obrig = ['FINANCEIRO', 'DETALHADA'], faltam = obrig.filter((k) => !out[k]);
    if (modo === 'csv' && (falhas.length || faltam.length)) throw new Error('Não consegui ler a planilha publicada (' + (falhas.concat(faltam.map((k) => 'falta ' + k))).join('; ') + ').');
    const lidas = Object.keys(out).length, usouLocal = [];
    if (local) for (const k of Object.keys(local)) if (k !== '_meta' && !out[k]) { out[k] = local[k]; usouLocal.push(k); }
    fonte = { tipo: !lidas ? 'reserva' : usouLocal.length ? 'misto' : 'planilha', quando: new Date(), avisos: falhas, usouLocal, copiaLocal: local && local._meta && local._meta.gerado_em };
    return out;
  }
  function rodapeTexto() {
    const hora = (d) => new Date(d).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
    const partes = [];
    if (fonte.tipo === 'local') partes.push(`Dados gerados em ${fonte.quando || '-'}`);
    else if (fonte.tipo === 'reserva') partes.push(`ATENÇÃO: planilha indisponível em ${hora(fonte.quando)}; mostrando a cópia local gerada em ${fonte.copiaLocal || '-'}`);
    else partes.push(`Planilha lida em ${hora(fonte.quando)}`);
    if (fonte.tipo === 'misto') partes.push(`ATENÇÃO: usando a cópia local (${fonte.copiaLocal || '-'}) para ${fonte.usouLocal.join(', ')}`);
    if (M && M.extratoUlt) partes.push(`extrato até ${F.data(M.extratoUlt)}`);
    if (M && M.cob) partes.push(`pagamentos até ${F.data(M.cob.ate)}`);
    return partes.join(' · ');
  }
  async function start(reload, silencioso) {
    const st = $('#estado');
    try {
      if (!silencioso) { st.textContent = 'Carregando dados...'; st.hidden = false; }
      raw = await loadRaw();
      M = build(raw, cfg);
      if (!M.months.length) throw new Error('A aba FINANCEIRO não tem meses com faturamento a partir de ' + cfg.inicio + '.');
      const keep = reload && de && M.months.includes(de) && M.months.includes(ate);
      if (!keep) { de = M.months[0]; ate = M.months[M.months.length - 1]; }
      fillSelects(); st.hidden = true; render();
    } catch (e) {
      if (silencioso && M) { console.error(e); $('#rodape-dados').textContent = 'Não consegui atualizar agora (' + e.message + '). Mostrando os últimos dados lidos. ' + rodapeTexto(); return; }
      st.hidden = false; st.className = 'estado erro'; st.textContent = 'Não foi possível carregar os dados: ' + e.message; console.error(e);
    }
  }
  document.addEventListener('DOMContentLoaded', () => {
    initControls(); start(false);
    // com a planilha publicada, o painel se atualiza sozinho (sem perder o período e a página escolhidos)
    if ((cfg.modo || 'local') !== 'local') setInterval(() => { if (!document.hidden) start(true, true); }, Math.max(1, cfg.atualizarACadaMin || 10) * 60000);
  });
})();
