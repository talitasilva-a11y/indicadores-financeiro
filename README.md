# Indicadores financeiros – Agility Soluções (Contas a Receber)

Painel (dashboard) estático em HTML + JavaScript, organizado em páginas por abas: visão geral, Grupo Brisanet e SVA, clientes PJ, pessoa física, contingentes, carteira, cobrança (tempo até pagar por voz e chat), permanência e CLV, descontos/perdas/SPC, ritmo do mês, cruzamentos e dados. Cada página tem indicadores com minigráfico, gráficos em grade e tabelas que abrem em "Ver tabela". O botão de **relatório em PDF** gera páginas de painel em paisagem.

## 1. Publicação (GitHub Pages)
O site é estático e fica no repositório `talitasilva-a11y/indicadores-financeiro`.
1. Em **Settings → Pages**, escolha **Deploy from a branch**, branch **main** e pasta **/(root)**, e salve.
2. Em 1 a 2 minutos o endereço aparece na própria página de Pages. Abra e confira se os números aparecem.
3. Para publicar uma mudança, faça o commit na branch **main** (pelo navegador: *Add file → Upload files*, ou pelo Git).

> **Privacidade:** o repositório é público, então site e dados são públicos. Por isso:
> - os nomes de clientes (PF e PJ) vão **mascarados** (3 primeiras letras de cada palavra) e sempre com o código;
> - placa, serial de equipamento, documentos (CPF/CNPJ), telefone, e-mail e justificativas **nunca** vão para os arquivos do site;
> - o `build_dados.py` roda `ferramentas/verificar_privacidade.py` **antes** de gravar o `dados.js` e **se recusa a gravar** se achar nome sem máscara, documento, placa, e-mail ou telefone;
> - o `.gitignore` bloqueia planilhas (`.xlsx`, `.csv`…) e as pastas `inadimplentes*/`, `discador*/`, `listas/` e `privado/`. **Nunca suba a planilha original nem a lista do discador para o repositório.**

## 2. Como atualizar os dados

### Opção A (automática): planilha publicada + script do Google Sheets
O site lê as abas `SITE_*` publicadas da planilha e se atualiza sozinho. Passo a passo (uma vez):
1. Na planilha: *Extensões → Apps Script*. Apague o conteúdo e cole `ferramentas/atualizar-abas-do-site.gs`. Salve.
2. Execute `atualizarAbasDoSite` uma vez e autorize. Ele cria as abas **SITE_*** (nomes mascarados, permanência calculada, datas conferidas, **SITE_EXTRATO**, **SITE_COBRANCA** e **SITE_AVISOS** com o que precisa ser corrigido). As abas originais não são alteradas.
3. Menu **Site financeiro → Ativar atualização automática (a cada 10 minutos)**. A cada 10 minutos o script confere a planilha e só refaz as abas `SITE_*` se algo mudou.
4. Publique **cada aba SITE_\* separadamente**: *Arquivo → Compartilhar → Publicar na Web → escolher a aba (não "Documento inteiro") → CSV → Publicar*. Deixe marcada a opção de republicar automaticamente quando houver alterações. O Google leva alguns minutos para refletir a mudança.
5. Cole os links em `js/config.js` (lista `csv`, **a ordem não importa**: o site reconhece cada aba pelo cabeçalho) e confirme `modo: 'auto'`. Cada link deve ter a forma `.../pub?gid=NÚMERO&single=true&output=csv`.
6. Pronto: ao colar uma lista nova, lançar pagamentos ou incluir um mês, o painel atualiza sozinho a cada 10 minutos (e no botão *Atualizar dados*), sem perder o período e a página escolhidos.

**Segurança:** `INADIMPLÊNCIA DETALHADA`, `DISCADOR VOZ` e `DISCADOR CHAT` têm nome, telefone e documento sem máscara. **Nunca publique essas abas nem o documento inteiro.** Link sem `gid=...&single=true` (só `pub?output=csv`) costuma indicar que o documento inteiro foi publicado: nesse caso, em *Publicar na Web*, pare a publicação e publique só as abas `SITE_*`. Quem tem a chave `2PACX-...` do link do documento inteiro consegue ler qualquer aba.

**Modos** (`modo` em `js/config.js`): `auto` (recomendado) usa a planilha e, se alguma aba falhar, completa com a cópia de `data/dados.js` e avisa no rodapé; `csv` lê só a planilha e mostra erro se falhar; `local` lê só o `dados.js`.

### Opção B (manual): arquivo local
1. Baixe a planilha em .xlsx (*Arquivo → Fazer download → Microsoft Excel*).
2. Rode `python3 ferramentas/build_dados.py caminho/da/planilha.xlsx` (precisa de Python com `pandas` e `openpyxl`). Se faltar uma coluna esperada, o script para com uma mensagem dizendo qual (ele nunca descarta dados em silêncio). Os cabeçalhos de `ARRECADAÇÃO DETALHADA` aceitam `Data do pagamento` ou `Pagamento`, e `Valor` ou `Valor (R$)`.
3. Se aparecer a mensagem `PRIVACIDADE: dados.js NÃO foi gravado`, corrija a origem na planilha (a lista de problemas é mostrada). Para conferir um `dados.js` já gerado: `python3 ferramentas/verificar_privacidade.py`.
4. No GitHub, abra a pasta `data` e use *Add file → Upload files* para substituir o `dados.js`.

As duas opções fazem o mesmo tratamento: máscara de nomes, permanência, conferência de datas, códigos inválidos, números salvos como texto, cidades com estado divergente e marcação do SPC. Tudo que precisa de correção aparece na seção **Qualidade dos dados** do site, com aba, linha e código.

## 3. Relatório em PDF
O botão **Gerar relatório em PDF** abre uma janela:
- **Executivo** (5 páginas de painel em paisagem): visão geral (indicadores com minigráfico, gráficos, o que mudou e pontos de atenção), clientes PJ, contingentes, carteira/descontos/perdas e leitura dos cruzamentos.
- **Completo**: todas as páginas do painel, com gráficos e tabelas.
- **Personalizado**: você marca as seções e escolhe se quer as tabelas de apoio.

Em qualquer modo dá para incluir o cruzamento escolhido na seção **Cruzamentos e leitura** (dois indicadores comparados em índice base 100, com a leitura).

## 4. Regras usadas
- **Arrecadação oficial:** soma diária da aba **EXTRATO** (boleto + transferência e cartão). Quando difere da aba FINANCEIRO, o site usa o EXTRATO e avisa na página *Dados*. A aba ARRECADAÇÃO DETALHADA serve só às análises por cliente.
- **Grupo Brisanet** (códigos 154, 11239, 16306) e **SVA** (código 17123): percentuais sobre o total da FINANCEIRO; só são identificados, a arrecadação não é desmembrada.
- **PJ de fim de mês:** o crédito no extrato cai no próximo dia útil (fim de semana e feriados empurram; feriados em `js/config.js`, inclusive 19/03, 25/03 e 13/04 do Ceará). Só são destacados; o total do mês não muda.
- **Contingentes:** cada cancelamento do cliente é um episódio (pode pagar, reativar, virar contingente e cancelar de novo). A perda conta do mês seguinte ao último pagamento até o cancelamento (sem pagamento na base, 3 mensalidades). Depois: *pagou a dívida* (pagou em 1 mês), *reativou* (pagou em 2 ou mais meses) ou *sem pagamento*. O valor pago é limitado à dívida. A coluna `contingente` da aba ASSINATURAS é o estoque no fim do mês.
- **Permanência:** meses entre a data de ativação e a de cancelamento. **CLV:** como está na planilha.
- **Cores:** roxo = positivo ou melhoria; laranja = negativo ou piora. **Reais** sempre com centavos; só os eixos dos gráficos são abreviados. Médias são sempre médias simples.
- O site ignora tudo antes de jan/2026.
- **Cobrança** (página *Cobrança*): para cada cliente da lista de inadimplentes (a partir de 13/11), conta os dias entre a primeira cobrança (voz ou chat) e o primeiro pagamento na ARRECADAÇÃO DETALHADA. O cliente é ligado à lista pelo nome (PF: id da `DISCADOR VOZ`, ou telefone do chat → id da voz); quem não tem código identificável fica fora das taxas. Tudo em **média simples** (nunca mediana). As taxas "em até 3/7 dias" só contam clientes com esse tempo de acompanhamento. O pagamento é atribuído ao canal da última cobrança feita até o dia do pagamento. PJ não passa pelo discador e aparece à parte. A aba `SITE_COBRANCA` é anônima: sem nome, documento nem telefone.
- **A data do pagamento é a do crédito no extrato**: quem paga num dia pode ser creditado no seguinte, então prazos de 0 a 3 dias podem incluir pagamentos feitos antes da cobrança.
- **Avisos de qualidade:** mensalidade zero em cancelamento de **POC** não é erro.

## 5. Estrutura
`index.html` · `css/estilo.css` · `js/config.js` (ajustes) · `js/model.js` (cálculos) · `js/charts.js` · `js/app.js` · `js/pdf.js` · `data/dados.js` · `lib/` (d3, jsPDF) · `assets/` (logos) · `ferramentas/build_dados.py` · `ferramentas/verificar_privacidade.py` · `ferramentas/atualizar-abas-do-site.gs` · `.gitignore`

## 6. Manutenção anual
- **Feriados** (`js/config.js` → `feriados`): estão preenchidos até 31/12/2027 (nacionais + Ceará: 19/03, 25/03 e 13/04). Em dezembro de 2027, acrescente os de 2028; sem isso, o crédito de PJ de fim de mês não é empurrado para o próximo dia útil e o aviso de "pagamentos que podem entrar no mês seguinte" perde precisão.
- **Mês inicial** (`inicio`): hoje `2026-01`. Os trimestres são agrupados por ano (`1º tri/26`, `1º tri/27`…), então dá para manter 2026 e 2027 juntos.
- **Códigos do Grupo Brisanet e SVA** (`grupoBrisanet`, `sva`): conferir se entrou algum cliente novo no grupo.
