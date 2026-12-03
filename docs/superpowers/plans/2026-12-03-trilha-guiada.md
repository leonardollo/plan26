# Trilha guiada — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** o aluno vê, no Dashboard e no menu, quantas etapas do plano fez e qual é a próxima.

**Architecture:** uma função pura (`src/utils/trilha.ts`) lê o plano como ele é salvo e devolve o estado de cada etapa. Um cartão no Dashboard e marcas no menu só exibem esse resultado. Nada novo é gravado.

**Tech Stack:** React 19, TypeScript, Tailwind 4, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-03-trilha-guiada-design.md` (ler inteira, inclusive "Correções ao detalhar": são 8 etapas).

## Global Constraints

- Não tocar em `supabase/**`, `src/hooks/usePlanData.tsx`, `src/App.tsx`, `src/services/**`. Se a tarefa parecer exigir, parar e reportar.
- Nenhum item do menu some, muda de lugar ou deixa de ser clicável. Só acréscimos.
- Nenhum campo novo no plano salvo.
- Textos de tela em português simples, sem jargão ("etapa", "próximo passo", "feita").
- Rodar comandos com Node 24: `npx -y -p node@24 node node_modules/vitest/vitest.mjs run <arquivo>` e `npx -y -p node@24 node node_modules/typescript/bin/tsc --noEmit` (o Node da máquina não sobe o Vitest).
- Ler `src/hooks/usePlanData.tsx` só por faixa de linhas (valores de fábrica: `initialPlanData`, linhas ~199-260).
- Um commit por tarefa, na branch `feat/trilha-guiada`. Não fazer push.

## Review Focus

1. Plano recém-criado ou antigo, com campos ausentes (`marketAnalysis` sem `swot`, `okrsAndKpis` indefinido): tudo "em branco", sem erro.
2. Plano logo após as boas-vindas (nome, ramo, receita/12, custos 60/40 marcados em `estimativaInicial`, crescimento dos 3 cenários): só a etapa 1 feita; a 2 "começada"; a 8 não feita.
3. Texto só com espaços em nome, ramo ou SWOT não conta como preenchido.
4. Plano de cliente aberto pelo admin: o cartão diz "Plano do cliente", não "Seu plano".
5. Tela estreita (390px): o cartão e as marcas do menu não estouram a largura.

---

### Task 1: a conta do progresso

**Files:**
- Create: `src/utils/trilha.ts`, `src/utils/trilha.test.ts`

**Interfaces:**
- Consumes: `camposEstimados(plano)` de `src/utils/estimativaInicial.ts`; tipos `PlanData`, `Goals2026`, `Scenarios2026`, `TaxesData`, `View`, `MONTHS` de `src/types.ts`.
- Produces:
  ```ts
  export type EstadoDaEtapa = 'em-branco' | 'comecada' | 'feita';
  export type IdDaEtapa = 'empresa' | 'numeros' | 'impostos' | 'analise' | 'metas' | 'okrs' | 'comercial' | 'orcamento';
  export interface Etapa { id: IdDaEtapa; rotulo: string; descricao: string; view: View }
  export const ETAPAS: Etapa[];           // 8, nesta ordem
  export interface PlanoParaTrilha { planData?: Partial<PlanData> | null; goals2026?: Partial<Goals2026> | null; scenarios2026?: Partial<Scenarios2026> | null; taxes?: Partial<TaxesData> | null }
  export interface EtapaAvaliada extends Etapa { estado: EstadoDaEtapa; oQueFalta: string }  // oQueFalta '' quando feita
  export interface Progresso { feitas: number; total: number; proxima: EtapaAvaliada | null; etapas: EtapaAvaliada[] }
  export function progressoDoPlano(plano: PlanoParaTrilha, anoBase: number): Progresso;
  ```
  Rótulos e telas (`view`): Dados da empresa `settings` · Números de {anoBase} `data-collection` · Impostos `taxes` · Análise estratégica `strategic-analysis` · Metas e objetivos `goal-setting` · OKRs e KPIs `okrs-kpis` · Comercial e RH `commercial-planning` · Orçamento e cenários `scenario-planning`.

Regras (feita / começada; fora disso, em branco). "Texto" = não vazio depois de `trim()`.

| id | feita | começada |
|---|---|---|
| empresa | `companyProfile.name` e `.industry` com texto | só um dos dois |
| numeros | `financialSheet.receitaBruta.values2025` com algum mês > 0 **e** alguma outra linha de custo/despesa (fixa, variável ou personalizada) com algum mês ≠ 0 **e** `camposEstimados(planData)` vazio | qualquer linha da folha com algum mês ≠ 0 |
| impostos | algum campo numérico de `taxes` > 0 | nunca (sem meio-termo) |
| analise | `swot.strengths`, `weaknesses`, `opportunities` e `threats` com texto | 1 a 3 deles |
| metas | `goals2026.financeiras.metaReceita` com algum mês > 0 | `metaMargemEbitda` ou `metaLucroLiquido` > 0, ou algum texto em `objetivosEstrategicos` |
| okrs | algum OKR com `objective` com texto e ao menos um `keyResults[i].name` com texto | algum OKR com objetivo com texto, ou algum KPI cadastrado além dos de fábrica |
| comercial | algum canal de `commercialPlanning.demandPlanning.channels` com `budget`, `leads` ou `expectedRevenue` > 0, ou algum `hiringProjection[i].newHires` > 0 | algum canal ou linha de contratação diferente do que `initialPlanData` traz |
| orcamento | etapa `numeros` feita **e** `scenarios2026.Conservador.growthPercentage` é número | `growthPercentage` do Conservador é número |

`oQueFalta` é uma frase curta por etapa, por exemplo: numeros com estimativa → "trocar a estimativa pelos números reais"; numeros sem custo → "lançar os custos e despesas"; orcamento sem numeros → "terminar os números de {anoBase} antes de fechar o orçamento".

Se algum campo "de fábrica" (KPIs, canais, contratações) vier pré-preenchido em `initialPlanData`, comparar com esse valor para o estado "começada"; se a comparação ficar frágil, "começada" passa a exigir a mesma condição de "feita" pela metade e isso é anotado no relatório.

- [ ] **Step 1:** escrever `trilha.test.ts` com, no mínimo: para cada uma das 8 etapas, um caso em branco, um começada (exceto impostos) e um feita; `progressoDoPlano({}, 2026)` → `feitas 0`, `total 8`, `proxima.id 'empresa'`, sem erro; plano com `planData: null`; os casos 1, 2 e 3 do Review Focus; `proxima` é a primeira não feita na ordem, mesmo com etapas posteriores feitas; 8 feitas → `proxima === null`; rótulo da etapa 2 usa o `anoBase` passado.
- [ ] **Step 2:** rodar e ver falhar (módulo inexistente).
- [ ] **Step 3:** implementar `trilha.ts`. Todo acesso com `?.` e padrão vazio.
- [ ] **Step 4:** rodar o arquivo de teste e o `tsc`; ambos limpos.
- [ ] **Step 5:** commit `feat: conta do progresso da trilha`.

### Task 2: o cartão no Dashboard

**Files:**
- Create: `src/components/shared/CartaoDaTrilha.tsx`, `src/components/shared/CartaoDaTrilha.test.tsx`
- Modify: `src/components/Dashboard.tsx` (recebe `onIrPara?: (v: View) => void`, renderiza o cartão acima de tudo), `src/components/AreaDoPlano.tsx` (passa `setCurrentView` nos três `<Dashboard />`)

**Interfaces:**
- Consumes: `progressoDoPlano`, `ETAPAS` (Task 1); de `usePlan()`: `planData, goals2026, scenarios2026, taxes, anoPlano, anoBase, planoDeCliente`.
- Produces: `<CartaoDaTrilha onIrPara={(v: View) => void} />` (default export).

Conteúdo, com as oito etapas (ver o desenho na spec, seção 2):
- título "Seu plano {anoPlano}" (ou "Plano do cliente {anoPlano}" quando `planoDeCliente`), "N de 8 etapas feitas", barra de progresso (`role="progressbar"`, `aria-valuenow/min/max`);
- "Próximo passo: {rotulo} · {oQueFalta}" e o botão "Continuar" → `onIrPara(proxima.view)`;
- "Ver as etapas" abre/fecha a lista das 8 no próprio cartão (estado local), cada uma com o estado por extenso ("Feita", "Começada", "Em branco") e um botão com o rótulo que chama `onIrPara(view)`;
- com 8 feitas: "Plano completo" e três botões: "Ver o plano financeiro" (`financial-planning`), "Ver o resumo" (`plan-summary`), "Gerar o relatório" (`report-generator`);
- classe `no-print` no cartão (não faz parte de relatório impresso).

Testes (mock de `usePlan` como em `src/components/shared/AvisoDeEstimativa.test.tsx`): contagem e próximo passo; "Continuar" chama `onIrPara` com a `view` certa; lista abre e cada item navega; estado completo mostra os três botões; plano de cliente troca o título.

- [ ] **Step 1:** testes falhando. **Step 2:** rodar e ver falhar. **Step 3:** implementar o cartão e ligar no Dashboard/AreaDoPlano. **Step 4:** testes do arquivo + suíte de `Dashboard` (se existir) + `tsc`. **Step 5:** commit `feat: cartão da trilha no dashboard`.

### Task 3: marcas no menu e a lista do Guia de Uso

**Files:**
- Modify: `src/components/Sidebar.tsx` (`NavButton` aceita `estado?: EstadoDaEtapa`; linha de resumo no alto do `<nav>`), `src/components/HelpGuide.tsx` (bloco "Ordem Recomendada para Preencher" passa a iterar `ETAPAS` + os três destinos finais, no lugar da lista escrita à mão)
- Test: `src/components/Sidebar.test.tsx` (criar se não existir; se já existir, acrescentar)

**Interfaces:**
- Consumes: `progressoDoPlano`, `ETAPAS`, `EstadoDaEtapa` (Task 1).

- No alto do menu: "N de 8 etapas" com a barrinha.
- Ao lado do rótulo dos 8 itens da trilha: ✓ (feita) ou ◐ (começada), com `aria-label` "feita"/"começada"; em branco não mostra nada. Os outros itens não mudam.
- Testes: as marcas aparecem nos itens certos para um progresso dado; todos os itens que existiam continuam no menu (contar os botões de navegação antes e depois: mesmo número); item em branco sem marca.

- [ ] **Step 1:** testes falhando. **Step 2:** rodar e ver falhar. **Step 3:** implementar. **Step 4:** suíte inteira (`vitest run`) + `tsc` + `vite build` (`npx -y -p node@24 node node_modules/vite/bin/vite.js build`). **Step 5:** commit `feat: marcas da trilha no menu e no guia`.

## Stop conditions

- Um valor de fábrica faz alguma etapa nascer "feita" num plano novo → parar e reportar qual.
- O Dashboard ou o menu precisariam de dado que `usePlan()` não expõe → parar e reportar; não alterar `usePlanData.tsx`.
- Algum teste existente quebra por causa do novo parâmetro do Dashboard e a correção não é trivial → reportar.

## Human-only steps

Nenhum. Push e PR ficam com a sessão principal, depois do "pode publicar" do Leonardo.
