/* Configuração do site — Indicadores financeiros (Agility Soluções) */
window.SITE_CONFIG = {
  titulo: 'Indicadores financeiros',
  subtitulo: 'Contas a Receber',
  inicio: '2026-01',                 // o site ignora tudo antes deste mês

  /* De onde vêm os dados:
     'local' = lê só data/dados.js (gerado por ferramentas/build_dados.py a partir da planilha baixada)
     'auto'  = lê a planilha publicada (links abaixo) e, se alguma aba falhar, usa a cópia de data/dados.js e avisa no rodapé  <- recomendado
     'csv'   = lê só a planilha publicada; se falhar, mostra erro
     Sem nenhum link em "csv", qualquer modo funciona como 'local'. Com links, o painel se atualiza sozinho a cada
     "atualizarACadaMin" minutos, sem perder o período e a página escolhidos. */
  modo: 'auto',
  atualizarACadaMin: 10,

  /* Links CSV das abas SITE_* publicadas (Arquivo > Compartilhar > Publicar na Web > escolher UMA aba > CSV).
     A ordem não importa: o site reconhece cada aba pelo cabeçalho. Abas: SITE_FINANCEIRO, SITE_RECEITA_RECORRENTE,
     SITE_ASSINATURAS, SITE_TICKET_MEDIO, SITE_DETALHADA, SITE_CANCELAMENTOS, SITE_INSTALACOES, SITE_RETENCAO,
     SITE_DESCONTO, SITE_EQUIPAMENTOS, SITE_SPC, SITE_AVISOS, SITE_EXTRATO, SITE_COBRANCA (e, se quiser, uma aba de justificativas).
     NUNCA publique INADIMPLÊNCIA DETALHADA, DISCADOR VOZ, DISCADOR CHAT nem o documento inteiro: têm nome, telefone e documento sem máscara.
     Cada link tem a forma: https://docs.google.com/spreadsheets/d/e/2PACX-.../pub?gid=NÚMERO&single=true&output=csv */
  csv: [
    'https://docs.google.com/spreadsheets/d/e/2PACX-1vTLY3YwuhztDEixyxCyetbNnGgvziW1UBTUGyod3Z7aJAI-O0SGOZshqhz0POidTDdOVC7C109w9VVT/pub?gid=30033335&single=true&output=csv',
    'https://docs.google.com/spreadsheets/d/e/2PACX-1vTLY3YwuhztDEixyxCyetbNnGgvziW1UBTUGyod3Z7aJAI-O0SGOZshqhz0POidTDdOVC7C109w9VVT/pub?gid=1373414793&single=true&output=csv',
    'https://docs.google.com/spreadsheets/d/e/2PACX-1vTLY3YwuhztDEixyxCyetbNnGgvziW1UBTUGyod3Z7aJAI-O0SGOZshqhz0POidTDdOVC7C109w9VVT/pub?gid=1927546840&single=true&output=csv',
    'https://docs.google.com/spreadsheets/d/e/2PACX-1vTLY3YwuhztDEixyxCyetbNnGgvziW1UBTUGyod3Z7aJAI-O0SGOZshqhz0POidTDdOVC7C109w9VVT/pub?gid=1829555914&single=true&output=csv',
    'https://docs.google.com/spreadsheets/d/e/2PACX-1vTLY3YwuhztDEixyxCyetbNnGgvziW1UBTUGyod3Z7aJAI-O0SGOZshqhz0POidTDdOVC7C109w9VVT/pub?gid=3430472&single=true&output=csv',
    'https://docs.google.com/spreadsheets/d/e/2PACX-1vTLY3YwuhztDEixyxCyetbNnGgvziW1UBTUGyod3Z7aJAI-O0SGOZshqhz0POidTDdOVC7C109w9VVT/pub?gid=1537337418&single=true&output=csv',
    'https://docs.google.com/spreadsheets/d/e/2PACX-1vTLY3YwuhztDEixyxCyetbNnGgvziW1UBTUGyod3Z7aJAI-O0SGOZshqhz0POidTDdOVC7C109w9VVT/pub?gid=1506698121&single=true&output=csv',
    'https://docs.google.com/spreadsheets/d/e/2PACX-1vTLY3YwuhztDEixyxCyetbNnGgvziW1UBTUGyod3Z7aJAI-O0SGOZshqhz0POidTDdOVC7C109w9VVT/pub?gid=30988306&single=true&output=csv',
    'https://docs.google.com/spreadsheets/d/e/2PACX-1vTLY3YwuhztDEixyxCyetbNnGgvziW1UBTUGyod3Z7aJAI-O0SGOZshqhz0POidTDdOVC7C109w9VVT/pub?gid=567572396&single=true&output=csv',
    'https://docs.google.com/spreadsheets/d/e/2PACX-1vTLY3YwuhztDEixyxCyetbNnGgvziW1UBTUGyod3Z7aJAI-O0SGOZshqhz0POidTDdOVC7C109w9VVT/pub?gid=1629038161&single=true&output=csv',
    'https://docs.google.com/spreadsheets/d/e/2PACX-1vTLY3YwuhztDEixyxCyetbNnGgvziW1UBTUGyod3Z7aJAI-O0SGOZshqhz0POidTDdOVC7C109w9VVT/pub?gid=657517702&single=true&output=csv',
    'https://docs.google.com/spreadsheets/d/e/2PACX-1vTLY3YwuhztDEixyxCyetbNnGgvziW1UBTUGyod3Z7aJAI-O0SGOZshqhz0POidTDdOVC7C109w9VVT/pub?gid=1385913403&single=true&output=csv',
    'https://docs.google.com/spreadsheets/d/e/2PACX-1vTLY3YwuhztDEixyxCyetbNnGgvziW1UBTUGyod3Z7aJAI-O0SGOZshqhz0POidTDdOVC7C109w9VVT/pub?gid=59518643&single=true&output=csv',
    'https://docs.google.com/spreadsheets/d/e/2PACX-1vTLY3YwuhztDEixyxCyetbNnGgvziW1UBTUGyod3Z7aJAI-O0SGOZshqhz0POidTDdOVC7C109w9VVT/pub?gid=1012314029&single=true&output=csv',
  ],

  grupoBrisanet: [154, 11239, 16306],   // Brisanet, S&L Locadora e 4J Telecom (códigos)
  sva: [17123],                         // Rosa Master
  discadorPJdesde: '2026-12-01',        // PJ entra no discador nesta data (antes: cobrança manual; base fixa em data/baseline-pj.js)
  recuperacaoPorPagamentosDesde: '2026-12-01', // a partir daqui a recuperação também é calculada pelos pagamentos (em paralelo à da planilha)
  mensalidadesEmAtraso: 3,              // contingente = 3 mensalidades em atraso

  /* Feriados que empurram o crédito no extrato para o próximo dia útil (inclui os do Ceará) */
  feriados: ['2026-01-01', '2026-02-16', '2026-02-17', '2026-03-19', '2026-03-25', '2026-04-03', '2026-04-13', '2026-04-21',
             '2026-05-01', '2026-06-04', '2026-09-07', '2026-10-12', '2026-11-02', '2026-11-20', '2026-12-25',
             // 2027 (nacionais + Ceará: 19/03 São José, 25/03 Data Magna, 13/04). Conferir a cada ano.
             '2027-01-01', '2027-02-08', '2027-02-09', '2027-03-19', '2027-03-25', '2027-03-26', '2027-04-13', '2027-04-21',
             '2027-05-27', '2027-09-07', '2027-10-12', '2027-11-02', '2027-11-15', '2027-11-20', '2027-12-25'],
};
