# Metas e OKRs ligados de verdade — plano de implementação

> **Para quem executa:** use `executing-plans`. Um commit por tarefa. Leia `src/hooks/usePlanData.tsx` e `src/components/CommercialPlanning.tsx` por faixa de linhas.

**Origem:** auditoria de 05/12/2026 do desenho `docs/superpowers/specs/2026-12-03-tudo-conectado-design.md` contra o `main`: a entrega 2 ficou pela metade. Leonardo, 05/12: "temos que fazer ainda o que não tem… executa".

**Base:** `fix/tres-decisoes` (PR 28). **Nível:** Estrutural + Sensível (`usePlanData.tsx`).

## Restrições globais

- **Plano existente abre com os mesmos números.** Nenhuma conta muda de fonte sozinha: toda mudança de número acontece por um clique do aluno. Se uma tarefa exigir o contrário, pare.
- Acrescentar, nunca remover. Texto de tela em português simples, com acento.
- Linha sem dado fica vazia e pede preenchimento, com atalho para a tela certa (`onIrPara` / `irPara(view, aba?)`, já usado nas faixas "Como se conecta"). O sistema não chuta.
- Regra de negócio com exemplo vira teste; teste de regressão só conta depois de visto falhando.
- Node 22 não roda o Vitest: `npx -y -p node@24 node node_modules/vitest/vitest.mjs run …` e `…/typescript/bin/tsc --noEmit`.
- Um comando simples por chamada; editar com a ferramenta de edição. `semAnoFixo` reprova ano fixo no código.

## Foco da revisão

1. Plano antigo, com OKRs criados antes desta entrega (sem o valor de origem gravado): abre sem aviso falso de "a meta mudou" e sem perder nada.
2. Alvo de resultado-chave editado à mão: "Atualizar" só troca com clique, e o aviso mostra o valor digitado e o novo.
3. "Atual" digitado × realizado lido do Lançar o mês: o digitado vence; o automático nunca grava no plano sozinho.
4. Ação ligada a um resultado-chave que foi apagado: a ação continua, mostra "resultado-chave apagado", não quebra.
5. Funil vazio: a comparação e os resultados-chave de leads/vendas dizem o que falta preencher, sem `NaN`, `Infinity` nem divisão por zero.

## Tarefa 0 — Importação: o arquivo exportado pelo Numbers vira teste permanente

O arquivo `src/utils/levantamento/__fixtures__/levantamento-salvo-pelo-numbers.xlsx` já está na pasta (sem commit). Em `lerXlsx.test.ts`, ao lado do teste do Excel: `interpretar(lerXlsx(numbers))` dá o mesmo `levantamento` que o do arquivo gerado (comparar por aba, com `JSON.stringify`), sem problema de gravidade `impede`. Commit `test:` com o arquivo.

## Tarefa 1 — Metas comerciais × funil: comparar e sincronizar com um clique

Hoje: ticket, conversão e clientes novos das Metas (`GoalSetting.tsx`) não entram na descida (`orcamentoPelaMeta.ts:328-366`) nem no ritmo; quem manda é o funil de Comercial e RH.

- Nova função pura em `src/utils/calculos/metas.ts`: `compararMetasComFunil(metasComerciais, salesFunnel, descida)` → lista de linhas `{ campo: 'ticket' | 'conversao' | 'clientesNovos', nasMetas: number | null, noFunil: number | null, situacao: 'igual' | 'diferente' | 'faltaNasMetas' | 'faltaNoFunil' }`. "Igual" com tolerância de 0,5%. Clientes novos por mês das Metas × 12 compara com as vendas do ano que a descida pede.
- Tela de Metas, no bloco comercial, e a Descida da meta: quadro "Suas metas comerciais × o funil que o plano usa", uma linha por campo, com os dois números. Onde for `diferente` ou `faltaNoFunil`: botão "Usar este número no funil" (grava no `salesFunnel` pelo `updateCommercialPlanning` que já existe). Onde `faltaNasMetas`: botão "Trazer do funil para as metas". Frase fixa: "O orçamento, a descida da meta e o ritmo diário usam os números do funil."
- A taxa de conversão das Metas passa a ter uso: é a que vai para o funil no clique. Descubra qual taxa do funil corresponde (lead → venda, a conversão total); se o funil só tiver taxas por etapa e não houver uma total gravável, **pare e relate**.
- Exemplos: metas ticket 1.000, funil 1.200 → `diferente`, clique leva 1.000 ao funil e a linha vira `igual`; metas vazio, funil 1.200 → `faltaNasMetas`; os dois vazios → linha pede preenchimento; 1.000 × 1.004 → `igual`.

## Tarefa 2 — O OKR avisa quando a meta mudou

- Cada resultado-chave criado por "Montar a partir das metas" passa a gravar `valorDeOrigem` (o número da meta/descida no momento em que foi criado ou atualizado). Campo opcional em `types.ts`.
- Função pura `resultadosDesatualizados(okrs, metasAtuais, descida)` em `okrsDasMetas.ts`: para cada resultado com origem, compara o valor que seria gerado hoje com `valorDeOrigem`. Sem `valorDeOrigem` (plano antigo): compara com o alvo atual **só se** o alvo nunca foi editado — como não dá para saber, plano antigo não acusa nada até o próximo "Montar"/"Atualizar".
- Na tela de OKRs: selo "A meta mudou: era X, agora Y" no resultado, botão "Atualizar" nele e "Atualizar todos (N)" no topo. Atualizar troca alvo, início e `valorDeOrigem`. Se o alvo foi editado à mão (alvo ≠ `valorDeOrigem`), o selo diz "você digitou Z" e o botão continua sendo a única forma de trocar.
- "Montar a partir das metas" deixa de sobrescrever alvo editado à mão em resultado que já existe (`okrsDasMetas.ts:112`): só atualiza quando alvo = `valorDeOrigem` antigo; senão deixa o selo.
- Exemplos: meta de faturamento 1.500.000 → OKR com alvo 1.500.000; meta vira 1.800.000 → selo "era 1.500.000, agora 1.800.000"; clicar → alvo 1.800.000, selo some. Alvo digitado 1.600.000 e meta vira 1.800.000 → selo com "você digitou 1.600.000"; "Montar" de novo não troca.

## Tarefa 3 — O progresso lê o realizado do Lançar o mês

- Função pura `realizadoDoResultado(kr, realizadoDoAno)` em `okrsDasMetas.ts`: para resultados cuja origem é faturamento, lucro e margem, devolve o acumulado realizado do ano do plano, pela mesma leitura que o Forecast e o Ritmo usam (`realizadoDoMes`/`resultadoRealizado` em `lancamentoDoMes.ts`). Para os outros, `null`.
- Tela: quando "Atual" está vazio e há realizado, mostra o valor com o selo "vem do Lançar o mês (até {mês})" e usa no progresso; não grava no plano. Quando "Atual" foi digitado, vale o digitado, com a linha "o Lançar o mês mostra X" e um atalho. Sem lançamento: como hoje.
- Exemplos: alvo 1.200.000, lançados jan–mar somando 270.000 → progresso 22,5%, selo "até março"; "Atual" digitado 300.000 → 25%, com a linha do realizado; nenhum mês lançado → sem selo, progresso 0.

## Tarefa 4 — Ação ↔ resultado-chave nos dois sentidos

- Cartão da ação (`ActionPlan.tsx`): mostra objetivo **e** resultado-chave de origem, com atalho "Ver nos OKRs". Origem apagada: "resultado-chave apagado".
- Qualquer ação (manual, da IA, do diagnóstico) ganha "Ligar a um resultado-chave": seletor com os resultados agrupados por objetivo, e "Desligar".
- Cartão do resultado-chave (`OkrsAndKpis.tsx`): "Ações (N)" com os nomes e a situação de cada uma, e atalho para o Plano de Ação.
- Importar o diagnóstico (`usePlanData.tsx:1737-1756`) hoje substitui o plano de ação inteiro: passa a **preservar as ações ligadas a um resultado-chave** e as criadas à mão depois da última importação; se não der para distinguir as criadas à mão, preserve só as ligadas e **relate**.
- A ação "compra de um bem" ganha o mesmo seletor de mês da de gasto (hoje nasce sempre em janeiro, `usePlanData.tsx:277-278`); vazio = janeiro, como hoje.

## Tarefa 5 — Setores completos e avisos do que falta

- `okrsDasMetas.ts`: Pessoas ganha "Contratações no ano" (soma de `hiringProjection`; sem contratação planejada, não cria). Operação ganha "Margem bruta" e "Custo variável sobre a receita", lidos do orçamento do cenário base (mesmas fontes de `resumoDoCenario`); sem orçamento, não cria.
- Quando um resultado não pôde ser criado por falta de dado (funil, canais, contratações, orçamento), a tela lista, logo abaixo do botão: "Não deu para montar: leads, vendas (falta preencher o funil)", com atalho para a tela e a aba certas.
- "Vendas no ano" e "Clientes novos" no mesmo objetivo: quando divergirem mais de 0,5%, uma linha diz isso e aponta para o quadro da tarefa 1.
- Os três objetivos em texto da tela de Metas ganham "Virar OKR": cria um objetivo com aquele título, setor em branco, sem resultados; não duplica se já existir objetivo com o mesmo título.
- A frase das metas comerciais (`GoalSetting.tsx:122-132`) passa a mostrar a conta por extenso: "{ativos} clientes de hoje + {novos} novos por mês × ticket {ticket} = R$ X no ano".

## Condições de parada

- Qualquer número de plano existente mudar sem clique.
- A leitura do realizado exigir mexer em `lancamentoDoMes.ts` além de exportar o que já existe.
- As já citadas nas tarefas 1 e 4.

## Passos humanos

Nenhum.
