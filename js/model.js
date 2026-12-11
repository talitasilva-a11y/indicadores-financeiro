/* Modelo de dados e cálculos — Indicadores financeiros (Contas a Receber)
   Funciona no navegador (window.FinModel) e no Node (para testes). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.FinModel = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ---------------- utilidades ---------------- */
  const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const MES_LONGO = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const nf0 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
  const nf1 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const nf2 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const sg = (v, s) => (v > 0 ? '+' : v < 0 ? '-' : '') + s;

  const F = {
    brl: (v) => (v == null || isNaN(v) ? '-' : (v < 0 ? '-' : '') + 'R$ ' + nf2.format(Math.abs(v))),
    brl2: (v) => (v == null || isNaN(v) ? '-' : (v < 0 ? '-' : '') + 'R$ ' + nf2.format(Math.abs(v))),
    brlS: (v) => (v == null || isNaN(v) ? '-' : sg(v, 'R$ ' + nf2.format(Math.abs(v)))),
    brlC: (v) => {
      if (v == null || isNaN(v)) return '-';
      const a = Math.abs(v), s = v < 0 ? '-' : '';
      return a >= 1e6 ? `${s}R$ ${nf1.format(a / 1e6)} mi` : a >= 1e3 ? `${s}R$ ${nf0.format(a / 1e3)} mil` : `${s}R$ ${nf0.format(a)}`;
    },
    n: (v) => (v == null || isNaN(v) ? '-' : nf0.format(v)),
    n1: (v) => (v == null || isNaN(v) ? '-' : nf1.format(v)),
    nS: (v) => (v == null || isNaN(v) ? '-' : sg(v, nf0.format(Math.abs(v)))),
    pct: (v) => (v == null || isNaN(v) ? '-' : nf1.format(v * 100) + '%'),
    pct0: (v) => (v == null || isNaN(v) ? '-' : Math.round(v * 100) + '%'),
    pct2: (v) => (v == null || isNaN(v) ? '-' : nf2.format(v * 100) + '%'),
    pctS: (v) => (v == null || isNaN(v) ? '-' : sg(v, nf1.format(Math.abs(v) * 100) + '%')),
    pp: (v) => (v == null || isNaN(v) ? '-' : sg(v, nf1.format(Math.abs(v) * 100) + ' p.p.')),
    mes: (m) => { if (!m) return '-'; const [y, mo] = m.split('-'); return `${MES[+mo - 1]}/${y}`; },
    mesC: (m) => { if (!m) return '-'; const [y, mo] = m.split('-'); return `${MES[+mo - 1]}/${y.slice(2)}`; },
    mesL: (m) => { const [y, mo] = m.split('-'); return `${MES_LONGO[+mo - 1]} de ${y}`; },
    per: (ms) => {
      if (!ms || !ms.length) return '-';
      const a = ms[0], b = ms[ms.length - 1];
      if (a === b) return F.mes(a);
      if (a.slice(0, 4) === b.slice(0, 4)) return `${MES[+a.slice(5) - 1]} a ${F.mes(b)}`;
      return `${F.mes(a)} a ${F.mes(b)}`;
    },
    data: (d) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : '-'),
  };

  const STOP = new Set(['DE', 'DA', 'DO', 'DOS', 'DAS', 'E', 'LTDA', 'ME', 'EIRELI', 'EPP', 'MEI', 'SA', 'S.A.', 'S/A', '&', '-']);
  function mask(name) {
    const s = String(name == null ? '' : name).trim();
    if (!s || s === '(PF)') return '';
    if (s.includes('*')) return s;
    return s.split(/\s+/).map((w) => (STOP.has(w.toUpperCase()) || w.length <= 3 ? w : w.slice(0, 3) + '*'.repeat(w.length - 3))).join(' ');
  }
  const norm = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/%/g, 'pct').replace(/[^a-z0-9]/g, '');
  const normRow = (r) => { const o = {}; for (const k of Object.keys(r)) o[norm(k)] = r[k]; return o; };

  function num(v) {
    if (v == null || v === '') return null;
    if (typeof v === 'number') return isFinite(v) ? v : null;
    let s = String(v).trim();
    if (!s || s[0] === '#') return null;
    const pct = /%/.test(s), hasRS = /R\$/.test(s);
    let neg = /^\(.*\)$/.test(s) || /^-/.test(s.replace(/R\$\s*/, ''));
    s = s.replace(/R\$/g, '').replace(/[()\s%]/g, '').replace(/^-/, '');
    if (!s) return null;
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    else if (hasRS || /^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    const x = parseFloat(s);
    if (!isFinite(x)) return null;
    return (neg ? -x : x) / (pct ? 100 : 1);
  }
  function ymd(v) {
    if (v == null || v === '') return null;
    let s = String(v).trim(), m;
    if ((m = s.match(/^(\d{4})-(\d{2})-(\d{2})/))) { /* ISO */ }
    else if ((m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/))) m = [null, m[3], m[2].padStart(2, '0'), m[1].padStart(2, '0')];
    else return null;
    const y = +m[1], mo = +m[2], d = +m[3];
    if (y < 2000 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    return `${m[1]}-${m[2]}-${m[3]}`;
  }
  const ym = (d) => (d ? d.slice(0, 7) : null);
  const addM = (m, n) => { const [y, mo] = m.split('-').map(Number); const t = y * 12 + mo - 1 + n; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`; };
  const daysIn = (m) => { const [y, mo] = m.split('-').map(Number); return new Date(Date.UTC(y, mo, 0)).getUTCDate(); };
  const wd = (d) => new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10))).getUTCDay();
  function nextBD(d, hol) {
    let t = Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
    for (;;) {
      t += 864e5;
      const dt = new Date(t), iso = dt.toISOString().slice(0, 10), w = dt.getUTCDay();
      if (w !== 0 && w !== 6 && !hol.has(iso)) return iso;
    }
  }
  const idNum = (v) => {
    if (v == null || v === '') return NaN;
    if (typeof v === 'number') return Number.isInteger(v) ? v : NaN;
    const t = String(v).trim();
    if (/^\d+$/.test(t)) return parseInt(t, 10);
    if (/^\d{1,3}(\.\d{3})+$/.test(t)) return parseInt(t.replace(/\./g, ''), 10);
    return NaN;
  };
  const sum = (a, f) => a.reduce((s, x) => s + (f ? f(x) : x || 0), 0);
  const avg = (a) => (a.length ? sum(a) / a.length : null);
  const div = (a, b) => (a == null || b == null || b === 0 ? null : a / b);
  const up = (s) => String(s == null ? '' : s).trim().toUpperCase();


  /* ---------------- estatística simples ---------------- */
  function pearson(x, y) {
    const n = Math.min(x.length, y.length); if (n < 3) return null;
    const mx = avg(x.slice(0, n)), my = avg(y.slice(0, n)); let a = 0, b = 0, c = 0;
    for (let i = 0; i < n; i++) { a += (x[i] - mx) * (y[i] - my); b += (x[i] - mx) ** 2; c += (y[i] - my) ** 2; }
    return b > 0 && c > 0 ? a / Math.sqrt(b * c) : null;
  }
  function leitura(r, n) {
    if (r == null) return { txt: 'sem dados suficientes', conf: 'baixa' };
    const a = Math.abs(r), forca = a >= 0.7 ? 'forte' : a >= 0.4 ? 'moderada' : 'fraca', sinal = r >= 0 ? 'no mesmo sentido' : 'em sentidos opostos';
    const conf = n < 6 || a < 0.4 ? 'baixa' : (a >= 0.7 && n >= 12 ? 'alta' : 'média');
    return { txt: `${forca} (r = ${nf2.format(r)}, ${n} meses, ${sinal})`, conf };
  }
  function cruzar(A, kA, kB) {
    const ia = A.indic.find((i) => i.k === kA), ib = A.indic.find((i) => i.k === kB), S = A.serie;
    if (!ia || !ib) return null;
    const va = S.map((s) => s[kA]), vb = S.map((s) => s[kB]), ok = S.map((_, i) => va[i] != null && vb[i] != null && !isNaN(va[i]) && !isNaN(vb[i]));
    const xa = va.filter((_, i) => ok[i]), xb = vb.filter((_, i) => ok[i]), n = xa.length;
    const fm = (i, v) => (i.f === 'brl' ? F.brl(v) : i.f === 'pct' ? F.pct2(v) : F.n1(v));
    const dA = xa.slice(1).map((v, i) => v - xa[i]), dB = xb.slice(1).map((v, i) => v - xb[i]);
    const r = pearson(xa, xb), rd = pearson(dA, dB), lei = leitura(r, n);
    const base = (x) => (x[0] ? x.map((v) => (v / x[0]) * 100) : x.map(() => null));
    const out = { a: ia, b: ib, n, r, rDelta: rd, conf: lei.conf, idxA: base(xa), idxB: base(xb), meses: S.filter((_, i) => ok[i]).map((s) => s.m), valA: xa, valB: xb };
    if (n < 3) { out.texto = 'Escolha um período com pelo menos 3 meses para ver a relação.'; return out; }
    const vA = xa[0] ? (xa[n - 1] - xa[0]) / Math.abs(xa[0]) : null, vB = xb[0] ? (xb[n - 1] - xb[0]) / Math.abs(xb[0]) : null;
    let t = `${ia.l} foi de ${fm(ia, xa[0])} para ${fm(ia, xa[n - 1])} (${F.pctS(vA)}) e ${ib.l}, de ${fm(ib, xb[0])} para ${fm(ib, xb[n - 1])} (${F.pctS(vB)}). A relação entre os dois é ${lei.txt}.`;
    if (r != null && rd != null && Math.abs(r) - Math.abs(rd) > 0.4) t += ' Nas variações de um mês para o outro a relação é bem menor: parte dela pode ser só tendência comum às duas séries.';
    if (kA === kB) t = 'Escolha dois indicadores diferentes.';
    out.texto = t; return out;
  }

  /* ---------------- cobrança: quanto tempo o cliente leva para pagar depois de entrar na lista e de ser cobrado ----------------
     Tudo em MÉDIA simples (nunca mediana). A aba COBRANCA é anônima: uma linha por cliente, sem nome, documento nem telefone. */
  function analisaCobranca(raw, Q, cfgC) {
    cfgC = cfgC || {};
    const L = (raw || []).map(normRow).map((r) => ({
      tipo: up(r.tipo), entrada: ymd(r.entrada), atraso: num(r.atrasoentrada), valor: num(r.valor) || 0, canal: String(r.canal == null ? '' : r.canal).trim(), nVoz: num(r.nvoz) || 0, nChat: num(r.nchat) || 0,
      contato: ymd(r.contato), ok: num(r.codigook) === 1, porNome: num(r.pagopornome) > 0, pagou: ymd(r.pagou), valorPago: num(r.valorpago), dEnt: num(r.diasentrada), dCon: num(r.diascontato),
      canalPagou: String(r.canalpagou == null ? '' : r.canalpagou).trim(), ate: ymd(r.observadoate), spc: num(r.nospc) === 1, canc: num(r.cancelado) === 1, cont: num(r.contingente) === 1, temMarcas: r.nospc != null,
    })).filter((r) => r.entrada && (r.tipo === 'PF' || r.tipo === 'PJ'));
    if (!L.length) return null;
    // pagamento de R$ 0,00 não é pagamento (não entrou dinheiro): volta a ser "sem pagamento"
    let pagosZero = 0;
    L.forEach((r) => { if (r.pagou && r.valorPago != null && !(r.valorPago > 0)) { pagosZero++; Object.assign(r, { pagou: null, valorPago: null, dEnt: null, dCon: null, canalPagou: '' }); } });
    const ate = L.map((r) => r.ate).filter(Boolean).sort().pop() || L.map((r) => r.entrada).sort().pop();
    const dd = (a, b) => Math.round((Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10)) - Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10))) / 864e5);
    // base: 'contato' (dias desde a 1ª cobrança) ou 'entrada' (dias desde que entrou na lista)
    const seg = (rows, base) => {
      const dk = base === 'contato' ? 'dCon' : 'dEnt', comCod = rows.filter((r) => r.ok), pagos = rows.filter((r) => r.pagou && r[dk] != null), pagosCod = comCod.filter((r) => r.pagou && r[dk] != null);
      const coorte = (N) => { // só entram clientes com pelo menos N dias de acompanhamento
        const el = rows.filter((r) => r[base] && dd(r[base], ate) >= N), p = el.filter((r) => r.pagou && r[dk] != null && r[dk] <= N);
        return { n: el.length, pagos: p.length, pct: div(p.length, el.length), media: avg(p.map((r) => r[dk])) };
      };
      return { n: rows.length, comCod: comCod.length, semCod: rows.length - comCod.length, pagos: pagos.length, pct: div(pagos.length, rows.length), pctCod: div(pagosCod.length, comCod.length), pagosSemCod: pagos.length - pagosCod.length, valor: avg(rows.map((r) => r.valor)),
        mediaDias: avg(pagos.filter((r) => r[dk] >= 0).map((r) => r[dk])), pagosMedia: pagos.filter((r) => r[dk] >= 0).length, antesCobranca: pagos.filter((r) => r[dk] < 0).length, mesmoDia: pagos.filter((r) => r[dk] === 0).length, c3: coorte(3), c7: coorte(7), c15: coorte(15), _rows: rows, _dk: dk, _base: base };
    };
    const pf = L.filter((r) => r.tipo === 'PF'), pj = L.filter((r) => r.tipo === 'PJ');
    const bloco = (pf, tp) => {
    const cont = pf.filter((r) => r.canal), sem = pf.filter((r) => !r.canal);
    const CAN = [['voz', 'Só voz'], ['chat', 'Só chat'], ['voz+chat', 'Voz e chat']];
    const canais = CAN.map(([k, label]) => ({ k, label, ...seg(cont.filter((r) => r.canal === k), 'contato') })).filter((c) => c.n > 0).map((c) => ({ ...c, pequeno: c.c7.n < 20 && c.c3.n < 20 }));
    // distribuição do prazo de pagamento: só clientes com pelo menos 7 dias de acompanhamento (senão os recentes distorcem)
    const BK = [['No mesmo dia', 0, 0], ['1 dia', 1, 1], ['2 a 3 dias', 2, 3], ['4 a 7 dias', 4, 7]];
    const grupos = [{ k: 'voz', label: 'Só voz', g: canais.find((c) => c.k === 'voz') }, { k: 'chat', label: 'Só chat', g: canais.find((c) => c.k === 'chat') }, { k: 'vozchat', label: 'Voz e chat', g: canais.find((c) => c.k === 'voz+chat') }, { k: 'sem', label: tp === 'PF' ? 'Sem cobrança (PF)' : 'Cobrança manual (PJ)', g: seg(sem, 'entrada') }].filter((x) => x.g && x.g.n > 0);
    const el7 = (g) => g._rows.filter((r) => r[g._base] && dd(r[g._base], ate) >= 7);
    const dist = BK.concat([['Não pagou em até 7 dias', -1, -1]]).map(([x, a, b]) => {
      const o = { x };
      for (const gr of grupos) {
        const el = el7(gr.g), pg = el.filter((r) => r.pagou && r[gr.g._dk] != null && r[gr.g._dk] <= 7);
        const n = a < 0 ? el.length - pg.length : pg.filter((r) => r[gr.g._dk] >= a && r[gr.g._dk] <= b).length;
        o[gr.k] = div(n, el.length); o[gr.k + 'N'] = n; o[gr.k + 'T'] = el.length;
      }
      return o;
    });
    const AT = [['Até 30 dias', 0, 30], ['31 a 60 dias', 31, 60], ['61 a 180 dias', 61, 180], ['Mais de 180 dias', 181, 1e9]];
    const porAtraso = AT.map(([x, a, b]) => { const rr = pf.filter((r) => r.atraso != null && r.atraso >= a && r.atraso <= b); return { x, contatados: rr.filter((r) => r.canal).length, ...seg(rr, 'entrada') }; }).filter((r) => r.n > 0);
    const pagosPF = pf.filter((r) => r.pagou);
    const ultCobranca = [['voz', 'Voz'], ['chat', 'Chat'], ['voz+chat', 'Voz e chat no mesmo dia'], ['', 'Pagou antes de ser cobrado']].map(([k, label]) => {
      const rr = pagosPF.filter((r) => r.canalPagou === k);
      return { k, label, n: rr.length, pct: div(rr.length, pagosPF.length), media: avg(rr.map((r) => (r.dCon != null ? r.dCon : r.dEnt)).filter((x) => x != null)) };
    }).filter((r) => r.n > 0);
    const dias = [...new Set(pf.map((r) => r.entrada))].sort();
    const porDia = dias.map((d) => { const rr = pf.filter((r) => r.entrada === d), g = seg(rr, 'entrada'); return { d, n: g.n, comCod: g.comCod, pagos: g.pagos, naoPagos: g.n - g.pagos, pct: g.pct, pct3: dd(d, ate) >= 3 ? g.c3.pct : null, media: g.mediaDias }; });
    // PF que nunca foram cobrados: quem são e por que (já no SPC, já cancelados, ou nenhuma das duas marcas)
    let semDet = null;
    if (sem.length) {
      const at = sem.map((r) => r.atraso).filter((x) => x != null), q = (f) => sem.filter(f).length;
      semDet = { n: sem.length, temMarcas: sem.some((r) => r.temMarcas), atrasoMin: at.length ? Math.min(...at) : null, atrasoMax: at.length ? Math.max(...at) : null, acima180: q((r) => r.atraso > 180), valor: sum(sem, (r) => r.valor), entradas: [...new Set(sem.map((r) => r.entrada))].sort(),
        comCod: q((r) => r.ok), pagos: q((r) => r.pagou), spc: q((r) => r.spc), canc: q((r) => r.canc), cont: q((r) => r.cont), ambos: q((r) => r.spc && r.canc), soSpc: q((r) => r.spc && !r.canc), soCanc: q((r) => r.canc && !r.spc), nenhum: q((r) => !r.spc && !r.canc),
        // todo cliente no SPC está cancelado (mesmo antes do período da base): cancelado efetivo = cancelado OU no SPC
        gCancSpc: q((r) => r.spc), gCancSemSpc: q((r) => r.canc && !r.spc), gNaoCanc: q((r) => !r.spc && !r.canc),
        f1: q((r) => r.atraso >= 181 && r.atraso <= 270), f2: q((r) => r.atraso > 270), f0: q((r) => r.atraso != null && r.atraso <= 180) };
    }
      return { pf: seg(pf, 'entrada'), contatados: seg(cont, 'contato'), semContato: seg(sem, 'entrada'), semDet, canais, grupos: grupos.map((x) => ({ k: x.k, label: x.label })), dist, porAtraso, ultCobranca, porDia, tipo: tp };
    };
    const bPF = bloco(pf, 'PF'), bPJ = pj.length ? bloco(pj, 'PJ') : null;
    // PJ: antes x depois do discador (a base fixa de antes fica em data/baseline-pj.js)
    const desdePJ = cfgC.discadorPJdesde || null;
    if (bPJ) bPJ.depoisDiscador = desdePJ ? seg(pj.filter((r) => r.entrada >= desdePJ), 'entrada') : null;
    if (bPJ && bPJ.depoisDiscador && !bPJ.depoisDiscador.n) bPJ.depoisDiscador = null;
    // recuperação pelos pagamentos (em paralelo à da planilha), por mês de entrada na lista, a partir de uma data
    const desdeRec = cfgC.recuperacaoPorPagamentosDesde || null;
    const recup = desdeRec ? [...new Set(L.filter((r) => r.entrada >= desdeRec).map((r) => ym(r.entrada)))].sort().map((m) => {
      const out = { m }; for (const tp of ['PF', 'PJ']) {
        const rr = L.filter((r) => r.tipo === tp && ym(r.entrada) === m), pagos = rr.filter((r) => r.pagou && r.valorPago > 0);
        const dias = [...new Set(L.filter((r) => r.tipo === tp && ym(r.entrada) === m).map((r) => r.entrada))];
        out[tp] = { n: rr.length, pagos: pagos.length, valor: sum(rr, (r) => r.valor), pago: sum(pagos, (r) => Math.min(r.valorPago, r.valor || r.valorPago)), dias: dias.length };
        out[tp].pct = div(out[tp].pago, out[tp].valor);
      } return out; }) : [];
    // quem não tem código: nenhum pagamento em 2026 com esse nome; entram nas taxas como "sem pagamento encontrado"
    const sc = L.filter((r) => !r.ok), scAt = (a) => a.map((r) => r.atraso).filter((x) => x != null);
    const semCodigo = sc.length ? { n: sc.length, pf: sc.filter((r) => r.tipo === 'PF').length, pj: sc.filter((r) => r.tipo === 'PJ').length, valor: sum(sc, (r) => r.valor), valorPf: sum(sc.filter((r) => r.tipo === 'PF'), (r) => r.valor), valorPj: sum(sc.filter((r) => r.tipo === 'PJ'), (r) => r.valor), atrasoMedio: avg(scAt(sc)), acima180: sc.filter((r) => r.atraso > 180).length, ate60: sc.filter((r) => r.atraso != null && r.atraso <= 60).length, cobrados: sc.filter((r) => r.canal).length, valorTotalLista: sum(L, (r) => r.valor), nTotal: L.length, pagos: sc.filter((r) => r.pagou).length, valorPago: sum(sc.filter((r) => r.pagou), (r) => Math.min(r.valorPago || 0, r.valor || r.valorPago || 0)) } : null;
    // resultado por faixa de atraso na entrada (régua de cobrança): quanto cada faixa recupera
    const FX = [['D+1 a D+60', 0, 60], ['D+61 a D+180', 61, 180], ['D+181 a D+366', 181, 366], ['D+367 em diante', 367, 1e9]];
    const pago$ = (rr) => sum(rr.filter((r) => r.pagou), (r) => Math.min(r.valorPago || 0, r.valor || r.valorPago || 0));
    const faixasDe = (rows) => { const tot = pago$(rows); return FX.map(([x, a, b]) => { const rr = rows.filter((r) => r.atraso != null && r.atraso >= a && r.atraso <= b), pg = rr.filter((r) => r.pagou && r.dEnt != null), v = sum(rr, (r) => r.valor), pv = pago$(rr), q = (N) => pg.filter((r) => r.dEnt <= N).length;
      return { x, n: rr.length, pagos: pg.length, pct: div(pg.length, rr.length), valor: v, pago: pv, pctValor: div(pv, v), partTotal: div(pv, tot), dias: avg(pg.filter((r) => r.dEnt >= 0).map((r) => r.dEnt)), ate1: div(q(1), pg.length), ate3: div(q(3), pg.length), ate7: div(q(7), pg.length), contatos: avg(rr.map((r) => (r.nVoz || 0) + (r.nChat || 0))), semCod: rr.filter((r) => !r.ok).length }; }).filter((f) => f.n > 0); };
    const faixas = { PF: faixasDe(pf), PJ: faixasDe(pj), todos: faixasDe(L) };
    // de onde vem o valor recuperado: com código, sem código (achado pelo nome na arrecadação) e sem pagamento encontrado
    const gr = (rr) => ({ n: rr.length, valor: sum(rr, (r) => r.valor), pagos: rr.filter((r) => r.pagou).length, pago: pago$(rr) });
    const concil = { cod: gr(L.filter((r) => r.ok)), semCodPago: gr(L.filter((r) => !r.ok && r.pagou)), semCodAberto: gr(L.filter((r) => !r.ok && !r.pagou)), codAberto: gr(L.filter((r) => r.ok && !r.pagou)), total: gr(L), pagosZero };
    const out = { ...bPF, faixas, concil, semCodigo, ate, inicio: L.map((r) => r.entrada).sort()[0], total: L.length, semCod: L.filter((r) => !r.ok).length, pj: seg(pj, 'entrada'), PF: bPF, PJ: bPJ, recup };
    if (Q) {
      if (out.semCod) Q.push({ nivel: 'info', texto: `Cobrança: ${out.semCod} de ${out.total} clientes da lista de inadimplentes não têm código; ${semCodigo.pagos} deles têm pagamento achado pelo nome na ARRECADAÇÃO DETALHADA e contam como pagos (${F.brl(semCodigo.valorPago)}). Os outros entram como 'sem pagamento encontrado'.` });
      if (pagosZero) Q.push({ nivel: 'info', texto: `Cobrança: ${pagosZero} pagamento(s) de R$ 0,00 não contam como pago (não entrou dinheiro).` });
      Q.push({ nivel: 'info', texto: `Cobrança: pagamentos observados até ${F.data(ate)}; quem entrou na lista há poucos dias ainda não teve tempo de pagar (por isso as taxas por prazo usam só clientes com acompanhamento completo).` });
    }
    return out;
  }

  /* ---------------- construção do modelo ---------------- */
  function build(raw, cfg) {
    cfg = cfg || {};
    const inicio = cfg.inicio || '2026-01';
    const hol = new Set(cfg.feriados || []);
    const grupoCods = new Set((cfg.grupoBrisanet || []).map(Number));
    const svaCods = new Set((cfg.sva || []).map(Number));
    const Q = []; // notas de qualidade dos dados
    const rows = (k) => (raw[k] || []).map(normRow);

    // ----- FINANCEIRO (valores oficiais) -----
    const fin = {};
    for (const r of rows('FINANCEIRO')) {
      const d = ymd(r.data); const m = ym(d);
      if (!m || m < inicio) continue;
      const fat = num(r.faturamento), arr = num(r.arrecadacao);
      if (!(fat > 0) || arr == null) continue;
      fin[m] = {
        fat, arr, inadAberto: num(r.inadimplencia), pf: num(r.arrecadacaopf), pj: num(r.arrecadacaopj), outrosPj: num(r.outrospj),
        grupo: num(r.grupobrisanet), brisanet: num(r.arrecadacaobrisanet), sl: num(r.sl), j4: num(r['4j']),
        boleto: num(r.boleto), cartao: num(r.cartao), inadPf: num(r.inadpf), inadPj: num(r.inadpj),
      };
    }
    for (const r of rows('RESUMO_ANUAL')) {
      const m = ym(ymd(r.data)); if (!m || !fin[m]) continue;
      const f = fin[m];
      f.inadInicial = num(r.inadimplenciatotal); f.recuperado = num(r.reducao);
    }
    // meses que já têm o fechamento da inadimplência (RESUMO_ANUAL): sem ele, o mês recém-terminado ainda é tratado como em andamento
    const fechadoResumo = new Set(rows('RESUMO_ANUAL').filter((r) => num(r.inadimplenciatotal) != null).map((r) => ym(ymd(r.data))));
    const d2 = (n) => String(n).padStart(2, '0'), agora = new Date(), hoje = cfg.hoje || `${agora.getFullYear()}-${d2(agora.getMonth() + 1)}-${d2(agora.getDate())}`;
    let months = Object.keys(fin).sort();

    // ----- EXTRATO: arrecadação total oficial (soma dos dias do mês: boleto + transferência e cartão) -----
    const ext = {}; let extratoUlt = null;
    for (const r of rows('EXTRATO')) {
      const d = ymd(r.data), m = ym(d); if (!m || m < inicio) continue;
      const t = num(r.total), b = num(r.boleto), c = num(r.cartao);
      const e = ext[m] || (ext[m] = { total: 0, boleto: 0, cartao: 0, dias: 0, porDia: {} });
      const tv = t != null ? t : (b || 0) + (c || 0); e.total += tv; e.boleto += b || 0; e.cartao += c || 0; e.dias++; e.porDia[+d.slice(8, 10)] = (e.porDia[+d.slice(8, 10)] || 0) + tv;
      if (!extratoUlt || d > extratoUlt) extratoUlt = d;
    }
    // mês em andamento (ex.: novembro): acumulado do EXTRATO, comparação com o mesmo ponto do mês anterior e projeção pela curva média dos meses completos
    let vigente = null;
    if (extratoUlt) {
      const mv = ym(extratoUlt), ult = +extratoUlt.slice(8, 10), e = ext[mv];
      // mês corrente = mês do último dia do extrato. Segue "em andamento" se o extrato não chegou ao último dia, ou se chegou mas o
      // fechamento da inadimplência (RESUMO_ANUAL) ainda não foi lançado e estamos até 10 dias depois do fim do mês.
      const fimMesISO = `${mv}-${d2(daysIn(mv))}`, aguardaFech = ult >= daysIn(mv) && !fechadoResumo.has(mv) && hoje > fimMesISO && hoje <= new Date(Date.parse(fimMesISO) + 10 * 864e5).toISOString().slice(0, 10);
      if (e && (!months.includes(mv) || ult < daysIn(mv) || aguardaFech)) {
        const completos = Object.keys(ext).filter((m) => m < mv && ext[m].dias >= daysIn(m));
        const curva = []; for (let d = 1; d <= 31; d++) curva.push(avg(completos.map((m) => { let a = 0; for (let k = 1; k <= d; k++) a += ext[m].porDia[k] || 0; return ext[m].total ? a / ext[m].total : 0; })));
        const frac = completos.length ? curva[ult - 1] : null, proj = frac > 0.05 ? e.total / frac : null, ant = addM(mv, -1), ea = ext[ant];
        let antAte = null; if (ea) { antAte = 0; for (let k = 1; k <= ult; k++) antAte += ea.porDia[k] || 0; }
        vigente = { aguardaFech, hoje, atrasoDias: Math.max(0, Math.round((Date.parse(hoje) - Date.parse(extratoUlt)) / 864e5)), m: mv, ate: extratoUlt, dia: ult, diasMes: daysIn(mv), arr: e.total, boleto: e.boleto, cartao: e.cartao, fracao: frac, projecao: proj, ant, antTotal: ea ? ea.total : null, antAteDia: antAte,
          vsAnt: div(e.total - antAte, antAte), projVsAnt: ea ? div(proj - ea.total, ea.total) : null, porDia: e.porDia, antPorDia: ea ? ea.porDia : null, curva };
      }
    }
    // o mês em andamento (extrato até antes do último dia) NÃO entra nos meses fechados: aparece só como "mês vigente"
    if (vigente) {
      vigente.parcial = vigente.dia < vigente.diasMes || vigente.aguardaFech; vigente.fat = fin[vigente.m] ? fin[vigente.m].fat : null;
      if (vigente.parcial && fin[vigente.m]) { vigente.finRow = fin[vigente.m]; delete fin[vigente.m]; months = months.filter((m) => m !== vigente.m); }
    }
    for (const m of months) {
      const e = ext[m]; if (!e) continue;
      const f = fin[m], dif = e.total - f.arr;
      f.boleto = e.boleto; f.cartao = e.cartao;
      if (Math.abs(dif) > 0.005) {
        Q.push({ nivel: 'aviso', texto: `Arrecadação de ${F.mes(m)}: o EXTRATO soma ${F.brl(e.total)} e a aba FINANCEIRO tem ${F.brl(f.arr)} (diferença ${F.brlS(dif)}). O site usa o EXTRATO.` });
        f.arr = e.total; f.inadInicial = f.fat - f.arr; f.recuperado = Math.max(0, f.inadInicial - (f.inadAberto || 0));
        if (f.pj != null) f.pf = f.arr - f.pj;
      }
    }
    if (Object.keys(ext).length) Q.push({ nivel: 'info', texto: `Arrecadação total vem da aba EXTRATO (soma diária), até ${F.data(extratoUlt)}.` });
    for (const m of months) {
      const f = fin[m];
      if (f.inadInicial == null) f.inadInicial = f.fat - f.arr;
      if (f.inadAberto == null) f.inadAberto = 0;
      if (f.recuperado == null) f.recuperado = Math.max(0, f.inadInicial - f.inadAberto);
      if (f.pf == null && f.pj != null) f.pf = f.arr - f.pj;
      if (f.outrosPj == null && f.pj != null && f.grupo != null) f.outrosPj = f.pj - f.grupo;
    }

    // ----- abas mensais (receita, assinaturas, ticket) -----
    const rec = {};
    for (const r of rows('RECEITA_RECORRENTE')) {
      const m = ym(ymd(r.data)); if (!m || m < inicio) continue;
      rec[m] = { instalacao: num(r.instalacao), mensalidade: num(r.mensalidade) };
    }
    const mapAno = (tab, key, test) => {
      const lst = rows(tab).map((r) => ({ r, m: ym(ymd(r.data)) })).filter((x) => x.m && test(x.r));
      if (!lst.length) return {};
      const minY = Math.min(...lst.map((x) => +x.m.slice(0, 4)));
      const shift = (+inicio.slice(0, 4)) - minY;
      if (shift !== 0) Q.push({ nivel: 'aviso', texto: `A aba ${key} está datada como ${minY}, mas os números batem com ${inicio.slice(0, 4)} (cancelamentos mês a mês). O site tratou como ${inicio.slice(0, 4)}. Corrija as datas na planilha para remover este aviso.` });
      const out = {};
      for (const x of lst) { const m = addM(x.m, shift * 12); if (m >= inicio) out[m] = x.r; }
      return out;
    };
    const assR = mapAno('ASSINATURAS', 'ASSINATURAS', (r) => num(r.ativo) > 0);
    const ass = {};
    for (const m of Object.keys(assR)) {
      const r = assR[m];
      ass[m] = {
        ativo: num(r.ativo), ativoPf: num(r.ativopf), ativoPj: num(r.ativopj), bloqueado: num(r.bloqueado), contingente: num(r.contingente),
        cancel: num(r.cancelamento), retencao: num(r.retencao), churn: num(r.churnrate), churnPf: num(r.churnpf), churnPj: num(r.churnpj),
      };
    }
    const tickR = mapAno('TICKET_MEDIO', 'TICKET MÉDIO', (r) => num(r.ticketpj) != null);
    const tick = {};
    for (const m of Object.keys(tickR)) tick[m] = { menspj: num(tickR[m].ticketmenspj), menspf: num(tickR[m].ticketmenspf), instpj: num(tickR[m].ticketinstpj), instpf: num(tickR[m].ticketinstpf) }; // ticket das novas vendas; a coluna ticket_pf/ticket_pj (soma) não é usada

    // ----- pagamentos detalhados -----
    const pay = [];
    let payAntes = 0, payInval = 0;
    for (const r of rows('DETALHADA')) {
      const d = ymd(r.datadopagamento);
      if (!d) { payInval++; continue; }
      if (ym(d) < inicio) { payAntes++; continue; }
      pay.push({ d, m: ym(d), cod: idNum(r.codigo), cli: mask(r.cliente), tipo: up(r.tipo), v: num(r.valor) || 0 });
    }
    if (payAntes) Q.push({ nivel: 'info', texto: `${payAntes} pagamentos anteriores a ${F.mes(inicio)} foram ignorados.` });
    if (payInval) Q.push({ nivel: 'aviso', texto: `${payInval} pagamentos sem data válida na aba ARRECADAÇÃO DETALHADA foram ignorados.` });
    const nZero = pay.filter((p) => p.v === 0).length;
    if (nZero) Q.push({ nivel: 'info', texto: `${F.n(nZero)} pagamentos aparecem com valor em branco ou R$ 0,00 na aba detalhada; o site trata como R$ 0,00 e analisa em seção própria.` });

    // ----- Grupo Brisanet por empresa, direto da ARRECADAÇÃO DETALHADA (códigos de config.grupoBrisanet: Brisanet, S&L Locadora, 4J Telecom) -----
    const empresaGrupo = (cfg.grupoBrisanet || []).map(Number), grupoMes = {};
    for (const p of pay) {
      const i = empresaGrupo.indexOf(p.cod); if (i < 0) continue;
      const g = grupoMes[p.m] || (grupoMes[p.m] = { grupo: 0, brisanet: 0, sl: 0, j4: 0 });
      g.grupo += p.v; g[['brisanet', 'sl', 'j4'][i] || 'brisanet'] += p.v;
    }
    for (const m of months) {
      const g = grupoMes[m]; if (!g) continue; const f = fin[m];
      if (f.grupo != null && Math.abs(f.grupo - g.grupo) > 1) Q.push({ nivel: 'aviso', texto: `Grupo Brisanet em ${F.mes(m)}: a aba FINANCEIRO tem ${F.brl(f.grupo)} e a ARRECADAÇÃO DETALHADA soma ${F.brl(g.grupo)} (diferença ${F.brlS(g.grupo - f.grupo)}). O site usa a DETALHADA.` });
      f.grupo = g.grupo; f.brisanet = g.brisanet; f.sl = g.sl; f.j4 = g.j4;
      if (f.pj != null) f.outrosPj = f.pj - f.grupo;
    }
    if (Object.keys(grupoMes).length) Q.push({ nivel: 'info', texto: 'Grupo Brisanet e SVA vêm da ARRECADAÇÃO DETALHADA, pelos códigos cadastrados (config.js).' });

    // ----- eventos -----
    const ROT = { CANCELAMENTOS: 'CANCELAMENTOS', INSTALACOES: 'INSTALAÇÕES', RETENCAO: 'RETENÇÃO', DESCONTO: 'DESCONTO', EQUIPAMENTOS: 'EQUIPAMENTOS', SPC: 'SPC' };
    const evt = (tab, f) => {
      let a = 0; const bad = [], out = [];
      for (const r of rows(tab)) {
        const d = ymd(r.data);
        if (!d) { bad.push({ lin: r.linha != null ? r.linha : r.linhaorigem, txt: r.datatexto != null && r.datatexto !== '' ? r.datatexto : (r.data == null || r.data === '' ? 'em branco' : String(r.data)) }); continue; }
        if (ym(d) < inicio) { a++; continue; }
        const x = f(r, d); if (x) out.push(x);
      }
      if (a) Q.push({ nivel: 'info', texto: `${a} registro(s) de ${ROT[tab]} anteriores a ${F.mes(inicio)} foram ignorados.` });
      if (bad.length) Q.push({ nivel: 'aviso', texto: `${ROT[tab]}: ${bad.length} linha(s) com data inválida ou em branco ficaram de fora (${bad.slice(0, 8).map((b) => `linha ${b.lin || '?'}: ${b.txt}`).join('; ')}${bad.length > 8 ? '; ...' : ''}). Corrija a data na planilha.` });
      return out;
    };
    const cli = (r) => mask(r.cliente);
    const permOf = (r, d) => { const a = ymd(r.ativacao); if (a) return (Date.parse(d) - Date.parse(a)) / 864e5 / 30.44; const p = num(r.permanenciameses); return p == null ? null : p; };
    const canc = evt('CANCELAMENTOS', (r, d) => ({ d, m: ym(d), id: idNum(r.id), perm: permOf(r, d), clv: num(r.clv), tipo: up(r.tipo), motivo: up(r.motivo) || 'NÃO INFORMADO', cidade: String(r.cidade || '').trim(), uf: String(r.uf || '').trim(), plano: up(r.plano), cvc: String(r.cvc || ''), status: up(r.status), valor: num(r.valor) || 0, cli: cli(r) }));
    const inst = evt('INSTALACOES', (r, d) => ({ d, m: ym(d), tipo: up(r.tipo), plano: up(r.plano), cli: cli(r) }));
    const ret = evt('RETENCAO', (r, d) => ({ d, m: ym(d), id: idNum(r.id), tipo: up(r.tipo), motivo: up(r.motivo) || 'NÃO INFORMADO' }));
    const desc = evt('DESCONTO', (r, d) => ({ d, m: ym(d), id: idNum(r.id), tipo: up(r.tipo), motivo: up(r.motivo) || 'NÃO INFORMADO', valor: num(r.valor) || 0, cli: cli(r) }));
    const mesesSemEquip = [];
    const equip = evt('EQUIPAMENTOS', (r, d) => (!r.motivo && (r.id == null || r.id === '') && !num(r.valor) ? (mesesSemEquip.push(ym(d)), null) : { d, m: ym(d), id: idNum(r.id), tipo: up(r.tipo), motivo: up(r.motivo) || 'NÃO INFORMADO', valor: num(r.valor), cli: cli(r) }));
    const spc = evt('SPC', (r, d) => ({ d, m: ym(d), tipo: up(r.tipo), valor: num(r.valor) || 0, sit: up(r.situacao), faixa: String(r.temporecuperacao || '').trim(), contingente: num(r.casacontingente) === 1, cancelado: num(r.casacancelamento) === 1, temFlag: r.casacontingente != null }));
    const just = {};
    for (const r of rows('JUSTIFICATIVAS')) { const c = idNum(r.codigo); if (c && r.justificativa) just[c] = String(r.justificativa); }

    // ----- avisos de qualidade gerados pelos scripts (aba AVISOS) -----
    const avisos = rows('AVISOS').map((r) => ({ aba: String(r.aba || ''), linha: r.linha, codigo: r.codigo, data: r.data, tipo: String(r.tipo || ''), msg: String(r.mensagem || '') }));
    const grpAv = new Map();
    for (const a of avisos) { const k = a.aba + '|' + a.tipo; if (!grpAv.has(k)) grpAv.set(k, { aba: a.aba, tipo: a.tipo, itens: [] }); grpAv.get(k).itens.push(a); }
    for (const g of grpAv.values()) {
      const det = g.itens.slice(0, 10).map((i) => `linha ${i.linha}${i.codigo ? ' (cód ' + i.codigo + ')' : ''}${i.data ? ', ' + i.data : ''}${i.msg ? ': ' + i.msg : ''}`).join('; ');
      Q.push({ nivel: 'aviso', texto: `${g.aba} - ${g.tipo}: ${g.itens.length} ocorrência(s) - ${det}${g.itens.length > 10 ? '; ...' : ''}.` });
    }
    if (mesesSemEquip.length) Q.push({ nivel: 'info', texto: `EQUIPAMENTOS: sem equipamento perdido em ${[...new Set(mesesSemEquip)].map(F.mes).join(', ')} (linha só com a data).` });

    // ----- cidades: um nome por cidade, com o estado mais frequente -----
    const cidBase = (c) => { const t = String(c || '').trim(); const m = t.match(/^(.*[a-zà-ú])(CE|RN|PB|PE|SP)$/); return m ? m[1] : t; };
    const cidK = (c) => norm(cidBase(c));
    const cidStat = new Map();
    for (const c of canc) { const k = cidK(c.cidade); if (!k) continue; const o = cidStat.get(k) || { nomes: {}, ufs: {} }; const nm = cidBase(c.cidade); o.nomes[nm] = (o.nomes[nm] || 0) + 1; if (c.uf) o.ufs[c.uf] = (o.ufs[c.uf] || 0) + 1; cidStat.set(k, o); }
    const top = (o) => Object.entries(o).sort((a, b) => b[1] - a[1])[0];
    const cidLabel = (cidade) => { const k = cidK(cidade); const o = cidStat.get(k); if (!k) return 'NÃO INFORMADA'; if (!o) return cidBase(cidade); const nome = top(o.nomes)[0], uf = Object.keys(o.ufs).length ? top(o.ufs)[0] : ''; return uf ? `${nome} - ${uf}` : nome; };

    // ----- clientes PJ por mês -----
    const pjc = new Map();
    const tagsOf = (cod) => { const t = []; if (grupoCods.has(cod)) t.push('Grupo Brisanet'); if (svaCods.has(cod)) t.push('SVA'); return t; };
    for (const p of pay) {
      if (p.tipo !== 'PJ') continue;
      let c = pjc.get(p.cod);
      if (!c) { c = { cod: p.cod, nome: p.cli || `Cliente ${p.cod}`, tags: tagsOf(p.cod), byM: {}, dias: {}, total: 0 }; pjc.set(p.cod, c); }
      c.byM[p.m] = (c.byM[p.m] || 0) + p.v; c.total += p.v;
      if (p.v > 0) { (c.dias[p.m] = c.dias[p.m] || []).push(+p.d.slice(8, 10)); if (!c.ultimoPag || p.d > c.ultimoPag) c.ultimoPag = p.d; }
    }
    for (const c of pjc.values()) { c.dia = {}; for (const m of Object.keys(c.dias)) c.dia[m] = avg(c.dias[m]); const ds = Object.values(c.dia); c.hab = ds.length ? avg(ds) : null; c.diaMin = ds.length ? Math.min(...ds) : null; c.diaMax = ds.length ? Math.max(...ds) : null; }
    const svaByM = {};
    for (const p of pay) if (svaCods.has(p.cod)) svaByM[p.m] = (svaByM[p.m] || 0) + p.v;

    // ----- PJ que pagam no fim do mês (crédito cai no mês seguinte) -----
    const fimMes = [];
    for (const p of pay) {
      if (p.tipo !== 'PJ' || p.v <= 0) continue;
      const e = nextBD(p.d, hol);
      if (ym(e) !== p.m) fimMes.push({ m: p.m, d: p.d, extrato: e, entra: ym(e), cod: p.cod, nome: p.cli, tags: tagsOf(p.cod), v: p.v });
    }

    // ----- contingentes (um episódio por cancelamento; cancelamentos a menos de 30 dias do anterior são o mesmo episódio) -----
    const contRows = canc.filter((c) => c.motivo === 'CONTINGENTE' && !isNaN(c.id)).sort((x, y) => (x.id - y.id) || (x.d < y.d ? -1 : x.d > y.d ? 1 : 0));
    const payByCod = new Map();
    for (const p of pay) { if (!payByCod.has(p.cod)) payByCod.set(p.cod, []); payByCod.get(p.cod).push(p); }
    const nAtraso = cfg.mensalidadesEmAtraso || 3;
    const dias = (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5;
    const epis = [];
    for (const c of contRows) {
      const ult = epis.length ? epis[epis.length - 1] : null;
      if (!ult || ult.id !== c.id || dias(ult.fim, c.d) > 30) epis.push({ id: c.id, tipo: c.tipo, cidade: c.cidade, plano: c.plano, nome: c.cli, d: c.d, fim: c.d, placas: 0, mens: 0 });
      const e = epis[epis.length - 1]; e.placas++; e.mens += c.valor; e.fim = c.d;
    }
    const cont = [];
    const nMeses = (a, b) => { const [y1, m1] = a.split('-').map(Number), [y2, m2] = b.split('-').map(Number); return (y2 * 12 + m2) - (y1 * 12 + m1); };
    epis.forEach((k, i) => {
      const prox = epis[i + 1] && epis[i + 1].id === k.id ? epis[i + 1].d : '9999-12-31';
      const ps = (payByCod.get(k.id) || []).filter((p) => p.v > 0);
      const antes = ps.filter((p) => p.d <= k.d), depois = ps.filter((p) => p.d > k.d && p.d < prox);
      const mCanc = ym(k.d);
      let stop, base, ultimo = null;
      if (antes.length) { const last = antes.reduce((a, b) => (a.d > b.d ? a : b)); stop = addM(last.m, 1); base = 'pagamento'; ultimo = last.d; }
      else { stop = addM(mCanc, -(nAtraso - 1)); base = ps.length ? 'estimado (só pagou depois)' : 'estimado (sem pagamento em 2026)'; }
      if (stop > mCanc) stop = mCanc;
      const mesesAtraso = nMeses(stop, mCanc) + 1;
      let stopSite = stop, antesInicio = false;
      if (stopSite < inicio) { stopSite = inicio; antesInicio = true; }
      const atraso = k.mens * mesesAtraso;
      const mesesPag = new Set(depois.map((p) => p.m)), recupBruto = sum(depois, (p) => p.v);
      const situacao = mesesPag.size >= 2 ? 'Reativou' : mesesPag.size === 1 ? 'Pagou a dívida' : 'Sem pagamento';
      const recup = situacao === 'Sem pagamento' ? 0 : Math.min(recupBruto, atraso);
      const reativouMes = situacao === 'Reativou' ? depois.reduce((a, b) => (a.d < b.d ? a : b)).m : null;
      cont.push({ ...k, mCanc, stop: stopSite, stopReal: stop, base, ultimo, antesInicio, mesesAtraso, atraso, situacao, recupBruto, recup, semRecup: atraso - recup, reativouMes, pagouDepois: depois.length > 0 });
    });
    cont.sort((a, b) => (a.d < b.d ? -1 : 1));

    // ----- inadimplentes R$ 0,00 -----
    const cancIds = new Set(canc.map((c) => c.id)), contIds = new Set(cont.map((c) => c.id));
    const zmap = new Map();
    for (const p of pay) {
      if (p.v !== 0) continue;
      let z = zmap.get(p.cod);
      if (!z) { z = { cod: p.cod, tipo: p.tipo, nome: p.cli || (p.tipo === 'PJ' ? `Cliente ${p.cod}` : 'PF'), n: 0, meses: new Set(), tags: tagsOf(p.cod) }; zmap.set(p.cod, z); }
      z.n++; z.meses.add(p.m);
    }
    const zeros = [...zmap.values()].map((z) => ({ ...z, meses: [...z.meses].sort(), cancelado: cancIds.has(z.cod), contingente: contIds.has(z.cod), just: just[z.cod] || '', soZero: !(payByCod.get(z.cod) || []).some((p) => p.v > 0) }));

    // ----- ritmo do mês (curva acumulada por dia) -----
    const byDayM = {};
    for (const p of pay) { (byDayM[p.m] = byDayM[p.m] || {}); const dd = +p.d.slice(8, 10); byDayM[p.m][dd] = (byDayM[p.m][dd] || 0) + p.v; }
    const payMonths = Object.keys(byDayM).sort();
    const lastPayM = payMonths[payMonths.length - 1];
    const maxDay = lastPayM ? Math.max(...Object.keys(byDayM[lastPayM]).map(Number)) : 0;
    const lastPartial = lastPayM ? maxDay < daysIn(lastPayM) - 3 : false;
    const completos = payMonths.filter((m) => !(m === lastPayM && lastPartial));
    const cumM = (m) => { const t = sum(Object.values(byDayM[m])); let acc = 0; const a = []; for (let d = 1; d <= 31; d++) { acc += byDayM[m][d] || 0; a.push(t ? acc / t : 0); } return a; };
    const curva = [];
    for (let d = 0; d < 31; d++) curva.push(avg(completos.map((m) => cumM(m)[d])));
    let projecao = null;
    if (lastPayM && lastPartial && completos.length) {
      const acum = sum(Object.entries(byDayM[lastPayM]).filter(([d]) => +d <= maxDay).map(([, v]) => v));
      const frac = curva[maxDay - 1];
      if (frac > 0.05) projecao = { m: lastPayM, ate: maxDay, acumulado: acum, fracao: frac, valor: acum / frac };
    }

    // ----- conferência detalhado x oficial -----
    const detByM = {}; for (const p of pay) detByM[p.m] = (detByM[p.m] || 0) + p.v;
    const conf = months.map((m) => ({ m, oficial: fin[m].arr, detalhado: detByM[m] || 0, dif: (detByM[m] || 0) - fin[m].arr }));

    return { hoje, ext, cfg, inicio, hol, months, fin, rec, ass, tick, pay, canc, inst, ret, desc, equip, spc, just, pjc, svaByM, fimMes, cont, zeros, payByCod, tagsOf,
      ritmo: { byDayM, curva, completos, lastPayM, lastPartial, maxDay, projecao }, conf, quality: Q, nAtraso, grupoCods, svaCods, cidLabel, avisos, mesesSemEquip, extratoUlt, vigente, parcial: vigente && vigente.parcial ? vigente.m : null, grupoMes, cob: analisaCobranca(raw.COBRANCA, Q, cfg) };
  }

  /* ---------------- projeção do mês (padrão: base + instalações − cancelamentos, misturada com o ritmo do mês) ----------------
     Grupo Brisanet (paga junto, no início do mês): o que já foi pago ÷ parcela que costuma estar paga naquele dia. As instalações da Brisanet
       (R$ 250,00 + R$ 79,90, pagas 2 meses depois) já estão dentro desse pagamento: não são somadas de novo.
     Resto (sem o Grupo): base = média do resto nos 2 meses fechados anteriores;
       + instalações PF/PJ cuja 1ª fatura (ticket da instalação + ticket da mensalidade) cai no mês: fatura gerada 10 dias antes do vencimento,
         paga no mês de (instalação + 10 dias) se o dia habitual de pagamento >= dia dessa data, senão no mês seguinte;
       − mensalidade dos cancelamentos (exceto contingentes, que já não pagavam; só de quem pagou nos 62 dias anteriores):
         o cancelado no mês anterior sai inteiro do mês, o do próprio mês sai na parte que ainda ia pagar.
     Mistura: resto = (1 − w) × (base + instalações − cancelamentos) + w × ritmo do resto, com w = (parcela do resto já arrecadada)³,
       então no início do mês vale a conta e no fim vale o que já entrou. Ritmo = acumulado ÷ parcela média do mês (mostrado ao lado). */
  function distDia(M) { // probabilidade de pagar até cada dia do mês, por tipo (DETALHADA, só pagamentos > 0 de meses fechados)
    const out = {};
    for (const tp of ['PF', 'PJ']) {
      const cnt = new Array(32).fill(0); let n = 0;
      for (const p of M.pay) if (p.tipo === tp && p.v > 0 && M.months.includes(p.m)) { cnt[+p.d.slice(8, 10)]++; n++; }
      const cum = new Array(32).fill(0); let a = 0; for (let d = 1; d <= 31; d++) { a += cnt[d]; cum[d] = n ? a / n : 0; }
      out[tp] = { n, cum }; // cum[d] = P(dia de pagamento <= d)
    }
    return out;
  }
  const tickerDe = (M, m) => { const ms = Object.keys(M.tick).filter((x) => x <= m).sort(); for (let i = ms.length - 1; i >= 0; i--) { const t = M.tick[ms[i]]; if (t && (t.instpf != null || t.menspf != null || t.instpj != null || t.menspj != null)) return t; } return {}; };
  const addDias = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
  const cumDia = (porDia, d) => { let a = 0; for (let k = 1; k <= d; k++) a += (porDia && porDia[k]) || 0; return a; };
  function projCtx(M) { // distribuição dos dias de pagamento e pagamentos do Grupo por dia (calculados uma vez por modelo)
    if (M._pctx) return M._pctx;
    const gset = new Set((M.cfg && M.cfg.grupoBrisanet) || []), G = {}, Gc = {};
    for (const p of M.pay) if (gset.has(p.cod) && p.v > 0) { const d = +p.d.slice(8, 10); (G[p.m] = G[p.m] || {})[d] = (G[p.m][d] || 0) + p.v; const c = ((Gc[p.cod] = Gc[p.cod] || {})[p.m] = Gc[p.cod][p.m] || {}); c[d] = (c[d] || 0) + p.v; }
    return (M._pctx = { DD: distDia(M), G, Gc, temGrupo: gset.size > 0 && Object.keys(G).length > 0 });
  }
  function efeitoInst(M, DD, m, dia) { // arrecadação esperada em m vinda da 1ª fatura das instalações PF e PJ conhecidas até (m, dia)
    const corte = `${m}-${String(dia).padStart(2, '0')}`, t = tickerDe(M, m); let v = 0;
    for (const i of M.inst) {
      if (i.d > corte || i.tipo === 'BRISANET') continue; // Brisanet já está no pagamento do Grupo
      const tp = i.tipo === 'PJ' ? 'PJ' : 'PF', val = tp === 'PJ' ? (t.instpj || 0) + (t.menspj || 0) : (t.instpf || 0) + (t.menspf || 0);
      const f = addDias(i.d, 10), mf = f.slice(0, 7), D = +f.slice(8, 10);
      if (mf === m) v += val * (1 - (DD[tp].cum[D - 1] || 0)); else if (addM(mf, 1) === m) v += val * (DD[tp].cum[D - 1] || 0);
    }
    return v;
  }
  function efeitoCanc(M, DD, m, dia) { // mensalidade que deixa de entrar em m por cancelamentos (sem contingentes, só de quem estava pagando)
    const corte = `${m}-${String(dia).padStart(2, '0')}`, ant = addM(m, -1); let v = 0;
    for (const c of M.canc) {
      if (c.motivo === 'CONTINGENTE' || !c.valor || c.d > corte) continue;
      const lim = addDias(c.d, -62); if (!(M.payByCod.get(c.id) || []).some((p) => p.v > 0 && p.d < c.d && p.d >= lim)) continue;
      const tp = c.tipo === 'PF' ? 'PF' : 'PJ', x = +c.d.slice(8, 10);
      if (c.m === ant) v += c.valor; else if (c.m === m) v += c.valor * (1 - (DD[tp].cum[x] || 0));
    }
    return v;
  }
  function projecaoMes(M, m, dia) {
    const e = M.ext && M.ext[m]; if (!e) return null;
    const { DD, G, Gc, temGrupo } = projCtx(M), comp = Object.keys(M.ext).filter((x) => x < m && M.ext[x].dias >= daysIn(x)).sort();
    if (comp.length < 1) return null;
    const ec = (x, d) => cumDia(M.ext[x].porDia, d), gc = (x, d) => cumDia(G[x], d), gt = (x) => cumDia(G[x], 31);
    const fr = avg(comp.map((x) => (M.ext[x].total ? ec(x, dia) / M.ext[x].total : 0)));
    if (!(fr > 0.05)) return null;
    const acum = ec(m, dia), ritmo = acum / fr, r = { m, dia, acum, fracao: fr, ritmo, padrao: null, pad: ritmo, metodo: 'ritmo' };
    const compG = temGrupo ? comp.filter((x) => gt(x) > 0 && M.ext[x].total - gt(x) > 0) : comp;
    if (!compG.length) return r;
    let gexp = 0, gm = 0, fng, ngm;
    if (temGrupo) {
      fng = avg(compG.map((x) => (ec(x, dia) - gc(x, dia)) / (M.ext[x].total - gt(x)))); gm = gc(m, dia); ngm = Math.max(0, acum - gm);
      // Grupo: cada empresa paga de uma vez. Se já pagou (>= metade do valor típico), vale o que foi pago; se ainda não pagou, vale o valor típico
      // (média dos 3 últimos meses) e, para a Brisanet, as instalações dela que caem no mês (R$ 250,00 + R$ 79,90, 2 meses depois, menos as que já eram do mês anterior).
      const codes = Object.keys(Gc), nB = (mm) => M.inst.filter((i) => i.tipo === 'BRISANET' && i.m === mm).length, brisDelta = nB(addM(m, -2)) * 329.9 - nB(addM(m, -3)) * 250;
      r.grupoAguardando = [];
      codes.forEach((c, k) => {
        const tot = (x) => cumDia(Gc[c][x], 31), hist = comp.filter((x) => Gc[c][x] && tot(x) > 0).slice(-3), typ = hist.length ? avg(hist.map(tot)) : 0, pago = cumDia(Gc[c][m], dia);
        if (!typ) { gexp += pago; return; }
        if (pago >= 0.5 * typ) gexp += pago; else { gexp += Math.max(0, hist.length && c === String((M.cfg.grupoBrisanet || [])[0]) ? typ + brisDelta : typ); r.grupoAguardando.push(c); }
      });
    } else { fng = fr; ngm = acum; }
    if (!(fng > 0.02)) return r;
    const base = avg(compG.slice(-2).map((x) => M.ext[x].total - (temGrupo ? gt(x) : 0)));
    const eI = efeitoInst(M, DD, m, dia), eC = efeitoCanc(M, DD, m, dia), w = Math.pow(Math.min(1, fng), 3), conta = base + eI - eC, restoRitmo = ngm / fng;
    r.padrao = gexp + (1 - w) * conta + w * restoRitmo; r.pad = r.padrao; r.metodo = 'padrao';
    Object.assign(r, { gExp: gexp, gAcum: gm, base, instalacoes: eI, cancelamentos: eC, peso: w, restoConta: conta, restoRitmo, fracaoResto: fng });
    return r;
  }
  /* teste retroativo: refaz a projeção de cada mês fechado em vários dias e compara com o realizado */
  function backtestProjecao(M, dias) {
    dias = dias || [8, 12, 16, 20, 24]; const out = [];
    for (const m of M.months) {
      const e = M.ext && M.ext[m]; if (!e || e.dias < daysIn(m)) continue;
      for (const d of dias) { const r = projecaoMes(M, m, d); if (r && r.padrao != null) out.push({ m, dia: d, real: e.total, ritmo: r.ritmo, padrao: r.padrao, eR: (r.ritmo - e.total) / e.total, eP: (r.padrao - e.total) / e.total }); }
    }
    if (!out.length) return null;
    const mape = (k) => avg(out.map((x) => Math.abs(x[k]))), por = dias.map((d) => { const o = out.filter((x) => x.dia === d); return { dia: d, n: o.length, ritmo: o.length ? avg(o.map((x) => Math.abs(x.eR))) : null, padrao: o.length ? avg(o.map((x) => Math.abs(x.eP))) : null }; });
    return { linhas: out, meses: [...new Set(out.map((x) => x.m))], mapeRitmo: mape('eR'), mapePadrao: mape('eP'), vies: { ritmo: avg(out.map((x) => x.eR)), padrao: avg(out.map((x) => x.eP)) }, por };
  }
  /* projeção do mês INTEIRO: refaz a projeção todo dia, do dia 8 ao último dia com dados (mês fechado: até o penúltimo), e resume em média, mínimo e máximo */
  function projecaoMesInteiro(M, m) {
    const e = M.ext && M.ext[m]; if (!e) return null;
    const ultimo = e.dias >= daysIn(m) ? daysIn(m) - 1 : Math.max(...Object.keys(e.porDia).map(Number)), vals = [];
    for (let d = 8; d <= ultimo; d++) { const q = projecaoMes(M, m, d); if (q) vals.push(q.pad); }
    return vals.length ? { m, n: vals.length, media: avg(vals), min: Math.min(...vals), max: Math.max(...vals), de: 8, ate: ultimo } : null;
  }
  /* trajetória acumulada projetada: do dia atual até o fim do mês, seguindo a curva média de entrada; termina no valor projetado */
  function trajetoria(v, total) {
    if (!v || !v.curva || total == null) return [];
    const c0 = v.curva[v.dia - 1], c1 = v.curva[v.diasMes - 1], out = [];
    for (let d = v.dia; d <= v.diasMes; d++) out.push({ d, v: v.arr + (total - v.arr) * (c1 > c0 ? (v.curva[d - 1] - c0) / (c1 - c0) : 1) });
    return out;
  }

  /* ---------------- análises de PJ por mês escolhido (inclui o mês em andamento) ---------------- */
  function pjPorMes(M, m) {
    const atipicos = [], mudaDia = [];
    for (const c of M.pjc.values()) {
      const v = c.byM[m];
      if (v > 0) { // pagamento acima de 1,5× a média do próprio cliente nos outros meses fechados
        const outros = Object.entries(c.byM).filter(([k, x]) => x > 0 && k !== m && k !== M.parcial).map(([, x]) => x);
        if (outros.length >= 2) { const mm = avg(outros); if (v > mm * 1.5 && v - mm > 500) atipicos.push({ cod: c.cod, nome: c.nome, tags: c.tags, m, valor: v, media: mm, excesso: v - mm }); }
      }
      if (c.dia[m] != null) { // dia em que pagou x dia habitual (média dos outros meses fechados)
        const outros = Object.keys(c.dia).filter((x) => x !== m && x !== M.parcial).map((x) => c.dia[x]);
        if (outros.length >= 2) { const hab = avg(outros), dif = c.dia[m] - hab; if (Math.abs(dif) >= 7) mudaDia.push({ cod: c.cod, nome: c.nome, tags: c.tags, m, hab, dia: c.dia[m], dif, valor: c.byM[m] || 0 }); }
      }
    }
    atipicos.sort((a, b) => b.excesso - a.excesso); mudaDia.sort((a, b) => b.valor - a.valor);
    const fimMes = M.fimMes.filter((x) => x.m === m).sort((a, b) => b.v - a.v);
    return { m, atipicos, mudaDia, fimMes, fimMesTotal: sum(fimMes, (x) => x.v), fimMesClientes: new Set(fimMes.map((x) => x.cod)).size };
  }
  /* meses com pagamento, do mais antigo ao mais novo (inclui o mês em andamento) */
  const mesesComPagamento = (M) => [...new Set(M.pay.map((p) => p.m))].sort();

  /* ---------------- pagamentos de R$ 0,00: quem entrou e quem saiu em relação ao mês anterior ---------------- */
  function zerosDiff(M, m) {
    const set = (mm) => new Set(M.pay.filter((p) => p.m === mm && p.v === 0).map((p) => p.cod));
    const ant = addM(m, -1), atual = set(m), antes = set(ant), info = new Map(M.zeros.map((z) => [z.cod, z]));
    const row = (cod, mes) => { const z = info.get(cod) || {}; return { cod, nome: z.nome || `Cliente ${cod}`, tipo: z.tipo || '', tags: z.tags || [], n: M.pay.filter((p) => p.cod === cod && p.m === mes && p.v === 0).length, cancelado: !!z.cancelado, contingente: !!z.contingente, just: z.just || '', soZero: !!z.soZero }; };
    return { m, ant, temAnterior: antes.size > 0 || mesesComPagamento(M).includes(ant), total: atual.size, totalAnt: antes.size,
      novos: [...atual].filter((c) => !antes.has(c)).map((c) => row(c, m)), saiu: [...antes].filter((c) => !atual.has(c)).map((c) => row(c, ant)), parcial: M.parcial === m };
  }

  /* ---------------- pico de cancelamentos: qual cliente (ou qual padrão) explica um mês muito acima do normal ---------------- */
  function picoCancelamentos(M, A) {
    const por = {}; for (const c of M.canc) por[c.m] = (por[c.m] || 0) + 1;
    const out = [], meses = Object.keys(por);
    for (const m of A.ms) {
      const outros = meses.filter((x) => x !== m).map((x) => por[x]), media = avg(outros), n = por[m] || 0;
      if (media == null || !(n >= 2 * media && n - media >= 50)) continue;
      const L = M.canc.filter((c) => c.m === m), ag = (key, lab) => { const o = new Map(); for (const c of L) { const k = key(c); o.set(k, (o.get(k) || 0) + 1); } return [...o].map(([k, q]) => ({ k: lab ? lab(k) : k, n: q, pct: q / L.length })).sort((a, b) => b.n - a.n); };
      const cli = new Map(); for (const c of L) { const x = cli.get(c.id) || { cod: c.id, nome: c.cli || `Cliente ${c.id}`, tipo: c.tipo, n: 0, motivos: new Map(), planos: new Map() }; x.n++; x.motivos.set(c.motivo, (x.motivos.get(c.motivo) || 0) + 1); x.planos.set(c.plano, (x.planos.get(c.plano) || 0) + 1); cli.set(c.id, x); }
      const top = [...cli.values()].sort((a, b) => b.n - a.n).slice(0, 5).map((x) => ({ cod: x.cod, nome: x.nome, tipo: x.tipo, n: x.n, pct: x.n / L.length, motivo: [...x.motivos].sort((a, b) => b[1] - a[1])[0][0], plano: [...x.planos].sort((a, b) => b[1] - a[1])[0][0] }));
      out.push({ m, n, media, mult: n / media, clientes: cli.size, top, top1: top[0].pct, top3: sum(top.slice(0, 3), (t) => t.pct), concentrado: top[0].pct >= 0.3,
        motivos: ag((c) => c.motivo).slice(0, 3), planos: ag((c) => c.plano || 'NÃO INFORMADO').slice(0, 3), cidades: ag((c) => c.cidade, (k) => M.cidLabel(k)).slice(0, 3), tipos: ag((c) => c.tipo) });
    }
    return out;
  }

  /* mês em andamento contra o período escolhido (base = média mensal do período; atual = o que já entrou no mês vigente) */
  function livePJ(M, baseMs) {
    const mv = M.parcial, n = baseMs.length, dia = M.vigente.dia, out = { m: mv, n, dia, parou: [], novo: [], mais: [], menos: [], igual: 0 };
    for (const c of M.pjc.values()) {
      const b = sum(baseMs, (m) => c.byM[m] || 0) / n, a = c.byM[mv] || 0;
      if (b <= 0 && a <= 0) continue;
      const row = { cod: c.cod, nome: c.nome, tags: c.tags, hab: c.hab, diaMin: c.diaMin, diaMax: c.diaMax, ultimo: c.ultimoPag, base: b, atual: a, delta: a - b };
      if (b > 0 && a <= 0) { row.atraso = c.hab != null && Math.round(c.hab) < dia; row.diasAtraso = row.atraso ? dia - Math.round(c.hab) : 0; row.foraJanela = c.diaMax != null && c.diaMax < dia; out.parou.push(row); }
      else if (b <= 0 && a > 0) out.novo.push(row); else if (a > b) out.mais.push(row); else if (a < b) out.menos.push(row); else out.igual++;
    }
    out.parou.sort((x, y) => (y.atraso ? 1 : 0) - (x.atraso ? 1 : 0) || x.delta - y.delta); out.novo.sort((x, y) => y.delta - x.delta); out.mais.sort((x, y) => y.delta - x.delta); out.menos.sort((x, y) => x.delta - y.delta);
    out.atrasados = out.parou.filter((r) => r.atraso);
    return out;
  }

  /* ---------------- análise de um período ---------------- */
  function bridgePJ(M, baseMs, atualMs) {
    const out = { parou: [], novo: [], mais: [], menos: [], igual: 0 };
    let tb = 0, ta = 0;
    for (const c of M.pjc.values()) {
      const b = sum(baseMs, (m) => c.byM[m] || 0), a = sum(atualMs, (m) => c.byM[m] || 0);
      tb += b; ta += a;
      if (b <= 0 && a <= 0) continue;
      const row = { cod: c.cod, nome: c.nome, tags: c.tags, hab: c.hab, diaMin: c.diaMin, diaMax: c.diaMax, ultimo: c.ultimoPag, base: b, atual: a, delta: a - b };
      if (b > 0 && a <= 0) {
        // meses seguintes: os fechados e também o mês em andamento (o cliente pode já ter pago nele)
        const lastA = atualMs[atualMs.length - 1], todos = M.parcial ? M.months.concat([M.parcial]) : M.months, later = todos.filter((m) => m > lastA), v = later.find((m) => (c.byM[m] || 0) > 0), fim = todos[todos.length - 1], emAnd = M.parcial && fim === M.parcial;
        row.voltouEm = v || null; row.pagoNaVolta = v ? (c.byM[v] || 0) : 0; row.voltouAndamento = !!(v && M.parcial === v);
        row.sit = !later.length ? 'Sem pagamento no último mês (pode pagar depois)' : v ? 'Voltou a pagar em ' + F.mes(v) + (M.parcial === v ? ' (mês em andamento)' : '') : emAnd ? `Sem pagamento até agora em ${F.mes(fim)} (mês em andamento, pode pagar depois)` : 'Não voltou até ' + F.mes(fim);
      }
      if (b > 0 && a <= 0) out.parou.push(row); else if (b <= 0 && a > 0) out.novo.push(row); else if (a > b) out.mais.push(row); else if (a < b) out.menos.push(row); else out.igual++;
    }
    const desc = (x, y) => y.delta - x.delta, asc = (x, y) => x.delta - y.delta;
    out.parou.sort(asc); out.novo.sort(desc); out.mais.sort(desc); out.menos.sort(asc);
    out.parouVoltaram = out.parou.filter((r) => r.voltouEm); out.parouAguardando = out.parou.filter((r) => !r.voltouEm && r.sit && r.sit.startsWith('Sem pagamento')); out.parouDeVez = out.parou.filter((r) => !r.voltouEm && !(r.sit && r.sit.startsWith('Sem pagamento')));
    out.total = { base: tb, atual: ta, delta: ta - tb, parou: sum(out.parou, (x) => x.delta), novo: sum(out.novo, (x) => x.delta), mais: sum(out.mais, (x) => x.delta), menos: sum(out.menos, (x) => x.delta) };
    return out;
  }

  function analyze(M, de, ate) {
    const ms = M.months.filter((m) => m >= de && m <= ate);
    const n = ms.length;
    const A = { ms, n, de: ms[0], ate: ms[n - 1] };
    const i0 = M.months.indexOf(ms[0]);
    let cmp = null;
    if (i0 - n >= 0) { const base = M.months.slice(i0 - n, i0); cmp = { tipo: 'periodo', atual: ms, base, rotulo: `${F.per(base)}`, curto: 'período anterior' }; }
    else if (n >= 2) cmp = { tipo: 'mes', atual: [ms[n - 1]], base: [ms[n - 2]], rotulo: `${F.mes(ms[n - 2])}`, curto: 'mês anterior', aviso: `Não há período anterior de ${n} meses antes de ${F.mes(ms[0])}; a comparação é do último mês (${F.mes(ms[n - 1])}) contra ${F.mes(ms[n - 2])}.` };
    A.cmp = cmp;

    const S = (arr, f) => sum(arr, (m) => (M.fin[m] && M.fin[m][f]) || 0);
    const kp = (arr) => {
      const k = { fat: S(arr, 'fat'), arr: S(arr, 'arr'), inadIni: S(arr, 'inadInicial'), recup: S(arr, 'recuperado'), inadAb: S(arr, 'inadAberto'), pf: S(arr, 'pf'), pj: S(arr, 'pj'), outrosPj: S(arr, 'outrosPj'), grupo: S(arr, 'grupo'), brisanet: S(arr, 'brisanet'), sl: S(arr, 'sl'), j4: S(arr, 'j4'), boleto: S(arr, 'boleto'), cartao: S(arr, 'cartao'), sva: sum(arr, (m) => M.svaByM[m] || 0) };
      k.media = k.arr / arr.length; k.efic = div(k.arr, k.fat); k.inadIniPct = div(k.inadIni, k.fat); k.recupPct = div(k.recup, k.inadIni); k.inadAbPct = div(k.inadAb, k.fat);
      k.pfPct = div(k.pf, k.arr); k.pjPct = div(k.pj, k.arr); k.grupoPct = div(k.grupo, k.arr); k.grupoPctPj = div(k.grupo, k.pj); k.svaPct = div(k.sva, k.arr); k.pfSobrePj = div(k.pf, k.pj);
      const last = arr[arr.length - 1];
      k.ativos = M.ass[last] ? M.ass[last].ativo : null;
      k.cancel = sum(M.canc.filter((c) => arr.includes(c.m)), (c) => 1);
      k.cancelMens = sum(M.canc.filter((c) => arr.includes(c.m)), (c) => c.valor);
      k.inst = M.inst.filter((c) => arr.includes(c.m)).length;
      k.ret = M.ret.filter((c) => arr.includes(c.m)).length;
      const ch = arr.map((m) => M.ass[m] && M.ass[m].churn).filter((x) => x != null); k.churn = avg(ch);
      return k;
    };
    A.k = kp(ms);
    A.kb = cmp ? kp(cmp.base) : null;
    A.ka = cmp ? kp(cmp.atual) : A.k;

    // série mensal
    let acc = 0;
    const mkRow = (m, f, acc) => {
      const cs = M.canc.filter((c) => c.m === m), is = M.inst.filter((c) => c.m === m);
      const by = (arr, t) => arr.filter((x) => x.tipo === t).length;
      const pagantesPF = new Set(M.pay.filter((p) => p.m === m && p.tipo === 'PF' && p.v > 0).map((p) => p.cod)).size;
      const pgPF = M.pay.filter((p) => p.m === m && p.tipo === 'PF' && p.v > 0);
      const zeros = M.pay.filter((p) => p.m === m && p.v === 0).length;
      const ds = M.desc.filter((x) => x.m === m), eq = M.equip.filter((x) => x.m === m);
      const sp = M.spc.filter((x) => x.m === m);
      return {
        m, fat: f.fat, arr: f.arr, acum: acc, inadIni: f.inadInicial, recup: f.recuperado, inadAb: f.inadAberto, efic: div(f.arr, f.fat), inadIniPct: div(f.inadInicial, f.fat), inadAbPct: div(f.inadAberto, f.fat),
        pf: f.pf, pj: f.pj, outrosPj: f.outrosPj, grupo: f.grupo, brisanet: f.brisanet, sl: f.sl, j4: f.j4, boleto: f.boleto, cartao: f.cartao, inadPf: f.inadPf, inadPj: f.inadPj,
        pfPct: div(f.pf, f.arr), pjPct: div(f.pj, f.arr), grupoPct: div(f.grupo, f.arr), grupoPctPj: div(f.grupo, f.pj), outrosPjPct: div(f.outrosPj, f.arr), sva: M.svaByM[m] || 0, svaPct: div(M.svaByM[m] || 0, f.arr), pfSobrePj: div(f.pf, f.pj),
        ativo: M.ass[m] ? M.ass[m].ativo : null, churn: M.ass[m] ? M.ass[m].churn : null, churnPf: M.ass[m] ? M.ass[m].churnPf : null, churnPj: M.ass[m] ? M.ass[m].churnPj : null,
        mensalidade: M.rec[m] ? M.rec[m].mensalidade : null, instalacao: M.rec[m] ? M.rec[m].instalacao : null, ticketMensPj: M.tick[m] ? M.tick[m].menspj : null, ticketMensPf: M.tick[m] ? M.tick[m].menspf : null, ticketInstPj: M.tick[m] ? M.tick[m].instpj : null, ticketInstPf: M.tick[m] ? M.tick[m].instpf : null,
        cancel: cs.length, cancelPf: by(cs, 'PF'), cancelPj: by(cs, 'PJ'), cancelBris: by(cs, 'BRISANET'), cancelMens: sum(cs, (c) => c.valor),
        inst: is.length, instPf: by(is, 'PF'), instPj: by(is, 'PJ'), instBris: by(is, 'BRISANET'),
        saldo: is.length - cs.length, ret: M.ret.filter((x) => x.m === m).length,
        pagantesPF, pagamentosPF: pgPF.length, ticketPagPF: pgPF.length ? sum(pgPF, (p) => p.v) / pgPF.length : null, zeros,
        desc: sum(ds, (d) => d.valor), descN: ds.length, equip: sum(eq, (e) => e.valor || 0), equipN: eq.length,
        spcInc: sum(sp.filter((x) => x.sit.startsWith('INCL')), (x) => x.valor), spcIncN: sp.filter((x) => x.sit.startsWith('INCL')).length,
        spcExc: sum(sp.filter((x) => x.sit.startsWith('EXCL')), (x) => x.valor), spcExcN: sp.filter((x) => x.sit.startsWith('EXCL')).length,
      };
    };
    A.serie = ms.map((m) => { const f = M.fin[m]; acc += f.arr; return mkRow(m, f, acc); });
    // mês em andamento: mesmos campos, só o que já existe (arrecadação do extrato, cancelamentos, instalações, descontos...); o resto fica em branco
    const vg = M.vigente, gm = vg && M.grupoMes[vg.m] ? M.grupoMes[vg.m] : {};
    const fr = (vg && vg.finRow) || {};
    const pgD = (tp) => (vg ? sum(M.pay.filter((p) => p.m === vg.m && p.tipo === tp && p.v > 0), (p) => p.v) : null), pfD = pgD('PF'), pjD = pgD('PJ');
    const fimPeriodo = ms.length && ms[ms.length - 1] === M.months[M.months.length - 1];
    A.parcial = vg && vg.parcial && fimPeriodo ? { ...mkRow(vg.m, { fat: vg.fat, arr: vg.arr, inadInicial: fr.inadInicial == null ? null : fr.inadInicial, recuperado: fr.recuperado == null ? null : fr.recuperado, inadAberto: fr.inadAberto == null ? null : fr.inadAberto, pf: pfD, pj: pjD, outrosPj: gm.grupo != null && pjD != null ? Math.max(0, pjD - gm.grupo) : null, grupo: gm.grupo == null ? null : gm.grupo, brisanet: gm.brisanet == null ? null : gm.brisanet, sl: gm.sl == null ? null : gm.sl, j4: gm.j4 == null ? null : gm.j4, boleto: vg.boleto, cartao: vg.cartao, inadPf: fr.inadPf == null ? null : fr.inadPf, inadPj: fr.inadPj == null ? null : fr.inadPj }, null), _parcial: true } : null;
    const msT = ms.concat(A.parcial ? [A.parcial.m] : []);
    // mês em andamento sem nenhum lançamento (zero) é tratado como "ainda não lançado", para não aparecer como se fosse zero real
    if (A.parcial) for (const k of ['desc', 'descN', 'equip', 'equipN', 'cancel', 'cancelPf', 'cancelPj', 'cancelBris', 'cancelMens', 'inst', 'instPf', 'instPj', 'instBris', 'saldo', 'ret', 'spcInc', 'spcIncN', 'spcExc', 'spcExcN']) if (A.parcial[k] === 0) A.parcial[k] = null;
    A.serieT = A.serie.concat(A.parcial ? [A.parcial] : []); // meses fechados + mês em andamento (gráficos e tabelas vão até o mês vigente)
    const dUteis = (m) => { let n = 0; for (let d = 1; d <= daysIn(m); d++) { const iso = `${m}-${String(d).padStart(2, '0')}`, w = wd(iso); if (w !== 0 && w !== 6 && !M.hol.has(iso)) n++; } return n; };
    A.serie.forEach((s, i) => { s.diasUteis = dUteis(s.m); s.arrDiaUtil = s.arr / s.diasUteis; s.varDiaUtil = i > 0 ? div(s.arrDiaUtil - A.serie[i - 1].arrDiaUtil, A.serie[i - 1].arrDiaUtil) : null; });
    A.trimestres = [];
    const triKey = (m) => `${m.slice(0, 4)}-${Math.floor((+m.slice(5) - 1) / 3)}`; // ano + trimestre (não mistura anos)
    for (const key of [...new Set(M.months.map(triKey))].sort()) {
      const qm = M.months.filter((m) => triKey(m) === key);
      const q = +key.slice(5), ano = key.slice(2, 4);
      const k = kp(qm); A.trimestres.push({ q: `${q + 1}º tri/${ano}`, meses: qm.length, arr: k.arr, media: k.media, fat: k.fat, efic: k.efic, grupoPct: k.grupoPct, pfPct: k.pfPct });
    }

    // ponte por segmento
    A.segmentos = [{ k: 'pf', label: 'Pessoa física' }, { k: 'outrosPj', label: 'PJ demais' }, { k: 'grupo', label: 'Grupo Brisanet' }].map((s) => ({ ...s, atual: S(cmp ? cmp.atual : ms, s.k), base: cmp ? S(cmp.base, s.k) : null }));
    A.segmentos.forEach((s) => { s.delta = s.base == null ? null : s.atual - s.base; });
    A.brisanetDet = ['brisanet', 'sl', 'j4'].map((k, i) => ({ k, label: ['Brisanet', 'S&L Locadora', '4J Telecom'][i], atual: S(cmp ? cmp.atual : ms, k), base: cmp ? S(cmp.base, k) : null }));

    // PJ: ponte, mês a mês
    A.pjBridge = cmp ? bridgePJ(M, cmp.base, cmp.atual) : null;
    A.pjLive = M.parcial && M.vigente ? livePJ(M, ms) : null;
    A.pjTrans = [];
    for (let i = 0; i < ms.length - 1; i++) { const b = bridgePJ(M, [ms[i]], [ms[i + 1]]); A.pjTrans.push({ de: ms[i], para: ms[i + 1], b }); }
    if (A.parcial && ms.length) A.pjTrans.push({ de: ms[ms.length - 1], para: A.parcial.m, parcial: true, b: bridgePJ(M, [ms[ms.length - 1]], [A.parcial.m]) });
    if (M.months.indexOf(ms[0]) > 0 && ms.length) { const prev = M.months[M.months.indexOf(ms[0]) - 1]; A.pjTrans.unshift({ de: prev, para: ms[0], b: bridgePJ(M, [prev], [ms[0]]) }); }
    // PJ: pagamentos fora do padrão (acima da média do próprio cliente)
    A.atipicos = [];
    for (const c of M.pjc.values()) {
      const ps = Object.entries(c.byM).filter(([, v]) => v > 0);
      if (ps.length < 3) continue;
      for (const [m, v] of ps) {
        if (!ms.includes(m)) continue;
        const outros = ps.filter(([mm]) => mm !== m).map(([, x]) => x), mm = avg(outros);
        if (v > mm * 1.5 && v - mm > 500) A.atipicos.push({ cod: c.cod, nome: c.nome, tags: c.tags, m, valor: v, media: mm, excesso: v - mm });
      }
    }
    A.atipicos.sort((a, b) => b.excesso - a.excesso);
    // PJ: mudança no dia habitual de pagamento
    A.mudaDia = [];
    for (const c of M.pjc.values()) {
      const meses = Object.keys(c.dia); if (meses.length < 3) continue;
      for (const m of ms) {
        if (c.dia[m] == null) continue;
        const hab = avg(meses.filter((x) => x !== m).map((x) => c.dia[x])), dif = c.dia[m] - hab;
        if (Math.abs(dif) >= 7) A.mudaDia.push({ cod: c.cod, nome: c.nome, tags: c.tags, m, hab, dia: c.dia[m], dif, valor: c.byM[m] || 0 });
      }
    }
    A.mudaDia.sort((a, b) => b.valor - a.valor);
    // PJ de fim de mês
    A.fimMes = M.fimMes.filter((x) => msT.includes(x.m));
    const fmByM = {}; for (const x of A.fimMes) { const o = (fmByM[x.m] = fmByM[x.m] || { m: x.m, entra: x.entra, v: 0, clientes: new Set() }); o.v += x.v; o.clientes.add(x.cod); }
    A.fimMesResumo = msT.map((m) => fmByM[m] ? { m, entra: fmByM[m].entra, v: fmByM[m].v, clientes: fmByM[m].clientes.size } : { m, entra: addM(m, 1), v: 0, clientes: 0 });
    // top clientes PJ
    const totalArr = A.k.arr;
    A.top = [...M.pjc.values()].map((c) => ({ cod: c.cod, nome: c.nome, tags: c.tags, v: sum(ms, (m) => c.byM[m] || 0), meses: ms.filter((m) => (c.byM[m] || 0) > 0).length })).filter((c) => c.v > 0).sort((a, b) => b.v - a.v);
    A.top.forEach((c) => { c.pct = div(c.v, totalArr); });
    A.nPjPagantes = A.top.length;
    A.top3 = sum(A.top.slice(0, 3), (c) => c.v) / totalArr; A.top10 = sum(A.top.slice(0, 10), (c) => c.v) / totalArr;

    // PF
    A.pf = { pagantes: avg(A.serie.map((s) => s.pagantesPF)), ticketPag: avg(A.serie.map((s) => s.ticketPagPF)), primeiro: A.serie[0], ultimo: A.serie[n - 1] };

    // cancelamentos: motivos, planos, cidades, clientes
    const inP = (arr, c) => arr.includes(c.m);
    const grp = (rows, keyf, mval) => { const o = new Map(); for (const r of rows) { const k = keyf(r); const x = o.get(k) || { k, n: 0, v: 0 }; x.n++; x.v += mval ? mval(r) : 0; o.set(k, x); } return [...o.values()].sort((a, b) => b.n - a.n || b.v - a.v); };
    const cA = M.canc.filter((c) => inP(ms, c)), cB = cmp && cmp.tipo === 'periodo' ? M.canc.filter((c) => inP(cmp.base, c)) : [];
    A.motivos = grp(cA, (c) => c.motivo, (c) => c.valor).map((x) => ({ ...x, nBase: cmp && cmp.tipo === 'periodo' ? cB.filter((c) => c.motivo === x.k).length : null }));
    A.planos = grp(cA, (c) => c.plano || 'NÃO INFORMADO', (c) => c.valor);
    A.cidades = grp(cA, (c) => M.cidLabel(c.cidade), (c) => c.valor);
    const grpId = (rows) => { const o = new Map(); for (const r of rows) { const x = o.get(r.id) || { k: r.id, nome: r.cli || `Cliente ${r.id}`, n: 0, v: 0 }; x.n++; x.v += r.valor || 0; o.set(r.id, x); } return [...o.values()]; };
    A.cancClientes = grpId(cA.filter((c) => c.tipo !== 'PF')).filter((x) => x.n >= 5).sort((a, b) => b.n - a.n);
    A.cancTotal = cA.length;
    A.prev = n >= 2 ? A.serie[n - 2] : null;
    A.picoCanc = picoCancelamentos(M, A);
    A.retMotivos = grp(M.ret.filter((r) => inP(ms, r)), (r) => r.motivo);
    // instalações por plano
    A.instPlanos = grp(M.inst.filter((r) => inP(ms, r)), (r) => r.plano || 'NÃO INFORMADO', (r) => r.mens);

    // contingentes por episódio: período de inadimplência até o cancelamento, e o que aconteceu depois
    const contAll = M.cont;
    const L = {}, Cm = {}; let cum = 0;
    for (const m of M.months.concat(M.parcial ? [M.parcial] : [])) { L[m] = sum(contAll.filter((c) => c.stop <= m && m <= c.mCanc), (c) => c.mens); cum += L[m]; Cm[m] = cum; }
    A.contSerie = msT.map((m) => {
      const novos = contAll.filter((c) => c.mCanc === m), reat = novos.filter((c) => c.situacao === 'Reativou');
      return { m, episodios: novos.length, clientes: new Set(novos.map((c) => c.id)).size, placas: sum(novos, (c) => c.placas), mens: sum(novos, (c) => c.mens), atraso: sum(novos, (c) => c.atraso), recup: sum(novos, (c) => c.recup), semRecup: sum(novos, (c) => c.semRecup), reativaram: reat.length, reativMens: sum(reat, (c) => c.mens), naoEntrou: L[m], acumulado: Cm[m], emAtraso: contAll.filter((c) => c.stop <= m && m <= c.mCanc).length, estoque: M.ass[m] ? M.ass[m].contingente : null };
    });
    A.serieT.forEach((s2, i) => { s2.contEstoque = A.contSerie[i].estoque; s2.contEmAtraso = A.contSerie[i].emAtraso; s2.contNaoEntrou = A.contSerie[i].naoEntrou; });
    const cp = contAll.filter((c) => ms.includes(c.mCanc)), sit = (x) => cp.filter((c) => c.situacao === x);
    const lastS = A.contSerie[ms.length - 1];
    A.cont = {
      episodios: cp.length, clientes: new Set(cp.map((c) => c.id)).size, placas: sum(cp, (c) => c.placas), mens: sum(cp, (c) => c.mens), atraso: sum(cp, (c) => c.atraso), recup: sum(cp, (c) => c.recup), semRecup: sum(cp, (c) => c.semRecup),
      nPagou: sit('Pagou a dívida').length, nReativou: sit('Reativou').length, nSem: sit('Sem pagamento').length,
      dividaPagou: sum(sit('Pagou a dívida'), (c) => c.atraso), dividaReativou: sum(sit('Reativou'), (c) => c.atraso), dividaSem: sum(sit('Sem pagamento'), (c) => c.atraso),
      recupPagou: sum(sit('Pagou a dívida'), (c) => c.recup), recupReativou: sum(sit('Reativou'), (c) => c.recup), reativMens: sum(sit('Reativou'), (c) => c.mens),
      naoEntrouPeriodo: sum(A.contSerie.slice(0, ms.length), (x) => x.naoEntrou), naoEntrouUltimo: lastS.naoEntrou, emAtrasoUltimo: lastS.emAtraso, estoqueFim: lastS.estoque,
      deRegistro: cp.filter((c) => c.base === 'pagamento').length, estimado: cp.filter((c) => c.base !== 'pagamento').length, semPag: cp.filter((c) => c.base === 'estimado (sem pagamento em 2026)').length,
      antesInicio: cp.filter((c) => c.antesInicio).length, mediaMesesAtraso: avg(cp.map((c) => c.mesesAtraso)),
      mediaMesesDesdeUltimo: avg(cp.filter((c) => c.ultimo).map((c) => (Date.parse(c.d) - Date.parse(c.ultimo)) / 864e5 / 30.4)),
      cidades: grp(cp, (c) => M.cidLabel(c.cidade), () => 0).map((x) => ({ ...x, v: sum(cp.filter((c) => M.cidLabel(c.cidade) === x.k), (c) => c.mens) })).slice(0, 10),
      planos: grp(cp, (c) => c.plano || 'NÃO INFORMADO', () => 0).map((x) => { const r = cp.filter((c) => (c.plano || 'NÃO INFORMADO') === x.k), pp = r.map((c) => (c.placas ? c.mens / c.placas : 0)); return { ...x, v: sum(r, (c) => c.mens), placas: sum(r, (c) => c.placas), mn: Math.min(...pp), mx: Math.max(...pp) }; }),
      tipos: grp(cp, (c) => c.tipo, () => 0),
    };
    A.contLista = cp.slice().sort((a, b) => b.semRecup - a.semRecup).slice(0, 25);

    // permanência (meses entre ativação e cancelamento) e CLV (quanto o cliente pagou enquanto esteve na base)
    const comPerm = cA.filter((c) => c.perm != null && isFinite(c.perm));
    const isCont = (c) => c.motivo === 'CONTINGENTE';
    const resumoPerm = (rows) => ({ n: rows.length, perm: avg(rows.map((c) => c.perm)), clvMedio: avg(rows.filter((c) => c.clv != null).map((c) => c.clv)), clvTotal: sum(rows.filter((c) => c.clv != null), (c) => c.clv), mens: avg(rows.map((c) => c.valor)) });
    const faixas = [['até 6 meses', 0, 6], ['7 a 12 meses', 6, 12], ['13 a 24 meses', 12, 24], ['25 a 36 meses', 24, 36], ['37 a 60 meses', 36, 60], ['mais de 60 meses', 60, 1e9]];
    A.perm = {
      cont: resumoPerm(comPerm.filter(isCont)), demais: resumoPerm(comPerm.filter((c) => !isCont(c))), todos: resumoPerm(comPerm), semDado: cA.length - comPerm.length,
      faixas: faixas.map(([nome, lo, hi]) => { const f = (rows) => rows.filter((c) => c.perm > lo && c.perm <= hi || (lo === 0 && c.perm === 0)).length; const c1 = comPerm.filter(isCont), c2 = comPerm.filter((c) => !isCont(c)); return { faixa: nome, cont: f(c1), demais: f(c2), pctCont: div(f(c1), c1.length), pctDemais: div(f(c2), c2.length) }; }),
      planos: grp(comPerm, (c) => c.plano || 'NÃO INFORMADO', () => 0).map((x) => { const r = comPerm.filter((c) => (c.plano || 'NÃO INFORMADO') === x.k); return { k: x.k, n: x.n, perm: avg(r.map((c) => c.perm)), clv: avg(r.filter((c) => c.clv != null).map((c) => c.clv)), mens: avg(r.map((c) => c.valor)) }; }).slice(0, 8),
      motivos: grp(comPerm, (c) => c.motivo, () => 0).map((x) => { const r = comPerm.filter((c) => c.motivo === x.k); return { k: x.k, n: x.n, perm: avg(r.map((c) => c.perm)), clv: avg(r.filter((c) => c.clv != null).map((c) => c.clv)) }; }).slice(0, 8),
    };
    const spcP = M.spc.filter((s) => ms.includes(s.m));
    A.spc = { inc: spcP.filter((s) => s.sit.startsWith('INCL')), exc: spcP.filter((s) => s.sit.startsWith('EXCL')) };
    A.spc.incV = sum(A.spc.inc, (s) => s.valor); A.spc.excV = sum(A.spc.exc, (s) => s.valor); A.spc.recPct = div(A.spc.excV, A.spc.incV);
    A.spc.faixas = grp(A.spc.exc, (s) => s.faixa || 'NÃO INFORMADA', (s) => s.valor);
    A.spc.temFlag = spcP.some((s) => s.temFlag);
    A.spc.incContingente = A.spc.inc.filter((s) => s.contingente).length;
    A.spc.incContingenteV = sum(A.spc.inc.filter((s) => s.contingente), (s) => s.valor);

    // descontos e equipamentos
    const dP = M.desc.filter((d) => ms.includes(d.m));
    A.descMotivos = grp(dP, (d) => d.motivo, (d) => d.valor).sort((a, b) => b.v - a.v);
    A.descTotal = sum(dP, (d) => d.valor); A.descN = dP.length;
    A.descClientes = grpId(dP).sort((a, b) => b.v - a.v).slice(0, 10);
    const dm = A.serie.map((s) => s.desc); const dMed = avg(dm);
    A.descAtipico = A.serie.filter((s) => dm.length > 2 && s.desc > 2 * avg(dm.filter((_, i) => A.serie[i].m !== s.m)) && s.desc > 5000);
    const eP = M.equip.filter((e) => ms.includes(e.m));
    A.equipMotivos = grp(eP, (e) => e.motivo, (e) => e.valor || 0).sort((a, b) => b.n - a.n);
    A.equipTotal = sum(eP, (e) => e.valor || 0); A.equipN = eP.length; A.equipSemValor = eP.filter((e) => e.valor == null).length;
    A.equipPerca = eP.filter((e) => e.motivo.includes('PERCA'));
    A.equipContingente = A.equipPerca.filter((e) => M.cont.some((c) => c.id === e.id)).length;

    // R$ 0,00
    A.zeros = M.zeros.filter((z) => z.meses.some((m) => ms.includes(m))).map((z) => ({ ...z, nPer: M.pay.filter((p) => p.cod === z.cod && p.v === 0 && ms.includes(p.m)).length })).sort((a, b) => b.nPer - a.nPer);
    A.zerosTotal = sum(A.serie, (s) => s.zeros);
    A.zerosPct = div(A.zerosTotal, sum(A.serie, (s) => M.pay.filter((p) => p.m === s.m).length));

    // ritmo
    const R = M.ritmo;
    A.ritmo = { curva: R.curva, marcos: [5, 10, 15, 20, 25, 28, 31].map((d) => ({ dia: d, pct: R.curva[d - 1] })), meses: R.completos.filter((m) => ms.includes(m)).map((m) => { const t = sum(Object.values(R.byDayM[m])); const h1 = sum(Object.entries(R.byDayM[m]).filter(([d]) => +d <= 15).map(([, v]) => v)); return { m, total: t, h1, h2: t - h1, pct1: div(h1, t) }; }), projecao: R.projecao, lastPartial: R.lastPartial, lastPayM: R.lastPayM };
    A.ritmo.mediaH1 = avg(A.ritmo.meses.map((x) => x.h1)); A.ritmo.mediaH2 = avg(A.ritmo.meses.map((x) => x.h2)); A.ritmo.mediaPct1 = avg(A.ritmo.meses.map((x) => x.pct1));
    const wdn = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
    const wsum = Array(7).fill(0), wcnt = Array(7).fill(0);
    for (const m of ms) { for (let d = 1; d <= daysIn(m); d++) wcnt[wd(`${m}-${String(d).padStart(2, '0')}`)]++; }
    for (const p of M.pay) if (ms.includes(p.m)) wsum[wd(p.d)] += p.v;
    A.ritmo.semana = wdn.map((nme, i) => ({ dia: nme, media: wcnt[i] ? wsum[i] / wcnt[i] : 0 }));


    // ===== transições PJ: pularam / pararam de vez / ainda sem pagamento =====
    A.pjTrans.forEach((t) => { const b = t.b, sm = (arr) => sum(arr, (x) => x.delta); t.voltaram = { n: b.parouVoltaram.length, v: sm(b.parouVoltaram), volta: sum(b.parouVoltaram, (x) => x.pagoNaVolta) }; t.deVez = { n: b.parouDeVez.length, v: sm(b.parouDeVez) }; t.aguardando = { n: b.parouAguardando.length, v: sm(b.parouAguardando) }; });
    A.equipMesesSem = [...new Set(M.mesesSemEquip.filter((m) => ms.includes(m)))];

    // ===== indicadores disponíveis para cruzar =====
    A.indic = [
      ['arr', 'Arrecadação', 'brl'], ['fat', 'Faturamento', 'brl'], ['inadIni', 'Inadimplência inicial', 'brl'], ['inadAb', 'Inadimplência em aberto', 'brl'], ['recup', 'Recuperado depois', 'brl'],
      ['pf', 'Arrecadação PF', 'brl'], ['pj', 'Arrecadação PJ', 'brl'], ['grupo', 'Grupo Brisanet', 'brl'], ['arrDiaUtil', 'Arrecadação por dia útil', 'brl'], ['diasUteis', 'Dias úteis', 'n'],
      ['pagantesPF', 'Clientes PF que pagaram', 'n'], ['ticketPagPF', 'Média por pagamento PF', 'brl'], ['inadPf', 'Em aberto PF', 'brl'], ['inadPj', 'Em aberto PJ', 'brl'],
      ['cancel', 'Cancelamentos', 'n'], ['inst', 'Instalações', 'n'], ['saldo', 'Saldo de placas', 'n'], ['churn', 'Churn', 'pct'], ['cancelMens', 'Mensalidade cancelada', 'brl'],
      ['contEstoque', 'Contingentes em carteira (fim do mês)', 'n'], ['contEmAtraso', 'Clientes contingentes em atraso', 'n'], ['contNaoEntrou', 'Mensalidades de contingentes em atraso', 'brl'],
      ['desc', 'Descontos', 'brl'], ['equip', 'Equipamentos perdidos', 'brl'], ['spcInc', 'SPC incluído', 'brl'], ['spcExc', 'SPC excluído', 'brl'], ['zeros', 'Pagamentos de R$ 0,00', 'n'],
    ].map(([k, l, f]) => ({ k, l, f }));

    // ===== leitura dos cruzamentos (regras fixas, com grau de confiança) =====
    const S2 = A.serie, nn = S2.length, ult = S2[nn - 1], pen = S2[nn - 2];
    const pct1 = (a, b) => (b ? (a - b) / b : null), mm = (arr, f) => avg(arr.map(f));
    const ins = [], ate_ = [];
    if (nn >= 3) {
      // 1) pessoa física: volume x preço
      const f0 = S2[0], vPf = pct1(ult.pf, f0.pf), vPag = pct1(ult.pagantesPF, f0.pagantesPF), vTk = pct1(ult.ticketPagPF, f0.ticketPagPF), rPf = pearson(S2.map((x) => x.pf), S2.map((x) => x.pagantesPF));
      if (vPf != null && vPag != null) ins.push({ id: 'pf', rel: Math.abs(vPf) * 100 + 4, titulo: 'Pessoa física: volume x preço', texto: `A arrecadação PF foi de ${F.brl(f0.pf)} (${F.mesC(f0.m)}) para ${F.brl(ult.pf)} (${F.mesC(ult.m)}), ${F.pctS(vPf)}. Os clientes que pagaram foram de ${F.n(f0.pagantesPF)} para ${F.n(ult.pagantesPF)} (${F.pctS(vPag)}), e a média por pagamento foi de ${F.brl(f0.ticketPagPF)} para ${F.brl(ult.ticketPagPF)} (${F.pctS(vTk)}). ${Math.abs(vTk) < 0.05 && vPag < -0.03 ? 'A variação vem de volume (menos clientes pagando), não de preço.' : ''}`, como: `Relação entre arrecadação PF e pagantes: ${leitura(rPf, nn).txt}.`, conf: leitura(rPf, nn).conf });
      // 2) inadimplência em aberto PF x contingentes
      if (nn >= 5) {
        const rec2 = S2.slice(-2), ant = S2.slice(0, -2), mR = mm(rec2, (x) => x.inadPf), mA = mm(ant, (x) => x.inadPf), est = ult.contEstoque;
        ins.push({ id: 'inad', rel: Math.max(0, (pct1(mR, mA) || 0) * 100) + 6, titulo: 'Inadimplência em aberto PF e contingentes', texto: `A inadimplência em aberto PF teve média de ${F.brl(mR)} nos últimos 2 meses, contra ${F.brl(mA)} nos meses anteriores (${F.pctS(pct1(mR, mA))}). O valor de contingentes em atraso no período foi de ${F.brl(A.cont.naoEntrouPeriodo)}, mas ele só aparece quando o cliente é cancelado: os atrasos mais recentes ainda não entraram. ${est != null ? `Ao fim de ${F.mesC(ult.m)} havia ${F.n(est)} contingente(s) em carteira, ainda a cancelar.` : ''}`, como: 'Aumento da inadimplência em aberto pode anteceder novos contingentes nos meses seguintes. É um indício, não uma previsão.', conf: 'média' });
      }
      // 3) calendário: arrecadação por dia útil
      if (pen) {
        const vArr = pct1(ult.arr, pen.arr), vDu = pct1(ult.arrDiaUtil, pen.arrDiaUtil), mDu = mm(S2, (x) => x.arrDiaUtil);
        ins.push({ id: 'cal', rel: Math.abs(vArr || 0) * 100 + 3, titulo: 'Efeito do calendário (dias úteis)', texto: `Em ${F.mesC(ult.m)}, a arrecadação variou ${F.pctS(vArr)} sobre ${F.mesC(pen.m)} (${F.n(pen.diasUteis)} para ${F.n(ult.diasUteis)} dias úteis). Por dia útil, a variação foi de ${F.pctS(vDu)}: ${F.brl(pen.arrDiaUtil)} para ${F.brl(ult.arrDiaUtil)}. A média por dia útil no período foi de ${F.brl(mDu)}.`, como: Math.abs(vDu) < Math.abs(vArr) ? 'Parte da variação do mês vem do número de dias úteis.' : 'A variação por dia útil é igual ou maior que a do mês: o calendário não explica a diferença.', conf: 'alta' });
      }
      // 4) dependência do Grupo Brisanet
      ins.push({ id: 'grupo', rel: ult.grupoPct * 20, titulo: 'Dependência do Grupo Brisanet', texto: `O Grupo Brisanet representa ${F.pct(ult.grupoPct)} da arrecadação de ${F.mesC(ult.m)} (${F.pct(f0.grupoPct)} em ${F.mesC(f0.m)}) e ${F.pct(ult.grupoPctPj)} dos PJ. A pessoa física foi de ${F.pct(f0.pfPct)} para ${F.pct(ult.pfPct)}. Os 3 maiores clientes PJ somam ${F.pct(A.top3)} e os 10 maiores, ${F.pct(A.top10)}.`, como: ult.grupoPct >= f0.grupoPct ? 'A participação do grupo sobe quando o restante da carteira cai: o total fica mais dependente de poucos clientes.' : 'A participação do grupo caiu no período.', conf: 'alta' });
      // 5) cancelamentos PJ concentrados x arrecadação PJ
      const pico = S2.slice().sort((a, b) => b.cancelPj - a.cancelPj)[0], outros = mm(S2.filter((x) => x.m !== pico.m), (x) => x.cancelPj) || 0;
      if (pico.cancelPj > 3 * (outros || 1) && pico.cancelPj >= 50) {
        const doMes = M.canc.filter((c) => c.m === pico.m && c.tipo === 'PJ'), por = new Map();
        for (const c of doMes) { const o = por.get(c.id) || { nome: c.cli, n: 0, v: 0 }; o.n++; o.v += c.valor; por.set(c.id, o); }
        const top = [...por.entries()].sort((a, b) => b[1].n - a[1].n)[0], idx = S2.indexOf(pico), prevPj = idx > 0 ? S2[idx - 1].pj : (M.fin[addM(pico.m, -1)] || {}).pj;
        ins.push({ id: 'cancpj', rel: 18, titulo: 'Pico de cancelamentos PJ', texto: `Em ${F.mesC(pico.m)} houve ${F.n(pico.cancelPj)} cancelamentos PJ (média dos demais meses: ${F.n1(outros)}), somando ${F.brl(pico.cancelMens)} de mensalidade.${top ? ` Um único cliente (cód ${top[0]}, ${top[1].nome}) respondeu por ${F.n(top[1].n)} (${F.pct(top[1].n / pico.cancelPj)}).` : ''} A arrecadação PJ variou ${prevPj ? F.brlS(pico.pj - prevPj) : '-'} no mês.`, como: 'Cancelamentos de um cliente grande reduzem a receita recorrente, mas o efeito na arrecadação depende de quando ele parou de pagar.', conf: 'média' });
      }
      // 6) descontos atípicos
      if (A.descAtipico.length) { const d0 = A.descAtipico[0], iD = S2.findIndex((x) => x.m === d0.m), vv = iD > 0 ? pct1(S2[iD].arr, S2[iD - 1].arr) : null; ins.push({ id: 'desc', rel: 10, titulo: 'Desconto atípico', texto: `${F.mesC(d0.m)} teve ${F.brl(d0.desc)} em descontos, contra média de ${F.brl(mm(S2.filter((x) => x.m !== d0.m), (x) => x.desc))} nos outros meses. A arrecadação desse mês variou ${F.pctS(vv)} sobre o mês anterior.`, como: vv != null && vv > 0 ? 'O desconto não coincidiu com queda de arrecadação no mês.' : 'Confira se o desconto explica parte da queda do mês.', conf: 'média' }); }
      // 7) recuperação da inadimplência
      const recP = S2.map((x) => div(x.recup, x.inadIni)), mRec = mm(S2.slice(0, -1), (x) => div(x.recup, x.inadIni));
      ins.push({ id: 'recup', rel: 5, titulo: 'Recuperação da inadimplência', texto: `A recuperação cobriu ${F.pct(A.k.recupPct)} da inadimplência inicial do período. Em ${F.mesC(ult.m)} foi ${F.pct(recP[nn - 1])}, contra média de ${F.pct(mRec)} nos meses anteriores do período.`, como: 'Os meses mais recentes ainda podem receber pagamentos: a recuperação do último mês tende a subir depois.', conf: 'média' });
      // 8) eficiência
      ins.push({ id: 'efic', rel: 4, titulo: 'Arrecadado sobre faturado', texto: `Foi arrecadado ${F.pct(ult.efic)} do faturamento em ${F.mesC(ult.m)}, contra média de ${F.pct(mm(S2.slice(0, -1), (x) => x.efic))} nos meses anteriores. Faturamento e arrecadação caminham juntos (relação ${leitura(pearson(S2.map((x) => x.fat), S2.map((x) => x.arr)), nn).txt}).`, como: 'Quando o faturamento cai, a arrecadação cai junto; a diferença entre os dois é a inadimplência inicial.', conf: leitura(pearson(S2.map((x) => x.fat), S2.map((x) => x.arr)), nn).conf });
    }
    // 9) PJ que pararam de vez x pularam um mês
    const trF = A.pjTrans.filter((t) => !t.parcial);
    if (trF.length) {
      const sdv = sum(trF, (t) => t.deVez.n), vdv = sum(trF, (t) => t.deVez.v), svo = sum(trF, (t) => t.voltaram.n), last = trF[trF.length - 1];
      ins.push({ id: 'pjparou', rel: 16 + Math.abs(last.aguardando.v) / 5000, titulo: 'Clientes PJ: pularam um mês x pararam de vez', texto: `Nas transições do período, ${F.n(sdv)} clientes PJ pararam de vez (${F.brl(-vdv)} que pagavam no mês anterior) e ${F.n(svo)} apenas pularam um mês e voltaram a pagar. De ${F.mesC(last.de)} para ${F.mesC(last.para)}, ${F.n(last.aguardando.n)} clientes (${F.brl(-last.aguardando.v)}) ainda não tinham pago em ${F.mesC(last.para)} e podem pagar no mês seguinte.`, como: 'Boa parte de quem "parou" volta a pagar depois: olhe primeiro os que pararam de vez.', conf: 'média' });
    }
    // 10) contingentes: o que foi recuperado
    if (A.cont.episodios) ins.push({ id: 'cont', rel: 12, titulo: 'Contingentes: dívida, pagamento e reativação', texto: `Dívida estimada de ${F.brl(A.cont.atraso)} em ${F.n(A.cont.episodios)} cancelamentos: ${F.n(A.cont.nPagou)} pagaram a dívida (${F.brl(A.cont.recupPagou)}), ${F.n(A.cont.nReativou)} reativaram (${F.brl(A.cont.reativMens)} de mensalidade por mês voltaram) e ${F.n(A.cont.nSem)} seguem sem pagamento (${F.brl(A.cont.dividaSem)}).`, como: 'O valor pago é limitado à dívida de cada cliente; reativação conta quem voltou a pagar em 2 ou mais meses.', conf: 'média' });
    A.insights = ins.sort((a, b) => b.rel - a.rel);

    // ===== pontos de atenção =====
    if (nn >= 2) {
      const vA = pct1(ult.arr, pen.arr); if (vA <= -0.03) ate_.push({ nivel: 'alto', texto: `Arrecadação de ${F.mesC(ult.m)} ${F.pctS(vA)} sobre ${F.mesC(pen.m)} (${F.brlS(ult.arr - pen.arr)}).` });
    }
    if (ult.inadAbPct >= 0.02) ate_.push({ nivel: 'alto', texto: `Inadimplência em aberto em ${F.pct(ult.inadAbPct)} do faturamento de ${F.mesC(ult.m)} (${F.brl(ult.inadAb)}), a média do período é ${F.pct(mm(S2, (x) => x.inadAbPct))}.` });
    const lt = trF[trF.length - 1];
    if (lt && lt.aguardando.n && -lt.aguardando.v >= 10000) ate_.push({ nivel: 'médio', texto: `${F.n(lt.aguardando.n)} clientes PJ pagaram em ${F.mesC(lt.de)} e ainda não em ${F.mesC(lt.para)}, somando ${F.brl(-lt.aguardando.v)}; maiores: ${lt.b.parouAguardando.slice(0, 3).map((r) => `${r.nome} (cód ${r.cod})`).join('; ')}.` });
    if (ult.contEstoque) ate_.push({ nivel: 'médio', texto: `${F.n(ult.contEstoque)} contingente(s) em carteira ao fim de ${F.mesC(ult.m)}, ainda a cancelar.` });
    if (A.top3 >= 0.5) ate_.push({ nivel: 'médio', texto: `Concentração: os 3 maiores clientes PJ somam ${F.pct(A.top3)} da arrecadação.` });
    if (A.descAtipico.length) ate_.push({ nivel: 'baixo', texto: `Desconto atípico em ${F.mesC(A.descAtipico[0].m)}: ${F.brl(A.descAtipico[0].desc)}.` });
    if (nn >= 3 && pct1(ult.pagantesPF, S2[0].pagantesPF) <= -0.03) ate_.push({ nivel: 'médio', texto: `Clientes PF que pagaram: ${F.n(S2[0].pagantesPF)} em ${F.mesC(S2[0].m)} para ${F.n(ult.pagantesPF)} em ${F.mesC(ult.m)} (${F.pctS(pct1(ult.pagantesPF, S2[0].pagantesPF))}).` });
    const nAv = M.quality.filter((q) => q.nivel === 'aviso').length; if (nAv) ate_.push({ nivel: 'baixo', texto: `${F.n(nAv)} aviso(s) de qualidade nos dados da planilha (veja a seção Qualidade dos dados).` });
    A.atencao = ate_;

    A.conf = M.conf.filter((c) => ms.includes(c.m));
    return A;
  }

  /* ---------------- texto automático ---------------- */
  function diagnostico(M, A) {
    const L = [], k = A.ka, kb = A.kb, c = A.cmp;
    const dl = (v) => (v > 0 ? 'subiu' : v < 0 ? 'caiu' : 'ficou estável');
    if (!c) {
      L.push(`No período (${F.per(A.ms)}) a arrecadação foi de ${F.brl(A.k.arr)}. Não há mês anterior para comparar.`);
    } else {
      const d = k.arr - kb.arr, dfat = k.fat - kb.fat, dini = k.inadIni - kb.inadIni;
      L.push(`Em ${F.per(c.atual)} a arrecadação ${dl(d)} ${F.brl(Math.abs(d))} (${F.pctS(div(d, kb.arr))}) em relação a ${c.rotulo}: de ${F.brl(kb.arr)} para ${F.brl(k.arr)}.`);
      const maior = Math.abs(dfat) >= Math.abs(dini);
      L.push(`Arrecadação é faturamento menos inadimplência inicial. O faturamento ${dl(dfat)} ${F.brl(Math.abs(dfat))} e a inadimplência inicial ${dl(dini)} ${F.brl(Math.abs(dini))}. ${maior ? 'O que mais pesou foi o valor faturado.' : (dini < 0 ? 'O que mais pesou foi a cobrança: menos dinheiro ficou sem entrar.' : 'O que mais pesou foi a cobrança: mais dinheiro ficou sem entrar.')}`);
      const segs = A.segmentos.filter((s) => s.delta != null).sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
      if (segs.length) L.push(`Por segmento, ${segs[0].label} foi o que mais mexeu (${F.brlS(segs[0].delta)})${segs[1] ? `, seguido de ${segs[1].label} (${F.brlS(segs[1].delta)})` : ''}${segs[2] && segs[2].delta * d < 0 ? `; na direção contrária, ${segs[2].label} (${F.brlS(segs[2].delta)})` : ''}.`);
      const b = A.pjBridge;
      if (b) {
        const t = b.total, p1 = b.parou[0], n1 = b.novo[0], m1 = b.mais[0], l1 = b.menos[0];
        L.push(`Entre os clientes PJ (${F.brlS(t.delta)} no total): ${b.parou.length} pararam de pagar (${F.brlS(t.parou)}${p1 ? `, maior: ${p1.nome}, ${F.brl(-p1.delta)}` : ''}); ${b.novo.length} pagaram sem ter pago antes (${F.brlS(t.novo)}${n1 ? `, maior: ${n1.nome}` : ''}); ${b.mais.length} pagaram mais (${F.brlS(t.mais)}${m1 ? `, maior: ${m1.nome}` : ''}) e ${b.menos.length} pagaram menos (${F.brlS(t.menos)}${l1 ? `, maior: ${l1.nome}` : ''}).`);
      }
      const dC = k.cancel - kb.cancel;
      L.push(`Na carteira houve ${F.n(k.cancel)} cancelamentos (${F.nS(dC)} vs ${c.rotulo}) e ${F.n(k.inst)} instalações, saldo de ${F.nS(k.inst - k.cancel)} placas.`);
      if (k.recupPct != null && kb.recupPct != null) L.push(`A recuperação da inadimplência foi de ${F.pct(k.recupPct)} (${F.pp(k.recupPct - kb.recupPct)}) e a inadimplência em aberto ${F.brl(k.inadAb)}, ${F.pct(k.inadAbPct)} do faturamento.`);
    }
    if (A.cont.episodios) L.push(`Contingentes: ${F.n(A.cont.clientes)} clientes (${F.n(A.cont.episodios)} cancelamentos por inadimplência) no período. Enquanto estiveram em atraso, deixaram de entrar ${F.brl(A.cont.naoEntrouPeriodo)} em mensalidades; a dívida estimada é de ${F.brl(A.cont.atraso)}, dos quais ${F.brl(A.cont.recup)} foram pagos depois e ${F.brl(A.cont.semRecup)} seguem sem recuperação. ${F.n(A.cont.nReativou)} reativaram, trazendo de volta ${F.brl(A.cont.reativMens)} de mensalidade por mês.`);
    L.push(`Grupo Brisanet representou ${F.pct(A.k.grupoPct)} da arrecadação e ${F.pct(A.k.grupoPctPj)} dos PJ; o SVA (Rosa Master), ${F.pct2(A.k.svaPct)}. Pessoa física: ${F.pct(A.k.pfPct)} da arrecadação.`);
    if (A.top3 != null) L.push(`Concentração: os 3 maiores clientes PJ somam ${F.pct(A.top3)} da arrecadação e os 10 maiores, ${F.pct(A.top10)}.`);
    if (A.descAtipico.length) L.push(`Descontos: ${F.mes(A.descAtipico[0].m)} destoa dos demais meses, com ${F.brl(A.descAtipico[0].desc)} (média dos outros meses: ${F.brl(avg(A.serie.filter((s) => s.m !== A.descAtipico[0].m).map((s) => s.desc)))}).`);
    const pico = A.serie.slice().sort((a, b) => b.cancelPj - a.cancelPj)[0];
    if (pico && pico.cancelPj > 3 * (avg(A.serie.filter((s) => s.m !== pico.m).map((s) => s.cancelPj)) || 1) && pico.cancelPj > 100) L.push(`Cancelamentos PJ: ${F.mes(pico.m)} teve ${F.n(pico.cancelPj)} placas, muito acima da média dos demais meses.`);
    if (A.pf.primeiro && A.n > 1) { const f = A.pf.primeiro, l = A.pf.ultimo; L.push(`Pessoa física: pagantes foram de ${F.n(f.pagantesPF)} (${F.mesC(f.m)}) para ${F.n(l.pagantesPF)} (${F.mesC(l.m)}), com ticket médio de pagamento praticamente ${Math.abs(div(l.ticketPagPF - f.ticketPagPF, f.ticketPagPF)) < 0.05 ? 'estável' : 'diferente'} (${F.brl2(f.ticketPagPF)} para ${F.brl2(l.ticketPagPF)}).`); }
    if (A.ritmo.projecao) L.push(`Projeção de ${F.mes(A.ritmo.projecao.m)}: ${F.brl(A.ritmo.projecao.valor)} (acumulado até o dia ${A.ritmo.projecao.ate}: ${F.brl(A.ritmo.projecao.acumulado)}).`);
    return L;
  }

  return { F, U: { num, ymd, ym, addM, daysIn, wd, nextBD, sum, avg, div, norm }, build, analyze, diagnostico, bridgePJ, cruzar, pearson, analisaCobranca, pjPorMes, zerosDiff, mesesComPagamento, projecaoMes, projecaoMesInteiro, backtestProjecao, trajetoria };
});
