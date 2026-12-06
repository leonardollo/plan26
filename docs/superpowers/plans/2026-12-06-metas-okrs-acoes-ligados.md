# Metas, OKRs, KPIs e Plano de Ação ligados, com a IA ajudando — plano de implementação

> **Para quem executa:** use `executing-plans`. Um commit por tarefa. Leia `usePlanData.tsx` e `geminiService.ts` por faixa. Fatos de partida (arquivo:linha) em `docs/superpowers/plans/2026-12-06-fila-das-25.md`, seção "Entrega D".

**Origem:** Leonardo, 06/12/2026: "metas e objetivos, de onde é preenchido isso? E a parte comercial por que não preenche? Meta de pessoas também, e objetivos estratégicos, isso tá ligado com os OKRs? Essa tela não tá legal. As OKRs e KPIs não estão sendo alimentadas, isso tem que conectar com plano de ação. O plano de ação a IA tem que me ajudar a fazer para garantir o cumprimento das metas. Em orçamento tem um botão pra gerar ações com IA, isso vai para o plano de ação?" Aprovado: "sim faz tudo".

**Nível:** Estrutural + Sensível (`usePlanData.tsx`, `geminiService.ts`).

## Restrições globais

- Nada entra no plano sem clique, item a item. Saída de IA é texto de terceiro: sem HTML, sem link. Reuse o padrão de `src/utils/acoesSugeridas.ts` (lista fechada de campos, tudo o que grava aparece na proposta).
- O sistema não chuta: sugestão calculada só quando há dado; senão "falta informar X" com atalho.
- Plano existente abre com os mesmos números. Campos novos opcionais.
- A IA só por `gerarTexto`/`gerarJson`. Não mexa em `src/services/ia/`, `supabase/`, planilha. IA simulada nos testes. Sem ano fixo. Node 24.
- Texto de tela em português simples; corrija os sem acento da tela que tocar (`GoalSetting.tsx:97,147,157,282,285,322,347`; `OkrsAndKpis.tsx:345` "Key Result" → "resultado-chave"; `ScenarioPlanning.tsx:208,456`; "Aba 7" em `PlanSummary.tsx:236`; cabeçalhos "4." e "5.").

## Tarefa 1 — Metas: de onde vem cada número, com sugestão calculada (`GoalSetting.tsx`, função pura nova `src/utils/calculos/sugestoesDeMetas.ts`)

`sugestoesDeMetas(planData, goals, summary)` devolve, por campo, `{ valor, conta, falta }`:
- **Ticket médio:** o do ano base (`summary2025.ticketMedio`). Conta: "receita de {anoBase} ÷ clientes ativos".
- **Taxa de conversão:** vendas ÷ leads do ano base (`taxaConversaoLeadCliente`, só com `temBaseConversao`).
- **Clientes novos por mês:** (meta de receita do ano − receita que os clientes atuais já trazem) ÷ (ticket × meses que o cliente novo paga no ano, em média 6,5 para entradas distribuídas). Use a receita recorrente que `entradaDaPonte`/`descidaDaMeta` já calculam; se não existir, `falta: 'clientes ativos no fim de {anoBase}'`. **Parada:** se não houver no código uma noção de receita dos clientes atuais, pare e relate o que existe antes de inventar a fórmula.
- **Headcount:** pessoas no fim do ano base + contratações da aba Contratações.
- **Turnover:** o do ano base (`turnoverPercent`), com a frase "manter ou reduzir".
- **Investimento em treinamento:** o do ano base corrigido pela inflação prevista.
Na tela, ao lado de cada campo: "De onde vem: digitado / importado / sugerido" não é rastreável hoje; em vez disso mostre a sugestão: "Sugestão: X (conta)" com o botão "Usar". Campo vazio com sugestão disponível fica destacado. Nada é preenchido sozinho.
- Topo da tela: faixa "Como preencher": 1) receita e lucro, 2) comercial, 3) pessoas, 4) objetivos, e em cada bloco "Para onde vai" (orçamento, OKRs, ritmo).
- Campo novo "Meta de absenteísmo (%)" (`metaAbsenteismo`, já lido em `CommercialPlanning.tsx:509` e `ReportPreview.tsx:502`).

Exemplos: receita base 20.000.000, 200 clientes ativos → ticket 8.333,33 por mês. Sem leads no ano base → conversão "falta informar leads e vendas em Coleta › Comercial".

## Tarefa 2 — Sugestão de metas da IA vira proposta campo a campo

Hoje `getGoalSuggestions` + `usePlanData.tsx:1483` substituem as categorias inteiras e apagam `metaRoiTreinamento` e `metaAbsenteismo`. Passa a: a resposta vira propostas (campo, valor de hoje, valor sugerido, motivo) num quadro "Sugestões da IA", com "Usar" / "Ignorar" por campo e "Usar todas"; só o campo aceito muda. Teste de regressão: `metaRoiTreinamento` digitado sobrevive a "Usar todas".

## Tarefa 3 — Objetivo estratégico vira OKR completo

"Virar OKR" (`GoalSetting.tsx:227-235`, `criarOkrDoObjetivo` em `usePlanData.tsx:1979-1985`) passa a abrir um quadro: escolher o setor (os mesmos de `OkrsAndKpis.tsx:160`) e, se houver IA configurada, "Pedir resultados-chave à IA": função nova `sugerirResultadosChave(objetivo, setor, contexto)` (`gerarJson`, esquema fechado: até 4 itens `{ nome, unidade, valorAtual?, meta? }`), mostrados como propostas com aceite um a um. Sem IA: cria o OKR com o setor e um resultado-chave em branco para preencher. Em Metas, cada objetivo mostra "Já é OKR: N resultados, M ações" com atalho.

## Tarefa 4 — KPIs com valor real

- `types.ts:910` e a tela: "Real {anoBase}" passa a ser editável.
- Campo opcional novo no KPI: `indicador?: 'receita' | 'margemEbitda' | 'ticketMedio' | 'taxaConversao' | 'turnover' | 'faturamentoPorPessoa' | 'cac'`. Com ele, a tela mostra: "Real {anoBase}" lido de `summary2025` (não digitado) e "Realizado até agora em {anoPlano}" quando o "Lançar o mês" dá para calcular (receita e margem; os outros dizem "ainda não medido em {anoPlano}"). Seletor "Ligar a um número do sistema" em cada KPI; KPIs criados pelo "Montar a partir das metas" já vêm ligados quando houver correspondência.
- Resultados-chave: além de receita, lucro e margem (`okrsDasMetas.ts:330-370`), ticket e clientes novos leem o realizado se a Coleta do ano do plano tiver o dado; senão "ainda não medido". **Não invente fonte:** se não existir dado realizado do ano do plano para um indicador, ele fica "ainda não medido".

## Tarefa 5 — Plano de Ação com a IA e a cobertura das metas (`ActionPlan.tsx`)

- Quadro novo no topo, "As metas estão cobertas?": lista os OKRs e resultados-chave com o número de ações ligadas a cada um; os sem ação em destaque. Função pura `coberturaDasMetas(okrs, acoes)`.
- Botão "Sugerir ações para o que está sem ação": função nova `sugerirAcoesParaResultados(resultadosSemAcao, contexto)` (`gerarJson`, até 3 ações 5W2H por resultado, no máximo 15 no total), validadas por `acoesSugeridas.ts`, cada proposta já com `okrId`/`keyResultId`, aceite uma a uma. Sem IA configurada: mensagem com atalho para Configurações.
- Cada ação mostra a que resultado serve; ação sem ligação mostra "não está ligada a nenhuma meta" com o seletor que já existe.

## Tarefa 6 — Orçamento: ações do cenário vão para o Plano de Ação (`ScenarioPlanning.tsx`)

- O campo de texto "Ações Estratégicas" (`:439-440`) ganha o botão "Levar para o Plano de Ação": cada linha não vazia vira uma proposta de ação (o quê = a linha; categoria "Estratégia"), com aceite uma a uma no mesmo quadro de propostas; a linha aceita é marcada "já está no Plano de Ação". O texto digitado não é apagado.
- "Gerar com IA" (gatilhos) e "Analisar Impacto": rótulos passam a dizer o que fazem ("Sugerir gatilhos de decisão com IA", "Explicar o efeito da nota estratégica com IA") e a frase "Isto não cria ações; para ações, use o botão acima."
- Prompt do impacto mostra "Peso: 0%" (`analise.ts:62-66`, `geminiService.ts` perto de `getStrategicScoreImpactAnalysis`): tire a linha de peso do prompt ou passe o peso real; e passe o nome do cenário para o texto não ser igual nos três.
- Código morto `getScenarioAnalysis` (`usePlanData.tsx:1742-1755`): confirme que nenhuma tela chama e remova.

## Foco da revisão

1. Texto malicioso em objetivo, linha de ação do cenário ou resposta da IA: nada é gravado sem clique, nada vira HTML/link.
2. "Usar todas" nunca apaga campo que a IA não devolveu.
3. Plano antigo (KPIs sem `indicador`, OKRs sem setor) abre igual.
4. Ação ligada a OKR removido depois: não quebra a cobertura.
5. Sugestão calculada com divisão por zero ou dado ausente: "falta informar", nunca `NaN`/0.

## Condições de parada

- A da tarefa 1.
- Qualquer número de plano existente mudando sem clique.

## Passos humanos

Nenhum.
