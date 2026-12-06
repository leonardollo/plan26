# Impostos: o total com IRPJ e CSLL à vista — plano de implementação

> **Para quem executa:** use `executing-plans`. Um commit por tarefa. `Taxes.tsx` e `usePlanData.tsx`: leia por faixa.

**Origem:** Leonardo, 06/12/2026: "a parte de imposto ainda não me achei, tem ali o valor de 8% que aparece, mas acho que não tá certo". Respostas dele: o 8% está no campo que preenche; regime Lucro Presumido; o certo é mais que 8%. Visto na tela dele (produção, só leitura): alíquota 8,00%, pergunta "já inclui IRPJ e CSLL?" em "Sim" (padrão de plano antigo), e logo abaixo "No levantamento você informou R$ 2.160.000 de IRPJ e CSLL pagos à parte (10,80% da receita)" com o botão "Usar 10,80%". O plano calcula R$ 2.080.000 (8%) sobre a meta de 26.000.000; com o IR seriam 18,8% = R$ 4.888.000. O quadro "Quanto daria em cada um" mostra Presumido 8,0% contra Real 18,4%, comparação torta. O "Resumo" mostra "Alíquota efetiva 8,0%".

**Nível:** Normal + Sensível se tocar `usePlanData.tsx` (evite; a conta já existe em `impostos.ts`).

## Restrições globais

- Nenhum número gravado muda sem clique. Plano antigo continua calculando igual até o aluno responder.
- Sem ano fixo. Texto em português simples. Node 24. Teste visto falhando antes.

## Tarefa 1 — O total na frente (`Taxes.tsx`, função pura nova em `impostos.ts`)

`totalDeImpostosSobreAReceita(taxes, { receita, lucroDoCenario })` devolve `{ sobreAVenda, irpjCsll, total, incluiIr: 'sim' | 'nao' | 'nao-respondido' }` em % da receita, usando as mesmas funções que o plano usa (`aliquotaDoAnoDoPlano`, `irpjCsllAnual`).
- Bloco 3 ("Quanto isso dá") passa a mostrar três linhas: "Imposto sobre a venda: 8% → R$ X", "Imposto de renda e contribuição social (IRPJ e CSLL): 10,8% → R$ Y", "Total: 18,8% → R$ Z por ano, R$ W por mês". Quando a resposta é "Sim", a segunda linha diz "já está dentro dos 8%".
- "Resumo": "Alíquota efetiva" vira "Total de impostos sobre a receita" com o total (não só a venda).
- Rótulo do campo no Presumido e no Real: "Imposto sobre a venda (%), sem IRPJ e CSLL" quando a resposta é "Não".

Exemplo (teste): receita 26.000.000, venda 8%, IRPJ 10,8%, CSLL 0, resposta "Não", Presumido → 2.080.000 + 2.808.000 = 4.888.000; total 18,8%. Resposta "Sim" → 2.080.000; total 8%.

## Tarefa 2 — Aviso quando o IR ficou de fora

Presumido, `aliquotaIncluiIrpjCsll` ausente ou `true`, e existe IR pago à parte no levantamento (`irpjCsllDoLevantamento`) OU a alíquota é menor que 11%: faixa âmbar no topo do bloco 2 e ao lado do total: "Parece que falta o imposto de renda. No Lucro Presumido de serviços, só IRPJ e CSLL costumam passar de 7% da receita. Com o que você informou no levantamento (10,8%), o total seria 18,8%, e não 8%." com o botão que já existe ("Usar 10,80%") logo ali. Sem levantamento: a faixa aponta para a pergunta e os botões da regra geral. Some quando o aluno responde (grave a resposta explícita mesmo se for "Sim": `true` explícito conta como respondido; para distinguir do padrão antigo use um campo opcional novo `aliquotaIncluiIrRespondido?: boolean`, só de tela, sem efeito em conta).

## Tarefa 3 — Regra geral com o adicional de 10%

Os botões "Regra geral" ignoram o adicional do IRPJ (10% sobre o lucro presumido acima de R$ 240.000 por ano). Função pura `irpjCsllPresumido({ receitaAnual, tipo: 'servicos' | 'comercio' })`: base = 32% (serviços) ou 8% IRPJ / 12% CSLL (comércio e indústria) da receita; IRPJ = 15% da base + 10% do que passar de 240.000; CSLL = 9% da base; devolve os dois em % da receita com duas casas. Os botões mostram o número já calculado para a meta de receita: "Serviços: IRPJ 7,91% e CSLL 2,88%". Nota: "Conta pela regra geral, com o adicional de 10%. Confirme com o contador."

Exemplo (teste): serviços, receita 20.000.000 → base 6.400.000; IRPJ 960.000 + 616.000 = 1.576.000 (7,88%); CSLL 576.000 (2,88%); soma 10,76%. Receita 600.000 → base 192.000, sem adicional: 4,8% e 2,88%. Receita 0 → sem número.

### Correção da tarefa 3 (dono, 06/12: "quero o valor certo de imposto conforme governo")

A conta da tarefa 3 segue a lei, e não a regra simplificada. A base presumida usa a LC 224/2025: a parcela da receita anual acima de R$ 5.000.000 tem a presunção acrescida de 10% (serviços 32% → 35,2%; comércio IRPJ 8% → 8,8% e CSLL 12% → 13,2%). Constantes nomeadas com a lei no comentário (`LIMITE_DA_PRESUNCAO_MAIOR = 5_000_000`, `ACRESCIMO_DA_PRESUNCAO = 0.10`). O botão vira "Calcular pela regra do governo" e mostra a conta linha a linha (base até 5 milhões, base acima, IRPJ 15%, adicional de 10% acima de R$ 240.000, CSLL 9%). Nota fixa: "Há um projeto (PLP 299/2026) que pode subir o acréscimo para 20%; não é lei. Confirme com o contador." Nada grava sem clique.

Os exemplos acima da tarefa 3 ficam substituídos por estes (testes):
- Serviços, receita 26.000.000 → base 1.600.000 + 7.392.000 = 8.992.000; IRPJ 1.348.800 + adicional 875.200 = 2.224.000 (8,55%); CSLL 809.280 (3,11%); soma 3.033.280 (11,67%).
- Serviços, receita 20.000.000 → base 6.880.000; IRPJ 1.032.000 + 664.000 = 1.696.000 (8,48%); CSLL 619.200 (3,10%).
- Serviços, receita 600.000 → base 192.000; sem adicional; 4,8% e 2,88%.
- Receita exatamente 5.000.000 → sem acréscimo. Receita 0 → sem número.

**Atualização (pesquisa de 06/12/2026):** o PLP 299/2026 foi aprovado no Senado (12/11) e na Câmara (23/11) e enviado à sanção em 24/11; sanção ou veto não confirmados. Ele sobe o acréscimo de 10% para 20% (serviços 38,4% sobre o excedente), previsto para janeiro do ano seguinte. Por isso a conta mostra os DOIS resultados lado a lado, com o rótulo de cada um: "Lei em vigor (LC 224/2025, acréscimo de 10%)" e "Projeto aprovado no Congresso, aguardando sanção (PLP 299/2026, acréscimo de 20%)", cada um com o seu botão "Usar". O parâmetro da função é `acrescimo: 0.10 | 0.20`. Nota: "Confirme com o contador qual vale para {anoPlano}."
- Teste extra: serviços, 26.000.000, acréscimo 20% → base 1.600.000 + 8.064.000 = 9.664.000; IRPJ 1.449.600 + adicional 942.400 = 2.392.000 (9,20%); CSLL 869.760 (3,35%); soma 3.261.760 (12,55%).
- CBS: o TCU calculou a alíquota de referência em 11,3% (Acórdão 2933/2026); o Senado ainda não fixou por resolução (CAE em 08/12). A constante `CBS_DE_REFERENCIA = 11.3` já bate; acrescente ao texto da tela "calculada pelo TCU; o Senado ainda pode mudar".

O imposto sobre a venda (ISS da cidade + PIS/COFINS ou CBS) continua informado pelo aluno ou pela IA com fonte: a alíquota da CBS do ano do plano não é constante do código além da referência que já existe.

## Tarefa 4 — Comparação dos regimes honesta

No quadro "Quanto daria em cada um", o regime atual usa o total da tarefa 1. Se o IR está "não respondido" no Presumido, o cartão mostra "8,0% sobre a venda; falta o IRPJ e CSLL" em vez de comparar 8% com 18,4%.

## Foco da revisão

1. Plano antigo: DRE, fluxo e balanço idênticos antes e depois (nada recalcula).
2. Simples: nenhuma faixa de aviso, total = alíquota.
3. Receita 0, alíquota vazia, texto: sem `NaN`.
4. Lucro Real: IR sobre o lucro, total mostra as duas linhas.
5. Celular: as três linhas do total empilham.

## Passos humanos

Leonardo clica "Usar 10,80%" (ou a regra geral) no plano dele.
