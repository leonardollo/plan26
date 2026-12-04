# Tudo conectado: o que o aluno preenche tem de servir para alguma coisa

**Data:** 2026-12-03 · **Nível:** Estrutural + Sensível (mexe em `usePlanData.tsx`, nas contas e, na entrega 6, em
`supabase/`) · **Ramo:** um por entrega, empilhados sobre `feat/coleta-ano-inteiro-na-tela`

**Estado:** aguardando aprovação do Leonardo. Nada foi construído.

## O pedido, nas palavras do Leonardo (2026-12-03)

- Impostos: "a IA tem que nos ajudar a preencher todos os campos... não seria melhor ter um campo só? Os valores
  pagos ali servem pra quê?"
- "Metas e objetivos conectam aonde? Como eu vou saber o EBITDA ali se não fiz nada ainda?"
- "As OKR não deveriam vir das metas? Ajusta isso pra ficar certo por setor."
- "O plano de ação nasce com base no quê?"
- "Comercial e RH se conectam como? Essa análise de pessoas tem que ficar mais clara."
- "Como fica a aba de investimentos se já tem isso em CAPEX?"
- "O acompanhamento mensal não fica meio estranho? O comparativo do DRE tem que ser a tela de preenchimento, mas
  ela tá ruim... e aqui permitir ajuste de forecast se não bater os números, e a IA ajudar."
- "Quero uma aba de economia: juros, Selic, feriados, dias úteis, datas importantes."
- "Uma aba para bater o faturamento: quanto tenho que fazer por dia, de acordo com os dias úteis, e por hora, e
  calcular também com base nas minhas metas comerciais."
- "Em configurações dá pra ligar o Claude? Não deveria ter mais dados para estipular melhor tudo?"
- "Na análise estratégica, tem algo que a IA pode pesquisar sobre cada negócio?"
- "Importar o diagnóstico: preciso melhorar." (falta ele dizer o quê)

## Como é hoje (levantado no código em 2026-12-03)

- **Impostos:** só a alíquota chega ao orçamento. "Total de impostos pagos" e os encargos da folha não são lidos
  por conta nenhuma. A IA só existe numa aba "Sugestão".
- **Metas:** receita, lucro e inflação entram nas contas. Margem EBITDA e as metas comerciais (clientes, ticket,
  conversão) não entram em nenhuma.
- **OKRs:** digitados ou gerados pela IA, que substitui tudo. Sem setor, sem responsável, sem ligação com metas.
- **Plano de ação:** manual, importado do diagnóstico ou gerado pela IA no Resumo. O custo ("quanto custa") não
  entra no orçamento.
- **Investimentos:** o bloco CAPEX da Coleta (ano base) não é lido por nada; o do Planejamento Financeiro é.
- **Acompanhamento Mensal e Comparativo DRE:** duas telas de lançamento do mesmo dado, com campos diferentes.
- **Calendário, feriados, Selic, meta por dia ou hora:** não existem. Há só "dias úteis = 252" digitado no funil.
- **IA:** só Gemini, chamado do navegador com a chave de cada aluno. Perfil da empresa tem 4 campos.

## Objetivo

Cada número digitado alimenta uma conta ou uma decisão, e a tela diz qual. O que não serve para nada sai da
frente (recolhido, nunca apagado). O que falta para o plano fazer sentido (calendário, economia, ritmo diário) entra.

**Fora do escopo:** trocar os três cenários; importar por planilha as abas não financeiras; aplicativo de celular.

## Abordagens

1. **Seis entregas pequenas, cada uma útil sozinha, na ordem do que mais destrava o preenchimento (escolhida).**
   Cada uma com plano, implementador, revisão e proposta próprios.
2. **Reescrever o fluxo inteiro como um assistente passo a passo.** Conduz mais, mas troca tudo de uma vez, com
   outro desenvolvedor mexendo na `main`. Descartada.
3. **Só explicar melhor as telas atuais.** Barato, mas mantém campos que não servem para nada. Descartada.

## Entrega 1: Impostos em uma pergunta

- Tela abre com **um campo**: "Quanto de imposto você paga sobre cada R$ 100 que vende?" (alíquota média).
- Três jeitos de chegar ao número, lado a lado: (a) "calcular pelos números de {anoBase}" (impostos ÷ receita da
  Coleta, já existe o dado); (b) "pela tabela do meu regime" (regime + anexo + faturamento → alíquota efetiva do
  Simples, conta determinística); (c) "pedir ajuda à IA", que explica o regime em português simples.
- Regime e anexo continuam (definem o IR sobre o lucro). Todo o resto (ISS, ICMS, PIS, COFINS, encargos, valores
  pagos) vai para "Detalhes", recolhido, sem perder o que já foi digitado.
- Exemplos: Coleta com receita 1.200.000 e impostos 96.000 → sugere 8,0%. Coleta vazia → o botão (a) fica
  desabilitado com "lance os números de {anoBase} primeiro". Alíquota digitada acima de 40% → aviso, não bloqueio.

## Entrega 2: Metas → OKRs por setor → plano de ação

- **Metas:** a tela pede só o que alguém sabe responder antes do orçamento: faturar, sobrar, clientes, ticket,
  pessoas. A margem deixa de ser digitada e passa a ser **mostrada** (lucro ÷ receita), com a do ano base ao lado.
  O valor digitado em planos antigos continua salvo e visível em "Detalhes".
- **Metas comerciais passam a contar:** clientes × ticket × 12 é comparado com a meta de receita, na própria tela:
  "suas metas comerciais somam R$ X; a meta de faturamento é R$ Y; faltam R$ Z". Entram também na descida da meta.
- **OKRs nascem das metas:** botão "Montar a partir das metas" cria um objetivo por setor (Comercial, Marketing,
  Pessoas, Financeiro, Operação), cada resultado-chave puxando um número da meta ou da descida (leads, vendas,
  contratações, margem). **Acrescenta**, não substitui. OKR ganha os campos setor e responsável.
- **Plano de ação nasce dos OKRs:** cada resultado-chave pode gerar ações; cada ação aponta para o OKR de origem.
  Ação com "quanto custa" e mês entra no orçamento como investimento do ano, se o aluno marcar "entra no orçamento".
- Exemplos: meta 1.500.000, 100 clientes × ticket 1.000 × 12 = 1.200.000 → "faltam 300.000". Plano sem meta →
  o botão de OKRs pede a meta primeiro. OKRs já existentes → continuam; os novos entram depois deles.

## Entrega 3: Lançamento do mês em um lugar só, com forecast

- O **Comparativo DRE** vira "Lançar o mês": um mês por vez, coluna "orçado" e coluna "realizado", a mesma lista de
  linhas da Coleta, Tab de linha em linha. Quem quer só o resumo digita três números (receita, custos, despesas).
- O **Acompanhamento Mensal** continua existindo como leitura (gráficos e análise), sem campos duplicados: os
  três campos dele passam a ler e gravar o mesmo dado.
- Ao fechar o mês, se a receita ficou mais de 10% fora do orçado: "Quer rever o resto do ano?" abre o orçamento
  revisado do Forecast já no mês seguinte, e a IA sugere a revisão (o aluno aceita linha a linha).
- A divergência registrada no log da entrega do Forecast (lançamento misto conta impostos duas vezes) é corrigida
  aqui, com teste.

## Entrega 4: Calendário, economia e ritmo diário

- **Calendário do ano:** dias úteis por mês calculados (feriados nacionais fixos e móveis por conta; estaduais e
  municipais o aluno marca; dias e horas de funcionamento vêm das Configurações). Substitui o "252" digitado.
- **Economia:** Selic, inflação (IPCA) e câmbio, com a previsão do boletim Focus do Banco Central, buscados da API
  pública do BC e guardados com a data da consulta; se a busca falhar, mostra o último valor e a data. A inflação
  sugerida alimenta o campo "inflação prevista" das Metas (o aluno confirma). Datas do comércio (Dia das Mães,
  Black Friday...) e datas do setor que o aluno acrescenta.
- **Ritmo ("quanto por dia"):** meta do mês ÷ dias úteis do mês = meta do dia; ÷ horas de funcionamento = meta da
  hora. Com as metas comerciais: vendas por dia, leads por dia, atendimentos por vendedor. Com o realizado do
  mês: "faltam R$ X em N dias úteis: R$ Y por dia".
- Exemplo: meta de março 132.000, 21 dias úteis, 8 h/dia → 6.285,71 por dia e 785,71 por hora. Mês sem meta →
  usa o orçamento e diz isso.
- "Previsão do tempo para o ano" não existe como dado confiável; entra como sazonalidade do próprio negócio
  (meses fortes e fracos, já pedidos no levantamento) e datas do setor.

## Entrega 5: Limpeza do que não se conecta

- **Investimentos:** o bloco CAPEX do ano base sai da Coleta (vai para "Detalhes", os dados ficam). A aba de
  investimentos do Planejamento Financeiro passa a se chamar "Investimentos de {anoPlano}" e é o lugar único.
- **Comercial e RH:** cada aba ganha uma linha no topo dizendo de onde vêm seus números e para onde vão
  ("a verba dos canais vira o marketing do orçamento"). "People Analytics" vira "Equipe: o que muda no resultado",
  com a conta do bônus de produtividade explicada. O "Plano de Execução" passa a ler o calendário da entrega 4.
- **Análise estratégica:** uma frase no topo dizendo o que ela faz no plano (a nota mexe no crescimento dos
  cenários; o crescimento do mercado entra na ponte da meta), com o efeito em reais ao lado da nota.

## Entrega 6: IA pelo servidor, com Claude, e perfil completo

- A IA passa por uma função no servidor (Supabase Edge Function), com chave da Gestão de Impacto guardada como
  segredo. O aluno não configura nada. Provedor escolhido no servidor: Claude ou Gemini. Limite de uso por aluno.
- **Perfil da empresa** ganha os campos do levantamento (tipo de negócio, cidade, para quem vende, como o cliente
  compra, dias e horas de funcionamento, capacidade, sazonalidade). Tudo opcional.
- **Pesquisa do negócio na Análise Estratégica:** a IA, com busca na web, traz tamanho e tendência do mercado,
  concorrentes da cidade e sugestões de uso de IA e ferramentas para aquele ramo, sempre com a fonte. O aluno
  aceita item a item; nada entra no plano sozinho.
- **Passos só de humano:** criar a chave da Anthropic e gravá-la como segredo; publicar a função e a migração
  (`supabase db push`). O agente para e pede.

## Regras que valem para todas

- Acrescentar, nunca remover: campo que sai da frente vai para "Detalhes", com o dado preservado.
- Plano existente abre com os mesmos números até o aluno mudar algo.
- Linha sem dado fica vazia e pede preenchimento; o sistema não chuta.
- Cada entrega: suíte inteira, revisão de base e de segurança, conferência no navegador, registro no `LOG.md`.

## Em aberto, para o Leonardo

1. **Importar diagnóstico:** o que precisa melhorar? Hoje não traz impostos, comissões e fretes separados,
   contratações, canais nem OKRs, e substitui portfólio, ações e KPIs em vez de somar.
2. **Ordem:** a proposta é 1 → 2 → 3 → 4 → 5 → 6. A 6 depende de passos que só ele faz.
3. **Chave de IA:** a conta da Anthropic seria da Gestão de Impacto, com custo por uso. Confirmar antes da 6.
4. **Setores dos OKRs:** Comercial, Marketing, Pessoas, Financeiro e Operação servem para todos os alunos?
