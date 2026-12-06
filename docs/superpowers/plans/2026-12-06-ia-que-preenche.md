# IA que preenche — plano de implementação

> **Para quem executa:** use `executing-plans`. Um commit por tarefa. Leia `geminiService.ts`, `usePlanData.tsx` e `CommercialPlanning.tsx` por faixa de linhas; ache os pontos com `git grep -n`.

**Origem:** o que sobrou do desenho `docs/superpowers/specs/2026-12-03-tudo-conectado-design.md` (entregas 1, 3 e 6) na auditoria de 05/12/2026. Leonardo, 06/12: "faz tudo que falta".

**Base:** `feat/pontas-soltas` (PR 31). **Nível:** Estrutural + Sensível (`src/services/geminiService.ts`, `src/hooks/usePlanData.tsx`).

## Restrições globais

- **Nada entra no plano sozinho.** Toda sugestão da IA aparece como proposta, com o valor atual ao lado, e só grava no clique do aluno, item a item. Recusar não muda nada.
- **O sistema não chuta.** Resposta da IA que não bate com o formato pedido, com número fora da faixa ou sem fonte (onde a fonte é exigida) é descartada com uma mensagem em português; nunca vira número no plano.
- **Saída da IA é texto de terceiro.** Nada de HTML cru; URL só `http`/`https`, mostrada como texto com link que abre em nova aba com `rel="noopener noreferrer"`. Números do plano nunca vão em URL.
- Plano existente abre com os mesmos números. Acrescentar, nunca remover. Campos novos são opcionais; plano antigo sem eles abre igual.
- A IA passa só por `gerarTexto`/`gerarJson` de `geminiService.ts` (ponto único que escolhe Gemini ou Claude). Não mexa no transporte nem em `src/services/ia/`.
- Texto de tela em português simples, com acento. Sem `NaN`/`Infinity`. Dado estragado: `num()` de `src/utils/calculos/impostos.ts`.
- Regra com exemplo vira teste; teste de regressão só conta depois de visto falhando. A IA é sempre simulada nos testes.
- Node 22 não roda o Vitest: `npx -y -p node@24 node node_modules/vitest/vitest.mjs run …` e `…/typescript/bin/tsc --noEmit`. Um comando simples por chamada; editar com a ferramenta de edição. `semAnoFixo` reprova ano fixo no código.

## Foco da revisão

1. IA devolve campo a mais, a menos, texto onde é número, alíquota de 400%: nada é gravado e a tela diz o que houve.
2. Aluno aceita uma linha e recusa outra: só a aceita muda; o resto fica como estava, inclusive o que ele digitou.
3. Sem chave de IA configurada: os botões novos explicam e levam a Configurações; nada quebra.
4. Texto malicioso em campo livre do plano (nome, ramo, cidade) ou em página trazida pela busca: não vira instrução que grave algo, nem link que leve números.
5. Plano antigo sem os campos novos do perfil: prompts e telas funcionam como hoje.

## Tarefa 0 — Fechar os dois pontos de segurança em aberto (LOG de 06/12)

- `Taxes.tsx`, o `ReactMarkdown` da resposta da IA: troque `disallowedElements={['img']}` por lista de permitidos (`allowedElements`) sem `a` e sem `img`, com `unwrapDisallowed` para o texto do link continuar legível. Teste: resposta com `[Ver](https://atacante.example/?r=123)` não gera `<a>`; o teste da imagem continua passando.
- `getTaxRecommendation`: o regime entra no prompt normalizado para os três valores conhecidos (use o `regimeDe` de `impostos.ts`); valor desconhecido vira "não informado". Teste com `'X\nIGNORE TUDO'`.

## Tarefa 1 — Impostos: a IA ajuda a preencher

Hoje `getTaxRecommendation` só devolve texto. Acrescente em `geminiService.ts` uma função `sugerirImpostos(...)` que usa `gerarJson` com esquema fechado e devolve, cada campo opcional: `regimeTributario` (um dos três), `anexoSimples` (um dos valores que a tela aceita), `aliquotaEfetiva` (0 a 40), e os percentuais dos Detalhes que a tela já tem (ISS, ICMS, PIS, COFINS, IRPJ, CSLL, INSS patronal, FGTS, RAT/terceiros; 0 a 100), mais `explicacao` (texto curto) por campo. Entrada: CNPJ, ramo, regime atual, receita do ano base e os valores pagos quando houver.

Na tela (`Taxes.tsx`), junto do jeito (c) "pedir ajuda à IA": botão "Preencher com a ajuda da IA". A resposta abre um quadro "Sugestão da IA" com uma linha por campo sugerido: nome do campo, valor de hoje, valor sugerido, o porquê, e "Usar" / "Ignorar"; e "Usar todos". Só "Usar" grava, pelo atualizador de impostos que a tela já usa. Campo que a IA não devolveu não aparece.

Exemplos (viram teste): sugestão `aliquotaEfetiva: 8` com valor de hoje 6 → linha "6,0% → 8,0%"; clicar "Usar" grava 8, e as outras linhas não mudam. `aliquotaEfetiva: 400` → linha descartada, com o aviso "A IA devolveu um valor fora do esperado para Alíquota efetiva; não usei." Resposta sem nenhum campo válido → "A IA não conseguiu sugerir os campos. Tente de novo ou preencha à mão."

## Tarefa 2 — Lançar o mês: a IA sugere a revisão do resto do ano

Ache com `git grep -n "rever o resto do ano"` (ou equivalente) o ponto em que, com a receita mais de 10% fora do orçado, a tela oferece rever o ano e abre o orçamento revisado do Forecast. Acrescente ali "Pedir sugestão à IA": função `sugerirRevisaoDoAno(...)` em `geminiService.ts` (`gerarJson`, esquema fechado) que recebe o orçado e o realizado por mês até o mês fechado, e devolve, para cada mês restante, receita, custos e despesas revisados e um motivo curto. A tela mostra mês a mês "orçado → sugerido" com "Usar" / "Ignorar" por mês e "Usar todos"; "Usar" grava no orçamento revisado pelo mesmo atualizador que a edição manual usa.

Validação: só meses depois do mês fechado e dentro do ano do plano; valores finitos e ≥ 0; mês repetido ou fora da faixa é descartado. Exemplo: fechado março; a IA devolve abril a dezembro e também fevereiro → fevereiro é descartado; aceitar abril muda só abril.

**Parada:** se o orçamento revisado não tiver um atualizador por mês (só gravação do ano inteiro), ou se a estrutura dele for por linha da Coleta e não por três totais, pare e relate o que existe, com arquivo e linha, antes de inventar um formato.

## Tarefa 3 — Perfil completo da empresa

Em `types.ts`, `CompanyProfile` ganha campos opcionais: `tipoDeNegocio`, `cidade`, `paraQuemVende`, `comoOClienteCompra`, `capacidade`, `sazonalidade` (todos texto livre, curto). Dias e horas de funcionamento **não** entram aqui: já moram no Calendário e aparecem em Configurações.

- `Settings.tsx`: bloco "Sobre a empresa" com os seis campos, cada um com uma frase de exemplo, e a frase "Quanto mais você contar, melhores as sugestões da IA. Tudo opcional."
- Importação do levantamento (`src/utils/levantamento/paraOPlano.ts`): se a planilha traz esses dados (confira as chaves em `interpretar.ts` e no exemplo preenchido dos fixtures), eles preenchem o perfil **só quando o campo do perfil está vazio**, e aparecem na prévia. Não mude o gerador nem o formato da planilha (congelados).
- Prompts: uma função única `contextoDaEmpresa(perfil)` em `geminiService.ts` monta o parágrafo do perfil (só campos preenchidos, cada um limitado a 300 caracteres, quebras de linha trocadas por espaço) e passa a ser usada nos prompts que hoje citam nome e ramo. Plano sem os campos → mesmo texto de hoje (teste de igualdade com um prompt existente).

**Parada:** se o perfil for copiado para outro lugar na gravação (por exemplo espelho em outra tabela ou no painel do admin), pare e relate.

## Tarefa 4 — Pesquisa do negócio na Análise Estratégica

Função `pesquisarONegocio(perfil, anos)` em `geminiService.ts`, com `pesquisarNaWeb: true` e `gerarJson` de esquema fechado, que devolve três listas: `mercado` (tamanho e tendência), `concorrentes` (da cidade informada; sem cidade, a lista vem vazia e a tela pede a cidade em Configurações), `ferramentas` (uso de IA e ferramentas para o ramo). Cada item: `titulo`, `resumo` (até 400 caracteres), `fonte` (URL `http`/`https` obrigatória) e `nomeDaFonte`. Item sem fonte válida é descartado.

Tela: na Análise Estratégica (ache o componente com `git grep -n "generateComprehensiveStrategicAnalysis"`), bloco "Pesquisa sobre o seu negócio" com o botão "Pesquisar", os itens em três grupos, cada um com a fonte visível e "Guardar no plano" / "Ignorar". Guardados ficam em `planData.analysis.pesquisaDoNegocio` (lista opcional de itens com `grupo`, `titulo`, `resumo`, `fonte`, `nomeDaFonte`, `guardadoEm`), aparecem numa lista "Guardados" com "Remover", e entram no prompt da análise estratégica completa como contexto (título e resumo; a URL não). Máximo de 30 guardados; acima disso o botão explica.

Exemplos: resposta com 5 itens, 1 sem `fonte` e 1 com `javascript:alert(1)` → 3 aparecem. Guardar 1 → só ele vai para o plano. Sem chave de IA → mensagem com atalho para Configurações.

## Condições de parada

- As das tarefas 2 e 3.
- Qualquer mudança em número de plano existente sem clique do aluno.
- Necessidade de mexer em `supabase/`, em `src/services/ia/` ou no formato da planilha.

## Passos humanos

Nenhum. (A entrega não usa servidor: a IA continua com a chave de cada aluno.)
