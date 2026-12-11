/* Interface do painel — Indicadores financeiros (Agility Soluções)
   Páginas por tema; cards com mês vigente, variação e minigráfico; tabelas sempre em largura total; pouco texto, mais gráficos. */
(function () {
  'use strict';
  const FM = window.FinModel, F = FM.F, U = FM.U, C = window.Charts, PAL = C.PAL, cfg = window.SITE_CONFIG;
  const { build, analyze } = FM;
  let M = null, A = null, de = null, ate = null, redraw = [], R = null, raw = null;

  /* ---------- DOM ---------- */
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
  const semSeta = (t) => String(t == null ? '' : t).replace(/[▲▼■]\s?/g, '');
  const corte = (t, n) => (t && t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t);
  const mesAbrev = (m) => F.mesC(m);

  /* ---------- registro do relatório (PDF) ---------- */
  function newReport() { R = { sections: [] }; }
  function startSection(id, title) { const s = { id, title, items: [] }; R.sections.push(s); return s; }
  function section(id, title, desc) {
    const sec = h('section', { class: 'sec', id }, h('h2', { text: title }), desc ? h('p', { class: 'sec-desc', text: desc }) : null);
    const rs = startSection(id, title);
    if (desc && desc.length > 90) rs.items.push({ type: 'text', text: desc, estilo: 'desc' });
    return { sec, rs, pending: [] };
  }
  /* nota curta fica à vista; nota longa vira "Como ler" recolhido */
  function notaNode(str, cls) {
    if (!str) return null;
    if (str.length <= 120) return h('p', { class: 'nota ' + (cls || ''), text: str });
    return h('details', { class: 'nota-d' }, h('summary', { text: 'Como ler' }), h('p', { class: 'nota', text: str }));
  }
  function card(title, body, nota, cls) { return h('div', { class: 'card ' + (cls || '') }, title ? h('h3', { text: title }) : null, body, notaNode(nota)); }
  function chartCard(S, title, drawFn, o) {
    o = o || {};
    const box = h('div', { class: 'chart' });
    const legend = o.legend ? h('div', { class: 'leg' }, o.legend.map(([n, c]) => h('span', { style: `--sw:${c}`, text: n }))) : null;
    const el = card(title, h('div', null, o.sub ? h('p', { class: 'card-sub', text: o.sub }) : null, legend, box), o.nota, o.cls);
    redraw.push(() => drawFn(box)); S.rs.items.push({ type: 'chart', title, el: box, draw: drawFn, H: o.H || 240, legenda: o.legend || null, nota: o.nota && o.nota.length <= 120 ? o.nota : null });
    S.pending.push(() => drawFn(box));
    return el;
  }
  function tableCard(S, title, cols, rows, o) {
    o = o || {};
    const thead = h('thead', null, h('tr', null, cols.map((c) => h('th', { class: c.n ? 'n' : '', text: c.h }))));
    const tb = h('tbody');
    if (!rows.length) tb.append(h('tr', null, h('td', { colspan: cols.length, class: 'vazio', text: o.vazio || 'Nenhum registro no período.' })));
    const maxHeat = cols.map((c, i) => (c.heat ? Math.max(1e-9, ...rows.map((r) => Math.abs(c.heat(r) || 0))) : 0));
    rows.forEach((r) => tb.append(h('tr', null, cols.map((c, i) => {
      const t = c.f(r), cl = [c.n ? 'n' : '', c.tone ? 'tone-' + c.tone(r) : '', c.cls || '', c.heat ? 'heat' : ''].join(' ').trim();
      const td = h('td', { class: cl }, c.node ? c.node(r) : (t == null ? '-' : t)); if (c.heat) td.style.setProperty('--p', Math.min(1, Math.abs(c.heat(r) || 0) / maxHeat[i]).toFixed(3)); return td;
    }))));
    const tabela = h('div', { class: 'tw' }, h('table', { class: 'tab' }, thead, tb));
    const body = rows.length > (o.max || 6) ? h('details', { class: 'tabdet' }, h('summary', { text: `Ver tabela (${rows.length} linhas)` }), tabela) : tabela;
    if (!o.semRelatorio) S.rs.items.push({ type: 'table', title, head: cols.map((c) => c.h), rows: rows.map((r) => cols.map((c) => { const t = c.p ? c.p(r) : c.f(r); return t == null ? '-' : String(t); })), align: cols.map((c) => (c.n ? 'right' : 'left')), nota: o.nota && o.nota.length <= 120 ? o.nota : null });
    return card(title, body, o.nota, 'tabela ' + (o.cls || ''));
  }
  /* tabela com seletor de mês: o relatório (PDF) usa o mês padrão (mês vigente, se houver). make(m) devolve { cols, rows, o } */
  function tableMes(S, title, meses, padrao, make, nota) {
    if (!meses.length) { const x = make(padrao); return tableCard(S, title, x.cols, x.rows, x.o); }
    const def = meses.includes(padrao) ? padrao : meses[meses.length - 1], dentro = h('div');
    const sel = h('select', { class: 'sel-mes', 'aria-label': `Mês de ${title}` }, meses.slice().reverse().map((m) => { const o = h('option', { value: m, text: F.mes(m) + (M.vigente && m === M.vigente.m && M.parcial === m ? ' (em andamento)' : '') }); if (m === def) o.selected = true; return o; }));
    const monta = (m, reg) => { const x = make(m); return tableCard(S, `${title} (${F.mes(m)})`, x.cols, x.rows, { ...x.o, semRelatorio: !reg }); };
    let atual = monta(def, true); dentro.append(atual);
    sel.addEventListener('change', () => { const novo = monta(sel.value, false); atual.replaceWith(novo); atual = novo; });
    return h('div', { class: 'tab-sel' }, h('label', { class: 'sel-l' }, h('span', { text: 'Mês: ' }), sel), dentro);
  }
  function text(S, lines, title, o) {
    o = o || {};
    const ul = h('ul', { class: 'diag' }, lines.map((l) => h('li', { text: l })));
    S.rs.items.push({ type: 'bullets', title, lines: lines.map((l) => corte(l, 260)) });
    if (o.recolhido) return h('div', { class: 'card' }, h('details', { class: 'tabdet' }, h('summary', { text: title || 'Detalhes' }), ul));
    return card(title, ul);
  }
  function note(S, str) { S.rs.items.push({ type: 'text', text: str, estilo: 'nota' }); return notaNode(str, 'blk'); }
  const sub = (t) => h('h3', { class: 'sub', text: t });
  const grade = (...kids) => h('div', { class: 'grade' }, kids);
  const grade3 = (...kids) => h('div', { class: 'grade g3' }, kids);

  /* ---------- indicadores (cards): valor do mês, variação, período ---------- */
  const seta = (v) => (v > 0 ? '▲' : v < 0 ? '▼' : '■');
  function dRel(cur, prev, bom, rot) { if (cur == null || prev == null || !isFinite(cur) || !isFinite(prev) || prev === 0) return null; const d = (cur - prev) / Math.abs(prev); return { txt: `${seta(d)} ${F.pctS(d)}`, t: tone(cur - prev, bom == null ? 1 : bom), rot }; }
  function dPP(cur, prev, bom, rot) { if (cur == null || prev == null || !isFinite(cur) || !isFinite(prev)) return null; return { txt: `${seta(cur - prev)} ${F.pp(cur - prev)}`, t: tone(cur - prev, bom == null ? 1 : bom), rot }; }
  function kpiCard(k) {
    const dl = k.delta ? h('span', { class: 'delta ' + (k.delta.t === 'neu' ? '' : k.delta.t), text: k.delta.txt }) : null;
    const legado = !k.delta && k.s ? h('span', { class: 'kpi-d ' + (k.t ? 'tone-' + k.t : ''), text: k.s }) : null;
    return h('div', { class: 'kpi' + (k.t === 'ruim' || (k.delta && k.delta.t === 'ruim' && k.alerta) ? ' alerta-o' : '') },
      h('div', { class: 'kpi-l' }, h('span', { text: k.l }), k.tag ? h('span', { class: 'kpi-tag' + (k.parcial ? ' parcial' : ''), text: k.tag }) : null),
      h('div', { class: 'kpi-v' }, k.v, k.un ? h('small', { text: k.un }) : null),
      dl ? h('div', { class: 'kpi-dl' }, dl, k.delta.rot ? h('span', { class: 'kpi-d', text: k.delta.rot }) : null) : null,
      k.d ? h('div', { class: 'kpi-d', text: k.d }) : (legado ? h('div', null, legado) : null),
      k.rows && k.rows.length ? h('div', { class: 'kpi-rows' }, k.rows.map(([a, b]) => h('div', null, h('span', { text: a }), h('b', { text: b })))) : null,
      k.spark ? C.spark(k.spark, { w: 220, h: 36, color: k.t === 'ruim' ? PAL.laranja : PAL.violeta }) : null);
  }
  function kpiGrid(S, items, title, semAviso) {
    if (!semAviso && A.parcial && selParcial()) items.forEach((k) => { if (!k.parcial && k.tag === mesAbrev(mesFechado().m)) k.d = (k.d ? k.d + ' · ' : '') + `${mesAbrev(A.parcial.m)}: ainda não lançado`; });
    const g = h('div', { class: 'kpis' }, items.map(kpiCard)); g.style.setProperty('--cols', items.length <= 6 ? items.length : Math.ceil(items.length / 2));
    S.rs.items.push({ type: 'kpis', title, items: items.map((k) => ({ l: k.l, v: k.v + (k.un ? ' ' + k.un : ''), s: semSeta([[k.delta && k.delta.txt, k.delta && k.delta.rot].filter(Boolean).join(' '), corte(k.d || k.s || '', 62) || (k.rows && k.rows[0] ? k.rows[0].join(': ') : '')].filter(Boolean).join(' · ')), t: k.delta ? k.delta.t : k.t, spark: k.spark })) });
    return g;
  }
  /* alertas curtos (substituem os parágrafos longos) */
  function alertas(S, items, title) {
    const g = h('div', { class: 'alertas', role: 'list' }, items.map((a) => h('div', { class: 'alerta ' + a.nivel, role: 'listitem', title: a.s },
      h('small', { text: { alta: 'Atenção alta', media: 'Atenção média', baixa: 'Para observar' }[a.nivel] }), a.t ? h('b', { text: a.t }) : null, h('span', { text: corte(a.s, 170) }))));
    g.style.setProperty('--cols', items.length <= 4 ? items.length : 3);
    S.rs.items.push({ type: 'bullets', title: title || 'Pontos de atenção', lines: items.map((a) => `${{ alta: 'Alta', media: 'Média', baixa: 'Baixa' }[a.nivel]}: ${a.t ? a.t + ' - ' : ''}${corte(a.s, 200)}`) });
    return g;
  }
  const nomeMes = (m) => { const t = F.mesL(m).split(' de ')[0]; return t.charAt(0).toUpperCase() + t.slice(1); };
  const dataBR = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
  /* mês corrente: o mês do último dia do extrato, em andamento enquanto o extrato não fecha o mês (ou o fechamento da inadimplência não foi lançado) */
  const textoMesCorrente = () => { const v = M.vigente; if (!v || !v.parcial) return `Hoje é ${dataBR(M.hoje)}. Nenhum mês em andamento: todos os meses do extrato estão fechados.`; const atr = v.atrasoDias; return `Hoje é ${dataBR(M.hoje)}. Mês em andamento: ${F.mes(v.m)}, com o extrato até ${diaMes(v.ate)}${atr >= 2 ? ` (${atr} dias de atraso)` : ''}${v.aguardaFech ? '; o extrato já cobre o mês todo, mas o fechamento da inadimplência (RESUMO_ANUAL) ainda não foi lançado' : ''}.`; };
  const mesTxt = (m) => F.mes(m) + (M.parcial === m ? ' (em andamento)' : '');
  /* mês dos cards: escolhido no seletor (padrão: o mês corrente em andamento, ou o último fechado) */
  let mesCard = null;
  const mesCardEf = () => { const ms = A.serieT.map((r) => r.m); return mesCard && ms.includes(mesCard) ? mesCard : ms[ms.length - 1]; };
  const selParcial = () => !!(A.parcial && mesCardEf() === A.parcial.m);
  const mesFechado = () => A.serie.find((r) => r.m === mesCardEf()) || A.serie[A.n - 1]; // mês fechado de referência dos cards
  const prevDe = (row) => { const i = A.serie.indexOf(row); return i > 0 ? A.serie[i - 1] : null; };
  /* mês em andamento: devolve a linha parcial se ela tem o indicador (senão o card fica no último mês fechado) */
  const emAnd = (key, positivo) => { const q = selParcial() ? A.parcial : null; return q && q[key] != null && (!positivo || q[key] > 0) ? q : null; };
  const tagAnd = (q) => `${mesAbrev(q.m)} · em andamento`;
  /* card do mês em andamento: valor do mês parcial, variação contra o último mês fechado e o valor do fechado nas linhas */
  const parc = (ult, q, o) => ({ l: o.l, v: o.v, un: o.un, tag: tagAnd(q), parcial: true, delta: o.pp ? dPP(q[o.key], ult[o.key], o.bom, `vs ${mesAbrev(ult.m)} fechado`) : dRel(q[o.key], ult[o.key], o.bom, `vs ${mesAbrev(ult.m)} fechado`), d: o.d, t: o.t, alerta: o.alerta, rows: [[`${mesAbrev(ult.m)} fechado`, o.fechado]].concat(o.rows || []), spark: A.serieT.map((x) => x[o.key]) });
  const recP = (x) => (x && x.inadIni && x.recup != null ? x.recup / x.inadIni : null);

  /* =====================================================================
     SEÇÕES (cada uma é uma página, ou parte dela)
     ===================================================================== */
  const linhas = () => A.serieT.map((s) => ({ ...s, x: s.m }));
  const per2 = (k, n) => [['Período', F.brl(k)], ['Média/mês', F.brl(k / n)]];
  const NIVEL = { alto: 'alta', 'médio': 'media', baixo: 'baixa' };
  const diaMes = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

  /* ---------- 1. Visão geral ---------- */
  function secVisao() {
    const ult = mesFechado(), prev = prevDe(ult), k = A.k, vig = M.vigente, cob = M.cob;
    const S = section('visao', 'Visão geral', `${F.per(A.ms)}${vig ? ` · mês vigente: ${F.mes(vig.m)}, até ${diaMes(vig.ate)}` : ''}`);
    const pr = prev ? ` vs ${mesAbrev(prev.m)}` : '';
    const recPct = (s) => (s && s.inadIni ? s.recup / s.inadIni : null);
    let proj = null, bt = null;
    if (vig && vig.parcial) { try { bt = M._bt || (M._bt = FM.backtestProjecao(M)); proj = FM.projecaoMes(M, vig.m, vig.dia); } catch (e) { proj = null; } }
    M._projV = proj; const projPad = proj ? proj.pad : vig && vig.projecao;
    const arr = vig && selParcial()
      ? { l: 'Arrecadação (extrato)', v: F.brl(vig.arr), tag: `${mesAbrev(vig.m)} · até ${diaMes(vig.ate)}`, parcial: true, delta: dRel(vig.arr, vig.antAteDia, 1, `vs ${mesAbrev(vig.ant)} até o dia ${vig.dia}`), d: projPad ? `Projeção do mês: ${F.brl(projPad)} (${vig.antTotal ? F.pctS((projPad - vig.antTotal) / vig.antTotal) : '-'} vs ${mesAbrev(vig.ant)})` : '',
        rows: [[`${mesAbrev(ult.m)} fechado`, F.brl(ult.arr)]].concat(per2(k.arr, A.n)), spark: A.serieT.map((s) => s.arr) }
      : { l: 'Arrecadação (extrato)', v: F.brl(ult.arr), tag: mesAbrev(ult.m), delta: prev && dRel(ult.arr, prev.arr, 1, pr), rows: per2(k.arr, A.n), spark: A.serieT.map((s) => s.arr) };
    const itens = [arr,
      (() => { const q = emAnd('fat', true); return q ? { l: 'Faturamento', v: F.brl(q.fat), tag: tagAnd(q), parcial: true, delta: dRel(q.fat, ult.fat, 1, `vs ${mesAbrev(ult.m)} fechado`), rows: [[`${mesAbrev(ult.m)} fechado`, F.brl(ult.fat)]].concat(per2(k.fat, A.n)), spark: A.serieT.map((s) => s.fat) } : { l: 'Faturamento', v: F.brl(ult.fat), tag: mesAbrev(ult.m), delta: prev && dRel(ult.fat, prev.fat, 1, pr), rows: per2(k.fat, A.n), spark: A.serieT.map((s) => s.fat) }; })(),
      (() => { const q = emAnd('inadAb'); return q && q.inadAbPct != null ? { l: 'Inadimplência em aberto', v: F.brl(q.inadAb), tag: tagAnd(q), parcial: true, delta: dPP(q.inadAbPct, ult.inadAbPct, -1, `vs ${mesAbrev(ult.m)} fechado`), d: `${F.pct(q.inadAbPct)} do faturamento`, rows: [[`${mesAbrev(ult.m)} fechado`, F.brl(ult.inadAb)], ['Média do período', F.pct(k.inadAbPct)]], spark: A.serieT.map((s) => s.inadAb), alerta: true } : { l: 'Inadimplência em aberto', v: F.brl(ult.inadAb), tag: mesAbrev(ult.m), delta: prev && dPP(ult.inadAbPct, prev.inadAbPct, -1, pr), d: `${F.pct(ult.inadAbPct)} do faturamento`, rows: [['Média do período', F.pct(k.inadAbPct)], ['Inadimplência inicial no mês', F.brl(ult.inadIni)]], spark: A.serieT.map((s) => s.inadAb), alerta: true }; })(),
      (() => { const q = emAnd('inadIni', true); return q && q.recup != null ? { ...parc(ult, q, { l: 'Recuperação da inadimplência', v: F.pct(recP(q)), key: 'recup', fechado: F.pct(recPct(ult)), rows: [['Recuperado no mês', F.brl(q.recup)], ['Período', F.pct(k.recupPct)]] }), delta: dPP(recP(q), recPct(ult), 1, `vs ${mesAbrev(ult.m)} fechado`), spark: A.serieT.map(recPct) } : { l: 'Recuperação da inadimplência', v: F.pct(recPct(ult)), tag: mesAbrev(ult.m), delta: prev && dPP(recPct(ult), recPct(prev), 1, pr), rows: [['Recuperado no mês', F.brl(ult.recup)], ['Período', F.pct(k.recupPct)]], spark: A.serieT.map(recPct) }; })(),
      (() => { const q = emAnd('ativo', true); return q ? parc(ult, q, { l: 'Base ativa', v: F.n(q.ativo), un: 'placas', key: 'ativo', bom: 1, fechado: F.n(ult.ativo), rows: [['Saldo de placas no mês', F.nS(q.saldo)], ['Churn no mês', F.pct2(q.churn)]] }) : { l: 'Base ativa', v: F.n(ult.ativo), un: 'placas', tag: mesAbrev(ult.m), delta: prev && dRel(ult.ativo, prev.ativo, 1, pr), rows: [['Saldo de placas no mês', F.nS(ult.saldo)], ['Churn no mês', F.pct2(ult.churn)]], spark: A.serieT.map((s) => s.ativo) }; })(),
    ];
    if (cob) itens.push({ l: 'Cobrança: pagaram em até 3 dias', v: F.pct(cob.contatados.c3.pct), tag: 'desde ' + diaMes(cob.inicio), d: 'PF cobrados por voz ou chat', rows: [['Clientes PF cobrados', F.n(cob.contatados.n)], ['Tempo médio até pagar', cob.contatados.mediaDias == null ? '-' : F.n1(cob.contatados.mediaDias) + ' dias']] });
    S.sec.append(kpiGrid(S, itens));

    const al = A.atencao.filter((a) => a.nivel !== 'baixo').slice(0, 3).map((a) => ({ nivel: NIVEL[a.nivel] || 'baixa', t: '', s: a.texto }));
    if (A.picoCanc.length) { const p = A.picoCanc[0]; al.unshift({ nivel: 'alta', t: `Cancelamentos em ${F.mes(p.m)}`, s: `${F.n(p.n)} placas, ${F.n1(p.mult)}× a média (${F.n(Math.round(p.media))}). ${p.concentrado ? `${F.pct(p.top1)} de um só cliente.` : 'Espalhado entre vários clientes.'}` }); }
    if (vig && projPad) al.push({ nivel: 'baixa', t: `${nomeMes(vig.m)} até ${diaMes(vig.ate)}`, s: `${F.brl(vig.arr)} arrecadados (${F.pctS(vig.vsAnt)} vs ${mesAbrev(vig.ant)} no mesmo ponto). Projeção de fechamento: ${F.brl(projPad)}.` });
    if (vig && vig.parcial) al.unshift({ nivel: 'baixa', t: 'Mês corrente', s: textoMesCorrente() });
    if (al.length) S.sec.append(alertas(S, al.slice(0, 6)));

    if (proj && proj.ritmo) {
      const linhasP = [];
      if (proj.padrao != null) linhasP.push({ k: 'Projeção padrão (base + instalações − cancelamentos, misturada com o ritmo)', pad: true, v: proj.padrao, d: `Grupo ${F.brl(proj.gExp)} (já pago ${F.brl(proj.gAcum)}) + resto: base ${F.brl(proj.base)} + instalações ${F.brl(proj.instalacoes)} − cancelamentos ${F.brl(proj.cancelamentos)} = ${F.brl(proj.restoConta)}, com peso ${F.pct0(1 - proj.peso)}; ritmo do resto ${F.brl(proj.restoRitmo)}, com peso ${F.pct0(proj.peso)}` });
      linhasP.push({ k: 'Ritmo simples (referência)', pad: proj.padrao == null, v: proj.ritmo, d: `acumulado ${F.brl(proj.acum)} ÷ ${F.pct(proj.fracao)} (parcela do mês que costuma estar arrecadada até o dia ${vig.dia})` });
      const q = bt ? bt.por.slice().sort((a, b) => Math.abs(a.dia - vig.dia) - Math.abs(b.dia - vig.dia))[0] : null;
      S.sec.append(tableCard(S, `Projeção de ${F.mes(vig.m)}`, [{ h: 'Método', f: (r) => r.k + (r.pad ? ' (padrão)' : '') }, { h: 'Fechamento projetado', n: 1, f: (r) => F.brl(r.v) }, { h: 'vs ' + mesAbrev(vig.ant), n: 1, f: (r) => (vig.antTotal ? F.pctS((r.v - vig.antTotal) / vig.antTotal) : '-') }, { h: 'Como foi calculado', f: (r) => r.d }], linhasP,
        { max: 4, nota: bt ? `Teste retroativo (${bt.meses.length} meses fechados, projeções refeitas nos dias ${bt.por.map((x) => x.dia).join(', ')}): erro médio do ritmo ${F.pct(bt.mapeRitmo)} e do método padrão ${F.pct(bt.mapePadrao)}${q ? `; no dia testado mais próximo de hoje (${q.dia}) foi ${F.pct(q.ritmo)} (ritmo) x ${F.pct(q.padrao)} (padrão)` : ''}. O Grupo Brisanet paga de uma vez, no início do mês: se a empresa já pagou, entra o que foi pago e as instalações dela (R$ 250,00 + R$ 79,90, 2 meses depois) não são somadas de novo; se ainda não pagou, entra o valor típico (média dos 3 últimos meses) mais as instalações que caem no mês. Instalações = ticket da instalação + ticket da mensalidade, com fatura gerada 10 dias antes do vencimento. Cancelamentos: sem contingentes (já não pagavam) e só de quem estava pagando; o do mês anterior sai inteiro do mês.` : 'Sem histórico suficiente para o teste retroativo.' }));
    }
    const rows = linhas(), comNov = rows;
    // projeção de cada mês, do início ao fim: média das projeções feitas em cada dia (do dia 8 ao último dia com dados)
    M._pi = M._pi || {};
    comNov.forEach((r) => { try { const q = M._pi[r.x] || (M._pi[r.x] = FM.projecaoMesInteiro(M, r.x)); r.proj = q ? q.media : null; r._projMin = q ? q.min : null; r._projMax = q ? q.max : null; } catch (e) { r.proj = null; } });
    S.sec.append(grade(chartCard(S, 'Faturamento, arrecadação e inadimplência', (el) => C.bars(el, { rows: comNov, parcial: '_parcial', line2: { key: 'proj', label: 'Projeção do mês (média dos dias 8 ao fim)', color: PAL.grafite, fmtTip: F.brl, faixa: ['_projMin', '_projMax'] }, series: [{ key: 'fat', label: 'Faturamento', color: PAL.violetaClaro }, { key: 'arr', label: 'Arrecadação', color: PAL.violeta }], line: { key: 'inadAbPct', label: 'Inadimplência em aberto (% do faturamento)', color: PAL.laranja, fmt: (v) => F.pct(v), fmtTip: F.pct2 }, fmt: F.brlC, fmtTip: F.brl, labels: false, H: 270, label: 'Faturamento, arrecadação e inadimplência por mês' }),
      { legend: [['Faturamento', PAL.violetaClaro], ['Arrecadação', PAL.violeta], ['Inadimplência em aberto (%)', PAL.laranja], ['Projeção do mês (dia 8 ao fim)', PAL.grafite]].concat(vig ? [[`${mesAbrev(vig.m)}: mês em andamento`, PAL.violetaClaro]] : []), nota: (vig ? 'A barra tracejada é o mês em andamento (acumulado do extrato). ' : '') + 'A linha tracejada escura é a projeção de cada mês feita do início ao fim: a projeção é refeita todo dia, do dia 8 até o fim do mês (em novembro, até o dia atual), e o ponto é a média; o balão mostra também a menor e a maior. É sempre o método padrão: o Grupo Brisanet já pago + o resto pela base do mês anterior com instalações e cancelamentos, misturado com o ritmo do mês (peso crescente). Janeiro não tem mês anterior para projetar.' })));
    const g2 = [chartCard(S, 'Quem paga: PF, PJ e Grupo Brisanet', (el) => C.bars(el, { rows, pct100: true, series: [{ key: 'pf', label: 'Pessoa física', color: PAL.violeta }, { key: 'outrosPj', label: 'PJ demais', color: PAL.violetaClaro }, { key: 'grupo', label: 'Grupo Brisanet', color: PAL.laranja }], fmt: F.brlC, fmtTip: F.brl, labels: false, label: 'Participação de cada segmento na arrecadação por mês' }), { legend: [['Pessoa física', PAL.violeta], ['PJ demais', PAL.violetaClaro], ['Grupo Brisanet', PAL.laranja]] })];
    if (A.cmp) {
      const base = A.segmentos.reduce((a, s) => a + (s.base || 0), 0), atual = A.segmentos.reduce((a, s) => a + s.atual, 0);
      g2.push(chartCard(S, `O que mudou na arrecadação (${A.cmp.tipo === 'mes' ? 'último mês vs ' + A.cmp.rotulo : 'vs ' + A.cmp.rotulo})`, (el) => C.waterfall(el, { steps: [{ label: A.cmp.tipo === 'mes' ? mesAbrev(A.cmp.base[0]) : 'Antes', value: base, total: true }].concat(A.segmentos.map((s) => ({ label: s.label, value: s.delta }))).concat([{ label: A.cmp.tipo === 'mes' ? mesAbrev(A.cmp.atual[0]) : 'Agora', value: atual, total: true }]), label: 'Variação da arrecadação por segmento' }), { nota: 'O eixo não começa em zero para as variações aparecerem.' }));
    }
    S.sec.append(grade(...g2));
    const tk = (key) => (el) => C.line(el, { rows, series: [{ key: key + 'Pf', label: 'Pessoa física', color: PAL.violeta }, { key: key + 'Pj', label: 'PJ', color: PAL.laranja }], fmt: (v) => 'R$ ' + Math.round(v), fmtTip: F.brl2, label: 'Ticket médio das novas vendas' });
    S.sec.append(grade(
      chartCard(S, 'Ticket das novas vendas: mensalidade', tk('ticketMens'), { sub: 'Mensalidade média dos clientes instalados no mês', legend: [['PF', PAL.violeta], ['PJ', PAL.laranja]], H: 200 }),
      chartCard(S, 'Ticket das novas vendas: instalação', tk('ticketInst'), { sub: 'Valor médio de instalação cobrado no mês', legend: [['PF', PAL.violeta], ['PJ', PAL.laranja]], H: 200 })));
    if (A.cmp && A.cmp.aviso) S.sec.append(note(S, A.cmp.aviso));
    S.sec.append(tableCard(S, 'Resumo mês a mês', [
      { h: 'Mês', f: (r) => mesTxt(r.m) }, { h: 'Faturamento', n: 1, f: (r) => F.brl(r.fat) }, { h: 'Arrecadação', n: 1, f: (r) => F.brl(r.arr) },
      { h: 'Var. vs mês anterior', n: 1, f: (r) => { const i = A.serieT.indexOf(r), p = i > 0 ? A.serieT[i - 1].arr : (M.fin[U.addM(r.m, -1)] || {}).arr; return p ? F.pctS((r.arr - p) / p) : '-'; }, tone: (r) => { const i = A.serieT.indexOf(r), p = i > 0 ? A.serieT[i - 1].arr : (M.fin[U.addM(r.m, -1)] || {}).arr; return p ? tone(r.arr - p, 1) : 'neu'; } },
      { h: 'Inad. inicial', n: 1, f: (r) => F.brl(r.inadIni) }, { h: 'Recuperado', n: 1, f: (r) => F.brl(r.recup) }, { h: 'Em aberto', n: 1, f: (r) => F.brl(r.inadAb) }, { h: 'Arrec./fat.', n: 1, f: (r) => F.pct(r.efic) },
    ], A.serieT, { max: 4 }));
    S.sec.append(tableCard(S, 'Trimestres', [{ h: 'Trimestre', f: (r) => r.q }, { h: 'Meses', n: 1, f: (r) => r.meses }, { h: 'Faturamento', n: 1, f: (r) => F.brl(r.fat) }, { h: 'Arrecadação', n: 1, f: (r) => F.brl(r.arr) }, { h: 'Média mensal', n: 1, f: (r) => F.brl(r.media) }, { h: 'Arrec./fat.', n: 1, f: (r) => F.pct(r.efic) }, { h: 'Grupo Brisanet', n: 1, f: (r) => F.pct(r.grupoPct) }], A.trimestres, { max: 4 }));
    return S;
  }

  /* ---------- 2. Receita e segmentos ---------- */
  function secReceita() {
    const ult = mesFechado(), prev = prevDe(ult), k = A.k, pr = prev ? ` vs ${mesAbrev(prev.m)}` : '';
    const S = section('receita', 'Receita e segmentos', 'Quem sustenta a arrecadação: pessoa física, PJ, Grupo Brisanet e SVA.');
const pa = selParcial() ? A.parcial : null, parte = (key) => pa && pa[key] != null && pa[key] > 0 ? pa : null;
    const seg = (l, key, extra) => { const q = parte(key), u = q || ult; return { l, v: F.brl(u[key]), tag: q ? `${mesAbrev(q.m)} · em andamento` : mesAbrev(ult.m), parcial: !!q, delta: q ? dRel(q[key], ult[key], 1, `vs ${mesAbrev(ult.m)} fechado`) : prev && dRel(ult[key], prev[key], 1, pr), d: extra(u), rows: (q ? [[`${mesAbrev(ult.m)} fechado`, F.brl(ult[key])]] : []).concat([['Período', F.brl(k[key])]]), spark: A.serieT.map((s) => s[key]) }; };
    S.sec.append(kpiGrid(S, [
      seg('Pessoa física', 'pf', (u) => `${F.pct(u.pfPct)} da arrecadação`), seg('PJ demais', 'outrosPj', (u) => `${F.pct(u.outrosPj / u.arr)} da arrecadação`),
      seg('Grupo Brisanet', 'grupo', (u) => `${F.pct(u.grupoPct)} do total${u.grupoPctPj != null ? ` · ${F.pct(u.grupoPctPj)} dos PJ` : ''}`), seg('SVA (Rosa Master)', 'sva', (u) => `${F.pct2(u.svaPct)} da arrecadação`),
      { l: 'Concentração dos maiores PJ', v: F.pct(A.top3), d: 'os 3 maiores clientes PJ', rows: [['10 maiores', F.pct(A.top10)], ['PJ que pagaram no período', F.n(A.nPjPagantes)]] },
      (() => { const v = selParcial() ? M.vigente : null; return v
        ? { l: 'Cartão (extrato)', v: F.brl(v.cartao), tag: `${mesAbrev(v.m)} · até ${diaMes(v.ate)}`, parcial: true, delta: dRel(v.cartao, ult.cartao, 1, `vs ${mesAbrev(ult.m)} fechado`), d: `${F.pct(v.cartao / (v.arr || 1))} da arrecadação`, rows: [[`${mesAbrev(ult.m)} fechado`, F.brl(ult.cartao)], ['Período', F.brl(k.cartao)]], spark: A.serieT.map((s) => s.cartao) }
        : { l: 'Cartão (extrato)', v: F.brl(ult.cartao), tag: mesAbrev(ult.m), delta: prev && dRel(ult.cartao, prev.cartao, 1, pr), d: `${F.pct(ult.cartao / (ult.arr || 1))} da arrecadação`, rows: [['Período', F.brl(k.cartao)]], spark: A.serieT.map((s) => s.cartao) }; })(),
    ]));
    const rows = linhas(), cor = [PAL.violeta, PAL.violetaClaro, PAL.laranja];
    S.sec.append(grade3(
      chartCard(S, 'Arrecadação por segmento', (el) => C.bars(el, { rows, stacked: true, series: [{ key: 'pf', label: 'Pessoa física', color: cor[0] }, { key: 'outrosPj', label: 'PJ demais', color: cor[1] }, { key: 'grupo', label: 'Grupo Brisanet', color: cor[2] }], fmt: F.brlC, fmtTip: F.brl, label: 'Arrecadação por segmento e mês' }), { legend: [['Pessoa física', cor[0]], ['PJ demais', cor[1]], ['Grupo Brisanet', cor[2]]] }),
      chartCard(S, 'Participação na arrecadação', (el) => C.line(el, { rows, zero: true, series: [{ key: 'pfPct', label: 'Pessoa física', color: PAL.violeta, area: true }, { key: 'outrosPjPct', label: 'Outros PJ', color: PAL.violetaClaro }, { key: 'grupoPct', label: 'Grupo Brisanet', color: PAL.laranja }, { key: 'svaPct', label: 'SVA', color: PAL.grafite }], fmt: (v) => F.pct(v), fmtTip: F.pct2, label: 'Participação de cada segmento' }), { legend: [['Pessoa física', PAL.violeta], ['Outros PJ', PAL.violetaClaro], ['Grupo Brisanet', PAL.laranja], ['SVA', PAL.grafite]] }),
      chartCard(S, 'Grupo Brisanet por empresa', (el) => C.bars(el, { rows, stacked: true, series: [{ key: 'brisanet', label: 'Brisanet', color: PAL.laranja }, { key: 'sl', label: 'S&L Locadora', color: PAL.laranjaClaro }, { key: 'j4', label: '4J Telecom', color: PAL.grafite }], fmt: F.brlC, fmtTip: F.brl, label: 'Arrecadação do Grupo Brisanet por empresa' }), { legend: [['Brisanet', PAL.laranja], ['S&L Locadora', PAL.laranjaClaro], ['4J Telecom', PAL.grafite]] }),
      chartCard(S, 'Pessoa física: pagantes e valor médio por pagamento', (el) => C.bars(el, { rows, series: [{ key: 'pagantesPF', label: 'Clientes PF que pagaram', color: PAL.violetaClaro }], line: { key: 'ticketPagPF', label: 'Média por pagamento', color: PAL.laranja, fmt: (v) => 'R$ ' + Math.round(v), fmtTip: F.brl2 }, fmt: F.n, label: 'Pagantes PF e valor médio por pagamento' }), { legend: [['Clientes PF que pagaram', PAL.violetaClaro], ['Média por pagamento (R$)', PAL.laranja]] }),
      chartCard(S, 'Concentração dos clientes PJ', (el) => C.donut(el, { rows: [{ label: '3 maiores', value: A.top3, color: PAL.laranja }, { label: '4º ao 10º', value: Math.max(0, A.top10 - A.top3), color: PAL.violeta }, { label: 'Demais PJ', value: Math.max(0, 1 - A.top10), color: PAL.violetaClaro }], fmt: (v) => F.pct(v), centro: { t: F.pct(A.top10), s: 'nos 10 maiores' }, label: 'Concentração da arrecadação nos maiores PJ' }), { H: 210 }),
      chartCard(S, 'Receita recorrente PJ', (el) => C.bars(el, { rows, stacked: true, series: [{ key: 'mensalidade', label: 'Mensalidade PJ', color: PAL.violeta }, { key: 'instalacao', label: 'Instalação PJ', color: PAL.laranja }], fmt: F.brlC, fmtTip: F.brl, label: 'Receita recorrente PJ por mês' }), { legend: [['Mensalidade PJ', PAL.violeta], ['Instalação PJ', PAL.laranja]] })));
    const vg = M.vigente, fp = rows;
    S.sec.append(sub('Forma de pagamento (tudo da aba EXTRATO)'));
    S.sec.append(grade(
      chartCard(S, 'Boleto + transferência e cartão, por mês', (el) => C.bars(el, { rows: fp, stacked: true, parcial: '_parcial', series: [{ key: 'boleto', label: 'Boleto + transferência', color: PAL.violeta }, { key: 'cartao', label: 'Cartão', color: PAL.laranja }], fmt: F.brlC, fmtTip: F.brl, label: 'Arrecadação por forma de pagamento e mês' }), { legend: [['Boleto + transferência', PAL.violeta], ['Cartão', PAL.laranja]].concat(vg ? [[`${mesAbrev(vg.m)}: mês em andamento`, PAL.violetaClaro]] : []) }),
      chartCard(S, 'Cartão: participação na arrecadação', (el) => C.line(el, { rows: fp.map((r) => ({ ...r, pctCartao: (r.boleto || 0) + (r.cartao || 0) ? r.cartao / (r.boleto + r.cartao) : null })), zero: true, series: [{ key: 'pctCartao', label: 'Cartão', color: PAL.laranja, area: true }], fmt: (v) => F.pct(v), fmtTip: F.pct2, label: 'Participação do cartão na arrecadação por mês' }), { nota: 'Boleto, transferência e cartão vêm da aba EXTRATO (soma diária).' })));
    S.sec.append(tableCard(S, 'Ticket médio das novas vendas, mês a mês', [{ h: 'Mês', f: (r) => mesTxt(r.m) }, { h: 'Mensalidade PF', n: 1, f: (r) => F.brl2(r.ticketMensPf) }, { h: 'Mensalidade PJ', n: 1, f: (r) => F.brl2(r.ticketMensPj) }, { h: 'Instalação PF', n: 1, f: (r) => F.brl2(r.ticketInstPf) }, { h: 'Instalação PJ', n: 1, f: (r) => F.brl2(r.ticketInstPj) }], A.serieT,
      { max: 4, nota: 'Ticket das novas vendas: mensalidade e instalação cobradas aos clientes instalados no mês, separadas (não somadas). PF vem da aba INSTALAÇÕES; PJ, da aba TICKET MÉDIO.' }));
    S.sec.append(tableCard(S, 'Pessoa física e PJ, mês a mês', [{ h: 'Mês', f: (r) => mesTxt(r.m) }, { h: 'Arrecadação total', n: 1, f: (r) => F.brl(r.arr) }, { h: 'PF', n: 1, f: (r) => F.brl(r.pf) }, { h: 'PF % total', n: 1, f: (r) => F.pct(r.pfPct) }, { h: 'PJ', n: 1, f: (r) => F.brl(r.pj) }, { h: 'PJ % total', n: 1, f: (r) => F.pct(r.pjPct) }, { h: 'PF ÷ PJ', n: 1, f: (r) => F.pct(r.pfSobrePj) }], A.serieT, { max: 4, nota: 'PF ÷ PJ: quanto a pessoa física arrecada para cada R$ 1,00 de PJ.' }));
    const gRows = A.serieT;
    S.sec.append(tableCard(S, 'Grupo Brisanet e SVA, mês a mês', [{ h: 'Mês', f: (r) => mesTxt(r.m) }, { h: 'Grupo Brisanet', n: 1, f: (r) => F.brl(r.grupo) }, { h: 'Grupo (% da arrecadação)', n: 1, f: (r) => F.pct(r.grupoPct) }, { h: 'Grupo (% dos PJ)', n: 1, f: (r) => F.pct(r.grupoPctPj) }, { h: 'SVA', n: 1, f: (r) => F.brl(r.sva) }, { h: 'SVA (% da arrecadação)', n: 1, f: (r) => F.pct2(r.svaPct) }], gRows, { max: 4, nota: 'Grupo Brisanet = Brisanet, S&L e 4J e SVA = Rosa Master; os dois vêm da aba ARRECADAÇÃO DETALHADA, somando os pagamentos dos códigos. "% da arrecadação" divide pelo total do extrato; "% dos PJ" divide só pela arrecadação PJ.' }));
    S.sec.append(tableCard(S, 'Pessoa física mês a mês', [{ h: 'Mês', f: (r) => mesTxt(r.m) }, { h: 'Arrecadação PF', n: 1, f: (r) => F.brl(r.pf) }, { h: 'Pagantes', n: 1, f: (r) => F.n(r.pagantesPF) }, { h: 'Pagamentos', n: 1, f: (r) => F.n(r.pagamentosPF) }, { h: 'Média por pagamento', n: 1, f: (r) => F.brl2(r.ticketPagPF) }, { h: 'Em aberto PF', n: 1, f: (r) => F.brl(r.inadPf) }], A.serieT, { max: 4 }));
    return S;
  }

  /* ---------- Régua de cobrança ---------- */
  const REGUA = [
    { fase: 'ante', t: 'Antes do vencimento', passos: [
      { d: 'D-10', sub: 'PF · PJ quando o boleto é gerado', n: 'Fatura disponível', c: ['SMS', 'E-mail'] }, { d: 'D-5', n: 'Lembrete', c: ['SMS'] }, { d: 'D-3', n: 'Lembrete', c: ['SMS', 'E-mail'] }, { d: 'D-1', n: 'Lembrete', c: ['SMS'] }] },
    { fase: 'venc', t: 'Vencimento', passos: [{ d: 'D0', n: 'Vence hoje', c: ['SMS', 'E-mail'] }] },
    { fase: 'atr', t: 'Atraso e bloqueio', passos: [
      { d: 'D+1', n: 'Fatura em aberto', c: ['SMS'] }, { d: 'D+4 · D+9', sub: 'PF · PJ · acesso ativo', n: 'Aviso de bloqueio', c: ['SMS', 'E-mail'] },
      { d: 'D+5 · D+10', sub: 'PF · PJ', n: 'Bloqueio do acesso ao aplicativo', c: [], tracejado: true }, { d: 'D+6 · D+11', sub: 'PF · PJ · bloqueado', n: 'Acesso bloqueado', c: ['SMS', 'E-mail'] }] },
    { fase: 'man', t: 'Ações manuais', passos: [
      { d: 'D+40', sub: '30 dias de bloqueio', n: 'Aviso de 30 dias de bloqueio', c: ['Manual'], pj: true }, { d: 'D+70*', sub: '60 dias de bloqueio', n: 'Notificação extrajudicial', c: ['Manual'], pj: true },
      { d: '3ª fatura*', sub: 'vencida em aberto', n: 'Cancelamento por inadimplência', c: ['Manual'] }, { d: '+7 dias', sub: 'após o cancelamento', n: 'Negativação', c: ['Manual'] }] },
  ];
  const FAIXAS_REGUA = [
    { x: 'D+1 a D+60', cor: 'f1', l: [['E-mail', 'toda terça'], ['Chat e ligação', 'terça a sexta']] }, { x: 'D+61 a D+180', cor: 'f2', l: [['E-mail', 'segunda, a cada 15 dias'], ['Chat e ligação', 'toda segunda']] },
    { x: 'D+181 a D+366', cor: 'f3', l: [['E-mail', 'todo dia 1'], ['Chat e ligação', '1x por mês, dias 1 a 5']] }, { x: 'D+367 em diante', cor: 'f4', l: [['E-mail', '2/1, 1/4, 1/7 e 1/10'], ['Chat e ligação', 'jan, abr, jul e out, dias 1 a 5']] },
  ];
  function secRegua() {
    const c = M.cob, fx = c && c.faixas;
    const S = section('regua', 'Régua de cobrança', 'PF e PJ · dias contados a partir do vencimento atual da fatura. Abaixo da régua: quais faixas de atraso mais recuperam.'); S.pending = [];
    const chip = (k) => h('span', { class: 'rg-chip rg-' + (k === 'SMS' ? 'sms' : k === 'E-mail' ? 'em' : 'man'), text: k });
    const linha = h('div', { class: 'rg' }, REGUA.map((f) => h('div', { class: 'rg-fase rg-f-' + f.fase, style: `--n:${f.passos.length}` },
      h('div', { class: 'rg-fh', text: f.t }),
      h('div', { class: 'rg-passos' }, f.passos.map((p) => h('div', { class: 'rg-p' + (p.tracejado ? ' tr' : '') },
        h('b', { class: 'rg-d', text: p.d }), p.sub ? h('span', { class: 'rg-s', text: p.sub }) : null, h('span', { class: 'rg-n', text: p.n }),
        h('span', { class: 'rg-cs' }, p.c.map(chip), p.pj ? h('span', { class: 'rg-chip rg-pj', text: 'Só PJ' }) : null)))))));
    S.rs.items.push({ type: 'bullets', title: 'Etapas da régua', lines: REGUA.map((f) => `${f.t}: ` + f.passos.map((p) => `${p.d} ${p.n}${p.c.length ? ' (' + p.c.join(', ') + ')' : ''}`).join(' · ')) });
    S.sec.append(card('Etapas da régua', h('div', null, h('div', { class: 'rg-leg' }, h('span', null, chip('SMS'), ' automático'), h('span', null, chip('E-mail'), ' automático'), h('span', null, chip('Manual'), ' e-mail manual')), linha),
      'SMS às 7h da manhã. E-mail no horário de envio atual. Todos os dias, inclusive fim de semana e feriado. * A data da notificação extrajudicial e a do cancelamento ainda estão em definição.'));
    S.sec.append(sub('Faixas de cobrança em atraso'));
    S.sec.append(h('div', { class: 'rg-faixas' }, FAIXAS_REGUA.map((f) => h('div', { class: 'rg-fx ' + f.cor }, h('h4', { text: f.x }), f.l.map(([a, b]) => h('p', null, h('span', { text: a }), h('b', { text: b })))))));
    S.rs.items.push({ type: 'bullets', title: 'Faixas de cobrança em atraso', lines: FAIXAS_REGUA.map((f) => `${f.x}: ` + f.l.map(([a, b]) => `${a} ${b}`).join('; ')) });
    S.sec.append(card('Quando o cliente paga', h('div', { class: 'rg-paga' },
      [['Pagamento identificado', 'Para quem ainda não foi negativado', ['SMS', 'E-mail']], ['Pagamento total após a negativação', 'Regularização e retirada do SPC em até 5 dias úteis', ['Manual']], ['Pagamento parcial após a negativação', 'Acordo: a restrição volta se uma parcela ficar em aberto', ['Manual']]]
        .map(([a, b, cs]) => h('div', { class: 'rg-pg' }, h('b', { text: a }), h('span', { text: b }), h('span', { class: 'rg-cs' }, cs.map(chip)))))));
    S.sec.append(sub('Resultado por faixa: onde a cobrança rende'));
    if (!fx || !fx.todos.length) { S.sec.append(note(S, 'Sem dados de cobrança para avaliar as faixas. Preencha as abas INADIMPLÊNCIA DETALHADA, DISCADOR VOZ e DISCADOR CHAT e atualize os dados.')); return S; }
    const t = fx.todos, melhor = t.slice().sort((a, b) => (b.pago || 0) - (a.pago || 0))[0], tot = sum(t, (f) => f.pago), pagosTot = sum(t, (f) => f.pagos), nTot = sum(t, (f) => f.n), vTot = sum(t, (f) => f.valor);
    S.sec.append(kpiGrid(S, [
      { l: 'Recuperado pela lista', v: F.brl(tot), d: `${F.pct(tot / (vTot || 1))} dos ${F.brl(vTot)} da lista · ${F.n(pagosTot)} de ${F.n(nTot)} clientes pagaram` },
      { l: 'Faixa que mais recupera', v: melhor ? melhor.x : '-', d: melhor ? `${F.brl(melhor.pago)} (${F.pct(melhor.partTotal)} do recuperado) · ${F.pct(melhor.pct)} dos clientes pagaram` : '', t: 'bom' },
      { l: 'Pagam em até 1 dia', v: F.pct(div2(sum(t, (f) => (f.ate1 || 0) * f.pagos), pagosTot)), d: 'dos que pagaram, contado da entrada na lista' },
      { l: 'Pagam em até 7 dias', v: F.pct(div2(sum(t, (f) => (f.ate7 || 0) * f.pagos), pagosTot)), d: 'dos que pagaram, contado da entrada na lista' },
    ]));
    const cols = (tp) => [{ h: 'Faixa (atraso na entrada)', f: (r) => r.x }, { h: 'Clientes', n: 1, f: (r) => F.n(r.n) }, { h: 'Pagaram', n: 1, f: (r) => `${F.n(r.pagos)} (${F.pct(r.pct)})` }, { h: 'Valor na lista', n: 1, f: (r) => F.brl(r.valor) }, { h: 'Recuperado', n: 1, f: (r) => F.brl(r.pago), tone: (r) => (r.pago > 0 ? 'bom' : 'neu'), heat: (r) => r.pago }, { h: '% do valor', n: 1, f: (r) => F.pct(r.pctValor) }, { h: '% do total recuperado', n: 1, f: (r) => F.pct(r.partTotal) }, { h: 'Dias até pagar', n: 1, f: (r) => (r.dias == null ? '-' : F.n1(r.dias)) }, { h: 'Pagaram em até 3 dias', n: 1, f: (r) => (r.ate3 == null ? '-' : F.pct(r.ate3)) }, { h: 'Contatos por cliente', n: 1, f: (r) => (tp === 'PJ' ? '-' : F.n1(r.contatos || 0)) }];
    const nomes = FAIXAS_REGUA.map((f) => f.x);
    const rows = nomes.map((x) => ({ x, pf: (fx.PF.find((y) => y.x === x) || {}).pago || 0, pj: (fx.PJ.find((y) => y.x === x) || {}).pago || 0 })).filter((r, i) => r.pf || r.pj || i < 3);
    S.sec.append(chartCard(S, 'Valor recuperado por faixa de atraso', (el) => C.bars(el, { rows, series: [{ key: 'pf', label: 'PF', color: PAL.violeta }, { key: 'pj', label: 'PJ', color: PAL.laranja }], fmt: F.brlC, fmtTip: F.brl, xfmt: (x) => x, label: 'Valor recuperado por faixa de atraso, PF e PJ' }), { legend: [['PF', PAL.violeta], ['PJ', PAL.laranja]], nota: 'Valor pago na ARRECADAÇÃO DETALHADA, limitado ao valor da dívida na lista.' }));
    S.sec.append(tableCard(S, 'Pessoa física: resultado por faixa', cols('PF'), fx.PF, { max: 6 }));
    if (fx.PJ.length) S.sec.append(tableCard(S, 'PJ: resultado por faixa', cols('PJ'), fx.PJ, { max: 6, nota: 'PJ é cobrado manualmente (sem discador), por isso não há contatos por cliente.' }));
    S.sec.append(text(S, [
      'A faixa é o atraso do cliente no dia em que entrou na lista de inadimplentes. Ela aproxima os dias de atraso da régua, mas não é exatamente D+ contado do vencimento da fatura.',
      `Valor recuperado = o que o cliente pagou na ARRECADAÇÃO DETALHADA depois de entrar na lista (inclusive quem está sem código e foi achado pelo nome). Pagamento de R$ 0,00 não conta.`,
      'Com os dados atuais dá para comparar as faixas, mas não as etapas individuais (SMS em D+1, aviso de bloqueio, bloqueio do acesso): faltam a data de vencimento da fatura e os disparos de SMS e e-mail. Com essas duas informações dá para ver em que dia depois do vencimento o pagamento salta.',
      'Quem recebeu mais contatos é, em geral, quem não pagou logo. Por isso "contatos por cliente" descreve a carga de cobrança de cada faixa, não o efeito dela.',
    ], 'Leitura e cuidados', { recolhido: true }));
    return S;
  }
  const div2 = (a, b) => (b ? a / b : null);
  const sum = (a, f) => a.reduce((acc, x) => acc + (f ? f(x) : x || 0), 0);

  /* ---------- 3. Clientes PJ ---------- */
  const sum2 = (rows) => rows.reduce((a, r) => a + r.delta, 0);
  function secPJ() {
    const S = section('pj', 'Clientes PJ', 'Quem pagou, quem parou, quem pagou a mais e o que pode cair no mês seguinte.');
    const b = A.pjBridge, rows = A.fimMesResumo.map((r) => ({ ...r, x: r.m }));
    const nameNode = (r) => h('span', null, r.nome, ' ', tagNodes(r.tags));
    const cols = (lab) => [colCod, colNome(), { h: lab.base, n: 1, f: (r) => F.brl(r.base) }, { h: lab.atual, n: 1, f: (r) => F.brl(r.atual) }, { h: 'Variação', n: 1, f: (r) => F.brlS(r.delta), tone: (r) => tone(r.delta, 1), heat: (r) => r.delta }];
    const kp = [{ l: 'Clientes PJ que pagaram', v: F.n(A.nPjPagantes), d: 'no período', rows: [['3 maiores', F.pct(A.top3)], ['10 maiores', F.pct(A.top10)]] }];
    if (b) kp.push({ l: 'Deixaram de pagar', v: F.n(b.parou.length - b.parouVoltaram.length), un: 'clientes', d: `${F.brlS(sum2(b.parou.filter((r) => !r.voltouEm)))} · ${F.n(b.parouVoltaram.length)} já voltaram a pagar`, t: 'ruim', rows: [['Ainda sem pagar', F.n(b.parouAguardando.length)], ['Pararam de vez', F.n(b.parouDeVez.length)], ['Voltaram a pagar depois', `${F.n(b.parouVoltaram.length)} · pagaram ${F.brl(b.parouVoltaram.reduce((acc, r) => acc + r.pagoNaVolta, 0))} ao voltar`]] },
      { l: 'Começaram ou voltaram a pagar', v: F.n(b.novo.length), un: 'clientes', d: F.brlS(b.total.novo), t: 'bom' },
      { l: 'Pagaram mais ou menos', v: F.brlS(b.total.mais + b.total.menos), d: `${F.n(b.mais.length)} pagaram mais · ${F.n(b.menos.length)} pagaram menos`, t: tone(b.total.mais + b.total.menos, 1) });
    S.sec.append(kpiGrid(S, kp));
    const g = [];
    if (b) { const lab = { base: F.per(A.cmp.base), atual: F.per(A.cmp.atual) };
      g.push(chartCard(S, 'Ponte da arrecadação PJ', (el) => C.waterfall(el, { steps: [{ label: lab.base, value: b.total.base, total: true }, { label: 'Pararam de pagar', value: b.total.parou }, { label: 'Pagaram menos', value: b.total.menos }, { label: 'Pagaram mais', value: b.total.mais }, { label: 'Novos pagantes', value: b.total.novo }, { label: lab.atual, value: b.total.atual, total: true }], label: 'Ponte da arrecadação PJ entre os períodos' }), { nota: 'O eixo não começa em zero para as variações aparecerem.' })); }
    g.push(chartCard(S, 'Maiores clientes PJ', (el) => C.hbar(el, { rows: A.top.slice(0, 10).map((c) => ({ label: c.nome, value: c.v, color: c.tags.includes('SVA') ? PAL.grafite : c.tags.length ? PAL.laranja : PAL.violeta, extra: [['Valor', F.brl(c.v)], ['% da arrecadação', F.pct(c.pct)], ['Meses pagando', String(c.meses)]].concat(c.tags.length ? [['Identificação', c.tags.join(', ')]] : []) })), fmt: F.brlC, share: false, label: 'Dez maiores clientes PJ' }), { H: 300, legend: [['Cliente PJ', PAL.violeta], ['Grupo Brisanet', PAL.laranja], ['SVA', PAL.grafite]] }));
    S.sec.append(grade(...g));
    S.sec.append(grade(
      chartCard(S, 'Resultado do PJ de um mês para o outro', (el) => C.bars(el, { rows: A.pjTrans.map((r) => ({ x: `${F.mesC(r.de).slice(0, 3)}→${F.mesC(r.para)}`, parou: r.b.total.parou, novo: r.b.total.novo, mais: r.b.total.mais, menos: r.b.total.menos })), series: [{ key: 'parou', label: 'Deixaram de pagar', color: PAL.laranja }, { key: 'menos', label: 'Pagaram menos', color: PAL.laranjaClaro }, { key: 'mais', label: 'Pagaram mais', color: PAL.violetaClaro }, { key: 'novo', label: 'Começaram ou voltaram', color: PAL.violeta }], fmt: F.brlC, fmtTip: F.brlS, xfmt: (x) => x, labels: false, label: 'Resultado do PJ entre meses' }), { legend: [['Deixaram de pagar', PAL.laranja], ['Pagaram menos', PAL.laranjaClaro], ['Pagaram mais', PAL.violetaClaro], ['Começaram ou voltaram', PAL.violeta]], nota: 'A soma das quatro barras de cada mês é a variação da arrecadação PJ (pela data de pagamento).' }),
      chartCard(S, 'PJ que pagaram no fim do mês e podem entrar no mês seguinte', (el) => C.bars(el, { rows, series: [{ key: 'v', label: 'Valor', color: PAL.laranja }], fmt: F.brlC, fmtTip: F.brl, label: 'Valor pago por PJ no fim do mês que entra no mês seguinte' }), { nota: 'O crédito no extrato cai no próximo dia útil (fins de semana e feriados, inclusive os do Ceará, empurram). O total do mês não muda: os clientes só são destacados.' })));
    const L = A.pjLive;
    if (L) {
      const mv = F.mes(L.m), baseTxt = F.per(A.ms) + (L.n > 1 ? ' (média por mês)' : ''), lab = { base: baseTxt, atual: `${mv} (até dia ${L.dia})` };
      const hab = (r) => (r.hab == null ? '-' : `dia ${Math.round(r.hab)} (entre ${Math.round(r.diaMin)} e ${Math.round(r.diaMax)})`);
      const sit = (r) => (r.hab == null ? 'Sem dia habitual' : r.atraso ? `Em atraso há ${F.n(r.diasAtraso)} dia(s)${r.foraJanela ? ' · fora da janela habitual' : ''}` : `No prazo (costuma pagar até o dia ${Math.round(r.diaMax)})`);
      const bt = (rows) => F.brl(sum2(rows));
      S.sec.append(note(S, `Comparação do mês em andamento (${mv}, extrato até o dia ${L.dia}) contra ${F.per(A.ms)}${L.n > 1 ? ', usando a média mensal do período' : ''}. ${mv} ainda não fechou: quem está "a menos" ou "sem pagar" pode pagar até o fim do mês.`));
      S.sec.append(tableCard(S, `Pagaram em ${F.per(A.ms)} e ainda não pagaram em ${mv} (${F.n(L.parou.length)} clientes · ${F.n(L.atrasados.length)} em atraso)`, [colCod, colNome(), { h: 'Costuma pagar', f: hab }, { h: 'Último pagamento', f: (r) => F.data(r.ultimo) }, { h: 'Pagou no período', n: 1, f: (r) => F.brl(r.base), tone: (r) => (r.atraso ? 'ruim' : 'neu'), heat: (r) => (r.atraso ? r.base : 0) }, { h: 'Situação', f: sit }], L.parou, { max: 10, nota: `Em atraso: já passou do dia em que o cliente costuma pagar. Em atraso: ${F.n(L.atrasados.length)} clientes, ${F.brl(-sum2(L.atrasados))}. No prazo: ${F.n(L.parou.length - L.atrasados.length)} clientes, ${F.brl(-sum2(L.parou.filter((r) => !r.atraso)))}. O valor é o que o cliente pagou no período, então é uma estimativa.` }));
      S.sec.append(tableCard(S, `Não pagaram em ${F.per(A.ms)} e já pagaram em ${mv}`, [colCod, colNome(), { h: 'Costuma pagar', f: hab }, { h: `Pagou em ${mv}`, n: 1, f: (r) => F.brl(r.atual), tone: () => 'bom', heat: (r) => r.atual }], L.novo, { max: 5, nota: `${F.n(L.novo.length)} clientes · ${bt(L.novo)}. Inclui clientes novos e os que voltaram a pagar.` }));
      S.sec.append(tableCard(S, `Pagaram menos em ${mv}`, cols(lab), L.menos.slice(0, 15), { max: 5, nota: `${F.n(L.menos.length)} clientes · ${bt(L.menos)}. Como ${mv} está em andamento, parte pode ser pagamento parcial.` }));
      S.sec.append(tableCard(S, `Pagaram mais em ${mv}`, cols(lab), L.mais.slice(0, 15), { max: 5, nota: `${F.n(L.mais.length)} clientes · ${bt(L.mais)}. ${F.n(L.igual)} clientes pagaram o mesmo valor.` }));
    } else if (b) {
      const lab = { base: F.per(A.cmp.base), atual: F.per(A.cmp.atual) };
      S.sec.append(tableCard(S, 'Pagaram no período anterior e deixaram de pagar', [colCod, colNome(), { h: 'Costuma pagar', f: (r) => (r.hab == null ? '-' : `dia ${Math.round(r.hab)} (entre ${Math.round(r.diaMin)} e ${Math.round(r.diaMax)})`) }, { h: 'Último pagamento', f: (r) => F.data(r.ultimo) }, { h: 'Deixou de entrar', n: 1, f: (r) => F.brl(-r.delta), tone: (r) => (r.voltouEm ? 'neu' : 'ruim'), heat: (r) => -r.delta }, { h: 'Situação', f: (r) => r.sit || '-' }], b.parou.slice().sort((x, y) => (x.voltouEm ? 1 : 0) - (y.voltouEm ? 1 : 0) || x.delta - y.delta).slice(0, 15), { max: 5 }));
      S.sec.append(tableCard(S, 'Pagaram menos', cols(lab), b.menos.slice(0, 15), { max: 5 }));
      S.sec.append(tableCard(S, 'Pagaram mais', cols(lab), b.mais.slice(0, 15), { max: 5 }));
      S.sec.append(tableCard(S, 'Novos pagantes (não pagaram no período anterior)', cols(lab), b.novo.slice(0, 15), { max: 5 }));
    } else S.sec.append(note(S, 'Escolha um período com pelo menos 2 meses (ou um mês que tenha mês anterior) para ver a ponte e as listas de quem parou ou pagou a mais.'));
    const cel = (o) => (o.n ? `${F.n(o.n)} · ${F.brl(-o.v)}` : '-');
    S.sec.append(tableCard(S, 'Quem deixou de pagar de um mês para o outro', [{ h: 'Transição', f: (r) => `${F.mesC(r.de)} para ${F.mesC(r.para)}${r.parcial ? ' (em andamento)' : ''}` }, { h: 'Deixaram de pagar', f: (r) => cel({ n: r.b.parou.length, v: r.b.total.parou }) }, { h: 'Voltaram a pagar depois (valor pago na volta)', f: (r) => (r.voltaram.n ? `${F.n(r.voltaram.n)} · ${F.brl(r.voltaram.volta)}` : '-') }, { h: 'Pararam de vez', f: (r) => cel(r.deVez) }, { h: 'Ainda sem pagar no último mês', f: (r) => cel(r.aguardando) }], A.pjTrans, { max: 4, nota: 'Cada célula mostra a quantidade de clientes e o valor que pagavam no mês anterior (a queda). Em "Voltaram a pagar depois", o valor é o que eles pagaram no mês em que voltaram. "Pararam de vez": não pagaram em nenhum mês seguinte da base.' }));
    const mesesPJ = FM.mesesComPagamento(M), padPJ = M.vigente ? M.vigente.m : mesesPJ[mesesPJ.length - 1], pm = {};
    const pjm = (m) => pm[m] || (pm[m] = FM.pjPorMes(M, m)), emAnd = (m) => M.parcial === m ? ' O mês ainda está em andamento: os números mudam a cada atualização.' : '';
    S.sec.append(tableMes(S, 'Pagamentos acima do padrão do próprio cliente', mesesPJ, padPJ, (m) => ({ cols: [colCod, colNome(), { h: 'Pagou', n: 1, f: (r) => F.brl(r.valor) }, { h: 'Média nos outros meses', n: 1, f: (r) => F.brl(r.media) }, { h: 'Acima da média', n: 1, f: (r) => F.brlS(r.excesso), heat: (r) => r.excesso }], rows: pjm(m).atipicos.slice(0, 15),
      o: { max: 5, vazio: 'Nenhum pagamento PJ ficou 50% acima da média do cliente neste mês (diferença mínima de R$ 500).', nota: 'Critério: pagamento maior que 1,5 vez a média dos outros meses fechados do cliente, com diferença de pelo menos R$ 500. Pode ser fatura acumulada ou cobrança extra.' + emAnd(m) } })));
    S.sec.append(tableMes(S, 'Mudança no dia habitual de pagamento (PJ)', mesesPJ, padPJ, (m) => ({ cols: [colCod, colNome(), { h: 'Dia habitual', n: 1, f: (r) => F.n1(r.hab) }, { h: 'Dia em que pagou', n: 1, f: (r) => F.n1(r.dia) }, { h: 'Diferença (dias)', n: 1, f: (r) => F.nS(Math.round(r.dif)) }, { h: 'Valor', n: 1, f: (r) => F.brl(r.valor) }], rows: pjm(m).mudaDia.slice(0, 20),
      o: { max: 5, vazio: 'Nenhum cliente PJ mudou o dia habitual de pagamento em 7 dias ou mais neste mês.', nota: 'Dia habitual = média do dia do mês em que o cliente pagou nos outros meses fechados (clientes com pelo menos 2 outros meses). Quem antecipa ou atrasa pode parecer que "parou" ou "pagou a mais" na virada do mês.' + emAnd(m) } })));
    S.sec.append(tableMes(S, 'Clientes PJ de fim de mês', mesesPJ, padPJ, (m) => ({ cols: [{ h: 'Data do pagamento', f: (r) => F.data(r.d) }, colCod, colNome(), { h: 'Valor', n: 1, f: (r) => F.brl(r.v), heat: (r) => r.v }, { h: 'Entra no extrato em', f: (r) => F.data(r.extrato) }], rows: pjm(m).fimMes.slice(0, 40),
      o: { max: 6, vazio: 'Nenhum pagamento PJ de fim de mês (crédito só no mês seguinte) neste mês.' + emAnd(m), nota: pjm(m).fimMes.length ? `${F.n(pjm(m).fimMesClientes)} clientes · ${F.brl(pjm(m).fimMesTotal)} entram no extrato do mês seguinte.${pjm(m).fimMes.length > 40 ? ' Mostrando os 40 maiores.' : ''}` : '' } })));
    S.sec.append(tableCard(S, 'Valores dos maiores clientes PJ', [colCod, colNome(), { h: 'Valor', n: 1, f: (r) => F.brl(r.v), heat: (r) => r.v }, { h: '% da arrecadação', n: 1, f: (r) => F.pct(r.pct) }, { h: 'Meses pagando', n: 1, f: (r) => F.n(r.meses) }], A.top.slice(0, 10), { max: 6 }));
    return S;
  }

  /* ---------- 4. Risco e recuperação ---------- */
  function secRisco() {
    const ult = mesFechado(), prev = prevDe(ult), k = A.k, pr = prev ? ` vs ${mesAbrev(prev.m)}` : '', sp = A.spc;
    const S = section('risco', 'Risco e recuperação', 'Inadimplência, quanto se recupera, SPC, descontos e perda de equipamentos.');
    const rec = (s) => (s && s.inadIni ? s.recup / s.inadIni : null), rows = linhas().map((s) => ({ ...s, recupPct: rec(s) }));
    S.sec.append(kpiGrid(S, [
      (() => { const q = emAnd('inadAb'); return q && q.inadAbPct != null ? { l: 'Inadimplência em aberto', v: F.brl(q.inadAb), tag: tagAnd(q), parcial: true, delta: dPP(q.inadAbPct, ult.inadAbPct, -1, `vs ${mesAbrev(ult.m)} fechado`), d: `${F.pct(q.inadAbPct)} do faturamento`, rows: [[`${mesAbrev(ult.m)} fechado`, F.brl(ult.inadAb)], ['Média do período', F.pct(k.inadAbPct)]], spark: A.serieT.map((s) => s.inadAb), alerta: true } : { l: 'Inadimplência em aberto', v: F.brl(ult.inadAb), tag: mesAbrev(ult.m), delta: prev && dPP(ult.inadAbPct, prev.inadAbPct, -1, pr), d: `${F.pct(ult.inadAbPct)} do faturamento`, rows: [['Média do período', F.pct(k.inadAbPct)]], spark: A.serieT.map((s) => s.inadAb), alerta: true }; })(),
      (() => { const q = emAnd('inadIni', true); return q && q.recup != null ? { ...parc(ult, q, { l: 'Recuperação da inadimplência', v: F.pct(rec(q)), key: 'recup', fechado: F.pct(rec(ult)), rows: [['Recuperado no mês', F.brl(q.recup)], ['Período', F.pct(k.recupPct)]] }), delta: dPP(rec(q), rec(ult), 1, `vs ${mesAbrev(ult.m)} fechado`), spark: rows.map((s) => s.recupPct) } : { l: 'Recuperação da inadimplência', v: F.pct(rec(ult)), tag: mesAbrev(ult.m), delta: prev && dPP(rec(ult), rec(prev), 1, pr), rows: [['Recuperado no mês', F.brl(ult.recup)], ['Período', F.pct(k.recupPct)]], spark: rows.map((s) => s.recupPct) }; })(),
      (() => { const q = emAnd('desc', true); return q ? { l: 'Descontos concedidos', v: F.brl(q.desc), tag: tagAnd(q), parcial: true, delta: dRel(q.desc, ult.desc, -1, `vs ${mesAbrev(ult.m)} fechado`), rows: [[`${mesAbrev(ult.m)} fechado`, F.brl(ult.desc)], ['Período', F.brl(A.descTotal)]], spark: A.serieT.map((s) => s.desc) } : { l: 'Descontos concedidos', v: F.brl(ult.desc), tag: mesAbrev(ult.m), delta: prev && dRel(ult.desc, prev.desc, -1, pr), rows: [['Período', F.brl(A.descTotal)], ['Lançamentos', F.n(A.descN)]], spark: A.serieT.map((s) => s.desc) }; })(),
      (() => { const q = emAnd('equip', true); return q ? { l: 'Equipamentos perdidos', v: F.brl(q.equip), tag: tagAnd(q), parcial: true, delta: dRel(q.equip, ult.equip, -1, `vs ${mesAbrev(ult.m)} fechado`), rows: [[`${mesAbrev(ult.m)} fechado`, F.brl(ult.equip)], ['Período', F.brl(A.equipTotal)]], spark: A.serieT.map((s) => s.equip) } : { l: 'Equipamentos perdidos', v: F.brl(ult.equip), tag: mesAbrev(ult.m), delta: prev && dRel(ult.equip, prev.equip, -1, pr), rows: [['Período', F.brl(A.equipTotal)], ['Aparelhos', F.n(A.equipN)]], spark: A.serieT.map((s) => s.equip) }; })(),
      (() => { const q = emAnd('spcIncN', true); return q ? parc(ult, q, { l: 'SPC: inclusões', v: F.n(q.spcIncN), key: 'spcIncN', bom: -1, d: F.brl(q.spcInc), fechado: F.n(ult.spcIncN), rows: [['Período', `${F.n(sp.inc.length)} · ${F.brl(sp.incV)}`]] }) : { l: 'SPC: inclusões', v: F.n(ult.spcIncN), tag: mesAbrev(ult.m), delta: prev && dRel(ult.spcIncN, prev.spcIncN, -1, pr), d: F.brl(ult.spcInc), rows: [['Período', `${F.n(sp.inc.length)} · ${F.brl(sp.incV)}`]], spark: A.serieT.map((s) => s.spcIncN) }; })(),
      (() => { const q = emAnd('spcExcN', true); return q ? parc(ult, q, { l: 'SPC: exclusões (pagou)', v: F.n(q.spcExcN), key: 'spcExcN', bom: 1, d: F.brl(q.spcExc), fechado: F.n(ult.spcExcN), rows: [['Excluído ÷ incluído (período)', F.pct(sp.recPct)]] }) : { l: 'SPC: exclusões (pagou)', v: F.n(ult.spcExcN), tag: mesAbrev(ult.m), delta: prev && dRel(ult.spcExcN, prev.spcExcN, 1, pr), d: F.brl(ult.spcExc), rows: [['Excluído ÷ incluído (período)', F.pct(sp.recPct)]], spark: A.serieT.map((s) => s.spcExcN) }; })(),
    ]));
    S.sec.append(grade(
      chartCard(S, 'Inadimplência em aberto (% do faturamento)', (el) => C.line(el, { rows, zero: true, series: [{ key: 'inadAbPct', label: 'Em aberto', color: PAL.laranja, area: true }], fmt: (v) => F.pct(v), fmtTip: F.pct2, label: 'Inadimplência em aberto como percentual do faturamento' })),
      chartCard(S, 'Recuperação da inadimplência (%)', (el) => C.line(el, { rows, zero: true, series: [{ key: 'recupPct', label: 'Recuperado', color: PAL.violeta, area: true }], fmt: (v) => F.pct(v), fmtTip: F.pct, label: 'Percentual da inadimplência inicial recuperado' })),
      chartCard(S, 'Inadimplência inicial: recuperada x em aberto', (el) => C.bars(el, { rows, stacked: true, series: [{ key: 'recup', label: 'Recuperado depois', color: PAL.violeta }, { key: 'inadAb', label: 'Em aberto', color: PAL.laranja }], fmt: F.brlC, fmtTip: F.brl, label: 'Inadimplência inicial dividida em recuperado e em aberto' }), { legend: [['Recuperado depois', PAL.violeta], ['Em aberto', PAL.laranja]] }),
      chartCard(S, 'Em aberto: pessoa física x PJ', (el) => C.bars(el, { rows, pct100: true, series: [{ key: 'inadPf', label: 'Pessoa física', color: PAL.violeta }, { key: 'inadPj', label: 'PJ', color: PAL.violetaClaro }], fmt: F.brlC, fmtTip: F.brl, labels: false, label: 'Inadimplência em aberto por segmento' }), { legend: [['Pessoa física', PAL.violeta], ['PJ', PAL.violetaClaro]] })));
    S.sec.append(sub('Descontos e equipamentos'));
    S.sec.append(grade(
      chartCard(S, 'Descontos concedidos por mês', (el) => C.bars(el, { rows, series: [{ key: 'desc', label: 'Valor', color: PAL.laranja }], fmt: F.brlC, fmtTip: F.brl, label: 'Descontos concedidos por mês' }), { nota: A.descAtipico.length ? `${F.mes(A.descAtipico[0].m)} destoa dos demais meses.` : '' }),
      chartCard(S, 'Motivos dos descontos', (el) => C.hbar(el, { rows: A.descMotivos.slice(0, 8).map((x) => ({ label: x.k, value: x.v, extra: [['Valor', F.brl(x.v)], ['Lançamentos', F.n(x.n)]] })), fmt: F.brlC, share: true, heat: true, label: 'Motivos dos descontos' }), { H: 250 }),
      chartCard(S, 'Equipamentos perdidos por mês', (el) => C.bars(el, { rows, series: [{ key: 'equip', label: 'Valor perdido', color: PAL.laranja }], fmt: F.brlC, fmtTip: F.brl, label: 'Valor de equipamentos perdidos por mês' })),
      chartCard(S, 'Motivos da perda de equipamento', (el) => C.hbar(el, { rows: A.equipMotivos.slice(0, 8).map((x) => ({ label: x.k, value: x.v, extra: [['Valor', F.brl(x.v)], ['Aparelhos', F.n(x.n)]] })), fmt: F.brlC, share: true, heat: true, label: 'Motivos da perda de equipamento' }), { H: 250 })));
    S.sec.append(sub('SPC e pagamentos de R$ 0,00'));
    S.sec.append(grade3(
      chartCard(S, 'SPC: incluído x excluído', (el) => C.bars(el, { rows, series: [{ key: 'spcInc', label: 'Incluído', color: PAL.laranja }, { key: 'spcExc', label: 'Excluído (pago)', color: PAL.violeta }], fmt: F.brlC, fmtTip: F.brl, label: 'Valores incluídos e excluídos do SPC por mês' }), { legend: [['Incluído', PAL.laranja], ['Excluído (pago)', PAL.violeta]] }),
      chartCard(S, 'Tempo de recuperação no SPC', (el) => C.donut(el, { rows: sp.faixas.map((f) => ({ label: f.k, value: f.n })), fmt: F.n, valores: true, centro: { t: F.n(sp.exc.length), s: 'exclusões' }, label: 'Exclusões do SPC por tempo de recuperação' }), { H: 210 }),
      chartCard(S, 'Pagamentos de R$ 0,00 por mês', (el) => C.bars(el, { rows, series: [{ key: 'zeros', label: 'Lançamentos de R$ 0,00', color: PAL.violeta }], fmt: F.n, label: 'Pagamentos de R$ 0,00 por mês' }), { nota: `${F.n(A.zerosTotal)} lançamentos no período (${F.pct(A.zerosPct)} dos pagamentos).` })));
    S.sec.append(tableCard(S, 'Maiores descontos por cliente', [colCod, colNome(), { h: 'Descontos', n: 1, f: (r) => F.n(r.n) }, { h: 'Valor', n: 1, f: (r) => F.brl(r.v), heat: (r) => r.v }], A.descClientes, { vazio: 'Nenhum desconto no período.', max: 5 }));
    S.sec.append(tableCard(S, 'Exclusões do SPC por tempo de recuperação', [{ h: 'Faixa', f: (r) => r.k }, { h: 'Exclusões', n: 1, f: (r) => F.n(r.n) }, { h: 'Valor', n: 1, f: (r) => F.brl(r.v), heat: (r) => r.v }], sp.faixas, { max: 6 }));
    const mesesZ = FM.mesesComPagamento(M), padZ = M.vigente ? M.vigente.m : mesesZ[mesesZ.length - 1];
    S.sec.append(tableMes(S, 'Pagamentos de R$ 0,00: quem entrou e quem saiu', mesesZ, padZ, (m) => {
      const d = FM.zerosDiff(M, m), sit = (x, s2) => ({ ...x, sit: s2 }), rows = d.novos.map((x) => sit(x, 'Novo (não tinha R$ 0,00 em ' + F.mesC(d.ant) + ')')).concat(d.saiu.map((x) => sit(x, 'Saiu (tinha em ' + F.mesC(d.ant) + ', não tem em ' + F.mesC(m) + ')')));
      return { cols: [{ h: 'Situação', f: (r) => r.sit, cls: 'sit' }, colCod, colNome(), { h: 'Tipo', f: (r) => r.tipo }, { h: 'Lançamentos', n: 1, f: (r) => F.n(r.n) }, { h: 'Cancelado', f: (r) => (r.contingente ? 'contingente' : r.cancelado ? 'sim' : 'não') }, { h: 'Justificativa', f: (r) => r.just || '-' }], rows,
        o: { max: 8, vazio: d.temAnterior ? `Nenhuma mudança em relação a ${F.mes(d.ant)}.` : `Não há pagamentos em ${F.mes(d.ant)} para comparar.`, nota: `${F.n(d.total)} clientes com R$ 0,00 em ${F.mes(m)} (${F.n(d.totalAnt)} em ${F.mes(d.ant)}): ${F.n(d.novos.length)} novos e ${F.n(d.saiu.length)} que saíram.${d.parcial ? ' Mês em andamento.' : ''}` } };
    }));
    S.sec.append(tableCard(S, 'Clientes com mais lançamentos de R$ 0,00', [colCod, colNome(), { h: 'Tipo', f: (r) => r.tipo }, { h: 'Lançamentos', n: 1, f: (r) => F.n(r.nPer), heat: (r) => r.nPer }, { h: 'Só R$ 0,00 no período', f: (r) => (r.soZero ? 'sim' : 'não') }, { h: 'Cancelado', f: (r) => (r.contingente ? 'contingente' : r.cancelado ? 'sim' : 'não') }, { h: 'Justificativa', f: (r) => r.just || '-' }], A.zeros.slice(0, 20), { max: 5, nota: 'A justificativa vem da aba opcional JUSTIFICATIVAS (colunas codigo e justificativa).' }));
    return S;
  }

  /* ---------- 5. Crescimento e retenção ---------- */
  function secCrescimento() {
    const ult = mesFechado(), prev = prevDe(ult), k = A.k, pr = prev ? ` vs ${mesAbrev(prev.m)}` : '', p = A.perm;
    const S = section('crescimento', 'Crescimento e retenção', 'O que entra e o que sai da base: instalações, cancelamentos, churn e retenção.');
    S.sec.append(kpiGrid(S, [
      (() => { const q = emAnd('inst', true); return q ? parc(ult, q, { l: 'Instalações', v: F.n(q.inst), un: 'placas', key: 'inst', bom: 1, fechado: F.n(ult.inst), rows: [['Período', F.n(k.inst)], ['Média mensal', F.n(Math.round(k.inst / A.n))]] }) : { l: 'Instalações', v: F.n(ult.inst), un: 'placas', tag: mesAbrev(ult.m), delta: prev && dRel(ult.inst, prev.inst, 1, pr), rows: [['Período', F.n(k.inst)], ['Média mensal', F.n(Math.round(k.inst / A.n))]], spark: A.serieT.map((s) => s.inst) }; })(),
      (() => { const q = emAnd('cancel', true); return q ? parc(ult, q, { l: 'Cancelamentos', v: F.n(q.cancel), un: 'placas', key: 'cancel', bom: -1, alerta: true, fechado: F.n(ult.cancel), rows: [['Período', F.n(k.cancel)], ['Média mensal', F.n(Math.round(k.cancel / A.n))]] }) : { l: 'Cancelamentos', v: F.n(ult.cancel), un: 'placas', tag: mesAbrev(ult.m), delta: prev && dRel(ult.cancel, prev.cancel, -1, pr), rows: [['Período', F.n(k.cancel)], ['Média mensal', F.n(Math.round(k.cancel / A.n))]], spark: A.serieT.map((s) => s.cancel), alerta: true }; })(),
      (() => { const q = emAnd('inst', true) || emAnd('cancel', true); return q ? parc(ult, q, { l: 'Saldo de placas', v: F.nS(q.saldo), key: 'saldo', bom: 1, t: q.saldo >= 0 ? 'bom' : 'ruim', fechado: F.nS(ult.saldo), rows: [['Período', F.nS(k.inst - k.cancel)]] }) : { l: 'Saldo de placas', v: F.nS(ult.saldo), tag: mesAbrev(ult.m), delta: prev && dRel(ult.saldo, prev.saldo, 1, pr), t: ult.saldo >= 0 ? 'bom' : 'ruim', rows: [['Período', F.nS(k.inst - k.cancel)]], spark: A.serieT.map((s) => s.saldo) }; })(),
      (() => { const q = emAnd('churn', true); return q ? parc(ult, q, { l: 'Churn do mês', v: F.pct2(q.churn), key: 'churn', pp: true, bom: -1, alerta: true, fechado: F.pct2(ult.churn), rows: [['Média do período', F.pct2(k.churn)], ['Retenções no mês', F.n(q.ret)]] }) : { l: 'Churn do mês', v: F.pct2(ult.churn), tag: mesAbrev(ult.m), delta: prev && dPP(ult.churn, prev.churn, -1, pr), rows: [['Média do período', F.pct2(k.churn)], ['Retenções no mês', F.n(ult.ret)]], spark: A.serieT.map((s) => s.churn), alerta: true }; })(),
      (() => { const q = emAnd('cancelMens', true); return q ? parc(ult, q, { l: 'Mensalidade cancelada', v: F.brl(q.cancelMens), key: 'cancelMens', bom: -1, fechado: F.brl(ult.cancelMens), rows: [['Período', F.brl(A.serie.reduce((a, s) => a + (s.cancelMens || 0), 0))]] }) : { l: 'Mensalidade cancelada', v: F.brl(ult.cancelMens), tag: mesAbrev(ult.m), delta: prev && dRel(ult.cancelMens, prev.cancelMens, -1, pr), rows: [['Período', F.brl(A.serie.reduce((a, s) => a + (s.cancelMens || 0), 0))]], spark: A.serieT.map((s) => s.cancelMens) }; })(),
      { l: 'Permanência média dos cancelados', v: F.n1(p.todos.perm), un: 'meses', d: `${F.n(p.todos.n)} placas com data de ativação`, rows: [['Contingentes', F.n1(p.cont.perm) + ' meses'], ['Demais', F.n1(p.demais.perm) + ' meses']] },
    ]));
    if (A.picoCanc.length) A.picoCanc.forEach((pc) => {
      const t1 = pc.top[0], dest = h('div', { class: 'destaque' }, h('div', { class: 'd-n', text: F.n(pc.n) }),
        h('div', { class: 'd-t' }, h('b', { text: `Cancelamentos em ${F.mes(pc.m)}: ${F.n1(pc.mult)}× a média dos outros meses (${F.n(Math.round(pc.media))}).` }), h('div', { text: pc.concentrado ? `${F.pct(t1.pct)} vêm de um único cliente: ${t1.nome} (cód ${t1.cod}), com ${F.n(t1.n)} placas. Motivo principal: ${t1.motivo}. Plano: ${t1.plano}.` : `Espalhado em ${F.n(pc.clientes)} clientes: o maior concentra só ${F.pct(pc.top1)}. Principal motivo: ${pc.motivos[0].k} (${F.pct(pc.motivos[0].pct)}); plano: ${pc.planos[0].k} (${F.pct(pc.planos[0].pct)}); cidade: ${pc.cidades[0].k} (${F.pct(pc.cidades[0].pct)}).` }),
          h('ul', null, pc.top.slice(0, 3).map((t) => h('li', { text: `${t.nome} (cód ${t.cod}, ${t.tipo}): ${F.n(t.n)} placas, ${F.pct(t.pct)}` })))));
      S.rs.items.push({ type: 'bullets', title: `Alerta: cancelamentos em ${F.mes(pc.m)}`, lines: [`${F.n(pc.n)} placas, ${F.n1(pc.mult)}x a média de ${F.n(Math.round(pc.media))}.`, pc.concentrado ? `${F.pct(t1.pct)} de um cliente: ${t1.nome} (cod ${t1.cod}), ${F.n(t1.n)} placas, ${t1.motivo}.` : `Espalhado em ${F.n(pc.clientes)} clientes; o maior tem ${F.pct(pc.top1)}. Motivo principal: ${pc.motivos[0].k}.`] });
      S.sec.append(dest);
    });
    const picos = new Set(A.picoCanc.map((x) => x.m)), rows = linhas().map((s) => ({ ...s, _pico: picos.has(s.m) }));
    S.sec.append(grade(
      chartCard(S, 'Instalações x cancelamentos e saldo', (el) => C.bars(el, { rows, series: [{ key: 'inst', label: 'Instalações', color: PAL.violeta }, { key: 'cancel', label: 'Cancelamentos', color: PAL.violetaClaro }], line: { key: 'saldo', label: 'Saldo', color: PAL.laranja, fmt: F.n, fmtTip: F.nS }, colorFn: (r, s, i) => (s.key === 'cancel' && r._pico ? PAL.laranja : s.color), fmt: F.n, labels: false, H: 260, label: 'Instalações, cancelamentos e saldo por mês' }), { legend: [['Instalações', PAL.violeta], ['Cancelamentos', PAL.violetaClaro], ['Saldo de placas', PAL.laranja]].concat(picos.size ? [['Mês com pico de cancelamentos', PAL.laranja]] : []) }),
      chartCard(S, 'Churn mensal', (el) => C.bars(el, { rows, series: [{ key: 'churnPf', label: 'PF', color: PAL.violeta }, { key: 'churnPj', label: 'PJ', color: PAL.violetaClaro }], line: { key: 'churn', label: 'Geral', color: PAL.laranja, fmt: (v) => F.pct(v), fmtTip: F.pct2 }, fmt: (v) => F.pct(v), fmtTip: F.pct2, labels: false, H: 260, label: 'Churn mensal PF, PJ e geral' }), { legend: [['PF', PAL.violeta], ['PJ', PAL.violetaClaro], ['Geral', PAL.laranja]] })));
    S.sec.append(grade3(
      chartCard(S, 'Instalações por tipo', (el) => C.bars(el, { rows, stacked: true, series: [{ key: 'instPf', label: 'PF', color: PAL.violeta }, { key: 'instPj', label: 'PJ', color: PAL.violetaClaro }, { key: 'instBris', label: 'Brisanet', color: PAL.laranja }], fmt: F.n, label: 'Instalações por tipo de cliente' }), { legend: [['PF', PAL.violeta], ['PJ', PAL.violetaClaro], ['Brisanet', PAL.laranja]], nota: 'Cada linha da aba INSTALAÇÕES conta uma instalação, agrupada pela coluna Tipo (PF, PJ ou Brisanet) e pelo mês da data. Meses sem linhas do tipo Brisanet aparecem sem barra.' }),
      chartCard(S, 'Cancelamentos por tipo', (el) => C.bars(el, { rows, stacked: true, series: [{ key: 'cancelPf', label: 'PF', color: PAL.violeta }, { key: 'cancelPj', label: 'PJ', color: PAL.violetaClaro }, { key: 'cancelBris', label: 'Brisanet', color: PAL.laranja }], fmt: F.n, label: 'Cancelamentos por tipo de cliente' }), { legend: [['PF', PAL.violeta], ['PJ', PAL.violetaClaro], ['Brisanet', PAL.laranja]] }),
      chartCard(S, 'Mensalidade das placas canceladas', (el) => C.bars(el, { rows, series: [{ key: 'cancelMens', label: 'Mensalidade cancelada', color: PAL.laranja }], fmt: F.brlC, fmtTip: F.brl, label: 'Mensalidade das placas canceladas por mês' }), { nota: 'Soma da mensalidade das placas canceladas no mês (aba CANCELAMENTOS).' })));
    const mot = A.motivos.slice(0, 10), comp = A.cmp && A.cmp.tipo === 'periodo';
    S.sec.append(grade3(
      chartCard(S, 'Motivos de cancelamento', (el) => C.hbar(el, { rows: mot.map((x) => ({ label: x.k, value: x.n, extra: [['Placas', F.n(x.n)], ['Mensalidade', F.brl(x.v)]].concat(comp && x.nBase != null ? [['No comparativo', F.n(x.nBase)]] : []) })), fmt: F.n, share: true, heat: true, label: 'Motivos de cancelamento no período' }), { H: 290 }),
      chartCard(S, 'Cancelamentos por plano', (el) => C.donut(el, { rows: A.planos.slice(0, 6).map((x) => ({ label: x.k, value: x.n })), fmt: F.n, valores: true, centro: { t: F.n(A.cancTotal), s: 'placas' }, label: 'Cancelamentos por plano' }), { H: 220 }),
      chartCard(S, 'Retenção por motivo', (el) => C.hbar(el, { rows: A.retMotivos.slice(0, 8).map((x) => ({ label: x.k, value: x.n })), fmt: F.n, share: true, heat: true, label: 'Retenções por motivo' }), { H: 230 }),
      chartCard(S, 'Ranking: clientes com mais placas canceladas', (el) => C.hbar(el, { rows: A.cancClientes.slice(0, 8).map((x) => ({ label: x.nome, value: x.n, extra: [['Placas', F.n(x.n)], ['% dos cancelamentos', F.pct(x.n / A.cancTotal)], ['Mensalidade', F.brl(x.v)]] })), fmt: F.n, share: true, color: PAL.laranja, vazio: 'Nenhum cliente com 5 ou mais placas canceladas no período.', label: 'Clientes com mais placas canceladas' }), { H: 250 }),
      chartCard(S, 'Localização: cidades com mais cancelamentos', (el) => C.hbar(el, { rows: A.cidades.slice(0, 10).map((x) => ({ label: x.k, value: x.n, extra: [['Placas', F.n(x.n)], ['Mensalidade', F.brl(x.v)]] })), fmt: F.n, share: true, heat: true, color: PAL.laranja, label: 'Cidades com mais cancelamentos' }), { H: 290 }),
      chartCard(S, 'Instalações por plano', (el) => C.donut(el, { rows: A.instPlanos.slice(0, 6).map((x) => ({ label: x.k, value: x.n })), fmt: F.n, valores: true, centro: { t: F.n(k.inst), s: 'placas' }, label: 'Instalações por plano' }), { H: 220 })));
    S.sec.append(tableCard(S, 'Instalações x cancelamentos, mês a mês', [{ h: 'Mês', f: (r) => mesTxt(r.m) }, { h: 'Instalações', n: 1, f: (r) => F.n(r.inst) }, { h: 'Cancelamentos', n: 1, f: (r) => F.n(r.cancel) }, { h: 'Saldo de placas', n: 1, f: (r) => F.nS(r.saldo), tone: (r) => tone(r.saldo, 1) }, { h: 'Mensalidade cancelada', n: 1, f: (r) => F.brl(r.cancelMens) }, { h: 'Ativos (fim do mês)', n: 1, f: (r) => F.n(r.ativo) }, { h: 'Churn', n: 1, f: (r) => F.pct2(r.churn) }], A.serieT, { max: 4 }));
    S.sec.append(tableCard(S, 'Cancelamentos por motivo', [{ h: 'Motivo', f: (r) => r.k }, { h: 'Placas', n: 1, f: (r) => F.n(r.n), heat: (r) => r.n }].concat(comp ? [{ h: 'Comparativo', n: 1, f: (r) => (r.nBase == null ? '-' : F.n(r.nBase)) }] : []).concat([{ h: 'Mensalidade', n: 1, f: (r) => F.brl(r.v) }]), A.motivos.slice(0, 12), { max: 6, nota: comp ? 'Comparativo = placas no período de comparação.' : '' }));
    S.sec.append(tableCard(S, 'Cancelamentos por plano', [{ h: 'Plano', f: (r) => r.k }, { h: 'Placas', n: 1, f: (r) => F.n(r.n), heat: (r) => r.n }, { h: 'Mensalidade (soma)', n: 1, f: (r) => F.brl(r.v) }, { h: 'Mensalidade média', n: 1, f: (r) => F.brl(r.v / r.n) }], A.planos.slice(0, 10), { max: 6 }));
    S.sec.append(tableCard(S, 'Clientes PJ com muitas placas canceladas', [colCod, colNome(), { h: 'Placas', n: 1, f: (r) => F.n(r.n), heat: (r) => r.n }, { h: '% dos cancelamentos', n: 1, f: (r) => F.pct(r.n / A.cancTotal) }, { h: 'Mensalidade', n: 1, f: (r) => F.brl(r.v) }], A.cancClientes.slice(0, 10), { max: 6, vazio: 'Nenhum cliente com 5 ou mais placas canceladas no período.', nota: 'Um único cliente com muitas placas pode explicar sozinho um mês com cancelamentos acima do normal.' }));
    return S;
  }

  /* ---------- 6. Permanência e CLV (faz parte da página Crescimento e retenção) ---------- */
  function secPerm() {
    const S = section('permanencia', 'Permanência e CLV dos cancelados', 'Quanto tempo o cliente ficou e quanto pagou antes de cancelar.');
    const p = A.perm, cc = p.cont, dd = p.demais, rows = p.faixas.map((f) => ({ ...f, x: f.faixa }));
    S.sec.append(kpiGrid(S, [
      { l: 'CLV médio por placa: contingentes', v: F.brl(cc.clvMedio), d: `total ${F.brl(cc.clvTotal)}`, rows: [['Permanência', F.n1(cc.perm) + ' meses'], ['Placas', F.n(cc.n)]] },
      { l: 'CLV médio por placa: demais', v: F.brl(dd.clvMedio), d: `total ${F.brl(dd.clvTotal)}`, rows: [['Permanência', F.n1(dd.perm) + ' meses'], ['Placas', F.n(dd.n)]] },
      { l: 'Mensalidade média: contingentes', v: F.brl(cc.mens), d: `demais ${F.brl(dd.mens)}` },
    ]));
    S.sec.append(grade(
      chartCard(S, 'Em que faixa de permanência o cliente cancela', (el) => C.bars(el, { rows, series: [{ key: 'pctDemais', label: 'Demais cancelados', color: PAL.violeta }, { key: 'pctCont', label: 'Contingentes', color: PAL.laranja }], fmt: (v) => F.pct(v), fmtTip: F.pct, xfmt: (x) => x, label: 'Distribuição dos cancelados por faixa de permanência' }), { legend: [['Demais cancelados', PAL.violeta], ['Contingentes', PAL.laranja]] }),
      chartCard(S, 'Permanência média por plano', (el) => C.hbar(el, { rows: p.planos.map((x) => ({ label: x.k, value: x.perm, extra: [['Permanência média', F.n1(x.perm) + ' meses'], ['Placas', F.n(x.n)], ['CLV médio', F.brl(x.clv)]] })), fmt: (v) => F.n1(v) + ' m', heat: true, label: 'Permanência média por plano' }), { H: 250 })));
    S.sec.append(tableCard(S, 'Por plano', [{ h: 'Plano', f: (r) => r.k }, { h: 'Placas', n: 1, f: (r) => F.n(r.n) }, { h: 'Permanência média (meses)', n: 1, f: (r) => F.n1(r.perm) }, { h: 'CLV médio', n: 1, f: (r) => F.brl(r.clv) }, { h: 'Mensalidade média', n: 1, f: (r) => F.brl(r.mens) }], p.planos, { max: 5 }));
    S.sec.append(tableCard(S, 'Por motivo de cancelamento', [{ h: 'Motivo', f: (r) => r.k }, { h: 'Placas', n: 1, f: (r) => F.n(r.n) }, { h: 'Permanência média (meses)', n: 1, f: (r) => F.n1(r.perm) }, { h: 'CLV médio', n: 1, f: (r) => F.brl(r.clv) }], p.motivos, { max: 5 }));
    S.sec.append(note(S, `${F.n(p.semDado)} placas canceladas no período ficaram fora desta análise por não terem data de ativação (por exemplo, cancelamentos Brisanet). Permanência = meses entre a ativação e o cancelamento, pelas datas; a coluna tempo_medio_permanencia da planilha não é usada. CLV = quanto o cliente pagou enquanto esteve na base.`));
    return S;
  }

  /* ---------- 7. Ritmo do mês (inclui o mês em andamento) ---------- */
  function secRitmo() {
    const S = section('ritmo', 'Ritmo de arrecadação', 'Como a arrecadação se distribui pelos dias do mês e para onde o mês em andamento caminha.');
    const r = A.ritmo, v = M.vigente, rows = linhas();
    const mesesR = Object.keys(M.ext || {}).sort(), padR = mesesR.includes(mesCardEf()) ? mesCardEf() : v ? v.m : mesesR[mesesR.length - 1];
    /* bloco do mês escolhido: cards + gráfico acumulado x mês anterior (+ projeção no mês corrente); o relatório usa o mês padrão */
    const blocoRitmo = (S2, m) => {
      const e = M.ext[m], ant = U.addM(m, -1), ea = M.ext[ant], vg = v && v.m === m ? v : null, nd = U.daysIn(m);
      const dia = vg ? vg.dia : Math.max(...Object.keys(e.porDia).map(Number)), cum = (po, upto) => { const o = []; let acc = 0; for (let d = 1; d <= 31; d++) { acc += (po && po[d]) || 0; o.push(d <= upto ? acc : null); } return o; };
      const cn = cum(e.porDia, dia), ca = ea ? cum(ea.porDia, 31) : [], antAte = ea ? ca[dia - 1] : null, antTotal = ea ? ea.total : null, tot = cn[dia - 1], emAnd2 = !!vg && vg.parcial;
      const pv = emAnd2 ? M._projV : null, proj = pv && pv.pad ? pv.pad : vg && vg.projecao;
      const itens = [];
      if (emAnd2) {
        itens.push({ l: `Arrecadado em ${mesAbrev(m)}`, v: F.brl(tot), tag: `até ${diaMes(vg.ate)}`, parcial: true, delta: dRel(tot, antAte, 1, `vs ${mesAbrev(ant)} até o dia ${dia}`), rows: [['Boleto + transferência', F.brl(e.boleto)], ['Cartão', F.brl(e.cartao)]] });
        itens.push({ l: 'Projeção de fechamento', v: proj ? F.brl(proj) : '-', tag: mesAbrev(m), parcial: true, delta: proj && antTotal ? dRel(proj, antTotal, 1, `vs ${mesAbrev(ant)} fechado`) : null, d: vg.fracao ? `Até o dia ${dia} costuma entrar ${F.pct(vg.fracao)} do mês` : '' });
      } else {
        itens.push({ l: `Arrecadado em ${mesAbrev(m)}`, v: F.brl(tot), tag: mesAbrev(m), delta: antTotal ? dRel(tot, antTotal, 1, `vs ${mesAbrev(ant)} fechado`) : null, rows: [['Boleto + transferência', F.brl(e.boleto)], ['Cartão', F.brl(e.cartao)]] });
        const q = (() => { try { return FM.projecaoMes(M, m, 16); } catch (x) { return null; } })();
        itens.push({ l: 'Projeção feita no dia 16', v: q ? F.brl(q.pad) : '-', tag: mesAbrev(m), d: q ? `Erro de ${F.pctS((q.pad - tot) / tot)} contra o fechamento (${F.brl(tot)})` : 'Sem histórico suficiente para projetar' });
      }
      itens.push({ l: `${mesAbrev(ant)} fechado`, v: antTotal ? F.brl(antTotal) : '-', d: antAte != null ? `${F.brl(antAte)} até o dia ${dia}` : '' });
      const tr = emAnd2 && pv && pv.pad ? FM.trajetoria(vg, pv.pad) : [], trm = Object.fromEntries(tr.map((q) => [q.d, q.v]));
      const dias = []; for (let d = 1; d <= nd; d++) dias.push({ x: String(d), nov: cn[d - 1], ant: ca[d - 1] != null ? ca[d - 1] : null, proj: trm[d] != null ? trm[d] : null });
      const el = h('div');
      el.append(kpiGrid(S2, itens, `Ritmo de ${F.mes(m)}`, true));
      el.append(grade(chartCard(S2, `${F.mes(m)} acumulado x ${F.mes(ant)}`, (box) => C.line(box, { rows: dias, zero: true, series: [{ key: 'ant', label: F.mes(ant), color: PAL.violetaClaro, area: true }, { key: 'nov', label: F.mes(m), color: PAL.laranja }].concat(tr.length ? [{ key: 'proj', label: `Projeção de ${F.mes(m)}`, color: PAL.grafite, dash: '5 4' }] : []), fmt: F.brlC, fmtTip: F.brl, xfmt: (x) => x, label: `Arrecadação acumulada em ${F.mes(m)} e em ${F.mes(ant)}` }), { legend: [[F.mes(ant), PAL.violetaClaro], [F.mes(m), PAL.laranja]].concat(tr.length ? [[`Projeção de ${F.mes(m)}`, PAL.grafite]] : []), nota: 'Acumulado do extrato, dia a dia.' + (tr.length ? ' A linha tracejada segue a curva média de entrada do mês e termina na projeção de fechamento.' : '') }),
        chartCard(S2, 'Quanto da arrecadação entra até cada dia (média dos meses)', (box) => C.line(box, { rows: r.curva.map((x, i) => ({ x: String(i + 1), v: x })), zero: true, series: [{ key: 'v', label: '% acumulado', color: PAL.violeta, area: true }], fmt: (x) => F.pct(x), fmtTip: F.pct, xfmt: (x) => x, labels: false, label: 'Percentual acumulado da arrecadação por dia do mês' }), { nota: 'Média dos meses completos, pelas datas de pagamento.' })));
      return el;
    };
    if (mesesR.length) {
      const sel = h('select', { class: 'sel-mes', 'aria-label': 'Mês do ritmo' }, mesesR.slice().reverse().map((m) => { const o = h('option', { value: m, text: F.mes(m) + (v && v.m === m && v.parcial ? ' (em andamento)' : '') }); if (m === padR) o.selected = true; return o; }));
      let atual = blocoRitmo(S, padR); const caixa = h('div', null, atual);
      sel.addEventListener('change', () => { const S2 = { rs: { items: [] }, pending: [] }, novo = blocoRitmo(S2, sel.value); atual.replaceWith(novo); atual = novo; S2.pending.forEach((f) => f()); });
      S.sec.append(h('div', { class: 'tab-sel' }, h('label', { class: 'sel-l' }, h('span', { text: 'Mês: ' }), sel), caixa));
    } else S.sec.append(note(S, 'Sem dados de extrato para o ritmo.'));
    S.sec.append(grade(
      chartCard(S, 'Valor médio recebido por dia da semana', (el) => C.bars(el, { rows: r.semana.map((x) => ({ ...x, x: x.dia })), series: [{ key: 'media', label: 'Média por dia', color: PAL.laranja }], fmt: F.brlC, fmtTip: F.brl, xfmt: (x) => x, label: 'Valor médio recebido por dia da semana' }), { nota: 'Média dos dias, nos meses completos.' }),
      chartCard(S, 'Arrecadação por dia útil', (el) => C.bars(el, { rows, series: [{ key: 'arrDiaUtil', label: 'Arrecadação por dia útil', color: PAL.violeta }], fmt: F.brlC, fmtTip: F.brl, label: 'Arrecadação por dia útil em cada mês' }), { nota: 'Arrecadação do mês (extrato) dividida pelos dias úteis, sem fins de semana e feriados.' })));
    S.sec.append(tableCard(S, 'Dias úteis e arrecadação por dia útil', [{ h: 'Mês', f: (x) => F.mes(x.m) }, { h: 'Dias úteis', n: 1, f: (x) => F.n(x.diasUteis) }, { h: 'Arrecadação', n: 1, f: (x) => F.brl(x.arr) }, { h: 'Por dia útil', n: 1, f: (x) => F.brl(x.arrDiaUtil) }, { h: 'Var. vs mês anterior', n: 1, f: (x) => F.pctS(x.varDiaUtil), tone: (x) => tone(x.varDiaUtil, 1) }], A.serieT, { max: 4 }));
    S.sec.append(tableCard(S, '1 a 15 x 16 a 31', [{ h: 'Mês', f: (x) => F.mes(x.m) }, { h: '1 a 15', n: 1, f: (x) => F.brl(x.h1) }, { h: '16 a 31', n: 1, f: (x) => F.brl(x.h2) }, { h: '% na 1ª quinzena', n: 1, f: (x) => F.pct(x.pct1) }], r.meses, { max: 4, nota: `Média: ${F.brl(r.mediaH1)} na 1ª quinzena e ${F.brl(r.mediaH2)} na 2ª (${F.pct(r.mediaPct1)} na 1ª).` }));
    return S;
  }

  function secContingentes() {
    const S = section('contingentes', 'Contingentes: perda de arrecadação', 'Clientes com 3 mensalidades em atraso que serão cancelados por inadimplência, e o que se recupera depois.'); S.pending = [];
    const c = A.cont, rows = A.contSerie.map((s) => ({ ...s, x: s.m }));
    const tot = c.nPagou + c.nReativou + c.nSem, pc = (n) => (tot ? F.pct(n / tot) : '-'), dv = c.recup + c.semRecup;
    S.sec.append(sub('Quem foi cancelado por contingência'));
    S.sec.append(kpiGrid(S, [
      { l: 'Clientes cancelados', v: F.n(c.clientes), d: `clientes distintos · ${F.n(c.episodios)} cancelamentos · ${F.n(c.placas)} placas`, rows: [['Clientes', 'pessoas ou empresas diferentes'], ['Cancelamentos', 'um cliente pode cancelar mais de uma vez (intervalo maior que 30 dias)'], ['Placas', 'linhas de cancelamento (um cliente tem várias placas)']].concat( [['Meses em atraso antes de cancelar', F.n1(c.mediaMesesAtraso) + ' (média)'], ['Ainda em carteira, a cancelar', c.estoqueFim == null ? '-' : F.n(c.estoqueFim)]]) },
      { l: 'Dívida estimada', v: F.brl(c.atraso), d: 'mensalidade × meses em atraso, até o cancelamento. "Recuperada" = o que o cliente pagou depois do cancelamento (aba ARRECADAÇÃO DETALHADA), limitado à dívida', rows: [['Recuperada depois', `${F.brl(c.recup)} (${F.pct(c.recup / (dv || 1))})`], ['Sem recuperação', `${F.brl(c.semRecup)} (${F.pct(c.semRecup / (dv || 1))})`]], alerta: true },
      { l: 'Recuperação da dívida', v: F.pct(c.recup / (dv || 1)), d: `${F.brl(c.recup)} de ${F.brl(dv)}`, t: c.recup / (dv || 1) >= 0.5 ? 'bom' : 'ruim', rows: [['Mensalidades que deixaram de entrar em ' + F.per(A.ms), F.brl(c.naoEntrouPeriodo)]] },
    ], 'Contingentes: quem foi cancelado'));
    S.sec.append(sub(`O que aconteceu depois do cancelamento (${F.n(tot)} cancelamentos)`));
    S.sec.append(kpiGrid(S, [
      { l: 'Pagaram a dívida', v: F.n(c.nPagou), un: 'cancelamentos', d: `${pc(c.nPagou)} do total · pagaram em 1 mês`, t: 'bom', rows: [['Dívida desses cancelamentos', F.brl(c.dividaPagou)], ['Recuperado', F.brl(c.recupPagou)]] },
      { l: 'Reativaram', v: F.n(c.nReativou), un: 'cancelamentos', d: `${pc(c.nReativou)} do total · voltaram a pagar em 2 ou mais meses`, t: 'bom', rows: [['Mensalidade que voltou', F.brl(c.reativMens) + ' por mês'], ['Recuperado', F.brl(c.recupReativou)]] },
      { l: 'Sem pagamento depois', v: F.n(c.nSem), un: 'cancelamentos', d: `${pc(c.nSem)} do total`, t: 'ruim', rows: [['Dívida desses cancelamentos', F.brl(c.dividaSem)]] },
    ], 'Contingentes: depois do cancelamento'));
    S.sec.append(h('div', { class: 'grade g3' },
      chartCard(S, 'Mensalidades que deixaram de entrar por mês (clientes em atraso)', (el) => C.bars(el, { rows, series: [{ key: 'naoEntrou', label: 'Mensalidades em atraso', color: PAL.laranja }], fmt: F.brlC, fmtTip: F.brl, label: 'Mensalidades que deixaram de entrar por mês' }), { nota: 'Soma das mensalidades dos clientes que, naquele mês, já estavam sem pagar e ainda não tinham sido cancelados.' }),
      chartCard(S, 'Acumulado desde janeiro', (el) => C.line(el, { rows, zero: true, series: [{ key: 'acumulado', label: 'Acumulado', color: PAL.laranja }], fmt: F.brlC, fmtTip: F.brl, label: 'Acumulado das mensalidades que deixaram de entrar' })),
      chartCard(S, 'Dívida dos cancelamentos do mês: paga x sem recuperação', (el) => C.bars(el, { rows, stacked: true, series: [{ key: 'recup', label: 'Paga ou recuperada', color: PAL.violeta }, { key: 'semRecup', label: 'Sem recuperação', color: PAL.laranja }], fmt: F.brlC, fmtTip: F.brl, label: 'Dívida paga e sem recuperação por mês de cancelamento' }), { legend: [['Paga ou recuperada', PAL.violeta], ['Sem recuperação', PAL.laranja]] }),
      chartCard(S, 'Contingentes em carteira no fim do mês', (el) => C.bars(el, { rows, series: [{ key: 'estoque', label: 'Em carteira no fim do mês', color: PAL.laranja }], fmt: F.n, label: 'Contingentes em carteira no fim de cada mês' }), { nota: 'Quantidade informada na aba ASSINATURAS: quem já é contingente e ainda não foi cancelado.' }),
      chartCard(S, 'Cancelamentos por contingência, por mês', (el) => C.bars(el, { rows, series: [{ key: 'episodios', label: 'Cancelamentos', color: PAL.laranja }, { key: 'clientes', label: 'Clientes distintos', color: PAL.violeta }], fmt: F.n, label: 'Cancelamentos por contingência e clientes distintos por mês' }), { legend: [['Cancelamentos', PAL.laranja], ['Clientes distintos', PAL.violeta]], nota: 'Cancelamentos efetivados no mês (um cliente pode cancelar mais de uma vez). Clientes em atraso ficam na tabela abaixo: o número recente é menor porque quem atrasa agora ainda não foi cancelado.' }),
    ));
    S.sec.append(tableCard(S, 'Cancelamentos por contingência, mês a mês', [
      { h: 'Mês', f: (r) => mesTxt(r.m) }, { h: 'Cancelamentos', n: 1, f: (r) => F.n(r.episodios) }, { h: 'Clientes', n: 1, f: (r) => F.n(r.clientes) }, { h: 'Mensalidade', n: 1, f: (r) => F.brl(r.mens) }, { h: 'Dívida estimada', n: 1, f: (r) => F.brl(r.atraso) }, { h: 'Paga ou recuperada', n: 1, f: (r) => F.brl(r.recup) }, { h: 'Sem recuperação', n: 1, f: (r) => F.brl(r.semRecup) }, { h: 'Reativaram', n: 1, f: (r) => F.n(r.reativaram) }, { h: 'Mensalidade reativada', n: 1, f: (r) => F.brl(r.reativMens) },
    ], A.contSerie));
    S.sec.append(tableCard(S, 'Clientes em atraso e valor que deixou de entrar', [
      { h: 'Mês', f: (r) => mesTxt(r.m) }, { h: 'Clientes em atraso', n: 1, f: (r) => F.n(r.emAtraso) }, { h: 'Deixou de entrar no mês', n: 1, f: (r) => F.brl(r.naoEntrou) }, { h: 'Acumulado desde jan', n: 1, f: (r) => F.brl(r.acumulado) }, { h: 'Contingentes em carteira (fim do mês)', n: 1, f: (r) => F.n(r.estoque) },
    ], A.contSerie));
    S.sec.append(tableCard(S, 'O que aconteceu depois do cancelamento', [{ h: 'Situação', f: (r) => r.s }, { h: 'Cancelamentos', n: 1, f: (r) => F.n(r.n) }, { h: 'Dívida estimada', n: 1, f: (r) => F.brl(r.div) }, { h: 'Paga ou recuperada', n: 1, f: (r) => F.brl(r.rec) }],
      [{ s: 'Pagaram a dívida (pagaram em 1 mês)', n: c.nPagou, div: c.dividaPagou, rec: c.recupPagou }, { s: 'Reativaram (pagaram em 2 ou mais meses)', n: c.nReativou, div: c.dividaReativou, rec: c.recupReativou }, { s: 'Sem pagamento depois', n: c.nSem, div: c.dividaSem, rec: 0 }],
      { nota: `Reativaram: voltaram ${F.brl(c.reativMens)} de mensalidade por mês. O valor pago é limitado à dívida de cada cancelamento; o que passa disso é pagamento normal de mensalidade.` }));
    S.sec.append(h('div', { class: 'grid2' },
      chartCard(S, 'Cidades com mais contingentes', (el) => C.hbar(el, { rows: c.cidades.map((x) => ({ label: x.k, value: x.n, extra: [['Cancelamentos', F.n(x.n)], ['Mensalidade', F.brl(x.v)]] })), fmt: F.n, label: 'Cidades com mais contingentes', color: PAL.laranja }), { H: 260 }),
      tableCard(S, 'Planos dos contingentes', [{ h: 'Plano', f: (r) => r.k }, { h: 'Cancelamentos', n: 1, f: (r) => F.n(r.n) }, { h: 'Placas', n: 1, f: (r) => F.n(r.placas) }, { h: 'Mensalidade (soma)', n: 1, f: (r) => F.brl(r.v) }, { h: 'Mensalidade por placa (mín a máx)', n: 1, f: (r) => (r.mn === r.mx ? F.brl(r.mn) : `${F.brl(r.mn)} a ${F.brl(r.mx)}`) }], c.planos.slice(0, 8), { nota: 'A mensalidade varia por placa dentro do mesmo plano (descontos, promoções), por isso mostramos a faixa em vez de uma média.' }),
    ));
    S.sec.append(tableCard(S, 'Maiores valores sem recuperação', [
      { h: 'Código', f: (r) => r.id, cls: 'cod' }, { h: 'Cliente', f: (r) => r.nome || r.tipo }, { h: 'Cancelado em', f: (r) => F.data(r.d) }, { h: 'Parou de pagar em', f: (r) => F.mes(r.stopReal) + (r.antesInicio ? ' (antes do site)' : '') }, { h: 'Meses em atraso', n: 1, f: (r) => F.n(r.mesesAtraso) }, { h: 'Depois do cancelamento', f: (r) => r.situacao },
      { h: 'Mensalidade', n: 1, f: (r) => F.brl(r.mens) }, { h: 'Dívida', n: 1, f: (r) => F.brl(r.atraso) }, { h: 'Paga', n: 1, f: (r) => F.brl(r.recup) }, { h: 'Sem recuperação', n: 1, f: (r) => F.brl(r.semRecup) },
    ], A.contLista));
    const prem = [
      'Cada cancelamento do cliente é um episódio: ele pode pagar, reativar, virar contingente e cancelar de novo. Cancelamentos do mesmo cliente com menos de 30 dias entre si contam como um só episódio.',
      'Recuperado/pago = pagamentos que o cliente fez na ARRECADAÇÃO DETALHADA depois da data do cancelamento (e antes de um novo cancelamento), limitados à dívida estimada de cada cancelamento. Reativou = pagou em 2 ou mais meses diferentes; pagou a dívida = pagou em 1 mês só. É a mesma base de pagamentos do resto do site.',
      `Mensalidade = valor das linhas contingentes na aba CANCELAMENTOS. Dívida estimada = mensalidade × meses em atraso (do mês seguinte ao último pagamento até o mês do cancelamento). Pagou a dívida = pagou em um único mês depois do cancelamento; reativou = voltou a pagar em 2 ou mais meses.`,
      `${F.n(c.deRegistro)} cancelamentos têm a data em que o cliente parou de pagar tirada dos pagamentos. Para ${F.n(c.estimado)} não há pagamento anterior ao cancelamento na base, e o período foi estimado em ${M.nAtraso} mensalidades (mês do cancelamento e os ${M.nAtraso - 1} anteriores)${c.semPag ? `; ${F.n(c.semPag)} deles não têm nenhum pagamento em 2026` : ''}.`,
      c.mediaMesesDesdeUltimo != null ? `Entre o último pagamento e o cancelamento passam em média ${F.n1(c.mediaMesesDesdeUltimo)} meses.` : null,
      c.antesInicio ? `${F.n(c.antesInicio)} cancelamentos começaram a atrasar antes de janeiro: a dívida considera o período completo, mas os gráficos mensais só mostram a partir de janeiro.` : null,
      A.spc.temFlag ? `Cruzamento com o SPC (por nome): ${F.n(A.spc.incContingente)} das ${F.n(A.spc.inc.length)} inclusões do período são de clientes contingentes (${F.brl(A.spc.incContingenteV)}).` : null,
      A.equipN ? `Equipamentos perdidos: ${F.n(A.equipN)} aparelhos no período, ${F.n(A.equipContingente)} de clientes contingentes.` : null,
    ].filter(Boolean);
    S.sec.append(text(S, prem, 'Como o cálculo foi feito', { recolhido: true }));
    return S;
  }

  function secCobranca() {
    const c = M.cob;
    const S = section('cobranca', 'Cobrança: quanto tempo o cliente leva para pagar', c ? `Clientes da lista de inadimplentes de ${F.data(c.inicio)} em diante, cruzados com a ARRECADAÇÃO DETALHADA (pagamentos até ${F.data(c.ate)}). Todas as médias são médias simples. PF e PJ têm os mesmos indicadores. As taxas usam todos os clientes da lista.` : 'Sem dados de cobrança.'); S.pending = [];
    if (!c) { S.sec.append(note(S, 'Preencha as abas INADIMPLÊNCIA DETALHADA, DISCADOR VOZ e DISCADOR CHAT (com a coluna Data) e atualize os dados.')); return S; }
    S.sec.append(sub('Pessoa física (PF)'));
    cobBloco(S, c, c.PF, 'PF');
    if (c.PJ) { S.sec.append(sub('Pessoa jurídica (PJ)')); cobBloco(S, c, c.PJ, 'PJ'); cobPJBase(S, c); }
    cobRecup(S, c);
    const sc = c.semCodigo;
    if (sc) S.sec.append(tableCard(S, 'Clientes da lista sem código identificado', [{ h: 'Grupo', f: (r) => r.k }, { h: 'Clientes', n: 1, f: (r) => F.n(r.n) }, { h: 'Valor em aberto', n: 1, f: (r) => F.brl(r.v) }, { h: '% do valor da lista', n: 1, f: (r) => F.pct(r.v / (sc.valorTotalLista || 1)) }], [{ k: 'Pessoa física', n: sc.pf, v: sc.valorPf }, { k: 'PJ', n: sc.pj, v: sc.valorPj }], { max: 4,
      nota: `${F.n(sc.n)} de ${F.n(c.total)} clientes da lista não têm código. Para eles o pagamento é procurado pelo nome na ARRECADAÇÃO DETALHADA (inclusive nas linhas sem código): ${F.n(sc.pagos)} já pagaram (${F.brl(sc.valorPago)}) e contam como pagos. Os demais (${F.n(sc.n - sc.pagos)}) seguem como "sem pagamento encontrado". Atraso médio de ${F.n(Math.round(sc.atrasoMedio || 0))} dias (${F.n(sc.acima180)} acima de 180 dias; ${F.n(sc.ate60)} com até 60 dias) e ${F.n(sc.cobrados)} cobrados.` }));
    const cc = c.concil;
    if (cc) S.sec.append(tableCard(S, 'De onde vem o valor recuperado da lista', [{ h: 'Grupo', f: (r) => r.k }, { h: 'Clientes', n: 1, f: (r) => F.n(r.g.n) }, { h: 'Valor na lista', n: 1, f: (r) => F.brl(r.g.valor) }, { h: 'Já pagaram', n: 1, f: (r) => F.n(r.g.pagos) }, { h: 'Valor pago (arrecadação)', n: 1, f: (r) => F.brl(r.g.pago), tone: (r) => (r.g.pago > 0 ? 'bom' : 'neu') }],
      [{ k: 'Com código', g: cc.cod }, { k: 'Sem código, pagamento achado pelo nome', g: cc.semCodPago }, { k: 'Sem código, sem pagamento encontrado', g: cc.semCodAberto }, { k: 'Total da lista', g: cc.total }], { max: 4,
        nota: `Todo valor pago vem da ARRECADAÇÃO DETALHADA, limitado ao valor da dívida na lista. Pagamento de R$ 0,00 não conta como pago${cc.pagosZero ? ` (${F.n(cc.pagosZero)} caso(s) neste período)` : ''}. A linha "sem código, pagamento achado pelo nome" mostra o que entraria de fora se só valesse o código.` }));
    S.sec.append(text(S, [
      'Como ler: o cliente entra na lista de inadimplentes, é cobrado por voz e/ou chat e, quando aparece um pagamento dele na ARRECADAÇÃO DETALHADA, conta o tempo desde a primeira cobrança. Quem não aparece pagando ainda não pagou até a data de corte.',
      'A data do pagamento é a do crédito no extrato. Quem paga num dia pode ser creditado no seguinte, então o prazo de 0 a 3 dias pode incluir pagamentos feitos antes da cobrança.',
      'Quem recebeu voz e chat é, em geral, quem não pagou depois da primeira ligação: a comparação entre canais descreve os grupos, não mede o efeito de cada canal.',
      `PJ é cobrado manualmente e entra no discador em ${F.data(cfg.discadorPJdesde || '2026-12-01')}. A foto de antes do discador está guardada em data/baseline-pj.js para comparar depois. Os PF sem cobrança entraram na lista em 13/11 (dívidas antigas), antes de o discador começar.`,
      'Grupos com poucos clientes (menos de 20 acompanhados no prazo) aparecem como "amostra pequena": 3 de 3 é 100%, mas não diz nada ainda.',
      `${F.n(c.semCod)} de ${F.n(c.total)} clientes não têm código. Se o nome deles aparece na ARRECADAÇÃO DETALHADA depois da entrada na lista, o pagamento conta; senão entram como "sem pagamento encontrado". O nome do cliente nunca é publicado nesta página: a aba de cobrança é anônima.`,
    ], 'Leitura e cuidados', { recolhido: true }));
    return S;
  }
  const dm = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
  const pequeno = (g, k) => g[k].n < 20; // coorte com menos de 20 clientes: percentual não é confiável
  const pctN = (g, k) => (!g[k].n ? '-' : pequeno(g, k) ? `amostra pequena (${F.n(g[k].pagos)}/${F.n(g[k].n)})` : `${F.pct(g[k].pct)} (${F.n(g[k].pagos)}/${F.n(g[k].n)})`);
  function cobBloco(S, c, B, tp) {
    const ct = B.contatados, sm = B.semContato, g0 = B.pf, tpl = tp === 'PF' ? 'PF' : 'PJ', manual = tp === 'PJ' && !ct.n;
    const kp = [
      { l: `Clientes ${tpl} na lista`, v: F.n(g0.n), s: manual ? `${F.n(g0.comCod)} com código · cobrança manual (sem discador)` : `${F.n(ct.n)} cobrados por voz/chat · ${F.n(sm.n)} sem cobrança` },
      { l: `${tpl}: já pagaram`, v: F.pct(g0.pct), s: `${F.n(g0.pagos)} de ${F.n(g0.n)} clientes${g0.mediaDias == null ? '' : ' · média ' + F.n1(g0.mediaDias) + ' dias'} · ${F.pct(g0.pctCod)} se contar só os ${F.n(g0.comCod)} com código` },
    ];
    const ref = manual ? g0 : ct;
    kp.push({ l: `${tpl}: pagaram em até 3 dias`, v: ref.c3.n < 20 && ref.c3.n ? 'amostra pequena' : F.pct(ref.c3.pct), s: `${F.n(ref.c3.pagos)} de ${F.n(ref.c3.n)} com 3 dias ou mais de acompanhamento` });
    kp.push({ l: `${tpl}: pagaram em até 7 dias`, v: ref.c7.n < 20 && ref.c7.n ? 'amostra pequena' : F.pct(ref.c7.pct), s: `${F.n(ref.c7.pagos)} de ${F.n(ref.c7.n)} com 7 dias ou mais de acompanhamento` });
    kp.push({ l: `${tpl}: tempo médio até pagar`, v: ref.mediaDias == null ? '-' : F.n1(ref.mediaDias) + ' dias', s: `média entre os ${F.n(ref.pagosMedia)} que pagaram na data da ${manual ? 'entrada na lista' : '1ª cobrança'} ou depois${ref.antesCobranca ? ` · ${F.n(ref.antesCobranca)} pagaram antes da ${manual ? 'entrada' : '1ª cobrança'} e ficam fora da média` : ''}` });
    kp.push({ l: `Valor médio em aberto (${tpl})`, v: F.brl(g0.valor), s: 'por cliente, no dia em que entrou na lista' });
    if (tp === 'PF') kp.push({ l: 'PF sem cobrança (dívidas antigas)', v: F.pct(sm.pct), s: `${F.n(sm.pagos)} de ${F.n(sm.comCod)} pagaram; entraram na lista antes do discador` });
    S.sec.append(kpiGrid(S, kp, `Cobrança ${tpl}`));

    const sd = B.semDet;
    if (tp === 'PF' && sd && sd.n) {
      S.sec.append(sub(`PF sem cobrança: ${F.n(sd.n)} clientes`));
      const dentro = sd.temMarcas;
      S.sec.append(grade(
        chartCard(S, dentro ? 'Situação dos PF que não foram cobrados' : 'Dias de atraso dos PF que não foram cobrados', (el) => (dentro
          ? C.donut(el, { rows: [{ label: 'Cancelados com SPC', value: sd.gCancSpc, color: PAL.grafite }, { label: 'Cancelados sem SPC', value: sd.gCancSemSpc, color: PAL.violetaClaro }, { label: 'Não cancelados', value: sd.gNaoCanc, color: PAL.laranja }], fmt: F.n, valores: true, centro: { t: F.n(sd.n), s: 'clientes' }, label: 'Situação dos clientes PF sem cobrança' })
          : C.hbar(el, { rows: [{ label: '181 a 270 dias', value: sd.f1 }, { label: '271 dias ou mais', value: sd.f2 }], fmt: F.n, share: true, unidade: 'clientes', label: 'Dias de atraso' })), { H: 220, nota: dentro ? 'Todo cliente no SPC está cancelado (mesmo antes do período da base). Os "não cancelados" são os que pedem uma decisão.' : '' }),
        chartCard(S, 'Dias de atraso quando entraram na lista', (el) => C.hbar(el, { rows: [{ label: 'Até 180 dias', value: sd.f0, color: PAL.violetaClaro }, { label: '181 a 270 dias', value: sd.f1, color: PAL.laranja }, { label: '271 dias ou mais', value: sd.f2, color: PAL.laranja }], fmt: F.n, share: true, unidade: 'clientes', label: 'Dias de atraso dos PF sem cobrança' }), { H: 150, nota: `O número ao lado de cada barra é a quantidade de clientes. Em aberto: ${F.brl(sd.valor)} (média de ${F.brl(sd.valor / sd.n)} por cliente).` })));
      S.sec.append(text(S, [
        `Todos entraram na lista só em ${sd.entradas.map(F.data).join(' e ')} e têm de ${F.n(sd.atrasoMin)} a ${F.n(sd.atrasoMax)} dias de atraso: ${sd.acima180 === sd.n ? 'todos acima de 180 dias' : `${F.n(sd.acima180)} acima de 180 dias`}.`,
        dentro ? `${F.n(sd.gCancSpc)} estão cancelados com SPC, ${F.n(sd.gCancSemSpc)} cancelados sem SPC e ${F.n(sd.gNaoCanc)} não estão cancelados (${F.n(sd.cont)} constam como contingente na aba Cancelamentos).` : 'Atualize a planilha para ver quantos já estão no SPC ou cancelados.',
        'O discador começou em 16/11 e só recebe a lista de cobrança do dia. A lista de 13/11 trouxe apenas dívidas acima de 180 dias, e esses clientes não voltaram nas listas seguintes.',
        `${F.n(sd.comCod)} deles têm código identificável (pagaram algo em 2026) e ${F.n(sd.pagos)} pagaram depois de 13/11; os demais não têm pagamento na base.`,
      ], 'Quem são e por que não foram cobrados'));
    }
    const cores = { voz: PAL.violeta, chat: PAL.violetaClaro, vozchat: PAL.laranja, sem: '#9AA0B4' };
    const gr = B.grupos.filter((g) => B.dist.some((d) => (d[g.k + 'T'] || 0) >= 20));
    const omitidos = B.grupos.filter((g) => !gr.includes(g));
    const graf = [];
    if (gr.length) graf.push(chartCard(S, `Quando o cliente paga: ${tpl} (7 dias ou mais de acompanhamento)`, (el) => C.bars(el, { rows: B.dist, series: gr.map((g) => ({ key: g.k, label: g.label, color: cores[g.k] })), fmt: F.pct, fmtTip: F.pct, xfmt: (x) => x, label: `Percentual de clientes ${tpl} por prazo até pagar` }),
      { legend: gr.map((g) => [g.label, cores[g.k]]), nota: omitidos.length ? `Grupos com menos de 20 clientes nesse recorte ficam fora do gráfico (amostra pequena): ${omitidos.map((g) => g.label).join(', ')}.` : 'Prazo contado desde a primeira cobrança (ou desde a entrada na lista, para quem não foi cobrado).' }));
    if (B.porDia.length) graf.push(chartCard(S, `Clientes ${tpl} por dia de entrada na lista: pagaram x ainda não`, (el) => C.bars(el, { rows: B.porDia.map((r) => ({ ...r, x: r.d })), stacked: true, series: [{ key: 'pagos', label: 'Já pagaram', color: PAL.violeta }, { key: 'naoPagos', label: 'Ainda não pagaram', color: PAL.laranja }], fmt: F.n, fmtTip: F.n, xfmt: dm, label: `Clientes ${tpl} por dia de entrada` }),
      { legend: [['Já pagaram', PAL.violeta], ['Ainda não pagaram', PAL.laranja]], nota: 'Todos os clientes da lista: quem não tem código (nenhum pagamento deles em 2026 na ARRECADAÇÃO DETALHADA) conta como "ainda não pagou". Quem entrou nos últimos dias ainda tem pouco tempo para pagar.' }));
    if (graf.length) S.sec.append(h('div', { class: 'grid2' }, ...graf));

    const linhas = B.canais.map((x) => ({ label: x.label, g: x })).concat(tp === 'PF' ? [{ label: 'PF sem cobrança', g: sm }] : [{ label: manual ? 'PJ (cobrança manual)' : 'PJ sem cobrança', g: manual ? g0 : sm }]).filter((r) => r.g.n);
    S.sec.append(tableCard(S, `Por canal de cobrança (${tpl})`, [
      { h: 'Grupo', f: (r) => r.label }, { h: 'Clientes', n: 1, f: (r) => F.n(r.g.n) }, { h: 'Com código', n: 1, f: (r) => F.n(r.g.comCod) }, { h: 'Já pagaram', n: 1, f: (r) => `${F.n(r.g.pagos)} (${F.pct(r.g.pct)})` },
      { h: 'Média de dias até pagar', n: 1, f: (r) => (r.g.mediaDias == null ? '-' : F.n1(r.g.mediaDias)) }, { h: 'Pagaram em até 3 dias', n: 1, f: (r) => pctN(r.g, 'c3') }, { h: 'Pagaram em até 7 dias', n: 1, f: (r) => pctN(r.g, 'c7') },
    ], linhas, { nota: 'Prazo desde a primeira cobrança (voz/chat) ou desde a entrada na lista (sem cobrança e PJ manual). As colunas "em até N dias" só contam clientes com N dias ou mais de acompanhamento; com menos de 20 clientes aparece "amostra pequena" (ex.: 3 de 3 pagaram, mas é cedo para dizer 100%). "Só voz" é formado, em boa parte, por quem entrou nos últimos dias: compare grupos com cuidado.', max: 10 }));
    const duas = [];
    if (B.ultCobranca.length && ct.n) duas.push(tableCard(S, `Canal da última cobrança antes do pagamento (${tpl})`, [{ h: 'Canal', f: (r) => r.label }, { h: 'Pagamentos', n: 1, f: (r) => F.n(r.n) }, { h: '% dos pagamentos', n: 1, f: (r) => F.pct(r.pct) }, { h: 'Média de dias desde a 1ª cobrança', n: 1, f: (r) => (r.media == null ? '-' : F.n1(r.media)) }], B.ultCobranca, { nota: 'Atribui o pagamento ao canal da cobrança mais recente feita até o dia do pagamento (cobrança no mesmo dia conta).', max: 10 }));
    if (B.porAtraso.length) duas.push(tableCard(S, `Por tempo de atraso na entrada (${tpl})`, [{ h: 'Atraso quando entrou na lista', f: (r) => r.x }, { h: 'Clientes', n: 1, f: (r) => F.n(r.n) }].concat(ct.n ? [{ h: 'Cobrados', n: 1, f: (r) => F.n(r.contatados) }] : []).concat([{ h: 'Já pagaram', n: 1, f: (r) => F.pct(r.pct) }, { h: 'Média de dias até pagar', n: 1, f: (r) => (r.mediaDias == null ? '-' : F.n1(r.mediaDias)) }]), B.porAtraso, { nota: 'Agrupado pelos dias de atraso, não pelo nome da faixa da lista.', max: 10 }));
    if (duas.length) S.sec.append(h('div', { class: 'grid2' }, ...duas));
    if (B.porDia.length) S.sec.append(tableCard(S, `Por dia de entrada na lista (${tpl})`, [{ h: 'Entrou em', f: (r) => F.data(r.d) }, { h: 'Clientes', n: 1, f: (r) => F.n(r.n) }, { h: 'Com código', n: 1, f: (r) => F.n(r.comCod) }, { h: 'Já pagaram', n: 1, f: (r) => F.n(r.pagos) }, { h: '% pagou', n: 1, f: (r) => F.pct(r.pct) }, { h: 'Pagou em até 3 dias', n: 1, f: (r) => (r.pct3 == null ? 'acompanhando' : F.pct(r.pct3)) }, { h: 'Média de dias até pagar', n: 1, f: (r) => (r.media == null ? '-' : F.n1(r.media)) }], B.porDia, { max: 8 }));
  }
  /* PJ: foto de antes do discador (arquivo fixo) x depois (listas a partir da data do discador) */
  function cobPJBase(S, c) {
    const b0 = window.BASELINE_PJ, d = c.PJ && c.PJ.depoisDiscador; if (!b0) return;
    const pc = (g) => (g && g.n >= 20 ? F.pct(g.pct) : g && g.n ? `amostra pequena (${F.n(g.pagos)}/${F.n(g.n)})` : '-'), ds = cfg.discadorPJdesde || '2026-12-01';
    const rows = [
      { m: 'Clientes PJ na lista', a: F.n(b0.n), d: d ? F.n(d.n) : '-' }, { m: 'Com código identificado', a: F.n(b0.comCodigo), d: d ? F.n(d.comCod) : '-' },
      { m: 'Já pagaram (% de todos os clientes da lista)', a: `${F.n(b0.pagaram)} (${F.pct(b0.pct)})`, d: d ? `${F.n(d.pagos)} (${F.pct(d.pct)})` : '-' },
      { m: 'Média de dias até pagar', a: F.n1(b0.mediaDias), d: d && d.mediaDias != null ? F.n1(d.mediaDias) : '-' },
      { m: 'Pagaram em até 3 dias', a: pc(b0.c3), d: d ? pc(d.c3) : '-' }, { m: 'Pagaram em até 7 dias', a: pc(b0.c7), d: d ? pc(d.c7) : '-' },
    ];
    S.sec.append(tableCard(S, 'PJ: antes x depois do discador', [{ h: 'Indicador', f: (r) => r.m }, { h: `Antes (cobrança manual, foto de ${F.data(b0.tirada)})`, n: 1, f: (r) => r.a }, { h: `Depois (listas desde ${F.data(ds)})`, n: 1, f: (r) => r.d }], rows, { max: 8, nota: d ? 'A coluna "antes" é um arquivo fixo (data/baseline-pj.js) e não muda. Compare com cuidado: quem entrou há poucos dias ainda não teve tempo de pagar.' : `Aguardando as listas de PJ a partir de ${F.data(ds)}. A coluna "antes" é um arquivo fixo (data/baseline-pj.js) e não muda.` }));
  }
  /* recuperação calculada pelos pagamentos (a partir de dezembro), em paralelo à recuperação lançada na planilha */
  function cobRecup(S, c) {
    const ds = cfg.recuperacaoPorPagamentosDesde || '2026-12-01';
    const man = (m) => { const r = A.serie.find((x) => x.m === m); return r && r.inadIni ? F.pct(r.recup / r.inadIni) : '-'; };
    const rows = [];
    c.recup.forEach((r) => ['PF', 'PJ'].forEach((tp) => { if (r[tp].n) rows.push({ m: r.m, tp, ...r[tp], man: man(r.m) }); }));
    S.sec.append(tableCard(S, 'Recuperação pelos pagamentos (em paralelo à da planilha)', [{ h: 'Mês de entrada na lista', f: (r) => mesTxt(r.m) }, { h: 'Tipo', f: (r) => r.tp }, { h: 'Clientes com código', n: 1, f: (r) => F.n(r.n) }, { h: 'Dias de lista', n: 1, f: (r) => F.n(r.dias) }, { h: 'Valor na lista', n: 1, f: (r) => F.brl(r.valor) }, { h: 'Pago desde a entrada', n: 1, f: (r) => F.brl(r.pago) }, { h: 'Recuperado pelos pagamentos', n: 1, f: (r) => F.pct(r.pct) }, { h: 'Recuperação da planilha (mês)', n: 1, f: (r) => r.man }], rows,
      { max: 8, vazio: `A partir de ${F.data(ds)} a recuperação também é calculada pelos pagamentos das listas diárias.`, nota: `Soma do que cada cliente da lista pagou depois de entrar (limitado à dívida da lista), dividido pelo valor listado. Só vale quando todas as listas do mês (todas as faixas, ao menos o primeiro e o último dia útil) são enviadas; a coluna da planilha é a recuperação lançada manualmente e as duas ficam lado a lado.` }));
  }

  function secCruzamentos() {
    const S = section('cruzamentos', 'Cruzamentos e leitura', 'Relação entre indicadores. Com poucos meses de dados, é indício, não prova.'); S.pending = [];
    const lista = h('div', { class: 'ins' }, A.insights.map((i) => h('details', { class: 'tabdet ins-i' }, h('summary', null, i.titulo, ' ', h('span', { class: 'conf conf-' + i.conf.normalize('NFD').replace(/[\u0300-\u036f]/g, ''), text: 'confiança ' + i.conf })), h('p', { text: i.texto }), h('p', { class: 'nota', text: 'Como ler: ' + i.como }))));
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
    S.sec.append(tableCard(S, 'Arrecadação oficial (EXTRATO) x soma da ARRECADAÇÃO DETALHADA (data do pagamento)', [{ h: 'Mês', f: (r) => mesTxt(r.m) }, { h: 'Oficial (EXTRATO)', n: 1, f: (r) => F.brl(r.oficial) }, { h: 'Soma do detalhado', n: 1, f: (r) => F.brl(r.detalhado) }, { h: 'Diferença', n: 1, f: (r) => F.brlS(r.dif) }], A.conf, { nota: 'Os gráficos usam sempre o valor oficial. A diferença vem principalmente do atraso entre a data do pagamento e a entrada no extrato.' }));
    return S;
  }

  function secDefs() {
    const S = section('definicoes', 'Definições', null); S.pending = [];
    const l = [
      'Arrecadação (oficial) = soma diária da aba EXTRATO. Inadimplência inicial = faturamento menos arrecadação. Recuperado = parte da inadimplência paga depois. Em aberto = o que segue sem pagamento.',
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
      'Mês vigente: o mês em andamento (ex.: novembro). Mostra o acumulado do extrato até o último dia lançado, a comparação com o mês anterior no mesmo dia e a projeção de fechamento pela curva média dos meses completos.',
      'Ticket das novas vendas: mensalidade e instalação cobradas aos clientes instalados no mês, sempre separadas. PF vem da aba INSTALAÇÕES e PJ da aba TICKET MÉDIO.',
      'Pico de cancelamentos: mês com pelo menos 2 vezes a média dos outros meses (e 50 placas a mais). Se um cliente concentra 30% ou mais, ele é destacado; senão, o destaque mostra o motivo, o plano e a cidade que mais pesam.',
    ];
    S.sec.append(text(S, l, null));
    return S;
  }

  /* ---------- páginas do painel ---------- */
  const PAGINAS = [
    { id: 'visao', t: 'Visão geral', s: ['visao'] }, { id: 'receita', t: 'Receita e segmentos', s: ['receita'] }, { id: 'pj', t: 'Clientes PJ', s: ['pj'] },
    { id: 'risco', t: 'Risco e recuperação', s: ['risco'] }, { id: 'cobranca', t: 'Cobrança', s: ['cobranca'] }, { id: 'regua', t: 'Régua de cobrança', s: ['regua'] }, { id: 'contingentes', t: 'Contingentes', s: ['contingentes'] },
    { id: 'crescimento', t: 'Crescimento e retenção', s: ['crescimento', 'permanencia'] }, { id: 'ritmo', t: 'Ritmo e cruzamentos', s: ['ritmo', 'cruzamentos'] }, { id: 'qualidade', t: 'Dados', s: ['qualidade', 'definicoes'] },
  ];
  /* O que entra no relatório RESUMIDO: por seção, os indicadores ('kpis') e os itens com estes títulos (texto exato ou expressão). */
  const RESUMO = {
    visao: ['kpis', 'Pontos de atenção', 'Faturamento, arrecadação e inadimplência', 'Quem paga: PF, PJ e Grupo Brisanet', /^O que mudou na arrecadação/],
    pj: ['kpis', 'Ponte da arrecadação PJ', 'Maiores clientes PJ'],
    risco: ['kpis', 'Inadimplência em aberto (% do faturamento)', 'Recuperação da inadimplência (%)', 'SPC: incluído x excluído', 'Motivos dos descontos'],
    cobranca: ['kpis', /^Quando o cliente paga/, /^Por canal de cobrança/],
    contingentes: ['kpis', 'Mensalidades que deixaram de entrar por mês (clientes em atraso)', 'Dívida dos cancelamentos do mês: paga x sem recuperação'],
    crescimento: ['kpis', /^Alerta: cancelamentos/, 'Instalações x cancelamentos e saldo', 'Churn mensal', 'Motivos de cancelamento'],
  };
  function marcaResumo() {
    R.sections.forEach((s) => { const sel = RESUMO[s.id]; s.items.forEach((i) => { i.res = !!sel && sel.some((x) => (x === 'kpis' ? i.type === 'kpis' : x instanceof RegExp ? x.test(i.title || '') : x === i.title)); }); s.resumo = s.items.some((i) => i.res); });
  }
  let paginaAtual = 'visao', primeiraVez = true;
  function ativaPagina(id, silencioso) {
    if (!PAGINAS.some((p) => p.id === id)) id = 'visao'; paginaAtual = id;
    document.querySelectorAll('.pagina').forEach((p) => { const on = p.id === 'pg-' + id; p.classList.toggle('oculta', !on); p.setAttribute('aria-hidden', on ? 'false' : 'true'); });
    document.querySelectorAll('.tab-btn').forEach((b) => { const on = b.dataset.p === id; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); b.tabIndex = on ? 0 : -1; });
    if (!silencioso) { window.scrollTo({ top: 0 }); try { history.replaceState(null, '', '#' + id); } catch (e) { /* sem histórico (arquivo local) */ } redraw.forEach((f) => f()); }
  }

  /* ---------- montagem ---------- */
  function render() {
    redraw = []; newReport();
    A = analyze(M, de, ate);
    const main = $('#conteudo'); main.replaceChildren();
    const secs = [secVisao(), secReceita(), secPJ(), secRisco(), secCobranca(), secRegua(), secContingentes(), secCrescimento(), secPerm(), secRitmo(), secCruzamentos(), secQualidade(), secDefs()];
    const byId = Object.fromEntries(secs.map((S) => [S.rs.id, S.sec])), tabs = $('#tabs'); tabs.replaceChildren();
    PAGINAS.forEach((p) => {
      const pg = h('div', { class: 'pagina', id: 'pg-' + p.id, role: 'tabpanel', 'aria-labelledby': 'tab-' + p.id }); p.s.forEach((id) => byId[id] && pg.append(byId[id])); main.append(pg);
      const b = h('button', { type: 'button', class: 'tab-btn', role: 'tab', id: 'tab-' + p.id, 'aria-controls': 'pg-' + p.id, text: p.t }); b.dataset.p = p.id; b.addEventListener('click', () => ativaPagina(p.id));
      b.addEventListener('keydown', (ev) => { const i = PAGINAS.findIndex((x) => x.id === p.id), d = ev.key === 'ArrowRight' ? 1 : ev.key === 'ArrowLeft' ? -1 : 0; if (d) { ev.preventDefault(); const n = PAGINAS[(i + d + PAGINAS.length) % PAGINAS.length]; ativaPagina(n.id); $('#tab-' + n.id).focus(); } });
      tabs.append(b);
    });
    marcaResumo();
    secs.forEach((S) => S.pending.forEach((f) => f())); // desenha com todas as páginas visíveis (largura correta) e só depois esconde as outras
    if (primeiraVez) { const hsh = (location.hash || '').slice(1); if (PAGINAS.some((p) => p.id === hsh)) paginaAtual = hsh; primeiraVez = false; }
    ativaPagina(paginaAtual, true);
    window.__REPORT__ = { R, A, M, de, ate, cfg, paginas: PAGINAS };
    montaSeletorCards();
    $('#periodo-texto').textContent = `${F.per(A.ms)}${M.vigente && M.vigente.parcial ? ` · ${F.mes(M.vigente.m)} em andamento` : ''}`;
    $('#rodape-dados').textContent = rodapeTexto();
  }

  function fillSelects() {
    const opts = M.months.map((m) => h('option', { value: m, text: F.mes(m) }));
    ['sel-de', 'sel-ate'].forEach((id) => { const s = $('#' + id); s.replaceChildren(...opts.map((o) => o.cloneNode(true))); });
    $('#sel-de').value = de; $('#sel-ate').value = ate;
  }
  function setPeriod(a, b) { de = a; ate = b; if (de > ate) [de, ate] = [ate, de]; $('#sel-de').value = de; $('#sel-ate').value = ate; render(); }
  function montaSeletorCards() {
    const sel = $('#sel-card'); if (!sel) return;
    sel.replaceChildren(...A.serieT.slice().reverse().map((r) => { const o = document.createElement('option'); o.value = r.m; o.textContent = F.mes(r.m) + (r._parcial ? ' (em andamento)' : ''); return o; }));
    sel.value = mesCardEf();
  }
  function initControls() {
    const sc = $('#sel-card'); if (sc) sc.addEventListener('change', (e) => { mesCard = e.target.value; render(); });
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
