/* Relatório em PDF: executivo (poucas páginas), completo ou personalizado (jsPDF + autoTable).
   Imagens em JPEG (sem transparência), para abrir igual em qualquer leitor de PDF. */
(function () {
  'use strict';
  const FM = window.FinModel, F = FM.F, C = window.Charts;
  const COR = { violeta: [112, 99, 240], violetaClaro: [169, 162, 247], violetaBg: [246, 245, 254], laranja: [255, 112, 41], grafite: [28, 31, 38], cinza: [91, 96, 114], linha: [228, 230, 238], bom: [74, 63, 196], ruim: [217, 83, 26] };
  const S = (t) => String(t == null ? '' : t).replace(/\u2026/g, '...').replace(/[\u2212\u2013\u2014]/g, '-').replace(/[\u25CF\u2022]/g, '-').replace(/[^\u0000-\u00FF]/g, '');
  const $ = (id) => document.getElementById(id);
  const tick = () => new Promise((r) => setTimeout(r, 0));

  /* ---------- planos (o que entra em cada tipo de relatório) ---------- */
  const secOf = (R, id) => R.sections.find((s) => s.id === id);
  const achaItem = (R, secId, tipo, titulo) => { const s = secOf(R, secId); return s ? s.items.find((i) => i.type === tipo && (!titulo || i.title === titulo)) : null; };
  const tab = (title, head, rows, align, nota) => ({ type: 'table', title, head, rows, align, nota });

  function planoExecutivo(ctx, opts) {
    const { R, A } = ctx, plan = [];
    const kp = achaItem(R, 'resumo', 'kpis'), bl = secOf(R, 'resumo').items.filter((i) => i.type === 'bullets');
    const want = ['Arrecadação (extrato)', 'Faturamento', 'Inadimplência em aberto', 'Arrecadado / faturado', 'PJ (todos os clientes)', 'Grupo Brisanet', 'Cancelamentos', 'Contingentes cancelados (clientes)'];
    const diag = bl.find((b) => b.title === 'Por que a arrecadação variou'), at = bl.find((b) => b.title === 'Pontos de atenção');
    plan.push({ title: 'Resumo do período', items: [
      { type: 'text', text: `${F.per(A.ms)}${A.cmp ? ' - comparação: ' + (A.cmp.tipo === 'mes' ? 'último mês contra o mês anterior' : 'período anterior (' + F.per(A.cmp.base) + ')') : ''}`, estilo: 'desc' },
      { type: 'kpis', cols: 4, items: want.map((w) => kp.items.find((i) => i.l === w)).filter(Boolean) },
      diag ? { type: 'bullets', title: 'O que mudou e por quê', lines: diag.lines.slice(0, 4) } : null,
      at ? { type: 'bullets', title: 'Pontos de atenção', lines: at.lines.slice(0, 5) } : null,
    ].filter(Boolean) });
    const g = ['Faturamento x arrecadação'].map((t) => achaItem(R, 'anual', 'chart', t)).filter(Boolean);
    if (g.length) plan[0].items.push(...g);
    // PJ
    const it = [], b = A.pjBridge, nm = (r) => r.nome + (r.tags && r.tags.length ? ' [' + r.tags.join(', ') + ']' : '');
    const pb = achaItem(R, 'pj', 'chart', 'Ponte da arrecadação PJ'); if (pb) it.push(pb);
    if (b) {
      it.push(tab('Deixaram de pagar (5 maiores)', ['Código', 'Cliente', 'Costuma pagar', 'Último pagamento', 'Deixou de entrar', 'Situação'], b.parou.slice(0, 5).map((r) => [r.cod, nm(r), r.hab == null ? '-' : `dia ${Math.round(r.hab)} (${Math.round(r.diaMin)} a ${Math.round(r.diaMax)})`, F.data(r.ultimo), F.brl(-r.delta), r.sit || '-']), ['left', 'left', 'left', 'left', 'right', 'left']));
      it.push(tab('Pagaram menos (maiores)', ['Código', 'Cliente', 'Antes', 'Agora', 'Variação'], b.menos.slice(0, 4).map((r) => [r.cod, nm(r), F.brl(r.base), F.brl(r.atual), F.brlS(r.delta)]), ['left', 'left', 'right', 'right', 'right']));
      it.push(tab('Pagaram mais (maiores)', ['Código', 'Cliente', 'Antes', 'Agora', 'Variação'], b.mais.slice(0, 4).map((r) => [r.cod, nm(r), F.brl(r.base), F.brl(r.atual), F.brlS(r.delta)]), ['left', 'left', 'right', 'right', 'right']));
      it.push(tab('Começaram ou voltaram a pagar (5 maiores)', ['Código', 'Cliente', 'Agora'], b.novo.slice(0, 5).map((r) => [r.cod, nm(r), F.brl(r.atual)]), ['left', 'left', 'right']));
    } else it.push({ type: 'text', text: 'Para ver quem deixou de pagar ou pagou a mais, escolha um período com mais de um mês.', estilo: 'nota' });
    plan.push({ title: 'Clientes PJ', items: it });
    // contingentes
    const kc = achaItem(R, 'contingentes', 'kpis'), tc = achaItem(R, 'contingentes', 'table', 'O que aconteceu depois do cancelamento'), gc = achaItem(R, 'contingentes', 'chart', 'Dívida dos cancelamentos do mês: paga x sem recuperação');
    plan.push({ title: 'Contingentes', items: [kc ? { type: 'kpis', cols: 4, items: kc.items.slice(0, 4) } : null, tc].filter(Boolean) });
    // cruzamentos
    const ci = achaItem(R, 'cruzamentos', 'insights'), ci2 = [];
    if (ci) ci2.push({ type: 'insights', title: 'Leitura dos cruzamentos (os mais relevantes)', items: ci.items.slice(0, 4) });
    if (opts.cruzamento) ci2.push({ type: 'cross' });
    if (ci2.length) plan.push({ title: 'Cruzamentos e leitura', items: ci2 });
    const q = achaItem(R, 'qualidade', 'bullets', 'Avisos');
    if (q) plan.push({ title: 'Qualidade dos dados', items: [{ type: 'bullets', title: 'Avisos', lines: q.lines.slice(0, 4).map((l) => (l.length > 260 ? l.slice(0, 257) + '...' : l)) }] });
    return plan;
  }

  function planoSecoes(ctx, opts) {
    const { R } = ctx, ids = opts.modo === 'completo' ? R.sections.map((s) => s.id) : opts.secoes || [];
    const plan = R.sections.filter((s) => ids.includes(s.id)).map((s) => ({ title: s.title, items: s.items.filter((i) => opts.modo === 'completo' || opts.tabelas !== false || i.type !== 'table') }));
    if (opts.cruzamento) plan.push({ title: 'Cruzamento escolhido', items: [{ type: 'cross' }] });
    return plan;
  }

  /* ---------- geração ---------- */
  async function gerar(opts) {
    opts = opts || { modo: 'completo', tabelas: true };
    const ctx = window.__REPORT__; if (!ctx) return;
    const btn = $('btn-pdf'); if (btn) btn.disabled = true;
    const box = $('pdf-estado'), prog = $('pdf-prog'), msg = $('pdf-msg'); box.hidden = false;
    const setP = (p, m) => { prog.style.width = Math.round(p * 100) + '%'; msg.textContent = m; };
    try {
      const { A, de, ate } = ctx, { jsPDF } = window.jspdf, LG = window.LOGOS;
      const plan = opts.modo === 'executivo' ? planoExecutivo(ctx, opts) : planoSecoes(ctx, opts);
      const comCapa = opts.modo !== 'executivo';
      const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
      const PW = 210, PH = 297, MX = 14, W = PW - 2 * MX, TOP = 24, BOT = 18;
      let y = TOP; const periodo = F.per(A.ms);
      const agora = new Date(), quando = agora.toLocaleDateString('pt-BR') + ' ' + agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
      const need = (h) => { if (y + h > PH - BOT) { doc.addPage(); y = TOP; } };
      const heading = (t) => { need(16); doc.setFillColor(...COR.laranja); doc.rect(MX, y - 5.5, 2.2, 8, 'F'); doc.setFont('helvetica', 'bold'); doc.setFontSize(15); doc.setTextColor(...COR.grafite); doc.text(S(t), MX + 5, y); y += 9; };
      const para = (t, o) => { o = o || {}; doc.setFont('helvetica', o.bold ? 'bold' : o.italic ? 'italic' : 'normal'); doc.setFontSize(o.size || 9); doc.setTextColor(...(o.cor || COR.grafite)); const ln = doc.splitTextToSize(S(t), o.w || W); need(ln.length * (o.lh || 4.2) + 1); doc.text(ln, o.x == null ? MX : o.x, y); y += ln.length * (o.lh || 4.2) + (o.gap == null ? 1.5 : o.gap); };
      const sub = (t) => { need(12); para(t, { bold: true, size: 10.5, gap: 2 }); };

      if (comCapa) {
        doc.setFillColor(...COR.grafite); doc.rect(0, 0, PW, PH, 'F'); doc.setFillColor(...COR.laranja); doc.rect(0, 0, 8, PH, 'F');
        if (LG && LG.coloridoClaro) doc.addImage(LG.coloridoClaro, 'JPEG', 24, 38, 112, 112 * 637 / 1941);
        doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(30); doc.text('Relatório financeiro', 24, 140);
        doc.setFont('helvetica', 'normal'); doc.setFontSize(16); doc.setTextColor(...COR.violetaClaro); doc.text('Contas a Receber' + (opts.modo === 'personalizado' ? ' - personalizado' : ''), 24, 151);
        doc.setFillColor(...COR.laranja); doc.rect(24, 160, 30, 1.2, 'F');
        doc.setTextColor(255, 255, 255); doc.setFontSize(12); doc.text('Período analisado: ' + S(periodo), 24, 174);
        if (A.cmp) { doc.setTextColor(200, 203, 216); doc.setFontSize(10); doc.text('Comparação: ' + S(A.cmp.tipo === 'mes' ? 'último mês contra ' + A.cmp.rotulo : A.cmp.rotulo), 24, 182); }
        doc.setTextColor(200, 203, 216); doc.setFontSize(10); doc.text('Gerado em ' + quando, 24, 190);
        doc.setFontSize(8.5); doc.setTextColor(150, 155, 172); doc.text(doc.splitTextToSize('Fonte: planilha INDICADORES | SITE FINANCEIRO (Google Sheets). Arrecadação oficial: aba FINANCEIRO. Análises por cliente: aba ARRECADAÇÃO DETALHADA.', 150), 24, 270);
        doc.addPage(); y = TOP; heading('Sumário');
        doc.setFont('helvetica', 'normal'); doc.setFontSize(11); doc.setTextColor(...COR.grafite);
        plan.forEach((sec, i) => { doc.text(`${i + 1}. ${S(sec.title)}`, MX + 5, y); y += 7; });
        y += 4; doc.setFontSize(9); doc.setTextColor(...COR.cinza);
        doc.text(doc.splitTextToSize('Médias são sempre médias simples dos meses. Roxo indica positivo ou melhoria; laranja, negativo ou piora. Nomes de clientes são mascarados; o código identifica o cliente.', W - 5), MX + 5, y);
      } else {
        doc.setFont('helvetica', 'bold'); doc.setFontSize(17); doc.setTextColor(...COR.grafite); doc.text('Relatório executivo - Contas a Receber', MX, y); y += 7;
        doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(...COR.cinza); doc.text(S(`Período: ${periodo}  |  gerado em ${quando}`), MX, y); y += 9;
      }

      const total = plan.reduce((s, x) => s + x.items.length, 0); let feitos = 0;
      for (let pi = 0; pi < plan.length; pi++) {
        const sec = plan[pi];
        if (comCapa && (pi === 0 || y > PH - 100)) { doc.addPage(); y = TOP; } else if (!(comCapa && pi === 0)) y += 6;
        heading(sec.title);
        for (const it of sec.items) {
          feitos++; setP(0.05 + 0.9 * feitos / Math.max(1, total), sec.title); await tick();
          if (it.type === 'text') para(it.text, it.estilo === 'nota' ? { italic: 1, size: 8, cor: COR.cinza } : { size: 9, cor: COR.cinza, gap: 3 });
          else if (it.type === 'bullets') {
            if (it.title) sub(it.title);
            it.lines.forEach((l) => { doc.setFont('helvetica', 'normal'); doc.setFontSize(9); const ln = doc.splitTextToSize(S(l), W - 6); need(ln.length * 4.2 + 2); doc.setTextColor(...COR.grafite); doc.setFillColor(...COR.laranja); doc.circle(MX + 1.2, y - 1.1, 0.8, 'F'); doc.text(ln, MX + 5, y); y += ln.length * 4.2 + 1.6; });
            y += 2;
          } else if (it.type === 'insights') {
            if (it.title) sub(it.title);
            it.items.forEach((x) => {
              doc.setFont('helvetica', 'normal'); doc.setFontSize(9); const t1 = doc.splitTextToSize(S(x.texto), W - 6); doc.setFont('helvetica', 'italic'); doc.setFontSize(8); const t2 = doc.splitTextToSize(S('Como ler: ' + x.como), W - 6); need(8 + t1.length * 4.2 + t2.length * 3.8 + 3);
              doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5); doc.setTextColor(...COR.violeta); doc.text(S(x.titulo), MX, y); doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(...COR.cinza); doc.text(S('confiança ' + x.conf), PW - MX, y, { align: 'right' }); y += 4.5;
              doc.setFontSize(9); doc.setTextColor(...COR.grafite); doc.text(t1, MX + 2, y); y += t1.length * 4.2 + 0.5;
              doc.setFont('helvetica', 'italic'); doc.setFontSize(8); doc.setTextColor(...COR.cinza); doc.text(t2, MX + 2, y); y += t2.length * 3.8 + 3;
            });
          } else if (it.type === 'kpis') {
            const cols = it.cols || 3, gw = 3, bw = (W - gw * (cols - 1)) / cols, bh = cols > 3 ? 19 : 21, vfs = cols > 3 ? 10.5 : 12.5;
            for (let i = 0; i < it.items.length; i += cols) {
              need(bh + 3);
              it.items.slice(i, i + cols).forEach((k, j) => {
                const x = MX + j * (bw + gw);
                doc.setDrawColor(...COR.linha); doc.setFillColor(255, 255, 255); doc.roundedRect(x, y, bw, bh, 1.5, 1.5, 'FD'); doc.setFillColor(...COR.violeta); doc.rect(x, y, bw, 1, 'F');
                doc.setFont('helvetica', 'normal'); doc.setFontSize(7.2); doc.setTextColor(...COR.cinza); doc.text(doc.splitTextToSize(S(k.l), bw - 5)[0], x + 2.5, y + 5.2);
                doc.setFont('helvetica', 'bold'); doc.setFontSize(vfs); doc.setTextColor(...COR.grafite); doc.text(S(k.v), x + 2.5, y + 11.2);
                doc.setFont('helvetica', 'normal'); doc.setFontSize(6.8); doc.setTextColor(...(k.t === 'bom' ? COR.bom : k.t === 'ruim' ? COR.ruim : COR.cinza)); doc.text(doc.splitTextToSize(S(k.s || ''), bw - 5).slice(0, 2), x + 2.5, y + 15.2);
              });
              y += bh + 3;
            }
            y += 2;
          } else if (it.type === 'chart' || it.type === 'cross') {
            let tit = it.title, legenda = it.legenda, nota = it.nota, draw = it.draw, rcross = null;
            if (it.type === 'cross') {
              const cr = window.__CROSS__; rcross = cr && FM.cruzar(A, cr.a, cr.b);
              if (!rcross) continue;
              sub(`Cruzamento: ${rcross.a.l} x ${rcross.b.l}`); para(rcross.texto, { size: 9 });
              if (rcross.n < 3 || cr.a === cr.b) continue;
              tit = null; legenda = [[rcross.a.l + ' (índice, 1º mês = 100)', '#7063F0'], [rcross.b.l + ' (índice, 1º mês = 100)', '#FF7029']]; nota = `Confiança da leitura: ${rcross.conf}. Índice com o primeiro mês igual a 100.`;
              const rows = rcross.meses.map((m, i) => ({ x: m, a: rcross.idxA[i], b: rcross.idxB[i] }));
              draw = (el) => C.line(el, { rows, series: [{ key: 'a', label: rcross.a.l, color: C.PAL.violeta }, { key: 'b', label: rcross.b.l, color: C.PAL.laranja }], fmt: (v) => F.n(v), fmtTip: (v) => F.n1(v), label: 'Cruzamento de indicadores' });
            }
            const tmp = document.createElement('div'); tmp.style.cssText = 'position:absolute;left:-10000px;top:0;width:780px'; document.body.append(tmp);
            let img = null; try { draw(tmp); img = await C.toImg(tmp, 2); } catch (e) { console.error(e); } tmp.remove();
            if (!img) { if (tit) sub(tit); para('Gráfico indisponível neste relatório (os valores estão nas tabelas da seção).', { italic: 1, size: 8, cor: COR.cinza }); continue; }
            const ih = W * img.h / img.w; need(ih + (tit ? 12 : 0) + 8 + (legenda ? 4 : 0)); if (tit) sub(tit);
            if (legenda) { let lx = MX; doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); legenda.forEach(([nome, hex]) => { const rgb = [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16)); doc.setFillColor(...rgb); doc.rect(lx, y - 2.4, 2.6, 2.6, 'F'); doc.setTextColor(...COR.cinza); doc.text(S(nome), lx + 3.8, y); lx += 3.8 + doc.getTextWidth(S(nome)) + 5; }); y += 2.5; }
            doc.addImage(img.data, 'JPEG', MX, y, W, ih); y += ih + 2;
            if (nota) para(nota, { italic: 1, size: 7.5, cor: COR.cinza });
            y += 3;
          } else if (it.type === 'table') {
            need(24); sub(it.title);
            const n = it.head.length, fs = n >= 11 ? 5.8 : n >= 9 ? 6.4 : n >= 7 ? 7 : 7.6;
            const body = it.rows.length ? it.rows.map((r) => r.map(S)) : [[{ content: 'Nenhum registro no período.', colSpan: n, styles: { textColor: COR.cinza, fontStyle: 'italic' } }]];
            const colStyles = {}; it.align.forEach((a, i) => { colStyles[i] = a === 'right' ? { halign: a, cellWidth: 'wrap' } : { halign: a }; });
            doc.autoTable({ startY: y, head: [it.head.map(S)], body, margin: { left: MX, right: MX, top: TOP, bottom: BOT }, theme: 'grid',
              styles: { font: 'helvetica', fontSize: fs, cellPadding: 1.4, textColor: COR.grafite, lineColor: COR.linha, lineWidth: 0.15, overflow: 'linebreak' },
              headStyles: { fillColor: COR.violeta, textColor: [255, 255, 255], fontStyle: 'bold', halign: 'left' }, alternateRowStyles: { fillColor: COR.violetaBg }, columnStyles: colStyles,
              didParseCell: (d) => { if (d.section === 'head' && it.align[d.column.index] === 'right') d.cell.styles.halign = 'right'; } });
            y = doc.lastAutoTable.finalY + 3;
            if (it.nota) para(it.nota, { italic: 1, size: 7.5, cor: COR.cinza });
            y += 3;
          }
        }
      }

      const np = doc.getNumberOfPages(), p0 = comCapa ? 2 : 1;
      for (let p = p0; p <= np; p++) {
        doc.setPage(p);
        if (LG && LG.colorido) doc.addImage(LG.colorido, 'JPEG', MX, 6, 30, 30 * 637 / 1941);
        doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(...COR.cinza); doc.text('Indicadores financeiros - ' + S(periodo), PW - MX, 11, { align: 'right' });
        doc.setDrawColor(...COR.violeta); doc.setLineWidth(0.5); doc.line(MX, 17, PW - MX, 17); doc.setLineWidth(0.2);
        doc.setDrawColor(...COR.linha); doc.line(MX, PH - 12, PW - MX, PH - 12); doc.setFontSize(7.5); doc.text('Agility Soluções - Contas a Receber - gerado em ' + quando, MX, PH - 7.5);
        doc.text(`Página ${p - p0 + 1} de ${np - p0 + 1}`, PW - MX, PH - 7.5, { align: 'right' });
      }
      setP(1, 'Salvando'); await tick();
      doc.save(`relatorio-financeiro-${opts.modo}-${de}-a-${ate}.pdf`);
    } catch (e) { console.error(e); alert('Não foi possível gerar o PDF: ' + e.message); }
    finally { box.hidden = true; if (btn) btn.disabled = false; }
  }
  window.gerarPdf = gerar;
})();
