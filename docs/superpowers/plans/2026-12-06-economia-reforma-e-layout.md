# Economia chegando na IA, reforma numa aba só e layout do financeiro — plano de implementação

> **Para quem executa:** use `executing-plans`. Um commit por tarefa. `geminiService.ts`, `usePlanData.tsx`, `Taxes.tsx`: leia por faixa. Fatos de partida em `docs/superpowers/plans/2026-12-06-fila-das-25.md`, seção "Entrega G".

**Origem:** Leonardo, 06/12/2026: "esses dados de economia, garante que a IA tá lendo certo"; "em impostos ainda tá confuso, tem cenário, simulador, engenharia, sugestão"; "em planejamento [financeiro], arruma o layout e vê se tá tudo certo, porque não tá claro ainda". Limpeza autorizada ("vê o que limpar pra não confundir"). Aprovado: "sim faz tudo". Itens 4, 16 e 21 da fila.

**Nível:** Estrutural + Sensível (`geminiService.ts`, `usePlanData.tsx`).

## Restrições globais

- Nenhum número de plano existente muda sem clique. Dado gravado nunca é apagado.
- O sistema não chuta: dado de economia só entra em prompt quando foi buscado do Banco Central, com a data; sem ele, a linha não vai.
- Saída de IA é texto de terceiro. A IA só por `gerarTexto`/`gerarJson`. Não mexa em `src/services/ia/`, `supabase/`, planilha. IA e Banco Central simulados nos testes. Sem ano fixo. Node 24.

## Tarefa 1 — Economia: guardada no plano e lida pela IA

Hoje (`CalendarioEEconomia.tsx:303-325`, `src/services/bancoCentral.ts`): Selic, IPCA 12 meses, dólar e o Focus do ano do plano (IPCA, Selic, PIB, câmbio) vêm da API pública do Banco Central, ficam só no localStorage, e só a inflação é usada (botão). Nenhuma função de IA lê.

- Ao "Atualizar", além do localStorage, grave no plano uma foto opcional `planData.economia: { buscadoEm: string (ISO), selicHoje, ipca12m, dolar, focus: { ipca, selic, pib, cambio } }` (todos `number | null`). Leitura sempre com leitor seguro; ausente = "não buscado".
- Na tela, acima dos números: "Fonte: Banco Central do Brasil (Selic, IPCA, dólar e a pesquisa Focus). Buscado em DD/MM/AAAA. Não é a IA que gera estes números." Foto com mais de 30 dias: aviso "Dados de DD/MM; atualize."
- Cada número ganha "para que serve no plano": IPCA previsto → inflação das despesas fixas (botão que já existe); Selic prevista → referência para juros de empréstimo novo; PIB previsto → comparar com o crescimento da sua meta; dólar → só para quem importa ou exporta.
- Função única `contextoDaEconomia(economia, anos)` em `geminiService.ts`: bloco curto com os números e a data ("Cenário econômico (Banco Central, buscado em …): …"), só os que existem. Entra nos prompts de: sugestão de metas, análise estratégica completa, gatilhos de decisão dos cenários, caminhos de crescimento (se existir), sugestão de impostos NÃO. Plano sem a foto → prompts idênticos aos de hoje (snapshot).
- Em Investimentos e financiamentos do ano do plano, no campo de juros do empréstimo novo: "Referência: a Selic prevista para {anoPlano} é X% ao ano (Y% ao mês). Bancos cobram acima disso." Só texto; não preenche.
- Em Metas, ao lado da meta de receita: "Sua meta cresce N% sobre {anoBase}; a economia deve crescer P% (PIB) com inflação de I%." quando há foto.

Exemplos (viram teste): foto com IPCA 4,2 e PIB 1,8, meta 26.000.000 sobre 20.000.000 → "cresce 30%; a economia 1,8% com inflação de 4,2%". Selic 12% ao ano → 0,95% ao mês (juro composto: (1,12)^(1/12) − 1). Sem foto → nenhuma frase e prompts iguais.

## Tarefa 2 — Impostos: a reforma numa aba só (`Taxes.tsx`)

Hoje: abas Configuração, Cenário Tributário, Simulador de Impacto, Engenharia Contábil, Sugestão para seu Negócio.
- Ficam três abas: "Seus impostos" (a principal, como está), "Reforma tributária" e "Análise da IA" (a antiga Sugestão).
- "Reforma tributária" junta, nesta ordem: (1) "O que muda e quando" (o cronograma e o "de 5 tributos para 3"); (2) "Quanto pode mudar para você" (o simulador, que usa os seus números); (3) "O que fazer" (créditos, split payment, checklist).
- **Sai da tela** (texto fixo, não é dado do aluno): o bloco "{ano}: Fase de Testes" quando esse ano já passou em relação ao ano do plano; "Contexto: Ajuste Fiscal do Governo"; "Setores que pagarão MAIS / MENOS" (listas genéricas sem fonte); "Reestruturação Societária e Operacional" (cisão, holding: conselho que depende de advogado). Antes de apagar cada bloco, confira que ele não lê nem grava dado do plano; se ler, mantenha e relate.
- No topo da aba: "Texto de referência sobre a reforma. As regras de {anoPlano} para a sua empresa estão em Seus impostos, no quadro da IA, com a fonte."
- Atalhos de outras telas para abas internas (`git grep -n "abaInicial\|'simulador'\|'engenharia'\|'cenario'\|'sugestao'"`) continuam abrindo algo equivalente.

## Tarefa 3 — Planejamento Financeiro: layout (`FinancialPlanning2026.tsx`, `InvestimentosFinanciamentos2026.tsx`)

- No topo, quatro cartões do ano lidos da conta atual: "Sobra no ano (lucro líquido)", "Caixa no fim do ano", "Menor caixa do ano (mês)", "Dívida no fim do ano". Caixa negativo em algum mês: faixa vermelha "Em {mês} o caixa fica negativo em R$ X: reveja prazos, retirada ou empréstimo."
- Ordem das abas: "1. O que vai acontecer em {ano}" (investimentos, empréstimos, aportes, retirada, prazos: é onde se digita) → "2. Resultado (DRE)" → "3. Fluxo de caixa" → "4. Balanço". Hoje a aba de digitar é a última. A aba inicial padrão continua a DRE para quem chega por atalho sem parâmetro; `abaInicial === 'investimentos'` continua funcionando.
- Tabelas: primeira coluna fixa ao rolar de lado (já é), linhas de subtotal destacadas, valores negativos em vermelho com sinal, e um seletor "Ver: mês a mês / por trimestre / só o ano" (trimestre soma fluxos e usa o último mês para saldos; reuse a regra de total do ano em `linhasDoPlanoFinanceiro.ts`).
- O seletor de cenário e o botão "Atualizar o planejamento financeiro" ficam numa barra só, com o aviso de desatualizado ao lado.
- Cabeçalho "10. Planejamento Financeiro" perde o número fixo (ou usa a posição real do menu).

Exemplo (vira teste): fluxo jan 10, fev 20, mar 30 → 1º trimestre 60; saldo final de caixa jan 100, fev 120, mar 150 → 1º trimestre 150; saldo inicial do trimestre = o de janeiro.

## Foco da revisão

1. Plano sem `economia`: todos os prompts e telas idênticos (snapshot).
2. Foto de economia estragada (texto, objeto, `NaN`): tratada como ausente.
3. Nenhum bloco apagado da reforma lia ou gravava dado do aluno.
4. Trimestre: saldos nunca são somados.
5. Celular: cartões empilham; abas rolam de lado.

## O que sai da tela (para o LOG e para o dono)

Duas abas de impostos (viram uma) e os quatro blocos de texto listados na tarefa 2.

## Passos humanos

Nenhum.
