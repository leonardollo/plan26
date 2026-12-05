# Orçamento pela meta, entrega 1: a meta manda na receita, com a ponte e o "Fecha?"

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** um modo de projeção "Partir da meta" em que a receita do cenário é a meta do aluno, com uma ponte que explica a diferença para o ano base e uma frase dizendo se a meta de lucro fecha.

**Architecture:** contas puras em `src/utils/calculos/orcamentoPelaMeta.ts`. `ScenarioInputMode` ganha `'meta'`; nos dois pontos em que os cenários são recalculados (`recalcularPlanoLido` e o efeito "AUTO-RECALCULATE CENÁRIOS" de `usePlanData.tsx`), cenário em modo `'meta'` usa a conta nova. O cenário base passa a ser salvo. A tela de Orçamento ganha o terceiro modo e dois cartões (ponte e "Fecha?").

**Tech Stack:** React 19, TypeScript, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-03-orcamento-pela-meta-design.md` (seções 1a, 1b, 1e, 5, 6). Os itens 1c, 1d, Forecast e boas-vindas são das entregas 2 e 3: **não fazer agora**.

## Global Constraints

- **Plano existente não muda de número.** Cenário em modo `'percentage'` ou `'manual'` calcula exatamente como hoje. Plano salvo sem os campos novos abre igual a hoje. Qualquer teste existente que mude de valor esperado é parada: reportar, não ajustar o teste.
- Nível Sensível: `src/hooks/usePlanData.tsx` é tocado só nos pontos listados na Task 2. Ler por faixa de linhas. Não tocar em `supabase/**`, `src/services/**` (exceto se a Task 2 provar necessário para salvar o cenário base; aí parar e reportar antes), `src/App.tsx`.
- Linha da ponte sem dado vale zero e a tela pede preenchimento. O sistema não inventa número.
- Dinheiro: sem arredondar nas contas; arredondar só na exibição (`formatCurrency` de `src/utils/formatters`).
- Textos de tela em português simples.
- Comandos com Node 24: `npx -y -p node@24 node node_modules/vitest/vitest.mjs run <arquivo>`, `npx -y -p node@24 node node_modules/typescript/bin/tsc --noEmit`, `npx -y -p node@24 node node_modules/vite/bin/vite.js build`.
- Um commit por tarefa na branch `feat/orcamento-pela-meta`; `git add` com caminhos explícitos; sem push.

## Review Focus

1. Plano antigo (sem `scenariosInputMode.X === 'meta'`, sem `cenarioBase`, sem `orcamentoPelaMeta`): projeções, plano financeiro e cenário base idênticos aos de hoje ao abrir, e abrir não dispara gravação.
2. Modo `'meta'` com meta vazia ou zerada: a projeção cai na conta por percentual (como hoje) e a tela diz "defina a meta"; nunca receita zero silenciosa.
3. Ano base sem receita, ou com meses zerados, no modo `'meta'`: sem divisão por zero, sem `NaN`/`Infinity` em nenhuma linha.
4. Trocar de `'meta'` para `'percentage'` e voltar: a projeção por percentual volta a ser a de antes; nada do modo meta "vaza".
5. Admin dentro do plano de um cliente: os cartões aparecem e funcionam igual; nenhum texto diz "sua meta" de forma que confunda (usar "meta do plano" quando `planoDeCliente`).

---

### Task 1: as contas

**Files:**
- Create: `src/utils/calculos/orcamentoPelaMeta.ts`, `src/utils/calculos/orcamentoPelaMeta.test.ts`

**Interfaces:**
- Consumes: `projetarCenario` (`./cenario`), `num`, `aliquotaDoAnoDoPlano` (`./impostos`), `calcularPlanoFinanceiro2026` (`./planoFinanceiro`), tipos de `src/types.ts`.
- Produces:
  ```ts
  /** Reparte a meta do ano pelos meses no desenho do ano base. */
  export function distribuirMeta(metaAnual: number, receitaBase: MonthlyData | undefined): MonthlyData;
  export const totalDoAno: (valores: MonthlyData | undefined) => number;
  /** Projeção em que a receita é a meta. Custos fixos como em projetarCenario (crescimento 0). */
  export function projetarPelaMeta(base: FinancialSheetData, metaReceita: MonthlyData, inflacaoPct: number,
      taxes: Partial<TaxesData>, anoPlano: number, custoContratacoes?: MonthlyData): ScenarioProjectionData;
  export type IdDaAlavanca = 'mercado' | 'preco' | 'clientesNovos' | 'clientesPerdidos' | 'produtividade';
  export interface LinhaDaPonte { id: IdDaAlavanca; rotulo: string; valor: number; temDado: boolean; explicacao: string; view: View }
  export interface EntradaDaPonte {
      receitaBase: number; meta: number;
      crescimentoMercadoPct: number | null; reajusteMedioPct: number | null;
      receitaDeClientesNovos: number | null;          // soma anual de leads × conversão × ticket dos Drivers
      clientesPerdidosNoAno: number | null; mediaDeClientesAtivos: number | null;
      ganhoDeProdutividadePct: number | null;
  }
  export interface Ponte { receitaBase: number; linhas: LinhaDaPonte[]; entregue: number; meta: number; faltaExplicar: number; semHistorico: boolean }
  export function ponteDaMeta(e: EntradaDaPonte): Ponte;
  export interface Fechamento { lucro: number; margemPct: number | null; metaLucro: number | null; falta: number | null; fecha: boolean | null }
  export function fechamentoDaMeta(lucroProjetado: number, receitaProjetada: number, metaLucro: number | null): Fechamento;
  ```

Regras (os exemplos viram testes, com estes números):

- `distribuirMeta(1_500_000, base)` com base somando 1.200.000: cada mês = 1.500.000 × base[m] ÷ 1.200.000; a soma dos 12 é 1.500.000 (tolerância 0,01).
  - Base sem receita (toda zero, `undefined`, `{}`): 12 partes iguais (125.000).
  - Base com meses zerados (ex.: jan–jun 0, jul–dez 100.000): meses com receita mantêm o desenho entre si; cada mês zerado recebe a média dos meses com receita; depois tudo é reescalado para somar a meta. No exemplo: 12 meses de 125.000.
  - `metaAnual` ≤ 0, `NaN`: todos os meses 0.
- `projetarPelaMeta`: `receitaBruta` = `metaReceita`. Impostos sobre faturamento = meta[m] × alíquota do ano do plano (mesma função que `projetarCenario` usa). Custos variáveis (`cmv`, `comissoes`, `fretes`, `customCustosVariaveis`): linha[m] = meta[m] × (total anual da linha no ano base ÷ receita anual do ano base); com receita anual do ano base = 0, a linha fica 0. Custos fixos e folha: idênticos a `projetarCenario(base, 0, inflacaoPct, taxes, anoPlano, custoContratacoes)` (chamar essa função e reaproveitar as linhas fixas, para não duplicar regra). Nenhum valor `NaN`/`Infinity`.
  - Exemplo: base receita 1.200.000 (100.000/mês), CMV 480.000; meta 150.000 em jan → CMV de jan = 60.000.
- `ponteDaMeta`:
  - mercado = receitaBase × pct ÷ 100 (negativo tira); preço = receitaBase × pct ÷ 100; clientesNovos = `receitaDeClientesNovos`; clientesPerdidos = −receitaBase × (perdidos ÷ média de ativos), limitado a −receitaBase; produtividade = receitaBase × pct ÷ 100.
  - `temDado` falso e valor 0 quando a entrada é `null` (para clientesPerdidos: quando qualquer dos dois é `null` ou a média é 0).
  - `entregue` = receitaBase + soma; `faltaExplicar` = meta − entregue (negativo = sobra).
  - Exemplo da spec: base 1.200.000, meta 1.500.000, mercado 4 → 48.000, preço 6 → 72.000, novos 162.000, perdidos 8 de média 100 → −96.000 (use estes números no teste; a spec ilustra com −60.000, que seria 5 de 100: teste os dois), produtividade 2 → 24.000. Sempre: soma das linhas + faltaExplicar = meta − receitaBase.
  - `semHistorico` = receitaBase ≤ 0: linhas todas zeradas com `temDado: false`, `faltaExplicar` = meta.
  - `view` de cada linha: mercado `strategic-analysis`, preço `scenario-planning` (o campo fica na própria ponte), clientesNovos `commercial-planning`, clientesPerdidos `data-collection`, produtividade `commercial-planning`.
- `fechamentoDaMeta(lucro, receita, metaLucro)`: `margemPct` = lucro ÷ receita × 100 (`null` se receita ≤ 0); `metaLucro` `null` ou ≤ 0 → `falta: null, fecha: null`; senão `falta` = max(0, metaLucro − lucro), `fecha` = lucro ≥ metaLucro.

- [ ] **Step 1:** escrever os testes acima (incluindo os casos 2 e 3 do Review Focus no nível da conta). **Step 2:** ver falhar. **Step 3:** implementar. **Step 4:** arquivo de teste + `tsc`. **Step 5:** commit `feat: contas do orçamento pela meta`.

### Task 2: o modo "meta" na conta central e o cenário base salvo

**Files:**
- Modify: `src/types.ts` (`ScenarioInputMode` = `'percentage' | 'manual' | 'meta'`; em `PlanData`: `cenarioBase?: ScenarioName` e `orcamentoPelaMeta?: { reajusteMedioPct: number | null }`; no tipo do contexto: `updateReajusteMedio: (valor: string) => void`)
- Modify: `src/hooks/usePlanData.tsx`, só nestes pontos: `recalcularPlanoLido` (~277-321), a carga (~474-500), o estado `baseScenario` (~365) e seu setter exposto, o efeito "AUTO-RECALCULATE CENÁRIOS" (~776-812) e a função que ele chama (`calculateScenarioProjection`), o `value` do contexto.
- Test: `src/hooks/usePlanData.test.tsx` (acrescentar um `describe('orçamento pela meta')`)

**Interfaces:**
- Consumes: `projetarPelaMeta`, `totalDoAno` (Task 1).
- Produces: `planData.scenariosInputMode[nome] === 'meta'` faz a projeção daquele cenário vir de `projetarPelaMeta(financialSheet, goals2026.financeiras.metaReceita, inflação, taxes, anoPlano, custoContratacoes)` **quando `totalDoAno(metaReceita) > 0`**; senão, a conta por percentual de hoje. `baseScenario` é lido de `planData.cenarioBase` na carga (ausente ou inválido → `'Conservador'`) e, ao trocar, grava em `planData.cenarioBase`. `updateReajusteMedio('6')` grava `planData.orcamentoPelaMeta.reajusteMedioPct = 6` (vazio → `null`, com o helper `numeroOuNulo` que já existe).

Cuidados:
- O efeito de recálculo precisa passar a depender de `JSON.stringify(goals2026.financeiras.metaReceita)`; conferir que isso não faz um plano sem modo meta regravar ao abrir (a comparação `JSON.stringify(newProjection) !== JSON.stringify(scenario.projection)` já protege; cobrir com teste).
- `recalcularPlanoLido` e o efeito têm de dar o mesmo resultado para o mesmo plano (hoje já são duas cópias da regra): extrair uma função pequena, fora do componente, `projecaoDoCenario(modo, ...)`, usada pelos dois.
- A trava de "plano recém-lido não é recalculado" (`acabouDeCarregar`) fica como está.

Testes (com o `montar()` que o arquivo já usa):
1. plano sem modo meta: projeções dos três cenários iguais às de antes da mudança para um plano de exemplo (fixar os números atuais num teste ANTES de alterar a conta, ver passar, e só então alterar);
2. modo meta no Conservador com `metaReceita` somando 1.500.000: `scenarios2026.Conservador.projection.receitaBruta` soma 1.500.000; Otimista e Disruptivo não mudam;
3. modo meta com meta vazia: projeção igual à do modo percentual;
4. mudar a meta com o modo meta ligado recalcula; mudar a meta com o modo percentual não muda nenhuma projeção;
5. `setBaseScenario('Otimista')` → `planData.cenarioBase === 'Otimista'`; carregar um plano salvo com `cenarioBase: 'Otimista'` → `baseScenario === 'Otimista'`; plano sem o campo → `'Conservador'`; valor inválido (`'X'`) → `'Conservador'`;
6. abrir um plano antigo não chama a gravação (o arquivo já tem testes desse tipo: seguir o mesmo padrão).

- [ ] **Step 1:** teste 1 (fotografia do comportamento atual) e ver passar. **Step 2:** testes 2-6, ver falhar. **Step 3:** implementar. **Step 4:** `usePlanData.test.tsx` + suíte inteira + `tsc`. **Step 5:** commit `feat: modo "partir da meta" na projeção e cenário base salvo`.

### Task 3: a tela

**Files:**
- Create: `src/components/orcamento/PonteDaMeta.tsx`, `src/components/orcamento/FechamentoDaMeta.tsx`, e seus `.test.tsx`
- Modify: `src/components/ScenarioPlanning.tsx` (terceiro botão no seletor "Modo de projeção", ~linha 265; renderiza os dois cartões quando o cenário aberto está em modo `'meta'`), `src/utils/trilha.ts` + teste (regra da etapa `orcamento`)

**Interfaces:**
- Consumes: Task 1 e Task 2; de `usePlan()`: `planData`, `goals2026`, `scenarios2026`, `taxes`, `summary2025`, `updateGoal` (ou o setter de meta mensal que `GoalSetting.tsx` usa: conferir o nome lá), `updateScenarioInputMode`, `updateReajusteMedio`, `anoPlano`, `anoBase`, `planoDeCliente`.
- Produces: `<PonteDaMeta cenario={ScenarioName} onIrPara?={(v: View) => void} />`, `<FechamentoDaMeta cenario={ScenarioName} />`.

Conteúdo:
- Seletor: "%" · "Manual" · "Partir da meta". Texto de ajuda de uma linha: "A receita deste cenário passa a ser a sua meta de receita."
- **PonteDaMeta:** campo "Meta de receita de {anoPlano}" (total anual) com o botão "Distribuir pelos meses como em {anoBase}" → grava `metaReceita` com `distribuirMeta`; mostra, abaixo, a tabela da ponte como no desenho da spec (seção 1b): receita do ano base, as cinco linhas (com "preencher" e link quando `temDado` é falso; a linha Preço tem o campo "reajuste médio %" ali mesmo), "O que as áreas entregam", "Meta", e "Falta explicar" (vermelho) ou "Sobra" (verde) ou "A meta está explicada" quando |falta| < 0,5% da meta. Sem histórico: aviso "Não há receita de {anoBase} para comparar; a meta foi repartida igualmente."
  - De onde vêm as entradas: `receitaBase` = soma de `financialSheet.receitaBruta.values2025`; mercado = `marketAnalysis.marketCompetition.taxaCrescimentoMercado`; clientes novos = soma, nos 12 meses, de `driverBasedPlanning.leadsQualificados[m] × taxaConversao[m] ÷ 100 × ticketMedio[m]` (conferir em `CommercialPlanning.tsx` ~827-856 se a taxa é guardada em % ou fração e usar a mesma conta; `null` se tudo zero); clientes perdidos = soma de `commercial.clientes.clientesPerdidos` e média de `totalClientesAtivos` dos meses > 0; produtividade = `analysis.peopleAnalytics.productivityGainFactor`.
  - Meta ainda não definida: só o campo da meta e a frase "Defina a meta para o orçamento partir dela. Enquanto isso, este cenário usa o crescimento em %."
- **FechamentoDaMeta:** lucro = soma anual da linha de lucro líquido de `calcularPlanoFinanceiro2026(projection do cenário, taxes, planData.investment, planData.investment2026).dre` (conferir o nome da linha em `planoFinanceiro.ts`); meta de lucro = `goals2026.financeiras.metaLucroLiquido`. Frases: "Com esta meta e estes custos, o lucro de {anoPlano} é R$ X (margem de Y%)." + "A meta de lucro, de R$ Z, fecha." | "Faltam R$ W para a meta de lucro de R$ Z." | "Defina a meta de lucro em Metas e Objetivos para saber se fecha."
- **Trilha:** a etapa `orcamento` fica "feita" também quando `numeros` está feita E algum cenário está em modo `'meta'` com meta de receita > 0 e |falta explicar| < 0,5% da meta (a função de `trilha.ts` recebe o plano salvo: calcular a ponte lá com as mesmas entradas; extrair `entradaDaPonte(plano)` para um lugar que a tela e a trilha usem, em `orcamentoPelaMeta.ts`). Modo meta com falta maior: "começada", `oQueFalta`: "explicar de onde vem o que falta para a meta".

Testes: seletor troca o modo; distribuir grava a meta com a soma certa; a ponte mostra as linhas, "preencher" nas sem dado e o "falta explicar" do exemplo; sem histórico; fechamento nas três frases; trilha nos casos novos; nenhum teste antigo de `ScenarioPlanning` muda de expectativa.

- [ ] **Step 1:** testes falhando. **Step 2:** ver falhar. **Step 3:** implementar. **Step 4:** suíte inteira + `tsc` + build. **Step 5:** commit `feat: ponte da meta e "fecha?" na tela de orçamento`.

## Stop conditions

- Um teste existente de projeção, plano financeiro ou carga muda de valor → parar e reportar.
- Salvar `cenarioBase` exigiria mexer em `src/services/**` ou em `supabase/**` → parar e reportar.
- A conta dos Drivers em `CommercialPlanning.tsx` não bate com a fórmula acima → usar a da tela, e dizer no relatório.
- `metaReceita` é usada em algum lugar de um jeito que "distribuir" quebraria (ex.: alguém espera que fique vazia) → reportar.

## Human-only steps

Nenhum nesta entrega (sem migração de banco, sem segredo). Push e PR ficam com a sessão principal.
