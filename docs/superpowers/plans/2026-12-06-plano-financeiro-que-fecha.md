# Planejamento Financeiro que fecha, R$ por pessoa e contratações claras — plano de implementação

> **Para quem executa:** use `executing-plans`. Um commit por tarefa. Leia `usePlanData.tsx`, `CommercialPlanning.tsx` e `geminiService.ts` por faixa de linhas; ache os pontos com `git grep -n`.

**Origem:** auditoria de 06/12/2026 de `src/utils/calculos/planoFinanceiro.ts`, pedida pelo Leonardo ("acho que o planejamento financeiro tá errado em DRE, fluxo de caixa e balanço... verifica tudo"). Achados mostrados a ele com números; resposta: "sim, organiza isso e os indicadores cria o de R$/pessoa. Preciso melhorar essa parte ali porque tá confusa a contratação".

**Base:** `main` (`0a71bcb`). **Nível:** Estrutural + Sensível (`usePlanData.tsx`).

**Mudança de número aprovada:** o fluxo de caixa e o balanço de planos existentes mudam (estavam errados). A DRE só muda para Lucro Presumido quando o aluno responder que o IR não está na alíquota.

## O que a auditoria achou (cada item vira teste)

Com receita 26.000.000, caixa inicial 1.650.000, prazos 30/10/28:

1. Coluna "Total" do fluxo de caixa soma os saldos dos 12 meses (saldo inicial "49.010.010").
2. FCO = EBITDA − IR: ignora contas a receber, estoque e fornecedores, que o balanço mostra.
3. Retirada de lucros dos sócios não existe: o caixa só cresce.
4. Patrimônio líquido é "ativo − passivo": em dezembro o lucro é 398.425 e o PL cai 137.695. "Capital Social" e "Lucros Acumulados" ficam vazios.
5. Prazo 0 vira 30 (`|| 30`): recebimento à vista mostra 1.950.000 a receber; sem estoque mostra 569.400.
6. Estoque calculado sobre CMV + comissões + fretes.
7. O balanço não parte de uma posição inicial.
8. Lucro Presumido com alíquota efetiva preenchida zera IRPJ/CSLL sem perguntar.
9. A tela mostra conta velha até clicar em "Gerar/Atualizar", sem aviso.
10. Rótulos: "Outras Despesas Fixas (Personalizadas)" inclui o administrativo; "Custos Variáveis (Padrão)".

## Restrições globais

- A DRE de plano existente não muda, salvo o caso do IR descrito na tarefa 3.
- Acrescentar, nunca remover: campos e linhas novos entram; nada some.
- O sistema não chuta: prazo vazio ou 0 vale 0; dado que falta aparece como "não informado" com atalho.
- Texto de tela em português simples, com acento, sem sigla sem explicação (DRE, DFC, BP, EBITDA, FCO ganham o nome por extenso ao lado). Sem `NaN`/`Infinity`. Dado estragado: `num()`.
- Regra com exemplo vira teste, visto falhando antes. Node 24 para Vitest e tsc (ver AGENTS.md). Um comando simples por chamada.
- Não mexa em `supabase/`, `src/services/ia/` nem no formato da planilha.

## Foco da revisão

1. O balanço fecha sozinho em todos os meses (ativo = passivo + patrimônio, diferença < R$ 0,01), com investimento, empréstimo novo, dívida antiga, aporte e retirada ao mesmo tempo.
2. Variação do patrimônio no mês = lucro líquido + aportes − retiradas, sempre.
3. Variação do caixa do fluxo = variação da linha Caixa do balanço.
4. Plano antigo sem os campos novos abre sem erro e com a mesma DRE.
5. Prazo 0, vazio, texto, negativo: 0 dias, sem estoque nem contas a receber inventados.

## Tarefa 1 — A conta (`src/utils/calculos/planoFinanceiro.ts`)

**DRE:** igual a hoje. (O IR muda só pela tarefa 3.)

**Capital de giro, mês a mês** (prazo = `num()` do campo; vazio, 0 ou negativo = 0):
- Contas a receber = receita bruta do mês × prazo de recebimento ÷ 30.
- Estoque = **só CMV** do mês × prazo de estoque ÷ 30.
- Fornecedores = (custos variáveis + despesas operacionais do mês, como hoje) × prazo de pagamento ÷ 30.

**Posição inicial (fim do ano base):** caixa = `saldoCaixaFinal2025` (como hoje). Contas a receber, estoque e fornecedores iniciais = as mesmas fórmulas aplicadas a dezembro do ano base (`financialSheet`, valores `values2025`); se a função não receber esses dados, iniciais = os de janeiro (variação zero em janeiro). Acrescente um parâmetro opcional para o dezembro do ano base; quem chama em `usePlanData.tsx` passa.

**Fluxo de caixa (método indireto), linhas novas no tipo `DFC2026`:**
```
lucroLiquido
+ depreciacao
− variacaoContasAReceber   (aumento consome caixa)
− variacaoEstoques
+ variacaoFornecedores
= fco
fci  (como hoje)
entradasDeEmprestimos, aportes, − amortizacaoDeDividas (só o principal: parcela − juros, dívida nova e antiga), − retiradaDeLucros
= fcf
variacaoCaixa, saldoInicialCaixa, saldoFinalCaixa
```
Os juros já saíram no lucro líquido; não saem de novo no `fcf`.

**Retirada de lucros:** campo novo opcional `retiradaMensal?: number | null` em `InvestmentData2026` (o mesmo valor todo mês; ausente = 0).

**Balanço, linhas no tipo `BP2026`:**
- Ativo: caixa, contas a receber, estoques, ativo circulante, ativo não circulante (como hoje), total.
- Passivo: fornecedores, empréstimos de curto e de longo prazo (como hoje), totais.
- Patrimônio: `capitalSocial` = patrimônio inicial (ativo inicial − passivo inicial) + aportes acumulados; `lucrosAcumulados` = lucro líquido acumulado − retiradas acumuladas; `patrimonioLiquido` = soma dos dois; `totalPassivoPL`.
- Linha nova `conferencia` = total de ativos − total passivo e patrimônio. Tem de dar 0.

Exemplos (viram teste): com os números da auditoria, a conferência é 0 nos 12 meses; ΔPL de dezembro = lucro líquido de dezembro; prazo 0 → contas a receber 0 e estoque 0; retirada de 40.000 por mês → caixa de dezembro 480.000 menor e lucros acumulados 480.000 menores; receita crescendo de um mês para o outro com prazo 30 → FCO menor que o lucro naquele mês.

**Parada:** se a conferência não der 0 por causa de `investimentos.ts` (ativo não circulante, saldos de dívida), pare e relate onde, com números; não ajuste o balanço com conta de chegada.

## Tarefa 2 — A tela (`FinancialPlanning2026.tsx`, `InvestimentosFinanciamentos2026.tsx`, relatórios que mostram as mesmas tabelas)

- Fluxo de caixa mostra todas as linhas da tarefa 1, com os subtotais em negrito. Na coluna do ano: saldo inicial = o de janeiro; saldo final = o de dezembro; as outras somam.
- Balanço mostra as linhas de patrimônio preenchidas, com os rótulos "Patrimônio no início do ano e aportes" e "Lucros do ano que ficaram na empresa", e a linha "Conferência (tem de dar zero)". Diferença maior que R$ 1 → faixa vermelha "O balanço não fecha: diferença de R$ X. Avise o suporte." (não deve acontecer).
- Rótulos da DRE em português simples, com a sigla entre parênteses quando existir: "Custos variáveis (o que foi vendido, comissões e fretes)", "Outros custos variáveis (os que você criou)", "Administrativo e outras despesas fixas", "Resultado da operação (EBITDA)", "Resultado depois da depreciação (EBIT)", "Juros de empréstimos", "Imposto de renda e contribuição social (IRPJ e CSLL)". Nome das abas: "Resultado (DRE)", "Fluxo de caixa", "Balanço", e a de investimentos como está.
- Cada linha ganha uma frase curta "de onde vem" (texto pequeno sob o rótulo ou `title`), por exemplo "receita do mês × prazo de recebimento ÷ 30".
- Acima das tabelas, um bloco "Como ler", em três frases: o resultado mostra se sobra; o fluxo de caixa mostra quando o dinheiro entra; o balanço mostra o que a empresa tem e deve no fim de cada mês.
- Aviso de conta desatualizada: a tela recalcula em memória e compara com o que está gravado; se diferir, faixa "Estes números são de antes da sua última mudança. Clique em Atualizar." O botão passa a se chamar "Atualizar o planejamento financeiro".
- Em "Investimentos e financiamentos": campo "Retirada de lucros dos sócios por mês (R$)", com a frase "Sai do caixa todo mês e não entra no resultado."; e os três prazos do capital de giro visíveis ali também (mesmo dado da Coleta, mesmo atualizador), com "0 = à vista / sem estoque".

## Tarefa 3 — Imposto de renda no Lucro Presumido (`impostos.ts`, `Taxes.tsx`)

Campo opcional novo em `TaxesData`: `aliquotaIncluiIrpjCsll?: boolean`. Ausente = `true` (comportamento de hoje, mesmos números).

- `irpjCsllMensal` e `irpjCsllAnual`: no Lucro Presumido com alíquota efetiva > 0 e `aliquotaIncluiIrpjCsll === false`, o IR = (irpj + csll) % × receita, como já acontece sem alíquota efetiva.
- `Taxes.tsx`, só para Lucro Presumido, logo abaixo da pergunta única: "Esse percentual já inclui o imposto de renda e a contribuição social (IRPJ e CSLL)?" Sim / Não. Em "Não", mostra os dois campos (IRPJ % e CSLL % sobre a receita, os mesmos dos Detalhes) e dois botões de preenchimento: "Regra geral de serviços (4,8% e 2,88%)" e "Regra geral de comércio e indústria (1,2% e 1,08%)", com a nota "Sem o adicional de 10% do IRPJ. Confirme com o contador." Em "Não" com os dois vazios: aviso "Sem esses dois percentuais o imposto de renda fica zerado no resultado."
- Se o levantamento importado tiver a linha "Imposto de renda e CSLL" da aba 2 com valor (confira a chave em `chaves.ts`/`paraOPlano.ts` e onde o bruto fica em `planData.levantamento`), mostre: "No levantamento você informou R$ X de IRPJ e CSLL pagos à parte (Y% da receita)." com o botão "Usar Y%" que marca "Não" e preenche IRPJ com Y e CSLL com 0, e a nota de que o total é o que importa para a conta. Só no clique.

Exemplos: Presumido, alíquota 6,65, campo ausente → IR 0 (igual a hoje). `false`, irpj 4,8, csll 2,88, receita 1.000.000 → 76.800. Simples e Real: nada muda.

## Tarefa 4 — Indicador "R$ por pessoa"

- `Summary2025` ganha `faturamentoPorPessoa` (receita bruta do ano base ÷ nº médio de colaboradores, o mesmo `headcountMedio` de `custoColaboradorAno`) e `resultadoPorPessoa` (resultado ÷ o mesmo nº). Sem colaboradores informados: `null`, e a tela diz "informe a equipe em Coleta › Pessoas".
- Função pura nova em `src/utils/calculos/indicadores.ts`: `porPessoa(valor, pessoas)`.
- Onde aparece: ao lado de "Custo/Colaborador/Ano" em todo lugar que hoje mostra esse indicador (`git grep -n custoColaboradorAno`), com o rótulo "Faturamento por pessoa (R$/pessoa no ano)" e, ao lado, por mês (÷ 12). E na aba de contratações (tarefa 5), o do plano: meta de receita do ano ÷ equipe no fim do ano.

Exemplo: receita 20.000.000, média de 48 pessoas → 416.666,67 por pessoa no ano; 34.722,22 por mês.

## Tarefa 5 — Aba "Contratações" de Comercial e RH (`CommercialPlanning.tsx`, `renderHiringTab`)

Hoje: palavras em inglês e sem acento ("Headcount", "Budget", "Custo Medio"), custo por pessoa **por ano** (o aluno pensa por mês), e duas contas misturadas (custo da equipe inteira e custo das novas).

- Título: "Contratações de {ano}". Rótulo da aba: "4. Contratações". Corrija os acentos do bloco.
- No topo, quatro cartões: "Pessoas hoje", "Vai contratar em {ano}", "Equipe no fim de {ano}", "Quanto entra a mais na folha em {ano}" (= soma de `custoContratacoesMensal`, só os meses trabalhados). E dois de produtividade: "Faturamento por pessoa hoje" (tarefa 4) e "Faturamento por pessoa no plano" (meta de receita ÷ equipe no fim do ano), com a variação em %.
- Tabela, nesta ordem: Setor | Pessoas hoje | Vai contratar | Mês de entrada | **Custo por pessoa por mês (R$)** | Custo por pessoa por ano (R$) | **Custo das novas em {ano}** (só os meses trabalhados) | Equipe no fim do ano | Custo da equipe inteira em um ano cheio (referência).
  - "Custo por pessoa por mês" é campo novo de digitação que lê e grava o mesmo dado (`avgAnnualCost` = mensal × 12); a coluna anual continua editável. Mudar um atualiza o outro. Nenhum campo novo no tipo.
  - "Custo das novas em {ano}" = contratações × custo mensal × meses do mês de entrada até dezembro. Exemplo: 3 pessoas, R$ 7.500 por mês, entrada em fevereiro → 3 × 7.500 × 11 = 247.500. É este número que vai para o orçamento; a frase sob a tabela diz isso.
- A caixa azul vira três frases: o que digitar (salário + encargos + benefícios de uma pessoa, por mês); o que o sistema faz (soma na folha só as novas, a partir do mês de entrada; quem já trabalha entra pela folha do ano base corrigida); e a referência do ano base por mês e por ano.
- Linha de total com os mesmos totais.

## Condições de parada

- A da tarefa 1.
- DRE de plano existente mudando fora do caso da tarefa 3.
- Algum relatório ou tela depender do formato antigo de `DFC2026`/`BP2026` de um jeito que exija remover linha.

## Passos humanos

Nenhum.
