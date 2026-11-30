# Indicadores financeiros – Agility Soluções (Contas a Receber)

Painel (dashboard) estático em HTML + JavaScript, organizado em páginas por abas: visão geral, Grupo Brisanet e SVA, clientes PJ, pessoa física, contingentes, carteira, permanência e CLV, descontos/perdas/SPC, ritmo do mês, cruzamentos e dados. Cada página tem indicadores com minigráfico, gráficos em grade e tabelas que abrem em "Ver tabela". O botão de **relatório em PDF** gera páginas de painel em paisagem.

## 1. Publicar no GitHub (passo a passo)

### Pelo navegador (não precisa instalar nada)
1. Entre em https://github.com e faça login.
2. Clique no **+** (canto superior direito) → **New repository**.
3. Em *Repository name*, escreva por exemplo `indicadores-financeiros`. Escolha **Public** (o GitHub Pages grátis exige repositório público; em repositório privado ele só funciona em plano pago). Clique em **Create repository**.
4. Descompacte o arquivo `site-financeiro-agility.zip` no seu computador.
5. Na página do repositório novo, clique em **uploading an existing file** (ou *Add file → Upload files*).
6. Abra a pasta descompactada, selecione **todo o conteúdo** (`index.html`, `README.md` e as pastas `css`, `js`, `lib`, `assets`, `data`, `ferramentas`) e **arraste para a janela do navegador**. Arraste as pastas, não o .zip. Espere terminar de carregar.
7. Role a página até o fim e clique em **Commit changes**.
8. Vá em **Settings → Pages**. Em *Build and deployment*, escolha **Deploy from a branch**; em *Branch*, **main** e **/(root)**; clique em **Save**.
9. Espere 1 a 2 minutos e atualize a página de Pages: aparece o endereço do site, no formato `https://SEU-USUARIO.github.io/indicadores-financeiros/`.
10. Abra o endereço e confira se os números aparecem.

### Pelo Git (terminal)
```
cd site-financeiro-agility
git init -b main
git add .
git commit -m "Site financeiro"
git remote add origin https://github.com/SEU-USUARIO/indicadores-financeiros.git
git push -u origin main
```
Depois, ative o Pages como no passo 8.

> **Privacidade:** repositório público = site e dados públicos. Os nomes de clientes (PF e PJ) já vão **mascarados** (3 primeiras letras de cada palavra) e sempre com o código. Nenhum nome completo é gravado nos arquivos.

## 2. Como atualizar os dados

### Opção A (automática): script do Google Sheets
1. Na planilha: *Extensões → Apps Script*. Apague o conteúdo e cole `ferramentas/atualizar-abas-do-site.gs`. Salve.
2. Execute `atualizarAbasDoSite` uma vez e autorize. Ele cria as abas **SITE_*** (nomes mascarados, permanência calculada, datas conferidas e a aba **SITE_AVISOS** com o que precisa ser corrigido). As abas originais não são alteradas.
3. Menu **Site financeiro → Ativar atualização automática (a cada hora)**.
4. Em cada aba `SITE_*`: *Arquivo → Compartilhar → Publicar na Web → escolher a aba → CSV → Publicar*. Cole os links em `js/config.js` (campo `csv`) e troque `modo: 'local'` por `modo: 'csv'`. Para subir a mudança no GitHub: abra `js/config.js` no repositório, clique no lápis (editar), cole e faça *Commit changes*.
5. Pronto: ao incluir um mês novo na planilha, o site mostra o mês novo sozinho, sem rodar nada.

### Opção B (manual): arquivo local
1. Baixe a planilha em .xlsx (*Arquivo → Fazer download → Microsoft Excel*).
2. Rode `python3 ferramentas/build_dados.py caminho/da/planilha.xlsx` (precisa de Python com `pandas` e `openpyxl`).
3. No GitHub, abra a pasta `data` e use *Add file → Upload files* para substituir o `dados.js`.

As duas opções fazem o mesmo tratamento: máscara de nomes, permanência, conferência de datas, códigos inválidos, números salvos como texto, cidades com estado divergente e marcação do SPC. Tudo que precisa de correção aparece na seção **Qualidade dos dados** do site, com aba, linha e código.

## 3. Relatório em PDF
O botão **Gerar relatório em PDF** abre uma janela:
- **Executivo** (5 páginas de painel em paisagem): visão geral (indicadores com minigráfico, gráficos, o que mudou e pontos de atenção), clientes PJ, contingentes, carteira/descontos/perdas e leitura dos cruzamentos.
- **Completo**: todas as páginas do painel, com gráficos e tabelas.
- **Personalizado**: você marca as seções e escolhe se quer as tabelas de apoio.

Em qualquer modo dá para incluir o cruzamento escolhido na seção **Cruzamentos e leitura** (dois indicadores comparados em índice base 100, com a leitura).

## 4. Regras usadas
- **Arrecadação oficial:** aba FINANCEIRO (dados do extrato). A aba ARRECADAÇÃO DETALHADA serve só às análises por cliente.
- **Grupo Brisanet** (códigos 154, 11239, 16306) e **SVA** (código 17123): percentuais sobre o total da FINANCEIRO; só são identificados, a arrecadação não é desmembrada.
- **PJ de fim de mês:** o crédito no extrato cai no próximo dia útil (fim de semana e feriados empurram; feriados em `js/config.js`, inclusive 19/03, 25/03 e 13/04 do Ceará). Só são destacados; o total do mês não muda.
- **Contingentes:** cada cancelamento do cliente é um episódio (pode pagar, reativar, virar contingente e cancelar de novo). A perda conta do mês seguinte ao último pagamento até o cancelamento (sem pagamento na base, 3 mensalidades). Depois: *pagou a dívida* (pagou em 1 mês), *reativou* (pagou em 2 ou mais meses) ou *sem pagamento*. O valor pago é limitado à dívida. A coluna `contingente` da aba ASSINATURAS é o estoque no fim do mês.
- **Permanência:** meses entre a data de ativação e a de cancelamento. **CLV:** como está na planilha.
- **Cores:** roxo = positivo ou melhoria; laranja = negativo ou piora. **Reais** sempre com centavos; só os eixos dos gráficos são abreviados. Médias são sempre médias simples.
- O site ignora tudo antes de jan/2026.

## 5. Estrutura
`index.html` · `css/estilo.css` · `js/config.js` (ajustes) · `js/model.js` (cálculos) · `js/charts.js` · `js/app.js` · `js/pdf.js` · `data/dados.js` · `lib/` (d3, jsPDF) · `assets/` (logos) · `ferramentas/build_dados.py` · `ferramentas/atualizar-abas-do-site.gs`
