/* Configuração do site — Indicadores financeiros (Agility Soluções) */
window.SITE_CONFIG = {
  titulo: 'Indicadores financeiros',
  subtitulo: 'Contas a Receber',
  inicio: '2026-01',                 // o site ignora tudo antes deste mês

  /* De onde vêm os dados:
     'local' = lê data/dados.js (gerado por ferramentas/build_dados.py a partir da planilha baixada)
     'csv'   = lê as abas SITE_* publicadas na web (geradas pelo script ferramentas/atualizar-abas-do-site.gs).
               Os meses novos aparecem sozinhos: basta a planilha ter o mês na aba FINANCEIRO. */
  modo: 'local',
  csv: {
    // Cole o link CSV de cada aba SITE_* (Arquivo > Compartilhar > Publicar na Web > escolher a aba > CSV):
    // 'FINANCEIRO': 'https://docs.google.com/spreadsheets/d/e/2PACX-.../pub?gid=...&single=true&output=csv',   // SITE_FINANCEIRO
    // 'RECEITA_RECORRENTE': '...',  // SITE_RECEITA_RECORRENTE
    // 'ASSINATURAS': '...',         // SITE_ASSINATURAS
    // 'TICKET_MEDIO': '...',        // SITE_TICKET_MEDIO
    // 'DETALHADA': '...',           // SITE_DETALHADA
    // 'CANCELAMENTOS': '...',       // SITE_CANCELAMENTOS
    // 'INSTALACOES': '...',         // SITE_INSTALACOES
    // 'RETENCAO': '...',            // SITE_RETENCAO
    // 'DESCONTO': '...',            // SITE_DESCONTO
    // 'EQUIPAMENTOS': '...',        // SITE_EQUIPAMENTOS
    // 'SPC': '...',                 // SITE_SPC
    // 'AVISOS': '...',              // SITE_AVISOS (o que precisa ser corrigido na planilha)
    // 'JUSTIFICATIVAS': '...'       // opcional: aba com as colunas codigo e justificativa (pagamentos de R$ 0,00)
  },

  grupoBrisanet: [154, 11239, 16306],   // Brisanet, S&L Locadora e 4J Telecom (códigos)
  sva: [17123],                         // Rosa Master
  mensalidadesEmAtraso: 3,              // contingente = 3 mensalidades em atraso

  /* Feriados que empurram o crédito no extrato para o próximo dia útil (inclui os do Ceará) */
  feriados: ['2026-01-01', '2026-02-16', '2026-02-17', '2026-03-19', '2026-03-25', '2026-04-03', '2026-04-13', '2026-04-21',
             '2026-05-01', '2026-06-04', '2026-09-07', '2026-10-12', '2026-11-02', '2026-11-20', '2026-12-25',
             // 2027 (nacionais + Ceará: 19/03 São José, 25/03 Data Magna, 13/04). Conferir a cada ano.
             '2027-01-01', '2027-02-08', '2027-02-09', '2027-03-19', '2027-03-25', '2027-03-26', '2027-04-13', '2027-04-21',
             '2027-05-27', '2027-09-07', '2027-10-12', '2027-11-02', '2027-11-15', '2027-11-20', '2027-12-25'],
};
