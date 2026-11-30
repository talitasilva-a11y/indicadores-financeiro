/* Gráficos em SVG (d3). Todo o estilo vai em atributos para o SVG poder ser exportado para o PDF.
   Cores: positivo / melhoria = roxo; negativo / piora = laranja. */
(function () {
  'use strict';
  const F = window.FinModel.F;
  const PAL = { violeta: '#7063F0', laranja: '#FF7029', grafite: '#1C1F26', violetaClaro: '#A9A2F7', laranjaClaro: '#FFB08A', cinza: '#8B90A0', violetaEscuro: '#4A3FC4', grade: '#E4E6EE', eixo: '#5B6072' };
  PAL.positivo = PAL.violeta; PAL.negativo = PAL.laranja;
  const SERIES = [PAL.violeta, PAL.laranja, PAL.grafite, PAL.violetaClaro, PAL.laranjaClaro, PAL.cinza];
  const FONT = 'Inter, Arial, sans-serif';
  let ESC = 1; // fator de altura (o PDF usa gráficos mais baixos)
  const CW = 5.5, LS = 9.5; // largura média de um caractere e tamanho da fonte dos valores

  const widthOf = (el) => Math.max(300, el.clientWidth || 640);
  function base(el, H, label) {
    el.replaceChildren(); el.style.position = 'relative';
    const W = widthOf(el);
    const svg = d3.select(el).append('svg').attr('xmlns', 'http://www.w3.org/2000/svg').attr('viewBox', `0 0 ${W} ${H}`).attr('width', '100%').attr('height', H).attr('role', 'img').attr('aria-label', label || '').style('display', 'block');
    svg.append('rect').attr('width', W).attr('height', H).attr('fill', '#ffffff');
    return { svg, W, H };
  }
  const txt = (g, x, y, s, o) => { o = o || {}; return g.append('text').attr('x', x).attr('y', y).attr('dy', o.dy || '0.32em').attr('text-anchor', o.anchor || 'start').attr('font-family', FONT).attr('font-size', o.size || 11).attr('fill', o.fill || PAL.eixo).attr('font-weight', o.weight || 400).text(s); };
  const leftM = (labels) => 14 + Math.max(...labels.map((s) => String(s).length)) * 6.4;
  const pickX = (cats, inner, min) => { const k = Math.max(1, Math.ceil((cats.length * (min || 44)) / Math.max(1, inner))); return cats.filter((_, i) => i % k === 0); };
  function empty(el, msg) { el.replaceChildren(); const p = document.createElement('p'); p.className = 'vazio'; p.textContent = msg || 'Sem dados para este período.'; el.append(p); }
  function grid(svg, y, x0, x1, ticks, fmt) { ticks.forEach((t) => { svg.append('line').attr('x1', x0).attr('x2', x1).attr('y1', y(t)).attr('y2', y(t)).attr('stroke', PAL.grade); txt(svg, x0 - 6, y(t), fmt(t), { anchor: 'end' }); }); }
  const lum = (hex) => { const n = parseInt(hex.slice(1), 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255; return 0.299 * r + 0.587 * g + 0.114 * b; };

  /* valor escrito junto de uma barra ou ponto. dir: 'up' ou 'down'. rot: texto na vertical. */
  function valor(svg, x, y, str, dir, rot, fill) {
    const t = svg.append('text').attr('font-family', FONT).attr('font-size', LS).attr('fill', fill || PAL.grafite).text(str);
    if (rot) { t.attr('transform', `translate(${x},${dir === 'up' ? y - 4 : y + 4}) rotate(-90)`).attr('text-anchor', dir === 'up' ? 'start' : 'end').attr('dy', '0.35em'); }
    else t.attr('x', x).attr('y', dir === 'up' ? y - 5 : y + 12).attr('text-anchor', 'middle');
  }

  function tooltip(el) {
    let t = el.querySelector(':scope > .tip');
    if (!t) { t = document.createElement('div'); t.className = 'tip'; t.hidden = true; el.append(t); }
    return {
      show(x, y, title, lines) {
        t.replaceChildren();
        const h = document.createElement('div'); h.className = 'tip-t'; h.textContent = title; t.append(h);
        lines.forEach(([lab, val, cor]) => { const d = document.createElement('div'); if (cor) { const s = document.createElement('span'); s.textContent = '\u25CF '; s.style.color = cor; d.append(s); } d.append(document.createTextNode(`${lab}: ${val}`)); t.append(d); });
        t.hidden = false;
        const W = el.clientWidth || 600, tw = t.offsetWidth || 120;
        t.style.left = Math.max(0, Math.min(W - tw, x + 12)) + 'px'; t.style.top = Math.max(0, y - 12) + 'px';
      },
      hide() { t.hidden = true; },
    };
  }

  /* Linhas */
  function line(el, o) {
    const rows = o.rows, S = o.series, fmt = o.fmt, ft = o.fmtTip || fmt, fl = o.fmtLabel || ft, xl = o.xfmt || ((x) => F.mesC(x));
    const vals = rows.flatMap((r) => S.map((s) => r[s.key])).filter((v) => v != null && !isNaN(v));
    if (!vals.length) return empty(el);
    let lo = d3.min(vals), hi = d3.max(vals);
    if (o.zero) lo = Math.min(0, lo); else { const pad = (hi - lo) * 0.15 || Math.abs(hi) * 0.05 || 1; lo -= pad; hi += pad * 0.5; }
    const y0 = d3.scaleLinear([lo, hi], [0, 1]).nice(5);
    const cats = rows.map((r) => r.x), showLbl = o.labels !== false;
    const idxLbl = (i) => (o.labelOnly ? o.labelOnly(rows[i], i) : true);
    const maxLen = showLbl ? Math.max(...rows.flatMap((r, i) => (idxLbl(i) ? S.map((s) => (r[s.key] == null ? 0 : fl(r[s.key]).length)) : [0]))) : 0;
    const H = (o.H || 250) * ESC, ticks = y0.ticks(5), many = S.length > 1;
    const labPts = o.labelOnly ? rows.filter((_, i) => idxLbl(i)).length : rows.length;
    const innerEst = widthOf(el) - 70, rot = showLbl && maxLen * CW > (innerEst / Math.max(1, labPts)) * 0.92;
    const need = showLbl ? (rot ? maxLen * CW + 8 : 18) : 0;
    const m = { t: 10 + need, r: 22, b: 26 + (many ? need : 0), l: leftM(ticks.map(fmt)) };
    const H2 = H + need * (many ? 2 : 1);
    const { svg, W } = base(el, H2, o.label);
    const x = d3.scalePoint(cats, [m.l, W - m.r]).padding(0.4), y = d3.scaleLinear(y0.domain(), [H2 - m.b, m.t]);
    grid(svg, y, m.l, W - m.r, y.ticks(5), fmt);
    pickX(cats, W - m.l - m.r).forEach((c) => txt(svg, x(c), H2 - 9, xl(c), { anchor: 'middle' }));
    S.forEach((s, i) => {
      const col = s.color || SERIES[i % SERIES.length];
      const pts = rows.filter((r) => r[s.key] != null && !isNaN(r[s.key]));
      svg.append('path').datum(pts).attr('d', d3.line().x((r) => x(r.x)).y((r) => y(r[s.key]))).attr('fill', 'none').attr('stroke', col).attr('stroke-width', 2.2).attr('stroke-dasharray', s.dash || null);
      if (pts.length <= 24) svg.append('g').selectAll('circle').data(pts).join('circle').attr('cx', (r) => x(r.x)).attr('cy', (r) => y(r[s.key])).attr('r', 3).attr('fill', col);
    });
    if (showLbl) rows.forEach((r, i) => {
      if (!idxLbl(i)) return;
      const ord = S.map((s, k) => ({ k, v: r[s.key] })).filter((q) => q.v != null && !isNaN(q.v)).sort((a, b) => b.v - a.v);
      ord.forEach((q, rank) => valor(svg, x(r.x), y(q.v), fl(q.v), !many || rank === 0 ? 'up' : 'down', rot));
    });
    const tip = tooltip(el), step = x.step();
    const hv = svg.append('line').attr('y1', m.t).attr('y2', H2 - m.b).attr('stroke', PAL.cinza).attr('opacity', 0);
    svg.append('rect').attr('x', m.l).attr('y', m.t).attr('width', W - m.l - m.r).attr('height', H2 - m.t - m.b).attr('fill', 'transparent')
      .on('pointermove', (ev) => { const [px, py] = d3.pointer(ev); const i = Math.max(0, Math.min(cats.length - 1, Math.round((px - x(cats[0])) / (step || 1)))); const r = rows[i]; hv.attr('x1', x(r.x)).attr('x2', x(r.x)).attr('opacity', 1); tip.show(x(r.x) * (el.clientWidth || W) / W, py, o.tipTitle ? o.tipTitle(r.x) : F.mes(r.x), S.map((s, k) => [s.label, ft(r[s.key]), s.color || SERIES[k % SERIES.length]])); })
      .on('pointerleave', () => { hv.attr('opacity', 0); tip.hide(); });
  }

  /* Barras agrupadas ou empilhadas. signColor: cada barra fica roxa se positiva e laranja se negativa. */
  function bars(el, o) {
    const rows = o.rows.filter((r) => o.series.some((s) => r[s.key] != null)), S = o.series, fmt = o.fmt, ft = o.fmtTip || fmt, fl = o.fmtLabel || ft, xl = o.xfmt || ((x) => F.mesC(x));
    if (!rows.length) return empty(el);
    const hi = o.stacked ? d3.max(rows, (r) => d3.sum(S, (s) => Math.max(0, r[s.key] || 0))) : d3.max(rows, (r) => d3.max(S, (s) => r[s.key] || 0));
    const loV = o.stacked ? 0 : Math.min(0, d3.min(rows, (r) => d3.min(S, (s) => r[s.key] || 0)));
    const y0 = d3.scaleLinear([loV, hi || 1], [0, 1]).nice(5);
    const showLbl = o.labels !== false, cats = rows.map((r) => r.x);
    const W0 = widthOf(el), ticks = y0.ticks(5), left = leftM(ticks.map(fmt));
    const band = (W0 - left - 12) / cats.length, bw = o.stacked ? band * 0.75 : (band * 0.75) / S.length;
    const lenOf = (v) => (v == null ? 0 : fl(v).length);
    const maxLen = showLbl ? Math.max(...rows.map((r) => (o.stacked ? lenOf(d3.sum(S, (s) => r[s.key] || 0)) : Math.max(...S.map((s) => lenOf(r[s.key])))))) : 0;
    const rot = showLbl && maxLen * CW > bw * 1.05;
    const need = showLbl ? (rot ? maxLen * CW + 8 : 18) : 0, hasNeg = loV < 0;
    const H = (o.H || 250) * ESC, H2 = H + need * (hasNeg ? 2 : 1);
    const m = { t: 8 + need, r: 12, b: 26 + (hasNeg ? need : 0), l: left };
    const { svg, W } = base(el, H2, o.label);
    const x = d3.scaleBand(cats, [m.l, W - m.r]).padding(0.25), y = d3.scaleLinear(y0.domain(), [H2 - m.b, m.t]);
    grid(svg, y, m.l, W - m.r, y.ticks(5), fmt);
    pickX(cats, W - m.l - m.r).forEach((c) => txt(svg, x(c) + x.bandwidth() / 2, H2 - 9, xl(c), { anchor: 'middle' }));
    const xi = d3.scaleBand(S.map((s) => s.key), [0, x.bandwidth()]).padding(0.08);
    const colOf = (s, i, v) => (o.signColor ? (v < 0 ? PAL.negativo : PAL.positivo) : (s.color || SERIES[i % SERIES.length]));
    rows.forEach((r) => {
      let acc = 0;
      S.forEach((s, i) => {
        const v = r[s.key]; if (v == null) return; const col = colOf(s, i, v);
        if (o.stacked) {
          const h = Math.max(0, y(acc) - y(acc + v)); svg.append('rect').attr('x', x(r.x)).attr('width', x.bandwidth()).attr('y', y(acc + v)).attr('height', h).attr('fill', col);
          if (showLbl && v !== 0 && S.length > 1) {
            const str = fl(v), need2 = rot ? str.length * CW + 6 : 14;
            if (h >= need2) { const cx = x(r.x) + x.bandwidth() / 2, cy = y(acc + v) + h / 2; const t = svg.append('text').attr('font-family', FONT).attr('font-size', LS - 0.5).attr('fill', lum(col) > 150 ? PAL.grafite : '#ffffff').text(str); if (rot) t.attr('transform', `translate(${cx},${cy}) rotate(-90)`).attr('text-anchor', 'middle').attr('dy', '0.35em'); else t.attr('x', cx).attr('y', cy).attr('dy', '0.35em').attr('text-anchor', 'middle'); }
          }
          acc += v;
        } else {
          const y1 = y(Math.max(0, v)), y2 = y(Math.min(0, v)); const bx = x(r.x) + xi(s.key);
          svg.append('rect').attr('x', bx).attr('width', xi.bandwidth()).attr('y', y1).attr('height', Math.max(0, y2 - y1)).attr('fill', col);
          if (showLbl) valor(svg, bx + xi.bandwidth() / 2, v >= 0 ? y1 : y2, fl(v), v >= 0 ? 'up' : 'down', rot);
        }
      });
      if (o.stacked && showLbl) valor(svg, x(r.x) + x.bandwidth() / 2, y(d3.sum(S, (s) => r[s.key] || 0)), fl(d3.sum(S, (s) => r[s.key] || 0)), 'up', rot);
    });
    const tip = tooltip(el);
    svg.append('g').selectAll('rect').data(rows).join('rect').attr('x', (r) => x(r.x)).attr('width', x.bandwidth()).attr('y', m.t).attr('height', H2 - m.t - m.b).attr('fill', 'transparent')
      .on('pointermove', (ev, r) => { const [px, py] = d3.pointer(ev, svg.node()); const lines = S.map((s, i) => [s.label, ft(r[s.key]), colOf(s, i, r[s.key])]); if (o.stacked && S.length > 1) lines.push(['Total', ft(d3.sum(S, (s) => r[s.key] || 0))]); tip.show(px * (el.clientWidth || W) / W, py, o.tipTitle ? o.tipTitle(r.x) : F.mes(r.x), lines); })
      .on('pointerleave', () => tip.hide());
  }

  /* Barras horizontais: rows [{label, value, extra}] */
  function hbar(el, o) {
    const rows = o.rows; if (!rows.length) return empty(el, o.vazio || 'Nenhum registro no período.');
    const bh = 22, H = rows.length * bh + 10, { svg, W } = base(el, H, o.label);
    const lw = Math.min(W * 0.42, 14 + Math.max(...rows.map((r) => String(r.label).length)) * 7.2), vw = Math.max(60, 14 + o.fmt(d3.max(rows, (r) => r.value)).length * 6.2);
    const x = d3.scaleLinear([0, d3.max(rows, (r) => r.value) || 1], [lw, W - vw]), tip = tooltip(el);
    rows.forEach((r, i) => {
      const yy = 5 + i * bh; let t = String(r.label); const mc = Math.floor((lw - 12) / 7.2); if (t.length > mc) t = t.slice(0, Math.max(1, mc - 1)) + '\u2026';
      txt(svg, lw - 6, yy + bh / 2, t, { anchor: 'end', fill: PAL.grafite });
      svg.append('rect').attr('x', lw).attr('y', yy + 3).attr('height', bh - 6).attr('width', Math.max(1, x(r.value) - lw)).attr('fill', r.color || o.color || PAL.violeta);
      txt(svg, x(r.value) + 5, yy + bh / 2, o.fmt(r.value), { fill: PAL.grafite });
      svg.append('rect').attr('x', 0).attr('y', yy).attr('width', W).attr('height', bh).attr('fill', 'transparent')
        .on('pointermove', (ev) => { const [px, py] = d3.pointer(ev, svg.node()); tip.show(px * (el.clientWidth || W) / W, py, String(r.label), r.extra || [['Valor', o.fmt(r.value)]]); })
        .on('pointerleave', () => tip.hide());
    });
  }

  /* Ponte (waterfall): steps [{label, value, total?}] */
  function waterfall(el, o) {
    let run = 0; const bars_ = [];
    o.steps.forEach((s) => { if (s.total) { bars_.push({ ...s, a: 0, b: s.value }); run = s.value; } else { bars_.push({ ...s, a: run, b: run + s.value }); run += s.value; } });
    const ext = bars_.flatMap((b) => (b.total ? [b.b] : [b.a, b.b]));
    let lo = d3.min(ext), hi = d3.max(ext); const pad = (hi - lo) * 0.3 || hi * 0.02 || 1; lo -= pad; hi += pad * 0.4;
    if (o.zero) lo = Math.min(0, lo);
    const y0 = d3.scaleLinear([lo, hi], [0, 1]).nice(5), H = (o.H || 270) * ESC + 14, fmt = o.fmt || F.brlC, m = { t: 26, r: 10, b: 46, l: leftM(y0.ticks(5).map(fmt)) };
    const { svg, W } = base(el, H, o.label);
    const x = d3.scaleBand(bars_.map((b) => b.label), [m.l, W - m.r]).padding(0.25), y = d3.scaleLinear(y0.domain(), [H - m.b, m.t]);
    grid(svg, y, m.l, W - m.r, y.ticks(5), fmt);
    const tip = tooltip(el), ft = o.fmtTip || F.brl, fs = o.fmtTipS || F.brlS;
    bars_.forEach((b) => {
      const top = b.total ? y(b.b) : y(Math.max(b.a, b.b)), bot = b.total ? H - m.b : y(Math.min(b.a, b.b));
      const col = b.total ? PAL.grafite : b.value >= 0 ? PAL.positivo : PAL.negativo;
      svg.append('rect').attr('x', x(b.label)).attr('width', x.bandwidth()).attr('y', top).attr('height', Math.max(1.5, bot - top)).attr('fill', col)
        .on('pointermove', (ev) => { const [px, py] = d3.pointer(ev, svg.node()); tip.show(px * (el.clientWidth || W) / W, py, b.label, [[b.total ? 'Valor' : 'Variação', b.total ? ft(b.value) : fs(b.value)]]); })
        .on('pointerleave', () => tip.hide());
      const cx = x(b.label) + x.bandwidth() / 2, str = b.total ? ft(b.value) : fs(b.value);
      svg.append('text').attr('x', cx).attr('y', top - 5).attr('text-anchor', 'middle').attr('font-family', FONT).attr('font-size', LS).attr('fill', PAL.grafite).text(str);
      const w = b.label.split(' '), t = svg.append('text').attr('x', cx).attr('y', H - m.b + 14).attr('text-anchor', 'middle').attr('font-family', FONT).attr('font-size', 11).attr('fill', PAL.eixo);
      if (x.bandwidth() < 80 && w.length > 1) { t.append('tspan').attr('x', cx).text(w[0]); t.append('tspan').attr('x', cx).attr('dy', '1.15em').text(w.slice(1).join(' ')); } else t.text(b.label);
    });
  }

  /* SVG -> imagem JPEG (fundo branco) para o PDF */
  function toImg(el, scale) {
    const svg = el.querySelector('svg'); if (!svg) return Promise.resolve(null);
    const vb = svg.getAttribute('viewBox').split(' ').map(Number), w = vb[2], h = vb[3];
    const clone = svg.cloneNode(true); clone.setAttribute('width', w); clone.setAttribute('height', h);
    const src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(clone));
    return new Promise((res) => {
      const img = new Image();
      img.onload = () => { try { const c = document.createElement('canvas'); c.width = w * (scale || 2); c.height = h * (scale || 2); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height); res({ data: c.toDataURL('image/jpeg', 0.92), w, h }); } catch (e) { res(null); } };
      img.onerror = () => res(null); img.src = src;
    });
  }

  window.Charts = { PAL, SERIES, line, bars, hbar, waterfall, toImg, toPng: toImg, empty, setEscala: (v) => { ESC = v || 1; } };
})();
