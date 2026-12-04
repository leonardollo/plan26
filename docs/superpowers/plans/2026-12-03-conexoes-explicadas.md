# Cada tela diz de onde vêm e para onde vão os seus números (entrega 5 de "tudo conectado")

> **Para quem executa:** use superpowers:executing-plans, tarefa por tarefa. Passos com `- [ ]`.

**Spec:** `docs/superpowers/specs/2026-12-03-tudo-conectado-design.md`, "Entrega 5" (aprovada pelo Leonardo em
2026-12-03). **Ramo:** `feat/conexoes-explicadas`. **Nível:** Normal (só tela e uma conta pura de leitura; não
toca `usePlanData.tsx`, `services/` nem conta existente).

**Perguntas dele que esta entrega responde:** "a análise estratégica serve pra quê? o que ela faz?" · "como fica
a aba de investimentos se já tem isso em CAPEX?" · "Comercial e RH se conectam como?" · "essa análise de pessoas
tem que ficar mais clara" · "contratações, plano de execução também" · "como tudo se conecta?"

**Objetivo:** nenhuma tela nova de preenchimento. Cada tela ganha, no topo, de onde vêm os números e o que eles
mudam no plano, com o efeito em reais quando há conta; e o que não é lido por conta nenhuma sai da frente.

## Restrições globais

- **Nenhum número muda.** Nenhuma conta existente é alterada; só se lê o que já é calculado.
- **Nada é apagado.** O que sai da frente vai para um `<details>` "Detalhes", que abre sozinho quando há valor.
- Textos em português simples, frases curtas, sem jargão ("nota estratégica", não "score"; "equipe", não "people
  analytics"). Um componente só para a faixa de explicação, reaproveitado em todas as telas.
- Ambiente: `npx -y -p node@24 node node_modules/vitest/vitest.mjs run <arquivos>` e
  `npx -y -p node@24 node node_modules/typescript/bin/tsc --noEmit`. `CommercialPlanning.tsx` e `usePlanData.tsx` só
  por faixa de linhas. Um comando por chamada. Arquivos com " 2" no nome são lixo do iCloud. Teste só vale visto falhando.

## Foco da revisão

1. O efeito em reais mostrado tem de ser o mesmo que o cenário usa: se a tela diz "+R$ 60.000", tirar a nota tem
   de baixar a receita projetada em R$ 60.000 (teste comparando com o cálculo do cenário).
2. Cenário em modo manual ou em modo meta: a nota e o bônus não mexem na receita; a tela tem de dizer isso em vez
   de mostrar um efeito que não existe.
3. Plano sem receita no ano base, sem cenário, sem equipe: as faixas aparecem sem número e sem quebrar.
4. Plano antigo com CAPEX do ano base preenchido: os valores continuam visíveis (Detalhes aberto).
5. Atalhos entre telas levam à tela e à aba certas.

---

### Tarefa 1: a faixa "de onde vem / para onde vai" e o efeito em reais

**Arquivos:** `src/components/shared/ComoSeConecta.tsx` + teste; `src/utils/calculos/efeitosNoCenario.ts` + teste.

```ts
export interface Conexao { texto: string; view?: View; rotuloDoAtalho?: string }
/** Faixa do topo da tela. `vemDe`: de onde saem os números desta tela; `vaiPara`: o que eles mudam. */
export const ComoSeConecta: React.FC<{ paraQueServe: string; vemDe?: Conexao[]; vaiPara?: Conexao[]; onIrPara?: (v: View) => void }>;

export interface EfeitoNoCenario { pontosPct: number; reaisNoAno: number | null; vale: boolean; porQueNaoVale?: string }
/** Quanto a nota estratégica e o bônus de produtividade somam ao crescimento do cenário base, em % e em R$. */
export function efeitoDaNotaEstrategica(plano: PlanData, cenarios, cenarioBase, modos, goals): EfeitoNoCenario;
export function efeitoDaProdutividade(plano: PlanData, cenarios, cenarioBase, modos, goals): EfeitoNoCenario;
```

- Leia em `usePlanData.tsx` (faixa ~325-350 e o efeito de recálculo ~827) como o crescimento do cenário é
  `growthPercentage + nota + bônus` e quando isso não se aplica (modo manual; modo meta com meta ativa). `reaisNoAno`
  = receita do ano base × pontos ÷ 100 quando vale; `vale: false` com o motivo quando o cenário não usa o crescimento.
- Exemplos: receita base 1.200.000, nota 5 → +5 pontos, +R$ 60.000 no ano. Bônus 2,5 → +R$ 30.000. Cenário base
  manual → `vale: false`, "o cenário está em modo manual: a receita é a que você digitou". Modo meta ativo →
  "a receita vem da sua meta; a nota mostra quanto do crescimento a estratégia explica". Receita base 0 → `reaisNoAno` null.

- [ ] testes falhando · implementar · testes + tsc · commit `feat: faixa de conexao entre telas e efeito no cenario`

### Tarefa 2: as faixas em cada tela

**Arquivos:** `StrategicAnalysis.tsx`, `CommercialPlanning.tsx` (por faixa), `InvestimentosFinanciamentos2026.tsx`,
`FinancialPlanning2026.tsx`, `ActionPlan.tsx`, `OkrsAndKpis.tsx`, `GoalSetting.tsx`, `ScenarioPlanning.tsx`,
`DataCollection.tsx` + testes de presença do texto e dos atalhos. Confirme cada afirmação no código antes de
escrevê-la; se uma não for verdade, escreva o que é verdade e relate.

| Tela | Para que serve | Vem de | Vai para |
|---|---|---|---|
| Coleta de Dados | "É o retrato do ano que passou. Tudo o que o plano projeta parte daqui." | levantamento ou diagnóstico | cenários, impostos, metas (comparação), ritmo |
| Análise Estratégica | "Dá uma nota à sua posição no mercado. A nota aumenta ou diminui o crescimento dos cenários." + o efeito em R$ da Tarefa 1 | portfólio, concorrência, SWOT | crescimento dos cenários; ponte da meta (crescimento do mercado) |
| Metas | "O que você quer do ano. O orçamento e os OKRs partem daqui." | sua decisão; inflação do Calendário e economia | cenário pela meta, OKRs, ritmo diário |
| OKRs | "O que cada setor precisa entregar para a meta acontecer." | Metas e descida da meta | Plano de Ação |
| Comercial e RH › abas comerciais | "Como a meta vira leads, vendas e verba." | Metas | "a verba dos canais vira o marketing do orçamento (no modo meta)"; contratações viram folha |
| Comercial e RH › "Plano de Execução" | "A meta dividida por semana e por dia." + "usa N dias úteis" com atalho para o Calendário | funil e calendário | rotina do time (não muda o orçamento) |
| Comercial e RH › aba de pessoas | renomear o rótulo "5. People Analytics" para "5. Equipe: o que muda no resultado"; a conta do bônus de produtividade explicada em uma frase com os números do plano, e o efeito em R$ da Tarefa 1 | Coleta (pessoas) e metas de pessoas | crescimento dos cenários |
| Contratações | "Cada contratação entra na folha a partir do mês de entrada." | Metas de pessoas, descida (vendedores) | folha do orçamento |
| Orçamento e Cenários | "Três versões do ano. O cenário base é o orçamento que o resto do plano usa." | Coleta, Metas, nota, equipe, canais | Planejamento Financeiro, Lançar o mês, Forecast, Ritmo |
| Investimentos (Planejamento Financeiro) | título "Investimentos e financiamentos de {anoPlano}"; "É aqui que entra tudo o que você vai comprar ou financiar no ano." | Plano de Ação (ações levadas), levantamento | caixa e resultado do plano financeiro |
| Plano de Ação | (a frase da entrega 2) + "ação com custo pode ir para os Investimentos" | OKRs | Investimentos |

- Coleta › Investimentos (`shared/InvestmentDataSheet.tsx`): o bloco "CAPEX (Investimentos em Ativos)" do ano base
  não é lido por conta nenhuma (confirme por busca antes). Vai para "Detalhes: o que foi investido em {anoBase}
  (para sua referência; não entra em conta)", aberto quando algum valor > 0, com a frase "O que você vai investir em
  {anoPlano} fica em Planejamento Financeiro › Investimentos" e atalho. Os outros blocos dessa aba que SÃO lidos
  ficam como estão, cada um com uma linha dizendo o que alimenta.
- `HelpGuide.tsx`: ajustar os passos que citam CAPEX e "People Analytics".

**Parada:** se alguma conta ler o CAPEX do ano base, não o recolha: reporte.

- [ ] testes falhando · implementar · suíte inteira + tsc · commit `feat: cada tela diz de onde vem e para onde vai`
