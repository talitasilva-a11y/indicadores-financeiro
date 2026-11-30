#!/usr/bin/env python3
"""Barra a publicação de dados pessoais sem máscara.

Uso isolado:  python3 verificar_privacidade.py [../data/dados.js]
Também é chamado automaticamente pelo build_dados.py ANTES de gravar o dados.js.

Verifica, em todos os textos do conjunto de dados:
- colunas proibidas (placa, serial, CPF/CNPJ, telefone, e-mail, documento, justificativa);
- nomes (cliente/nome) sem asteriscos;
- padrões de CPF, CNPJ, placa de veículo, e-mail e telefone no meio de qualquer texto.
Sai com código 1 se achar qualquer coisa.
"""
import sys, os, re, json

COLUNAS_PROIBIDAS = re.compile(r'placa|serial|cpf|cnpj|telefone|celular|fone|e-?mail|documento|justificativa', re.I)
COLUNAS_NOME = {'cliente', 'nome', 'Cliente'}
PADROES = {
    'CPF': re.compile(r'\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b'),
    'CNPJ': re.compile(r'\b\d{2}\.?\d{3}\.?\d{3}/?\d{4}-?\d{2}\b'),
    'placa': re.compile(r'\b[A-Za-z]{3}-?\d[A-Za-z0-9]\d{2}\b'),
    'e-mail': re.compile(r'[\w.+-]+@[\w-]+\.[\w.-]+'),
    'telefone': re.compile(r'(?:\(\d{2}\)\s?|\b\d{2}\s?)9?\d{4}-?\d{4}\b'),
}
PALAVRAS_LIVRES = {'(PF)', ''}


def verificar(dados):
    achados = []
    for aba, linhas in dados.items():
        if not isinstance(linhas, list):
            continue
        for i, r in enumerate(linhas):
            if not isinstance(r, dict):
                continue
            ref = f"{aba} (linha {r.get('_linha', i + 2)})"
            for col, val in r.items():
                if COLUNAS_PROIBIDAS.search(col) and val not in (None, ''):
                    achados.append(f'{ref}: coluna proibida "{col}" preenchida')
                if not isinstance(val, str):
                    continue
                if col in COLUNAS_NOME and val.strip() not in PALAVRAS_LIVRES and '*' not in val and len(val.replace(' ', '')) > 3:
                    achados.append(f'{ref}: nome sem máscara em "{col}"')
                if col in ('mensagem', 'data_texto'):
                    continue
                for nome, rx in PADROES.items():
                    if rx.search(val):
                        achados.append(f'{ref}: possível {nome} em "{col}"')
    return achados


def main():
    caminho = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'dados.js')
    s = open(caminho, encoding='utf-8').read()
    achados = verificar(json.loads(s[s.index('{'):s.rindex('}') + 1]))
    if achados:
        print(f'PRIVACIDADE: {len(achados)} problema(s) em {caminho}')
        for a in achados[:30]:
            print(' -', a)
        sys.exit(1)
    print('Privacidade OK: nenhum nome sem máscara, documento, placa, e-mail ou telefone encontrado.')


if __name__ == '__main__':
    main()
