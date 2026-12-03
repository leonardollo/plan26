# Trilha guiada: o aluno sabe o que falta e qual é o próximo passo

**Data:** 2026-12-03 · **Nível:** Estrutural (tela nova no Dashboard, menu, regra de "etapa feita") ·
**Branch:** `feat/trilha-guiada`, empilhada sobre `feat/boas-vindas-sem-numero-inventado` (usa `camposEstimados`)

**Estado:** aprovada pelo Leonardo em 2026-12-03 ("Ok. Vamos fazer"). Ao detalhar o plano, três regras da tabela
não se sustentaram no código e foram corrigidas (ver "Correções ao detalhar").

## Objetivo

Hoje o aluno termina as boas-vindas e cai num menu de 25 itens, sem indicação de por onde começar, do que já fez
ou do que falta. A ordem certa existe, mas está no fim do "Guia de Uso" (`src/components/HelpGuide.tsx`, "Ordem
Recomendada para Preencher"), onde quase ninguém chega. O pedido do Leonardo é garantir o preenchimento.

**Sucesso:**
- ao abrir o PLAN, o aluno vê quantas etapas fez, qual é a próxima e um botão que leva até ela;
- o menu mostra, item a item, o que está feito, começado ou em branco;
- "feito" quer dizer que a pessoa colocou dado dela, não que abriu a tela nem que o sistema preencheu sozinho;
- a mesma conta de progresso serve depois ao painel do admin (projeto 4), sem ser refeita.

## Fora do escopo

- **Travar etapas.** A trilha orienta, não bloqueia: todo item do menu continua clicável, na mesma posição.
  Em aula o professor pode mandar pular, e quem já usa o sistema não perde nada.
- Tirar, esconder ou reagrupar itens do menu.
- O professor escolher a "etapa da semana" da turma. Depende de como a aula funciona, que ainda não foi descrito.
- Lembrete por e-mail ou WhatsApp para quem parou.
- O painel do admin com o progresso de cada aluno (projeto 4).

## Abordagens

1. **Progresso calculado a partir do que já está no plano (escolhida).** Uma função pura lê o plano e devolve o
   estado de cada etapa. Não grava nada novo e não mexe no banco. Vale no dia da publicação para todos os planos
   que já existem, e o admin vê o mesmo progresso ao abrir o plano de um cliente. Custo: a regra de cada etapa
   precisa ser bem escolhida, porque não há "marcar como feito" manual.
2. **O aluno marca cada etapa como concluída.** Simples de entender, mas mede clique, não preenchimento: é o
   mesmo problema das boas-vindas (parece feito e não está). Descartada.
3. **Assistente passo a passo, uma tela por vez, substituindo o menu.** É o que mais conduz, mas reescreve a
   navegação inteira, tira o menu de quem já usa e é a mais cara. Descartada por agora.

## 1. As etapas

Oito etapas, na ordem que o Guia de Uso já recomenda. "Planejamento Financeiro" e "Resumo e Relatório" não são
etapas: são o que a trilha oferece quando as oito estão feitas.

| # | Etapa | Tela (`View`) | Feita quando |
|---|-------|---------------|--------------|
| 1 | Dados da empresa | `settings` | nome e ramo preenchidos |
| 2 | Números de {anoBase} | `data-collection` | receita com algum mês acima de zero, alguma linha de custo ou despesa acima de zero, e nenhuma linha ainda marcada como estimativa (`camposEstimados` vazio) |
| 3 | Impostos | `taxes` | alguma alíquota ou valor de imposto acima de zero |
| 4 | Análise estratégica | `strategic-analysis` | ao menos um item em cada quadrante da SWOT |
| 5 | Metas e objetivos | `goal-setting` | meta de receita do ano preenchida |
| 6 | OKRs e KPIs | `okrs-kpis` | ao menos um objetivo com um resultado-chave |
| 7 | Comercial e RH | `commercial-planning` | ao menos um dado do planejamento comercial digitado |
| 8 | Orçamento e cenários | `scenario-planning` | a etapa 2 está feita e o crescimento do cenário Conservador está definido (orçamento em cima de estimativa não conta) |

Cada etapa tem três estados: **em branco**, **começada** (tem algum dado, não cumpre a regra) e **feita**.

Regras para escolher o campo exato das etapas 5 a 9, que ficam com quem construir (olhando `src/types.ts`):
- o que conta é dado digitado pela pessoa ou importado; valor que o plano novo já traz de fábrica não conta.
  Cada etapa tem um teste "plano recém-criado → em branco";
- o que as boas-vindas gravam sozinhas (crescimento dos três cenários, estimativa da Coleta) não pode, sozinho,
  deixar uma etapa "feita". Teste: "plano logo após as boas-vindas → só a etapa 1 feita; 2 e 8 no máximo
  começadas";
- a importação do diagnóstico (DPE) e a da planilha contam como preenchimento.

## 2. Onde aparece

**Dashboard, no topo (acima do que já existe):**

```
┌──────────────────────────────────────────────────────────────┐
│ Seu plano 2027            3 de 9 etapas feitas   ███░░░░░░   │
│ Próximo passo: Impostos · escolher o regime tributário       │
│ [ Continuar ]                                  Ver as etapas │
└──────────────────────────────────────────────────────────────┘
```

- "Continuar" abre a primeira etapa que não está feita, na ordem da tabela.
- "Ver as etapas" abre a lista das nove, com o estado de cada uma e um link para a tela.
- Com as nove feitas: "Plano completo" e os botões "Ver o resumo" e "Gerar o relatório".
- Etapa 2 começada por causa da estimativa: o texto do próximo passo é "trocar a estimativa pelos números reais".

**Menu lateral:** ao lado de cada um dos nove itens, uma marca: ✓ feita, meia-lua começada, nada em branco.
No alto do menu, a linha "3 de 9 etapas" com a barrinha. Os demais itens do menu não ganham marca.

**Guia de Uso:** o bloco "Ordem Recomendada" passa a usar a mesma lista (hoje ela é escrita à mão ali).

**Plano de cliente aberto pelo admin:** mostra a mesma trilha, com "Plano do cliente" no lugar de "Seu plano".

## 3. Como é feito

- `src/utils/trilha.ts` (novo, puro, sem React): `ETAPAS`, `estadoDaEtapa(etapa, plano)`, `progressoDoPlano(plano)`
  → `{ feitas, total, proxima, etapas: [{ id, rotulo, view, estado, oQueFalta }] }`. Recebe o mesmo objeto que é
  salvo no banco (`planData`, `goals2026`, `scenarios2026`, impostos), para o projeto 4 poder chamá-la com o
  plano de cada cliente. Tolera plano antigo com campo faltando: campo ausente é "em branco", nunca erro.
- `src/components/shared/CartaoDaTrilha.tsx` (novo): o cartão do Dashboard e a lista de etapas.
- `src/components/Dashboard.tsx`, `src/components/Sidebar.tsx`, `src/components/HelpGuide.tsx`: só acréscimos.
  O Dashboard precisa receber como ir para outra tela (`setCurrentView`), que hoje ele não recebe.
- Nada em `supabase/`, nada em `usePlanData.tsx`, nenhum campo novo no plano salvo.

## 4. Testes

- `trilha.test.ts`: para cada etapa, em branco / começada / feita; plano recém-criado; plano logo após as
  boas-vindas; plano antigo sem os campos; ordem do "próximo passo"; nove feitas.
- `CartaoDaTrilha.test.tsx`: mostra a contagem e o próximo passo; "Continuar" chama a tela certa; estado completo.
- `Sidebar`: as marcas aparecem nos nove itens e só neles; nenhum item some.

## Correções ao detalhar (2026-12-03)

- **Impostos:** o plano novo já nasce com o regime "Simples Nacional". "Regime escolhido" seria sempre verdade.
- **Orçamento e cenários:** a projeção é calculada sozinha a partir do crescimento, que as boas-vindas gravam.
  "Receita projetada acima de zero" ficaria feita sem o aluno fazer nada.
- **Planejamento financeiro:** a tela inteira é calculada (`calcularPlanoFinanceiro2026`); não há o que digitar.
  Saiu da trilha e virou destino do fim, junto com o resumo e o relatório.
- Onde o texto abaixo diz "nove", leia "oito".
- O Leonardo pediu, na mesma mensagem, melhorar a entrada de dados do Orçamento e um lugar para forecast. A regra
  da etapa 8 será revista quando isso for desenhado.

## Decisões minhas, para o Leonardo conferir

- A trilha não trava nada.
- "Resumo e Relatório" vira o prêmio do fim, não uma etapa.
- A etapa 2 só fica "feita" sem estimativa nenhuma. É a regra mais dura da lista, de propósito: é o dado de que
  todo o resto depende.
- Marketing, Plano de Ação, Acompanhamento Mensal e as telas de Gestão Financeira ficam fora da trilha, como já
  estão fora da ordem do Guia de Uso.

## Em aberto

- Como a aula funciona (o aluno preenche sozinho, ou parte é feita com o professor) pode mudar a ordem ou pedir a
  "etapa da semana". Não muda o que está descrito aqui; acrescentaria.
- Sem acesso aos dados de produção, não sei em que etapa os alunos atuais param. A trilha passa a mostrar isso, e
  o projeto 4 dá o número por aluno.
