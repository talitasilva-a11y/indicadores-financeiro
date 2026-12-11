# Indicadores financeiros – Agility Soluções (Contas a Receber)

Painel (dashboard) estático em HTML + JavaScript, organizado em páginas por tema: **Visão geral**, **Receita e segmentos** (PF, PJ, Grupo Brisanet, SVA e ticket das novas vendas), **Clientes PJ**, **Risco e recuperação** (inadimplência, SPC, descontos e equipamentos), **Cobrança** (tempo até pagar por voz e chat), **Contingentes**, **Crescimento e retenção** (instalações, cancelamentos, churn, permanência e CLV), **Ritmo e cruzamentos** (inclui o mês em andamento) e **Dados**. Cada página tem indicadores com minigráfico, gráficos em grade e tabelas que abrem em "Ver tabela". O botão de **relatório em PDF** gera páginas de painel em paisagem.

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

## Cobrança: pagamentos, clientes sem código e régua
- Só conta como pago quem tem **pagamento maior que R$ 0,00** na ARRECADAÇÃO DETALHADA depois de entrar na lista (pagamento de R$ 0,00 não é dinheiro que entrou).
- Cliente da lista **sem código** também conta como pago se o nome aparece na ARRECADAÇÃO DETALHADA (inclusive em linhas sem código). A coluna `pago_por_nome` da aba SITE_COBRANCA marca como foi achado: `1` = mesmo nome, `2` = nome parecido (sem LTDA/ME e em outra ordem), só quando único.
- **Depois de mudar o `.gs`, cole a versão nova no Apps Script e rode `atualizarAbasDoSite`** (ou rode `build_dados.py`) para a aba SITE_COBRANCA ganhar a coluna nova. Sem isso, os clientes sem código continuam sem pagamento.
- A página **Régua de cobrança** mostra as etapas e faixas e o resultado por faixa de atraso. Para medir cada etapa (SMS em D+1, aviso de bloqueio, bloqueio) faltam a data de vencimento da fatura e os disparos de SMS e e-mail.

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
O botão **Gerar relatório em PDF** (A4 paisagem, mesma fonte e visual do site) abre uma janela:
- **Resumido**: indicadores, alertas e os principais gráficos de cada tema (visão geral, clientes PJ, risco e recuperação, cobrança, contingentes, crescimento e retenção). O que entra no resumo é definido em `RESUMO`, no `js/app.js`.
- **Completo**: todas as páginas do painel, com gráficos e tabelas.
- **Personalizado**: você marca as seções e escolhe se quer as tabelas de apoio.

Em qualquer modo dá para incluir o cruzamento escolhido na página *Ritmo e cruzamentos*. A biblioteca do PDF (jsPDF), as logos e a fonte Exo só são carregadas na hora de gerar, para o painel abrir mais leve.

## 4. Regras usadas
- **Arrecadação oficial:** soma diária da aba **EXTRATO** (boleto + transferência e cartão). Quando difere da aba FINANCEIRO, o site usa o EXTRATO e avisa na página *Dados*. A aba ARRECADAÇÃO DETALHADA serve só às análises por cliente.
- **Grupo Brisanet** (códigos 154, 11239, 16306) e **SVA** (código 17123): percentuais sobre o total da FINANCEIRO; só são identificados, a arrecadação não é desmembrada.
- **PJ de fim de mês:** o crédito no extrato cai no próximo dia útil (fim de semana e feriados empurram; feriados em `js/config.js`, inclusive 19/03, 25/03 e 13/04 do Ceará). Só são destacados; o total do mês não muda.
- **Contingentes:** cada cancelamento do cliente é um episódio (pode pagar, reativar, virar contingente e cancelar de novo). A perda conta do mês seguinte ao último pagamento até o cancelamento (sem pagamento na base, 3 mensalidades). Depois: *pagou a dívida* (pagou em 1 mês), *reativou* (pagou em 2 ou mais meses) ou *sem pagamento*. O valor pago é limitado à dívida. A coluna `contingente` da aba ASSINATURAS é o estoque no fim do mês.
- **Permanência:** meses entre a data de ativação e a de cancelamento. **CLV:** como está na planilha.
- **Cores:** roxo = positivo ou melhoria; laranja = negativo ou piora. **Reais** sempre com centavos; só os eixos dos gráficos são abreviados. Médias são sempre médias simples.
- O site ignora tudo antes de jan/2026.
- **Cobrança** (página *Cobrança*): para cada cliente da lista de inadimplentes (a partir de 13/11), conta os dias entre a primeira cobrança (voz ou chat) e o primeiro pagamento na ARRECADAÇÃO DETALHADA. O cliente é ligado à lista pelo nome (PF: id da `DISCADOR VOZ`, ou telefone do chat → id da voz); quem não tem código identificável fica fora das taxas. Tudo em **média simples** (nunca mediana). As taxas "em até 3/7 dias" só contam clientes com esse tempo de acompanhamento. O pagamento é atribuído ao canal da última cobrança feita até o dia do pagamento. PJ não passa pelo discador e aparece à parte. A aba `SITE_COBRANCA` é anônima: sem nome, documento nem telefone.
- **Cards de indicador:** o valor grande é o do mês mais recente com dado oficial (ou o mês vigente, quando há acumulado do extrato), com a variação contra o mês anterior, o total do período e a média mensal. O **mês vigente** (ex.: novembro) mostra o acumulado do extrato, a comparação com o mês anterior no mesmo dia e a projeção de fechamento pela curva média dos meses completos.
- **Ticket das novas vendas:** mensalidade e instalação ficam **separadas** para PF e PJ (nunca somadas). A coluna `ticket_pf`/`ticket_pj` da planilha, que soma instalação e mensalidade, não é usada.
- **Pico de cancelamentos:** mês com pelo menos 2× a média dos outros meses (e 50 placas a mais). Se um cliente concentra 30% ou mais, ele é destacado; senão, o destaque mostra o motivo, o plano e a cidade que mais pesam.
- **PF sem cobrança:** cada cliente da `SITE_COBRANCA` traz três marcas anônimas (`no_spc`, `cancelado`, `contingente`), calculadas pelo nome na hora de gerar a aba (o nome nunca sai). A página *Cobrança* usa isso para explicar quem não foi cobrado: já no SPC, já cancelado, ou sem nenhuma das duas marcas.
- **Contingentes (cards):** os cancelamentos por contingência se dividem em *pagaram a dívida*, *reativaram* e *sem pagamento depois* (somam o total). Dívida estimada = recuperada + sem recuperação.
- **Cartão e boleto:** vêm sempre da aba EXTRATO (soma diária), inclusive no mês em andamento.
- **A data do pagamento é a do crédito no extrato**: quem paga num dia pode ser creditado no seguinte, então prazos de 0 a 3 dias podem incluir pagamentos feitos antes da cobrança.
- **Avisos de qualidade:** mensalidade zero em cancelamento de **POC** não é erro.

## 5. Estrutura
`index.html` · `css/estilo.css` · `js/config.js` (ajustes) · `js/model.js` (cálculos) · `js/charts.js` (gráficos em SVG) · `js/app.js` (páginas) · `js/pdf.js` · `js/logos.js` (só no PDF) · `data/dados.js` · `lib/` (d3 mínimo, jsPDF e autotable) · `assets/` (logos e `fonts/` com a Exo) · `ferramentas/build_dados.py` · `ferramentas/verificar_privacidade.py` · `ferramentas/atualizar-abas-do-site.gs` · `ferramentas/d3-minimo/` (como refazer o `lib/d3.min.js`) · `tests/` · `.github/workflows/testes.yml` · `.gitignore`

**Fonte:** Exo, hospedada em `assets/fonts` (licença OFL em `LICENSE-Exo-OFL.txt`); o site não depende do Google Fonts. As TTF são usadas só dentro do PDF.

## Testes
```
node --test
python3 -m unittest discover -s tests
```
Os testes cobrem o modelo (EXTRATO, mês vigente, tickets separados, pico de cancelamentos, cobrança), o script do Google Sheets rodado em Node (cabeçalhos, SITE_EXTRATO, SITE_COBRANCA anônima) e a verificação de privacidade. O GitHub roda os mesmos testes a cada envio (`.github/workflows/testes.yml`).

## 6. Manutenção anual
- **Feriados** (`js/config.js` → `feriados`): estão preenchidos até 31/12/2027 (nacionais + Ceará: 19/03, 25/03 e 13/04). Em dezembro de 2027, acrescente os de 2028; sem isso, o crédito de PJ de fim de mês não é empurrado para o próximo dia útil e o aviso de "pagamentos que podem entrar no mês seguinte" perde precisão.
- **Mês inicial** (`inicio`): hoje `2026-01`. Os trimestres são agrupados por ano (`1º tri/26`, `1º tri/27`…), então dá para manter 2026 e 2027 juntos.
- **Códigos do Grupo Brisanet e SVA** (`grupoBrisanet`, `sva`): conferir se entrou algum cliente novo no grupo.


## Novidades desta versão

- **Mês em andamento** (ex.: novembro) fica fora dos meses fechados; aparece como barra tracejada e com projeção.
- **Projeção do mês**: ritmo (acumulado ÷ parcela média do mês) e ritmo ajustado por instalações e cancelamentos (primeira fatura = ticket da instalação + mensalidade, fatura gerada 10 dias antes do vencimento, Brisanet paga 2 meses depois com R$ 250,00 + R$ 79,90). O painel mostra os dois e o teste retroativo; o padrão é o de menor erro no dia mais próximo.
- **Rótulos dos gráficos: todos ou nenhum.** O planejador (`js/charts.js`, `planeja`) tenta acima, compacto, dentro da barra e na vertical; se não couber em todas as colunas, não escreve nenhum.
- **Cobrança PF e PJ** com os mesmos indicadores. A foto do PJ antes do discador está em `data/baseline-pj.js` (não editar); a data de início do discador PJ e da recuperação por pagamentos fica em `js/config.js` (`discadorPJdesde`, `recuperacaoPorPagamentosDesde`).
- Tabelas PJ e de R$ 0,00 têm seletor de mês (padrão: mês vigente).
