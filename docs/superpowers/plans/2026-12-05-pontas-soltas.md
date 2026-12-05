# Pontas soltas do "tudo conectado" — plano de implementação

> **Para quem executa:** use `executing-plans`. Um commit por tarefa. Leia `geminiService.ts`, `usePlanData.tsx` e `CommercialPlanning.tsx` por faixa de linhas.

**Origem:** auditoria de 05/12/2026 do desenho `docs/superpowers/specs/2026-12-03-tudo-conectado-design.md` contra o código. Leonardo, 05/12: "temos que fazer ainda o que não tem… executa".

**Base:** `feat/metas-okrs-ligados` + `fix/virada-do-ano`. **Nível:** Normal + Sensível (`src/services/geminiService.ts`).

## Restrições globais

- Plano existente abre com os mesmos números: nada aqui muda conta de orçamento, cenário ou DRE.
- Acrescentar, nunca remover: coluna, campo ou texto novo entra ao lado do que existe.
- Texto de tela em português simples, com acento. Linha sem dado pede preenchimento com atalho; nada de `NaN`/`Infinity`.
- Dado do plano pode vir estragado: só número ou texto vira número (use `num()` de `src/utils/calculos/impostos.ts`).
- Regra com exemplo vira teste; teste de regressão só conta depois de visto falhando.
- Node 22 não roda o Vitest: `npx -y -p node@24 node node_modules/vitest/vitest.mjs run …` e `…/typescript/bin/tsc --noEmit`.
- Um comando simples por chamada; editar com a ferramenta de edição. `semAnoFixo` reprova ano fixo no código.

## Foco da revisão

1. Ritmo sem vendedores ou sem leads: a coluna nova fica vazia com o motivo, sem dividir por zero.
2. Meta de retorno do treinamento vazia: o bônus da equipe dá exatamente o que dava antes.
3. Relatório de plano antigo, sem meta de receita ou de lucro: mostra a margem digitada como hoje, rotulada.
4. Dias e horas em Configurações e no Calendário: é o mesmo dado; mudar em um aparece no outro, sem duas cópias.
5. Impostos: plano com Detalhes preenchidos continua abrindo os Detalhes sozinho.

## Tarefa 1 — Ritmo diário: atendimentos por vendedor

`src/utils/calculos/ritmo.ts:55` e `RitmoDiario.tsx:181` mostram R$ por vendedor por dia. O desenho pede "atendimentos por vendedor". Acrescente a coluna "Atendimentos por vendedor por dia" = leads do dia ÷ vendedores (os mesmos leads e vendedores que a tela já usa). A coluna de R$ continua.

Exemplos: 40 leads por dia, 4 vendedores → 10; 0 vendedores → vazio com "informe os vendedores em Comercial e RH" e atalho; sem leads → vazio com o motivo.

## Tarefa 2 — Meta de retorno do treinamento tem onde digitar

`src/utils/calculos/analise.ts:106` lê `metaRoiTreinamento`, e nenhuma tela tem o campo. Em `GoalSetting.tsx`, no bloco de pessoas, ao lado de T&D: campo "Retorno esperado do treinamento", com a unidade que a conta usa (confira em `analise.ts` e nos testes dela) e uma frase dizendo o que ele faz no bônus da equipe. O botão "Definir as metas de pessoas" (`CommercialPlanning.tsx:552-554`) passa a levar a uma tela que tem o campo. Vazio = como hoje.

**Parada:** se a conta em `analise.ts` tratar vazio de um jeito que muda o bônus ao salvar o campo vazio (por exemplo `''` → 0 com efeito), pare e relate.

## Tarefa 3 — Relatório e prompts da IA usam a margem calculada

`src/components/reports/ReportPreview.tsx:464` e `geminiService.ts:403, 744` ainda leem a margem digitada. Passam a usar a mesma margem que a tela de Metas mostra (`metas.ts:62-63`: lucro ÷ receita das metas). Sem meta de receita ou de lucro: cai na digitada, e o relatório diz "margem informada".

Exemplo: receita 1.500.000, lucro 225.000, margem digitada antiga 20 → relatório e prompt mostram 15,0%.

## Tarefa 4 — Dias e horas de funcionamento também em Configurações

Hoje só no Calendário (`CalendarioEEconomia.tsx:188-242`). Em `Settings.tsx`, um bloco "Funcionamento da empresa" com os mesmos dois campos (dias por semana, horas por dia), lendo e gravando **o mesmo dado** pelo mesmo atualizador que o Calendário usa, e a frase "Usado no Calendário e no Ritmo diário", com atalho. Sem estado duplicado.

## Tarefa 5 — Impostos: o campo único primeiro, e a frase certa

- Em `Taxes.tsx`, a aba de configuração passa a abrir com o campo "Quanto de imposto você paga sobre cada R$ 100 que vende?" (`248-250`) **antes** do cartão "Resumo do Impacto Tributário" (`218-243`). Só a ordem muda; nada some.
- `Taxes.tsx:480` diz que os "valores pagos" servem "para a análise da IA", e a IA não os recebe. Passe a enviá-los em `getTaxRecommendation` (`geminiService.ts:222`): parâmetro opcional novo com os valores pagos do ano base e do anterior, incluídos no prompt só quando preenchidos; `Taxes.tsx:57-63` passa a mandar. A frase da tela fica verdadeira.
- A aba do Planejamento Financeiro continua "Investimentos e financiamentos de {ano}" (ela tem financiamentos; o nome atual é o certo). Nada a fazer.

## Condições de parada

- Qualquer mudança em número de orçamento, cenário, DRE ou bônus com os campos novos vazios.
- A da tarefa 2.

## Passos humanos

Nenhum.
