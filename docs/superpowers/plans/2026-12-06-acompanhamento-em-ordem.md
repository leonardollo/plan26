# Acompanhamento mês a mês em ordem e indicadores sem chute — plano de implementação

> **Para quem executa:** use `executing-plans`. Um commit por tarefa. Leia `usePlanData.tsx` por faixa de linhas.

**Origem:** Leonardo, 06/12/2026: "não tá fácil de entender a parte de onde preencho as informações mês a mês pra acompanhar" e "verifica tudo". Achados mostrados a ele; resposta: "ok".

**Base:** `main` depois das entregas do plano financeiro e dos impostos. **Nível:** Estrutural + Sensível (`usePlanData.tsx`).

## Achados (conferidos em `main` 0a71bcb)

- Menu "Execução": Acompanhamento Mensal (digita 3 totais), Forecast, Lançar o mês (DRE) (digita linha por linha). Dois lugares para digitar; o principal vem por último. "Ritmo: quanto por dia" está no bloco de Planejamento.
- `summary2025` (`usePlanData.tsx`, perto de `roiMarketing`): `roiMarketing = (receita líquida total − investimento) ÷ investimento` atribui toda a receita ao marketing; `ltv = ticket × 12 × 3` supõe 3 anos fixos; `custoColaboradorAno` usa `people.custos.folhaTotalAnual`, não a folha do financeiro.

## Restrições globais

- Acrescentar, nunca remover: nenhum dado lançado some; quem lançou os 3 totais continua vendo os 3 totais.
- O sistema não chuta: sem dado, "não medido" com atalho para onde informar.
- Texto de tela em português simples. Sem ano fixo. Node 24 para Vitest e tsc.
- Os ids das views não mudam (links e trilha dependem deles); mudam rótulos e ordem.

## Tarefa 1 — Menu e faixa de passos

`Sidebar.tsx`, bloco "Execução", nesta ordem e com estes rótulos: "1. Lançar o mês" (`dre-comparison`), "2. Como está o ano" (`monthly-tracking`), "3. Previsão de fechamento" (`forecast`), "4. Ritmo por dia" (`ritmo-diario`, sai do bloco de Planejamento). Componente novo `shared/PassosDaExecucao.tsx`: faixa com os quatro passos, o atual destacado, cada um clicável; vai no topo das quatro telas. Títulos das telas iguais aos rótulos.

## Tarefa 2 — Um lugar só para digitar

- `LancarOMes.tsx` ganha no topo a escolha "Jeito rápido (3 números)" / "Jeito detalhado (linha por linha)", gravando nos mesmos campos que as duas telas já usam (`updateTracking2026`; confira `origemDosTotais` e `gruposDetalhados` em `forecast.ts`, que já resolvem a convivência). Mês lançado linha por linha abre no detalhado; mês com só os totais abre no rápido.
- `MonthlyTracking.tsx`: o bloco de digitação continua existindo, mas recolhido sob "Corrigir os totais aqui", com a frase "O lugar de lançar é o passo 1" e o atalho. O resto da tela (comparativo, desvios, IA) fica igual.

**Parada:** se trocar de jeito num mês já lançado puder apagar ou duplicar valor, pare e relate o caso com números.

## Tarefa 3 — Indicadores (`usePlanData.tsx`, função pura nova em `indicadores.ts`)

- `roiMarketing`: (receita atribuída ao marketing − investimento) ÷ investimento, onde a receita atribuída vem da Coleta de marketing/canais, se existir o dado (ache com `git grep -n "receitaGerada\|receitaMarketing\|expectedRevenue"`); sem o dado, `null` e a tela mostra "não medido". **Parada:** se não existir nenhum campo de receita por marketing no ano base, pare e relate o que existe.
- `ltv`: ticket mensal × margem de contribuição % × tempo de vida em meses, com tempo de vida = 12 ÷ (clientes perdidos no ano ÷ média de clientes ativos). Sem `temBaseRetencao`, `ltv` e `relacaoLtvCac` ficam `null` e os alertas de LTV/CAC do Dashboard não disparam. Exemplo: ticket 10.000, margem 60%, 200 ativos, 40 perdidos → vida 60 meses → LTV 360.000.
- `custoColaboradorAno`: continua como está; quando `folhaTotalAnual` difere mais de 5% da folha do financeiro, a tela mostra "A folha em Pessoas (R$ X) não bate com a do financeiro (R$ Y)".
- Todo lugar que mostra esses indicadores (`git grep -n "roiMarketing\|relacaoLtvCac"`), inclusive o prompt da IA, trata `null` como "não medido".

**Muda número de plano existente:** ROI de marketing e LTV/CAC do ano base. Aprovado ("ok").

## Foco da revisão

1. Mês lançado antes desta entrega aparece igual nas três telas.
2. Trocar de jeito não perde valor.
3. `null` nunca vira `0`, `NaN` nem "0x" na tela, no relatório ou no prompt.
4. Trilha guiada e atalhos continuam levando às mesmas telas.
5. Celular: a faixa de passos não alarga a página.

## Passos humanos

Nenhum.
