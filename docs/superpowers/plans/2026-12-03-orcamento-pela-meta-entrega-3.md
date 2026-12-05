# Orçamento pela meta, entrega 3: Forecast

> **Para quem executa:** use superpowers:executing-plans, tarefa por tarefa. Passos com `- [ ]`.

**Objetivo:** um item "Forecast" no menu (grupo Execução) que responde: no ritmo atual o ano fecha em quanto, e
quanto preciso fazer por mês para bater a meta. Com custos e lucro, e um orçamento revisado ao lado do original.

**Arquitetura:** conta pura em `src/utils/calculos/forecast.ts` (sem React), tela em `src/components/Forecast.tsx`,
um campo novo opcional no plano salvo (`planData.orcamentoRevisado`) e um atualizador em `usePlanData.tsx`.
A leitura do "realizado do mês" passa a ser uma função só, usada pelo Forecast e pelo Comparativo DRE.

**Spec:** `docs/superpowers/specs/2026-12-03-orcamento-pela-meta-design.md`, seção 2.
**Nível:** Estrutural + Sensível (`src/hooks/usePlanData.tsx`). Ramo `feat/forecast`, sobre `feat/orcamento-pela-meta-2`.

## Restrições globais

- Acrescentar, nunca remover: o "Acompanhamento Mensal" e seus cartões de forecast ficam como estão.
- Nenhum número de plano existente muda nas telas que já existem, exceto a correção bruta/líquida da Tarefa 2.
- Plano antigo sem `orcamentoRevisado` abre igual a hoje (teste).
- Linha sem dado não é chutada: sem realizado, a tela pede para lançar no Acompanhamento Mensal (com link).
- Textos em português simples, sem jargão ("resultado antes do imposto de renda", não "EBITDA", nos textos novos).
- Ambiente: Node 24 (`npx -y -p node@24 node node_modules/vitest/vitest.mjs run <arquivos>`,
  `npx -y -p node@24 node node_modules/typescript/bin/tsc --noEmit`). `usePlanData.tsx` só por faixa de linhas.
  Arquivos com " 2" no nome são lixo do iCloud: não commitar; `git add` com caminhos explícitos.
- Teste de regressão só vale depois de visto falhando.

## Foco da revisão

1. Meses pulados (lançou jan e mar, não fev): fev não vira zero; entra pelo orçamento e a tela avisa quais faltam.
2. Nenhum mês lançado: sem ritmo, sem divisão por zero; a tela mostra a meta, o orçamento e o pedido de lançar.
3. Os 12 meses lançados: "quanto falta por mês" some; aparece o fechamento do ano contra a meta.
4. Sem meta digitada: compara com o orçamento e diz isso na tela; não inventa meta.
5. Valores absurdos ou negativos no orçamento revisado (texto, NaN, 1e20): normalizados como os demais campos
   (`LIMITE_MENSAL` de `orcamentoPelaMeta.ts`), nunca gravados crus.

---

### Tarefa 1: a conta do forecast

**Arquivos:** criar `src/utils/calculos/forecast.ts` e `forecast.test.ts`.

**Interfaces (produz):**

```ts
export interface LinhaDoMes { receita: number; custos: number; despesas: number }   // custos = variáveis + impostos
export type PorMes<T> = Partial<Record<Month, T>>;
export interface OrcamentoRevisado { receita?: MonthlyData; custos?: MonthlyData; despesas?: MonthlyData }

// Receita sempre BRUTA. Detalhe do DRE (receitaBruta, impostos, cmv, comissoes, fretes, custom_*, folha, aluguel,
// marketing, administrativo, operacional) ganha do campo simples (receitaRealizada, custosRealizados,
// despesasRealizadas). Sem receita lançada: null.
export function realizadoDoMes(track: MonthlyTrackingData | undefined, idsCustomVariaveis: string[], idsCustomFixos: string[]): LinhaDoMes | null;

export interface EntradaDoForecast {
  metaReceita?: MonthlyData;            // goals2026.financeiras.metaReceita
  metaLucro?: number;                   // goals2026.financeiras.metaLucroLiquido
  orcamento: PorMes<LinhaDoMes>;        // resumoDoCenario do cenário base
  realizado: PorMes<LinhaDoMes | null>;
  revisado?: OrcamentoRevisado;
  lucroLiquido: (receita: MonthlyData, resultado: MonthlyData) => MonthlyData;  // lucroLiquidoMensal já com os impostos
}
export interface Leitura { receita: number; custos: number; despesas: number; resultado: number; lucroLiquido: number }
export interface Forecast {
  temMeta: boolean; alvoDoAno: number;              // meta; sem meta, a receita do orçamento
  mesesLancados: Month[]; mesesPulados: Month[]; mesesRestantes: Month[]; ultimoMes: Month | null;
  realizado: Leitura; alvoAteOMes: number; pctDoAlvoAteOMes: number | null;
  peloOrcamento: Leitura;      // realizado + orçamento ORIGINAL do resto
  peloRevisado: Leitura | null;// realizado + revisado (mês sem revisão usa o original); null se nada revisado
  peloRitmo: Leitura | null;   // null sem mês lançado
  faltaPorMes: number | null;  // (alvo − realizado) ÷ meses restantes; null sem meses restantes; 0 se já bateu
  orcamentoPreviaPorMes: number | null;  // média do orçamento original nos meses restantes
  metaLucro: number | null;
}
export function calcularForecast(e: EntradaDoForecast): Forecast;
```

**Regras, com exemplos (viram testes):**

- Mês "lançado" = tem receita realizada. "Pulado" = sem lançamento, antes do último lançado. "Restante" = todos os
  não lançados (pulados inclusive): entram pelo orçamento.
- Exemplo da spec: meta 1.500.000 em 12 partes de 125.000 seria 500.000 até abril; use meta de jan-abr somando
  450.000 e o resto 1.050.000, orçamento = meta, realizado 410.000 até abril → `pctDoAlvoAteOMes` ≈ 91,1;
  `peloRitmo.receita` ≈ 1.366.667 (410.000 + 1.050.000 × 410/450); `faltaPorMes` = 136.250;
  `orcamentoPreviaPorMes` = 131.250.
- Ritmo da receita: orçamento de cada mês restante × (receita realizada ÷ receita orçada nos meses lançados).
  Orçamento dos meses lançados zerado → média mensal do realizado nos meses restantes.
- Ritmo dos custos: receita no ritmo × (custos realizados ÷ receita realizada); receita realizada zero → orçamento.
- Ritmo das despesas: orçamento × (despesas realizadas ÷ despesas orçadas nos meses lançados); denominador zero →
  média do realizado.
- `resultado` = receita − custos − despesas. `lucroLiquido` = soma de `e.lucroLiquido(receita mês a mês, resultado
  mês a mês)` com os 12 meses da leitura.
- Sem meta (total ≤ 0): `temMeta` false e o alvo é a receita anual do orçamento.
- Realizado já acima do alvo: `faltaPorMes` = 0.
- Revisado: valor não finito ou negativo é ignorado (usa o original); revisão em mês já lançado é ignorada.

- [ ] Escrever os testes (um por regra acima + os cinco do Foco da revisão que cabem aqui) e vê-los falhar
- [ ] Implementar
- [ ] Rodar os testes e o tsc
- [ ] Commit `feat: conta do forecast contra a meta`

### Tarefa 2: uma leitura só do realizado (corrige bruta × líquida)

**Arquivos:** `src/components/DreComparison.tsx` (linhas ~215-265) e seu teste (criar se não houver).

Hoje, sem detalhe lançado, o Comparativo DRE lê `receitaRealizada` como receita **líquida**; o Acompanhamento a
trata como **bruta**, com `custosRealizados` já incluindo impostos. Passa a valer a leitura do Acompanhamento:

- Receita bruta realizada = `receitaBruta ?? receitaRealizada`.
- Receita líquida realizada só aparece quando há `impostos` lançado; senão fica vazia.
- Margem de contribuição no caminho simples = receita bruta − `custosRealizados` (que já tem os impostos): o
  número da margem, do resultado e do lucro **não muda** em relação a hoje; muda só a linha em que a receita aparece.
- Exemplo: só `receitaRealizada: 100`, `custosRealizados: 40`, `despesasRealizadas: 30` → bruta 100, líquida
  vazia, margem 60, resultado 30 (iguais a hoje). Com `receitaBruta: 100, impostos: 10, cmv: 30` → líquida 90,
  margem 60.
- **Parada:** se a margem, o resultado ou o lucro de algum caso mudar, parar e reportar.

- [ ] Teste do caso simples vendo a receita na linha errada hoje (falha) · corrigir usando `realizadoDoMes` onde
  couber · testes · commit `fix: comparativo DRE lê a receita informada como bruta`

### Tarefa 3: orçamento revisado no plano

**Arquivos:** `src/types.ts` (`PlanData.orcamentoRevisado?: OrcamentoRevisado`; contexto:
`updateOrcamentoRevisado(mes: Month, campo: 'receita' | 'custos' | 'despesas', valor: string): void`),
`src/hooks/usePlanData.tsx` (ao lado de `updateReajusteMedio`; mesmo padrão de normalização e `LIMITE_MENSAL`),
teste do hook no padrão dos existentes.

- Valor vazio apaga a revisão daquele mês (volta ao original). Texto, NaN, negativo: não grava.
- Plano lido sem o campo, ou com o campo malformado (`null`, lista, texto): abre sem erro e sem revisão.
- Zerar o plano apaga a revisão.
- Admin vendo plano de cliente: seguir o que `updateReajusteMedio` faz hoje.

- [ ] Testes falhando · implementar · testes + tsc · commit `feat: orçamento revisado salvo no plano`

### Tarefa 4: a tela e o menu

**Arquivos:** criar `src/components/Forecast.tsx` e `Forecast.test.tsx`; `src/types.ts` (`View` ganha
`'forecast'`); `src/components/Sidebar.tsx` (item "Forecast" logo depois de "Acompanhamento Mensal");
`src/components/AreaDoPlano.tsx` (rota; passa `setCurrentView` para o link de lançar).

De cima para baixo:

1. **Resumo** (o quadro da spec):
   `Meta do ano` · `Realizado até {mês}` com "(meta até {mês}: X · N%)" · `No ritmo atual, o ano fecha em` com
   "Y abaixo/acima da meta" · `Para bater a meta, de {mês} a dezembro: Z por mês (o orçamento previa W)`.
   Sem meta: "Você ainda não definiu a meta do ano. Comparando com o orçamento." + link para Metas.
   Sem lançamento: só a meta, o orçamento e o botão "Lançar o realizado" (vai para `monthly-tracking`).
   Meses pulados: aviso "Faltam lançar: fev, mar. Entraram pelo orçamento."
   Ano completo: "O ano fechou em X: Y acima/abaixo da meta."
2. **Três leituras lado a lado** (tabela): colunas "Pelo orçamento", "Orçamento revisado" (só se houver), "No
   ritmo atual"; linhas Receita, Custos variáveis e impostos, Despesas fixas, Resultado antes do imposto de renda,
   Lucro líquido; última linha "Meta de lucro" quando houver, com a diferença.
3. **Rever o resto do ano:** tabela dos meses restantes com orçamento original (somente leitura) e três campos
   revisados (`CurrencyInput`, gravam em `updateOrcamentoRevisado`), e "Voltar ao original" por mês. Meses
   lançados aparecem com o realizado, sem campo.

Celular: as tabelas rolam na horizontal dentro do cartão (`overflow-x-auto`), sem estourar a página.

- [ ] Testes: o exemplo da spec renderiza os quatro números; sem meta; sem lançamento; meses pulados; ano
  completo; digitar uma revisão chama o atualizador; item aparece no menu e abre a tela
- [ ] Implementar · testes + tsc · commit `feat: tela de Forecast no menu`

## Paradas

- Se qualquer teste existente de `MonthlyTracking`, `PlanSummary`, relatórios ou `usePlanData` mudar de resultado,
  parar e reportar.
- Nada em `supabase/`. Nenhum passo exclusivo de humano nesta entrega.
