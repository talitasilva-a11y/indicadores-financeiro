/* Gráficos em SVG (d3). Todo o estilo vai em atributos para o SVG poder ser exportado para o PDF.
   Cores: positivo / melhoria = roxo; negativo / piora = laranja. Fonte: Exo.
   Tipos: line (com área), bars (agrupadas, empilhadas, 100%, com linha secundária = combo), hbar (ranking), donut, waterfall, spark. */
(function () {
  'use strict';
  const F = window.FinModel.F;
  const PAL = { violeta: '#7063F0', violetaEscuro: '#4A3FC4', violetaClaro: '#B7B0F8', violetaSuave: '#E9E6FD', laranja: '#FF7029', laranjaClaro: '#FFB48F', grafite: '#1C1F26', cinza: '#8B90A0', eixo: '#6B7185', grade: '#E9EBF2' };
  PAL.positivo = PAL.violeta; PAL.negativo = PAL.laranja;
  const SERIES = [PAL.violeta, PAL.laranja, PAL.grafite, PAL.violetaClaro, PAL.laranjaClaro, PAL.cinza, '#8E84F4', '#D8D4FB'];
  const FONT = "Exo, 'Exo 2', Arial, sans-serif";
  let ESC = 1;           // fator de altura (o PDF usa gráficos mais baixos)
  let FONT_CSS = '';     // @font-face embutido, só para exportar ao PDF
  let UID = 0;
  const CW = 5.6, LS = 10; // largura média de um caractere e tamanho da fonte dos valores

  const widthOf = (el) => Math.max(260, el.clientWidth || 640);
  function base(el, H, label) {
    el.replaceChildren(); el.style.position = 'relative';
    const W = widthOf(el);
    const svg = d3.select(el).append('svg').attr('xmlns', 'http://www.w3.org/2000/svg').attr('viewBox', `0 0 ${W} ${H}`).attr('width', '100%').attr('height', H).attr('role', 'img').attr('aria-label', label || '').style('display', 'block').style('max-width', '100%');
    svg.append('rect').attr('width', W).attr('height', H).attr('fill', '#ffffff');
    return { svg, W, H, defs: svg.append('defs') };
  }
  function grad(defs, color, top, bottom) {
    const id = 'g' + (++UID), g = defs.append('linearGradient').attr('id', id).attr('x1', 0).attr('x2', 0).attr('y1', 0).attr('y2', 1);
    g.append('stop').attr('offset', '0%').attr('stop-color', color).attr('stop-opacity', top == null ? 0.28 : top);
    g.append('stop').attr('offset', '100%').attr('stop-color', color).attr('stop-opacity', bottom == null ? 0.02 : bottom);
    return `url(#${id})`;
  }
  const txt = (g, x, y, s, o) => { o = o || {}; return g.append('text').attr('x', x).attr('y', y).attr('dy', o.dy || '0.32em').attr('text-anchor', o.anchor || 'start').attr('font-family', FONT).attr('font-size', o.size || 11).attr('font-weight', o.weight || 400).attr('fill', o.fill || PAL.eixo).text(s); };
  const leftM = (labels) => 12 + Math.max(...labels.map((s) => String(s).length)) * 6.2;
  // escolhe quais rótulos do eixo X escrever, levando em conta o tamanho do maior rótulo (senão eles se sobrepõem)
  const pickX = (cats, inner, min, xlf) => { const mw = Math.max(min || 46, xlf ? Math.max(...cats.map((c) => String(xlf(c)).length)) * 6 + 14 : 0), k = Math.max(1, Math.ceil((cats.length * mw) / Math.max(1, inner))); return cats.filter((_, i) => i % k === 0); };
  // quebra um rótulo em linhas de até n caracteres (por espaço ou depois de →)
  function wrapLabel(str, n) {
    if (str.length <= n) return [str];
    const parts = str.split(/(?<=→)|\s+/).filter(Boolean), lines = []; let cur = '';
    parts.forEach((p) => { const t = cur ? (cur.endsWith('→') ? cur + p : cur + ' ' + p) : p; if (t.length <= n || !cur) cur = t; else { lines.push(cur); cur = p; } });
    if (cur) lines.push(cur); return lines;
  }
  const txtLinhas = (svg, x, yBase, lines, o) => lines.forEach((l, i) => txt(svg, x, yBase + (i - (lines.length - 1)) * 14, l, o));
  function empty(el, msg) { el.replaceChildren(); const p = document.createElement('p'); p.className = 'vazio'; p.textContent = msg || 'Sem dados para este período.'; el.append(p); }
  function grid(svg, y, x0, x1, ticks, fmt) {
    ticks.forEach((t) => { svg.append('line').attr('x1', x0).attr('x2', x1).attr('y1', y(t)).attr('y2', y(t)).attr('stroke', PAL.grade).attr('stroke-dasharray', t === 0 ? null : '3 4'); txt(svg, x0 - 8, y(t), fmt(t), { anchor: 'end' }); });
  }
  const lum = (hex) => { const n = parseInt(hex.slice(1), 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255; return 0.299 * r + 0.587 * g + 0.114 * b; };
  // retângulo com cantos de cima arredondados (e de baixo, se pedido)
  function rbar(g, x, y, w, h, r, color, extra) {
    const rr = Math.min(r, w / 2, Math.max(0, h) / 2), el = g.append('path').attr('fill', color);
    el.attr('d', `M${x},${y + h} V${y + rr} Q${x},${y} ${x + rr},${y} H${x + w - rr} Q${x + w},${y} ${x + w},${y + rr} V${y + h} Z`);
    if (extra && extra.stroke) el.attr('stroke', extra.stroke).attr('stroke-dasharray', '3 2').attr('stroke-width', 1);
    if (extra && extra.opacity != null) el.attr('opacity', extra.opacity);
    return el;
  }
  function pill(svg, x, y, str, color, anchor) { // valor em destaque (último ponto)
    const w = str.length * 6.4 + 12, x0 = anchor === 'end' ? x - w : anchor === 'middle' ? x - w / 2 : x;
    svg.append('rect').attr('x', x0).attr('y', y - 10).attr('width', w).attr('height', 20).attr('rx', 10).attr('fill', color);
    txt(svg, x0 + w / 2, y, str, { anchor: 'middle', fill: '#fff', weight: 600, size: 10.5 });
  }
  function valor(svg, x, y, str, dir, rot, fill) {
    const t = svg.append('text').attr('font-family', FONT).attr('font-size', LS).attr('font-weight', 500).attr('fill', fill || PAL.grafite).text(str);
    if (rot) t.attr('transform', `translate(${x},${dir === 'up' ? y - 4 : y + 4}) rotate(-90)`).attr('text-anchor', dir === 'up' ? 'start' : 'end').attr('dy', '0.35em');
    else t.attr('x', x).attr('y', dir === 'up' ? y - 6 : y + 13).attr('text-anchor', 'middle');
  }
  // escreve os valores sem sobreposição: os de maior prioridade primeiro; o que colidir com um já escrito é omitido (fica no balão)
  function colocaRotulos(svg, L, bloq) {
    const kept = (bloq || []).slice();
    L.sort((a, b) => (b.p || 0) - (a.p || 0)).forEach((q) => {
      const w = String(q.str).length * 5.8 + 4, ty = q.dir === 'up' ? q.y - 6 : q.y + 13, box = { l: q.x - w / 2, r: q.x + w / 2, t: ty - 10, b: ty + 3 };
      if (kept.some((k) => box.l < k.r && k.l < box.r && box.t < k.b && k.t < box.b)) return;
      kept.push(box); valor(svg, q.x, q.y, q.str, q.dir, false, q.fill);
    });
  }

  /* Planejador de rótulos: TODOS OU NENHUM. Testa as formas de encaixar o valor em cada coluna, da mais legível para a mais compacta
     (acima na horizontal, acima compacto, dentro da barra na horizontal, dentro na vertical, acima na vertical). A primeira forma em que
     TODOS os valores cabem (sem sair do gráfico, sem encostar em outro valor, em barra, em linha ou em eixo) é desenhada; se nenhuma
     servir, nenhum valor é escrito (ficam no balão ao passar o mouse). items: [{cx, top, bot, bw, str, comp, fill}] (top/bot = y do topo e da base). */
  const tw = (s) => String(s).length * 5.9 + 4;
  const bate = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
  function planeja(svg, items, o) {
    o = o || {};
    const B = o.bounds || { l: 0, r: 1e9, t: 0, b: 1e9 }, bloq = (o.bloq || []).slice(), barras = o.barras === false ? [] : items.filter((q) => q.bw > 0).map((q) => ({ l: q.cx - q.bw / 2, r: q.cx + q.bw / 2, t: Math.min(q.top, q.bot), b: Math.max(q.top, q.bot) }));
    const tentativas = o.modos || ['topo-h', 'topo-h:c', 'dentro-h', 'dentro-h:c', 'dentro-v', 'dentro-v:c', 'dentro-vb', 'dentro-vb:c', 'dentro-vt', 'dentro-vt:c', 'topo-v', 'topo-v:c'];
    for (const t of tentativas) {
      const [modo, c] = t.split(':'), comp = c === 'c', caixas = [];
      let ok = true;
      for (const q of items) {
        const str = comp ? (q.comp || q.str) : q.str, w = tw(str), H = 13, neg = q.dir === 'down', alt = Math.abs(q.bot - q.top), cy = (q.top + q.bot) / 2;
        let box, pos;
        if (modo === 'topo-h') { box = neg ? { l: q.cx - w / 2, r: q.cx + w / 2, t: q.bot + 4, b: q.bot + 4 + H } : { l: q.cx - w / 2, r: q.cx + w / 2, t: q.top - 4 - H, b: q.top - 4 }; pos = { x: q.cx, y: (neg ? box.t : box.b) + (neg ? H - 3 : -3), rot: false, anchor: 'middle', fill: q.fill }; }
        else if (modo === 'topo-v') { box = neg ? { l: q.cx - 7, r: q.cx + 7, t: q.bot + 4, b: q.bot + 4 + w } : { l: q.cx - 7, r: q.cx + 7, t: q.top - 4 - w, b: q.top - 4 }; pos = { x: q.cx, y: neg ? box.t : box.b, rot: true, anchor: neg ? 'end' : 'start', fill: q.fill }; }
        else if (modo === 'dentro-h') { if (!(q.bw >= w + 2 && alt >= H + 4)) { ok = false; break; } box = { l: q.cx - w / 2, r: q.cx + w / 2, t: cy - H / 2, b: cy + H / 2 }; pos = { x: q.cx, y: cy + 3.5, rot: false, anchor: 'middle', fill: null, dentro: q.cor }; }
        else { if (!(q.bw >= 13 && alt >= w + 4)) { ok = false; break; } const lo = Math.max(q.top, q.bot), hi = Math.min(q.top, q.bot), cv = modo === 'dentro-vb' ? lo - 3 - w / 2 : modo === 'dentro-vt' ? hi + 3 + w / 2 : cy; box = { l: q.cx - 7, r: q.cx + 7, t: cv - w / 2, b: cv + w / 2 }; pos = { x: q.cx, y: cv, rot: true, anchor: 'middle', fill: null, dentro: q.cor }; }
        if (box.l < B.l || box.r > B.r || box.t < B.t || box.b > B.b) { ok = false; break; }
        if (modo.startsWith('topo') && barras.some((r) => bate(box, r))) { ok = false; break; }
        if (bloq.some((r) => bate(box, r)) || caixas.some((r) => bate(box, r.box))) { ok = false; break; }
        caixas.push({ box, str, pos });
      }
      if (!ok) continue;
      caixas.forEach(({ str, pos }) => {
        const fill = pos.dentro ? (lum(pos.dentro) > 150 ? PAL.grafite : '#fff') : pos.fill || PAL.grafite;
        const e = svg.append('text').attr('font-family', FONT).attr('font-size', LS).attr('font-weight', 500).attr('fill', fill).attr('text-anchor', pos.anchor).text(str);
        if (pos.rot) e.attr('transform', `translate(${pos.x},${pos.y}) rotate(-90)`).attr('dy', '0.35em'); else e.attr('x', pos.x).attr('y', pos.y);
      });
      return t;
    }
    return null;
  }
  // pontos ao longo de uma linha (para os rótulos não passarem por cima dela)
  function amostraLinha(pts, passo) { const out = []; for (let i = 0; i < pts.length; i++) { out.push({ l: pts[i][0] - 3, r: pts[i][0] + 3, t: pts[i][1] - 3, b: pts[i][1] + 3 }); if (i) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (passo || 4)); for (let k = 1; k < n; k++) { const x = x0 + ((x1 - x0) * k) / n, y = y0 + ((y1 - y0) * k) / n; out.push({ l: x - 2, r: x + 2, t: y - 2, b: y + 2 }); } } } return out; }
  function tooltip(el) {
    let t = el.querySelector(':scope > .tip');
    if (!t) { t = document.createElement('div'); t.className = 'tip'; t.hidden = true; el.append(t); }
    return {
      show(x, y, title, lines) {
        t.replaceChildren();
        const h = document.createElement('div'); h.className = 'tip-t'; h.textContent = title; t.append(h);
        lines.forEach(([lab, val, cor]) => { const d = document.createElement('div'); if (cor) { const s = document.createElement('span'); s.textContent = '● '; s.style.color = cor; d.append(s); } d.append(document.createTextNode(lab + ': ' + val)); t.append(d); });
        t.hidden = false;
        const W = el.clientWidth || 600, tw = t.offsetWidth || 120;
        t.style.left = Math.max(0, Math.min(W - tw, x + 12)) + 'px'; t.style.top = Math.max(0, y - 12) + 'px';
      },
      hide() { t.hidden = true; },
    };
  }

  /* Linhas (com área opcional). s.area = true pinta o degradê; o.labels = true escreve todos os valores; padrão: só o último ponto. */
  function line(el, o) {
    const rows = o.rows, S = o.series, fmt = o.fmt, ft = o.fmtTip || fmt, fl = o.fmtLabel || ft, xl = o.xfmt || ((x) => F.mesC(x));
    const vals = rows.flatMap((r) => S.map((s) => r[s.key])).filter((v) => v != null && !isNaN(v));
    if (!vals.length) return empty(el);
    let lo = d3.min(vals), hi = d3.max(vals);
    if (o.zero || S.some((s) => s.area)) lo = Math.min(0, lo); else { const nn = lo >= 0, pad = (hi - lo) * 0.18 || Math.abs(hi) * 0.05 || 1; lo -= pad; hi += pad * 0.5; if (nn) lo = Math.max(0, lo); }
    const y0 = d3.scaleLinear([lo, hi], [0, 1]).nice(4), cats = rows.map((r) => r.x);
    // margem direita do tamanho do maior rótulo do último ponto (senão ele é cortado)
    const ultimoLen = o.labels === true || o.labels === false ? 0 : Math.max(0, ...S.map((s) => { const pts = rows.filter((r) => r[s.key] != null && !isNaN(r[s.key])); return pts.length ? fl(pts[pts.length - 1][s.key]).length : 0; }));
    const H = (o.H || 230) * ESC, ticks = y0.ticks(4), m = { t: 16, r: Math.max(30, ultimoLen * 6.4 + 26), b: 28, l: leftM(ticks.map(fmt)) };
    const { svg, W, defs } = base(el, H, o.label);
    const x = d3.scalePoint(cats, [m.l + 6, W - m.r]).padding(0.35), y = d3.scaleLinear(y0.domain(), [H - m.b, m.t]);
    grid(svg, y, m.l, W - m.r + 24, y.ticks(4), fmt);
    pickX(cats, W - m.l - m.r, 46, xl).forEach((c) => txt(svg, x(c), H - 9, xl(c), { anchor: 'middle' }));
    const pills = [], Lb = [], linhasPts = [];
    S.forEach((s, i) => {
      const col = s.color || SERIES[i % SERIES.length], pts = rows.filter((r) => r[s.key] != null && !isNaN(r[s.key]));
      if (!pts.length) return;
      if (s.area) svg.append('path').datum(pts).attr('d', d3.area().x((r) => x(r.x)).y0(y(Math.max(y0.domain()[0], Math.min(0, y0.domain()[1])))).y1((r) => y(r[s.key])).curve(d3.curveMonotoneX)).attr('fill', grad(defs, col));
      const fech = pts.filter((r) => !r._parcial), emAnd = pts.filter((r) => r._parcial);
      svg.append('path').datum(emAnd.length && fech.length > 1 ? fech : pts).attr('d', d3.line().x((r) => x(r.x)).y((r) => y(r[s.key])).curve(d3.curveMonotoneX)).attr('fill', 'none').attr('stroke', col).attr('stroke-width', 2.4).attr('stroke-linecap', 'round').attr('stroke-dasharray', s.dash || null);
      if (emAnd.length && fech.length > 1) { // mês em andamento: último trecho tracejado
        svg.append('path').datum([fech[fech.length - 1], emAnd[emAnd.length - 1]]).attr('d', d3.line().x((r) => x(r.x)).y((r) => y(r[s.key]))).attr('fill', 'none').attr('stroke', col).attr('stroke-width', 2.4).attr('stroke-dasharray', '4 4').attr('stroke-linecap', 'round');
      }
      if (o.labels === true) { pts.forEach((r) => Lb.push({ cx: x(r.x), top: y(r[s.key]) - 2, bot: y(r[s.key]) + 2, bw: 0, str: fl(r[s.key]), comp: o.fmtCompact ? o.fmtCompact(r[s.key]) : fl(r[s.key]), dir: 'up', cor: col })); linhasPts.push(pts.map((r) => [x(r.x), y(r[s.key])])); }
      else { const last = pts[pts.length - 1]; svg.append('circle').attr('cx', x(last.x)).attr('cy', y(last[s.key])).attr('r', 4.2).attr('fill', '#fff').attr('stroke', col).attr('stroke-width', 2.4); if (o.labels !== false) pills.push({ x: x(last.x) + 8, y: y(last[s.key]), str: fl(last[s.key]), col }); }
    });
    if (Lb.length) { // valores em todos os pontos: acima ou abaixo, completos ou compactos; se não couber em todos, nenhum
      const lb = Lb.map((q) => ({ ...q })), blq = y.ticks(4).map((t) => ({ l: m.l - 8 - String(fmt(t)).length * 6, r: m.l - 6, t: y(t) - 8, b: y(t) + 8 })).concat(...linhasPts.map((pp) => amostraLinha(pp, 4)));
      const B = { l: 0, r: W, t: 0, b: H - m.b };
      if (!planeja(svg, lb, { bounds: B, bloq: blq, barras: false, modos: ['topo-h', 'topo-h:c'] })) planeja(svg, lb.map((q) => ({ ...q, dir: 'down' })), { bounds: B, bloq: blq, barras: false, modos: ['topo-h', 'topo-h:c', 'topo-v', 'topo-v:c'] });
    }
    // rótulos de fim de linha que se sobrepõem são afastados na vertical
    pills.sort((a, b) => a.y - b.y).forEach((q, i, arr) => { const w = q.str.length * 6.4 + 12; for (let j = 0; j < i; j++) { const o2 = arr[j], w2 = o2.str.length * 6.4 + 12; if (Math.abs(q.y - o2.y) < 22 && q.x < o2.x + w2 && o2.x < q.x + w) q.y = o2.y + 22; } pill(svg, q.x, q.y, q.str, q.col); });
    const tip = tooltip(el), step = x.step();
    const hv = svg.append('line').attr('y1', m.t).attr('y2', H - m.b).attr('stroke', PAL.cinza).attr('stroke-dasharray', '2 3').attr('opacity', 0);
    svg.append('rect').attr('x', m.l).attr('y', m.t).attr('width', W - m.l - m.r + 24).attr('height', H - m.t - m.b).attr('fill', 'transparent')
      .on('pointermove', (ev) => { const [px, py] = d3.pointer(ev); const i = Math.max(0, Math.min(cats.length - 1, Math.round((px - x(cats[0])) / (step || 1)))); const r = rows[i]; hv.attr('x1', x(r.x)).attr('x2', x(r.x)).attr('opacity', 1); tip.show(x(r.x), py, xl(r.x) + (r._parcial ? ' (em andamento)' : ''), S.map((s, k) => [s.label, ft(r[s.key]), s.color || SERIES[k % SERIES.length]])); })
      .on('pointerleave', () => { hv.attr('opacity', 0); tip.hide(); });
  }

  /* Barras: agrupadas, empilhadas (stacked), 100% (pct100) e combo com linha em eixo secundário (o.line = {key,label,color,fmt}).
     o.colorFn(row, serie, i) escolhe a cor de cada barra; o.parcial = chave booleana da linha para marcar mês em andamento. */
  function bars(el, o) {
    const r1 = barsImpl(el, o, 16, false);
    if (r1.ok) return;
    if (r1.vNeed && r1.vNeed <= 96) { const r2 = barsImpl(el, o, r1.vNeed, true); if (r2.ok) return; }
    barsImpl(el, o, 4, 'nenhum'); // nada coube em todas as colunas: sem valores nas barras (ficam no balão)
  }
  function barsImpl(el, o, needIn, vertical) {
    const rows = o.rows.filter((r) => o.series.some((s) => r[s.key] != null)), S = o.series, ft = o.fmtTip || o.fmt, xl = o.xfmt || ((x) => F.mesC(x));
    if (!rows.length) { empty(el); return { ok: true }; }
    const L = o.line, stacked = o.stacked || o.pct100, tot = (r) => S.reduce((a, s) => a + (r[s.key] || 0), 0);
    const val = (r, s) => (o.pct100 ? (tot(r) ? (r[s.key] || 0) / tot(r) : 0) : r[s.key]);
    const fmt = o.pct100 ? F.pct0 || ((v) => Math.round(v * 100) + '%') : o.fmt, fl = o.fmtLabel || (o.pct100 ? fmt : ft);
    const P = o.line2; // linha extra no eixo principal (ex.: projeção de cada mês)
    const hi = o.pct100 ? 1 : Math.max(d3.max(rows, (r) => (stacked ? d3.sum(S, (s) => Math.max(0, r[s.key] || 0)) : d3.max(S, (s) => r[s.key] || 0))) || 1, P ? d3.max(rows, (r) => r[P.key]) || 0 : 0);
    const loV = o.pct100 || stacked ? 0 : Math.min(0, d3.min(rows, (r) => d3.min(S, (s) => r[s.key] || 0)));
    const y0 = d3.scaleLinear([loV, hi], [0, 1]).nice(4), cats = rows.map((r) => r.x), ticks = y0.ticks(4);
    const lv = L ? rows.map((r) => r[L.key]).filter((v) => v != null && !isNaN(v)) : [];
    const yr0 = L && lv.length ? d3.scaleLinear([Math.min(0, d3.min(lv)), (d3.max(lv) || 1) * 1.15], [0, 1]).nice(4) : null;
    const W0 = widthOf(el), rightM = yr0 ? 46 : 12, left = leftM(ticks.map(fmt));
    const band = (W0 - left - rightM) / cats.length, nbar = stacked ? 1 : S.length;
    const bw = Math.min(46, (band * 0.7) / nbar);
    const cmp = (v) => (o.fmtCompact ? o.fmtCompact(v) : o.fmt === F.brl ? F.brlC(v) : fl(v));
    const showTot = vertical !== 'nenhum' && !o.pct100 && o.labels !== false && cats.length <= (o.maxLabels || 30), segPed = o.labels === 'all';
    const totais = rows.map((r) => (stacked ? tot(r) : d3.max(S, (s) => r[s.key] || 0)));
    const need = showTot ? needIn : 4, hasNeg = loV < 0;
    // rótulos do eixo X: se não cabem em uma linha, quebram em até 3; se mesmo assim não cabem, escreve só alguns
    const maxCh = Math.max(4, Math.floor(band / 6.4)), labs = cats.map((c) => wrapLabel(String(xl(c)), maxCh)), linhasMax = Math.max(...labs.map((a) => a.length));
    const encaixa = linhasMax <= 3 && labs.every((a) => a.every((l) => l.length <= maxCh)), extraX = encaixa ? (linhasMax - 1) * 14 : 0;
    const H = (o.H || 240) * ESC, H2 = H + need * (hasNeg ? 2 : 1) + extraX, m = { t: 8 + need, r: rightM, b: 26 + (hasNeg ? need : 0) + extraX, l: left };
    const { svg, W } = base(el, H2, o.label);
    const x = d3.scaleBand(cats, [m.l, W - m.r]).padding(0.3), y = d3.scaleLinear(y0.domain(), [H2 - m.b, m.t]), yr = yr0 ? d3.scaleLinear(yr0.domain(), [H2 - m.b, m.t]) : null;
    grid(svg, y, m.l, W - m.r, y.ticks(4), fmt);
    if (yr) yr.ticks(4).forEach((t) => txt(svg, W - m.r + 8, yr(t), L.fmt ? L.fmt(t) : t, { anchor: 'start', fill: L.color || PAL.laranja }));
    if (encaixa) cats.forEach((c, i) => { const hw = Math.max(...labs[i].map((l) => l.length)) * 6 / 2; txtLinhas(svg, Math.min(W - 2 - hw, Math.max(2 + hw, x(c) + x.bandwidth() / 2)), H2 - 9, labs[i], { anchor: 'middle' }); });
    else pickX(cats, W - m.l - m.r, 40, xl).forEach((c) => { const hw = String(xl(c)).length * 6 / 2; txt(svg, Math.min(W - 2 - hw, Math.max(2 + hw, x(c) + x.bandwidth() / 2)), H2 - 9, xl(c), { anchor: 'middle' }); });
    const xi = d3.scaleBand(S.map((s) => s.key), [0, x.bandwidth()]).padding(0.12);
    const colOf = (r, s, i) => (o.colorFn ? o.colorFn(r, s, i) : o.signColor ? (r[s.key] < 0 ? PAL.negativo : PAL.positivo) : (s.color || SERIES[i % SERIES.length]));
    let linhaBloq = [];
    const g = svg.append('g'), Lb = [], segs = [];
    rows.forEach((r) => {
      const par = r[o.parcial === undefined ? '_parcial' : o.parcial], ex = par ? { stroke: PAL.violetaEscuro, opacity: 0.55 } : null;
      let acc = 0; const cx0 = x(r.x) + x.bandwidth() / 2;
      S.forEach((s, i) => {
        const v0 = r[s.key]; if (v0 == null) return; const v = val(r, s), col = colOf(r, s, i);
        if (stacked) {
          const h = Math.max(0, y(acc) - y(acc + v)), last = i === S.length - 1 || S.slice(i + 1).every((q) => !val(r, q));
          rbar(g, cx0 - bw / 2, y(acc + v), bw, h, last ? 4 : 0, col, ex);
          if (v !== 0 && S.length > 1) segs.push({ cx: cx0, y: y(acc + v) + h / 2, h, str: fl(v), col });
          acc += v;
        } else {
          const w = Math.min(bw, xi.bandwidth()), y1 = y(Math.max(0, v)), y2 = y(Math.min(0, v)), so = S.filter((q) => r[q.key] != null).length === 1;
          const bx = so ? x(r.x) + (x.bandwidth() - w) / 2 : x(r.x) + xi(s.key) + (xi.bandwidth() - w) / 2; // linha com um só valor fica centralizada
          rbar(g, bx, y1, w, Math.max(0, y2 - y1), 4, col, ex);
          if (showTot) Lb.push({ cx: bx + w / 2, top: y1, bot: y2, bw: w, str: fl(v), comp: cmp(v), dir: v >= 0 ? 'up' : 'down', cor: col });
        }
      });
      if (stacked && showTot) Lb.push({ cx: cx0, top: y(acc), bot: y(0), bw: bw, str: fl(acc), comp: cmp(acc), dir: 'up', fill: PAL.eixo });
    });
    let okRot = true;
    if (yr) {
      const pts = rows.filter((r) => r[L.key] != null && !isNaN(r[L.key])), col = L.color || PAL.laranja;
      svg.append('path').datum(pts).attr('d', d3.line().x((r) => x(r.x) + x.bandwidth() / 2).y((r) => yr(r[L.key])).curve(d3.curveMonotoneX)).attr('fill', 'none').attr('stroke', col).attr('stroke-width', 2.4);
      svg.append('g').selectAll('circle').data(pts).join('circle').attr('cx', (r) => x(r.x) + x.bandwidth() / 2).attr('cy', (r) => yr(r[L.key])).attr('r', 3.4).attr('fill', '#fff').attr('stroke', col).attr('stroke-width', 2);
      linhaBloq = amostraLinha(pts.map((r) => [x(r.x) + x.bandwidth() / 2, yr(r[L.key])]), 4);
    }
    if (P) {
      const pp = rows.filter((r) => r[P.key] != null && !isNaN(r[P.key])), col = P.color || PAL.grafite, pts2 = pp.map((r) => [x(r.x) + x.bandwidth() / 2, y(r[P.key])]);
      if (pp.length) {
        svg.append('path').datum(pp).attr('d', d3.line().x((r) => x(r.x) + x.bandwidth() / 2).y((r) => y(r[P.key])).curve(d3.curveMonotoneX)).attr('fill', 'none').attr('stroke', col).attr('stroke-width', 2).attr('stroke-dasharray', '5 4');
        svg.append('g').selectAll('circle').data(pp).join('circle').attr('cx', (r) => x(r.x) + x.bandwidth() / 2).attr('cy', (r) => y(r[P.key])).attr('r', 3).attr('fill', col);
        linhaBloq = linhaBloq.concat(amostraLinha(pts2, 4));
      }
    }
    if (showTot && Lb.length) {
      const bounds = { l: 0, r: yr ? W - m.r + 4 : W, t: 0, b: H2 - m.b + (hasNeg ? need : 0) };
      const eixo = y.ticks(4).map((t) => ({ l: m.l - 8 - String(fmt(t)).length * 6, r: m.l - 6, t: y(t) - 8, b: y(t) + 8 }));
      const modos = vertical === true ? ['topo-v', 'topo-v:c'] : stacked ? ['topo-h', 'topo-h:c'] : ['topo-h', 'topo-h:c', 'dentro-h', 'dentro-h:c', 'dentro-v', 'dentro-v:c', 'dentro-vb', 'dentro-vb:c', 'dentro-vt', 'dentro-vt:c'];
      okRot = !!planeja(svg, Lb, { bounds, bloq: eixo.concat(linhaBloq), modos });
    }
    // valores dentro dos segmentos (barras empilhadas): só se couberem em TODOS os segmentos; senão nenhum
    if (segPed && segs.length && segs.every((q) => q.h >= 15 && tw(q.str) <= bw + 2)) segs.forEach((q) => txt(svg, q.cx, q.y, q.str, { anchor: 'middle', size: 9.5, fill: lum(q.col) > 150 ? PAL.grafite : '#fff', weight: 500 }));
    const tip = tooltip(el);
    svg.append('g').selectAll('rect').data(rows).join('rect').attr('x', (r) => x(r.x) - 4).attr('width', x.bandwidth() + 8).attr('y', m.t).attr('height', H2 - m.t - m.b).attr('fill', 'transparent')
      .on('pointermove', (ev, r) => {
        const [px, py] = d3.pointer(ev, svg.node()); const lines = S.map((s, i) => [s.label, (r[s.key] == null && r[o.parcial === undefined ? '_parcial' : o.parcial] ? 'ainda não lançado' : ft(r[s.key])) + (o.pct100 && tot(r) ? ' (' + fmt(val(r, s)) + ')' : ''), colOf(r, s, i)]);
        if (stacked && S.length > 1 && !o.pct100) lines.push(['Total', ft(tot(r)), PAL.grafite]);
        if (P) lines.push([P.label, r[P.key] != null && !isNaN(r[P.key]) ? (P.fmtTip || ft)(r[P.key]) + (P.faixa && r[P.faixa[0]] != null ? ` (entre ${(P.fmtTip || ft)(r[P.faixa[0]])} e ${(P.fmtTip || ft)(r[P.faixa[1]])})` : '') : 'sem histórico para projetar', P.color || PAL.grafite]);
        if (L) lines.push([L.label, r[L.key] != null && !isNaN(r[L.key]) ? (L.fmtTip || L.fmt || String)(r[L.key]) : (r[o.parcial === undefined ? '_parcial' : o.parcial] ? 'ainda não lançada (mês em andamento)' : 'sem dado'), L.color || PAL.laranja]);
        tip.show(px * (el.clientWidth || W) / W, py, xl(r.x) + (r[o.parcial === undefined ? '_parcial' : o.parcial] ? ' (em andamento)' : ''), lines);
      })
      .on('pointerleave', () => tip.hide());
    const vNeed = Math.max(...Lb.map((q) => tw(q.str))) + 8;
    return { ok: !showTot || !Lb.length || okRot, vNeed };
  }

  /* Ranking em barras horizontais: rows [{label, value, extra, color}]. o.share = true escreve a participação; o.heat = true escurece conforme o valor. */
  function hbar(el, o) {
    const rows = o.rows; if (!rows.length) return empty(el, o.vazio || 'Nenhum registro no período.');
    const bh = o.bh || 26, H = rows.length * bh + 12, { svg, W } = base(el, H, o.label), total = d3.sum(rows, (r) => r.value) || 1, mx = d3.max(rows, (r) => r.value) || 1;
    const lw = Math.min(W * 0.4, 16 + Math.max(...rows.map((r) => String(r.label).length)) * 6.6), vw = Math.max(64, 16 + (o.fmt(mx).length + (o.share ? 7 : 0)) * 6.3);
    const x = d3.scaleLinear([0, mx], [lw, W - vw]), tip = tooltip(el);
    rows.forEach((r, i) => {
      const yy = 6 + i * bh; let t = String(r.label); const mc = Math.floor((lw - 14) / 6.6); if (t.length > mc) t = t.slice(0, Math.max(1, mc - 1)) + '…';
      txt(svg, lw - 8, yy + bh / 2, t, { anchor: 'end', fill: PAL.grafite, size: 11.5 });
      svg.append('rect').attr('x', lw).attr('y', yy + 5).attr('height', bh - 10).attr('width', W - vw - lw).attr('rx', 4).attr('fill', '#F3F4F9');
      svg.append('rect').attr('x', lw).attr('y', yy + 5).attr('height', bh - 10).attr('width', Math.max(2, x(r.value) - lw)).attr('rx', 4).attr('fill', r.color || o.color || PAL.violeta).attr('opacity', o.heat ? 0.35 + 0.65 * (r.value / mx) : 1);
      txt(svg, W - vw + 8, yy + bh / 2, o.fmt(r.value) + (o.share ? (o.unidade ? ' · ' : '  ') + Math.round((r.value / total) * 100) + '%' : ''), { fill: PAL.grafite, weight: 500, size: 11.5 });
      svg.append('rect').attr('x', 0).attr('y', yy).attr('width', W).attr('height', bh).attr('fill', 'transparent')
        .on('pointermove', (ev) => { const [px, py] = d3.pointer(ev, svg.node()); tip.show(px * (el.clientWidth || W) / W, py, String(r.label), r.extra || (o.unidade ? [[o.unidade.charAt(0).toUpperCase() + o.unidade.slice(1), o.fmt(r.value) + ' ' + (o.unidade_s && r.value === 1 ? o.unidade_s : o.unidade)], ['Participação', Math.round((r.value / total) * 100) + '% do total']] : [['Valor', o.fmt(r.value)], ['Participação', Math.round((r.value / total) * 100) + '%']])); })
        .on('pointerleave', () => tip.hide());
    });
  }

  /* Rosca: rows [{label, value, color}]; o.centro = {t, s} escreve no meio. Legenda ao lado (ou embaixo em telas estreitas). */
  function donut(el, o) {
    const rows = o.rows.filter((r) => r.value > 0); if (!rows.length) return empty(el);
    const W0 = widthOf(el), side = W0 >= 440, size = side ? Math.min(190, W0 * 0.42) : Math.min(180, W0 - 40), legH = side ? 0 : rows.length * 20 + 6;
    const H = Math.max(size + 16, side ? rows.length * 24 + 16 : 0) + legH, { svg, W } = base(el, H, o.label), total = d3.sum(rows, (r) => r.value);
    const cx = side ? size / 2 + 14 : W / 2, cy = size / 2 + 8, R = size / 2, tip = tooltip(el);
    const col = (r, i) => r.color || SERIES[i % SERIES.length], arc = d3.arc().innerRadius(R * 0.62).outerRadius(R).cornerRadius(3).padAngle(0.012);
    const g = svg.append('g').attr('transform', `translate(${cx},${cy})`), data = d3.pie().sort(null).value((r) => r.value)(rows);
    g.selectAll('path').data(data).join('path').attr('d', arc).attr('fill', (d, i) => col(d.data, i))
      .on('pointermove', (ev, d) => { const [px, py] = d3.pointer(ev, svg.node()); tip.show(px * (el.clientWidth || W) / W, py, d.data.label, [['Valor', o.fmt(d.data.value)], ['Participação', (d.data.value / total * 100).toFixed(1).replace('.', ',') + '%']]); })
      .on('pointerleave', () => tip.hide());
    if (o.centro) { txt(svg, cx, cy - 6, o.centro.t, { anchor: 'middle', size: 17, weight: 700, fill: PAL.grafite }); txt(svg, cx, cy + 13, o.centro.s || '', { anchor: 'middle', size: 10.5 }); }
    rows.forEach((r, i) => {
      const lx = side ? size + 40 : 14, ly = side ? 14 + i * 24 : size + 22 + i * 20;
      svg.append('rect').attr('x', lx).attr('y', ly - 5).attr('width', 10).attr('height', 10).attr('rx', 3).attr('fill', col(r, i));
      let t = String(r.label); const mc = Math.floor(((side ? W - lx - (o.valores ? 150 : 100) : W - (o.valores ? 160 : 120)) - 20) / 6.4); if (t.length > mc) t = t.slice(0, Math.max(1, mc - 1)) + '…';
      txt(svg, lx + 18, ly, t, { fill: PAL.grafite, size: 11.5 });
      txt(svg, W - 12, ly, (o.valores ? o.fmt(r.value) + ' · ' : '') + Math.round(r.value / total * 100) + '%', { anchor: 'end', weight: 600, fill: PAL.grafite, size: 11.5 });
    });
  }

  /* Ponte (waterfall): steps [{label, value, total?}] */
  function waterfall(el, o) {
    let run = 0; const bars_ = [];
    o.steps.forEach((s) => { if (s.total) { bars_.push({ ...s, a: 0, b: s.value }); run = s.value; } else { bars_.push({ ...s, a: run, b: run + s.value }); run += s.value; } });
    const ext = bars_.flatMap((b) => (b.total ? [b.b] : [b.a, b.b]));
    let lo = d3.min(ext), hi = d3.max(ext); const pad = (hi - lo) * 0.3 || hi * 0.02 || 1; lo -= pad; hi += pad * 0.4;
    if (o.zero) lo = Math.min(0, lo);
    const y0 = d3.scaleLinear([lo, hi], [0, 1]).nice(4), H = (o.H || 260) * ESC + 14, fmt = o.fmt || F.brlC, m = { t: 26, r: 10, b: 54, l: leftM(y0.ticks(4).map(fmt)) };
    const { svg, W } = base(el, H, o.label);
    const x = d3.scaleBand(bars_.map((b) => b.label), [m.l, W - m.r]).padding(0.3), y = d3.scaleLinear(y0.domain(), [H - m.b, m.t]);
    grid(svg, y, m.l, W - m.r, y.ticks(4), fmt);
    const tip = tooltip(el), ft = o.fmtTip || F.brl, fs = o.fmtTipS || F.brlS, g = svg.append('g'), Lb = [], estreito = x.bandwidth() < 76, comp = (v) => (v < 0 ? '-' : '+') + fmt(Math.abs(v));
    bars_.forEach((b, i) => {
      const top = b.total ? y(b.b) : y(Math.max(b.a, b.b)), bot = b.total ? H - m.b : y(Math.min(b.a, b.b));
      const col = b.total ? PAL.grafite : b.value >= 0 ? PAL.positivo : PAL.negativo, cx = x(b.label) + x.bandwidth() / 2;
      rbar(g, x(b.label), top, x.bandwidth(), Math.max(2, bot - top), 4, col);
      if (i < bars_.length - 1) { const nx = bars_[i + 1], ly = y(b.b); svg.append('line').attr('x1', x(b.label) + x.bandwidth()).attr('x2', x(nx.label)).attr('y1', ly).attr('y2', ly).attr('stroke', PAL.cinza).attr('stroke-dasharray', '2 3'); }
      svg.append('rect').attr('x', x(b.label)).attr('width', x.bandwidth()).attr('y', m.t).attr('height', H - m.t - m.b).attr('fill', 'transparent')
        .on('pointermove', (ev) => { const [px, py] = d3.pointer(ev, svg.node()); tip.show(px * (el.clientWidth || W) / W, py, b.label, [[b.total ? 'Valor' : 'Variação', b.total ? ft(b.value) : fs(b.value)]]); })
        .on('pointerleave', () => tip.hide());
      Lb.push({ cx, top, bot: top, bw: x.bandwidth(), str: b.total ? ft(b.value) : fs(b.value), comp: b.total ? fmt(b.value) : comp(b.value), dir: 'up' });
      const lin = wrapLabel(b.label, Math.max(5, Math.floor(x.bandwidth() / 5.6))).slice(0, 3);
      const hw = Math.max(...lin.map((l) => l.length)) * 5.9 / 2, cxl = Math.min(W - 2 - hw, Math.max(2 + hw, cx));
      lin.forEach((l, k) => txt(svg, cxl, H - m.b + 15 + k * 14, l, { anchor: 'middle', size: estreito ? 10 : 11 }));
    });
    planeja(svg, Lb, { bounds: { l: 0, r: W, t: 0, b: H - m.b }, barras: false, modos: ['topo-h', 'topo-h:c', 'topo-v', 'topo-v:c'] });
  }

  /* Minigráfico dos cards: linha com área em degradê e ponto final. Devolve um elemento SVG. */
  function spark(arr, o) {
    o = o || {}; const ok = (arr || []).filter((v) => v != null && isFinite(v)); if (ok.length < 2) return null;
    const W = o.w || 110, H = o.h || 34, p = 3, lo = Math.min(...ok), hi = Math.max(...ok), n = arr.length, col = o.color || PAL.violeta, ns = 'http://www.w3.org/2000/svg', id = 'sp' + (++UID);
    const xs = (i) => p + (i * (W - 2 * p - 3)) / Math.max(1, n - 1), ys = (v) => (hi === lo ? H / 2 : H - p - ((v - lo) / (hi - lo)) * (H - 2 * p));
    let d = '', first = null, last = null; arr.forEach((v, i) => { if (v == null || !isFinite(v)) return; d += (d ? 'L' : 'M') + xs(i).toFixed(1) + ' ' + ys(v).toFixed(1); if (!first) first = [xs(i), ys(v)]; last = [xs(i), ys(v)]; });
    const svg = document.createElementNS(ns, 'svg'); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('width', W); svg.setAttribute('height', H); svg.setAttribute('class', 'spark'); svg.setAttribute('aria-hidden', 'true');
    const defs = document.createElementNS(ns, 'defs'), lg = document.createElementNS(ns, 'linearGradient'); lg.setAttribute('id', id); lg.setAttribute('x1', 0); lg.setAttribute('x2', 0); lg.setAttribute('y1', 0); lg.setAttribute('y2', 1);
    [['0%', 0.3], ['100%', 0]].forEach(([off, op]) => { const s = document.createElementNS(ns, 'stop'); s.setAttribute('offset', off); s.setAttribute('stop-color', col); s.setAttribute('stop-opacity', op); lg.append(s); }); defs.append(lg); svg.append(defs);
    const area = document.createElementNS(ns, 'path'); area.setAttribute('d', d + `L${last[0].toFixed(1)} ${H}L${first[0].toFixed(1)} ${H}Z`); area.setAttribute('fill', `url(#${id})`); svg.append(area);
    const path = document.createElementNS(ns, 'path'); path.setAttribute('d', d); path.setAttribute('fill', 'none'); path.setAttribute('stroke', col); path.setAttribute('stroke-width', '2'); path.setAttribute('stroke-linecap', 'round'); svg.append(path);
    const c = document.createElementNS(ns, 'circle'); c.setAttribute('cx', last[0]); c.setAttribute('cy', last[1]); c.setAttribute('r', '2.8'); c.setAttribute('fill', PAL.laranja); svg.append(c);
    return svg;
  }

  /* SVG -> imagem (fundo branco) para o PDF. Embute a fonte Exo no SVG, senão o navegador troca por outra ao rasterizar. */
  function toImg(el, scale) {
    const svg = el.querySelector('svg'); if (!svg) return Promise.resolve(null);
    const vb = svg.getAttribute('viewBox').split(' ').map(Number), w = vb[2], h = vb[3];
    const clone = svg.cloneNode(true); clone.setAttribute('width', w); clone.setAttribute('height', h);
    if (FONT_CSS) { const st = document.createElementNS('http://www.w3.org/2000/svg', 'style'); st.textContent = FONT_CSS; clone.insertBefore(st, clone.firstChild); }
    const src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(clone));
    return new Promise((res) => {
      const img = new Image();
      img.onload = () => { try { const c = document.createElement('canvas'); c.width = w * (scale || 2); c.height = h * (scale || 2); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height); res({ data: c.toDataURL('image/jpeg', 0.92), w, h }); } catch (e) { res(null); } };
      img.onerror = () => res(null); img.src = src;
    });
  }

  window.Charts = { PAL, SERIES, FONT, line, bars, hbar, donut, waterfall, spark, toImg, toPng: toImg, empty, setEscala: (v) => { ESC = v || 1; }, setFontCss: (css) => { FONT_CSS = css || ''; } };
})();
