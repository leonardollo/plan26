# Análise Estratégica que serve: canvas, crescimento com IA e valuation — plano de implementação

> **Para quem executa:** use `executing-plans`. Um commit por tarefa. `geminiService.ts` e `usePlanData.tsx`: leia por faixa. Fatos de partida em `docs/superpowers/plans/2026-12-06-fila-das-25.md`, seção "Entrega F".

**Origem:** Leonardo, 06/12/2026: "na análise estratégica a gente faz as ferramentas, mas não tá claro o que essa informação me traz. Acho que tinha que ter um canvas, e isso ser usado como benchmarking, e mais o uso de IA em como pode me ajudar em estratégia de crescimento. Me traz uma explicação melhor de o que eu ganho preenchendo isso do Bowman e Oceano Azul e curva. Não vale uma tabela de valuation com fator de multiplicação pra gente levar em consideração o crescimento?" Desenho em cinco pontos mostrado a ele; resposta: "certo" e "sim faz tudo".

**Nível:** Estrutural + Sensível (`geminiService.ts`, `usePlanData.tsx`).

## Restrições globais

- Nada entra no plano sem clique. Saída de IA é texto de terceiro: sem HTML, sem link; ações pela lista fechada de `src/utils/acoesSugeridas.ts`.
- O sistema não chuta: o múltiplo do valuation é digitado; o canvas é pré-preenchido só com o que o aluno já informou, marcado como "veio de …", e só grava no clique.
- Campos novos opcionais em `planData.analysis`/`marketAnalysis`; plano antigo abre igual e a nota estratégica de plano existente NÃO muda (canvas e valuation não entram na nota).
- A IA só por `gerarJson`/`gerarTexto`. Não mexa em `src/services/ia/`, `supabase/`, planilha. IA simulada nos testes. Sem ano fixo. Node 24.
- Benchmark entre empresas fica FORA desta entrega (depende de dados de outros alunos e de migração de banco; decisão pendente do dono).

## Tarefa 1 — "O que você ganha" em cada ferramenta (`StrategicAnalysis.tsx` e componentes de cada ferramenta)

Componente `shared/OQueVoceGanha.tsx` com três linhas fixas por ferramenta, conferidas no código antes de escrever (`analise.ts` e os prompts):
- **Mercado:** ganha "saber se você cresce junto, acima ou abaixo do mercado"; o sistema usa "o crescimento do mercado na nota estratégica e na explicação da meta".
- **Curva ABC (portfólio):** ganha "ver de quais produtos vem o dinheiro e o risco de depender de um só"; usa "a concentração do maior produto na nota".
- **SWOT:** ganha "forças para apoiar o plano e fraquezas para virar ação"; usa "as notas na nota estratégica e os textos na análise da IA e no relatório".
- **Oceano Azul:** ganha "onde você é igual ao concorrente (briga de preço) e onde pode ser diferente"; usa "as notas na nota e as quatro ações no relatório e na IA".
- **Relógio de Bowman:** ganha "se cada produto está caro, barato ou no ponto para o valor que o cliente percebe"; usa "a diferença entre valor e preço na nota".
- No topo da tela: "Para que serve esta etapa", dizendo que a nota consolidada soma (ou tira) pontos do crescimento dos cenários, com o número de hoje e o atalho para Orçamento e Cenários. Cada ferramenta mostra "quantos pontos esta ferramenta dá hoje" (use `scoreEstrategico`, que já devolve os componentes).
- Texto fixo "Oceano Azul vs Bowman" fica, sob o título "Qual a diferença entre as duas".

## Tarefa 2 — Fios soltos

- O portfólio (`productPortfolio`: nome, receita, custo, quantidade, até 30 itens, nomes limitados a 80 caracteres) entra no prompt de `generateComprehensiveStrategicAnalysis`, que hoje pede a Curva ABC sem recebê-la (`geminiService.ts` ~1263-1278).
- `suaParticipacao`: o prompt de metas manda "Market Share" quase sempre 0 (`~889`): mande a participação calculada na hora (receita ÷ tamanho do mercado) quando houver os dois dados; senão omita a linha. Troque "Market Share" por "Participação de mercado".
- Bowman e as quatro ações do Oceano Azul passam a aparecer no relatório da análise estratégica (`ReportPreview.tsx`/`StrategicAnalysisReport.tsx`), como tabela simples.
- Cada uma das quatro ações do Oceano Azul ganha "Levar para o Plano de Ação" (proposta com aceite, categoria "Estratégia").

## Tarefa 3 — Canvas do modelo de negócio

- Tipo novo opcional `planData.marketAnalysis.canvas`: nove campos de texto (até 600 caracteres cada): `segmentosDeClientes`, `propostaDeValor`, `canais`, `relacionamento`, `fontesDeReceita`, `recursosPrincipais`, `atividadesPrincipais`, `parceirosPrincipais`, `estruturaDeCustos`.
- Componente `CanvasDoNegocio.tsx`, bloco novo na Análise Estratégica, antes do SWOT: os nove blocos no desenho clássico (grade no computador, empilhado no celular), cada um com uma pergunta-guia em português simples.
- Função pura `sugestoesDoCanvas(planData)`: para cada bloco vazio, uma sugestão montada SÓ do que já foi informado, com a origem: segmentos ← "Para quem vende" do perfil; proposta de valor ← diferencial do Mercado; canais ← nomes dos canais da Demanda; fontes de receita ← os três maiores produtos do portfólio com a participação; estrutura de custos ← as três maiores linhas de custo e despesa do ano base com %; recursos, atividades, parceiros, relacionamento ← sem sugestão automática. Botão "Usar" por bloco; nada grava sozinho.
- Botão "Pedir ajuda à IA para completar": `sugerirCanvas(contexto)` (`gerarJson`, esquema fechado com os nove campos opcionais), propostas por bloco com valor de hoje ao lado, aceite um a um.
- O canvas preenchido entra no prompt da análise estratégica completa e no relatório.

## Tarefa 4 — Estratégia de crescimento com IA

- Função `sugerirCaminhosDeCrescimento(contexto)` (`gerarJson`): recebe perfil, canvas, SWOT, Oceano Azul, Bowman, portfólio, crescimento do mercado, meta de receita x receita base, e a pesquisa guardada (como informação, sem URL). Devolve até 3 caminhos: `{ nome, tipo: 'vender mais para quem já compra' | 'novos clientes no mercado atual' | 'novo produto ou serviço' | 'novo mercado', porQue, oQuePrecisa, risco, acoes: [ação 5W2H] (até 4) }`.
- Tela: bloco "Como crescer: caminhos sugeridos pela IA" no fim da Análise Estratégica, com os caminhos em cartões; cada ação com "Adicionar ao Plano de Ação" / "Ignorar" (mesma validação e mesmo quadro de propostas). Os caminhos ficam em estado de tela; "Guardar este caminho" grava o texto do caminho (sem as ações) em `planData.analysis.caminhosDeCrescimento` (lista opcional, até 6).
- Sem IA configurada: mensagem com atalho para Configurações.

## Tarefa 5 — Valuation simples

- Tipo opcional `planData.analysis.valuation: { multiplo?: number | null; dividaLiquida?: number | null }`.
- Função pura `valuation({ ebitdaBase, ebitdaPlano, multiplo, dividaLiquida })` em `src/utils/calculos/valuation.ts`: valor da empresa = resultado da operação (EBITDA) × múltiplo; valor para os sócios = valor da empresa − dívida líquida; devolve hoje (ano base), batendo o plano (EBITDA do cenário base do ano do plano) e a diferença em R$ e %. Múltiplo vazio, 0 ou negativo, ou EBITDA ≤ 0: sem número, com a frase certa ("informe o múltiplo" / "com resultado negativo esta conta não se aplica").
- Tela: bloco "Quanto a empresa vale (conta simples)" com: o campo "Múltiplo (quantas vezes o resultado anual)", a frase "Empresas pequenas e médias costumam ser negociadas por um múltiplo do resultado anual. O número depende do setor, do tamanho e do crescimento: pergunte a quem compra e vende empresas do seu ramo. O sistema não sugere o múltiplo."; dívida líquida pré-sugerida (dívidas − caixa da Coleta, botão "Usar"); a tabela "Hoje / Batendo o plano de {anoPlano} / Diferença"; e uma tabela de sensibilidade com o múltiplo digitado −1, ele mesmo e +1. Nota: "É uma conta de referência, não uma avaliação formal."
- Exemplo (vira teste): EBITDA base 3.000.000, EBITDA do plano 4.500.000, múltiplo 5, dívida líquida 1.000.000 → hoje 15.000.000 / 14.000.000 para os sócios; no plano 22.500.000 / 21.500.000; diferença 7.500.000 (+50% no valor da empresa).
- Entra no relatório do plano quando o múltiplo está preenchido.

## Foco da revisão

1. Nota estratégica e cenários de plano existente: idênticos antes e depois.
2. Texto malicioso em canvas, SWOT, pesquisa guardada ou resposta da IA: nada grava sem clique, nada vira HTML/link, URL nunca vai ao prompt.
3. Valuation com EBITDA negativo, múltiplo absurdo (1e9), texto: sem `NaN`/`Infinity`, com limite.
4. Canvas com 600+ caracteres ou quebra de linha: cortado ao gravar e ao ir para o prompt.
5. Sem chave de IA: tudo que não é IA funciona.

## Condições de parada

- Se `scoreEstrategico` não devolver os componentes por ferramenta de um jeito que dê para mostrar "quantos pontos esta dá", relate a forma do retorno antes de mudar a função (ela mexe nos cenários).

## Passos humanos

Nenhum.
