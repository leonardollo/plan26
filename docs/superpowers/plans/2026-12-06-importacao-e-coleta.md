# Importação num lugar só e Coleta › Investimentos limpa — plano de implementação

> **Para quem executa:** use `executing-plans`. Um commit por tarefa. Leia `usePlanData.tsx` por faixa. Fatos de partida (arquivo:linha) em `docs/superpowers/plans/2026-12-06-fila-das-25.md`, seção "Entrega C".

**Origem:** Leonardo, 06/12/2026: "tem importar diagnóstico e importar levantamento, o que é esse outro? Em Coleta de Dados tem importar planilha e enviar levantamento, o que é isso? Tem em Coleta a aba Investimento, tá certo lá tudo? Esses investimentos 2027, por que tá aqui e tem a info também em Coleta?" Depois: "vê o que limpar pra não confundir" e "sim faz tudo".

**Nível:** Estrutural + Sensível (`usePlanData.tsx`). Limpeza autorizada: pode sair da tela; dado gravado nunca é apagado.

## Restrições globais

- Nenhum dado gravado é apagado nem migrado: campo que sai da tela continua no plano e no relatório onde já aparecia.
- Os ids das views não mudam (trilha, atalhos e links dependem deles).
- As três importações continuam funcionando exatamente como hoje (mesmas funções, mesma prévia); muda só por onde se chega e os nomes.
- Não mexa no gerador nem no formato da planilha, em `supabase/`, em `src/services/ia/`.
- Texto de tela em português simples. Sem ano fixo. Node 24 para Vitest e tsc.

## Tarefa 1 — Uma porta de entrada: "Trazer meus dados"

- Componente novo `src/components/TrazerMeusDados.tsx`, aberto pela view `importar-levantamento` ANTES do envio do arquivo (a tela de envio continua a mesma, logo abaixo ou num passo seguinte), com três cartões lado a lado, cada um com: nome, "o que é", "quando usar", "o que preenche" e o botão:
  1. **"Planilha de levantamento (Excel)"**: "A planilha de 9 abas que você baixa aqui, preenche e envia." Preenche: Coleta inteira, impostos, metas. Recomendada. → fluxo atual de `ImportarLevantamento.tsx`.
  2. **"Respostas do Diagnóstico"**: "O formulário de diagnóstico que você respondeu no site." Preenche: empresa, números resumidos, concorrência, SWOT. → view `import-dpe`.
  3. **"Colar números do Excel"**: "Para quem tem só a tabela financeira em outra planilha: copia e cola." Preenche: só Dados Financeiros. → abre o `PasteDataModal` de hoje.
- Menu (`Sidebar.tsx`): os dois itens "Importar levantamento (.xlsx)" e "Importar do Diagnóstico" viram UM item "Trazer meus dados" (view `importar-levantamento`). A view `import-dpe` continua existindo e acessível pelo cartão 2.
- `DataCollection.tsx:234-237`: os dois botões do topo viram um só, "Trazer meus dados", que leva à mesma tela; os atalhos do "Como se conecta" (`:248-249`) também.
- `CartaoDaTrilha.tsx:53` e qualquer outro atalho (`git grep -n "importar-levantamento\|import-dpe"`): mesmo rótulo.
- "Aba 2" em `DataCollection.tsx:160` vira "tela de Impostos".

**Parada:** se o `PasteDataModal` depender de estado interno da Coleta que impeça abri-lo de outra tela, o cartão 3 leva para a Coleta com o modal aberto (parâmetro de navegação); relate como ficou.

## Tarefa 2 — Coleta › Investimentos (`InvestmentDataSheet.tsx`, `usePlanData.tsx`)

- **Ciclo financeiro que não atualiza:** `updateInvestmentData` (`usePlanData.tsx:1325-1336`) passa a recalcular `workingCapital.cicloFinanceiro` = recebimento + estoque − pagamento sempre que um prazo muda, e quem lê (`LiquidityDashboard.tsx:111`, `usePlanData.tsx:1146`) passa a calcular na hora a partir dos três prazos (função pura `cicloFinanceiro(prazos)`), ignorando o valor gravado velho. Exemplo: 30, 10, 28 → 12 dias; prazos vazios → "não informado", não 0.
- **Título da aba e do bloco:** "Caixa e dívidas em 31/12/{anoBase}" com a frase "A foto do fim do ano: quanto tinha em caixa, quanto devia e em quantos dias recebe e paga. O que vai acontecer em {anoPlano} (compras, empréstimos novos, retiradas) fica em Planejamento Financeiro › Investimentos e financiamentos." com atalho.
- **Dois grupos separados:** "Dívidas" (curto e longo prazo, total = só dívida) e "Caixa" (saldo final). "Total Financiamento" deixa de somar aporte (`:63-65`).
- **Saem da tela** (dado fica gravado): "Aporte de Capital" (`aporteCapital`) e o bloco CAPEX (Máquinas, Software, P&D), que a própria tela diz que não entram em conta. No lugar, uma linha: "Compras e aportes de {anoPlano} entram em Planejamento Financeiro." com atalho. Se algum relatório mostra CAPEX ou aporte do ano base (`git grep -n "capex\|aporteCapital" -- src/components`), ele continua mostrando.
- Cada campo que fica ganha "para que serve" em uma frase (ex.: prazo de recebimento → "vira Contas a receber no balanço").
- Acentos (`:79-81, :85, :95, :128`).

## Tarefa 3 — Investimentos do ano do plano (`InvestimentosFinanciamentos2026.tsx`)

- No topo: "Aqui entra o que vai acontecer em {anoPlano}. A situação de 31/12/{anoBase} (caixa e dívidas) vem da Coleta." com atalho.
- Os três prazos: continuam editáveis aqui (é onde a conta os usa) com a frase "É o mesmo número da Coleta: mudar aqui muda lá." Na Coleta, a mesma frase ao contrário.
- A dívida atual (só leitura) ganha o atalho "Corrigir na Coleta".

## Tarefa 4 — Limpeza de código morto

- `src/components/reports/FinancialPlanReport.tsx`: confirme com `git grep -n FinancialPlanReport` que nada importa; apague o arquivo e o teste dele, se houver.

## Foco da revisão

1. Plano com `aporteCapital` e CAPEX gravados abre, salva e gera relatório sem perder os valores.
2. As três importações gravam exatamente o que gravavam (testes existentes continuam passando sem mudança de expectativa de dados).
3. Trilha guiada e atalhos antigos continuam chegando a uma tela que funciona.
4. Ciclo financeiro com prazo vazio, zero, texto: nunca `NaN`.
5. Celular: os três cartões empilham.

## O que sai da tela (para o LOG e para o dono)

Dois itens de menu viram um; dois botões da Coleta viram um; "Aporte de Capital" e CAPEX do ano base; o relatório sem uso.

## Passos humanos

Nenhum.
