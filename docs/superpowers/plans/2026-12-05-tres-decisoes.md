# Três decisões do Leonardo — plano de implementação

> **Para quem executa:** use `executing-plans`. Um commit por parte. A parte 3 começa com uma investigação e uma **parada obrigatória** antes de escrever código.

**Aprovação:** Leonardo, 05/12/2026, "ok faz isso", sobre as recomendações explicadas na conversa: corrigir a 1, ligar a 2, dar as duas opções na 3. (A decisão 4, manter a tabela do ano do DRE unificada, não pede código.)

**Nível:** Normal + Sensível (a parte 3 toca `src/hooks/usePlanData.tsx`).

## Restrições globais

- Acrescentar, nunca remover: nenhum campo ou botão some da tela.
- Texto de tela em português simples, com acento.
- Regra de negócio com exemplo vira teste; teste de regressão só conta depois de visto falhando.
- Ler `usePlanData.tsx` e `CommercialPlanning.tsx` por faixa de linhas.
- Node 22 não roda o Vitest: `npx -y -p node@24 node node_modules/vitest/vitest.mjs run …` e `…/typescript/bin/tsc --noEmit`.
- Um comando simples por chamada; editar com a ferramenta de edição.

## Foco da revisão

1. Plano antigo com meta de rotatividade gravada como `0` de verdade (digitado) × campo nunca preenchido: só o primeiro ganha bônus.
2. Plano sem calendário salvo: o Plano de Execução ainda mostra um número de dias (o calendário padrão do ano do plano), nunca divisão por zero.
3. Ação já levada para Investimentos antes desta entrega: continua como compra de bem, sem duplicar.
4. Trocar o tipo do custo de uma ação já levada: o lançamento antigo sai de um lugar e entra no outro, sem ficar nos dois.

## Parte 1 — Meta de rotatividade em branco não soma bônus

`src/utils/calculos/analise.ts:105-114`: hoje `metas?.metaTurnover || 0` faz o campo vazio valer 0% e dar até 3 pontos.

- Vazio (`undefined`, `null`, `''`, não numérico) → `turnoverBonus = 0`, e o detalhe do bônus (`detalheDoBonus`) diz "sem meta de rotatividade".
- `0` digitado → conta como hoje.

Exemplos (viram testes): rotatividade atual 20%, meta vazia → 0 ponto; meta `0` → 3 pontos (teto); meta `16` → 2 pontos; meta `25` (pior que hoje) → 0; rotatividade atual 0 → 0.

**Parada:** se o campo vazio for gravado como `0` no plano (impossível distinguir de `0` digitado), pare e relate onde isso acontece.

Atualizar o aviso que a tela de Metas/Equipe já mostra sobre o campo vazio: deixa de dizer que soma pontos.

## Parte 2 — Plano de Execução usa os dias úteis do Calendário

`src/components/CommercialPlanning.tsx:76` (`executionData`) usa `salesFunnel.workingDays || 252`. Passa a usar o total de dias úteis do Calendário do ano do plano, pela mesma função que `CalendarioEEconomia.tsx:75` e o Ritmo diário usam (`diasUteisPorMes` + `calendarioSeguro`), somando os doze meses.

- O campo "Dias Úteis" do Funil de Vendas (linha 1063) continua existindo e continua valendo para as contas do próprio funil (linhas 813-815). Não mexer nelas.
- O texto da linha 1383 passa a dizer que a conta usa os dias úteis do Calendário, com o número, e mantém o atalho para o Calendário.
- Exemplo: calendário com 254 dias, funil com 252 → meta diária = mensal ÷ (254 ÷ 12). Total do calendário 0 ou inválido → cai em 252.

**Parada:** se o Plano de Execução dividir por mês (dias úteis de cada mês) em algum ponto, relate antes de mudar; aqui a mudança é só o total anual.

## Parte 3 — Custo da ação: compra de um bem ou gasto do ano

Hoje `levarAcaoParaInvestimentos` (`usePlanData.tsx:1911`) leva o custo (`howMuch`) para Investimentos.

**Primeiro investigue, sem escrever código, e PARE devolvendo a resposta:**
- Onde um "gasto do ano" que não é folha, nem marketing, nem imposto entra hoje no orçamento do ano do plano (linha de despesa na planilha financeira? linha personalizada de projeção? outro bloco)?
- Esse lugar entra no lucro dos cenários, no DRE e no Forecast?
- Proponha o desenho mais pequeno: o campo na ação (`tipoDoCusto: 'bem' | 'gasto'`, padrão `'bem'`), para onde o gasto vai, e como desfazer/trocar.

Só depois da resposta do orquestrador a parte 3 é implementada.

## Passos humanos

Nenhum.
