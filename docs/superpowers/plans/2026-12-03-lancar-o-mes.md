# Lançar o mês em um lugar só, com revisão do forecast (entrega 3 de "tudo conectado")

> **Para quem executa:** use superpowers:executing-plans, tarefa por tarefa. Passos com `- [ ]`.

**Spec:** `docs/superpowers/specs/2026-12-03-tudo-conectado-design.md`, "Entrega 3" (aprovada pelo Leonardo em
2026-12-03). **Ramo:** `feat/lancar-o-mes`. **Nível:** Estrutural (telas + contas puras; `usePlanData.tsx` só se
for inevitável, e aí vira Sensível: avise no relatório).

**Pedido, nas palavras dele:** "o acompanhamento mensal não fica meio estranho? O comparativo do DRE tem que ser a
tela de preenchimento, mas ela tá ruim... precisamos melhorar muito ela, e aqui permitir que tenha ajuste de
forecast se não bater os números, e aí a IA ajudar."

**Objetivo:** o Comparativo DRE abre num modo "Lançar o mês" (um mês por vez, orçado ao lado do realizado, Tab de
linha em linha); o Acompanhamento Mensal lê o mesmo dado; ao lançar um mês fora do orçado, a tela propõe rever o
resto do ano.

**Arquitetura:** o dado continua em `tracking2026[mes]` com as chaves de hoje (`receitaBruta`, `impostos`, `cmv`,
`comissoes`, `fretes`, `folha`, `aluguel`, `marketing`, `administrativo`, `operacional`, `custom_<id>`, e os três
simples `receitaRealizada`, `custosRealizados`, `despesasRealizadas`), lido por `realizadoDoMes`
(`src/utils/calculos/forecast.ts`), que passa a ser a ÚNICA leitura do realizado nas três telas (DRE,
Acompanhamento, Forecast). A revisão do resto do ano grava em `planData.orcamentoRevisado` por
`updateOrcamentoRevisado`, que já existe.

## Restrições globais

- **Nada do que já foi lançado muda de valor nem some.** A tabela do ano do DRE continua existindo (aba "Ver o
  ano"), com tudo o que tem hoje. Os três campos do Acompanhamento continuam.
- Nenhuma gravação ao abrir tela ou trocar de mês; campo atravessado com Tab sem digitar não grava (use
  `CurrencyInput` com `modoPlanilha`, feito na entrega da Coleta).
- A sugestão de revisão nunca é aplicada sozinha: o aluno aceita mês a mês ou todos, por clique.
- Sem dado, não inventa: mês sem orçado mostra "sem orçamento"; diferença percentual sem base mostra "—".
- Ambiente: `npx -y -p node@24 node node_modules/vitest/vitest.mjs run <arquivos>` e
  `npx -y -p node@24 node node_modules/typescript/bin/tsc --noEmit`. `usePlanData.tsx` e `geminiService.ts` só por
  faixa de linhas. Um comando por chamada. Arquivos com " 2" no nome são lixo do iCloud. Teste só vale visto falhando.

## Foco da revisão

1. Mês lançado só pelo resumo (3 números) e depois detalhado, e o contrário: o total mostrado é o mesmo nas três
   telas, e nada é somado duas vezes.
2. Lançamento misto (receita bruta + impostos + `custosRealizados`, sem CMV): hoje o DRE conta os impostos duas
   vezes na margem (registrado em `docs/LOG.md`, entrega do Forecast, "Em aberto"). Passa a contar uma, com teste.
3. Itens personalizados (`custom_<id>`) nulos, sem id, ou removidos do cenário depois de lançados.
4. Mês futuro, mês sem orçamento, ano inteiro sem lançamento: a tela abre e explica.
5. Sugestão de revisão quando só um mês foi lançado, quando o realizado é zero, e quando a receita ficou acima do orçado.

---

### Tarefa 1: uma leitura só do realizado, e a sugestão de revisão (contas puras)

**Arquivos:** `src/utils/calculos/forecast.ts` + teste; `src/utils/calculos/lancamentoDoMes.ts` (novo) + teste.

```ts
/** As linhas do lançamento, na ordem da tela, com o orçado e o realizado de um mês. */
export interface LinhaDoLancamento { chave: string; rotulo: string; grupo: 'receita' | 'impostos' | 'variaveis' | 'fixas';
  orcado: number | null; realizado: number | null; diferenca: number | null; diferencaPct: number | null; maiorEhMelhor: boolean }
export function linhasDoMes(projecao: ScenarioProjectionData | undefined, track: MonthlyTrackingData | undefined, mes: Month, aliquotaPct: number): LinhaDoLancamento[];
export interface ResultadoDoMes { receita: number; custos: number; despesas: number; resultado: number; margemPct: number | null }
export function resultadoOrcado(projecao, mes, aliquotaPct): ResultadoDoMes | null;
export function resultadoRealizado(track, idsVar: string[], idsFixos: string[]): ResultadoDoMes | null;   // em cima de realizadoDoMes
export interface SugestaoDeRevisao { fator: number; meses: { mes: Month; receita: number; custos: number; despesas: number }[]; motivo: string }
export function sugerirRevisao(orcamento: PorMes<LinhaDoMes>, realizado: PorMes<LinhaDoMes | null>): SugestaoDeRevisao | null;
```

- `sugerirRevisao`: fator = receita realizada acumulada ÷ receita orçada dos mesmos meses lançados, limitado a
  0,5..1,5. Para cada mês ainda não lançado: receita = orçado × fator; custos = orçado × fator (acompanham a
  venda, mesma regra do Forecast); despesas = orçado (fixas não mudam sozinhas). null quando não há mês lançado,
  não há mês restante, ou |fator − 1| ≤ 0,10 (só sugere com a receita MAIS de 10% fora, como diz a spec; exatamente
  10% não sugere).
- Exemplos: orçado 100.000/mês, custos 40.000, despesas 30.000; jan e fev realizados 80.000 e 84.000 → fator
  0,82; mar..dez: receita 82.000, custos 32.800, despesas 30.000; motivo "A receita lançada está 18% abaixo do
  orçado em 2 meses." Realizado 95.000 e 97.000 → null. Realizado 300.000 e 300.000 → fator 1,5 (limitado), e o
  motivo diz que foi limitado. Só dezembro restante → um mês.
- Lançamento misto: receita bruta 100.000, impostos 8.000, `custosRealizados` 40.000, sem CMV → custos 40.000
  (o total simples já inclui impostos), resultado 100.000 − 40.000 − despesas. Escreva o teste antes; se
  `realizadoDoMes` já dá isso, o defeito está só na conta do DRE (Tarefa 2).

- [ ] testes falhando · implementar · testes + tsc · commit `feat: linhas do lancamento do mes e sugestao de revisao`

### Tarefa 2: o Comparativo DRE vira "Lançar o mês"

**Arquivos:** `src/components/DreComparison.tsx` (ganha abas; a tabela atual vira a aba "Ver o ano", sem perder
nada), `src/components/dre/LancarOMes.tsx` (novo) + testes; `src/components/Sidebar.tsx` (o item passa a se chamar
"Lançar o mês (DRE)"; a `View` não muda).

Aba "Lançar o mês" (a que abre):
1. Mês: setas ‹ ›, e uma fileira de 12 bolinhas (lançado / não lançado / mês atual). Abre no primeiro mês não
   lançado do ano do plano.
2. Dois jeitos, com escolha lembrada por mês pelo que já foi lançado: **"Só o resumo"** (receita bruta, custos,
   despesas: grava `receitaBruta`, `custosRealizados`, `despesasRealizadas`) e **"Linha por linha"** (as linhas da
   Coleta, na mesma ordem e com os mesmos nomes, mais os itens personalizados do cenário).
3. Tabela de uma coluna de digitação: Linha | Orçado | Realizado (campo) | Diferença R$ | Diferença %. Tab e Enter
   descem para a linha de baixo; cor da diferença pelo `maiorEhMelhor`. Cabe em 1280px e no celular (as colunas de
   diferença somem abaixo de 640px e aparecem sob o campo).
4. Rodapé "Resultado de {mês}": receita, custos, despesas, resultado e margem, orçado × realizado, por
   `resultadoOrcado` / `resultadoRealizado`.
5. Trocar de "linha por linha" para "só o resumo" num mês que tem detalhe: aviso "Este mês já tem lançamento
   linha por linha. O resumo mostra o total dele; para mudar, edite as linhas." (os três campos ficam só de
   leitura). Nada é apagado.
6. Cartão "Rever o resto do ano" (Tarefa 3) quando `sugerirRevisao` não é null.

A conta da margem do DRE (aba "Ver o ano") passa a sair de `realizadoDoMes`/`resultadoRealizado`, eliminando a
dupla contagem do lançamento misto. Teste com o exemplo da Tarefa 1; os números dos demais casos não mudam
(teste de caracterização antes de mexer: fotografe os cartões e totais com 3 planos de exemplo).

- [ ] testes falhando · implementar · testes + tsc · commit `feat: lancar o mes no comparativo DRE`

### Tarefa 3: rever o resto do ano, e o Acompanhamento lendo o mesmo dado

**Arquivos:** `src/components/dre/ReverORestoDoAno.tsx` (novo) + teste; `src/components/MonthlyTracking.tsx` + teste.

- Cartão "Rever o resto do ano": o motivo da sugestão, a tabela dos meses restantes (orçado → sugerido: receita,
  custos, despesas), "Aplicar em todos" e "Aplicar" por mês (chamam `updateOrcamentoRevisado(mes, campo, valor)`),
  "Ver no Forecast" (atalho), e "Pedir análise à IA", que chama `generateMonthlyAnalysis(mes)` (já existe) e mostra
  o texto com o mesmo componente seguro de markdown que o Acompanhamento usa. Mês que já tem revisão digitada
  mostra "já revisado: R$ X" e só é trocado por clique nele. A frase da tela diz que a sugestão é uma conta
  ("pelo ritmo dos meses lançados"), não uma previsão da IA.
- Acompanhamento Mensal: os três números de cada mês passam a vir de `realizadoDoMes` (assim quem lançou linha por
  linha vê o total). Mês lançado em detalhe: os três campos ficam só de leitura com "lançado linha por linha;
  editar em Lançar o mês" e atalho. Mês não lançado ou lançado pelo resumo: os campos continuam editáveis e gravam
  as mesmas chaves de hoje. O título perde o número fixo e vira "Acompanhamento mensal: gráficos e análise".

- [ ] testes falhando · implementar · suíte inteira + tsc · commit `feat: rever o resto do ano e acompanhamento na mesma leitura`

## Paradas

- Se unificar a leitura mudar o resultado de qualquer mês que NÃO seja o lançamento misto, pare e reporte com o exemplo.
- Não mexer no prompt nem em `geminiService.ts`.
