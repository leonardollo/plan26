# Orçamento que parte da meta, e forecast contra a meta

**Data:** 2026-12-03 · **Nível:** Estrutural + Sensível (muda a conta central do plano, em `src/hooks/usePlanData.tsx`
e `src/utils/calculos/`) · **Branch:** `feat/orcamento-pela-meta`, sobre `feat/trilha-guiada`

**Estado:** aguardando aprovação do Leonardo. Nada foi construído.

## O pedido, nas palavras do Leonardo

- "A gente precisa ter um orçamento baseado em dados históricos, perspectiva de crescimento de mercado ou não,
  pessoas, custos, precificação, comercial, design, marketing... tudo tem que ser levado em consideração."
- "Vamos fazer orçamento com partida de meta."
- "Preciso ter um lugar para forecast."
- "Preciso melhorar a implementação de dados do Orçamento."
- Sobre as boas-vindas: "acho que fica meio vazio".

## Como é hoje (levantado no código em 2026-12-03)

- Receita do orçamento = receita do ano base × (crescimento digitado + nota da análise estratégica + bônus de
  produtividade). Custos variáveis acompanham a receita; fixos = ano base + inflação; a folha soma as contratações
  (`src/utils/calculos/cenario.ts`).
- **A meta não entra na conta.** `metaReceita`, meta de margem e de lucro só aparecem em telas de comparação e nos
  textos da IA. O aluno define a meta numa tela e o orçamento sai de outra, sem relação entre as duas.
- **O que o aluno preenche e não chega ao orçamento:** canais de demanda (verba, leads, receita esperada), taxas
  do funil, drivers (leads × conversão × ticket), toda a Precificação, tamanho e participação de mercado, metas
  comerciais. O crescimento do mercado entra só como um degrau numa nota.
- **Forecast existe, escondido** em "Acompanhamento Mensal": realizado até o mês + projeção do cenário base no
  resto do ano. Não compara com a meta. O "Comparativo DRE" lê a mesma receita realizada como líquida, enquanto o
  Acompanhamento a trata como bruta.
- O "cenário base" (o que alimenta plano financeiro, acompanhamento e relatórios) não é salvo: volta a
  "Conservador" toda vez que o plano é reaberto.

## Objetivo

O aluno define onde quer chegar, e o sistema mostra, área por área, o que precisa acontecer para chegar lá, quanto
isso custa e se a conta fecha. Depois, mês a mês, mostra se o ano vai bater a meta.

**Sucesso:**
- o orçamento do ano tem a receita igual à meta, e cada real acima do ano passado está atribuído a uma área;
- o que o aluno planeja em Comercial, Marketing, Pessoas e Preço muda o orçamento, na receita ou no custo;
- a tela diz, em uma frase, se a meta de lucro fecha, e se não fecha, quanto falta;
- existe um item "Forecast" no menu que responde: no ritmo atual, o ano fecha em quanto, e quanto preciso fazer
  por mês para bater a meta;
- quem já tem plano continua com o orçamento que tinha até escolher mudar.

## Fora do escopo

- "Design" como área própria. Não existe nada no sistema sobre isso hoje; entra, se o Leonardo quiser, como
  projeto com custo e data dentro de Investimentos, que já chega ao orçamento. Fica como pergunta em aberto.
- Importar a planilha de orçamento pronta. Vem depois, com o mesmo importador da Coleta.
- Orçamento por produto ou por centro de custo.
- Trocar os três cenários por outra coisa (ver Abordagens).

## Abordagens

1. **A meta vira a receita do cenário base, e uma "ponte" explica a diferença para o ano passado (escolhida).**
   Novo modo de projeção, "Partir da meta", ao lado de "%" e "Manual". Tudo o que já lê o cenário base (plano
   financeiro, acompanhamento, comparativo, relatórios) passa a refletir a meta sem ser reescrito. Planos
   existentes ficam no modo em que estão. Custo: mexe na conta central, exige cuidado e revisão de segurança.
2. **Quarto cenário chamado "Meta".** Mais limpo de explicar, mas o nome dos três cenários está espalhado pelo
   sistema inteiro e pelos planos salvos; é uma migração de dados. Descartada.
3. **Só uma tela de comparação "meta × orçamento".** Barata, mas mantém o problema: a meta continua fora da conta
   e o aluno segue preenchendo áreas que não mudam nada. Descartada.

## 1. A tela, de cima para baixo

**a) A meta.** Receita do ano e lucro (ou margem) que o aluno quer. O sistema distribui a receita pelos meses no
mesmo desenho do ano passado (quem vende mais em dezembro continua vendendo mais em dezembro); o aluno pode
ajustar mês a mês. É a mesma meta da tela "Metas e Objetivos": um lugar só, sem digitar duas vezes.

**b) A ponte: de onde vem o crescimento.**

```
Receita de 2026 (o que aconteceu)                 1.200.000
 + Mercado          cresce 4% ao ano                  48.000   ← Análise Estratégica
 + Preço            reajuste médio de 6%              72.000   ← Precificação
 + Clientes novos   180 clientes × ticket 900        162.000   ← Comercial (leads × conversão)
 − Clientes perdidos  retenção de 92%                −60.000   ← dados do ano base
 + Produtividade    equipe                            24.000   ← Pessoas
 = O que as áreas entregam                         1.446.000
   Meta                                            1.500.000
   Falta explicar                                     54.000   ← em vermelho
```

Cada linha traz o número da tela onde o aluno já planejou, com um link para ela. Linha sem dado aparece zerada,
com "preencher". "Falta explicar" é a parte da meta que nenhuma área assumiu: o aluno fecha aumentando uma
alavanca ou baixando a meta. Esse é o momento de ensino da tela.

**c) O que cada área precisa entregar.** A descida da meta: leads por mês, vendas por mês, vendedores
necessários, verba de marketing (leads × custo por lead), contratações. São contas que o sistema já faz em
"Comercial e RH", hoje em cima da soma dos canais; passam a partir da meta.

**d) Quanto custa.** Custos variáveis na proporção do ano passado sobre a receita da meta. Custos fixos: ano
passado + inflação + contratações (já é assim) + **verba de marketing dos canais** (hoje fica de fora) +
investimentos. O aluno continua podendo editar qualquer linha, mês a mês.

**e) Fecha?** "Com esta meta e estes custos, o lucro é R$ X (margem de Y%). Sua meta de lucro é R$ Z: faltam
R$ W." ou "A meta fecha."

## 2. Forecast

Item próprio no menu, em "Execução": **Forecast**. Usa o que o aluno já lança no Acompanhamento Mensal.

```
Meta do ano                     1.500.000
Realizado até abril               410.000   (meta até abril: 450.000 · 91%)
No ritmo atual, o ano fecha em  1.365.000   · 135.000 abaixo da meta
Para bater a meta, de maio a dezembro:  136.250 por mês  (o orçamento previa 131.250)
```

- Três leituras: realizado + orçamento do resto do ano; realizado + ritmo atual; quanto falta por mês.
- O mesmo para custos e lucro.
- O aluno pode rever o resto do ano (um "orçamento revisado"), sem apagar o orçamento original: os dois ficam
  lado a lado.
- Corrige a divergência entre Acompanhamento (receita bruta) e Comparativo DRE (receita líquida).

## 3. Boas-vindas

Deixam de pedir faturamento, margem e crescimento soltos. Pedem nome, ramo e **a meta do ano** em uma frase
("quanto você quer faturar e quanto quer que sobre?"), e entregam o aluno na trilha. A estimativa de receita/12 e
custos 60/40 deixa de ser gravada. A etapa "Orçamento" da trilha passa a ser "feita" quando não há nada em
"Falta explicar" e o aluno viu o "Fecha?".

## 4. Em que ordem construir

Três entregas, cada uma útil sozinha e revisada separadamente:

1. **A meta manda na receita, com a ponte e o "Fecha?"** (itens a, b, e). Inclui salvar qual é o cenário base.
2. **As áreas chegam ao custo e a descida parte da meta** (itens c, d) e as novas boas-vindas.
3. **Forecast** (seção 2).

## 5. Regras de conta, com exemplos (viram testes)

- Receita 2026 de 1.200.000, meta de 1.500.000: a soma das linhas da ponte + "falta explicar" é sempre 300.000.
- Mercado: receita base × taxa de crescimento do mercado. Taxa negativa tira (mercado encolhendo). Sem taxa: zero.
- Preço: aplicado sobre a receita base. Sem dado: zero.
- Clientes novos e perdidos: usam clientes e ticket do ano base; sem esses dados, as duas linhas ficam zeradas e
  a tela pede para preencher, em vez de inventar.
- Ano base sem receita (empresa nova): não há ponte; a meta vira a receita direto, distribuída igual nos 12
  meses, e a tela diz que não há histórico para comparar.
- Ano base com meses zerados (empresa que abriu em julho): a distribuição da meta usa só os meses com receita, e
  os demais recebem a média deles.
- Meta menor que o ano passado: a ponte funciona com sinal trocado ("falta explicar" negativo vira "sobra").
- Plano existente em modo "%" ou "Manual": nada muda até o aluno escolher "Partir da meta". Voltar para "%"
  restaura a conta antiga.

## 6. Riscos e paradas

- A conta central alimenta plano financeiro, relatórios e acompanhamento. Cada entrega roda a suíte inteira e a
  revisão de segurança; qualquer número de plano existente que mude sem o aluno ter trocado de modo é bloqueio.
- Salvar o cenário base e o modo novo acrescenta campos ao plano salvo. Não exige migração de banco (o plano é um
  único documento), mas plano antigo sem os campos precisa abrir igual a hoje, com teste.
- Outro desenvolvedor mantém a `main`: este trabalho vai por propostas separadas, na ordem da seção 4.

## Decisões minhas, para o Leonardo conferir

- Os três cenários continuam. O que muda é de onde vem a receita do cenário base.
- Quem já tem plano não é mudado à força.
- A meta é uma só, digitada em um lugar.
- Linha sem dado fica zerada e pede preenchimento; o sistema não chuta.
- "Design" fica fora por enquanto (ver Em aberto).

## Em aberto

- **Design:** o que o Leonardo quer que o orçamento considere aqui? Custo de um projeto (marca, site,
  embalagem), ou outra coisa?
- **Meta de lucro ou de margem:** as duas existem hoje. A tela "Fecha?" usa o lucro em reais e mostra a margem
  ao lado, salvo orientação diferente.
- **Preço:** a Precificação trabalha por produto. A ponte precisa de um reajuste médio; proposta: um campo
  simples de "reajuste médio do ano" na própria ponte, com a Precificação como apoio para chegar ao número.
