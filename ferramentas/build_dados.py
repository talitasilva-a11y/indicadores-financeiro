#!/usr/bin/env python3
"""Gera data/dados.js a partir da planilha 'INDICADORES | SITE FINANCEIRO' baixada em .xlsx.

Uso:  python3 build_dados.py caminho/da/planilha.xlsx
Saída: ../data/dados.js  (lido pelo site quando config.js está em modo "local")

O que o script faz (o mesmo que o script do Google Sheets faz no modo "csv"):
- mantém só 2026 em diante;
- MASCARA os nomes de clientes (PF e PJ): as 3 primeiras letras de cada palavra e asteriscos no resto;
- guarda o código do cliente;
- calcula a permanência em meses (ativação até o cancelamento) e deixa o CLV como está na planilha;
- confere as datas: linhas com data inválida (ex.: 27/02/0206) são mantidas sem data e com o número da linha
  da planilha, para o site avisar qual linha corrigir;
- marca, na aba SPC, as inclusões cujo nome casa com um cancelamento por contingente (cruzamento feito antes
  de mascarar os nomes).
Requer: pandas e openpyxl.
"""
import sys, os, json, re, datetime as dt, warnings
import numpy as np
import pandas as pd
warnings.filterwarnings('ignore')

SRC = sys.argv[1] if len(sys.argv) > 1 else 'INDICADORES___SITE_FINANCEIRO.xlsx'
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'dados.js')
INICIO = pd.Timestamp('2026-01-01')
PALAVRAS_CURTAS = {'DE', 'DA', 'DO', 'DOS', 'DAS', 'E', 'LTDA', 'ME', 'EIRELI', 'EPP', 'MEI', 'SA', 'S.A.', 'S/A', '&', '-'}

def mascara(nome):
    if nome is None or (isinstance(nome, float) and pd.isna(nome)): return ''
    s = re.sub(r'\s+', ' ', str(nome)).strip()
    if not s or s == '(PF)' or '*' in s: return '' if s == '(PF)' else s
    return ' '.join(w if (w.upper() in PALAVRAS_CURTAS or len(w) <= 3) else w[:3] + '*' * (len(w) - 3) for w in s.split(' '))
def norm(s): return re.sub(r'\s+', ' ', str(s)).strip().upper()
def money(v):
    if v is None or (isinstance(v, float) and pd.isna(v)): return None
    if isinstance(v, (int, float)): return float(v)
    s = re.sub(r'[^0-9,.\-]', '', str(v))
    if not s or s in ('-', '.'): return None
    if ',' in s: s = s.replace('.', '').replace(',', '.')
    elif re.fullmatch(r'-?\d{1,3}(\.\d{3})+', s): s = s.replace('.', '')
    try: return float(s)
    except ValueError: return None
def pdate(v):
    """Retorna (Timestamp ou None, texto original quando a data é inválida)."""
    if v is None or (isinstance(v, float) and pd.isna(v)) or v is pd.NaT: return None, None
    if isinstance(v, (pd.Timestamp, dt.datetime, dt.date)):
        t = pd.Timestamp(v)
        return (t, None) if 2000 <= t.year <= 2100 else (None, t.strftime('%d/%m/%Y'))
    s = str(v).strip()
    m = re.match(r'^(\d{1,2})/(\d{1,2})/(\d{4})$', s)
    if m and 2000 <= int(m.group(3)) <= 2100:
        try: return pd.Timestamp(int(m.group(3)), int(m.group(2)), int(m.group(1))), None
        except ValueError: pass
    return None, s
def iso(t): return None if (t is None or pd.isna(t)) else t.strftime('%Y-%m-%d')
def clean(v):
    if v is None or v is pd.NaT: return None
    if isinstance(v, float) and pd.isna(v): return None
    if hasattr(v, 'item'):
        try: return v.item()
        except Exception: pass
    return v
def tabela(tab):
    d = pd.read_excel(SRC, tab)
    d['_linha'] = d.index + 2          # linha da planilha (cabeçalho na linha 1)
    d = d.dropna(how='all', subset=[c for c in d.columns if c != '_linha'])
    return d
def prepara_datas(d, col):
    ts, txt = [], []
    for v in d[col]:
        t, x = pdate(v); ts.append(t); txt.append(x)
    d['_d'] = ts; d['data_texto'] = txt
    return d
def evento(d, col='data'):
    d = prepara_datas(d, col)
    return d[d['_d'].isna() | (d['_d'] >= INICIO)].copy()
def linhas(d, cols):
    out = []
    for r in d.to_dict('records'):
        o = {c: clean(r.get(c)) for c in cols}
        out.append(o)
    return out

# ---------------- avisos de qualidade (aparecem na seção "Qualidade dos dados" do site) ----------------
AVISOS, UFROWS = [], []
def idval(v):
    if v is None: return None
    if isinstance(v, (int, float, np.integer, np.floating)) and not isinstance(v, bool):
        if isinstance(v, (float, np.floating)) and (pd.isna(v) or not float(v).is_integer()): return None
        return int(v)
    if isinstance(v, str) and re.fullmatch(r'\d+', v.strip()): return int(v.strip())
    return None
def aviso(aba, linha, tipo, msg='', codigo=None, data=None):
    AVISOS.append({'aba': aba, 'linha': int(linha), 'codigo': codigo, 'data': data, 'tipo': tipo, 'mensagem': msg})
def dstr(t): return None if (t is None or pd.isna(t)) else t.strftime('%d/%m/%Y')
def checa_id(d, aba):
    for lin, v, t in zip(d['_linha'], d['id'], d['_d']):
        if v is None or (isinstance(v, float) and pd.isna(v)): continue
        if idval(v) is None: aviso(aba, lin, 'Código inválido (o Excel/Sheets transformou em data)', f'valor lido: {str(v)[:19]}', None, dstr(t))
def checa_texto(d, aba, col):
    ids = d['id'] if 'id' in d.columns else [None] * len(d)
    for lin, v, i, t in zip(d['_linha'], d[col], ids, d['_d']):
        if isinstance(v, str) and v.strip() not in ('', '-'): aviso(aba, lin, f'Número salvo como texto ({col})', f'"{v.strip()}"', idval(i), dstr(t))
def coleta_uf(d, aba):
    for lin, i, t, c, u in zip(d['_linha'], d['id'], d['_d'], d['cidade'], d['uf']):
        if isinstance(c, str) and c.strip() and isinstance(u, str) and u.strip(): UFROWS.append((aba, lin, idval(i), dstr(t), c.strip(), u.strip()))
def ckey(c):
    m = re.match(r'^(.*[a-zà-ú])(CE|RN|PB|PE|SP)$', c)
    return re.sub(r'[^a-z0-9]', '', __import__('unicodedata').normalize('NFD', (m.group(1) if m else c).lower()).encode('ascii', 'ignore').decode())
def avisos_uf():
    from collections import Counter, defaultdict
    cnt = defaultdict(Counter)
    for _, _, _, _, c, u in UFROWS: cnt[ckey(c)][u] += 1
    for aba, lin, i, dt_, c, u in UFROWS:
        k = ckey(c)
        if re.match(r'^(.*[a-zà-ú])(CE|RN|PB|PE|SP)$', c): aviso(aba, lin, 'Nome de cidade com sigla colada', f'"{c}"', i, dt_)
        if len(cnt[k]) > 1:
            cs = cnt[k].most_common(); empate = cs[0][1] == cs[1][1]; maj = cs[0][0]
            if empate: aviso(aba, lin, 'Cidade com estados diferentes (sem predominante)', f'{c}: {u}', i, dt_)
            elif u != maj: aviso(aba, lin, 'Cidade com estado diferente do predominante', f'{c}: {u} (predominante: {maj})', i, dt_)

dados = {}
# Abas mensais
fin = tabela('FINANCEIRO'); fin = prepara_datas(fin, 'data'); fin = fin[fin['_d'] >= INICIO]; fin['data'] = fin['_d'].map(iso)
dados['FINANCEIRO'] = linhas(fin, [c for c in fin.columns if c not in ('_d', 'data_texto')])
rr = tabela('RECEITA RECORRENTE').iloc[:, :4]; rr = prepara_datas(rr, 'data'); rr = rr[rr['_d'] >= INICIO]; rr['data'] = rr['_d'].map(iso)
dados['RECEITA_RECORRENTE'] = linhas(rr, [c for c in rr.columns if c not in ('_d', 'data_texto')])
for tab, key in [('ASSINATURAS', 'ASSINATURAS'), ('TICKET MÉDIO', 'TICKET_MEDIO')]:
    d = tabela(tab); d = prepara_datas(d, 'data'); d['data'] = d['_d'].map(iso)
    dados[key] = linhas(d, [c for c in d.columns if c not in ('_d', 'data_texto')])

# Arrecadação detalhada
det = tabela('ARRECADAÇÃO DETALHADA'); det = prepara_datas(det, 'Data do pagamento')
det = det[det['_d'].isna() | (det['_d'] >= INICIO)].copy()
det['Data do pagamento'] = det['_d'].map(iso); det['Valor'] = det['Valor'].map(money)
det['Cliente'] = det['Cliente'].map(mascara)
det['Mês'] = pd.to_datetime(det['Mês'], errors='coerce').map(lambda t: None if pd.isna(t) else t.strftime('%Y-%m-%d'))
det['Código'] = pd.to_numeric(det['Código'], errors='coerce').astype('Int64')
dados['DETALHADA'] = linhas(det, ['_linha', 'Mês', 'Data do pagamento', 'data_texto', 'Código', 'Cliente', 'Tipo', 'Valor'])

# Cancelamentos
c = evento(tabela('CANCELAMENTOS')); checa_id(c, 'CANCELAMENTOS'); checa_texto(c, 'CANCELAMENTOS', 'valor'); coleta_uf(c, 'CANCELAMENTOS'); c['id'] = c['id'].map(idval); c['valor'] = c['valor'].map(money)
# Mensalidade zero é esperado em POC (prova de conceito): só avisa quando o motivo não é POC
for lin, v, i, t, mo in zip(c['_linha'], c['valor'], c['id'], c['_d'], c['motivo']):
    if v == 0 and str(mo).strip().upper() != 'POC': aviso('CANCELAMENTOS', lin, 'Mensalidade zerada', '', i, dstr(t))
cont_nomes = set(c.loc[c['motivo'].astype(str).str.strip().str.upper() == 'CONTINGENTE', 'cliente'].map(norm))
canc_nomes = set(c['cliente'].map(norm))
ativ = [pdate(v)[0] for v in c['ativacao']]
c['ativacao'] = [iso(t) for t in ativ]
c['permanencia_meses'] = [None if (a is None or d is None) else round((d - a).days / 30.44, 1) for a, d in zip(ativ, c['_d'])]
c['data'] = c['_d'].map(iso); c['cliente'] = c['cliente'].map(mascara); c['clv'] = c['clv'].map(money)
dados['CANCELAMENTOS'] = linhas(c, ['_linha', 'data', 'data_texto', 'id', 'cliente', 'tipo', 'motivo', 'cidade', 'uf', 'plano', 'cvc', 'status', 'valor', 'ativacao', 'permanencia_meses', 'clv'])

# Instalações
i = evento(tabela('INSTALAÇÕES')); i['id'] = None; checa_texto(i, 'INSTALAÇÕES', 'valor_mensalidade'); checa_texto(i, 'INSTALAÇÕES', 'valor_intalacao'); i['data'] = i['_d'].map(iso); i['cliente'] = i['cliente'].map(mascara)
dados['INSTALACOES'] = linhas(i, ['_linha', 'data', 'data_texto', 'cliente', 'tipo', 'plano'])

# Retenção
r = evento(tabela('RETENÇÃO')); checa_id(r, 'RETENÇÃO'); coleta_uf(r, 'RETENÇÃO'); r['id'] = r['id'].map(idval); r['data'] = r['_d'].map(iso)
dados['RETENCAO'] = linhas(r, ['_linha', 'data', 'data_texto', 'id', 'tipo', 'motivo', 'cidade', 'plano'])

# Desconto
ds = evento(tabela('DESCONTO')); checa_id(ds, 'DESCONTO'); checa_texto(ds, 'DESCONTO', 'valor'); coleta_uf(ds, 'DESCONTO'); ds['id'] = ds['id'].map(idval); ds['data'] = ds['_d'].map(iso); ds['valor'] = ds['valor'].map(money); ds['cliente'] = ds['cliente'].map(mascara)
dados['DESCONTO'] = linhas(ds, ['_linha', 'data', 'data_texto', 'id', 'cliente', 'tipo', 'motivo', 'cidade', 'valor'])

# Equipamentos desconsiderados (perdidos)
e = evento(tabela('EQUIPAMENTOS')); checa_id(e, 'EQUIPAMENTOS'); checa_texto(e, 'EQUIPAMENTOS', 'valor'); coleta_uf(e, 'EQUIPAMENTOS'); e['id'] = e['id'].map(idval)
for lin, mo, v, i, t in zip(e['_linha'], e['motivo'], e['valor'], e['id'], e['_d']):
    if isinstance(mo, str) and mo.strip() and money(v) is None: aviso('EQUIPAMENTOS', lin, 'Equipamento sem valor', '', i, dstr(t))
e['data'] = e['_d'].map(iso); e['valor'] = e['valor'].map(money); e['cliente'] = e['cliente'].map(mascara)
dados['EQUIPAMENTOS'] = linhas(e, ['_linha', 'data', 'data_texto', 'id', 'cliente', 'tipo', 'motivo', 'valor'])

# SPC
s = evento(tabela('SPC')); s['id'] = None; checa_texto(s, 'SPC', 'valor')
for lin, sit, fx, v, t in zip(s['_linha'], s['situacao'], s['tempo_recuperacao'], s['valor'], s['_d']):
    su = str(sit).strip().upper() if isinstance(sit, str) else ''
    if su not in ('INCLUSÃO', 'EXCLUSÃO'): aviso('SPC', lin, 'Sem situação (inclusão ou exclusão)', f'valor {v}', None, dstr(t))
    elif su == 'INCLUSÃO' and isinstance(fx, str) and fx.strip(): aviso('SPC', lin, 'Inclusão com faixa de recuperação preenchida', fx, None, dstr(t))
    elif su == 'EXCLUSÃO' and not (isinstance(fx, str) and fx.strip()): aviso('SPC', lin, 'Exclusão sem faixa de recuperação', '', None, dstr(t))
s['data'] = s['_d'].map(iso); s['valor'] = s['valor'].map(money)
nn = s['nome'].map(norm)
inc = s['situacao'].astype(str).str.upper().str.startswith('INCL')
s['casa_contingente'] = (inc & nn.isin(cont_nomes)).astype(int)
s['casa_cancelamento'] = (inc & nn.isin(canc_nomes)).astype(int)
s['nome'] = s['nome'].map(mascara)
dados['SPC'] = linhas(s, ['_linha', 'data', 'data_texto', 'nome', 'tipo', 'valor', 'situacao', 'tempo_recuperacao', 'casa_contingente', 'casa_cancelamento'])

avisos_uf()
dados['AVISOS'] = AVISOS
dados['_meta'] = {'gerado_em': dt.datetime.now().strftime('%Y-%m-%d %H:%M'), 'origem': 'INDICADORES | SITE FINANCEIRO (Google Sheets)'}
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from verificar_privacidade import verificar
_achados = verificar(dados)
if _achados:
    print('PRIVACIDADE: dados.js NÃO foi gravado. Problemas encontrados:')
    for _a in _achados[:30]: print(' -', _a)
    sys.exit(1)
with open(OUT, 'w', encoding='utf-8') as f:
    f.write('window.__DADOS__ = ' + json.dumps(dados, ensure_ascii=False, separators=(',', ':'), default=str) + ';\n')
print('ok ->', os.path.abspath(OUT))
print({k: (len(v) if isinstance(v, list) else v) for k, v in dados.items()})
inval = {k: [(x['_linha'], x['data_texto']) for x in v if isinstance(x, dict) and x.get('data_texto')] for k, v in dados.items() if isinstance(v, list)}
for k, v in inval.items():
    if v: print('datas inválidas em', k, v[:10])
from collections import Counter
print('AVISOS:', dict(Counter((a['aba'], a['tipo']) for a in AVISOS)))
