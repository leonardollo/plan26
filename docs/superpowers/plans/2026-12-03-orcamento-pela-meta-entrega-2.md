# Orçamento pela meta, entrega 2: as áreas chegam ao custo, a descida parte da meta, e as novas boas-vindas

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** no modo "Partir da meta", a verba de marketing planejada entra no custo do orçamento, a tela mostra o que cada área precisa entregar para a meta (contra o que está planejado), e as boas-vindas passam a pedir a meta em vez de gravar uma estimativa.

**Architecture:** duas contas puras novas em `src/utils/calculos/orcamentoPelaMeta.ts` (`descidaDaMeta` e o parâmetro de verba em `projetarPelaMeta`), um cartão novo em `src/components/orcamento/`, e o `OnboardingWizard` reescrito para gravar meta em vez de receita/12.

**Tech Stack:** React 19, TypeScript, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-03-orcamento-pela-meta-design.md`, seções 1c, 1d, 3 e 5. A entrega 1 já está na branch de baixo (ler `docs/LOG.md`, entrada "Orçamento pela meta, entrega 1"). Forecast é a entrega 3: **não fazer agora**.

## Global Constraints

- **Plano existente não muda de número.** Cenário em modo `'percentage'` ou `'manual'` calcula como hoje. A verba de marketing só entra no custo de cenário em modo `'meta'` com meta ativa. Teste antigo que mude de valor esperado é parada (exceção declarada: os testes de `OnboardingWizard.test.tsx`, que descrevem o assistente antigo e são reescritos na Task 3).
- Não alterar o efeito de `CommercialPlanning.tsx` (~802-812) que grava `newHires` do departamento "comercial", nem as contas das abas existentes. A descida é uma leitura nova, ao lado.
- `src/hooks/usePlanData.tsx`: só o ponto em que `projetarPelaMeta` é chamado (função `projecaoDoCenario` ou equivalente) e as dependências do efeito de recálculo. Ler por faixa. Não tocar em `supabase/**`, `src/services/**`, `src/App.tsx`.
- Linha sem dado fica zerada e pede preenchimento; nada é inventado.
- Textos de tela em português simples. Comandos com Node 24 (ver entrega 1). Um commit por tarefa na branch `feat/orcamento-pela-meta-2`; `git add` explícito; sem push.

## Review Focus

1. Plano em modo % com canais de marketing cadastrados: `marketingFixo` da projeção idêntico ao de hoje.
2. Canais com verba 0, `null` ou negativa, e lista de canais que não é lista: custo de marketing cai na regra antiga (ano base + inflação), sem `NaN`.
3. Descida com conversão do funil 0 ou ticket 0: nenhuma divisão por zero; a linha vira "preencher".
4. Boas-vindas concluídas só com nome, ramo e meta: nenhuma linha da Coleta é gravada, `estimativaInicial` não é criada, e o aviso amarelo de estimativa não aparece.
5. Plano antigo, criado pelas boas-vindas antigas: continua mostrando o aviso de estimativa como hoje.

---

### Task 1: a verba de marketing entra no custo do cenário em modo meta

**Files:**
- Modify: `src/utils/calculos/orcamentoPelaMeta.ts` (+ teste), `src/hooks/usePlanData.tsx` (só o ponto de chamada e as dependências), `src/hooks/usePlanData.test.tsx`
- Modify: `src/components/orcamento/PonteDaMeta.tsx` ou cartão vizinho: uma linha de aviso

**Interfaces:**
- Produces: `verbaDeMarketingDosCanais(planData): number` (soma dos `budget` > 0 de `commercialPlanning.demandPlanning.channels`; lista inválida → 0) e `projetarPelaMeta(..., custoContratacoes?, verbaDeMarketingAnual?: number)`.

Regra: em `projetarPelaMeta`, quando `verbaDeMarketingAnual > 0`, `marketingFixo[m]` = verba ÷ 12 em todos os meses, **no lugar de** ano base + inflação (a verba dos canais é o plano de marketing do ano; somar as duas contaria o marketing duas vezes). Antes de fixar isso, conferir em `CommercialPlanning.tsx` (~955-970) se o campo "budget" do canal é anual ou mensal pelo rótulo da tela; se for mensal, usar o valor mensal direto e dizer no relatório. Verba ≤ 0 ou ausente: regra antiga.
Exemplo: base marketingFixo 5.000/mês, inflação 4,5 → hoje 5.225/mês. Canais somando 120.000 no ano → 10.000/mês em modo meta; modo % continua 5.225.
Tela: quando a verba dos canais está em uso, uma linha no cartão da ponte (ou logo abaixo): "Marketing no orçamento: R$ 120.000,00 no ano, a verba dos seus canais (Comercial e RH)." Sem canais: "Marketing no orçamento: o de {anoBase} corrigido pela inflação. Cadastre a verba dos canais para o orçamento usar o seu plano."

- [ ] Testes (conta + hook: modo meta usa a verba, modo % não muda, mudar a verba de um canal recalcula o cenário em modo meta e não mexe nos outros; Review Focus 1 e 2) → ver falhar → implementar → arquivo + suíte + `tsc` → commit `feat: verba de marketing dos canais no orçamento pela meta`.

### Task 2: a descida — o que cada área precisa entregar

**Files:**
- Modify: `src/utils/calculos/orcamentoPelaMeta.ts` (+ teste)
- Create: `src/components/orcamento/DescidaDaMeta.tsx` (+ teste)
- Modify: `src/components/ScenarioPlanning.tsx` (renderiza o cartão em modo meta com meta ativa, entre a ponte e o "Fecha?")

**Interfaces:**
- Produces:
  ```ts
  export interface EntradaDaDescida {
      meta: number;                        // receita anual da meta
      receitaDaBaseAtual: number;          // receita base − perda de clientes + preço + mercado + produtividade (o que a ponte entrega sem clientes novos); nunca < 0
      ticketMedio: number | null;          // ticket por venda
      conversaoLeadEmVendaPct: number | null; // produto das três taxas do funil, em %
      leadsPlanejados: number; verbaPlanejada: number;       // soma dos canais
      atividadesPorVendedorAoAno: number | null;             // activitiesPerRep × workingDays
      vendedoresPlanejados: number;                           // currentHeadcount + newHires do departamento "comercial"
  }
  export interface LinhaDaDescida { id: 'receitaNova' | 'vendas' | 'leads' | 'verba' | 'vendedores'; rotulo: string; necessario: number | null; planejado: number | null; falta: number | null; unidade: 'dinheiro' | 'numero'; view: View; oQuePreencher: string }
  export function descidaDaMeta(e: EntradaDaDescida): LinhaDaDescida[];
  export function entradaDaDescida(plano: PlanoParaPonte): EntradaDaDescida;
  ```

Contas (exemplo vira teste): meta 1.500.000; base atual entrega 1.284.000 → **receita nova necessária** 216.000 (nunca negativa). Ticket 900 → **vendas** 240 no ano. Conversão lead→venda 10% × 50% × 40% = 2% → **leads** 12.000. Custo por lead = verba planejada ÷ leads planejados (ex.: 120.000 ÷ 8.000 = 15) → **verba** necessária 180.000 (planejada 120.000, faltam 60.000). Atividades por vendedor ao ano 20 × 252 = 5.040 → **vendedores** necessários ⌈12.000 ÷ 5.040⌉ = 3 (planejados 2, falta 1).
- `planejado` de receita nova = soma de `expectedRevenue` dos canais; de vendas = leads planejados × conversão.
- `necessario` é `null` (e a tela mostra "preencher", com `oQuePreencher` e link) quando falta o dado que a conta exige: ticket ≤ 0 ou nulo → vendas, leads, verba e vendedores nulos; conversão ≤ 0 → leads, verba e vendedores nulos; sem leads planejados (não dá o custo por lead) → verba nula; atividades ≤ 0 → vendedores nulo.
- `falta` = max(0, necessario − planejado); `null` se `necessario` é `null`.
- Ticket: usar o ticket médio dos Drivers (média dos meses > 0 de `driverBasedPlanning.ticketMedio`); se vazio, o ticket médio do ano base **se** for por venda. Conferir em `usePlanData.tsx` (~890-900) como `summary2025` calcula o ticket: se for receita ÷ clientes ativos (ticket por cliente por mês), NÃO usar como ticket por venda; deixar `null` e pedir o ticket nos Drivers. Dizer no relatório o que encontrou.
- `receitaDaBaseAtual` reaproveita `ponteDaMeta(entradaDaPonte(plano))`: receita base + linhas mercado, preço, clientesPerdidos e produtividade.

Cartão "O que cada área precisa entregar para a meta": tabela Necessário · Planejado · Falta, uma linha por item, valor em vermelho quando falta > 0 e "ok" em verde quando não falta; nota final: "Os números planejados vêm de Comercial e RH. Ajuste lá, ou reveja a meta." Mesmo cuidado de texto para plano de cliente aberto pelo admin ("a meta do plano").

- [ ] Testes (conta: exemplo completo, cada caso de `null`, receita nova nunca negativa, Review Focus 3; cartão: linhas, "preencher", "ok") → ver falhar → implementar → suíte + `tsc` → commit `feat: descida da meta por área`.

### Task 3: as boas-vindas pedem a meta

**Files:**
- Modify: `src/components/OnboardingWizard.tsx`, `src/components/OnboardingWizard.test.tsx` (reescrever os casos do assistente antigo)

Novo fluxo, três passos (a barra de progresso continua):
1. **Empresa** (como hoje): nome e ramo.
2. **Onde você quer chegar em {anoPlano}:** "Quanto você quer faturar em {anoPlano}?" (obrigatório, > 0) e "Quanto você quer que sobre no ano? (lucro)" (opcional). Texto de apoio: "É a sua meta. O orçamento vai partir dela e mostrar o que cada área precisa entregar."
3. **Como vamos fazer:** sem campos; lista curta do caminho ("1. Lançar os números de {anoBase} · 2. Impostos e análise · 3. Metas e times · 4. Orçamento pela meta") e o botão "Começar pelo primeiro passo".

Ao concluir, grava: nome e ramo; `goals2026.financeiras.metaReceita` = `distribuirMeta(meta, undefined)` (12 partes iguais; usar o setter de meta mensal que `PonteDaMeta` usa); `metaLucroLiquido` se informado; modo `'meta'` no cenário Conservador (`updateScenarioInputMode`). **Não** grava nenhuma linha da Coleta, **não** chama `marcarEstimativaInicial`, **não** altera os percentuais de crescimento. `marcarEstimativaInicial`, `AvisoDeEstimativa` e a detecção de plano antigo continuam existindo para os planos já criados: não remover.
Se o assistente não tiver como navegar para a Coleta ao concluir (ele não recebe `setCurrentView` hoje), apenas fechar: o cartão da trilha no Dashboard já aponta o próximo passo. Não alterar `App.tsx`.

- [ ] Testes (concluir com meta 1.200.000 grava 12 × 100.000 e o modo meta; sem lucro não grava meta de lucro; meta 0 ou vazia não deixa avançar; nenhuma chamada a `updateSheetValue` nem a `marcarEstimativaInicial`; Review Focus 4) → ver falhar → implementar → suíte inteira + `tsc` + build → commit `feat: boas-vindas pedem a meta do ano`.

## Stop conditions

- O campo de verba do canal não é claramente anual nem mensal → parar e perguntar.
- Um teste antigo (fora de `OnboardingWizard.test.tsx`) muda de valor → parar e reportar.
- Ligar o modo meta nas boas-vindas faz algum teste de carga/gravação existente falhar → parar e reportar.

## Human-only steps

Nenhum. Push e PR ficam com a sessão principal.
