/* Relatório em PDF em páginas de painel (A4 paisagem): faixa de indicadores, grade de gráficos e painéis.
   Modos: resumido (itens marcados como resumo em cada página), completo (todas as seções) e personalizado (seções escolhidas).
   jsPDF e a fonte Exo (a mesma do site) são carregadas só na hora de gerar.
   Imagens em JPEG (sem transparência), para abrir igual em qualquer leitor de PDF. */
(function () {
  'use strict';
  const FM = window.FinModel, F = FM.F, C = window.Charts;
  const COR = { violeta: [112, 99, 240], violetaClaro: [169, 162, 247], violetaBg: [246, 245, 254], laranja: [255, 112, 41], grafite: [28, 31, 38], cinza: [91, 96, 114], linha: [228, 230, 238], fundo: [241, 242, 247], bom: [74, 63, 196], ruim: [217, 83, 26] };
  const S = (t) => String(t == null ? '' : t).replace(/\u2026/g, '...').replace(/[\u2212\u2013\u2014]/g, '-').replace(/[\u25CF\u2022]/g, '-').replace(/[^\u0000-\u00FF]/g, '');
  const $ = (id) => document.getElementById(id);
  let FN = 'helvetica', FONTES = null; // fonte do PDF: Exo quando os arquivos carregam; senão Helvetica
  const tick = () => new Promise((r) => setTimeout(r, 0));
  const PW = 297, PH = 210, MX = 10, TOP = 19, BOT = 199, W = PW - 2 * MX, GAP = 5, CW = (W - GAP) / 2;

  /* ---------- planos: o que entra em cada tipo de relatório ---------- */
  const secOf = (R, id) => R.sections.find((s) => s.id === id);
  const achaItem = (R, secId, tipo, titulo) => { const s = secOf(R, secId); return s ? s.items.find((i) => i.type === tipo && (!titulo || i.title === titulo)) : null; };
  const tab = (title, head, rows, align, nota) => ({ type: 'table', title, head, rows, align, nota, cell: true });
  const nmT = (r) => r.nome + (r.tags && r.tags.length ? ' [' + r.tags.join(', ') + ']' : '');
  const pick = (kp, labels) => labels.map((w) => kp.items.find((i) => i.l === w)).filter(Boolean);

  function planoResumido(ctx, opts) {
    const plan = [];
    for (const sec of ctx.R.sections.filter((x) => x.resumo)) {
      const nCel = sec.items.filter((i) => i.res && (i.type === 'chart' || i.type === 'bullets' || i.type === 'table')).length, uma = nCel <= 2, esc = uma ? 1.3 : 0.78, maxH = uma ? 100 : 56; // uma única linha de blocos na página: gráficos mais altos
      const items = sec.items.filter((i) => i.res).map((i) => (i.type === 'kpis' ? { ...i, perRow: Math.min(Math.max(i.items.length, 1), 7), h: 27 } : i.type === 'chart' ? { ...i, maxH, escala: esc } : i.type === 'bullets' ? { ...i, cell: true } : i.type === 'table' ? { ...i, cell: true, rows: i.rows.slice(0, 6) } : i));
      plan.push({ title: sec.title, items });
    }
    const ci = achaItem(ctx.R, 'cruzamentos', 'insights');
    if (opts.cruzamento) plan.push({ title: 'Cruzamento escolhido', items: [{ type: 'cross' }] });
    return plan;
  }

  function planoSecoes(ctx, opts) {
    const { R } = ctx, ids = opts.modo === 'completo' ? R.sections.map((s) => s.id) : opts.secoes || [];
    const plan = R.sections.filter((s) => ids.includes(s.id)).map((s) => ({ title: s.title, items: s.items.filter((i) => opts.modo === 'completo' || opts.tabelas !== false || i.type !== 'table') }));
    if (opts.cruzamento) plan.push({ title: 'Cruzamento escolhido', items: [{ type: 'cross' }] });
    return plan;
  }

  /* ---------- bibliotecas e fonte sob demanda ---------- */
  const carregaScript = (src) => new Promise((ok, err) => { if (document.querySelector(`script[data-lib="${src}"]`)) return ok(); const t = document.createElement('script'); t.src = src; t.dataset.lib = src; t.onload = ok; t.onerror = () => err(new Error('Não consegui carregar ' + src)); document.head.append(t); });
  const base64 = async (url) => { const r = await fetch(url); if (!r.ok) throw new Error('HTTP ' + r.status); const u = new Uint8Array(await r.arrayBuffer()); let bin = ''; for (let i = 0; i < u.length; i += 0x8000) bin += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(bin); };
  async function preparaBibliotecas(setP) {
    setP(0.02, 'Carregando bibliotecas');
    if (!window.jspdf) await carregaScript('lib/jspdf.umd.min.js');
    if (!window.LOGOS) await carregaScript('js/logos.js');
    if (!(window.jspdf && window.jspdf.jsPDF.API.autoTable)) await carregaScript('lib/jspdf.plugin.autotable.min.js');
    if (!FONTES) {
      try {
        setP(0.04, 'Carregando fonte');
        const [reg, semi, woff] = await Promise.all([base64('assets/fonts/Exo_400Regular.ttf'), base64('assets/fonts/Exo_600SemiBold.ttf'), base64('assets/fonts/exo-latin-wght-normal.woff2')]);
        FONTES = { reg, semi };
        C.setFontCss(`@font-face{font-family:Exo;font-style:normal;font-weight:100 900;src:url(data:font/woff2;base64,${woff}) format("woff2")}`);
      } catch (e) { console.warn('Fonte Exo indisponível no PDF; usando Helvetica.', e); FONTES = null; }
    }
    FN = FONTES ? 'Exo' : FN;
  }
  function registraFonte(doc) {
    if (!FONTES) return;
    doc.addFileToVFS('Exo-Regular.ttf', FONTES.reg); doc.addFont('Exo-Regular.ttf', 'Exo', 'normal'); doc.addFont('Exo-Regular.ttf', 'Exo', 'italic');
    doc.addFileToVFS('Exo-SemiBold.ttf', FONTES.semi); doc.addFont('Exo-SemiBold.ttf', 'Exo', 'bold');
  }

  /* ---------- geração ---------- */
  async function gerar(opts) {
    opts = opts || { modo: 'completo', tabelas: true };
    const ctx = window.__REPORT__; if (!ctx) return;
    const btn = $('btn-pdf'); if (btn) btn.disabled = true;
    const box = $('pdf-estado'), prog = $('pdf-prog'), msg = $('pdf-msg'); box.hidden = false;
    const setP = (p, m) => { prog.style.width = Math.round(p * 100) + '%'; msg.textContent = m; };
    try {
      await preparaBibliotecas(setP);
      const { A, de, ate } = ctx, { jsPDF } = window.jspdf, LG = window.LOGOS;
      const plan = opts.modo === 'executivo' ? planoResumido(ctx, opts) : planoSecoes(ctx, opts);
      const comCapa = opts.modo !== 'executivo';
      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true }); registraFonte(doc);
      const periodo = F.per(A.ms), agora = new Date(), quando = agora.toLocaleDateString('pt-BR') + ' ' + agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
      let y = TOP, titulo = '', livre = !comCapa;

      /* --- elementos de página --- */
      const faixa = (t) => {
        doc.setFillColor(...COR.grafite); doc.rect(0, 0, PW, 13, 'F'); doc.setFillColor(...COR.laranja); doc.rect(0, 13, PW, 0.8, 'F');
        if (LG && LG.coloridoClaro) doc.addImage(LG.coloridoClaro, 'JPEG', MX, 2.2, 26, 26 * 637 / 1941 * (900 / 900));
        doc.setFont(FN, 'bold'); doc.setFontSize(11.5); doc.setTextColor(255, 255, 255); doc.text(S(t), MX + 33, 8.4);
        doc.setFont(FN, 'normal'); doc.setFontSize(8); doc.setTextColor(200, 203, 216); doc.text(S('Contas a Receber - ' + periodo), PW - MX, 8.2, { align: 'right' });
      };
      const pagina = (t) => { titulo = t; if (livre) livre = false; else doc.addPage(); doc.setFillColor(...COR.fundo); doc.rect(0, 0, PW, PH, 'F'); faixa(t); y = TOP; };
      const need = (h) => { if (y + h > BOT) pagina(titulo.replace(/ \(cont\.\)$/, '') + ' (cont.)'); };
      const card = (x, yy, w, h) => { doc.setFillColor(255, 255, 255); doc.setDrawColor(...COR.linha); doc.roundedRect(x, yy, w, h, 1.5, 1.5, 'FD'); };
      const para = (t, o) => { o = o || {}; doc.setFont(FN, o.bold ? 'bold' : o.italic ? 'italic' : 'normal'); doc.setFontSize(o.size || 8.5); doc.setTextColor(...(o.cor || COR.grafite)); const ln = doc.splitTextToSize(S(t), o.w || W); need(ln.length * (o.lh || 3.8) + 1); doc.text(ln, o.x == null ? MX : o.x, y); y += ln.length * (o.lh || 3.8) + (o.gap == null ? 1.5 : o.gap); };

      /* --- indicadores (tiles com minigráfico) --- */
      const tile = (k, x, yy, w, h, idx) => {
        card(x, yy, w, h); doc.setFillColor(...(idx % 3 === 1 ? COR.laranja : COR.violeta)); doc.rect(x, yy + 0.4, 1.2, h - 0.8, 'F');
        const sp = (k.spark || []).filter((v) => v != null && isFinite(v)), comSp = sp.length > 1 && w >= 33, sw = Math.min(16, w * 0.3);
        doc.setFont(FN, 'normal'); doc.setFontSize(6.2); doc.setTextColor(...COR.cinza); doc.text(doc.splitTextToSize(S(k.l), w - 6).slice(0, 2), x + 3.2, yy + 4);
        let fs = 11; doc.setFont(FN, 'bold'); doc.setFontSize(fs); const vt = S(k.v), lim = w - 8 - (comSp ? sw + 2 : 0); while (fs > 6 && doc.getTextWidth(vt) > lim) { fs -= 0.4; doc.setFontSize(fs); } doc.setTextColor(...COR.grafite); doc.text(vt, x + 3.2, yy + 11.8);
        doc.setFont(FN, 'normal'); doc.setFontSize(5.8); doc.setTextColor(...(k.t === 'bom' ? COR.bom : k.t === 'ruim' ? COR.ruim : COR.cinza)); doc.text(doc.splitTextToSize(S(k.s || ''), w - 6).slice(0, 3), x + 3.2, yy + 15.4);
        if (comSp) {
          const lo = Math.min(...sp), hi = Math.max(...sp), sx = x + w - sw - 2.5, sy = yy + 8.4, sh = 5, n = k.spark.length;
          const pts = k.spark.map((v, i) => (v == null || !isFinite(v) ? null : [sx + (i * sw) / Math.max(1, n - 1), hi === lo ? sy + sh / 2 : sy + sh - ((v - lo) / (hi - lo)) * sh])).filter(Boolean);
          doc.setDrawColor(...COR.violeta); doc.setLineWidth(0.4); for (let i = 1; i < pts.length; i++) doc.line(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]); doc.setLineWidth(0.2);
          doc.setFillColor(...COR.laranja); doc.circle(pts[pts.length - 1][0], pts[pts.length - 1][1], 0.6, 'F');
        }
      };
      const tiles = (it) => {
        const per = it.perRow || 5, w = (W - GAP * (per - 1)) / per, h = it.h || 23;
        for (let i = 0; i < it.items.length; i += per) { need(h + 3); it.items.slice(i, i + per).forEach((k, j) => tile(k, MX + j * (w + GAP), y, w, h, i + j)); y += h + 3; }
        y += 1;
      };

      /* --- células da grade (gráfico, painel, tabela) --- */
      const prepChart = async (it, cw, custom) => {
        const tmp = document.createElement('div'); tmp.style.cssText = 'position:absolute;left:-10000px;top:0;width:640px'; document.body.append(tmp);
        let img = null; try { C.setEscala(it.escala || 0.78); (custom || it.draw)(tmp); img = await C.toImg(tmp, 2); } catch (e) { console.error(e); } C.setEscala(1); tmp.remove();
        const tit = it.title ? 6 : 0, leg = it.legenda ? 4 : 0, nota = it.nota ? 4 : 0;
        if (!img) return { h: 14, draw: (x, yy) => { card(x, yy, cw, 14); doc.setFont(FN, 'italic'); doc.setFontSize(7); doc.setTextColor(...COR.cinza); doc.text('Gráfico indisponível (valores nas tabelas da seção).', x + 3, yy + 8); } };
        let iw = cw - 6, ih = iw * img.h / img.w; const maxH = it.maxH; if (maxH && ih > maxH) { ih = maxH; iw = ih * img.w / img.h; }
        const h = 3 + tit + leg + ih + nota + 2.5;
        return { h, draw: (x, yy) => {
          card(x, yy, cw, h); let cy = yy + 5;
          if (it.title) { doc.setFont(FN, 'bold'); doc.setFontSize(8); doc.setTextColor(...COR.grafite); doc.text(S(it.title), x + 3, cy); cy += 1.5; }
          if (it.legenda) { let lx = x + 3; cy += 3; doc.setFont(FN, 'normal'); doc.setFontSize(6.3); it.legenda.forEach(([nome, hex]) => { const rgb = [1, 3, 5].map((q) => parseInt(hex.slice(q, q + 2), 16)); doc.setFillColor(...rgb); doc.rect(lx, cy - 2, 2.2, 2.2, 'F'); doc.setTextColor(...COR.cinza); doc.text(S(nome), lx + 3.2, cy); lx += 3.2 + doc.getTextWidth(S(nome)) + 4; }); }
          cy += 1.2; doc.addImage(img.data, 'JPEG', x + 3 + (cw - 6 - iw) / 2, cy, iw, ih); cy += ih + 3;
          if (it.nota) { doc.setFont(FN, 'italic'); doc.setFontSize(6); doc.setTextColor(...COR.cinza); doc.text(doc.splitTextToSize(S(it.nota), cw - 6).slice(0, 1), x + 3, cy); }
        } };
      };
      const prepBullets = (it, cw) => {
        const blocos = [[it.title, it.lines], [it.title2, it.lines2]].filter((b) => b[1] && b[1].length);
        doc.setFont(FN, 'normal'); doc.setFontSize(7);
        const lns = blocos.map(([t, ls]) => ls.map((l) => doc.splitTextToSize(S(l), cw - 9)));
        const h = 4 + blocos.reduce((s, b, i) => s + (b[0] ? 5 : 0) + lns[i].reduce((a, l) => a + l.length * 3 + 1, 0) + 2, 0);
        return { h, draw: (x, yy) => {
          card(x, yy, cw, h); let cy = yy + 5;
          blocos.forEach(([t, ls], i) => { if (t) { doc.setFont(FN, 'bold'); doc.setFontSize(8); doc.setTextColor(...COR.grafite); doc.text(S(t), x + 3, cy); cy += 4.2; }
            lns[i].forEach((ln) => { doc.setFont(FN, 'normal'); doc.setFontSize(7); doc.setTextColor(...COR.grafite); doc.setFillColor(...COR.laranja); doc.circle(x + 3.6, cy - 0.9, 0.55, 'F'); doc.text(ln, x + 6, cy); cy += ln.length * 3 + 1; }); cy += 2; });
        } };
      };
      const prepInsights = (it, cw) => {
        doc.setFontSize(7);
        const pre = it.items.map((x) => { doc.setFont(FN, 'normal'); doc.setFontSize(7); const t1 = doc.splitTextToSize(S(x.texto), cw - 6); doc.setFont(FN, 'italic'); doc.setFontSize(6.5); const t2 = doc.splitTextToSize(S('Como ler: ' + x.como), cw - 6); return { x, t1, t2 }; });
        const h = 3 + pre.reduce((s, p) => s + 5 + p.t1.length * 3 + p.t2.length * 2.7 + 3, 0);
        return { h, draw: (x0, yy) => {
          card(x0, yy, cw, h); let cy = yy + 5;
          pre.forEach((p) => { doc.setFont(FN, 'bold'); doc.setFontSize(7.8); doc.setTextColor(...COR.violeta); doc.text(S(p.x.titulo), x0 + 3, cy); doc.setFont(FN, 'normal'); doc.setFontSize(6); doc.setTextColor(...COR.cinza); doc.text(S('confiança ' + p.x.conf), x0 + cw - 3, cy, { align: 'right' }); cy += 3.8;
            doc.setFont(FN, 'normal'); doc.setFontSize(7); doc.setTextColor(...COR.grafite); doc.text(p.t1, x0 + 3, cy); cy += p.t1.length * 3 + 0.6;
            doc.setFont(FN, 'italic'); doc.setFontSize(6.5); doc.setTextColor(...COR.cinza); doc.text(p.t2, x0 + 3, cy); cy += p.t2.length * 2.7 + 3; });
        } };
      };
      const tabOpts = (it, x, yy, w, fs) => {
        const n = it.head.length, body = it.rows.length ? it.rows.map((r) => r.map(S)) : [[{ content: 'Nenhum registro no período.', colSpan: n, styles: { textColor: COR.cinza, fontStyle: 'italic' } }]];
        const colStyles = {}; it.align.forEach((a, i) => { colStyles[i] = a === 'right' ? { halign: a, cellWidth: 'wrap' } : { halign: a }; });
        return { startY: yy, head: [it.head.map(S)], body, margin: { left: x, right: PW - x - w, top: TOP, bottom: PH - BOT }, tableWidth: w, theme: 'grid',
          styles: { font: FN, fontSize: fs, cellPadding: 1.1, textColor: COR.grafite, lineColor: COR.linha, lineWidth: 0.15, overflow: 'linebreak' },
          headStyles: { fillColor: COR.grafite, textColor: [255, 255, 255], fontStyle: 'bold', halign: 'left' }, alternateRowStyles: { fillColor: COR.violetaBg }, columnStyles: colStyles,
          didParseCell: (d) => { if (d.section === 'head' && it.align[d.column.index] === 'right') d.cell.styles.halign = 'right'; } };
      };
      const prepTable = (it, cw) => {
        const est = 9 + (it.rows.length + 1) * 5.2 + (it.nota ? 4 : 0);
        return { h: est, draw: (x, yy) => { card(x, yy, cw, est); doc.setFont(FN, 'bold'); doc.setFontSize(8); doc.setTextColor(...COR.grafite); doc.text(S(it.title), x + 3, yy + 5); doc.autoTable({ ...tabOpts(it, x + 2, yy + 7, cw - 4, 6.4), didDrawPage: undefined }); return doc.lastAutoTable.finalY - yy + 2; } };
      };
      const cruzCells = (rc) => {
        const rows = rc.meses.map((m, i) => ({ x: m, a: rc.idxA[i], b: rc.idxB[i] }));
        const chart = { title: `${rc.a.l} x ${rc.b.l} (índice, 1º mês = 100)`, legenda: [[rc.a.l, '#7063F0'], [rc.b.l, '#FF7029']], nota: `Confiança da leitura: ${rc.conf}`, draw: (el) => C.line(el, { rows, series: [{ key: 'a', label: rc.a.l, color: C.PAL.violeta }, { key: 'b', label: rc.b.l, color: C.PAL.laranja }], fmt: (v) => F.n(v), fmtTip: (v) => F.n1(v), label: 'Cruzamento de indicadores' }), maxH: 58 };
        const fv = (i, v) => (i.f === 'brl' ? F.brl(v) : i.f === 'pct' ? F.pct2(v) : F.n1(v));
        return { chart, tabela: tab(`Valores: ${rc.a.l} e ${rc.b.l}`, ['Mês', rc.a.l, rc.b.l], rc.meses.map((m, i) => [F.mes(m), fv(rc.a, rc.valA[i]), fv(rc.b, rc.valB[i])]), ['left', 'right', 'right']) };
      };

      /* --- capa e sumário (completo e personalizado) --- */
      if (comCapa) {
        doc.setFillColor(...COR.grafite); doc.rect(0, 0, PW, PH, 'F'); doc.setFillColor(...COR.laranja); doc.rect(0, 0, 8, PH, 'F');
        if (LG && LG.coloridoClaro) doc.addImage(LG.coloridoClaro, 'JPEG', 28, 36, 105, 105 * 637 / 1941);
        doc.setTextColor(255, 255, 255); doc.setFont(FN, 'bold'); doc.setFontSize(30); doc.text('Relatório financeiro', 28, 118);
        doc.setFont(FN, 'normal'); doc.setFontSize(15); doc.setTextColor(...COR.violetaClaro); doc.text('Contas a Receber' + (opts.modo === 'personalizado' ? ' - personalizado' : ''), 28, 128);
        doc.setFillColor(...COR.laranja); doc.rect(28, 135, 30, 1.2, 'F');
        doc.setTextColor(255, 255, 255); doc.setFontSize(12); doc.text('Período analisado: ' + S(periodo), 28, 148);
        if (A.cmp) { doc.setTextColor(200, 203, 216); doc.setFontSize(10); doc.text('Comparação: ' + S(A.cmp.tipo === 'mes' ? 'último mês contra ' + A.cmp.rotulo : A.cmp.rotulo), 28, 155); }
        doc.setTextColor(200, 203, 216); doc.setFontSize(10); doc.text('Gerado em ' + quando, 28, 162);
        doc.setFontSize(8.5); doc.setTextColor(150, 155, 172); doc.text('Fonte: planilha INDICADORES | SITE FINANCEIRO (Google Sheets). Arrecadação oficial: aba EXTRATO. Análises por cliente: aba ARRECADAÇÃO DETALHADA.', 28, 192);
        pagina('Sumário'); doc.setFont(FN, 'normal'); doc.setFontSize(11); doc.setTextColor(...COR.grafite);
        plan.forEach((sec, i) => { doc.text(`${i + 1}. ${S(sec.title)}`, MX + 4, y + 4); y += 7.5; });
        y += 4; para('Médias são sempre médias simples dos meses. Roxo indica positivo ou melhoria; laranja, negativo ou piora. Nomes de clientes são mascarados; o código identifica o cliente.', { cor: COR.cinza, x: MX + 4, w: W - 8 });
      }

      /* --- corpo --- */
      const total = plan.reduce((s, x) => s + x.items.length, 0); let feitos = 0;
      for (const sec of plan) {
        pagina(sec.title);
        const itens = []; // expande 'cross' em duas células
        for (const it of sec.items) {
          if (it.type === 'cross') {
            const cr = window.__CROSS__, rc = cr && FM.cruzar(A, cr.a, cr.b); if (!rc) continue;
            itens.push({ type: 'text', text: `Cruzamento: ${rc.a.l} x ${rc.b.l}. ${rc.texto}`, estilo: 'dest' });
            if (rc.n >= 3 && cr.a !== cr.b) { const c = cruzCells(rc); itens.push(c.chart, c.tabela); }
          } else if (it) itens.push(it);
        }
        let i = 0;
        while (i < itens.length) {
          const it = itens[i]; feitos++; setP(0.05 + 0.9 * feitos / Math.max(1, total), sec.title); await tick();
          const celula = it.type === 'chart' || it.cell || (it.type === 'chart');
          if (celula) {
            const grupo = [it]; if (i + 1 < itens.length && (itens[i + 1].type === 'chart' || itens[i + 1].cell)) { grupo.push(itens[i + 1]); i++; feitos++; }
            const preps = [];
            for (const g of grupo) preps.push(g.type === 'chart' ? await prepChart(g, CW) : g.type === 'bullets' ? prepBullets(g, CW) : g.type === 'insights' ? prepInsights(g, CW) : prepTable(g, CW));
            let rowH = Math.max(...preps.map((p) => p.h)); need(rowH);
            let fim = rowH; preps.forEach((p, j) => { const r = p.draw(MX + j * (CW + GAP), y); if (typeof r === 'number') fim = Math.max(fim, r); });
            y += fim + GAP;
          } else if (it.type === 'kpis') tiles(it);
          else if (it.type === 'text') para(it.text, it.estilo === 'nota' ? { italic: 1, size: 7.5, cor: COR.cinza } : it.estilo === 'dest' ? { size: 8.5, bold: 1, gap: 3 } : { size: 8.5, cor: COR.cinza, gap: 3 });
          else if (it.type === 'bullets') {
            if (it.title) para(it.title, { bold: 1, size: 9.5, gap: 1.5 });
            it.lines.forEach((l) => { doc.setFont(FN, 'normal'); doc.setFontSize(8.5); const ln = doc.splitTextToSize(S(l), W - 6); need(ln.length * 3.8 + 2); doc.setTextColor(...COR.grafite); doc.setFillColor(...COR.laranja); doc.circle(MX + 1.2, y - 1, 0.7, 'F'); doc.text(ln, MX + 5, y); y += ln.length * 3.8 + 1.4; });
            y += 2;
          } else if (it.type === 'insights') {
            if (it.title) para(it.title, { bold: 1, size: 9.5, gap: 1.5 });
            it.items.forEach((x) => { const p = prepInsights({ items: [x] }, W); need(p.h + 2); p.draw(MX, y); y += p.h + 3; });
          } else if (it.type === 'table') {
            need(22); para(it.title, { bold: 1, size: 9.5, gap: 1.5 });
            doc.autoTable({ ...tabOpts(it, MX, y, W, it.head.length >= 10 ? 6 : 7), didDrawPage: () => faixa(titulo) }); y = doc.lastAutoTable.finalY + 3;
            if (it.nota) para(it.nota, { italic: 1, size: 7.5, cor: COR.cinza });
            y += 2;
          }
          i++;
        }
      }

      /* --- rodapé e numeração --- */
      const np = doc.getNumberOfPages(), p0 = comCapa ? 2 : 1;
      for (let p = p0; p <= np; p++) {
        doc.setPage(p); doc.setDrawColor(...COR.linha); doc.line(MX, PH - 8, PW - MX, PH - 8); doc.setFont(FN, 'normal'); doc.setFontSize(7); doc.setTextColor(...COR.cinza);
        doc.text('Agility Soluções - Contas a Receber - gerado em ' + quando, MX, PH - 4.5); doc.text(`Página ${p - p0 + 1} de ${np - p0 + 1}`, PW - MX, PH - 4.5, { align: 'right' });
      }
      setP(1, 'Salvando'); await tick();
      doc.save(`relatorio-financeiro-${opts.modo}-${de}-a-${ate}.pdf`);
    } catch (e) { console.error(e); alert('Não foi possível gerar o PDF: ' + e.message); }
    finally { box.hidden = true; if (btn) btn.disabled = false; }
  }
  window.gerarPdf = gerar;
})();
