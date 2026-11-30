"""Testes da verificação de privacidade: python3 -m unittest discover -s tests"""
import os, sys, unittest
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'ferramentas'))
from verificar_privacidade import verificar


class Privacidade(unittest.TestCase):
    def test_dados_mascarados_passam(self):
        self.assertEqual(verificar({'X': [{'_linha': 2, 'cliente': 'JOS* NIL***', 'valor': 10.5, 'data': '2026-11-01'}]}), [])

    def test_nome_sem_mascara_e_barrado(self):
        self.assertTrue(any('sem máscara' in a for a in verificar({'X': [{'_linha': 2, 'cliente': 'JOSE DA SILVA'}]})))

    def test_documentos_placa_email_telefone_sao_barrados(self):
        achados = ' '.join(verificar({'X': [{'_linha': 2, 'motivo': 'cpf 123.456.789-09 tel (85) 99999-1234 a@b.com ABC-1D23'}]}))
        for item in ('CPF', 'e-mail', 'telefone', 'placa'):
            self.assertIn(item, achados)

    def test_colunas_proibidas(self):
        self.assertTrue(verificar({'X': [{'_linha': 2, 'telefone': '85999990000'}]}))

    def test_dados_publicados_do_repositorio_estao_limpos(self):
        import json
        caminho = os.path.join(os.path.dirname(__file__), '..', 'data', 'dados.js')
        s = open(caminho, encoding='utf-8').read()
        self.assertEqual(verificar(json.loads(s[s.index('{'):s.rindex('}') + 1])), [])


if __name__ == '__main__':
    unittest.main()
