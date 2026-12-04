# Metas → OKRs por setor → plano de ação (entrega 2 de "tudo conectado")

> **Para quem executa:** use superpowers:executing-plans, tarefa por tarefa. Passos com `- [ ]`.

**Spec:** `docs/superpowers/specs/2026-12-03-tudo-conectado-design.md`, "Entrega 2" (aprovada pelo Leonardo em
2026-12-03). **Ramo:** `feat/metas-okrs-acoes`. **Nível:** Estrutural + Sensível (`src/hooks/usePlanData.tsx`, `src/types.ts`).

**Objetivo:** a meta digitada vira objetivos por setor, cada objetivo vira ações, e a ação com custo pode ir para
os investimentos do ano. A margem deixa de ser pergunta e passa a ser conta mostrada.

**Arquitetura:** uma função pura nova (`src/utils/calculos/okrsDasMetas.ts`) monta os OKRs a partir das metas e da
descida da meta que já existe (`descidaDaMeta` / `entradaDaDescida` em `orcamentoPelaMeta.ts`). Campos novos são
todos opcionais (plano antigo abre igual). Nenhuma conta do orçamento muda: a ação só chega ao orçamento quando o
aluno clica, e entra pela lista de investimentos que já é calculada (`investment2026`).

## Restrições globais

- **Acrescentar, nunca substituir:** OKRs e ações que o aluno já tem ficam intactos, na mesma ordem, antes dos novos.
- **Plano existente abre com os mesmos números.** Nenhum efeito ao montar a tela; tudo por clique.
- **Sem dado, não inventa:** resultado-chave só nasce de número que existe (> 0). Setor sem número nasce com o
  objetivo e a frase "acrescente um resultado para este setor".
- Tipos novos, todos opcionais:
  - `OKR`: `setor?: SetorDoOkr` (`'comercial' | 'marketing' | 'pessoas' | 'financeiro' | 'operacao'`), `responsavel?: string`, `origem?: 'metas'`.
  - `KeyResult`: `origemDaMeta?: string` (id estável do número de origem, ex. `'receita'`, `'leads'`).
  - `ActionPlanItem`: `okrId?: string`, `keyResultId?: string`, `investimentoId?: string`.
- Texto livre aparado e limitado a 200 caracteres (responsável). Sem `dangerouslySetInnerHTML`.
- Admin vendo plano de cliente: mesma regra das outras funções de gravação do hook.
- Ambiente: `npx -y -p node@24 node node_modules/vitest/vitest.mjs run <arquivos>` e
  `npx -y -p node@24 node node_modules/typescript/bin/tsc --noEmit`. `usePlanData.tsx` só por faixa de linhas. Um
  comando por chamada. Arquivos com " 2" no nome são lixo do iCloud. Teste só vale visto falhando.

## Foco da revisão

1. Clicar duas vezes em "Montar a partir das metas": nada duplica; os alvos são atualizados; o "valor atual" que o
   aluno já digitou e o nome que ele editou ficam.
2. Meta mudou depois: clicar de novo atualiza o alvo dos resultados nascidos das metas e não toca nos manuais.
3. Plano sem meta de receita: o botão fica desabilitado com "defina a meta de faturamento primeiro" e o atalho.
4. OKR apagado que tinha ações ligadas: as ações ficam, mostrando "objetivo removido".
5. Ação levada aos investimentos e depois apagada, ou com o custo alterado: o investimento não fica órfão nem
   duplicado (a ação mostra "já está nos investimentos" e o valor de lá; apagar a ação pergunta sobre o investimento).

---

### Tarefa 1: Metas mostram a margem e conferem as metas comerciais

**Arquivos:** `src/components/GoalSetting.tsx` + teste; conta pura em `src/utils/calculos/metas.ts` (novo) + teste.

```ts
export interface ConferenciaDasMetas { receitaMeta: number; receitaPelasMetasComerciais: number | null; diferenca: number | null;
  margemPct: number | null; margemBasePct: number | null }
export function conferirMetas(goals: Goals2026, summaryBase: { receitaBrutaTotal: number; lucroLiquido?: number }): ConferenciaDasMetas;
```

- `receitaPelasMetasComerciais` = soma, mês a mês, de `metaNumClientes[m] × metaTicketMedio` (o ticket é mensal por
  cliente; confirme o rótulo do campo na tela e use a mesma leitura; se o rótulo disser anual, não multiplique por
  12 e escreva isso no relatório). null se faltar clientes ou ticket.
- `margemPct` = `metaLucroLiquido ÷ meta de receita do ano × 100`; null sem os dois.
- Na tela: sob as metas financeiras, "Margem que essa meta dá: X% (em {anoBase} foi Y%)". O campo "meta de margem
  EBITDA" sai da frente para um `<details>` "Detalhes" que abre sozinho se o plano tem valor nele; o valor não é apagado.
- Sob as metas comerciais: "Suas metas comerciais somam R$ X; a meta de faturamento é R$ Y; faltam R$ Z" (ou
  "sobram", ou "batem" com diferença < 1%). Sem dado: "Preencha clientes e ticket para conferir com a meta."
- Exemplos: meta 1.500.000, 100 clientes todo mês, ticket 1.000 → 1.200.000, "faltam R$ 300.000". Meta 1.500.000 e
  lucro 150.000 → 10,0%.

- [ ] testes falhando · implementar · testes + tsc · commit `feat: metas mostram a margem e conferem as metas comerciais`

### Tarefa 2: OKRs nascem das metas, por setor

**Arquivos:** `src/utils/calculos/okrsDasMetas.ts` + teste; `src/types.ts`; `src/hooks/usePlanData.tsx`
(`mesclarOkrsDasMetas`, `updateOkrDetalhe`) + teste do hook; `src/components/OkrsAndKpis.tsx` + teste.

```ts
export const SETORES_DO_OKR: { id: SetorDoOkr; nome: string }[];   // Comercial, Marketing, Pessoas, Financeiro, Operação
export function okrsDasMetas(plano: PlanoParaPonte, anoPlano: number, receitaBase: number): OKR[];   // ids determinísticos: `meta-<setor>`, `meta-<setor>-<origem>`
export function mesclarOkrs(atuais: OKR[], novos: OKR[]): OKR[];
```

| Setor | Objetivo | Resultados-chave (origem → alvo) |
|---|---|---|
| Comercial | "Bater a meta de faturamento de {ano}" | `receita`: de receita base até a meta anual (R$) · `vendas`: linha `vendas` da descida · `ticket`: `metaTicketMedio` (R$) · `clientes`: `metaNumClientes` de dezembro |
| Marketing | "Gerar a demanda que a meta pede" | `leads` e `verba`: linhas da descida |
| Pessoas | "Ter o time que a meta precisa" | `vendedores`: descida · `headcount`, `turnover` (%), `td` (R$): metas de pessoas |
| Financeiro | "Crescer sobrando dinheiro" | `lucro`: `metaLucroLiquido` (R$) · `margem`: lucro ÷ receita (%) |
| Operação | "Entregar o que foi vendido sem perder qualidade" | nenhum automático |

- `mesclarOkrs`: mantém os atuais na ordem; para OKR com mesmo id, atualiza só `targetValue`/`startValue` dos
  resultados com a mesma `origemDaMeta` (preserva `currentValue`, nome editado, responsável) e acrescenta os que
  faltam; OKRs novos vão para o fim. Nunca remove.
- Tela: botão "Montar a partir das metas" ao lado do de IA (que continua igual); cada OKR mostra o setor (lista) e
  o responsável (texto); filtro por setor; em resultado nascido da meta, a etiqueta "vem da meta" com atalho para Metas.
- Testes: os exemplos da tabela com números; meta ausente → lista vazia; mesclar duas vezes = uma; OKR manual
  intocado; `currentValue` preservado.

- [ ] testes falhando · implementar · testes + tsc · commit `feat: OKRs por setor a partir das metas`

### Tarefa 3: plano de ação nasce dos OKRs e pode ir para os investimentos

**Arquivos:** `src/hooks/usePlanData.tsx` (`adicionarAcaoDoOkr`, `levarAcaoParaInvestimentos`), `src/types.ts`,
`src/components/OkrsAndKpis.tsx`, `src/components/ActionPlan.tsx` + testes.

- Em cada resultado-chave: "+ Ação para este resultado" cria `ActionPlanItem` com `okrId`, `keyResultId`,
  `why` = nome do resultado, categoria pelo setor (use a categoria existente mais próxima), e leva para o Plano de Ação.
- No Plano de Ação: cada ação mostra "Objetivo: …" (ou "objetivo removido"); filtro por setor; no topo, a frase
  "As ações nascem dos objetivos. Ação sem objetivo é permitida, mas pergunte para que ela serve."
- Ação com `howMuch` > 0: botão "Levar para os investimentos de {anoPlano}". Leia `InvestmentData2026` e
  `normalizarInvestimento2026` para achar a lista certa (investimentos planejados) e o formato do item; cria um
  item com o nome e o valor da ação e guarda o id em `investimentoId`. Depois disso a ação mostra "Já está nos
  investimentos" com atalho; mudar o custo da ação oferece "atualizar o investimento".
- Teste: levar duas vezes cria um item só; o plano financeiro (`calcularPlanoFinanceiro2026`) passa a incluir o
  valor, e não muda quando nenhuma ação foi levada.

**Parada:** se levar para os investimentos exigir mudar `calcularPlanoFinanceiro2026` ou o formato de
`investment2026`, não mude: pare e reporte.

- [ ] testes falhando · implementar · suíte inteira + tsc · commit `feat: ações ligadas aos OKRs e aos investimentos`
