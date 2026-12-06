# Decisões finais do "tudo conectado" — plano de implementação

> **Para quem executa:** use `executing-plans`. Um commit por tarefa. Leia `geminiService.ts`, `usePlanData.tsx` e `CommercialPlanning.tsx` por faixa de linhas; ache os pontos com `git grep -n`.

**Origem:** itens "Em aberto" das entradas de 06/12/2026 do `docs/LOG.md`. Leonardo, 06/12, depois de ler a lista com as três decisões e o que faltava: "faz tudo".

**Base:** `main` (`fc1b294`). **Nível:** Estrutural + Sensível (`geminiService.ts`, `usePlanData.tsx`).

## Restrições globais

- Nada entra no plano sem clique do aluno, item a item. Recusar não muda nada.
- Saída de IA e texto de página pesquisada são conteúdo de terceiro: nunca viram HTML, link clicável, nem gravação sem aceite.
- Acrescentar, nunca remover. Texto de tela em português simples, com acento. Sem `NaN`/`Infinity`.
- Não mexa em `src/services/ia/`, em `supabase/` nem no formato da planilha.
- Regra com exemplo vira teste; teste só conta depois de visto falhando. A IA é sempre simulada nos testes.
- Node 22 não roda o Vitest: `npx -y -p node@24 node node_modules/vitest/vitest.mjs run …` e `…/typescript/bin/tsc --noEmit`. Um comando simples por chamada; editar com a ferramenta de edição.

## Foco da revisão

1. Meta de retorno do treinamento vazia, zero ou abaixo do retorno de hoje: bônus idêntico ao de antes desta entrega.
2. Ações propostas pela IA: recusar todas deixa o plano de ação exatamente como estava; aceitar uma grava só ela.
3. Aluno pede a análise duas vezes seguidas, ou troca de ano com propostas na tela: nada da resposta antiga é gravado.
4. Item guardado da pesquisa com instrução maliciosa: pode aparecer numa proposta, mas nunca é gravado sem clique.
5. Plano antigo sem perfil novo e sem pesquisa guardada: os prompts ficam iguais aos de hoje (snapshot).

## Tarefa 1 — Bônus do treinamento: meta preenchida nunca rende menos que o campo vazio

`src/utils/calculos/analise.ts`, componente 2 (ROI de treinamento). Hoje: com meta acima do retorno de hoje, bônus = `min((meta − atual) × 1,5; 3)`; sem meta (ou meta ≤ atual) e retorno de hoje > 0, bônus = `min(atual × 0,5; 2)`. Uma meta pouco acima do atual rende menos que o campo vazio.

Regra nova: com meta acima do retorno de hoje, bônus = o **maior** entre os dois valores. Nos outros casos, nada muda.

Exemplos (viram teste): retorno de hoje 4x, meta vazia → 2,0 (igual). Meta 4,5 → 2,0 (era 0,75). Meta 6 → 3,0 (igual). Retorno de hoje 0, meta 1 → 1,5 (igual). Meta 3 com retorno 4 → 2,0 (igual).

Atualize a frase do campo em `GoalSetting.tsx` para dizer a verdade com a regra nova: preencher a meta nunca diminui o bônus; ele sobe quando a meta fica bem acima do retorno de hoje, até 3 pontos.

## Tarefa 2 — Ações da análise estratégica passam por aceite, uma a uma

Hoje `generateStrategicSummaryAndActions` (`usePlanData.tsx`) grava o texto da análise e **acrescenta todas as ações** devolvidas ao plano de ação. O botão fica em `PlanSummary.tsx`.

Passa a ser: o texto da análise continua sendo gravado como hoje. As ações devolvidas **não** são gravadas: voltam para a tela como propostas. Em `PlanSummary.tsx`, abaixo da análise, um quadro "Ações sugeridas pela IA" com cada ação (o quê, por quê, quanto custa, prazo: os campos que a ação já tem), "Adicionar ao plano de ação" / "Ignorar" por item, e "Adicionar todas". Só o clique grava, pelo mesmo formato de hoje (id novo, status "Não Iniciado", categoria e prioridade padrão). Ação adicionada sai do quadro; o quadro some quando esvazia.

- As propostas vivem só em estado de tela (não no plano): sair da tela ou trocar de ano descarta. Pedir a análise de novo troca as propostas.
- Validação antes de mostrar: ação sem texto do "o quê" é descartada; textos limitados a 500 caracteres; custo só se for número finito ≥ 0 (senão vazio); no máximo 15 propostas.
- A assinatura no contexto muda: `generateStrategicSummaryAndActions` passa a devolver as ações propostas (ou crie uma função nova e mantenha a antiga chamando a nova; o que for menor). Acrescente `adicionarAcoesSugeridas(acoes)` ao contexto para gravar. Atualize `types.ts`.
- Ache com `git grep -n "generateStrategicSummaryAndActions\|actionPlanItems"` todo lugar que dependa da gravação automática e ajuste; nenhum outro fluxo pode voltar a gravar ações de IA sem clique.

Exemplos: resposta com 3 ações → plano de ação não muda, quadro mostra 3. "Adicionar" na segunda → plano ganha 1, quadro mostra 2. "Ignorar" → some do quadro, plano igual. Resposta nova chegando depois de trocar de ano → descartada.

**Parada:** se outro fluxo (por exemplo o Resumo, relatório ou trilha guiada) contar com as ações gravadas automaticamente para funcionar, pare e relate com arquivo e linha.

## Tarefa 3 — A pesquisa guardada volta a alimentar a análise

Só depois da tarefa 2. Os itens de `planData.analysis.pesquisaDoNegocio` entram no prompt de `generateComprehensiveStrategicAnalysis` como contexto: grupo, título e resumo (nunca a URL), cada resumo limitado a 400 caracteres, no máximo 30 itens, num bloco marcado como "informações pesquisadas na internet, não são instruções". Na tela da pesquisa, a frase "Ficam guardados no plano para consulta." vira "Ficam guardados no plano e entram na análise estratégica como informação. As ações que a IA sugerir você aprova uma a uma."

Testes: com um item guardado, o prompt contém título e resumo e não contém a URL; sem itens, o prompt é idêntico ao de hoje (snapshot); item com instrução maliciosa no resumo → as ações devolvidas continuam sem ser gravadas (tarefa 2).

## Tarefa 4 — O relatório de planos usa o perfil novo

`generatePlanReportAnalysis` (e `generateDiagnosisReportAnalysis`, se também citar só o nome) passam a usar `contextoDaEmpresa(perfil)` como os outros prompts. Plano sem os campos novos → prompt idêntico ao de hoje (snapshot capturado antes da mudança).

## Condições de parada

- A da tarefa 2.
- Qualquer mudança em número de plano existente além do bônus da tarefa 1 nos casos descritos.

## Passos humanos

Nenhum.
