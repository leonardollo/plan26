# Impostos: o sistema dá o número quando a IA não sabe — plano de implementação

> **Para quem executa:** use `executing-plans`. Um commit por tarefa. `Taxes.tsx` e `geminiService.ts`: leia por faixa.

**Origem:** Leonardo, 06/12/2026: "dá erro quando peço ajuda pra IA pra gerar o tributário". Reproduzido no plano dele em produção (só leitura; Lucro Presumido, serviços, receita 20.000.000, meta 26.000.000): as duas chamadas da IA respondem 200, mas (a) "Preencher com a ajuda da IA" leva mais de 1 minuto e devolve só o regime, com a faixa "A IA não soube dizer: Alíquota efetiva. Pergunte ao contador." e nenhuma proposta de IRPJ/CSLL; (b) "Gerar Sugestão Tributária Personalizada" diz "pode levar até 30s" e levou cerca de 2 minutos e meio. Para ele isso é erro: pediu o número e não recebeu. Pedido anterior do mesmo dia: "quero o valor certo de imposto conforme governo".

**Nível:** Normal + Sensível (`geminiService.ts`).

## Restrições globais

- Nada grava sem clique. O sistema não chuta: cada parcela da estimativa mostra a conta e a origem; parcela sem dado fica "falta informar X" e o total diz que está incompleto.
- Saída de IA é texto de terceiro. Não mexa em `src/services/ia/`, `supabase/`, planilha. IA simulada nos testes. Sem ano fixo. Node 24. Teste visto falhando antes.

## Tarefa 1 — Estimativa do sistema, sempre (função pura `estimativaDeImpostosDoAno` em `impostos.ts`)

Entrada: regime, tipo (serviços | comércio e indústria), receita do ano do plano, base do ano base (para `cbsSugerida`), ISS/ICMS informados nos Detalhes ou no levantamento (`impostosPagosPorTipoDoLevantamento`), `acrescimo`. Saída: parcelas `{ nome, percentual | null, conta, origem, falta? }` e o total.
- **Lucro Presumido:** ISS (ou ICMS) = o informado; ausente → `falta: 'o percentual de ISS da sua cidade (2% a 5%)'`. CBS = `cbsSugerida(base)` quando o ano do plano ≥ `ANO_DA_CBS` (senão PIS/COFINS 3,65%), com a conta dos créditos que a função já faz e o aviso "alíquota de referência de 11,3% calculada pelo TCU; o Senado ainda pode mudar". IRPJ e CSLL = `irpjCsllPresumido` (já existe), nas duas versões de acréscimo.
- **Simples:** a tabela (`aliquotaEfetivaDoSimples`), quando há anexo. **Lucro Real:** venda como no Presumido (CBS com crédito) e IR "sobre o lucro do cenário" (função que já existe).
- Tela: no bloco 4, um quarto cartão "Pela regra do governo (conta do sistema)" e, no quadro "Sugestão da IA", quando a IA não devolve a alíquota, no lugar de "A IA não soube dizer" aparece: "A IA não fechou o número. Conta do sistema pelas regras de {anoPlano}:" com as parcelas, o total e um "Usar" por parcela (venda grava a alíquota sobre a venda com `aliquotaIncluiIrpjCsll: false`; IR grava IRPJ e CSLL com quatro casas). Parcela com `falta` não tem "Usar" e mostra o campo para informar.

Exemplo (teste): Presumido, serviços, receita 26.000.000, ISS 3%, `cbsSugerida` = 9,1% (valor simulado), acréscimo 10% → venda 12,1%; IRPJ 8,5538% + CSLL 3,1126%; total 23,77%. Sem ISS informado → total "incompleto: falta o ISS", sem "Usar" na venda, IR com "Usar".

## Tarefa 2 — A IA devolve o que sabe, e o tempo é dito certo

- `sugerirImpostos`: quando a resposta vem sem alíquota, sem IRPJ ou sem CSLL, a tela completa com a tarefa 1 (não é erro). No prompt, peça explicitamente o ISS do município do CNPJ quando souber (com fonte) e proíba devolver alíquota vazia sem dizer qual dado faltou.
- Textos de espera: "pode levar até 30s" → "costuma levar de 1 a 3 minutos; pode continuar usando a tela". Botão mostra o tempo decorrido. Se passar de 4 minutos, mensagem "A IA demorou demais. Tente de novo." com a estimativa do sistema já visível.
- Erro de verdade (rede, chave, limite): mensagem com o motivo em português e o atalho para Configurações; a estimativa do sistema continua visível.

## Foco da revisão

1. Plano existente: nenhum número muda sem clique; DRE igual.
2. `cbsSugerida` sem dados de compras: parcela com `falta`, nunca 0% nem 11,3% cheio calado.
3. "Usar" da venda no Presumido não duplica o IR (marca "Não" e mantém IRPJ/CSLL).
4. Resposta da IA malformada ou vazia: a tela mostra a estimativa, sem quebrar.
5. Simples acima do limite: sem número, com a frase certa.

## Passos humanos

Nenhum.
