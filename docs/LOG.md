# Log de entregas

Uma entrada por entrega, escrita pelo `/ship`, a mais recente no topo. Não é carregado
automaticamente: sessões novas leem as últimas entradas e o plano em andamento.

## 2026-12-22 — Entrada no plano sem as perguntas de boas-vindas

- **O quê:** ramo `feat/sem-perguntas-iniciais`, sobre `main`. Nível Normal + Sensível (`src/App.tsx`). O `App.tsx`
  deixa de mostrar o `OnboardingWizard`: quem entra cai direto no plano. O componente e os testes dele continuam no
  código, só não são mostrados.
- **Por quê:** Leonardo, em 22/12: "as perguntas iniciais tirar". Ele já tinha reclamado em 08/12 que elas continuavam
  aparecendo.
- **Saiu de tela:** as boas-vindas inteiras (pergunta da planilha, nome e ramo da empresa, meta e lucro do ano, "como
  vamos fazer"). Nome, ramo e meta passam a ser preenchidos nas telas normais (Configurações, Metas). O cenário
  Conservador de um plano novo não entra mais sozinho no modo "meta": fica no padrão (%), até a pessoa escolher.
- **Verificação:** `tsc --noEmit` sem erros; `Tests 2799 passed (2799)`; `vite build` ok.
- **Não conferido:** nenhuma tela vista no navegador. Plano novo, sem nome de empresa, não foi aberto de verdade para
  ver como o Dashboard e o menu ficam com o nome vazio.
- **Revisão:** Codex, base e segurança, no commit 1e555ba. Nenhum achado nas duas.
- **Em aberto:** com uma empresa só, o nome só se muda em Configurações (o "Mudar o nome desta empresa" do menu aparece
  com 2 ou mais). Avaliar um aviso no Dashboard quando o nome está vazio.
- **Commits:** 1e555ba.

## 2026-12-09 — Guia de preenchimento: "Me mostre como preencher esta tela" em 14 telas

- **O quê:** ramo `feat/guia-de-preenchimento`, sobre `main`. Nível Normal (nenhum caminho sensível; o botão entra em
  `AreaDoPlano.tsx`).
- **Por quê:** Leonardo, em 08/12: "um passo a passo como se fosse alguém explicando e o mouse andando e abrindo as
  caixas e mostrando como preencher, o que serve cada ponto, bem no detalhe". Escolheu guia dentro do sistema, em todas
  as telas do plano.
  - **Motor** (`src/components/guia/GuiaDaTela.tsx`, `src/guia/alvos.ts`, `src/guia/tipos.ts`): escurece a tela, ilumina
    um ponto por vez, leva um ponteiro até ele e mostra "Para que serve", "Como preencher" e "Exemplo", com Voltar /
    Próximo / Terminar, Esc e setas. Abre sozinho a aba ou caixa onde o ponto mora (lista `abrir`, de fora para dentro),
    e só clica em `[role="tab"]`, `[aria-expanded]`, `summary` ou `[data-guia-abre]`: nunca em botão que grava, apaga,
    importa, recalcula ou chama IA. Enquanto aberto, o resto da página fica `inert` e o Tab dá a volta no balão. Ponto
    ausente no estado atual do plano: o balão explica mesmo assim e avisa.
  - **Roteiros** (`src/guia/roteiros/<tela>.ts`, cerca de 290 passos): Trazer meus dados (13), Coleta (53), Impostos
    (25), Análise Estratégica (25), Metas (23), Calendário e economia (13), OKRs e KPIs (20), Comercial e RH (25), Fechar
    a meta (13), Funil de Marketing (8), Plano de Ação (17), Orçamento e Cenários (6), Planejamento Financeiro (19),
    Resumo do Plano (7). Cada ponto marcado na tela com `data-guia`; componentes locais ganharam prop opcional `guia`.
  - **Saiu de tela:** nada. Entrou um botão no topo de cada uma das 14 telas.
- **Verificação:** em `2a10a65` (antes da correção da revisão): `tsc` limpo, 153 arquivos / 2762 testes, `vite build`
  ok (Node 24). Cada tela tem o teste "todo ponto do roteiro existe na tela". Motor visto no Chrome numa página de teste
  local (sem dados reais): foco, ponteiro, aba que abre sozinha, rolagem, balão dentro da janela com ponto de 900 px,
  página inerte, botão "Salvar" da página nunca acionado.
  Com as correções da revisão: `tsc` limpo, 153 arquivos / 2767 testes, `vite build` ok. A primeira tentativa dessa
  rodada estourou o tempo em 7 testes de outras telas porque o Mac estava com carga 30 a 87 (processos alheios); com a
  máquina normal, passou inteira.
  - **Não conferido:** os 14 roteiros não foram vistos um a um no sistema real (o ambiente local aponta para o banco de
    produção; não entrei). Celular não conferido.
- **Revisão:** Codex, processo separado, base sobre `2a10a65`: 2 achados P2, os dois corrigidos em `2aa8b4d` com teste
  visto falhar antes (balão podia sair da janela baixa; Tab alcançava os campos por baixo do guia). Re-revisão de
  `2aa8b4d`: 1 achado P2, corrigido com teste visto falhar antes (ao fechar, o foco não voltava ao botão que abriu o
  guia). Sem mais rodadas.
- **Em aberto:**
  - Telas de execução (Lançar o mês, Previsão, Caixa, Ritmo) ainda sem roteiro.
  - Achados dos roteiristas no código, **não corrigidos** (o guia só avisa): "Recalcular todos os cenários" refaz também
    o cenário editado à mão; `PeopleDataSheet` grava "Nº Contratações" na chave `contratações` e o tipo é `contratacoes`;
    vários "×" apagam sem confirmar (canal, setor, OKR, ação, linha personalizada da Coleta, investimento); "Gerar
    sugestões com IA" dos OKRs grava direto; "Cenário usado na conta" do Financeiro troca o cenário base do plano; taxa
    de crescimento do mercado vazia tira 1,5 ponto da nota; aviso verde dos Impostos promete recálculo que só acontece
    com a linha vazia; `CurrencyInput` lê "2.5" como 25.
  Commits: `c72c428`, `2a10a65`, `2aa8b4d`.
## 2026-12-09 — Imposto por produto ou serviço, com mais de um anexo do Simples

- **O quê:** ramo `feat/imposto-por-produto`, sobre `main`. Nível Normal + Sensível (`src/hooks/usePlanData.tsx` e
  `src/services/planos.ts`: a lista nova é gravada e lida junto com os impostos).
- **Por quê:** Leonardo, em 09/12: há clientes que não tributam sobre todo o faturamento, o imposto varia de acordo com
  os produtos e, no Simples, pode haver mais de um anexo. A tela só aceitava um anexo e um percentual para tudo.
  - **Caixa "Imposto por produto ou serviço"**, na tela de Impostos, abaixo das três caixas de "como chegar ao número".
    Cada linha: nome, receita do ano, "quanto dessa receita paga imposto (%)" (vazio vale 100; 0 é isento), anexo do
    Simples (só no Simples) e imposto (%) próprio (digitado, vale mais que o anexo).
  - **Conta** (`src/utils/calculos/impostoPorProduto.ts`): no Simples a faixa vem do faturamento da empresa inteira (o
    da caixa "Pela tabela do Simples"; sem ele, a soma das linhas) e cada linha usa a tabela do seu anexo. A média é
    imposto das linhas ÷ receita das linhas. Linha com receita e sem imposto: não há média e a linha diz o que falta.
  - **"Usar X%"** grava a média (no meio ponto, como os outros botões da tela) em "Imposto sobre a venda". Nada entra no
    plano sem esse clique. Média 0 não pode ser usada (o plano lê 0 como "não informado").
  - **"Trazer N produtos da Coleta de Dados"** copia nome e receita do portfólio para as linhas que ainda não existem.
  - Apagar linha pede confirmação. Limite de 50 linhas; nome com até 120 letras. A lista gravada é conferida na leitura.
  - **Saiu de tela:** nada.
- **Verificação:** `tsc` limpo, 150 arquivos / 2760 testes, `vite build` ok (Node 24), em `838731e`.
  - **Não conferido:** a tela no navegador e no celular. Nenhum contador conferiu a conta.
- **Revisão:** Codex, processo separado, base + segurança sobre `f3ef2d4`. Segurança: sem achado (declarou não ter
  testado requisições reais nem a configuração de produção). Base: 1 achado, corrigido em `838731e` com teste visto
  falhar antes: passar pelo campo com Tab apagava o 0 (linha isenta virava 100% tributada). Re-revisão de `838731e`:
  sem achado (declarou não ter rodado os testes, ambiente somente leitura).
- **Em aberto:**
  - O plano continua com uma alíquota só, igual nos doze meses: a mistura de produtos mês a mês não muda o imposto.
  - Simples: a conta não trata fator R (Anexo III ou V pela folha), substituição tributária, monofásico nem ISS e ICMS
    pagos por fora acima de R$ 3,6 milhões. Nesses casos o cliente digita o imposto (%) da linha.
  - A lista não é copiada para o plano do ano seguinte (a receita seria a do ano velho).
  - O guia "Me mostre como preencher" (PR 58) ainda não tem passo para esta caixa. (feito em 2026-12-09, no ramo do guia)
  Commits: `f3ef2d4`, `838731e`.

## 2026-12-09 — Mudar o nome da empresa pelo menu; nomes repetidos ganham número

- **O quê:** ramo `feat/renomear-empresa`, sobre `main`. Nível Normal (`Sidebar.tsx` e `src/utils/rotulosDasEmpresas.ts`).
- **Por quê:** Leonardo, em 09/12: um cliente importou a planilha nas duas empresas com o mesmo nome; "eu preciso poder
  editar os nomes da empresa". O nome já mudava em Configurações → "Nome da Empresa", mas a lista mostrava dois nomes
  iguais e nada apontava o caminho.
  - **"Mudar o nome desta empresa"**, embaixo do seletor de empresa (só com 2 ou mais empresas): abre o campo com o nome
    atual; "Guardar" grava `companyProfile.name` da empresa aberta (o mesmo campo das Configurações), sem espaço
    sobrando; vazio ou igual ao atual não guarda; "Cancelar" não grava.
  - **Nomes repetidos:** na lista, empresas com o mesmo nome (sem diferenciar maiúscula nem espaço) aparecem com o
    número: "Sicscon (empresa 1)", "Sicscon (empresa 2)".
  - **Saiu de tela:** nada.
- **Verificação:** `tsc` limpo, 148 arquivos / 2738 testes, `vite build` ok (Node 24), em `afa7a7e`.
  - **Não conferido:** a tela no navegador e no celular. A lista usa o nome do ano mais recente que tem nome: quem muda
    o nome num ano antigo, tendo um ano mais novo com outro nome, vê o nome antigo voltar na lista ao recarregar.
- **Revisão:** Codex, processo separado, base sobre `afa7a7e`: sem achado. Declarou não ter rodado os testes (ambiente
  somente leitura).
- **Em aberto:** o admin, dentro do plano de um cliente, só abre a empresa 1 dele (fase 3 das várias empresas, não
  feita). Quem muda o nome das outras empresas é o login dono delas.
  Commits: `afa7a7e`.

## 2026-12-08 — Orçamento com um cenário por vez e boas-vindas que perguntam pela planilha

- **O quê:** ramo `feat/boas-vindas-planilha-e-abas-orcamento`, sobre `main`. Nível Normal + Sensível (`src/App.tsx`,
  uma linha: o assistente recebe a troca de tela).
- **Por quê:** Leonardo, em 08/12: a tela de orçamento "tá confusa e ruim de ler"; e "por que no início aparece pra
  preencher algumas informações, se vamos puxar da planilha?". Os dois aprovados por ele ("1-SIM 2-SIM").
  - **Orçamento e Cenários:** abas "Veja e edite um cenário por vez" (Otimista, Conservador, Disruptivo; a base vem
    marcada). Abre no cenário base. "Ver e editar o …" dos cartões abre a aba. Os três continuam calculados e gravados.
  - **Boas-vindas:** a primeira pergunta é "Você já tem a planilha de levantamento preenchida?". "Sim, vou trazer a
    planilha" fecha o assistente e abre Trazer meus dados, sem gravar nada. "Não, vou preencher aqui" segue como antes.
  - **Metas:** no quadro de referência, valor grande desce de linha em vez de sair da caixa (visto cortado em produção).
  - **Saiu de tela:** em Orçamento e Cenários, dois dos três cenários deixam de aparecer ao mesmo tempo (ficam a um
    clique, na aba). Exceção à regra "nunca esconder", aprovada pelo Leonardo para esta tela. Na impressão saem os três
    (`.cenario-fora-da-aba[hidden]` em `index.css`).
- **Verificação:** `tsc` limpo, 147 arquivos / 2729 testes, `vite build` ok (Node 24), em `9c324e8`.
  - **Não conferido:** as telas no navegador e no celular; a impressão com os três cenários (só a regra de CSS foi
    escrita, nenhuma página foi impressa).
- **Revisão:** Codex, processo separado, base + segurança sobre `9c324e8`: sem achado nas duas. Segurança declarou não
  ter verificado REST real, políticas aplicadas no banco nem execução no navegador.
- **Em aberto:** quem clica "Sim, vou trazer a planilha" e sai sem importar vê as boas-vindas de novo ao recarregar (o
  assistente some quando a empresa tem nome, e o nome vem da planilha).
  Commits: `9c324e8`.

## 2026-12-08 — Metas: números para se basear, atalho do ano e a ordem que conecta tudo

- **O quê:** ramo `feat/referencia-nas-metas`, sobre `main`. Nível Normal (`GoalSetting.tsx`, componente e conta novos).
- **Por quê:** Leonardo: "como eu preencho as metas de faturamento e EBITDA sem antes ver o orçamento? não tá errada a
  ordem?"; depois: "melhora essa parte e deixa mais fácil de preencher e explica por que tudo se conecta".
  - **Quadro "Antes de digitar: os números que você já tem"** (em Metas Financeiras, só leitura): o ano base
    (faturamento, EBITDA, margem) e o cenário base do orçamento (os mesmos três), lado a lado, com atalho para a Coleta
    e para o Orçamento. Com meta digitada, uma frase: crescimento sobre o ano base e distância do orçamento. Cenário em
    "Partir da meta" avisa que o faturamento dele é a própria meta. Sem dado, diz o que falta; nunca mostra zero.
  - **Atalho "meta de receita do ano inteiro"**: digita o total e "Distribuir pelos 12 meses" grava os meses no clique,
    no desenho do ano base (`distribuirMeta`), em centavos inteiros. Avisa quando troca meses já preenchidos.
  - **Seção "Por que tudo se conecta"**: os 6 passos do vai e volta (Coleta → orçamento → meta → orçamento pela meta →
    Fechar a meta → caixa), cada um com o atalho da tela.
  - **Saiu de tela:** nada. A ordem do menu não mudou.
- **Verificação:** `tsc` limpo, 147 arquivos / 2719 testes, `vite build` ok (Node 24), em `335cd4c`.
  - **Não conferido:** a tela no navegador e no celular.
- **Revisão:** Codex, processo separado, sobre `7cfd7e9`. Um achado (P2), corrigido em `335cd4c` com teste visto
  falhando: o acerto de centavos no último mês podia gravar meta negativa num mês de peso mínimo no ano base. Nova
  revisão de `335cd4c`: sem achado.
- **Em aberto:** a meta de lucro desta tela é lucro líquido e o quadro mostra EBITDA (a tela já explica a diferença na
  conferência da margem); não há meta de EBITDA em reais.
  Commits: `7cfd7e9`, `335cd4c`.

## 2026-12-08 — Várias empresas no mesmo login (fase 1: trocar e criar empresa)

- **O quê:** ramo `feat/varias-empresas`, sobre `main`. Nível Estrutural + Sensível (`supabase/**`, `src/services/**`,
  `src/hooks/usePlanData.tsx`). Desenho em `docs/superpowers/specs/2026-12-08-varias-empresas-design.md`, plano em
  `docs/superpowers/plans/2026-12-08-varias-empresas.md`; aprovado pelo Leonardo em 08/12 ("ok. faz").
- **Por quê:** aluno com mais de uma empresa; Leonardo: "a pessoa tem acesso por login... e pode ter mais de uma
  empresa... isso não muda".
  - **Banco:** tabela nova `planos_das_empresas` (empresas 2 a 5 de cada login), com as regras de `planos`: só o dono
    liberado lê e grava, ano de 2026 ao ano UTC + 1, 1 MiB, sem delete. `planos` não muda: é a empresa 1.
  - **Serviço** (`services/empresas.ts`): lista de empresas (só o nome sai do JSON), planos por empresa, criar
    empresa (insert puro com nova tentativa), chaves do modo local. `repositorioProprio(cliente, uid, empresa)`.
  - **Provider:** `empresas`, `empresaAberta`, `trocarEmpresa`, `criarEmpresa`, `criandoEmpresa`, `podeCriarEmpresa`.
    A gravação vai para a empresa cujos dados estão na tela. A empresa aberta fica lembrada no navegador e só reabre
    se existir. No plano de um cliente (admin) só existe a empresa 1.
  - **Menu:** seletor "Empresa" (com 2 ou mais) e "Adicionar empresa", que explica antes e cria no segundo clique;
    a empresa nova abre em branco nas Configurações, só com a chave e a escolha de IA copiadas.
  - **App novo com banco velho:** sem a tabela, a lista é só a empresa 1 e o botão não aparece.
  - **Plano existente:** nada muda; os testes que já existiam passam sem edição. **Saiu de tela:** nada.
- **Verificação:** `tsc` limpo, 146 arquivos / 2696 testes, `vite build` ok (Node 24), em `6d9b35e`. O projeto não
  tem comando de lint.
  - **Não conferido:** `test:db` (sem Docker): a migração e `tests/db/empresas.test.ts` **nunca rodaram** contra um
    Postgres; telas no navegador e no celular; duas abas de verdade.
- **Revisão:** Codex, processo separado, plano + segurança sobre `2f70102`. Achados corrigidos em `6d9b35e`, com
  testes vistos falhando: (P1) duas abas criando ao mesmo tempo saíam com a mesma empresa; (P1) resposta da IA pedida
  num plano entrava no plano aberto depois (outra empresa ou outro ano; no caso do ano o defeito já existia);
  (P2) falha ao atualizar a lista de empresas escondia o seletor. Nova revisão de `6d9b35e`, base e segurança: sem
  achado. Segurança declarou não ter verificado REST real, concorrência no Postgres nem privilégios efetivos.
- **Em aberto:**
  1. (humano) aplicar a migração no PLAN26: `supabase db push` (`20261208000000_varias_empresas.sql`) (feito em 2026-12-08, pelo SQL Editor; quem usar `db push` roda antes `supabase migration repair --status applied 20261208000000`). Só cria uma
     tabela; pode ser antes ou depois de publicar o app. Sem ela, "Adicionar empresa" não aparece.
  2. Fase 2: quadro do grupo (soma das empresas). Fase 3: admin abrir as empresas do cliente e contá-las no painel.
  3. O modo local (sem servidor) regrava o plano ao abrir; já era assim antes desta entrega.
  Commits: `5ed835d`, `cda2f2d`, `94ea1d6`, `2f70102`, `6d9b35e`.

## 2026-12-08 — Orçamento e Cenários: escolher o cenário base nos 3 cartões

- **O quê:** ramo `feat/escolher-cenario-base`, sobre `main`. Nível Normal (`ScenarioPlanning.tsx`).
- **Por quê:** Leonardo, 08/12: "a tela de orçamento está confusa e ruim de ler... deixa mais simples... pra escolher
  entre os 3". O cenário base só era escolhido em outra tela (Planejamento Financeiro), numa lista.
  - No "Comparativo de Cenários", cada cartão ganhou: uma frase dizendo o que é o cenário; "De cada R$ 100 que
    entram, sobram (ou faltam) R$ X na operação" (a margem, só com receita); a marca "Cenário base" no escolhido; o
    botão "Usar o {cenário} como base" nos outros (a mesma gravação da lista do Planejamento Financeiro); e o atalho
    "Ver e editar o {cenário}", que desce até ele.
  - Depois do clique, aviso para abrir o Planejamento Financeiro e clicar em "Atualizar o planejamento financeiro".
  - A marca "Cenário base" também aparece no título do cenário, mais abaixo.
  - **Saiu de tela:** nada. Os 3 cenários continuam abertos, um embaixo do outro. Nenhum número muda; a escolha do
    cenário base no Planejamento Financeiro continua lá.
- **Verificação:** `tsc` limpo, 144 arquivos / 2624 testes, `vite build` ok (Node 24), em `05b946c`. Testes novos
  vistos falhando antes.
  - **Não conferido:** tela no navegador e no celular; impressão; `test:db` (sem Docker).
- **Revisão:** Codex, processo separado, sobre o delta: sem achado.
- **Em aberto:**
  1. (dono) decidir se os 3 cenários passam a aparecer um por vez (abas). Deixa a tela bem mais curta, mas esconde
     dois deles atrás de um clique, o que a regra "acrescentar, nunca remover" proíbe sem o sim dele.
  Commits: `05b946c`.

## 2026-12-08 — Pesquisa de mercado: vale o ramo que o dono escreveu, não só o CNAE

- **O quê:** ramo `fix/mercado-pelo-ramo-do-dono`, sobre `main`. Nível Normal + Sensível (`src/services/geminiService.ts`).
- **Por quê:** Leonardo, 08/12, repassando a dúvida de um aluno: o CNAE da empresa é "geometria e balanceamento",
  mas hoje o negócio é oficina mecânica em geral (o CNAE é uns 30% do faturamento) e a análise de mercado só
  falava dessa parte. A "Pesquisa de Mercado por CNPJ" montava o pedido à IA só com o cadastro da Receita.
  - **Prompt** (`getMarketResearchFromCnpj`, novo parâmetro opcional `perfil`): o "Ramo de Atividade" escrito em
    Configurações, quando é diferente do CNAE, vira o setor da análise e entra como "informado pelo dono"; o bloco
    "Sobre a empresa" entra junto; com um dos dois, o pedido avisa que o CNAE pode estar desatualizado e que vale
    o que o dono contou. Texto do dono numa linha só e cortado (`linhaCurta`, 120). Sem perfil, ou com o ramo igual
    ao CNAE, o pedido sai como antes.
  - **Estado da análise:** era "Rio Grande do Sul" fixo para qualquer empresa; agora é o estado do CNPJ (sem
    estado na Receita, a frase não cita estado).
  - **Configurações:** "Pesquisar Mercado" não troca mais pelo CNAE o ramo que o dono escreveu (só preenche o ramo
    vazio). "Buscar CNAE" continua trocando, porque é o que o botão diz. Frase nova embaixo do campo explicando.
  - **Saiu de tela:** nada. Nenhum número muda. A análise de impostos continua pelo CNAE (é ele que define imposto).
- **Verificação:** `tsc` limpo, 144 arquivos / 2617 testes, `vite build` ok (Node 24), em `a7ba8f5`. Testes novos
  vistos falhando antes da mudança.
  - **Não conferido:** tela no navegador e no celular; IA de verdade (a resposta com o ramo novo); `test:db` (sem Docker).
- **Revisão:** Codex, processo separado, base e segurança sobre `a7ba8f5`: sem achado nas duas. A de segurança
  declarou não ter verificado políticas implantadas, provedores reais de IA nem prompt injection contra os modelos.
- **Em aberto:**
  1. (aluno) em Configurações, escrever o ramo de hoje em "Ramo de Atividade", preencher "Sobre a empresa" e
     clicar de novo em "Pesquisar Mercado".
  2. (dono) mais de uma empresa no mesmo plano: não existe; hoje é um plano por login e por ano. Decidir o desenho.
  Commits: `a7ba8f5`.

## 2026-12-06 — Plano de Ação: "Adicionar todas" as ações sugeridas pela IA

- **O quê:** ramo `feat/adicionar-todas`, sobre `feat/mes-a-mes-comercial`. Nível Normal (`ActionPlan.tsx`).
- **Por quê:** Leonardo, 06/12: "como fica o plano de ação... não tá se preenchendo". O plano dele tem 21
  resultados-chave sem ação e a IA propõe até 15 por pedido, aceitas uma a uma.
  - Botão "Adicionar todas (N)" no quadro "Ações sugeridas pela IA" (com 2 ou mais propostas): grava as
    propostas que estão na tela pela mesma gravação da aceitação uma a uma; a que o plano recusar não conta.
    Continua sendo um clique da pessoa sobre uma lista que ela vê. "Adicionar" e "Ignorar" por ação continuam.
  - **Saiu de tela:** nada. Nenhum número muda.
- **Verificação:** `tsc` limpo, 143 arquivos / 2606 testes, `vite build` ok (Node 24), em `d035c3f`.
  - **Não conferido:** telas no navegador e no celular; IA de verdade; `test:db` (sem Docker).
- **Revisão:** Codex, processo separado, sobre o delta: sem achado.
- **Em aberto:**
  1. (dono) com mais de 15 resultados sem ação, é preciso pedir de novo à IA depois de adicionar.
  Commits: `d035c3f`.

## 2026-12-06 — Mês a mês (Comercial e RH): receita dos clientes de hoje + clientes novos

- **O quê:** ramo `feat/mes-a-mes-comercial`, sobre `feat/saldos-por-mes`. Nível Normal (sem caminho sensível
  neste delta: `CommercialPlanning.tsx`, `utils/calculos/comercial.ts`, `types.ts`).
- **Por quê:** Leonardo, 06/12: "no comercial e rh, a aba mês a mês tá errado" e "o mês a mês da aba lá tu
  corrigiu?". A conta era (clientes recorrentes + clientes novos) × ticket, com o ticket vindo da Demanda (receita
  por cliente novo): quem já é cliente era multiplicado pelo ticket do cliente novo.
  - **Conta nova** (`receitaDoMesAMes`, uma função só para a aba e para a Rotina do time): no mês com "Receita
    dos clientes de hoje" informada, receita = essa receita + leads × conversão × ticket; os clientes
    recorrentes não entram. Mês sem ela usa a conta antiga.
  - **Linha nova** `driverBasedPlanning.receitaDaBase` (opcional), editável mês a mês.
  - **"Importar do Funil e da Demanda"** propõe a receita dos clientes de hoje = ponte da meta sem os clientes
    novos (ano base + mercado + preço − clientes perdidos + produtividade), no desenho do ano base. No plano do
    dono: 17.929.098,20, que com os 15 milhões dos canais dá os 32,9 milhões de "Fechar a meta". A tela mostra
    o que vai gravar e a receita projetada **antes** do clique.
  - **"Carregar o que foi {ano base}"** limpa a linha nova (o ano base é contado por clientes × ticket).
  - **Plano existente:** sem a linha nova, mesma conta e mesmos números (os testes antigos passam sem mudança).
    **Saiu de tela:** nada.
- **Verificação:** `tsc` limpo, 143 arquivos / 2605 testes, `vite build` ok (Node 24), em `80efbfc` (clone fora do iCloud).
  - **Não conferido:** telas no navegador e no celular; `test:db` (sem Docker).
- **Revisão:** Codex, processo separado, sobre o delta. 2 achados (P2), corrigidos em `80efbfc` com testes vistos
  falhando: conta zerada não propunha R$ 0 (a reimportação deixava a receita antiga); "Carregar o que foi"
  mantinha a linha nova importada.
- **Em aberto:**
  1. (dono) no plano dele: abrir Comercial e RH › 4. Mês a mês, conferir a proposta e clicar em "Importar".
  2. (dono) clientes novos não se acumulam mês a mês (o cliente de janeiro não compra de novo em fevereiro): a
     receita deles no ano é a esperada dos canais.
  3. (dono) ainda sem entrega: "Adicionar todas" no Plano de Ação; mercado vazio tirando 1,5 ponto da nota.
  Commits: `0fdc76c`, `80efbfc`.

## 2026-12-06 — Saldo de 31/12 distribuído pelos meses (a receber e a pagar)

- **O quê:** ramo `feat/saldos-por-mes`, sobre `main` (`91e9330`). Nível Normal + Sensível (`usePlanData.tsx`).
- **Por quê:** Leonardo, 06/12, sobre o saldo a receber e a pagar de 2026 no fluxo de caixa: "eu preciso ter isso
  aberto do jeito certo". Antes, o saldo real informado entrava (ou saía) inteiro em janeiro.
  - Campos opcionais `investment2026.contasAReceberInicialPorMes` e `contasAPagarInicialPorMes` (12 meses), em
    Planejamento Financeiro › aba 1, só quando o saldo de 31/12 está informado e é maior que zero.
  - A parte ainda não recebida (ou paga) fica em "Contas a receber" (ou "Fornecedores") do balanço até o mês
    informado. O que não for posto em mês nenhum fica em janeiro; o que passar do saldo é ignorado, com aviso.
  - **Plano existente:** sem meses preenchidos o resultado é idêntico (teste). O caixa do fim do ano não muda com
    a distribuição; muda o caixa de cada mês. **Saiu de tela:** nada.
- **Verificação:** `tsc` limpo, 143 arquivos / 2591 testes, `vite build` ok (Node 24), em `6a3bb09` (clone fora do iCloud).
  - **Não conferido:** telas no navegador e no celular; `test:db` (sem Docker).
- **Revisão:** Codex, processo separado: ramo + segurança (`docs/SECURITY.md`). 1 achado (P2), corrigido em `6a3bb09`
  com teste visto falhando: soma com centavos virava "falta distribuir R$ 0,00". Segurança: sem achado.
- **Em aberto:**
  1. (dono) no plano dele: informar os saldos, distribuir pelos meses e clicar em "Atualizar o planejamento financeiro".
  2. (dono) saldo que só entra depois de dezembro não tem campo: fica em aberto até dezembro se posto em dezembro.
  Commits: `fbe8714`, `6a3bb09`.

## 2026-12-06 — Caixa mais perto do real: saldos de 31/12, impostos no mês seguinte e avisos

- **O quê:** ramo `feat/caixa-mais-real`, sobre `main` (`5d25fc9`). Nível Normal + Sensível (`usePlanData.tsx`).
- **Por quê:** Leonardo, 06/12: "o fluxo de caixa negativo, você considerou o caixa a receber e a pagar? isso tem
  que existir" e "preciso saber do DRE, isso tem que tá certo, e fluxo de caixa". A conferência do plano dele
  (DRE, fluxo de caixa e balanço refeitos à mão, cenário Otimista) fechou; o que afasta o caixa do real são
  simplificações da conta e dados não informados.
  - **Saldos reais de 31/12** (opcionais, em Planejamento Financeiro › aba 1): `investment2026.contasAReceberInicial`
    e `contasAPagarInicial`. Informados, substituem a estimativa pelos prazos na posição inicial; R$ 0 é saldo
    válido, vazio volta à estimativa. A tela mostra a estimativa ao lado. Muda o caixa dos primeiros meses, não o lucro.
  - **Impostos no mês seguinte** (opção, desligada por padrão): `investment2026.impostosNoMesSeguinte`. Ligada, o
    imposto da venda sai no mês seguinte (em janeiro, o de dezembro do ano base; sem ele, o de janeiro) e o
    IRPJ/CSLL no mês depois do trimestre. Cria as linhas "(±) Impostos a pagar" no fluxo de caixa e "Impostos a
    pagar" no balanço, que só existem com a opção ligada.
  - **Faixa "O que pode deixar o caixa diferente do real"** no Planejamento Financeiro: saldos estimados, impostos
    no mesmo mês, retirada em R$ 0, dívida de longo prazo parada (só juros), marketing do resultado diferente da
    verba dos canais. Só avisa, com atalho.
  - **"Meses em que o caixa diminui"** sob o fluxo de caixa, com a linha que mais pesa em cada mês.
  - **Plano existente:** sem os campos novos o resultado é idêntico byte a byte (teste), então nenhum plano
    aparece como desatualizado. Campo estragado no banco é apagado na carga.
  - **Saiu de tela:** nada.
- **Verificação:** `tsc` limpo, 143 arquivos / 2581 testes, `vite build` ok (Node 24), em `784ca2b`. Rodado num
  clone fora do iCloud (o checkout em `Documents` estava com ~15 mil arquivos fora do disco e o `tsc` travava).
  - **Não conferido:** telas no navegador e no celular; `test:db` (sem Docker).
- **Revisão:** Codex, processo separado: ramo + segurança (`docs/SECURITY.md`). 1 achado (P2), corrigido em
  `784ca2b` com teste visto falhando: passar pelo campo com saldo R$ 0 sem digitar apagava o saldo
  (`soGravaSeEditou`). Segurança: sem achado.
- **Em aberto:**
  1. (dono) no plano dele: informar os saldos de 31/12, marcar ou não os impostos no mês seguinte, retirada dos
     sócios, e clicar em "Atualizar o planejamento financeiro".
  2. (dono) o imposto de renda do último trimestre do ano base não entra em janeiro (não há o dado); a dívida de
     longo prazo continua parada o ano todo (só aviso).
  3. (dono) não conferido se `investment2026` segue na virada de ano: os saldos de 31/12 não deveriam seguir.
  4. (dono) pedidos de 06/12 ainda sem entrega: plano de ação que se preenche ("Adicionar todas"), aba "Mês a
     mês" de Comercial e RH, mercado vazio tirando 1,5 ponto da nota.
  Commits: `d561939`, `784ca2b`.

## 2026-12-06 — Tela "Fechar a meta": decidir como a meta fecha, e o que cada linha faz no orçamento

- **O quê:** ramo `feat/fechar-a-meta`, sobre `main` (`2581995`). Nível Estrutural + Sensível
  (`usePlanData.tsx`, `types.ts`). Plano em `docs/superpowers/plans/2026-12-06-fechar-a-meta.md`.
- **Por quê:** Leonardo, 06/12, vendo a soma (32,9 milhões) passar da meta (26 milhões): "faz acho que uma aba só
  pra isso pra forçarmos e poder decidir como fazer"; depois, "a linha mercado cresce 8%, mas como isso entra no
  orçamento?" → "ajusta".
  - **Tela `FecharAMeta`** (view `fechar-a-meta`, no menu depois de Comercial e RH; 9ª etapa da trilha): o quadro
    "De onde vem a receita" e "Como você quer fechar?": subir ou baixar a meta para a soma, baixar a receita
    esperada dos canais na mesma proporção, dizer de onde vem o que falta (reajuste digitável ali), ou deixar
    como está com motivo. Cada opção mostra antes e depois; só aparece se a ponte refeita com ela fecha. Nada
    grava sem clique; a proposta é refeita no clique.
  - **Decisão gravada** `planData.fechamentoDaMeta` (opcional; validada na carga e na gravação; motivo até 300,
    sem `<` e `>`; não segue na virada). "Manter" vale enquanto meta e soma forem as do retrato.
  - **Forçar sem travar:** faixa âmbar em Orçamento e Cenários, Planejamento Financeiro e Resumo do Plano
    enquanto a meta não fecha e não há decisão válida.
  - **Cada linha do quadro diz o que faz no orçamento** (mercado: só pela nota estratégica, com os pontos de
    hoje; preço, clientes novos e perdidos: só explicam a meta; produtividade: pontos no cenário em %).
  - **Saiu de tela:** o quadro saiu do topo de Comercial e RH e de Orçamento e Cenários (ficou uma linha com o
    resultado e o botão "Fechar a meta"). Nenhum dado gravado foi removido.
  - **Plano existente:** nenhum número muda ao abrir; a trilha passa de 8 para 9 etapas.
- **Verificação:** `tsc` limpo, 143 arquivos / 2561 testes, `vite build` ok (Node 24), em `b43a60e`.
  - **Não conferido:** telas no navegador e no celular; `test:db` (sem Docker).
- **Revisão:** Codex, processo separado: plano + segurança (`docs/SECURITY.md`). 5 should-fix, todos corrigidos
  em `b43a60e`: regex quadrática no motivo (texto gigante travava a carga), mês negativo no arredondamento da
  meta, total dos canais um centavo acima do anunciado, efeito do reajuste fora do limite diferente da ponte,
  produtividade apontando para aba só de leitura. Releitura de segurança de `b43a60e`: sem achado novo.
- **Em aberto:**
  1. (humano) limite de tamanho de `fechamentoDaMeta.motivo` no banco (`supabase/`), hoje só o 1 MiB do documento.
  2. (dono) mercado vazio ou 0 tira 1,5 ponto da nota estratégica embora a tela diga "falta informar": corrigir?
  3. (dono) pedidos de 06/12 ainda sem entrega: saldo real de a receber e a pagar no caixa (feito em 2026-12-06), plano de ação que se
     preenche, aba "Mês a mês" de Comercial e RH (conta mistura ticket anual com clientes recorrentes).
  Commits: `ab1d429`, `0def842`, `18f2cf9`, `513f369`, `4a75a93`, `b43a60e`.

## 2026-12-06 — "De onde vem a receita": a ponte da meta à vista em qualquer modo

- **O quê:** ramo `feat/de-onde-vem-a-receita`, sobre `main` (`3be37a8`). Nível Normal (componentes e
  `utils/calculos/equipe.ts`). Só leitura: nenhuma conta, dado gravado ou trava muda.
- **Por quê:** Leonardo, 06/12: "os canais somam 15 milhões, o orçamento é 26 e com a produtividade dá 28: onde
  tá essa diferença pra mostrar de onde vem?" e "como fica quem não tem cliente de prospecção?". Visto no plano
  dele (produção, só leitura): base 20.000.000, meta 26.000.000, um canal com 15.000.000, equipe 66 × 416.667 ×
  1,019 ≈ 28.020.000, cenário Otimista 25.160.000. A ponte da meta (`ponteDaMeta`) só aparecia no cenário em
  modo "Partir da meta"; os três dele estão em "% Crescimento", e o atalho "Ver a ponte da meta" levava a uma
  tela sem ela. O cartão dizia "Falta explicar R$ 0,00" com a ponte passando da meta em R$ 6.929.098,20.
  - **Quadro `DeOndeVemAReceita`** (Orçamento e Cenários, abaixo do comparativo, em qualquer modo; e no topo de
    Comercial e RH): receita do ano base, cada alavanca da ponte (sem dado = "falta informar"), soma, meta e o
    resultado (falta, passa ou "A meta está explicada", pela mesma `metaEstaExplicada` da ponte e da trilha).
    Abaixo, para comparar: receita bruta do cenário base (lida como o Resumo do Plano) e "a equipe sustenta"
    (`receitaPelaEquipe`, a mesma função que a aba 6 passou a usar).
  - **Cartão do Comercial:** "Passa da meta" com o valor, "Meta explicada" ou o que falta; atalho "Ver de onde
    vem a receita".
  - **Canais:** "Coloque aqui só a receita de clientes novos…" e a orientação para quem não prospecta (canais
    vazios; contratações digitadas na aba 3).
- **Verificação:** `tsc` limpo, 139 arquivos / 2501 testes, `vite build` ok (Node 24), em `37426b9`.
  - **Não conferido:** telas no navegador e no celular. Testes do componente novo não tinham o que falhar antes;
    o da tolerância foi visto falhando.
- **Revisão:** Codex (`codex review --base origin/main`), processo separado. 1 should-fix (tolerância de R$ 1
  contradizia a ponte e a trilha), corrigido em `37426b9` com três ajustes de texto. Sem blocker, sem releitura.
- **Em aberto:** (dono) no plano dele a soma passa da meta: ou a meta está baixa ou os 15 milhões do canal
  incluem clientes da base. O reajuste de preço só é digitável no modo "Partir da meta". Commits: `dccf055`,
  `37426b9`.

## 2026-12-06 — Impostos mais claros (o 8% contra a conta de 2027) e o quadro do que entra na nota estratégica

- **O quê:** ramo `feat/impostos-tela-clara`, sobre `main` (`24271e0`). Nível Normal (só `Taxes.tsx`,
  `StrategicAnalysis.tsx` e os testes). Só texto e apresentação: nenhuma conta nem dado gravado muda.
- **Por quê:** Leonardo, 06/12: "não tá claro… tem que sumir o 8, confunde" (campo do imposto sobre a venda com
  8 ao lado da conta de 13%); "no fator estratégico o canvas entra? isso não tá claro".
  - **Impostos, bloco 2:** uma frase só. Diferença acima de 0,5 ponto: âmbar, "O seu plano está com X%, que é o
    número digitado. Para {ano} a conta do sistema dá Y% (ISS + CBS)." e botão "Trocar para Y%". Até 0,5 ponto e
    resposta "Não": verde, "igual à conta do sistema", sem botão. No Presumido com "Sim" ou sem resposta:
    sempre âmbar, com "O seu número inclui IRPJ e CSLL; a conta do sistema é só o imposto sobre a venda."
  - **Opções de IRPJ e CSLL:** título "Escolha uma opção… Só uma vale."; etiqueta "Em uso no seu plano" e botão
    "Já está em uso" na opção que bate com o gravado (duas casas) e só com a resposta em "Não"; sem nenhuma
    batendo: "digitados à mão".
  - **Análise Estratégica:** quadro "O que entra na nota estratégica" (as cinco parcelas com os pontos de agora
    e o total calculado na hora; o que não entra: canvas, como crescer, valor da empresa, pesquisa da IA; e a
    soma do cenário: percentual digitado + nota + bônus de produtividade, conferida em `ScenarioPlanning.tsx`).
- **Saiu da tela:** o aviso "Em {ano} o PIS e a COFINS deixam de existir…" quando a frase nova aparece (volta
  quando a conta do sistema tem "falta"); a linha "O plano está usando X% (do número acima)" nesse mesmo caso.
- **Verificação:** `tsc` limpo, 138 arquivos / 2488 testes, `vite build` ok (Node 24), em `d363b27`.
  - **Não conferido:** telas no navegador e no celular. Os testes de texto novo não foram vistos falhando (os
    textos não existiam); os dois da correção foram. Botão do levantamento com "Sim" sem teste.
- **Revisão:** Codex (`codex review --base origin/main`), processo separado. 2 should-fix ("Em uso" e "igual"
  ignoravam a resposta sobre o IR), corrigidos em `d363b27`. Sem blocker, sem releitura.
- **Em aberto:** (dono) se caminhos de crescimento ou marketing devem somar ao crescimento dos cenários: hoje
  não somam; recomendação dada foi não somar automático. Commits: `50c5b3b`, `d96efbf`, `c3f6f05`, `d363b27`.

## 2026-12-06 — Limpeza de textos, conta de vendedores com atendimento e o imposto de 2027 ao lado do campo

- **O quê:** ramo `feat/limpeza-e-vendedores`, sobre `main` (`7d7c13a`). Nível Normal + Sensível (linha do
  prompt em `geminiService.ts`). Sem plano escrito: três pedidos diretos do dono, com exemplo.
- **Por quê:** Leonardo, 06/12: atividades do vendedor são "atendimento e prospecção"; "tem o 8% ali, não tá
  errado?" (campo do imposto sobre a venda); "sim faz uma limpeza e vê se tudo funciona".
  - **Vendedores** (`vendedoresPelaConta` em `comercial.ts`): atividades do ano = leads (prospecções) + SQLs
    (atendimentos); vendedores = atividades ÷ (atividades por dia × dias úteis), com a rampa dos novos. Exemplo:
    10.000 + 2.000 = 12.000 ÷ 5.040 → 3 (antes 2). Conversão Lead→MQL ou MQL→SQL vazia ou 0 = "falta informar"
    (plano nasce com 0). O `useEffect` que reescrevia o "Vai contratar" saiu: frase "A conta pede N…" e botão
    "Usar: contratar Z"; "Vai contratar" vazio aparece como "ainda sem número". A descida da meta
    (`orcamentoPelaMeta.ts`, `sqlPorLeadPct`) segue a mesma regra.
  - **Impostos:** abaixo do campo, "Pela regra de {ano}, a conta do sistema dá Y% sobre a venda (ISS + CBS)",
    com o mesmo "Usar" e as mesmas travas do cartão (`renderUsarParcela`); âmbar acima de 0,5 ponto de
    diferença. Tela com duas casas; gravação com quatro.
  - **Textos:** cerca de 110 linhas com acento; Dashboard → Painel; Headcount → Pessoas; "Pipeline Atual" →
    "Negócios em aberto"; Guia de Uso com as abas atuais; teste novo `src/textoDeTela.test.ts` reprova palavra
    sem acento. Saiu `StrategicAnalysisReport.tsx` (sem uso).
- **Muda em plano existente:** nenhum número gravado. O "necessário" de vendedores mostrado pode subir; OKR de
  vendedores já montado avisa "a meta mudou" e só troca no "Atualizar". A folha deixa de mudar sozinha.
- **Verificação:** `tsc` limpo, 138 arquivos / 2480 testes, `vite build` ok (Node 24), em `21b7fe5`.
  - **Como usuário (produção, antes desta entrega, só leitura no Chrome do dono):** 26 telas do menu e 18 abas
    internas abrem sem erro de JavaScript nem texto quebrado (NaN, undefined, null). Celular não conferido.
  - **Não conferido:** as telas desta entrega no navegador; `test:db`.
- **Revisão:** Codex, em processo separado. Segurança: nada. Base: 2 should-fix (taxa vazia virava conta
  completa; "Vai contratar" vazio lido como 0), corrigidos em `165034f`; a correção mostrou que taxa 0 é o
  padrão do plano novo, tratado em `21b7fe5`. Sem blocker, sem releitura.
- **Em aberto:** a planilha de levantamento segue com "Pipeline Atual" (formato congelado). Bônus de
  produtividade fica ligado (decisão do dono, 06/12). Commits: `c8cf479`, `de5ef58`, `40d954a`, `e131875`,
  `165034f`, `21b7fe5`.

## 2026-12-06 — Análise Estratégica que serve: o que você ganha, canvas, como crescer e quanto vale

- **O quê:** ramo `feat/analise-estrategica-que-serve` (worktree, com `main` `bc4c99b` juntado em `4b60a29`,
  sem conflito). Nível Estrutural + Sensível (`geminiService.ts`, `usePlanData.tsx`, `planos.ts`). Plano
  `docs/superpowers/plans/2026-12-06-analise-estrategica-que-serve.md`. Itens 17 a 20 da fila.
- **Por quê:** Leonardo, 06/12: a Análise Estratégica não dizia para que servia cada ferramenta, não tinha
  canvas, não ajudava a pensar crescimento nem valor da empresa.
  - **"O que você ganha"** em Mercado, Curva ABC, SWOT, Oceano Azul e Bowman, com os pontos que cada uma dá
    hoje na nota (lidos de `scoreEstrategico`, sem mexer na fórmula).
  - **Fios soltos:** as quatro ações do Oceano Azul vão ao Plano de Ação por clique (categoria "Estratégico",
    prioridade "Média"); Bowman e canvas entram nos relatórios; o prompt de metas deixa de levar "Market Share"
    sem tamanho de mercado; o "3." do título saiu.
  - **Canvas do negócio** (`CanvasDoNegocio.tsx`, `utils/canvasDoNegocio.ts`): sugestões montadas do que o plano
    já tem (participação calculada sobre a receita total, como a Curva ABC) e ajuda da IA bloco a bloco.
  - **Como crescer:** `sugerirCaminhosDeCrescimento`, com ações propostas que só entram por clique.
  - **Quanto a empresa vale** (`utils/calculos/valuation.ts`): EBITDA do cenário base × múltiplo digitado, hoje
    e batendo o plano; múltiplo acima de 100 ou texto inválido não calcula; dívida vazia deixa o valor dos
    sócios sem número.
- **Muda em plano existente:** nota estratégica e cenários idênticos (testado). O prompt da análise completa
  passa a levar o portfólio. Saiu da tela: o "3." do título; o título "Oceano Azul vs Bowman: Quando Usar Cada
  Ferramenta" virou "Qual a diferença entre as duas".
- **Verificação:** `tsc` limpo, 135 arquivos / 2408 testes, `vite build` ok (Node 24), no worktree, em `5fdf389`.
  - **Não conferido:** telas no navegador; IA de verdade; `test:db`. Parte dos testes de `canvasDoNegocio.ts`
    foi escrita junto com o código (não vista falhando). `StrategicAnalysisReport.tsx` segue sem uso.
- **Revisão:** Codex, em processo separado. Segurança: nada. Base: 3 should-fix (múltiplo `1e9` virava 19;
  produto sem nome sumia do denominador do canvas; URL do canvas ia ao prompt), corrigidos em `d4c64a8`.
  Releitura com o olhar de segurança: 2 should-fix (URLs com outros esquemas e espaços; `1e9` digitado tecla
  por tecla), corrigidos em `5fdf389`, não relido (limite de uma releitura).
- **Depois do PR 42 (`main` `1324a61` juntado em `c1763da`; conflito só em `usePlanData.tsx`, os dois lados
  mantidos):** a foto da economia entra na análise estratégica completa e nos caminhos de crescimento
  (`d15bc6b`); plano sem foto: prompts idênticos. Fecha o "Em aberto" da entrada abaixo. 137 arquivos / 2454
  testes, `tsc` e build ok. Codex releu `d15bc6b` e a junção com o olhar de segurança: nada.
- **Em aberto:** nada novo. Commits: `3c1bff2`, `38d48d8`, `0af80a4`, `c8839d3`, `2546733`, `d4c64a8`, `5fdf389`,
  `d15bc6b`.
## 2026-12-06 — Layout do Planejamento Financeiro, economia chegando na IA e reforma numa aba só

- **O quê:** ramo `feat/financeiro-economia-reforma`, sobre `main` (`bc4c99b`). Nível Estrutural + Sensível
  (`geminiService.ts`, `usePlanData.tsx`). Plano `docs/superpowers/plans/2026-12-06-economia-reforma-e-layout.md`.
  Itens 4, 16 e 21 da fila.
- **Por quê:** Leonardo, 06/12: "planejamento financeiro, organiza layout" (duas vezes); "esses dados de economia,
  garante que a IA tá lendo certo"; "em impostos tem cenário, simulador, engenharia, sugestão".
  - **Planejamento Financeiro:** quatro cartões (sobra no ano, caixa no fim, menor caixa, dívida no fim), lidos
    das mesmas linhas das tabelas ("—" se o plano não foi calculado); faixa vermelha no primeiro mês de caixa
    negativo; abas 1. O que vai acontecer, 2. Resultado (DRE), 3. Fluxo de caixa, 4. Balanço (a que abre sem
    atalho continua a DRE); ver por mês, trimestre ou ano (saldo nunca é somado).
  - **Economia:** o clique em "Atualizar" grava a foto opcional `planData.economia` (validada na carga e na
    gravação; não segue na virada de ano); fonte e data na tela; "para que serve" em cada número; a tela mostra
    em linha própria os números guardados que a IA usa e avisa quando os da tela são mais novos; entra nos
    prompts de metas e de gatilhos dos cenários. Plano sem foto: prompts idênticos (snapshot).
  - **Impostos:** abas Cenário, Simulador e Engenharia viram "Reforma tributária".
- **Saiu da tela (texto fixo, sem dado do plano, conferido):** "Contexto: Ajuste Fiscal do Governo", "Setores que
  pagarão MAIS / MENOS", "Reestruturação Societária e Operacional", o bloco "{ano}: Fase de Testes" quando o ano
  já passou, e o separador "Para entender a reforma". Nenhum número de plano existente muda.
- **Verificação:** `tsc` limpo, 130 arquivos / 2366 testes (`--exclude ".claude/**"`), `vite build` ok (Node 24),
  em `452f4e1`.
  - **Não conferido:** telas no navegador (cartões e abas no celular); Banco Central de verdade; `test:db`.
- **Revisão:** Codex, em processo separado. Segurança: nada. Base: 2 should-fix; 1 corrigido em `452f4e1` (a tela
  dizia que a IA usava os números mostrados quando a foto guardada era outra), não relido (sem blocker e fora
  de caminho sensível); 1 adiado de propósito: a economia na análise estratégica completa, porque esse prompt
  está no ramo `feat/analise-estrategica-que-serve`.
- **Em aberto:** pôr a economia na análise estratégica completa e nos caminhos de crescimento depois que aquele
  ramo entrar. A sugestão de impostos não recebe a economia (sem teste: a função exige CNPJ e BrasilAPI).
  Commits: `c4b3ae4`, `77b5c59`, `500ab64`, `452f4e1`.

## 2026-12-06 — Impostos: o sistema dá o número quando a IA não fecha

- **O quê:** ramo `feat/impostos-numero-do-sistema`, sobre `main` (`4a9f2a5`). Nível Normal + Sensível
  (`geminiService.ts`, `planos.ts`). Plano `docs/superpowers/plans/2026-12-06-impostos-numero-quando-a-ia-nao-sabe.md`.
- **Por quê:** Leonardo, 06/12: "dá erro quando peço ajuda pra IA pra gerar o tributário". Reproduzido no plano
  dele (produção, só leitura): as chamadas respondem 200, mas levam de 1 a 2,5 minutos (a tela dizia "até 30s") e
  a sugestão voltava com "A IA não soube dizer: Alíquota efetiva", sem IRPJ/CSLL.
  - **Estimativa do sistema** (`estimativaDeImpostosDoAno`): parcelas com conta e origem (ISS/ICMS informado ou
    do levantamento; CBS por `contaDaCbs`; IRPJ/CSLL por `irpjCsllPresumido` nas duas versões; Simples pela
    tabela; IR do Real sobre o lucro com a venda proposta), total, e "Usar" por parcela. Parcela sem dado = "falta
    informar", total "incompleto". Cartão novo no bloco 4 e dentro do quadro da IA quando ela não traz o número.
  - **CBS:** `cbsSugerida` é 11,3% × (1 − custos variáveis ÷ receita) do ano base (CMV, comissões, fretes,
    outros): aproximação, dita na tela com a fórmula; sem receita ou custos, a parcela fica "falta" (antes
    devolvia 11,3% cheio).
  - **ISS/ICMS 0 não é "informado"** (todo plano nasce com 0); opção "Não pago ISS nem ICMS" grava o campo
    opcional `taxes.semIssNemIcms` (só `true` vale; copiado na virada de ano).
  - **IA:** `sugerirImpostos` pede o ISS do município com fonte (`issDoMunicipio`) e `oQueFaltou`; tempo decorrido
    no botão, "costuma levar de 1 a 3 minutos", desistência aos 4 minutos, erro com motivo em português.
- **Muda em plano existente:** nada sem clique. "Usar" da venda fica desabilitado quando o cenário base tem o
  imposto digitado à mão (o orçamento não mudaria).
- **Verificação:** `tsc` limpo, 128 arquivos / 2322 testes (`--exclude ".claude/**"`, por causa do worktree da
  outra entrega), `vite build` ok (Node 24), em `4486719`.
  - **Não conferido:** tela no navegador; IA com chave real depois da mudança; leis na fonte oficial.
- **Revisão:** Codex, em processo separado. Segurança: nada. Base: 2 blockers (ISS/ICMS 0 padrão contado como
  informado; "Usar" com cenário manual não mudava o orçamento) e 2 should-fix (IR do Real com lucro antigo;
  alíquota regravada com duas casas): corrigidos em `07e612f`. Releitura com o olhar de segurança: 2 should-fix
  (campo novo sem validação na carga; modo manual inferido pela diferença), corrigidos em `4486719`, não relido.
- **Em aberto:** campo de ISS apagado grava 0 (igual ao padrão). A conta da CBS trata comissão como compra com
  crédito. Commits: `77c2108`, `46b5614`, `07e612f`, `4486719`.

## 2026-12-06 — Comercial e RH em ordem, aba Equipe certa, Metas sem digitar duas vezes

- **O quê:** ramo `feat/comercial-e-rh-em-ordem`, sobre `main` (`28c4894`). Nível Estrutural + Sensível
  (`usePlanData.tsx`). Plano `docs/superpowers/plans/2026-12-06-comercial-e-rh-em-ordem.md` (tarefas 1 a 7).
  Item 18 da fila e a segunda leva do dono depois de olhar as telas no ar.
- **Por quê:** Leonardo, 06/12: "Planejamento Comercial e RH tá confuso"; "o que muda no resultado em pessoas eu
  não entendi"; "meta de ticket e taxa de conversão, se eu faço isso em marketing, e pessoas também"; "plano de
  ação, não preencheu nada". Na tela dele: meta de turnover 12% contra 8,3% aparecia como "economia de R$ 371k".
  - **Abas reordenadas** (ids iguais): De onde vêm os clientes, Funil, Vendedores e contratações, Mês a mês,
    Rotina do time, Equipe; faixa "Como preencher"; quatro cartões de resumo.
  - **Contas:** decimais do "Importar do Funil" e "Carregar o ano base"; sem dado, "falta informar" (saíram
    conversão `|| 1`, ticket 1, LTV = ticket × 12, 30% de Lead > MQL).
  - **Aba Equipe** (`utils/calculos/equipe.ts`): meta pior que hoje = custo a mais; 0 na meta = falta definir;
    0% medido hoje vale; pessoas do ano do plano por uma função só (meta de headcount, senão hoje + contratações,
    com a Coleta de reserva); bônus de produtividade explícito, conta intocada.
  - **Metas:** "para que serve" em cada campo comercial e de pessoas; "no Planejamento Comercial está X" com
    "Usar" (conversão, clientes novos, headcount) e aviso de divergência; ticket só mostra (medidas diferentes).
  - **Plano de Ação:** botão da IA no topo do quadro de cobertura; lista recolhida por objetivo.
- **Parada respeitada:** a conta de vendedores NÃO mudou: "Atividades/Dia por Vendedor" é prospecção em
  `orcamentoPelaMeta.ts` (`entradaDaDescida`), no prompt da IA e na dica do campo. O "Vai contratar" segue
  reescrito sozinho; entrou só a trava de não zerar o digitado quando falta dado.
- **Muda em plano existente:** nenhuma folha nem orçamento. Na tela: LTV do ano base; receita pela equipe
  recalculada (o `projectedRevenue` gravado fica salvo, não é mais mostrado). **Saiu da tela:** campo digitado de
  dias úteis do funil (fica o gravado + "Usar os N do Calendário"); títulos em inglês; cartão "Meta Headcount".
- **Verificação:** `tsc` limpo, 128 arquivos / 2269 testes, `vite build` ok (Node 24), em `35b5f7d`.
  - **Não conferido:** telas no navegador (a barra de seis abas no celular); `test:db` (sem Docker).
- **Revisão:** Codex, em processo separado. Segurança: nada. Base: 5 should-fix; 4 corrigidos em `35b5f7d`
  (pessoas do plano ignorando a Coleta; turnover 0% medido tratado como ausente; "Usar" da conversão
  arredondando; origem "ano base" não dita). Rejeitado: Calendário valer sozinho nos dias úteis (mudaria o "Vai
  contratar" e a folha sem clique). Sem blocker, sem releitura; a correção não tocou caminho sensível.
- **Em aberto:** (dono) desligar ou não o bônus de produtividade; redefinir "atividades por dia" e a conta de
  vendedores. Meta de treinamento não entra no bônus (o bônus usa o lançado na Coleta); absenteísmo não entra em
  conta. Commits: `02bc118`, `dc65949`, `b57306b`, `5fd831f`, `4eb2a1f`, `7e66795`, `4b40e35`, `35b5f7d`.

## 2026-12-06 — Impostos: o total com IRPJ e CSLL à vista e a regra do Presumido

- **O quê:** ramo `feat/impostos-total-com-ir`, sobre `main` (`7b95f24`). Nível Normal (só `Taxes.tsx`,
  `impostos.ts` e os testes). Plano `docs/superpowers/plans/2026-12-06-impostos-total-com-ir.md`.
- **Por quê:** Leonardo, 06/12: "tem ali o valor de 8% que aparece, mas acho que não tá certo" e "quero o valor
  certo de imposto conforme governo". Visto no plano dele (produção, só leitura): Lucro Presumido, 8% sobre a
  venda, pergunta do IR no "Sim" padrão, e R$ 2.160.000 de IRPJ/CSLL do levantamento fora da conta.
  - **Total na frente:** bloco 3 e Resumo mostram venda + IRPJ/CSLL = total, lidos do que a DRE do cenário base
    desconta; se a alíquota cadastrada der outro valor, uma linha explica.
  - **Aviso:** Presumido sem resposta, com IR no levantamento ou alíquota abaixo de 11%: faixa âmbar com o total
    que seria e o botão "Usar X%". Com "Sim" explícito e IR no levantamento: nota discreta.
  - **"Calcular pela regra do governo"** (`irpjCsllPresumido`): base de 32% (serviços) ou 8%/12% (comércio), com
    o acréscimo sobre o que passa de R$ 5 milhões (LC 224/2025), IRPJ 15% + adicional de 10% acima de R$ 240 mil,
    CSLL 9%. Mostra as duas versões lado a lado: acréscimo de 10% (lei em vigor) e de 20% (PLP 299/2026,
    aprovado no Congresso e enviado à sanção em 24/11; sanção não confirmada). "Usar" grava com quatro casas.
  - **Comparação dos regimes:** o regime atual sem IR respondido mostra "falta o IRPJ e CSLL".
- **Saiu da tela:** os botões "Regra geral de serviços (4,8% e 2,88%)" e "de comércio (1,2% e 1,08%)", que
  ignoravam o adicional. Nenhum número gravado muda sem clique.
- **Verificação:** `tsc` limpo, 126 arquivos / 2186 testes, `vite build` ok (Node 24), em `a0ef11c`.
  - **Não conferido:** tela no navegador; a conta é anual (o imposto é apurado por trimestre); o texto das leis
    não foi lido na fonte oficial, só em notícias e alertas de escritórios.
- **Revisão:** Codex, em processo separado. Base: 1 blocker (total diferente do que a DRE desconta em cenário com
  imposto manual) e 2 should-fix (arredondamento do "Usar"; `true` legado): corrigidos em `772ff2e`; o do `true`
  legado aceito em parte (explícito só nasce de clique; entrou a nota discreta). Releitura: 1 should-fix (resumo
  sem receita mostrava 0% de IR), corrigido em `a0ef11c`, não relido.
- **Em aberto:** (humano) Leonardo clicar "Usar" no plano dele e atualizar o planejamento financeiro. CBS de
  11,3% é o cálculo do TCU; o Senado ainda não fixou. Commits: `f8a6cc5`, `7c60e07`, `0b0a4a0`, `19ee2e7`,
  `772ff2e`, `a0ef11c`.

## 2026-12-06 — Metas, OKRs, KPIs e Plano de Ação ligados, com a IA ajudando

- **O quê:** ramo `feat/metas-okrs-acoes-ligados`, sobre `main` (`b6955a5`). Nível Estrutural + Sensível
  (`usePlanData.tsx`, `geminiService.ts`). Plano `docs/superpowers/plans/2026-12-06-metas-okrs-acoes-ligados.md`.
  Itens 12 a 15, 19 e 20 da fila.
- **Por quê:** Leonardo, 06/12: "metas e objetivos, de onde é preenchido isso? As OKRs e KPIs não estão sendo
  alimentadas, isso tem que conectar com plano de ação. O plano de ação a IA tem que me ajudar a fazer. Em
  orçamento tem um botão pra gerar ações com IA, isso vai para o plano de ação?"
  - **Metas:** sugestão calculada ao lado de cada campo (`sugestoesDeMetas.ts`), com a conta e "Usar"; sem dado,
    "falta informar"; meta de absenteísmo; faixa "Como preencher".
  - **IA de metas:** vira proposta campo a campo; a mensal lista cada mês que muda e grava só esses.
  - **"Virar OKR":** pede setor e, com IA, resultados-chave como propostas.
  - **KPIs:** "Real" editável; ligação a um número do sistema (`indicador`); "Montar a partir das metas" cria os
    KPIs já ligados, sem tocar nos existentes.
  - **Plano de Ação:** quadro "As metas estão cobertas?" (`coberturaDasMetas`) e IA sugerindo até 3 ações por
    resultado sem ação (máx. 15), aceitas uma a uma.
  - **Cenários:** linhas de "Ações Estratégicas" vão para o Plano de Ação por proposta; botões de IA renomeados;
    prompt sem "Peso: 0%"; `getScenarioAnalysis` (morto) removido.
- **Muda em plano existente:** nada sozinho. A IA de metas deixa de sobrescrever categorias inteiras (apagava
  `metaRoiTreinamento`). Saiu da tela: "Aba 7" no Resumo; só rótulos mudaram.
- **Decisões do implementador:** a IA não propõe mais margem EBITDA; margem do KPI sobre o faturamento bruto;
  categoria "Estratégico" (a lista não tem "Estratégia").
- **Verificação:** `tsc` limpo, 126 arquivos / 2150 testes, `vite build` ok (Node 24), em `83e888c`.
  - **Não conferido:** telas no navegador; nenhuma IA com chave real; `test:db` (sem Docker).
- **Revisão:** Codex, em processo separado. Segurança: nada. Base: 1 blocker (proposta mensal mostrava o total e
  sobrescrevia mês a mês) e 5 should-fix (KPIs não criados pelo Montar; dado vazio virando sugestão 0; 16ª linha
  do cenário inalcançável; percentual 12.5 gravando 125; prompt da nota contradizendo o orçamento em modo meta
  vazio): corrigidos em `83e888c`. Releitura do commit: nada.
- **Em aberto:** próxima entrega: impostos com o total (venda + IRPJ/CSLL) e a conta pela regra do Presumido.
  Commits: `937b6d4`, `b5806b0`, `39bb8bb`, `f6393aa`, `f9fcf25`, `9e6823d`, `83e888c`.

## 2026-12-06 — Importação num lugar só e Coleta › Caixa e dívidas

- **O quê:** ramo `feat/importacao-e-coleta`, sobre `main` (`3d176d7`). Nível Estrutural + Sensível
  (`usePlanData.tsx`). Plano `docs/superpowers/plans/2026-12-06-importacao-e-coleta.md`. Itens 1, 2, 3 e 22 da fila.
- **Por quê:** Leonardo, 06/12: "tem importar diagnóstico e importar levantamento, o que é esse outro? Em Coleta tem
  importar planilha e enviar levantamento, o que é isso? A aba Investimento, tá certo lá tudo? Esses investimentos
  2027, por que tá aqui e também em Coleta?" e "vê o que limpar pra não confundir".
  - **"Trazer meus dados"** (`TrazerMeusDados.tsx`, view `importar-levantamento`): três cartões (planilha de
    levantamento, respostas do Diagnóstico, colar números do Excel), cada um com o que é, quando usar e o que
    preenche. As três importações gravam pelas mesmas funções de antes.
  - **Coleta › "Caixa e dívidas em 31/12/{anoBase}"** (id `investment`): grupos Prazos, Dívidas e Caixa; ciclo
    financeiro calculado na hora (`cicloFinanceiro.ts`): prazo ausente = não informado, 0 digitado = 0.
  - **Investimentos do ano do plano:** frase dizendo a diferença para a Coleta; prazos "é o mesmo número".
- **Saiu da tela (dado gravado fica):** os dois itens de importação do menu viraram um; os dois botões da Coleta
  viraram um; "Aporte de Capital" e CAPEX do ano base (não entravam em conta); "Total Financiamento" virou "Total
  das dívidas"; `reports/FinancialPlanReport.tsx` (nada importava) foi apagado.
- **Verificação:** `tsc` limpo, 120 arquivos / 2065 testes, `vite build` ok (Node 24), em `4c0c392`.
  - **Não conferido:** telas no navegador; as três importações contra o banco real; `test:db` (sem Docker).
- **Revisão:** Codex, em processo separado. Segurança: nada. Base: 1 blocker (prévia do levantamento ficava velha
  depois de uma colagem na mesma tela e podia sobrescrever sem mostrar) e 2 should-fix (três prazos em 0 viravam
  "não informado"; teste de preservação só conferia a memória): corrigidos em `6847b25`. Releitura: 1 should-fix
  (focar um prazo 0 e sair gravava vazio), corrigido em `4c0c392` com a opção `soGravaSeEditou` do
  `CurrencyInput`; este último não foi relido.
- **Em aberto:** apagar um prazo agora grava `null` em vez de 0 (as contas leem com `num()`).
  Commits: `c8dcf54`, `618482a`, `fa8203e`, `bde47e2`, `6847b25`, `4c0c392`.

## 2026-12-06 — Execução em ordem, Ritmo com R$ por pessoa e indicadores sem chute

- **O quê:** ramo `feat/execucao-em-ordem`, sobre `main` (`78f1e98`). Nível Estrutural + Sensível
  (`usePlanData.tsx`). Plano `docs/superpowers/plans/2026-12-06-acompanhamento-em-ordem.md`. Itens 17, 23, 24 e 25
  da fila (`2026-12-06-fila-das-25.md`).
- **Por quê:** Leonardo, 06/12: "não tá fácil de entender a parte de onde preencho as informações mês a mês";
  "no ritmo tem que melhorar, inclui também o R$/pessoa"; "cadê os indicadores do faturamento por pessoa".
  - **Menu "Execução":** 1. Lançar o mês, 2. Como está o ano, 3. Previsão de fechamento (era Forecast), 4. Ritmo
    por dia (saiu do bloco de Planejamento); faixa dos quatro passos no topo das quatro telas
    (`shared/PassosDaExecucao.tsx`). Ids das views iguais.
  - **Um lugar para digitar:** "Lançar o mês" com jeito rápido (3 números) e detalhado (linha por linha); ao
    digitar uma linha num mês lançado pelo rápido, a tela mostra "era X; passa a ser Y, a soma das linhas".
  - **Ritmo:** vendas, leads e atendimentos por dia só sobre a receita nova (fração calculada sobre os alvos
    efetivos da tabela); colunas "por pessoa no mês" e "por pessoa por dia"; "de onde vem" em cada coluna.
  - **Indicadores:** LTV = ticket × margem de contribuição (as duas sobre a receita bruta) × vida pela retenção;
    sem clientes perdidos, "não medido" e os alertas de LTV/CAC não disparam. Aviso quando a folha de Pessoas
    difere mais de 5% da do financeiro. Faturamento por pessoa sempre sobre a receita bruta; cartão no Dashboard.
  - **ROI de marketing:** não existia receita atribuída ao marketing no ano base (parada do plano). Decisão minha
    sob o "vai fazendo tudo": campo opcional mensal "Receita que veio do marketing" em Coleta › Marketing; vazio,
    o ROI mostra "não medido". Avisado ao Leonardo.
- **Muda número mostrado em plano existente:** LTV e LTV/CAC; vendas e leads por dia do Ritmo (caem quando há
  histórico); "Faturamento por pessoa" em Comercial e RH (era sobre a líquida); ROI de marketing vira "não medido".
- **Saiu ou foi recolhido da tela:** os três totais de "Como está o ano" ficam sob "Corrigir os totais aqui"; as
  palavras "Forecast" e "Faturamento total do ano"; "Média do setor" virou "Média geral". Nenhum dado apagado.
- **Verificação:** `tsc` limpo, 117 arquivos / 2016 testes, `vite build` ok (Node 24), em `6124688`.
  - **Não conferido:** telas no navegador (computador e celular); `test:db` (sem Docker).
- **Revisão:** Codex, em processo separado. Segurança: nada. Base: 2 should-fix (LTV com bases diferentes; fração
  de receita nova zerando com metas parciais) e teste faltando para editar depois de trocar de jeito: corrigidos
  em `770954f`. Releitura de `770954f` e `c41bba3`: 1 should-fix (campo novo lido sem validação podia impedir o
  plano de abrir), corrigido em `6124688`; este último não foi relido.
- **Em aberto:** campo apagado da receita do marketing grava 0 e conta como não informado (ROI de −100% real não
  aparece). Próximas entregas com plano escrito: importação e Coleta, metas/OKRs/ações, Comercial e RH, Análise
  Estratégica. Commits: `401b8be`, `c3bbb50`, `07a7e42`, `903646e`, `5e0d3b3`, `770954f`, `c41bba3`, `6124688`.

## 2026-12-06 — Impostos: a IA lê o ano do plano, regimes comparados, número redondo

- **O quê:** ramo `feat/impostos-ia-le-o-ano`, sobre `main` (`ff93a5e`). Nível Estrutural + Sensível
  (`geminiService.ts`). Plano `docs/superpowers/plans/2026-12-06-impostos-ia-le-o-ano.md`.
- **Por quê:** Leonardo, 06/12: "a parte de impostos acho que tá errada ainda, usei a IA mas não pegou certo, e tem
  muita informação. Preciso que a IA leia como vai ser o próximo ano, analise e coloque o dado, ou traga uma
  explicação certa. Vamos deixar mais inteiro o número." Depois: "qual a diferença de valores entre Simples, Real
  e Presumido e o que é cada um, isso tem que ser claro" e "a aba Detalhes confunde".
  - **IA:** `pesquisarRegrasDeImpostoDoAno` (busca na web, fonte como texto) e `sugerirImpostos` com meta de
    receita, folha, anexo e impostos pagos por tipo; devolve só regime, anexo, alíquota, se inclui IRPJ/CSLL,
    IRPJ e CSLL, cada um com a conta feita, mais "o que muda no ano" e perguntas para o contador.
  - **Conferência:** `conferirAliquotaSugerida` compara a sugestão com o que a empresa pagou (alerta acima de 3
    pontos) e com a tabela do Simples para a receita meta.
  - **Número redondo:** alíquota sugerida no meio ponto (`aliquotaSugeridaRedonda`; positiva abaixo de 0,25 não
    arredonda); reais da tela sem centavos. O que o aluno digita não muda.
  - **Tela:** cinco blocos numerados; anexo no item 1; material da reforma sob "Para entender a reforma".
  - **Regimes:** quadro "O que é cada regime" e "Quanto daria em cada um" (`compararRegimes`), sobre a meta. O
    limite do Presumido não existe no código: a tela diz "confirme com o contador". Onde falta dado, mostra o que
    falta, com atalho.
  - **Fecha o "Em aberto" da entrada abaixo:** aceitar a alíquota da IA no Presumido grava junto a resposta do IR.
- **Plano existente:** nada é regravado ao abrir. As sugestões da IA não trazem mais ISS, ICMS, PIS, COFINS e
  encargos (seguem editáveis nos Detalhes).
- **Verificação:** `tsc` limpo, 114 arquivos / 1933 testes, `vite build` ok (Node 24), em `9b1e37b`.
  - **Não conferido:** telas no navegador; IA e busca de verdade (sempre simuladas); `test:db` (sem Docker).
- **Revisão:** Codex, em processo separado. Segurança: nada, nas duas passadas.
  - 1ª (plano): 1 blocker (aceitar outra linha reaplicava a resposta antiga do IR) e 1 should-fix (0,2% virava 0 e
    caía nos Detalhes). Corrigidos em `8eabb08`.
  - 2ª (sobre `8eabb08` e `b5a5ffc`): 1 blocker (alíquota aceita antes do regime perdia a resposta do IR) e 3
    should-fix no comparativo (IR do Real sobre o EBITDA em vez do lucro antes dos impostos; lucro não recalculado
    ao simular outro regime; IR desconhecido tratado como zero). Corrigidos em `9b1e37b`; releitura: nada.
- **Em aberto:**
  - As abas Cenário, Simulador e Engenharia continuam inteiras; o Leonardo autorizou limpar ("vê o que limpar pra
    não confundir", 06/12): juntar numa aba só e cortar o que fala do ano que passou, numa entrega próxima.
  - Fila das 25 melhorias pedidas em 06/12: `docs/superpowers/plans/2026-12-06-fila-das-25.md`.
  - Commits: `54b84bd`, `899e19e`, `01bcaea`, `a7c83f7`, `8eabb08`, `b5a5ffc`, `9b1e37b`.

## 2026-12-06 — Planejamento financeiro que fecha, R$ por pessoa e contratações claras

- **O quê:** ramo `fix/plano-financeiro`, sobre `main` (`0a71bcb`). Nível Estrutural + Sensível (`usePlanData.tsx`,
  `services/planos.ts`). Plano `docs/superpowers/plans/2026-12-06-plano-financeiro-que-fecha.md`.
- **Por quê:** Leonardo, 06/12: "acho que o planejamento financeiro tá errado em DRE, fluxo de caixa e balanço,
  verifica tudo". A auditoria com receita de 26 milhões achou: coluna Total do fluxo de caixa somando saldos
  (saldo inicial "49.010.010"); caixa da operação ignorando contas a receber, estoque e fornecedores; patrimônio
  como "ativo − passivo" (lucro de 398.425 em dezembro com patrimônio caindo 137.695); prazo 0 virando 30 dias;
  estoque sobre comissão e frete; IR zerado no Presumido sem perguntar. Resposta dele aos achados: "sim, organiza
  isso e os indicadores cria o de R$/pessoa. Preciso melhorar essa parte porque tá confusa a contratação".
  - **Conta (`planoFinanceiro.ts`):** fluxo de caixa pelo método indireto (lucro + depreciação ± capital de giro;
    financiamentos só com o principal; retirada de lucros nova, `retiradaMensal`); balanço com posição inicial em
    dezembro do ano base, patrimônio construído (inicial + aportes; lucro − retiradas) e linha `conferencia`.
    Prazo vazio ou 0 vale 0; estoque só sobre o CMV.
  - **Telas:** todas as linhas com "de onde vem", total do ano certo, bloco "Como ler", aviso de conta
    desatualizada, rótulos em português. Linhas num arquivo só (`src/utils/linhasDoPlanoFinanceiro.ts`), usado
    pela tela e pelo relatório. O relatório (`ReportPreview`) lia chaves que não existem e mostrava o fluxo de
    caixa zerado: corrigido.
  - **Impostos:** no Lucro Presumido, pergunta "esse percentual já inclui IRPJ e CSLL?" (`aliquotaIncluiIrpjCsll`,
    ausente = sim, mesmos números). O campo é copiado na virada do ano.
  - **Indicadores:** faturamento por pessoa (ano e mês) ao lado do custo por colaborador.
  - **Contratações:** aba em português, custo por pessoa por mês (grava o anual × 12), cartões de resumo e a
    coluna "custo das novas no ano" pelos meses trabalhados.
- **Muda número de plano existente (aprovado):** fluxo de caixa e balanço. A DRE só muda no Presumido quando o
  aluno responder "Não". Plano com prazos vazios perde contas a receber, estoque e fornecedores inventados.
- **Verificação:** `tsc` limpo, 114 arquivos / 1857 testes, `vite build` ok (Node 24), em `1e06670`. O teste do
  balanço junta investimento, empréstimo novo, dívida antiga, aporte e retirada, nos três regimes.
  - **Não conferido:** telas no navegador (computador e celular); `npm run test:db` (sem Docker).
- **Revisão:** Codex, em processo separado. Segurança: nada. Base: 2 blockers, 1 should-fix, 1 nit, todos
  corrigidos em `1e06670`: dezembro zerado era trocado por janeiro e inventava patrimônio; depois de um "Não", o
  botão "Usar X% + IRPJ e CSLL" descontava o IR duas vezes; faltava o R$ por pessoa na aba Equipe; focar e sair
  do custo mensal regravava o anual arredondado. Releitura de `1e06670`: nada.
- **Em aberto:**
  - "Usar" da sugestão da IA grava a alíquota sem mexer na resposta do IR: no Presumido, depois de um "Não", uma
    sugestão que já embute o IR desconta duas vezes. Entra na próxima entrega (impostos com a IA lendo o ano).
  - `resultadoPorPessoa` é calculado e não aparece em tela. `reports/FinancialPlanReport.tsx` não é importado por
    ninguém e ainda soma saldos: decidir se apaga.
  - Retirada de lucros é um valor igual todo mês; mês a mês se o Leonardo pedir.
  - Próximas entregas, planos já escritos: `2026-12-06-impostos-ia-le-o-ano.md` e
    `2026-12-06-acompanhamento-em-ordem.md`.
  - Commits: `b2592c6`, `50134c5`, `7c0d3bc`, `7e3f595`, `fb60760`, `8925ace`, `1e06670`.

## 2026-12-06 — Decisões finais: bônus do treinamento, ações da IA com aceite, pesquisa na análise

- **O quê:** ramo `feat/decisoes-finais`, sobre `main` (`fc1b294`). Nível Estrutural + Sensível
  (`geminiService.ts`, `usePlanData.tsx`). Fecha os "Em aberto" das duas entradas abaixo. Leonardo, 06/12,
  depois de ler a lista com as decisões: "faz tudo". Plano `docs/superpowers/plans/2026-12-06-decisoes-finais.md`.
  - **Bônus do treinamento (`analise.ts`):** com meta acima do retorno de hoje, vale o maior entre o bônus da
    meta e o de "manter". Retorno 4x: meta 4,5 dá 2,0 (era 0,75). **Muda número de cenário** só para quem
    preencheu a meta pouco acima do retorno de hoje (o campo existe desde 06/12). Frase do campo e a linha da
    conta em `efeitosNoCenario.ts` atualizadas.
  - **Ações da análise estratégica com aceite:** `generateStrategicSummaryAndActions` não grava mais as ações;
    elas viram propostas em `PlanSummary.tsx` ("Adicionar ao plano de ação", "Ignorar", "Adicionar todas"),
    com os 10 campos que serão gravados à vista (`CAMPOS_DA_ACAO_SUGERIDA`, `src/utils/acoesSugeridas.ts`).
    Resposta atrasada (segundo pedido, troca de ano) é descartada inteira, texto da análise incluído.
  - **Pesquisa guardada volta ao prompt** da análise estratégica: grupo, título e resumo, sem URL, em bloco
    marcado como informação. Plano sem itens guardados manda o mesmo prompt de antes (snapshot).
  - **Relatório de planos** (`generatePlanReportAnalysis`) passa a usar `contextoDaEmpresa`.
  - **Levantamento:** arquivo enviado ao Google Drive, convertido em Planilha Google e baixado como `.xlsx`
    lê idêntico ao original, nas 9 abas; virou teste permanente (`levantamento-salvo-pelo-google-planilhas.xlsx`).
    O arquivo de teste no Drive do Leonardo foi para a lixeira.
- **Verificação:** `tsc` limpo, 113 arquivos / 1782 testes, `vite build` ok (Node 24), em `321e9cc`.
  - **Não conferido:** telas no navegador (computador e celular); IA de verdade; `npm run test:db` (sem Docker).
- **Revisão:** Codex, em processo separado. Base: nenhum blocker nem should-fix. Segurança: 2 P2.
  - Corrigido em `321e9cc`: a proposta mostrava só parte dos campos e gravava todos; agora mostra todos, e
    campo fora da lista fechada não é gravado.
  - Rejeitado: tirar "Adicionar todas". Motivo: é um clique explícito do aluno com todos os campos à vista,
    igual ao "Usar todos" das outras sugestões de IA. `321e9cc` não toca caminho sensível; não relido.
- **Em aberto:** o aviso antigo "Plano de Ação Criado!" virou "Plano de Ação atualizado! Você adicionou N
  ações", só depois do clique. Commits: `59b20ba`, `2dbc633`, `cdd5fd2`, `f1ca703`, `46cee16`, `b73616a`, `321e9cc`.

## 2026-12-06 — IA que preenche (impostos, revisão do ano, perfil da empresa, pesquisa do negócio)

- **O quê:** ramo `feat/ia-que-preenche`, sobre `main` (`978002c`). Nível Estrutural + Sensível
  (`geminiService.ts`, `usePlanData.tsx`). O que sobrou das entregas 1, 3 e 6 do desenho "tudo conectado".
  Aprovação do Leonardo em 06/12: "faz tudo que falta". Plano `docs/superpowers/plans/2026-12-06-ia-que-preenche.md`.
  - **Impostos:** `sugerirImpostos` (esquema fechado). Quadro "Sugestão da IA" com "valor de hoje → sugerido",
    o porquê, "Usar", "Ignorar" e "Usar todos". Valor fora da faixa ou sem explicação é descartado com aviso.
  - **Lançar o mês:** `sugerirRevisaoDoAno`; mês a mês "orçado → sugerido", grava pelo `updateOrcamentoRevisado`
    só no clique. Sugestão some quando o mês fechado ou o ano muda; "Usar todos" pula mês revisto à mão.
  - **Perfil:** seis campos opcionais em `CompanyProfile` (tipo de negócio, cidade, para quem vende, como o
    cliente compra, capacidade, sazonalidade), bloco "Sobre a empresa" em Configurações, preenchidos pelo
    levantamento só quando vazios. `contextoDaEmpresa` leva o perfil aos prompts que citam o ramo; plano sem
    os campos manda o mesmo prompt de antes (snapshot).
  - **Pesquisa do negócio** na Análise Estratégica: três grupos (mercado, concorrentes, ferramentas), item só
    com fonte `http`/`https`; "Guardar no plano" item a item, até 30, em `analysis.pesquisaDoNegocio`.
  - **Fechados os dois pontos em aberto da entrada anterior:** resposta da IA nos Impostos sem link nem imagem;
    regime só entra no prompt se for um dos conhecidos (`regimeConhecido`).
  - **Mudança em relação ao plano:** a pesquisa usa `gerarTexto` com busca e o JSON é conferido no código,
    porque `gerarJson` não aceita busca na web e `src/services/ia/` estava fora do escopo. E os itens guardados
    **não** entram no prompt da análise estratégica (ver Revisão).
- **Verificação:** `tsc` limpo, 111 arquivos / 1741 testes, `vite build` ok (Node 24), em `fde5527`.
  - **Não conferido:** nenhuma tela no navegador (computador e celular); IA de verdade (todos os testes simulam
    a resposta); `npm run test:db` (sem Docker).
- **Revisão:** Codex, em processo separado, base e segurança.
  - Segurança: P1 (item guardado da pesquisa entrava no prompt de `generateComprehensiveStrategicAnalysis`,
    cujo resultado `generateStrategicSummaryAndActions` grava como ações sem aceite: texto de página de
    terceiro virava ação) e P2 (URL da fonte podia levar dado do plano). Base: 3 should-fix (sugestão antiga
    aplicável a mês já fechado; `iaConfigurada` ignorava o provedor ativo; sugestão sem explicação passava).
    Corrigidos em `0a45d7d`: os guardados saíram do prompt e ficam só para consulta.
  - Releitura de `0a45d7d` (segurança): P1, o caminho e o subdomínio da fonte ainda podiam levar dado. Corrigido
    em `fde5527`: a fonte aparece como texto, sem link. Releitura de `fde5527`: nenhum achado.
- **Em aberto:**
  - A pesquisa guardada não alimenta a análise estratégica. Para alimentar com segurança, a geração de ações
    precisa de aceite item a item (mudança num botão que já existia): decisão do Leonardo.
  - `generatePlanReportAnalysis` não recebe o perfil novo (cita só o nome da empresa).
  - Não se sabe se `VITE_API_KEY` está definida na Vercel (vale só para o Gemini).
  - Commits: `1488b99`, `5c19e37`, `fbdd719`, `7c253d9`, `d2331e7`, `9a2e478`, `0a45d7d`, `fde5527`.

## 2026-12-06 — Pontas soltas do "tudo conectado" (ritmo, treinamento, margem, funcionamento, impostos)

- **O quê:** ramo `feat/pontas-soltas`, sobre `main` (`220847a`). Nível Normal + Sensível
  (`src/services/geminiService.ts`). Mesma auditoria e mesma aprovação da entrega de Metas e OKRs
  ("temos que fazer ainda o que não tem… executa"). Plano `docs/superpowers/plans/2026-12-05-pontas-soltas.md`.
  - **Ritmo diário:** coluna "Atendimentos por vendedor por dia" (leads do dia ÷ vendedores), ao lado da de R$.
  - **Metas:** campo "Retorno esperado do treinamento (vezes o investido)". Vazio grava 0 e dá o mesmo bônus
    de antes; "2.5" e "2,5" valem 2,5; negativo vira 0.
  - **Margem:** `margemDasMetas` (lucro ÷ receita das metas) no relatório e nos prompts de OKRs e da análise
    estratégica. Sem meta de receita ou de lucro, vale a digitada, rotulada "margem informada"; digitada ≤ 0
    é "não definida". Com as duas, o cartão mostra a calculada e, embaixo, "margem informada: X%".
  - **Configurações:** bloco "Funcionamento da empresa" com os mesmos dias e horas do Calendário
    (`shared/CamposDeFuncionamento.tsx`, um dado só, gravado por `updateCalendario`).
  - **Impostos:** a pergunta única vem antes do Resumo; os valores pagos (ano base e anterior) passam a ir de
    verdade para a IA, só quando maiores que zero e sempre como número formatado.
- **Verificação:** `tsc` limpo, 109 arquivos / 1670 testes, `vite build` ok (Node 24), em `c79bc0a`.
  - A primeira rodada, com a máquina sobrecarregada por dois revisores, parou em 98 arquivos com 3 falhas
    (`Settings.test.tsx` "qual IA usar", `FinancialDataRow.test.tsx` teclado, `PonteDaMeta.test.tsx` confirmação);
    a segunda, sem mudança no código, passou inteira em 38 s. Tratado como lentidão, não como defeito.
  - **Não conferido:** telas novas no navegador (computador e celular); `npm run test:db` (sem Docker).
- **Revisão:** o Codex ficou mais de 20 min sem responder nas duas revisões (processos encerrados, saída vazia).
  Caiu para o mesmo modelo em processo novo: segurança por `claude -p`; a base, depois de `claude -p` também
  travar por 2 h, por um subagente novo, só leitura.
  - Segurança: 1 baixa (a resposta da IA nos Impostos desenhava imagem de URL de terceiro, por onde os valores
    pagos poderiam sair) e 2 nits. Base: nenhum blocker, 4 should-fix, 5 nits. Corrigidos em `c79bc0a`:
    imagem bloqueada no `ReactMarkdown`; "2.5" virava 25; negativo; frase do campo de treinamento era falsa;
    margem digitada 0 saía como "informada" e sem limite; margem digitada sumia do relatório; valor pago em
    texto ficava fora do prompt; "Atingir margem não definida" no prompt; teste da linha "Ano" do Ritmo.
  - Rejeitado: "12,5" em texto virar 12 em `metas.ts` (comportamento antigo do `num()`, só dado legado).
  - Releitura de `c79bc0a` com a lente de segurança (subagente novo): nenhum blocker. Dois achados ficam abaixo.
- **Em aberto:**
  - Links na resposta da IA dos Impostos continuam clicáveis: um link plantado por página de terceiro pode
    levar os números na URL se o aluno clicar. Trocar `disallowedElements` por `allowedElements` sem `a`.
  - `regimeTributario` vai cru para o prompt de impostos (anterior a esta entrega; só o dono grava no plano).
  - **Decisão do Leonardo:** na conta do bônus de treinamento (`analise.ts`, anterior), meta só um pouco acima
    do retorno de hoje rende menos que o campo vazio (retorno 4x: vazio 2,0; meta 4,5 dá 0,75). A conta não
    foi mexida; a frase da tela passou a dizer isso.
  - Commits: `ab80524`, `8ef01e5`, `9748d76`, `8b83980`, `d3ef0da`, `b2ee6a0`, `c79bc0a`.

## 2026-12-05 — Metas e OKRs ligados de verdade (o que faltou da entrega 2 de "tudo conectado")

- **O quê:** ramo `feat/metas-okrs-ligados`, sobre `fix/tres-decisoes`, com o `main` (`c305e94`) juntado. Nível
  Estrutural + Sensível (`usePlanData.tsx`). Nasceu de uma auditoria do desenho contra o `main`, pedida pelo
  Leonardo ("revisa tudo que te pedi"): a entrega 2 estava pela metade. Aprovação: "temos que fazer ainda o que
  não tem… executa". Plano `docs/superpowers/plans/2026-12-05-metas-okrs-ligados.md`.
  - **Metas × funil:** quadro só de comparação nas Metas e na Descida (conversão × produto das três etapas;
    ticket por cliente por mês × ticket por venda, sem classificar; clientes novos no ano × vendas da descida).
    Decisão do orquestrador, contada ao Leonardo: sem botão de gravar, porque o funil não tem conversão total
    gravável e os dois tickets são medidas diferentes.
  - **OKR avisa quando a meta mudou** (`valorDeOrigem`), com "Atualizar" por resultado e "Atualizar todos".
    Resultado legado sem origem nunca é adotado; origem que sumiu ganha selo próprio.
  - **Progresso lê o Lançar o mês** em faturamento, lucro e margem quando "Atual" está vazio; não grava.
    Resultados acumulados no ano medem atual ÷ alvo (o início vira "Ano passado" na tela).
  - **Ação ↔ resultado-chave** nos dois sentidos; qualquer ação pode ser ligada; compra de bem escolhe o mês.
  - **Importar o diagnóstico** preserva ações criadas à mão e as ligadas a resultado-chave; as importadas
    ganham `origemDoDiagnostico` (chave do conteúdo original) para não duplicar.
  - **Setores:** Pessoas ganha contratações; Operação ganha margem bruta e custo variável; a tela lista o que
    não deu para montar e por quê; os três objetivos em texto ganham "Virar OKR".
  - `num()` (`impostos.ts`) deixou de lançar com valor inconvertível: conta como vazio.
  - Importação do levantamento: o arquivo exportado pelo Numbers virou teste permanente.
- **Importação conferida à mão neste dia** (página de conferência, Chrome de verdade, plano falso): o exemplo
  preenchido salvo por Excel, Numbers, com abas renomeadas e invertidas, linha inserida, números como texto e
  namespaces do formato estrito leu as 9 abas e gravou igual. **Não conferido:** envio com login no site;
  arquivo baixado do Google Planilhas.
- **Verificação:** `tsc` limpo, 109 arquivos / 1626 testes, `vite build` ok (Node 24), com o `main` juntado.
  - **Não conferido:** telas novas no navegador (computador e celular); `npm run test:db` (sem Docker).
- **Revisão:** Codex, em processo separado. Base contra o plano: 2 blockers (progresso acumulado em 0%; tela de
  OKRs não abria com meta malformada) e 4 should-fix, corrigidos em `b6a21c4`. Segurança: nenhum achado.
  Releitura de `b6a21c4`: 1 P2 (chave de origem com `|` ambíguo), corrigido em `840e23a`, não relido.
- **Em aberto:** ações do diagnóstico importadas antes desta entrega e ligadas a um resultado: se renomeadas,
  voltam uma vez na próxima importação. KPIs continuam sem ligação com nada. Commits: `09f61dc`, `ba7dca3`,
  `ac442ce`, `d680a16`, `81c9850`, `745bc34`, `c9d10a4`, `b6a21c4`, `840e23a`.

## 2026-12-05 — Claude com a chave do aluno (entrega 6 de "tudo conectado", no lugar de "IA pelo servidor")

- **O quê:** ramo `feat/claude-chave-do-aluno`, sobre `main` (`55e2717`). Nível Estrutural + Sensível
  (`src/services/**`, `usePlanData.tsx`). Decisão do Leonardo em 05/12: "claude cada um gera o seu"; nada no
  servidor. Plano `docs/superpowers/plans/2026-12-05-claude-chave-do-aluno.md`.
  - Configurações pergunta qual IA usar (Gemini ou Claude), com campo para a chave da Anthropic e o passo a
    passo para gerá-la; a Ajuda repete o passo a passo. Quem não escolhe nada continua no Gemini, como antes.
  - `src/services/ia/claude.ts`: chamada direta do navegador por `fetch` (sem dependência nova), modelo
    `claude-sonnet-5-5`, pesquisa na web nas três funções de pesquisa, saída estruturada conferida contra o
    esquema, erros em português (401, sem crédito, 403, 429, 529) sem repassar o texto da API.
  - `geminiService.ts` escolhe o provedor em um ponto só; as assinaturas exportadas não mudaram. Edição de
    imagem continua só no Gemini.
  - Fora do plano, por segurança: a análise completa tirava só a chave do Gemini do perfil antes de mandar o
    prompt; agora tira também a do Claude.
- **No mesmo dia, antes desta entrega:** os PRs 13 a 26 foram juntados no `main` e o `main` foi publicado na
  Vercel (`dpl_6qEsrM21o2TkxAWHgs6Bkvar6RCz`), os dois a pedido expresso do Leonardo ("junta tudo e faz o
  merge", "faz o main você"). Conferido: o domínio serve o pacote novo e `/modelos/PLAN-levantamento-2026.xlsx`
  responde 200.
- **Verificação:** `tsc` limpo, 106 arquivos / 1502 testes, `vite build` ok (Node 24), em `d46ed11`.
  - **Não conferido:** nenhuma chamada com chave real da Anthropic (só `fetch` falso); tela de Configurações no
    navegador, no computador e no celular; `npm run test:db` (sem Docker).
- **Revisão:** Codex, em processo separado. Base contra o plano: 1 blocker (resposta estruturada sem campos
  obrigatórios passava e quebrava a tela) e 1 should-fix (duas pausas seguidas na pesquisa perdiam contexto),
  os dois corrigidos em `d46ed11`. Segurança contra `docs/SECURITY.md`: nenhum achado. Releitura de `d46ed11`
  (base e segurança): nenhum achado.
  - Mantido como está: `getGoalSuggestions` aceita `{}` porque o esquema herdado do Gemini não tem campo
    obrigatório; não quebra a tela (`{...prev, ...{}}`) e mudar o esquema mudaria o pedido ao Gemini.
- **Em aberto:** testar com uma chave real (a Anthropic pode barrar a chamada do navegador por regra da conta);
  ver a tela no computador e no celular; os nomes dos menus do site da Anthropic no passo a passo foram
  escritos de memória. Commits: `907e572`, `3f1fa61`, `dd147d9`, `6915c31`, `753ad3d`, `5585c6d`, `d46ed11`.

## 2026-12-05 — O plano do ano só vira em outubro; a importação oferece o plano do ano do arquivo

- **O quê:** ramo `fix/virada-do-ano`, sobre `main` (`c305e94`). Nível Normal + Sensível (`src/services/planos.ts`).
  Feito pelo orquestrador, sem subagente. (Entrada fora do topo de propósito, para não conflitar com a de Metas e
  OKRs, escrita no mesmo dia em outro ramo.)
  - `anoDoPlanoAtual`: de outubro a dezembro, o ano seguinte; de janeiro a setembro, o próprio ano
    (`MES_DA_VIRADA = 10`). **Substitui a decisão de 11/11/2026** ("sempre o ano seguinte"), que fazia o app
    abrir 2028 em 01/01/2027: o aluno cairia fora do plano em execução (Lançar o mês, Forecast, Ritmo) e o
    levantamento de 2026 seria recusado. Leonardo, 05/12: "ok faça" à proposta de não virar em janeiro; o mês
    de outubro foi escolha do orquestrador, contada a ele, e é uma constante.
  - Importar o levantamento: quando o arquivo é de outro ano e o aluno tem o plano daquele ano, a tela mostra
    "Abrir o plano de {ano}".
  - `AGENTS.md` atualizado com a regra nova.
- **Verificação:** `tsc` limpo, 107 arquivos / 1550 testes, `vite build` ok (Node 24), em `ec87ee0`. Testes da
  regra antiga reescritos e vistos falhando antes da mudança (9), o do botão também.
  - **Não conferido:** no navegador; `npm run test:db` (sem Docker).
- **Revisão:** Codex, em processo separado: base (`--base origin/main`) e segurança, nenhum achado nas duas.
- **Em aberto:** entre janeiro e setembro o botão "Começar plano {ano seguinte}" não aparece; quem quiser
  começar antes de outubro não tem como. Commit: `ec87ee0`.

## 2026-12-03 — Impostos em uma pergunta (entrega 1 de "tudo conectado")

- **O quê:** ramo `feat/impostos-uma-pergunta`, sobre `docs/roteiro-conexoes` (que está sobre
  `feat/coleta-ano-inteiro-na-tela`). Nível Estrutural; não toca `usePlanData` nem `services`. Spec
  `docs/superpowers/specs/2026-12-03-tudo-conectado-design.md` (aprovada pelo Leonardo: "1 - sim"), plano
  `docs/superpowers/plans/2026-12-03-impostos-uma-pergunta.md`.
  - A aba de configuração abre com um campo ("Quanto de imposto você paga sobre cada R$ 100 que vende?", o
    `aliquotaEfetiva` que já vencia os outros) e três jeitos de chegar ao número: pelos números do ano base,
    pela tabela do Simples (LC 123, tabelas da LC 155/2016) e pela aba de IA que já existia.
  - Todo o resto (impostos separados, encargos, valores pagos) continua em "Detalhes", que abre sozinho quando
    o plano usa esses campos. Cada bloco diz para que serve; encargos e valores pagos dizem que não entram em conta.
  - Nenhuma conta existente mudou. Contas novas: `aliquotaPelosNumerosDoAnoBase`, `aliquotaEfetivaDoSimples`.
  - Defeito antigo corrigido: "13.03" num campo de porcentagem virava 1303 (prop `percentual` no `CurrencyInput`).
- **Verificação:** `tsc` limpo, 79 arquivos / 982 testes, `vite build` ok (Node 24), em `f70c3d8`.
  - Vista no navegador (página de conferência, plano falso, sem login) a 1280px e a 500px, em `bee40ff`: conta
    do Simples conferida à mão (Anexo III, 1.281.480,96 → 13,22%), "Usar" preenche o campo, sem rolagem lateral.
  - Tabelas do Simples: escritas de memória; conferidas pela continuidade entre faixas (1ª a 5ª de todos os
    anexos) e por busca na web nos pontos encontrados; o revisor também as deu como conformes.
  - **Não conferido:** `f70c3d8` no navegador; celular real; logado. O commit de correção não foi relido.
- **Revisão:** base em processo separado (`claude -p`, somente leitura): 6 importantes, 1 antigo, 3 detalhes,
  todos corrigidos em `f70c3d8` (Presumido perdia IRPJ/CSLL ao usar a sugestão; ano base incompleto; sugestão
  circular com a linha que o próprio app preenche; CBS; regime vazio; 6ª faixa do Simples).
- **Em aberto:** `isServicos` (aba Cenário) ainda lê o regime de forma estrita. A regra dos 3,6 milhões do
  Simples é um aviso, não uma conta. Nada disso foi confirmado por um contador.
## 2026-12-05 — Três decisões do Leonardo: rotatividade sem meta, dias úteis do Calendário, gasto do ano

- **O quê:** ramo `fix/tres-decisoes`, sobre `main` (`55e2717`). Nível Normal + Sensível (`usePlanData.tsx`).
  Aprovação do Leonardo em 05/12 ("ok faz isso") sobre as recomendações explicadas na conversa. Plano
  `docs/superpowers/plans/2026-12-05-tres-decisoes.md`. (Esta entrada fica fora do topo de propósito, para não
  conflitar com a do Claude, escrita no mesmo dia em outro ramo.)
  - **Rotatividade:** meta vazia ou 0 não soma bônus de crescimento (antes somava até 3 pontos). Decisão do
    orquestrador, contada ao Leonardo: o 0 também não conta, porque o plano nasce com 0 gravado
    (`initialGoals`) e não dá para separar do 0 digitado. **Muda número** de plano existente com meta 0.
  - **Dias úteis:** o Plano de Execução do Comercial usa o total do Calendário do ano do plano (252 se der 0).
    O campo do Funil continua valendo para as contas do próprio funil. **Muda** a meta diária em menos de 1%.
  - **Custo da ação:** "Este custo é: compra de um bem / gasto do ano". Gasto entra como custo fixo, sem
    inflação, em um mês só (`mesDoGasto`, padrão janeiro), nos modos % e meta; no modo Manual só as linhas
    `acao-<id>` acompanham as ações. Trocar o tipo move o lançamento; "Tirar do orçamento" desfaz. Ação antiga
    continua como bem.
- **Verificação:** `tsc` limpo, 103 arquivos / 1461 testes, `vite build` ok (Node 24), em `416e12a`.
  - **Não conferido:** telas no navegador (computador e celular); `npm run test:db` (sem Docker).
- **Revisão:** Codex, em processo separado. Base contra o plano: 1 blocker (cenário em Manual ficava com a
  linha do gasto velha e contava em dobro com Investimentos) e 1 should-fix (gasto não entrava em plano sem
  receita). Segurança: 1 P2 (campo de ação com objeto hostil derrubava a carga do plano). Os três corrigidos em
  `416e12a`; releitura de `416e12a` com a lente de segurança: nenhum achado.
- **Em aberto:** a tela do Plano de Ação mostra o nome da ação direto; uma ação gravada com objeto nesse campo
  pode quebrar aquela tela (já era assim antes). Ver as três mudanças no navegador. Commits: `90aea08`,
  `5a42628`, `ef21e96`, `9555e6a`, `5ee1c74`, `416e12a`.

## 2026-12-04 — Cada tela diz de onde vêm e para onde vão os números (entrega 5 de "tudo conectado")

- **O quê:** ramo `feat/conexoes-explicadas`, feito em paralelo num worktree sobre
  `feat/calendario-economia-ritmo` e depois unido a `feat/lancar-o-mes` (um conflito em `AreaDoPlano.tsx`,
  resolvido à mão). Nível Normal: nenhum arquivo sensível, nenhuma conta mudou. Plano
  `docs/superpowers/plans/2026-12-03-conexoes-explicadas.md`.
  - Faixa `ComoSeConecta` no topo de 9 telas (para que serve, de onde vem, para onde vai, com atalhos, inclusive
    para uma aba específica). Efeito em reais da nota estratégica e do bônus de produtividade no cenário base
    (`efeitosNoCenario.ts`), dizendo quando não vale (modo manual, modo meta).
  - CAPEX do ano base (não lido por conta nenhuma) vai para "Detalhes", que abre sozinho quando há valor.
  - "5. People Analytics" vira "5. Equipe: o que muda no resultado", com a conta do bônus por extenso.
- **O que o código desmentiu (e a tela passou a dizer certo):** Demanda, Funil e Plano de Execução não leem a
  meta, só os canais (a tela avisa quando os canais somam diferente da meta); no Comercial, o Funil regrava as
  novas contratações e substitui o digitado; o bônus não usa absenteísmo; a nota não é "de 0 a 100"; a folha
  das contratações conta só as novas; o Plano de Execução usa os dias úteis do Funil, não os do Calendário.
- **Verificação:** `tsc` limpo, 101 arquivos / 1366 testes, `vite build` ok (Node 24), depois da união.
  **Não conferido:** nenhuma faixa foi vista no navegador; celular.
- **Revisão:** uma, em processo separado: 7 importantes (afirmações falsas nas faixas, várias vindas do plano),
  1 antigo, 2 detalhes; corrigidos em `d9b2889`, que não foi relido. O revisor confirmou que o bônus
  refatorado dá o mesmo resultado e que o efeito em reais bate com o cenário.
- **Em aberto, para o Leonardo decidir:** (1) meta de turnover em branco vale 0% e soma até 3 pontos de
  crescimento (turnover 10% → +3 pontos, +R$ 36.000 sobre R$ 1,2 mi) sem ninguém ter definido meta: a conta
  ficou como está, a tela avisa; (2) ligar o Plano de Execução aos dias úteis do Calendário muda números.

## 2026-12-04 — Lançar o mês em um lugar só, com revisão do resto do ano (entrega 3 de "tudo conectado")

- **O quê:** ramo `feat/lancar-o-mes`, sobre `feat/calendario-economia-ritmo`. Nível Estrutural + Sensível
  (`usePlanData.tsx`: `updateTracking2026` e `generateMonthlyAnalysis`). Plano
  `docs/superpowers/plans/2026-12-03-lancar-o-mes.md`.
  - O Comparativo DRE abre na aba **"Lançar o mês"**: um mês por vez, orçado ao lado do realizado, pelo resumo
    (3 números) ou linha por linha, com Tab descendo. A tabela do ano continua inteira na aba "Ver o ano".
  - **Uma leitura só do realizado** (`realizadoDoMes`) no DRE, no Acompanhamento, no Forecast e no que vai para
    a IA. Campo vazio grava `null`; zero sozinho não é lançamento; sem total simples, vale a soma das linhas.
  - Cartão **"Rever o resto do ano"**: com a receita lançada mais de 10% fora do orçado, sugere os meses
    restantes pelo ritmo (fator limitado a 0,5–1,5). Só grava por clique, e só a receita (o Forecast já faz os
    custos acompanharem). É uma conta, não previsão da IA; a IA entra com a análise em texto.
- **Números que mudam na aba "Ver o ano"** (EBITDA de janeiro, antes → depois; todos viraram testes). Decisão do
  agente orquestrador, avisada ao Leonardo, que não respondeu:

  | Caso | Antes | Depois |
  |---|---|---|
  | Misto (bruta + impostos + custo total, sem CMV) | 22.000 (imposto em dobro) | 30.000 |
  | Bruta + detalhe, sem impostos | "-" | 50.000 |
  | Bruta diferente da informada | 20.000 | 30.000 |
  | Informada + impostos + CMV | 40.000 | 32.000 |
  | Sem despesas lançadas | "-" | 62.000 |
  | Mês com receita 0 | entrava no acumulado | sai do acumulado |

- **Verificação:** `tsc` limpo, 96 arquivos / 1295 testes, `vite build` ok (Node 24), em `b44e679`. As fotos da
  tabela do ano em 3 planos (Real, Presumido, Simples) não mudaram.
  - Vista no navegador (página de conferência, plano falso, sem login, 1280px), em `bd8dbc4`: janeiro pelo
    resumo (80.000 − 34.000 − 30.000 = 16.000), fevereiro linha por linha (custos 31.900; resultado 25.600),
    sugestão de março a dezembro (100.000 → 82.000), "Aplicar" só em março, e os mesmos 164 mil / 42 mil no
    "Ver o ano" e no Acompanhamento. Nenhuma gravação ao abrir, trocar de mês ou de aba.
  - **Não conferido:** `b44e679` no navegador; largura de celular (a janela não estreitou); logado; a análise
    da IA de verdade.
- **Revisão:** base e segurança em processos separados. Base: 6 importantes, 1 antigo, 3 detalhes; segurança:
  4 médios e 4 baixos, nenhum crítico. Corrigidos em `b44e679`, que não foi relido. Rejeitado: sugerir com
  exatamente 10% (a spec diz "mais de 10%"; o plano foi ajustado).
- **Em aberto:** valor lançado em item personalizado removido do orçamento não entra no total (a tela avisa).
  Limite de chamadas à IA por usuário continua sem existir (dívida anterior).

## 2026-12-03 — Calendário, economia e ritmo diário (entrega 4 de "tudo conectado")

- **O quê:** ramo `feat/calendario-economia-ritmo`, sobre `feat/metas-okrs-acoes` (feito num worktree em
  paralelo; traz dois merges desse ramo). Nível Estrutural + Sensível (`usePlanData.tsx`, `src/services/`,
  chamada a serviço externo). Plano `docs/superpowers/plans/2026-12-03-calendario-economia-ritmo.md`.
  - `calendario.ts`: feriados nacionais (fixos e móveis pela Páscoa), pontos facultativos opcionais, datas do
    comércio e dias úteis por mês conforme os dias de funcionamento. `ritmo.ts`: meta por dia, por hora, vendas e
    leads por dia, por vendedor. `services/bancoCentral.ts`: Selic, IPCA 12 meses, dólar (SGS) e Focus do ano do
    plano (Olinda, `baseCalculo eq 0`), GET sem credenciais, 10 s, resposta validada.
  - Telas "Calendário e economia" e "Ritmo: quanto por dia" (menu, depois de Metas). Bloco opcional
    `planData.calendario` (dias por semana, horas por dia, pontos facultativos, datas do aluno).
  - **Os números do Banco Central não entram no plano:** ficam em `localStorage` (`plan:economia:<ano>`). Abrir
    a tela não grava nada. O "252" do funil e a inflação das Metas só mudam por clique.
- **Verificação:** `tsc` limpo, 92 arquivos / 1218 testes, `vite build` ok (Node 24), em `1483562`.
  - Vista no navegador (página de conferência, plano falso, sem login, 1280px), em `702466c`: os 12 meses de
    2027 conferidos à mão (254 dias úteis com 5 dias por semana), dados reais do Banco Central chegando (Selic
    13,75; IPCA 12m 4,63; Focus IPCA 2027 5,19), ritmo de janeiro (120.000 ÷ 20 = 6.000 por dia; 750 por hora),
    tabela sem rolagem lateral. CORS das duas APIs conferido por `curl` com a origem de produção.
  - **Não conferido:** `1483562` no navegador; celular; logado; feriados estaduais e municipais (são do aluno).
- **Revisão:** base e segurança em processos separados. Base: 7 importantes e 2 detalhes; segurança: 1 médio
  (gravar no plano ao abrir a tela, que regravava o documento inteiro) e 4 baixos. Todos corrigidos em
  `1483562`, que não foi relido.
- **Em aberto:** `metaTaxaConversao` não é usada no ritmo (a tela de Metas não diz de quê para quê é a
  conversão). Sem `connect-src` em CSP: a lista dos dois hosts existe só no código.

## 2026-12-03 — Metas → OKRs por setor → plano de ação (entrega 2 de "tudo conectado")

- **O quê:** ramo `feat/metas-okrs-acoes`, sobre `feat/importar-levantamento`. Nível Estrutural + Sensível
  (`usePlanData.tsx`, `types.ts`). Spec `docs/superpowers/specs/2026-12-03-tudo-conectado-design.md` (aprovada
  pelo Leonardo), plano `docs/superpowers/plans/2026-12-03-metas-okrs-plano-de-acao.md`.
  - **Metas:** a margem é mostrada (lucro ÷ receita, com a do ano base ao lado) em vez de perguntada; o campo
    antigo fica em "Detalhes". A conferência das metas comerciais diz a conta por extenso: clientes ativos do
    fim do ano base + clientes novos acumulados, × ticket mensal, contra a meta de faturamento.
  - **OKRs:** "Montar a partir das metas" cria um objetivo por setor (Comercial, Marketing, Pessoas, Financeiro,
    Operação) com resultados puxados das metas e da descida da meta. OKR ganha setor e responsável. Mesclar
    nunca remove nem duplica. **A geração por IA passou a acrescentar** OKRs e KPIs (antes trocava tudo).
  - **Plano de ação:** ação nasce de um resultado-chave e aponta para ele; ação com custo pode ser levada para
    `investment2026.investimentos` por clique. Campos novos, todos opcionais: `OKR.setor/responsavel/origem`,
    `KeyResult.origemDaMeta`, `ActionPlanItem.okrId/keyResultId/investimentoId`.
  - Na carga, OKR e resultado-chave sem `id` (os da IA antiga) ganham um.
- **Decisões sem confirmação do Leonardo (perguntadas):** `metaTicketMedio` lido como valor por cliente por mês;
  `metaNumClientes` lido como clientes novos por mês (é a leitura do resto do app); o custo da ação entra como
  compra de bem (amortizada), o que é errado para campanha ou treinamento: falta a opção "gasto do ano".
- **Verificação:** `tsc` limpo, 87 arquivos / 1128 testes, `vite build` ok (Node 24), em `0825aba`.
  - Vistas no navegador depois (página de conferência, plano falso, sem login, 1280px), em `0825aba`: Metas
    (margem 240.000 ÷ 1.572.000 = 15,3%; conferência 91 clientes + 3 por mês × R$ 1.100 = R$ 1.458.600,
    conferida à mão), "Montar a partir das metas" criando os objetivos por setor, e a ação nascida do
    resultado aparecendo no Plano de Ação com o objetivo. Dois defeitos achados e corrigidos em seguida:
    rotatividade com o "atual" vazio marcava 100%, e o cartão estreito cortava os valores (4 colunas → 2).
  **Não conferido:** a correção visual no navegador; celular; logado; `npm run test:db` (sem Docker).
- **Revisão:** base e segurança em processos separados (`claude -p`, somente leitura). Base: 6 importantes, 1
  antigo, 3 detalhes; segurança: 6 baixos e 2 observações. Todos corrigidos em `0825aba`, que não foi relido.
- **Em aberto:** a importação do diagnóstico (DPE) ainda substitui o plano de ação inteiro e solta as ligações
  com OKRs e investimentos. A conferência das metas comerciais não desconta clientes perdidos.

## 2026-12-03 — Importar o levantamento: o arquivo .xlsx inteiro, sem colar nada

- **O quê:** ramo `feat/importar-levantamento`, sobre `docs/roteiro-conexoes` (que está sobre
  `feat/coleta-ano-inteiro-na-tela`). Nível Estrutural + Sensível (`usePlanData.tsx`). Pedido do Leonardo: "o
  arquivo de importação tem que poder ser ele inteiro, não colar nada. E preciso garantir que isso vai tá
  certo." Plano `docs/superpowers/plans/2026-12-03-importar-levantamento.md`.
  - A planilha enviada aos alunos em 2026-12-04 é `public/modelos/PLAN-levantamento-2026.xlsx`, gerada por
    `scripts/levantamento/gerar_modelo.py`. **O formato está congelado**: cada linha de dado tem uma chave fixa
    na coluna Z (oculta), as abas são protegidas, e `Z1` traz `PLAN-LEVANTAMENTO v1;anoBase=2026`. Mudar o
    gerador exige versão nova (`v2`) e manter a leitura da `v1`.
  - `src/utils/levantamento/`: leitor de .xlsx sem biblioteca (`lerXlsx`), leitura por chave (`interpretar`),
    números que vieram como texto (`lerNumeroDeTexto`), e o que vai para o plano (`paraOPlano`). Tela
    `ImportarLevantamento` (menu, Coleta e trilha) com prévia; nada grava antes do "Confirmar".
  - Regras: em branco não apaga; preenchido substitui e a prévia mostra antes → depois; listas somam por nome;
    tudo o que foi lido fica em `planData.levantamento`, inclusive o que ainda não tem tela.
  - Decisões tomadas sem o Leonardo (avisado): os canais da aba 4 ficam só guardados (são histórico; como
    plano, dobravam a receita na ponte da meta); no Lucro Presumido a alíquota do arquivo não é gravada (zeraria
    IRPJ/CSLL); empréstimos em aberto viram dívida, não empréstimo novo; planilha de outro ano base é recusada.
- **Verificação:** `tsc` limpo, 83 arquivos / 1058 testes, `vite build` ok (Node 24), em `c9e07ca`.
  - **Gabarito:** o gerador, em modo `--exemplo`, preenche todas as células e escreve um JSON com o que pôs em
    cada chave; os testes exigem que a leitura bata com ele, coluna a coluna, no arquivo gerado e no mesmo
    arquivo regravado pelo Excel (textos em `sharedStrings`).
  - Vista no navegador (página de conferência, plano falso, sem login, 1280px), em `13a88c5`, com uma planilha
    preenchida como um aluno faria: totais conferidos à mão (receita 1.300.140,00; impostos 103.452,00), aviso
    de valor fora da curva (21,50 entre meses de 24 mil) e de número em texto ("4.500,00"), e o "Confirmar"
    entregando o aluguel certo mês a mês.
  - No Excel (por AppleScript): o teste de números da aba "Como preencher" responde certo nos três casos.
  - **Não conferido:** os commits de correção no navegador; celular; logado, com gravação real (a tela de
    sucesso agora espera o salvamento: se o salvamento automático não disparar, ela fica em "Gravando…");
    Google Planilhas, Numbers e LibreOffice; a proteção das abas contra digitação manual nos totais.
- **Revisão:** base e segurança em processos separados (`claude -p`, somente leitura). Base: 10 importantes + 2
  fora do limite; segurança: 2 médios (descompressão e tamanho sem teto) e 6 baixos. Corrigidos em `9a2ab1a` e
  `c9e07ca`, que não foram relidos. Não feito: produtos e investimentos renomeados casam só por nome (as linhas
  de lista compartilham a chave); texto do arquivo continua indo aos prompts da IA como o digitado iria.
- **Em aberto:** plano antigo sem registro de estimativa e com 12 meses iguais numa linha é tratado como
  estimativa (regra antiga de `camposEstimados`): importar só parte do ano esvazia os outros meses dessa linha.
  A grade "Investimentos feitos no ano" saiu com a chave `lista/none` (funciona; não mudar na `v1`). No aviso de
  número lido errado da planilha, o valor aparece como "001".

## 2026-12-03 — Coleta e Cenários: ano inteiro na tela, Tab entre os meses e explicação das linhas

- **O quê:** ramo `feat/coleta-ano-inteiro-na-tela`, sobre `feat/forecast`. Nível Normal (só tela; não toca
  `usePlanData` nem `services`). Pedido do Leonardo: "tem que aparecer o ano inteiro e não puxar pro lado, e
  tem que dar pra passar para o próximo apertando tab", com explicação do que é cada linha.
  - Tabela da Coleta, dos Cenários e das abas Comercial/Pessoas/Marketing: sem a coluna "Instruções" (a dica
    vai sob o rótulo), meses em 3 letras, sem rolagem lateral a partir de 1280px de janela.
  - Valor fora do foco sem centavos a partir de mil; a partir de 1 milhão vira "1,23 mi" só quando a tabela
    não rola e a caixa tem menos de 1150px. Em foco, o valor completo. Nenhuma conta nem dado gravado mudou.
  - `CurrencyInput` com a prop opcional `modoPlanilha`: seleciona ao focar, Enter desce uma linha, e o blur só
    grava se houve digitação. Sem a prop, igual a antes.
  - Bloco "O que é cada coisa?" e dicas novas por linha (`dicasFinanceiras.ts`).
- **Verificação (em `daa94ee`):** `tsc` limpo · 78 arquivos / 928 testes · `vite build` ok (Node 24).
  **Vista no navegador** (página de conferência com plano falso, sem login, em `eaf3ba1`/`f1fd124`): a 1280px e
  1920px o ano cabe; Tab (dez → jan da linha seguinte), Shift+Tab e Enter funcionam. Não conferido: celular
  real, as abas Comercial/Pessoas/Marketing, a tabela de Cenários, e o commit `daa94ee`.
- **Revisão:** `/code-review high` em processo novo: 3 importantes, 3 antigos, 4 menores. Corrigidos em `daa94ee`
  (9 itens, incluindo dois antigos: blur que gravava 0 e "Distribuir → Baseado em" que apagava a linha).
  **Esse commit não foi relido.**
- **Rejeitado:** devolver nome/descrição/remover da linha personalizada à ordem do Tab: o pedido do dono é o Tab
  ir de mês em mês; a linha nova recebe o foco no nome ao ser criada.
- **Em aberto:** o aviso "meses sem receita" reaparece depois do "Sim" (antigo). Total abaixo de mil mostra
  "49,9" em vez de "49,90". A página de conferência está fora do repo, em
  `../PLANEJAMENTO-ESTRATEGICO-PLAN26-MATERIAIS/pagina-de-conferencia/`.

## 2026-12-03 — Orçamento pela meta, entrega 3: Forecast

- **O quê:** ramo `feat/forecast`, empilhado sobre `feat/orcamento-pela-meta-2`. Plano
  `docs/superpowers/plans/2026-12-03-orcamento-pela-meta-entrega-3.md`; construído por subagente implementador.
  - **Tela "Forecast"** no menu (Execução, depois de "Acompanhamento Mensal"): resumo contra a meta, três
    leituras lado a lado (pelo orçamento, pelo revisado, no ritmo atual) e "rever o resto do ano".
  - **Conta** em `src/utils/calculos/forecast.ts`. Ritmo = orçamento dos meses que faltam × (realizado ÷ orçado
    nos meses lançados). Mês pulado entra pelo orçamento e a tela avisa. Mês com receita, custos e despesas
    zerados conta como não lançado (o blur do campo grava 0).
  - **Orçamento revisado** em `planData.orcamentoRevisado` (campo novo, opcional), com `updateOrcamentoRevisado`.
    Rever só a receita faz os custos variáveis acompanharem na proporção. Não é copiado para o plano do ano seguinte.
  - **Comparativo DRE:** a receita informada no Acompanhamento passa a aparecer como bruta (era lida como
    líquida). O primeiro cartão virou "Receita Bruta Acumulada". Margem, resultado e lucro não mudam.
- **Verificação (em `3fa02b4`):** `tsc --noEmit` limpo · 74 arquivos / 903 testes · `vite build` ok (Node 24).
  `npm run test:db` não rodado (sem Docker; o diff não toca `supabase/`). **Nenhuma tela vista no navegador.**
- **Revisão:** geral (`/code-review high`) e de segurança contra `docs/SECURITY.md`, em processos novos.
  Geral: 7 importantes + 2 menores; segurança: 1 médio + 2 baixos, nenhum bloqueio. Corrigidos em `3fa02b4`
  (10 itens). **Esse commit não foi relido por um revisor.**
- **Rejeitado:** validar o campo novo também no servidor: é a arquitetura do plano inteiro em jsonb, fora deste
  diff; o valor é saneado na carga e na leitura.
- **Em aberto:**
  - `receitaBruta` diferente de `receitaRealizada` sem impostos lançados: a margem do DRE segue saindo da
    `receitaRealizada`, que não aparece mais em linha nenhuma. Raro; mantido para não mudar a margem.
  - Lançamento misto (bruta + impostos + `custosRealizados`, sem CMV): o DRE conta os impostos duas vezes na
    margem (já era assim); o Forecast não. Os dois podem divergir nesse caso.
  - O Acompanhamento Mensal continua lendo só os três campos simples; quem lança pelo detalhe do DRE vê o
    detalhe no Forecast e no DRE, não no Acompanhamento.
  - Decisões do agente, a confirmar com o Leonardo: regra do ritmo; mês pulado pelo orçamento; cartão do DRE
    em receita bruta; custos acompanham a receita revisada.

## 2026-12-03 — Orçamento pela meta, entrega 2: marketing no custo, a descida e as novas boas-vindas

- **O quê:** ramo `feat/orcamento-pela-meta-2`, empilhado sobre `feat/orcamento-pela-meta`. Plano
  `docs/superpowers/plans/2026-12-03-orcamento-pela-meta-entrega-2.md`; construído por subagente implementador.
  - **Marketing no custo:** em cenário no modo meta, a soma da verba dos canais (tratada como anual) vira o
    `marketingFixo` do orçamento, no lugar de ano base + inflação. Verba menor que o marketing do ano base
    corrigido mostra aviso. Modo % e manual não mudam.
  - **Descida** (`src/components/orcamento/DescidaDaMeta.tsx`): necessário, planejado e falta de receita de
    clientes novos, vendas, leads, verba e vendedores. Ticket por venda = o do funil (receita esperada dos canais ÷
    vendas planejadas).
  - **Ponte:** "Clientes novos" passa a usar a receita esperada dos canais; sem canais, os Drivers. A linha diz
    a origem. "Fecha?" sem nenhum número na Coleta diz que faltam os custos.
  - **Boas-vindas** (`OnboardingWizard.tsx`): empresa, meta do ano (faturar e sobrar) e o caminho. Gravam a meta
    em 12 partes iguais e ligam o modo meta no Conservador. Não gravam mais receita/12 nem custos 60/40. Em plano
    que já tem meta ou Conservador manual, não sobrescrevem. `src/utils/lerValorDigitado.ts` lê o número digitado
    e a tela mostra o valor entendido.
  - Saiu `marcarEstimativaInicial` (ficou sem chamador). O aviso de estimativa segue para planos antigos.
- **Por quê:** spec do orçamento pela meta, seções 1c, 1d e 3; o Leonardo achou as boas-vindas "meio vazias".
- **Verificação** (em `e044dda`, Node 24): typecheck ok; `npm test`: 72 arquivos, 839/839; `vite build` ok.
- **Revisão:** Estrutural + Sensível, base e segurança no Claude em processo novo (`claude -p`).
  - Base: 9 achados. Segurança: 1 médio (boas-vindas reabertas em plano existente sobrescreviam meta e cenário
    manual) e 3 baixos. Todos tratados em `e044dda`, que não foi relido.
  - O mais sério da base: a descida usava o ticket dos Drivers, que é por cliente ao mês, como ticket por venda.
- **Em aberto:**
  - Não foi visto no navegador nem em celular. `test:db` não rodou aqui.
  - **Decisões que o Leonardo ainda não confirmou:** verba dos canais é anual (o rótulo da tela não diz); a
    verba substitui o marketing histórico em vez de somar; "Clientes novos" pela receita esperada dos canais.
  - A meta das boas-vindas nasce em 12 partes iguais; a pessoa redistribui depois de lançar o ano base.
  - As boas-vindas só fecham; não levam à Coleta (não recebem a troca de tela; `App.tsx` não foi tocado).
  - Entrega 3 (Forecast) não começou.
- **Commits:** `1ca2162` (plano), `e7db049`, `a8bb728`, `a5c661f` (entrega), `e044dda` (revisão).

## 2026-12-03 — Orçamento pela meta, entrega 1: a meta manda na receita, com a ponte e o "Fecha?"

- **O quê:** ramo `feat/orcamento-pela-meta`, empilhado sobre `feat/trilha-guiada`. Spec
  `docs/superpowers/specs/2026-12-03-orcamento-pela-meta-design.md` (aprovada pelo Leonardo, "ok"), plano
  `docs/superpowers/plans/2026-12-03-orcamento-pela-meta-entrega-1.md`; construído por subagente implementador.
  - **Contas** (`src/utils/calculos/orcamentoPelaMeta.ts`): repartir a meta pelos meses no desenho do ano base;
    projeção em que a receita é a meta (variáveis na proporção do ano base, fixos como já eram); a ponte (mercado,
    preço, clientes novos, clientes perdidos, produtividade, "falta explicar"); o fechamento contra a meta de lucro.
  - **Conta central** (`src/hooks/usePlanData.tsx`): terceiro modo de projeção, `'meta'`, por cenário. Sem meta
    definida, o cenário segue no percentual. Carga e recálculo passam a usar a mesma função. O cenário base
    passa a ser salvo (`planData.cenarioBase`); antes voltava a Conservador a cada abertura.
  - **Tela** (`src/components/orcamento/`, `ScenarioPlanning.tsx`): "Partir da meta" no seletor, cartão da ponte
    (com o reajuste médio e o "Distribuir pelos meses") e cartão "Fecha?" (lucro líquido da DRE do cenário).
  - **Trilha:** a etapa Orçamento também fica feita com modo meta e a meta explicada (ou com sobra).
- **Por quê:** decisão do Leonardo em 2026-12-03: o orçamento parte da meta e considera as áreas. Antes a meta
  não entrava na conta, e Comercial, Marketing e Preço não mudavam o orçamento.
- **Verificação** (em `d9c8534`, Node 24): typecheck ok; `npm test`: 70 arquivos, 762/762; `vite build` ok.
  Nenhum teste anterior ao ramo mudou de valor esperado; há um teste que fixa as projeções de um plano em modo %.
- **Revisão:** Estrutural + Sensível, base e segurança no Claude em processo novo (`claude -p`; Codex recusado
  pela trava da sessão).
  - Base: 10 achados. Segurança: nenhum alto ou médio, 4 baixos e 2 pré-existentes; confirmou por leitura que
    plano antigo não muda de número nem regrava ao abrir.
  - Corrigidos em `d9c8534`: receita da meta que ficava depois de sair do modo meta (só no recálculo, ver abaixo);
    "Distribuir" que não funcionava no primeiro clique e sobrescrevia metas mensais sem avisar; selo de
    crescimento e funil de marketing usando o percentual escondido; ponte sem sentido para empresa sem histórico;
    cenário base não voltava no "apagar tudo"; clientes perdidos em zero contando como dado; reajuste 0 que
    sumia; sobra na trilha; `Infinity`, limites de valor e mês de meta negativo; listas malformadas no código novo.
  - Rejeitado, com motivo: aplicar a correção da receita velha também na abertura do plano. Mudaria números de
    um plano antigo só de abrir. Ela some na primeira edição que recalcula.
  - Não tratado (pré-existente): "Recalcular Todos" sobrescreve cenário em modo manual; lista de custos que não é
    lista derruba a carga; `scenariosInputMode: null` quebra a tela de cenários.
  - `d9c8534` não foi relido.
- **Em aberto:**
  - Não foi visto no navegador, nem em celular. `npm run test:db` não rodou aqui (sem Docker).
  - A linha "Clientes novos" usa os Drivers (leads × conversão × ticket) e a de "Clientes perdidos" usa a média
    de clientes ativos com os meses zerados contando, como o resumo do ano base. Falta o Leonardo validar as duas
    contas com um caso real.
  - Entregas 2 (áreas chegam ao custo, descida a partir da meta, novas boas-vindas) e 3 (Forecast) não começaram.
- **Commits:** `4d3e582`, `df3e2be` (spec e plano), `71d1534`, `be8fdd6`, `9078a6a` (entrega), `d9c8534` (revisão).

## 2026-12-03 — Trilha guiada: quantas etapas o aluno fez e qual é a próxima

- **O quê:** ramo `feat/trilha-guiada`, empilhado sobre `feat/boas-vindas-sem-numero-inventado`.
  Spec `docs/superpowers/specs/2026-12-03-trilha-guiada-design.md`, plano
  `docs/superpowers/plans/2026-12-03-trilha-guiada.md`; construído por um subagente implementador.
  - **Conta** (`src/utils/trilha.ts`, pura): oito etapas na ordem do Guia de Uso, cada uma em branco, começada ou
    feita, calculadas do plano como ele é salvo. Nada novo é gravado; vale para os planos que já existem.
  - **Cartão no Dashboard** (`src/components/shared/CartaoDaTrilha.tsx`): "N de 8 etapas feitas", o próximo passo
    com o que falta, "Continuar", a lista das etapas e, com as oito feitas, plano financeiro, resumo e relatório.
  - **Menu:** marca de feita ou começada nos oito itens e a contagem no alto. Nenhum item saiu nem mudou de lugar.
  - **Guia de Uso:** a "Ordem Recomendada" usa a mesma lista. Trocar de tela volta a rolagem para o topo.
- **Por quê:** pedido do Leonardo, garantir o preenchimento. O aluno saía das boas-vindas para um menu de 25 itens
  sem saber por onde começar nem o que faltava.
- **Decisões:** a trilha não trava nada. "Feita" é dado da pessoa, não clique nem valor de fábrica. Números do ano
  só fica feita sem estimativa. Orçamento só fica feita com os números do ano prontos e um sinal de que a pessoa
  mexeu (modo manual, ou gatilhos/ações escritos em algum cenário): crescimento e projeção são gravados e
  calculados sozinhos e não provam nada. Planejamento Financeiro é todo calculado e virou destino do fim.
- **Verificação** (em `18644cd`, Node 24 via `npx -p node@24`): typecheck ok; `npm test`: 65 arquivos, 674/674;
  `vite build` ok. Não toca em caminho sensível.
- **Revisão:** Estrutural, base no Claude em processo novo (`claude -p`; Codex recusado pela trava da sessão).
  9 achados, todos tratados em `18644cd` pelo implementador: Orçamento feita/começada sozinha (regra trocada);
  Comercial, Metas e Análise ignoravam funil, drivers e o que o diagnóstico importa; texto do que falta nos números
  estimados; rótulo com marcador cru exportado; nomes diferentes dos do menu; rolagem; leitor de tela. O do plano
  do ano seguinte ficou registrado em teste, sem mudar a regra. `18644cd` não foi relido.
- **Em aberto:**
  - Não foi visto no navegador (sem Docker não há app local com login), nem em 390px.
  - Plano do ano seguinte nasce com 3 etapas feitas (empresa, impostos e SWOT são copiados). Falta o Leonardo
    dizer se cadastro copiado conta.
  - Receita fixa de verdade em plano antigo prende "Números" em começada até o "Já conferi"; o admin, no plano
    do cliente, não tem esse botão.
  - A regra da etapa de Orçamento é provisória: o Leonardo pediu o orçamento refeito por áreas (mercado, preço,
    comercial, marketing, pessoas) e um lugar para forecast. Ainda sem spec.
  - O teste novo do `HelpGuide` foi escrito depois do código e não foi visto falhar.
- **Commits:** `72e3eb5`, `38b9383` (spec e plano), `1f19716`, `801ced7`, `07e2b8d` (entrega), `18644cd` (revisão).

## 2026-12-03 — As boas-vindas marcam o que é estimativa

- **O quê:** ramo `feat/boas-vindas-sem-numero-inventado`, empilhado sobre `feat/importacao-planilha-com-previa`
  (os dois mexem na importação e na Coleta; este entra depois daquele).
  - **Registro** (`src/utils/estimativaInicial.ts`, `planData.estimativaInicial`): quais linhas da Coleta ainda
    são conta do sistema. As boas-vindas marcam Receita Bruta e, se houve margem, CMV e Despesas Operacionais.
  - **Aviso** (`src/components/shared/AvisoDeEstimativa.tsx`): faixa em todas as telas do plano, com "Preencher
    os números reais" e "Já conferi, esses são os meus números". Sai na impressão; o relatório leva a nota na capa.
    Na Coleta, a dica da linha vira "Estimativa: troque pelo real".
  - **A marca sai, linha a linha**, quando a pessoa digita outro valor, importa a planilha ou importa o
    diagnóstico (só Receita e Impostos, que ele traz como dado). Passar o foco pela célula não conta.
  - **Plano anterior ao registro:** sem o campo, a tela reconhece o desenho (receita igual nos 12 meses; CMV e
    Despesas Operacionais iguais e em 60/40) e mostra o mesmo aviso. Nada é gravado ao abrir.
  - No plano de um cliente aberto pelo admin, o aviso aparece sem o botão "Já conferi".
- **Por quê:** pedido do Leonardo. As boas-vindas dividiam o faturamento por 12 e gravavam 60% do custo em CMV e
  40% em Despesas Operacionais; a Coleta parecia preenchida e o dashboard, os cenários e o relatório saíam em
  cima de chute, com cara de dado da empresa.
- **Verificação** (em `d434435`, Node 24 via `npx -p node@24`): typecheck ok; `npm test`: 61 arquivos, 614/614;
  `vite build` ok.
- **Revisão:** Sensível (`usePlanData.tsx`), no Claude em processo novo (`claude -p`); o Codex segue recusado pela
  trava de permissão da sessão.
  - Base: 8 achados. Corrigidos em `314c978`: digitar o real não desmarcava, aviso fora da impressão, diagnóstico
    desmarcando o que ele mesmo estima, texto fixo, admin confirmando pelo cliente, linha zerada marcada, JSDoc
    fora do lugar, e os planos antigos (viraram a detecção pelo desenho).
  - Segurança: nenhuma falha explorável; o achado do admin foi corrigido junto.
  - Releitura de `314c978` (prompt de segurança): 1 achado alto e 5 menores, corrigidos em `d434435`, que não foi
    relido. O alto: o campo de valor regrava ao perder o foco, e só de passar pela célula a marca sumia.
  - Rejeitado: impedir que o admin desmarque ao editar uma linha no plano do cliente. Editar pelo admin já vale
    como edição em tudo o mais; só a declaração "esses são os meus números" fica com o dono.
- **Em aberto:**
  - Nada disso foi visto no navegador: sem Docker não há app local com login. Falta conferir a faixa em celular e
    desktop e o PDF do relatório.
  - `npm run test:db` não rodou (sem Docker). A entrega não toca em `supabase/`.
  - Empresa de receita fixa de verdade, em plano antigo, vê o aviso até clicar em "Já conferi". No plano do
    cliente o admin não tem esse botão.
  - Quantos planos de produção caem na detecção não foi medido.
  - Os prompts da IA e as exportações não sabem que os números são estimados.
  - As boas-vindas continuam gravando a estimativa; a mudança é dizer que é estimativa.
- **Commits:** `32155d8` (entrega), `314c978` e `d434435` (achados das revisões).

## 2026-12-03 — Importação da planilha com prévia antes de gravar

- **O quê:** a janela "Colar Dados do Excel" da Coleta de Dados virou "Importar da planilha", em dois passos.
  - **Leitura** (`src/utils/importarPlanilha.ts`, nova e sem efeito colateral): devolve uma prévia com o que entra,
    o que fica de fora e por quê, e o que não veio. Reconhece os nomes do sistema e os da planilha de indicadores
    da GI ("Faturamento Bruto", "Salários + Encargos", "CMV REAL"...) por comparação exata; acha as colunas pelo
    cabeçalho de meses; decide o formato do número (brasileiro ou americano) pela planilha inteira.
  - **Tela** (`src/components/shared/PasteDataModal.tsx`): prévia com "Vai entrar", "Não entram sozinhas" (cada
    linha com os 12 meses pode virar custo fixo, custo variável ou ir para um campo do sistema) e "Não vieram na
    planilha". Avisa quando substitui o que já está preenchido e quando um custo veio negativo. Botões "Baixar
    planilha modelo" (.csv) e "Abrir arquivo .csv".
  - **Gravação** (`src/hooks/usePlanData.tsx`): `importFinancialDataFromTsv` saiu; `importarPlanilhaFinanceira`
    só recebe o que a pessoa confirmou e chama `aplicarNaFolha`. A Coleta mostra "N linhas importadas".
- **Por quê:** pedido do Leonardo, para garantir o preenchimento pelos alunos. A versão anterior gravava direto e
  fechava sem dizer nada. Com a planilha de indicadores dele, Receita, Impostos e Folha não entravam, e a linha
  "% CMV sobre Vendas" gravava a porcentagem por cima do CMV (`label.includes('CMV')`).
- **Verificação** (em `2ce6984`, com Node 24 via `npx -p node@24`, porque o Node 22.14 da máquina não sobe o
  Vitest): typecheck ok; `npm test`: 58 arquivos, 585/585; `vite build` ok. A aba "Dados Mensais" da planilha real
  passou pelo leitor: 9 campos reconhecidos com os totais certos, 36 linhas de fora com motivo, falta só
  Administrativo. Como usuário: a janela foi aberta numa página temporária só com o componente (removida depois),
  com a planilha real, em 1200 px e em 500 px (o mínimo da janela do Chrome), sem rolagem lateral.
- **Revisão:** Sensível (`usePlanData.tsx`). O `codex review` foi recusado pela trava de permissão da sessão; a
  revisão rodou no Claude em processo novo (`claude -p`, `/code-review high` e o prompt de segurança).
  - Base: 10 achados, todos corrigidos em `668c705` (colunas deslocadas sem cabeçalho, custo entre parênteses,
    "CMV (%)", "95,000" americano, linha repetida sem saída, .csv com vírgula, ANSI, linhas calculadas sem saída,
    extras de mesmo nome, coluna de numeração).
  - Segurança: nenhum bloqueador; 4 achados e 1 nota, corrigidos em `668c705` (substituição sem aviso e N
    diferente do gravado, limites de tamanho, `constructor` como mês, valor fora de faixa, destino conferido).
  - Releitura de `668c705`: 10 achados, todos corrigidos em `2ce6984`, que não foi relido (o limite é uma releitura).
  - Os testes dos achados foram escritos junto com a correção, não vistos falhar antes dela.
- **Em aberto:**
  - `npm run test:db` não rodou: a máquina não tem Docker. A entrega não toca em `supabase/`.
  - A janela não foi vista dentro do app com login (precisa do Supabase local, que precisa do Docker), nem num
    celular de 390 px.
  - `npm audit --audit-level=high` falha por alertas em dependências que esta entrega não mexeu
    (`@opentelemetry/core`, `cross-spawn`, `fast-xml-parser`, `glob`).
  - Só a aba Dados Financeiros importa planilha; Comercial, Pessoas, Marketing e Investimentos seguem à mão.
  - Arquivo .xlsx não abre direto: a tela manda copiar e colar.
- **Commits:** `5a7606b` (entrega), `668c705` e `2ce6984` (achados das revisões).

## 2026-11-24 — "Esqueceu a senha?" não manda dois e-mails no clique duplo

- **O quê:** o botão "Esqueceu a senha?" (`src/components/Login.tsx`) fica desativado enquanto o pedido está em
  andamento, como já acontecia com "Entrar". Teste novo em `src/components/Login.test.tsx`.
- **Por quê:** em produção, um usuário pediu a redefinição duas vezes no mesmo segundo (dois `POST /recover` 200
  com `user_recovery_requested`) e, 16 s depois, abriu um link e recebeu 403 "One-time token not found". Cada
  pedido gera um token novo e anula o anterior, então o primeiro e-mail chega com o link já inválido. Antes disso,
  os pedidos dele com um e-mail sem conta respondiam 200 sem enviar nada, o que o Auth faz de propósito.
- **Verificação:** o teste novo falhou sem a correção ("expected 1 times, but got 2 times") e passou com ela.
  `npm test`: 532/532. `npm run build` (typecheck + `vite build`) ok. `npm run test:db`: 107/107, com
  `supabase functions serve` local (sem ele, as 18 de Edge Function dão 503). Como usuário, no app local com
  Mailpit: clique duplo em "Esqueceu a senha?" a 390 px e a 1440 px; cada vez chegou um só e-mail e apareceu a
  mensagem de envio.
- **Revisão:** Codex, Normal + Sensível (`Login.tsx`). Revisão base: nenhum achado. Revisão de segurança: nenhum
  achado. Ela não conferiu a allowlist de redirects, o CAPTCHA nem os limites por IP no painel de produção.
- **Em aberto:** o CI falha no `npm audit --audit-level=high` pelo alerta do `picomatch` (GHSA-fc5q-39xc-vjpf),
  sem relação com esta entrega e ainda sem versão corrigida.
- **Commits:** `1344dd3` (correção e teste).

## 2026-11-17 — Passo 8 enviado e textos novos nos e-mails do Auth

- **O quê:** operação em produção (PLAN26), autorizada pela usuária, sem mudança de código.
  - **Passo 8:** "Defina sua senha" para os 56 clientes importados que só têm login por e-mail e nunca entraram.
    Foram 49 no primeiro envio (lotes de 10, 30 s entre lotes); 7 levaram 429 `over_request_rate_limit` (limite por
    IP do `/recover`) e foram reenviados um a cada 30 s, sem falha. O script oficial `scripts/enviar-criar-senha.mjs`
    não foi usado por faltar credencial de serviço; o envio foi pelo `/recover` público, o mesmo caminho do
    "Esqueceu a senha?".
  - **Modelo Reset password:** corpo trocado, depois do passo 8, por um texto neutro, que serve a quem compra pela
    Hotmart, a quem o admin cria e ao "Esqueceu a senha?". O texto anterior falava da mudança de endereço.
    `docs/VIRADA-SUPABASE.md` traz o texto novo.
  - **Modelo Confirm signup:** deixou de dizer que "um administrador libera o seu acesso"; agora manda entrar no
    site para assinar ou conferir a liberação, que é o que a tela "Seu cadastro foi recebido" oferece.
- **Por quê:** o passo 8 nunca tinha rodado, e um cliente importado não conseguiu entrar. Os dois textos antigos
  não serviam para quem compra pela Hotmart.
- **Como foi aplicado:** `npx --no-install supabase config push --remote=<PLAN26>`, um modelo por vez, a partir de
  um `config.toml` à parte que declara só `[auth.email.template.recovery]` (depois, só
  `[auth.email.template.confirmation]`). A CLI v3 não mexe no que o arquivo não declara, e cada prévia sem `--yes`
  mostrou só o `content` do modelo em questão. Não use o `supabase/config.toml` do repositório
  para isso: ele é o config local e levaria `site_url` e redirects locais para produção.
- **Verificação:** SQL em `auth.users`: 56/56 com `recovery_sent_at` de hoje, nenhum sem envio. Logs do Auth sem
  erro de SMTP. `config push` sem `--yes` depois de aplicar: "Remote Auth config is up to date". Na conta de teste, os e-mails disparados
  logo depois do push (a 1 min e a 2 min) ainda vieram com o texto antigo; o de 11 min depois veio com o texto novo.
  A troca de modelo no Auth hospedado leva alguns minutos para valer: teste de novo antes de concluir que falhou.
- **Revisão:** nenhuma (operação e documentação).
- **Em aberto:**
  - O texto novo do "Confirm signup" foi conferido só pela CLI ("up to date"), não por um e-mail recebido: isso
    exigiria criar uma conta em produção. O primeiro cadastro real vai mostrá-lo.

## 2026-11-13 — Admin vê e muda o prazo de acesso de cada cliente

- **O quê:** no mesmo PR #9 da assinatura.
  - **Banco** (migração `20261113030000_admin_definir_prazo`): `admin_definir_prazo(alvo, dia)` grava o último
    instante do dia escolhido em São Paulo; recusa hoje, passado, vazio e mais de 5 anos à frente (22023), cliente
    que não está liberado (22023) e quem não é admin (42501). Vai para o Registro como "definiu prazo", com antes e
    depois. O dia escolhido zera `mexeu_no_prazo` dos pagamentos anteriores.
  - **Tela:** a aba Clientes mostra "Acesso até dd/mm/aaaa · faltam N dias", "Vencido em dd/mm/aaaa · há N dias"
    ou "Sem prazo". "Alterar prazo" (só para liberado) abre um painel com campo de data, os atalhos +1 ano e
    +30 dias (a partir do prazo se ainda vale, senão de hoje), "Sem prazo" (`admin_tirar_prazo`), Salvar e
    Cancelar. O Registro mostra o prazo como dia de São Paulo, não o instante em UTC.
- **Por quê:** pedido da usuária: ver o tempo de acesso de cada usuário na Administração e poder alterá-lo.
  Escolhas dela: data com atalhos, recusar data passada (cortar o acesso é Bloquear), no mesmo PR #9.
- **Verificação** (em `108f00e`): typecheck ok; `npm test` 56 arquivos, 531/531; `npm run test:db` 11 arquivos,
  107/107 (com `supabase functions serve` local); `vite build` ok; `npm audit --audit-level=high` ok (13 moderate).
  Como usuário (agent-browser, contas falsas locais): painel do prazo, data inválida e estado salvo em 390 px;
  aba Clientes em desktop.
- **Revisão:** Codex, Normal + Sensível.
  - Segurança de `fec1c50`: sem achados.
  - Base de `fec1c50`: P1, o estorno de um pagamento anterior descontava um ano do dia escolhido pelo admin.
    Corrigido em `d42534e` (teste visto falhando antes).
  - Re-revisão de `d42534e`, base e segurança: o mesmo P2, deadlock por ordem inversa de travas
    (`admin_definir_prazo` travava `acessos` e depois `pagamentos_hotmart`; o estorno faz o contrário). Corrigido
    em `108f00e`: trava os pagamentos primeiro. `src/ordem-de-travas.test.ts` confere essa ordem em toda migração
    (visto falhando sem a correção). Sem outra rodada de revisão.
- **Em aberto:**
  - O teste de concorrência real (dois pedidos simultâneos) não existe; a garantia é a checagem estática da ordem.
  - No PostgREST local, o P0002 de cliente inexistente vira 500 sem código (já acontecia em `admin_tirar_prazo`).
  - O estorno sem efeito não aparece no Registro.
  - **Passo humano:** a migração `20261113030000_admin_definir_prazo` entra no `supabase db push` do PR #9.
- **Commits:** `fec1c50`, `d42534e`, `108f00e`.

## 2026-11-13 — Assinatura anual pela Hotmart

- **O quê:** plano `docs/superpowers/plans/2026-11-13-assinatura-hotmart.md` (spec
  `…/specs/2026-11-13-assinatura-hotmart-design.md`), feito por um subagente implementador.
  - **Banco** (migração `20261113020000_assinatura_hotmart`): `acessos.acesso_ate` (prazo; vazio = sem prazo);
    `posso_usar_o_espaco()` passa a respeitar o prazo; `pagamentos_hotmart` guarda só transação, e-mail e evento,
    para idempotência; `aplicar_pagamento_hotmart` libera ou estende por 1 ano (APPROVED/COMPLETE) e desfaz o que
    mexeu no prazo (REFUNDED/CHARGEBACK); `admin_tirar_prazo` para o admin. Tudo vai para o Registro.
  - **Edge Function `hotmart-webhook`** (`verify_jwt = false`): confere o `x-hotmart-hottok` em tempo constante
    antes de ler o corpo; corpo limitado a 100 KB; cria a conta de quem compra sem ter conta e manda o "Defina sua
    senha"; logs só com evento, transação, resultado e um código seguro.
  - **Tela:** cartão da assinatura no login e na tela de pendente, com link para o checkout; tela de acesso
    vencido com renovação; coluna de prazo na aba Clientes. Sem `VITE_HOTMART_CHECKOUT_URL` o cartão não aparece.
  - Os 45 clientes já liberados seguem sem prazo.
- **Por quê:** pedido da usuária: assinatura anual única pela Hotmart, com acesso automático por um ano depois do
  pagamento. O produto, o valor e o link ainda não existem; tudo fica pronto para receber as configurações.
- **Verificação:**
  - em `2c84c3d`: typecheck ok; `npm test` 502/502; `npm run test:db` 10 arquivos, 100/100; `vite build` ok;
    `npm audit --audit-level=high` ok;
  - em `6dc07b6` (depois das correções): typecheck ok; `npm test` 510/510; `npm run test:db` 10 arquivos,
    100/100 (com `supabase functions serve` local, incluindo `tests/db/hotmart-webhook.test.ts`); `vite build` ok;
    audit ok;
  - os testes de regressão das correções foram vistos falhando antes (relato do implementador);
  - como usuário (agent-browser, login falso local): login em 390 px e desktop; pendente e vencido em 390 px;
    Administração em desktop e 390 px.
- **Revisão:** Codex, Estrutural + Sensível.
  - Revisão contra o plano: 1 achado P2, logs com `erro.message` (poderiam levar o e-mail do comprador).
    Corrigido em `0655ada` com `logFalha` (só etapa, evento, transação e código seguro).
  - Revisão de segurança: 1 achado P2, ler 100 KB antes do hottok e sem limite por IP. Corrigido em parte em
    `0655ada`: o hottok e o tamanho declarado são conferidos antes de ler o corpo.
    **Rejeitado:** 429 por IP. A Hotmart é o único remetente legítimo; um limite poderia descartar os reenvios
    dela e perder pagamentos; a invocação é cobrada de qualquer jeito, e um contador no banco deixaria cada pedido
    de atacante mais caro.
  - Re-revisão de segurança de `0655ada`: 3 achados P2.
    - `index.ts` ainda logava `error.message` no envio do e-mail de senha: corrigido em `6dc07b6` (o fluxo loga
      com `logFalha`; um teste falha se `index.ts` tiver `console.*`).
    - E-mail sem limite de tamanho: corrigido em `6dc07b6`, `normalizarEmail` recusa acima de 254 caracteres
      (RFC 5321); vale também para `admin-usuarios`.
    - 429 por IP: rejeitado de novo, pelo mesmo motivo.
- **Em aberto:**
  - As respostas antecipadas (401, 413) não drenam o corpo. Com corpos acima de ~512 KB o gateway pode segurar a
    conexão até um 504 (aprendizado do projeto fluxo de caixa). Não afeta a Hotmart (poucos KB); sondar em produção
    com 1 KB, 512 KB e 2 MB depois do deploy.
  - Telas de pendente e vencido conferidas só em 390 px; o logo branco some no fundo branco da tela de pendente
    (já existia).
  - Registro que faltava: os passos de produção da área admin (migrações e `admin-usuarios`) já foram aplicados.
  - O curinga das prévias no Auth do PLAN26 (ver a entrada da área admin) continua aberto.
  - **Passos humanos, nesta ordem:**
    1. merge em `main`;
    2. `supabase db push` (migração `20261113020000_assinatura_hotmart`);
    3. `supabase functions deploy hotmart-webhook`;
    4. criar o produto (assinatura anual) na Hotmart;
    5. segredos `HOTMART_HOTTOK` e `HOTMART_PRODUTO_ID` no PLAN26;
    6. webhook v2 da Hotmart para `https://aixjmxfkaziqlxnpudkk.supabase.co/functions/v1/hotmart-webhook`;
    7. variáveis `VITE_HOTMART_CHECKOUT_URL` e `VITE_PRECO_ANUAL` na Vercel e novo deploy;
    8. compra de teste e conferência do Registro.
- **Commits:** `6e07839`, `ede4436`, `ce4524a`, `192a90a`, `4a9409f`, `15881f4`, `2c84c3d`, `0655ada`, `6dc07b6`.

## 2026-11-13 — Área de administração (substitui a Gestão de Acessos)

- **O quê:** plano `docs/superpowers/plans/2026-11-13-area-admin.md` (spec `…/specs/2026-11-13-area-admin-design.md`),
  7 tarefas, feitas por um subagente implementador.
  - **Banco:** status `removido`; Registro imutável `registro_admin`; promover e rebaixar admin; o admin lê e edita o
    plano de qualquer cliente por funções `security definer`. As políticas RLS de `planos` não mudaram.
  - **Edge Function `admin-usuarios`:** cria cliente liberado e manda o "Defina sua senha"; reenvia o e-mail.
  - **Tela:** "Administração", com as abas Clientes, Administradores e Registro. O admin abre o plano do cliente com
    uma faixa no topo e sem cache local. O cliente removido vê "Sua conta foi desativada".
- **Por quê:** a usuária pediu para gerenciar tudo sem desenvolvedor. A regra do commit `4399e2c` (o admin só vê o
  próprio espaço) foi substituída por decisão dela; **o Leonardo precisa ser avisado**.
- **Verificação**, com `c9a23bc` como base:
  - `npm run build`: ok (typecheck incluso);
  - `npm test`: 49 arquivos, 443/443;
  - `npm run test:db`: 8 arquivos, 79/79 (com `supabase functions serve admin-usuarios` local);
  - `npm audit --audit-level=high`: ok (13 moderadas, as de antes).
  - Em `f823596`: `vitest related` de `regras.ts`, 40/40; o teste novo foi visto falhando antes.
  - Como usuário (agent-browser, login falso local, com a função servida localmente):
    - desktop 1280 px: adicionar cliente com `" Nova.Cliente@Exemplo.com "` grava `nova.cliente@exemplo.com`, liberado,
      com a mensagem de e-mail enviado;
    - abrir o plano de um cliente removido mostra a faixa e "Voltar"; depois de voltar, o `localStorage` tem só o
      token de login;
    - celular 390 px: Registro legível; Remover pede confirmação, e Reativar devolve o cliente aos Liberados.
- **Revisão:** Codex, Estrutural + Sensível.
  - Revisão contra o plano: 5 achados P2, todos corrigidos em `c9a23bc`:
    - o limite de envios;
    - um e-mail que está em `admins` mas não tem conta responde "já existe (administrador)";
    - advisory lock no agrupamento de "alterou plano" (o teste concorrente já passava antes, porque a trava do upsert
      serializava; o lock fica como defesa explícita);
    - hífens nas prévias;
    - CORS nas respostas de erro.
  - Revisão de segurança: 1 achado P2, o limite de envios. Foi corrigido junto com o mesmo item da revisão do plano,
    com a tabela `envios_de_senha`: 20 envios por hora por admin e 3 reenvios por hora por destinatário, reservados
    antes de chamar o Auth, com resposta 429 e `Retry-After`.
  - Re-revisão de segurança de `c9a23bc`: 1 achado P2. O curinga com hífen aceitava o projeto "plan" de outro time
    da Vercel (`plan-abc-x-gestao-…`). Corrigido em `f823596`: a regra aceita só a URL de deploy com hash, e as prévias
    de branch ficam de fora de propósito.
  - Nenhum achado rejeitado.
- **Em aberto:**
  - **Segurança (produção):** o Auth do PLAN26 tem a mesma ambiguidade na lista de redirecionamento
    (`plan-*-gestao-de-impactos-projects.vercel.app/**`). Um link de senha poderia apontar para a prévia de outro time.
    A correção é trocar por URLs exatas ou tirar o curinga, com `supabase config push`. É passo humano e precisa de
    entrega própria.
  - **Passos humanos, nesta ordem:**
    1. merge em `main`;
    2. `supabase db push` (2 migrações: `20261113000000_area_admin`, `20261113010000_area_admin_limites`);
    3. `supabase functions deploy admin-usuarios`;
    4. deploy na Vercel;
    5. teste do login Google em conta criada pelo admin;
    6. avisar o Leonardo.
- **Commits:** `f5a8b40`, `063a3fb`, `feb587a`, `16f2bbe`, `505e76c`, `cbe09c2`, `5dff45f`, `be6c66a`, `4b03997`, `c9a23bc`,
  `f823596`.

## 2026-11-13 — Migração: NaN e Infinito do plano entram como vazio

- **O quê:** `paraJson` (`scripts/migracao/transformar.mjs`) recebe a lista opcional `naoFinitos`; com ela, NaN e
  ±Infinito viram `null` em vez de impedimento. `transformar` a usa só nos blocos do plano e registra um aviso por
  plano com a contagem e até 3 caminhos. undefined, BigInt e objetos desconhecidos continuam impedindo.
- **Por quê:** o ensaio de leitura do Firestore de produção achou 244 `NaN` em 5 planos (balanço e `currentValue` de
  OKRs), e a migração não gravava nada. O DRE/DFC/Balanço é recalculado ao abrir (`usePlanData`) e o app lê OKR vazio
  como zero, então o cliente vê o mesmo que vê hoje.
- **Decisão no ensaio:** a subcoleção antiga `users/{uid}/planData/main` (19 usuários, versão do app de nov/2025 que o
  app atual não lê) não é importada; o Firebase não é apagado, então dá para importar depois se alguém sentir falta.
- **Verificação** em `d68d2bb`:
  - teste novo visto falhando antes da correção (2 falhas), depois 26/26 nos afetados;
  - `npm test`: 38 arquivos, 340/340; `npm run test:db`: 4 arquivos, 31/31; `npm run build`: ok (typecheck incluso);
  - ensaio real (Firestore de produção só leitura → Supabase local): simulação com 0 impedimentos e 38 avisos;
    `--aplicar` gravou 57 usuários e 45 planos, conferência 57/57/45/1 e "Diferenças (0)"; repetido, reaproveitou os 57.
- **Revisão:** Codex, Normal + Sensível (`scripts/migracao/**`). Base: sem achados. Segurança: sem achados (não rodou
  a suíte no sandbox dele; rodou aqui, acima).
- **Em aberto:** SMTP próprio no PLAN26 antes de congelar o Firebase e trocar o domínio (o SMTP padrão do Supabase só
  envia para membros da organização).
- **Commits:** `d68d2bb`.

## 2026-11-12 — Migração do Firebase para o Supabase (código e roteiro; a virada ainda não aconteceu)

- **O quê:** plano `docs/superpowers/plans/2026-11-12-migracao-supabase.md` (spec
  `…/specs/2026-11-12-migracao-supabase-design.md`), 8 tarefas, tudo contra o Supabase local.
  - **Banco** (`supabase/migrations/20261112000000_plan.sql`): `admins`, `acessos` (com `email_verificado`, que a spec
    não tinha, para a Gestão de Acessos), `planos(user_id, ano, dados jsonb)` com teto de 1 MiB (o limite do
    Firestore); `sou_admin()`, `posso_usar_o_espaco()` e `definir_status_de_acesso()` em `security definer` com
    `search_path` fixo; gatilhos em `auth.users`; RLS igual às regras de hoje (admin só no próprio espaço; anos de 2026
    ao ano UTC + 1; sem delete).
  - **App:** `src/services/supabase.ts` (cliente, adaptador do usuário, `telaDeEntrada`); `authService` com os mesmos
    nomes; Google por redirecionamento; tela "Defina sua senha"; confirmação de e-mail com "Reenviar". `planos.ts` e
    `acesso.ts` sobre o Supabase. Sai o SDK `firebase` e os emuladores. `ANO_DO_PLANO_LEGADO` fica só para as chaves
    do modo offline.
  - **Local e CI:** CLI do Supabase como devDependency (`supabase` 3.1.0; o do Homebrew estava com a assinatura
    inválida e não reinstala no macOS 27). `npm run test:db` no lugar de `test:rules`; CI com `npx supabase start`;
    app local com `db:local` → `db:local:semear` → `dev:local` (modo `banco-local`).
  - **Migração:** `scripts/migracao/` (transformação pura, leitura do Firebase, gravação com trava contra sobrescrever
    plano editado, conferência), `scripts/migrar-firebase-para-supabase.mjs` (simula por padrão; produção só com
    `--confirmo=<ref>`), `scripts/enviar-criar-senha.mjs`, `scripts/regras-do-firebase.mjs` (salvar, congelar,
    restaurar) e `firestore.congelado.rules`.
  - **Roteiro:** `docs/VIRADA-SUPABASE.md`, com os passos humanos marcados.
- **Por quê:** o usuário vai deixar o Firebase e a conta antiga da Vercel ("migre tudo para o supabase").
- **Verificação** em `34f7669` (código igual a `de85007`):
  - `npm run typecheck`: sem erros;
  - `npm test`: 38 arquivos, 338/338;
  - `npm run test:db`: 4 arquivos, 28/28 (inclui um migrado que recebe o e-mail no Mailpit, define a senha e lê o plano);
  - `npm run build`: ok, em 1.86s;
  - `npm audit --audit-level=high`: passa, com 13 moderadas (do `firebase-tools`).
- **Navegador** (subagente, `agent-browser`, 390 px e desktop): login, cadastro com confirmação, liberação pelo admin,
  salvar e recarregar, "esqueci a senha". Achou um bug na senha repetida, corrigido com teste.
- **Revisão:** Codex, Estrutural + Sensível.
  - **Plano:** P1 a volta atrás prometia "sem perda" depois de o app novo já aceitar gravações, corrigido (`de85007` e,
    na re-revisão, `34f7669`: o limite passou a ser antes do deploy de produção; a spec foi ajustada em `48e8538`). P2
    reenvio da confirmação sem `emailRedirectTo`, corrigido com teste. P2 conferência contava acessos pelo Firebase, e
    não pelas linhas reais, corrigido com teste.
  - **Segurança:** P2 `dados` sem limite de tamanho, corrigido com check constraint e teste. P2 e-mails no terminal da
    importação, **rejeitado**: a spec decidiu que o relatório fica só no terminal do usuário, e o script não roda no CI.
  - **Re-revisão** (`de85007`, as duas lentes): o mesmo P1 com o limite no passo 6, corrigido em `34f7669` sem nova
    rodada.
- **Em aberto:**
  - ~~a importação repetida devolve o status de acesso do Firebase~~: resolvido em `4fc19c7` (abaixo);
  - Google ligando à conta migrada só se testa na prévia (passo 1.6 do roteiro);
  - `.claude/settings.json` e `.codex/rules/project.rules` ainda liberam `test:rules`; trocar por `test:db` (humano);
  - a virada inteira (PLAN26, painel, Vercel, DNS, importação, e-mails, congelar regras) espera o "sim" do usuário;
  - na verificação no navegador, o subagente fechou com `agent-browser close --all` uma sessão de outro projeto.
- **Commits:** `bf9d895`, `d867e51`, `af45f89`, `a217ccd`, `903ecf1`, `96d9b4f`, `21c4135`, `c5556a6`, `889c937`,
  `3b7865d`, `de85007`, `48e8538`, `34f7669`.
- **Trava na reimportação** (pedido do usuário antes do merge, `4fc19c7`): `acessos.alterado_no_app_em`, preenchida por
  `definir_status_de_acesso`; a importação só grava acesso com ela vazia (filtro na própria gravação) e lista os
  recusados em "Acessos não sobrescritos". Quem se cadastrou no app novo e ninguém decidiu recebe o status do Firebase.
  O roteiro deixa de proibir reimportar depois do passo 5. Migração editada no lugar, porque ainda não foi aplicada ao PLAN26.
  - Testes: 3 novos em `tests/db/migracao.test.ts`, vistos falhando antes da correção. `npm run test:db` 31/31,
    `npm test` 338/338, typecheck sem erros.
  - Revisão (Codex, base e segurança, só o commit): nenhum defeito na trava. P2 e-mails no terminal da reimportação,
    **rejeitado** de novo pelo mesmo motivo da primeira rodada.

## 2026-11-11 — Layout no celular

- **O quê:**
  - **Gaveta** (`Sidebar.tsx`): abaixo de `lg`, a barra lateral sai da tela. Um topo fixo mostra o botão de menu, o logo e
    "PLAN {ano}". A gaveta abre por cima com fundo escuro e fecha ao escolher uma tela, ao tocar no fundo, no X ou com Esc.
    Aberta, ela é modal para o teclado: o foco vai ao X, Tab e Shift+Tab ficam presos nela, e ao fechar o foco volta ao botão do
    menu. Fechada, fica `invisible` para o Tab não passar pelos botões escondidos. No desktop nada muda.
  - **App** (`App.tsx`): a raiz vira coluna no celular (`flex-col lg:flex-row`), e o `main` ganhou `min-h-0 min-w-0` e
    padding menor em telas pequenas.
  - **Telas que estouravam 390 px:** as abas de OKRs e de Coleta de Dados rolam na horizontal. Os filtros, o cabeçalho e a
    legenda da DRE comparativa quebram linha. O cabeçalho e os botões de Orçamento e Cenários empilham.
- **Por quê:** pendência da entrega anterior. No celular a barra lateral fixa ocupava quase toda a tela.
- **Testes** (`Sidebar.test.tsx`, 6 novos, que falharam antes da implementação):
  - a gaveta começa fechada e o menu abre;
  - escolher uma tela navega e fecha;
  - o fundo e o Esc fecham;
  - o foco vai ao X ao abrir e volta ao menu ao fechar;
  - o Tab dá a volta (último → X, e com Shift o caminho inverso);
  - fechada, o Tab não é interceptado.
- **Verificação:** em `6aa7630`:
  - `npm test`: 31 arquivos, 297/297;
  - `npm run test:rules`: 91/91;
  - `npm run build` (typecheck + vite): ok, em 1.79s;
  - `npm audit --audit-level=high`: passa, com 13 moderadas.
- **Navegador** (emuladores, `cliente@exemplo.com`):
  - **Celular 390:**
    - nenhuma tela do menu estoura o `main` (`scrollWidth` igual a `clientWidth` em todas);
    - a gaveta abre com fundo;
    - escolher Impostos navega e fecha a gaveta.
  - **Teclado:**
    - Enter no menu põe o foco no X;
    - Shift+Tab leva a "Sair", e Tab volta ao X;
    - Esc fecha e devolve o foco ao menu.
  - **Desktop 1440:** a barra lateral fica fixa com 288 px, o topo do celular fica oculto e a tela é igual à de antes.
  - **Achado só no navegador:** a regra global `button { transition: all }` (`index.css`) também anima `visibility`. No
    primeiro quadro depois de abrir, o X ainda está oculto e recusa o foco. O jsdom não aplica CSS, então os testes não pegaram
    isso. A correção tira `visibility` da transição do X.
- **Revisão:** Codex, Normal + Sensível (`App.tsx`).
  - **Segurança:** sem achados; a mudança é só de layout e navegação.
  - **Base:** um P2, "confinar o foco na gaveta móvel", corrigido em `6aa7630`. Não era bloqueador, e a correção não toca
    caminho sensível, então não houve re-revisão.
- **Em aberto:** o teste foi em viewport de celular no Chrome headless, não num aparelho de toque real.
- **Commits:** `de7ff91`, `6aa7630`.

## 2026-11-11 — Plano sempre do ano seguinte ao atual

- **O quê:**
  - **Abertura** (`src/services/planos.ts`, `src/hooks/usePlanData.tsx`): ao entrar, o app abre o plano do ano atual + 1
    (`anoDoPlanoAtual`). Sem ele salvo, `aberturaDoPlano` escolhe o plano anterior mais recente como origem e
    `criarPlanoSeNaoExistir` cria o novo numa transação, copiando o cadastro (perfil, produtos sem números, mercado e regime
    tributário) com os números do ano base em branco. O imposto do ano base da origem vira o "ano anterior" do novo só quando os
    anos são seguidos. Conta sem plano abre em branco, sem gravar. Planos antigos continuam no seletor de ano.
  - **Impostos** (`Taxes.tsx`): o cronograma marca a fase do ano do plano aberto, e os textos deixaram de citar 2026 fixo.
  - **Gemini** (`geminiService.ts`): o prompt leva o calendário completo da reforma (2027, 2029–2032, 2033) em vez de
    "CONTEXTO 2026-2027".
  - **Textos:** manual, `package.json`, `metadata.json`, `AGENTS.md` e comentários falam em "ano do plano" e "ano base".
    Literais que restam são fatos da lei, `ANO_DA_CBS`, o ano do plano legado e exemplos. Os campos `*2026`/`*2025` mantêm o nome.
- **Por quê:** pedido do usuário, "deixe isso já automático para ser sempre o planejamento financeiro do ano seguinte ao atual".
  Regra literal, sem corte em outubro: em 11/11/2026 abre 2027, em 01/01/2027 abre 2028. Mudar isso é editar `anoDoPlanoAtual`.
- **Exemplos testados** (`planos.test.ts`, `usePlanData.test.tsx`, `Taxes.test.tsx`, `geminiService.test.ts`):
  - em 2026 com só o legado 2026: cria 2027 a partir dele;
  - em 2028 com só o 2026: cria 2029, nunca um 2027 já passado, e não leva o imposto do ano base do 2026;
  - criação que falha: continua no 2026 e oferece 2029; "começar o próximo ano" cria `planos/2029`;
  - só planos à frente do alvo (relógio atrasado): abre o mais recente sem criar nada;
  - outra aba já criou o ano: a transação não sobrescreve.
- **Verificação:** em `e99691d`:
  - `npm run typecheck`: ok;
  - `npm test`: 31 arquivos, 291/291;
  - `npm run test:rules`: 91/91;
  - `npm run build`: ok, em 1.75s;
  - `npm audit --audit-level=high`: passa, com 13 moderadas.
  - Em `8d93481` (só uma classe CSS): `Taxes.test.tsx` 15/15.
- **Navegador** (emuladores, `cliente@exemplo.com` com um plano 2026 semeado):
  - desktop 1440: o login criou `planos/2027` sozinho, com nome e regime copiados, `totalImpostos2024=1234` (vindo do 2025) e
    `totalImpostos2025=null`. A tela mostra PLAN 2027, ano base 2026. O cronograma marca só 2027, e o cabeçalho diz "prepare sua
    empresa para a reforma em 2027";
  - o destaque da fase marcada invadia o título da fase seguinte (`-m-3`): corrigido em `8d93481` (`-mx-3`) e conferido de novo;
  - celular 390: sem rolagem horizontal. A barra lateral fixa ocupa quase toda a tela, problema já conhecido, que fica para a
    entrega de layout no celular.
- **Revisão:** Codex, Normal + Sensível (`usePlanData.tsx`, `src/services/**`).
  - **Segurança:** sem achados. As gravações continuam presas ao uid autenticado, ao acesso liberado e a um ano válido.
  - **Base, dois P2, corrigidos em `e99691d`:** (1) depois de uma criação que falhou, o app oferecia o ano seguinte ao último
    salvo (2027 em 2028); agora oferece o ano do plano atual. (2) Com anos pulados, o imposto do ano base da origem ia para o
    "ano anterior" do plano novo, que é outro ano civil; agora só com anos seguidos. Os 4 testes novos falharam antes da correção.
  - **Re-revisão** do `e99691d` com o prompt de segurança: sem achados.
- **Passo humano:** nada muda em produção até o Leonardo publicar o app. As regras de `c3766de` já aceitam `planos/2027`.
- **Commits:** `e13a968`, `dfe75cc`, `4f5ac8c`, `e99691d`, `8d93481`.

## 2026-11-11 — Regras: planos/{ano} só com anos válidos

- **O quê:** `firestore.rules`, em `users/{uid}`.
  - **Planos por ano:** `match /planos/{ano}` grava (create e update) só com `anoDePlanoValido(ano)`. O id precisa ter 4 dígitos,
    ser maior que 2026 (o 2026 fica no próprio `users/{uid}`) e ser no máximo o ano atual + 1 (UTC do servidor). Ler e apagar não
    olham o ano, para a listagem dos planos ver tudo.
  - **Outras subcoleções:** viraram só leitura do dono. Antes o curinga `/{documento=**}` deixava gravar qualquer caminho, e
    também liberava `planos/{ano}` sem a checagem do ano.
- **Por quê:** um cliente liberado conseguia gravar `planos/9999` no próprio espaço. O achado de segurança da 3A foi rejeitado na
  época porque corrigir exigia publicar regras.
- **Exemplos testados** (`tests/rules/users.test.ts`, para cliente liberado e admin):
  - gravam: 2027 e o ano atual + 1; um merge no plano de 2027 já salvo também passa;
  - não gravam: ano atual + 2, `9999`, `2026`, `2025`, `0000`, `abc`, `02027`, `2027a` e `202`, nem em outra subcoleção ou
    abaixo de um plano;
  - a listagem continua funcionando mesmo com um `9999` antigo gravado.
  - Os anos dos testes são relativos ao relógio. Os 22 testes novos falharam com a regra antiga antes da mudança.
- **Verificação:** em `c3766de`:
  - `npm test`: 31 arquivos, 269/269;
  - `npm run test:rules`: 91/91;
  - `npm run build`: ok, em 1.84s;
  - `npm audit --audit-level=high`: passa, com 13 moderadas.
- **Revisão:** Codex, Normal + Sensível (`firestore.rules`).
  - **Segurança:** sem achados.
  - **Base, um P2, rejeitado:** "em 2028 o plano de 2027 deixa de gravar". Não procede: o piso é fixo (> 2026) e o teto sobe com
    o ano (≤ ano atual + 1). Em 2028, 2027 ≤ 2029 continua valendo. O teste "grava o plano de 2027" cobre isso em qualquer ano.
- **Passo humano:** publicar as regras com `firebase deploy --only firestore:rules`, conta com acesso ao `plan-ea4cc`. Quem
  publica é o Leonardo. A regra nova também funciona com o app que está no ar, que não grava em subcoleções além de `planos`, então
  a ordem em relação ao deploy do app não importa.
- **Em aberto:** dados antigos em outras subcoleções de `users/{uid}`, se existirem em produção, ficam só leitura. O app não
  usa nenhuma.
- **Commits:** `c3766de`. A branch também leva `523a081` (Deploy preenchido no `AGENTS.md`, Trivial).

## 2026-11-11 — Textos datados da reforma na aba Impostos

- **O quê:** só textos, em `src/components/Taxes.tsx`.
  - **Regime híbrido do Simples:** saiu o prazo "até setembro de 2026", que já passou. O card, a tabela de regimes e a lista de
    ações agora dizem que a opção é semestral. O card ainda diz que a janela de setembro de 2026 valeu para o 1º semestre de 2027 e
    manda conferir a próxima data no Portal do Simples Nacional.
  - **"Alíquota cheia":** virou "CBS cheia (2027) e do IBS, que cresce de 2029 a 2033".
  - **Simulador:** o card "Novo Sistema (2027+)" virou "Sistema completo (2033)", com uma nota de que até lá a troca é gradual e que
    o imposto de cada ano do plano está na aba Configuração. Os 27,5% continuam iguais: são uma estimativa do IVA completo, dentro
    da faixa oficial.
- **Por quê:** decisão do usuário, "Corrigir pela lei". O texto antigo dava um prazo vencido e comparava o imposto atual com o IVA
  completo como se ele valesse em 2027.
- **Fontes:**
  - LC 214/2025, art. 41, e LC 123/2006: a opção do Simples pelo regime regular de IBS/CBS é semestral, feita antes de cada
    semestre. Fontes:
    - [CRC-CE](https://www.crc-ce.org.br/crcnovo/files/RTASN15042025.pdf) e
      [Sefin-RO](https://reformatributaria.sefin.ro.gov.br/2025/08/26/simples-nacional-alteracoes-introduzidas-pela-reforma-tributaria/)
      falam em setembro e abril;
    - a [Contábeis](https://www.contabeis.com.br/artigos/77179/reforma-tributaria-simples-nacional-pode-optar-por-novos-tributos/)
      fala em março de 2027. Por isso o texto não fixa o mês.
    - A janela de 1º a 30/09/2026 valeu para o 1º semestre de 2027
      ([TAGD](https://tagdlaw.com.br/comite-gestor-define-prazos-para-opcao-ao-simples-nacional-em-2027-e-regulamenta-escolha-pelo-regime-regular-de-ibs-e-cbs/)).
  - **IVA completo:** de 26,5% (referência da LC 214/2025) a 27,91% (estimativa do Comitê Gestor em 2026)
    ([Contmatic](https://simplifique.contmatic.com.br/blogs/aliquota-referencia-ibs-cbs-cgibs-estima-27-91)).
  - **Cronograma:** ICMS e ISS caem de 2029 a 2032 e acabam em 2033; o IBS sobe no mesmo ritmo (EC 132/2023, LC 214/2025).
  - **Validação:** um contador pode validar depois; as fontes são secundárias, exceto o texto da lei.
- **Verificação:**
  - `npx vitest related --run src/components/Taxes.tsx src/utils/semAnoFixo.test.ts`: 22/22;
  - `npm run typecheck`: ok.
- **Revisão:** nenhuma. É Trivial (só texto), e `Taxes.tsx` não é caminho sensível.
- **Em aberto:**
  - **Navegador:** os textos novos não foram vistos no navegador. É só texto estático, sem mudança de layout.
  - **Cancelamento:** uma fonte cita que dá para cancelar a opção de setembro até 30/11/2026. Não entrou no texto por falta de
    confirmação.

## 2026-11-11 — Ambiente local com emuladores do Firebase

- **O quê:** um modo de desenvolvimento que liga o app aos emuladores de Auth e Firestore (projeto `demo-plan`, `127.0.0.1`).
  - `src/services/emuladores.ts`: `usarEmuladores(dev, modo)` e `conectarAosEmuladores`. Em `usePlanData.tsx` o modo só liga com
    `import.meta.env.DEV` e `--mode emuladores`, e aí troca a config pelo projeto `demo-plan`.
  - O `firebase.json` ganhou o bloco `emulators` (auth 9099, firestore 8080, sem UI). O emulador aplica o `firestore.rules` real.
  - Scripts novos: `npm run emuladores`, `npm run emuladores:semear` e `npm run dev:local`. O AGENTS.md lista os três.
  - `scripts/semear-emuladores.mjs` cria `cliente@exemplo.com` (liberado) e `admin@exemplo.com` (admin, e-mail verificado). A senha
    fictícia está no script.
- **Por quê:** as telas internas das entregas 1, CAPEX, 3A e 3B nunca tinham sido vistas no navegador, porque não havia conta de
  teste. Decisão do usuário: "Sim, montar".
- **Verificação:** em `88504af`:
  - `npm run build` ok, em 1.85s;
  - `npm test`: 31 arquivos, 269/269;
  - `npm run test:rules`: 63/63;
  - `npm audit --audit-level=high`: passa, com 13 moderadas;
  - `grep` no `dist/assets/*.js` por `9099`, `demo-chave-local` e `connectAuthEmulator`: nenhuma ocorrência, então o modo não
    chega ao build de produção.
- **Visto como usuário** (`agent-browser`, 1440 e 390 px):
  - O cliente entra, passa pelo cadastro inicial e o plano abre em 2027 com o seletor de ano. Com Lucro Presumido, a aba Impostos
    mostra "CBS efetiva (%)" com sugestão de 5,54%, as dicas de PIS e COFINS e "Imposto sobre a receita em 2027".
  - A aba "Investimentos e Financiamentos" abre e aceita uma linha nova.
  - O admin vê "Gestão de Acessos", e a fila lista as duas contas como liberadas.
  - O seed não gravava `criadoEm`, e a fila, que ordena por esse campo, aparecia vazia. Corrigido antes do commit. Em produção todo
    pedido nasce com `criadoEm`.
  - "Começar plano" não aparece com só um plano de 2027, porque o limite é o ano atual + 1, como previsto na 3A.
- **Revisão:** Codex, Normal + Sensível (toca `usePlanData.tsx`, `firebase.json` e `src/services/**`). As revisões base e de
  segurança vieram sem achados. A de segurança diz que não rodou build nem testes (sandbox somente leitura); isso foi feito aqui.
- **Em aberto:**
  - **Celular:** no celular o menu lateral fixo (`w-72`) ocupa cerca de ¾ da tela e espreme o conteúdo, inclusive na aba Impostos.
    Isso já está em `origin/main`, não vem desta entrega, e precisa de uma entrega própria de layout móvel.
  - **Rede local:** o `vite` local escuta também na rede local (configuração já existente). No modo emuladores os dados são
    fictícios.
- **Commits:** `88504af`.

## 2026-11-11 — Entrega 3B: reforma tributária

- **O quê:** plano `docs/superpowers/plans/2026-11-11-reforma-tributaria.md` (spec
  `…/specs/2026-11-11-reforma-tributaria-design.md`).
  - **Cálculo:** nos planos de 2027 em diante (Lucro Presumido e Real), a CBS substitui PIS + COFINS no imposto sobre a receita do ano do
  plano. `aliquotaDoAnoDoPlano(taxes, anoPlano, base)` e `cbsSugerida(base)` ficam em `src/utils/calculos/impostos.ts`. A sugestão é
  11,3% × (1 − custos variáveis ÷ receita da base), e o campo novo `cbsEfetiva` deixa o cliente digitar a sua; vazio ou 0 usa a
  sugestão. O campo não é copiado para o ano seguinte. `projetarCenario`, a carga do plano, a projeção e a sensibilidade usam o ano do
  plano. O ano base continua com `aliquotaDeducao`.
  - **Aba Impostos:** campo "CBS efetiva (%)" com a sugestão no placeholder, linha "Imposto sobre a receita em {ano}", dicas de PIS e
  COFINS e um aviso quando a alíquota efetiva está preenchida.
  - **Textos:** a CBS passa a 11,2% + 0,1% de IBS (referência do TCU, a confirmar pelo Senado), a transição de 2031-32 foi corrigida
  e o prompt do Gemini foi atualizado.
- **Por quê:** um plano 2027 saía com PIS e COFINS, que deixam de existir em 2027. Decisões do usuário: "Estimar e deixar editar";
  desenho e especificação aprovados.
- **Decisões do implementador:**
  - A linha "Imposto sobre a receita em {ano}" aparece também no Simples, mostrando a alíquota do Simples.
  - O valor esperado de sensibilidade de 2026 passou de 21592,78 para 21592,775, que é a conta exata.
  - `geminiService.test.ts` foi atualizado para o texto novo do prompt.
  - Os testes que passaram antes do código (CBS não copiada, mudar só a CBS sem preencher o imposto do ano base, campo apagado) foram
  vistos falhando com o código estragado de propósito.
- **Verificação:** em `0098b60`:
  - `npm run build` ok: o typecheck passou sem erros e o build terminou em 1.75s;
  - `npm test`: 30 arquivos, 265/265;
  - `npm run test:rules`: 63/63, rodado em `a5f3871`; a correção mexe só num dado de teste;
  - `npm audit --audit-level=high` ok, com as mesmas 13 moderadas.
- **Revisão:** Codex, Estrutural + Sensível (toca `usePlanData.tsx` e `geminiService.ts`).
  - **Plano e segurança:** as duas revisões acharam o mesmo bloqueador, [P1]. O dado de teste `origemCheia()` em `planos.test.ts:97`
  não tinha `cbsEfetiva`, e o typecheck falhava. Corrigido em `0098b60`.
  - **Vulnerabilidades:** a revisão de segurança não achou nenhuma nova.
  - **Re-revisão do commit de correção:** sem achados, com a lente do plano e com a de segurança.
  - **Lição:** o implementador rodava só os testes afetados e não o `tsc`, então um campo obrigatório novo quebrou um dado de teste
  que ninguém executou. Os próximos planos pedem um `tsc --noEmit` ao fim de cada tarefa que muda tipos.
- **Em aberto:**
  - A aba Impostos de um plano 2027 não foi vista no navegador: não há conta de teste.
  - Quando o Senado fixar a alíquota (prazo em dezembro de 2026), atualizar `CBS_DE_REFERENCIA` e os textos.
  - Ainda falta decidir:
    - se a linha do ano do plano deve sumir no Simples;
    - se "Simular impacto da alíquota cheia" (Simulador, 27,5%, fora do escopo) precisa de texto novo.
  - A publicação depende dos acessos da entrega 1.
- **Commit/PR:** branch `feat/reforma-tributaria`: spec `ace88d3`, plano `6e526e3`, `c45d510`, `5e028f6`, `6798e10`, `a5f3871`,
  `0098b60`. Sem PR.

## 2026-11-10 — Entrega 3A: um plano por ano

- **O quê:** plano `docs/superpowers/plans/2026-11-10-plano-por-ano.md` (spec
  `…/specs/2026-11-10-plano-por-ano-design.md`). Cada cliente passa a ter um plano por ano: o documento
  `users/{uid}` continua sendo o plano 2026 (sem migração nem gravação em produção) e os anos novos ficam
  em `users/{uid}/planos/{ano}` (`src/services/planos.ts`). O hook carrega e grava o ano aberto, troca de
  ano (`trocarAno`) e começa o ano seguinte (`comecarProximoAno`, numa transação que não sobrescreve um
  plano já criado), copiando o cadastro com a base em branco. Sidebar com seletor de ano e nome "PLAN"
  + ano do plano aberto. Coleta, diagnóstico, planejamento, relatórios, ajuda, importação do DPE e
  prompts do Gemini seguem os anos do plano aberto. Teste de guarda `src/utils/semAnoFixo.test.ts`
  barra ano fixo no código (141 ocorrências → 0); os anos da lei da reforma ficam entre marcadores
  `ano-real`.
- **Por quê:** o plano de 2027 sobrescreveria o de 2026, onde estão os dados atuais dos clientes.
  Decisões do usuário: separar a entrega 3 (CBS 2027 e tabela da reforma na 3B); ano novo copia o
  cadastro com a base em branco; plano antigo continua editável; nome "PLAN" + ano.
- **Decisões do implementador:** `totalImpostos2025` do ano novo começa nulo e vira `totalImpostos2024`
  só se existir; um ano sem documento também é recalculado na carga; falha ao começar o ano preenche o
  motivo do erro, mostrado na Sidebar; a prévia do DPE é descartada quando o ano base muda; ids do
  relatório renomeados para `financial-base`, `goals-plano`, `dre-plano`, `cashflow-plano`; se a
  criação do ano perde para uma troca manual, o ano entra na lista, mas a troca manual prevalece.
- **Verificação:** em `60cc159`: `npm run typecheck` sem erros; `npm test` 30 arquivos, 237/237;
  `npm run test:rules` 63/63 (os 30 casos novos de `planos` vistos falhando com as asserções invertidas
  — 20 falhas — e passando de novo depois de desfazer); `npm run build` ok (built in 1.80s);
  `npm audit --audit-level=high` ok (13 moderadas). Preview do build: login no celular (390×844) e no
  desktop (1440×900), título "PLAN - Planejamento Estratégico", sem erros no console.
- **Revisão:** Codex, Estrutural + Sensível (toca `usePlanData.tsx`, `dpeImport.ts`, `geminiService.ts`,
  `Login.tsx` e outros). Plano: 4 achados. Corrigidos em `60cc159`: [P1] busca ou arquivo do DPE
  iniciados antes de trocar de ano aplicavam a base antiga ao ano novo (contador de geração descarta o
  resultado); [P2] troca de ano feita durante a criação do ano seguinte era desfeita ao fim da
  transação (a criação só abre o ano novo se nenhuma carga foi pedida depois; seletor desabilitado
  durante a criação); [P2] o teste de ano sem documento passou a cobrir cenários, acompanhamento,
  precificação, metas, impostos e a gravação seguinte. Rejeitado: [P2] "Saldo Dez/{…}" literal no BP é
  falso positivo (texto JSX, as chaves são expressão); ficou um teste que confirma "Saldo Dez/27".
  Segurança: 1 achado rejeitado: um cliente liberado pode gravar pelo SDK `users/{seu-uid}/planos/9999`
  e o app abriria esse ano; afeta só o espaço do próprio cliente, que já pode gravar qualquer dado no
  documento legado, sem impacto entre clientes; barrar exige mudar e publicar `firestore.rules`, fora
  do escopo aprovado. Re-revisão de segurança do commit de correção (toca caminho sensível): sem
  achados. O Codex não rodou o emulador.
- **Em aberto:** seletor de ano, "Começar plano" e as telas internas não foram vistas no navegador (sem
  conta de teste). Endurecer as regras para aceitar só anos válidos em `planos/{ano}` (mudança e
  publicação de regras, passo humano). Publicação depende dos acessos da entrega 1.
- **Commit/PR:** branch `feat/plano-por-ano`: spec `df0ecda`, plano `5db451a`, `753f6b0`, `91167d9`,
  `14e78ce`, `21e9eeb`, `6e53f95`, `88855c4`, `4f96f46`, `763c159`, `8fcc47a`, `23e931a`, `60cc159`.
  Sem PR.

## 2026-11-10 — Investimentos, financiamentos e contratações em 2026

- **O quê:** plano `docs/superpowers/plans/2026-11-10-capex-financiamentos-contratacoes.md` (spec
  `…/specs/2026-11-10-capex-financiamentos-contratacoes-design.md`). Bloco novo `investment2026` no plano
  (investimentos, empréstimos novos, aportes de sócios e juros médios da dívida atual), com aba
  "Investimentos e Financiamentos" no Planejamento Financeiro. Funções puras em
  `src/utils/calculos/investimentos.ts` (depreciação linear a partir do mês seguinte, 5 anos se vazio;
  empréstimos pela tabela Price com 1ª parcela no mês seguinte; dívida atual com o curto prazo em 12
  amortizações e o longo prazo parado) e `contratacoes.ts` (custo mensal das contratações pela coluna
  nova "Mês de entrada" no Comercial). DRE, DFC e Balanço de 2026 e a folha dos cenários usam esses valores;
  o recálculo acontece na carga do plano, sem gravar ao abrir.
- **Por quê:** decisões do usuário: bloco novo (a Coleta 2025 continua como ponto de partida), dívida
  atual como saldo + pagamento simples, coluna "mês de entrada". Entrega adiada da entrega 2.
- **Efeito visível:** planos existentes mudam ao abrir, sem o cliente digitar nada: o FCI deixa de repetir
  o CAPEX de 2025 (mais caixa); a dívida de curto prazo passa a ser amortizada (menos caixa); as
  contratações entram na folha dos cenários.
- **Verificação:** em `006ec00`: `npm run typecheck` sem erros; `npm test` 22 arquivos, 154/154;
  `npm run test:rules` 33/33; `npm run build` ok (built in 1.77s). `npm audit --audit-level=high` ok
  (13 moderadas) em `1ee391d`; as dependências não mudaram depois. Preview do build: login no celular
  (390×844) e no desktop (1440×900), sem erros.
- **Revisão:** Codex, Estrutural + Sensível (toca `usePlanData.tsx`). Plano: 5 should-fix, corrigidos em
  `006ec00` (parcelas enormes travavam a tela: cronograma limitado a dez/2027; testes do ajuste automático
  do Comercial, de todos os campos apagados, da liquidez corrente após o empréstimo e de editar/remover em
  cada lista). Segurança: 1 achado rejeitado: duas abas do mesmo usuário podem sobrescrever
  `investment2026`; é o comportamento do salvamento automático do documento inteiro, que já vale para todo
  o plano, e não foi introduzido aqui. Sem re-revisão: nenhum blocker e a correção não tocou caminho
  sensível. O Codex não rodou Vitest (sandbox somente leitura).
- **Em aberto:** a aba nova e a coluna "Mês de entrada" não foram vistas no navegador (sem conta de teste).
  Sobrescrita entre duas abas (salvamento do documento inteiro, anterior a esta entrega). O teste de tempo
  (100 ms para 100 milhões de parcelas) pode oscilar num CI lento. Publicação depende dos acessos da
  entrega 1.
- **Commit/PR:** branch `feat/capex-financiamentos-contratacoes`: spec `9014ab3`, plano `8f00253`,
  `feb237c`, `e23238c`, `4f1202e`, `f270b9b`, `c2be191`, `1ee391d`, `006ec00`. Sem PR.

## 2026-11-10 — Ajustes pequenos (imposto 2025, abertura sem gravar, custos variáveis)

- **O quê:** três pendências da entrega 2. (A) Mudar um campo na aba Impostos só preenche o imposto de 2025
  se a linha estiver vazia; o botão "Calcular" da Coleta continua sobrescrevendo, com confirmação.
  (B) Score estratégico e bônus de produtividade passam a ser calculados por funções puras
  (`src/utils/calculos/analise.ts`) e recalculados dentro de `carregarPlano`, no mesmo commit da carga:
  abrir o plano mostra os valores e não grava; a gravação vem na próxima edição. (C) A linha
  "(-) Custos Variáveis" da DRE 2026 no relatório soma os custos variáveis personalizados
  (`custosVariaveisDaDre`).
- **Por quê:** decisões do usuário ("Só preencher se vazio", "Corrigir") sobre os itens em aberto da
  entrega 2; (C) fazia Receita Líquida − Custos ≠ Lucro Bruto no relatório.
- **Efeito visível:** plano sem análise de mercado preenchida passa a abrir com score −1,5 (crescimento de
  mercado 0 vale −1 × 1,5), igual ao que já valia após a primeira edição. Ex.: Conservador 10% → 8,5%.
  Dois testes da entrega 2 foram atualizados por isso (6.600 → 6.510; 120.000 → 118.500).
- **Verificação:** em `bd9cad1`: `npm run typecheck` sem erros; `npm test` 91/91; `npm run test:rules`
  33/33; `npm run build` ok (built in 1.76s); `npm audit --audit-level=high` ok (13 moderadas). Testes de
  regressão vistos falhando antes da correção: Taxes (2), ReportPreview (1), usePlanData abertura (2).
  Preview do build: login no celular (390×844) e no desktop (1440×900), sem erros.
- **Revisão:** Codex, Normal + Sensível (toca `usePlanData.tsx`). Base: sem achados. Segurança: sem
  achados (o Codex não rodou Vitest nem o emulador: sandbox).
- **Em aberto:** telas com números (Impostos, Cenários, Relatório) não vistas no navegador, sem conta de
  teste. Se o estado antes da carga diferir do inicial (troca de usuário na mesma aba), os efeitos ainda
  podem gravar uma vez. Publicação depende dos acessos da entrega 1.
- **Commit/PR:** branch `fix/ajustes-numeros`: `470091f`, `1a0dd16`, `bd9cad1`. Sem PR.

## 2026-11-10 — Entrega 2: números certos

- **O quê:** plano `docs/superpowers/plans/2026-11-10-numeros-certos.md` (spec `…/specs/2026-11-10-numeros-certos-design.md`).
  Funções puras em `src/utils/calculos/` (`impostos`, `cenario`, `planoFinanceiro`, `indicadores`, `resumo`).
  IRPJ/CSLL pelo regime (Simples 0; Presumido % da receita; Real 15% + 10% acima de R$ 20 mil/mês, acumulado
  no ano) numa só regra para DRE, Coleta, Comparativo, sensibilidade, ROIC e lucro 2025 do relatório.
  Cenários: variáveis pelo crescimento, fixos pela inflação prevista, impostos pela alíquota de dedução;
  cenário manual não é recalculado. DRE recalculada quando muda a projeção do cenário base ou os impostos.
  Resumo, Acompanhamento, análise mensal e prompts do Gemini leem a projeção (`resumoDoCenario`) no lugar
  dos campos `*Projetad*`, que nunca eram preenchidos. Payback do CAC sem a divisão extra por 12; série
  "Projeção" do Planejamento Comercial; "Despesas Fixas" do relatório deixa de sair 0.
- **Por quê:** a revisão para o ciclo 2027 achou IR cobrado duas vezes, cenários que só multiplicavam o
  ano-base, Resumo/Acompanhamento zerados e payback 12× maior. Decisões do usuário: IRPJ/CSLL pelo regime;
  fixos pela inflação; CAPEX/financiamentos/contratações numa entrega própria. Decisão do plano: plano já
  salvo é recalculado dentro de `carregarPlano`, no mesmo commit da carga, para não gravar só por abrir
  (entrega 1). Fora do plano, decididas pelo implementador: "Recalcular Todos" continua sobrescrevendo
  valores manuais (como antes); linhas ausentes da projeção valem 0; o recálculo na carga só roda com
  documento existente e receita 2025 > 0; no Presumido realizado, a base do IR é `receitaBruta ?? receitaLíquida`;
  o card do Resumo compara receita bruta 2026 com bruta 2025, e a margem EBITDA é sobre a receita líquida.
- **Verificação:** em `7dc777c`: `npm run typecheck` sem erros; `npm test` 79/79 (16 arquivos);
  `npm run test:rules` 33/33; `npm run build` ok (built in 2.13s); `npm audit --audit-level=high` ok
  (13 moderadas). Preview do build: tela de login no celular (390×844) e no desktop (1440×900), sem erros.
- **Revisão:** Codex, Estrutural + Sensível (toca `usePlanData.tsx` e `geminiService.ts`). Plano: 2
  should-fix corrigidos em `7dc777c`: card "Receita Líquida" mostrava receita bruta (renomeado para
  "Receita Bruta"); faltavam testes do cenário manual ao mudar a base de 2025 e as alíquotas (adicionados;
  conferido que falham sem a proteção). Segurança: sem achados. Sem re-revisão: nenhum blocker e a correção
  não tocou caminho sensível. O Codex não rodou `npm test` nem `test:rules` (sandbox).
- **Em aberto:** telas com números (Resumo, Acompanhamento, Cenários, DRE, Relatório) não vistas no
  navegador, sem conta de teste. `applyTaxesTo2025` sobrescreve o imposto de 2025 digitado à mão na Coleta
  (mantido, conforme a condição de parada; decisão do usuário). Os efeitos de score estratégico e
  produtividade gravam ao abrir se o valor salvo estiver desatualizado (anterior a esta entrega). A linha
  "Custos Variáveis" do relatório não soma `outrosCustosVariaveis`. Limitação conhecida da spec: imposto
  2025 salvo com a regra antiga no Presumido/Real até mudar um campo de imposto. Publicação depende dos
  acessos da entrega 1.
- **Commit/PR:** branch `fix/numeros-certos`: `f1cec34`, `2674710`, `d98d902`, `48d0ba1`, `da13784`,
  `65fa780`, `7dc777c` (spec `d29c0ed`, plano `59f6cf0`). Sem PR.

## 2026-11-10 — Entrega 1: proteger os dados

- **O quê:** plano `docs/superpowers/plans/2026-11-10-proteger-dados.md` (spec `…/specs/2026-11-10-proteger-dados-design.md`).
  Carga do plano que falhou nunca grava por cima (`estadoDaCarga`, tela "Não consegui abrir seu plano" com
  Tentar de novo, recarga ao ser liberado, `beforeunload` por ref); PR #4 (`4399e2c`) mesclado, admin volta a
  usar o próprio espaço; `souAdmin()` exige `email_verified`, `admins` só aceita `get` do próprio e-mail,
  `acessos` grava `emailVerificado`, tela de verificação para admin com senha e coluna na Gestão de Acessos;
  `markdownSeguro` escapa texto do DPE e da IA antes de virar HTML; a chave Gemini sai no logout, na troca de
  usuário e do prompt. Base de testes nova: Vitest (jsdom) e regras no emulador (`demo-plan`), ambos no CI.
- **Por quê:** achados da revisão para o ciclo 2027 (perda de plano, admin sem plano, admin por e-mail não
  verificado, XSS via DPE, chave Gemini vazando entre usuários). Decisões do usuário: verificação só para
  admin; Vitest + emulador. Fora do plano, decididas pelo implementador: `checkSubscription` só recarrega o
  plano se o status anterior não era `loading`; a passagem `verificar_email`→`active` também recarrega; o
  recálculo de cenários pula o commit da carga; getter `authService.emailAtual()`.
- **Verificação:** em `c87433f`: `npm run typecheck` sem erros; `npm test` 37/37; `npm run test:rules` 32/32;
  `npm run build` ok (built in 1.77s); `npm audit --audit-level=high` ok (13 moderadas). Após `82c3f79`:
  `npm test` 39/39 e `npm run test:rules` 33/33. Preview do build: tela de login no celular (390×844) e no
  desktop (1440×900), sem erros no console.
- **Revisão:** Codex, Estrutural + Sensível. Plano: 2 should-fix (create de `acessos` com e-mail verificado
  sem teste; refresh do token antes de liberar o admin sem teste), corrigidos em `82c3f79`. Segurança: sem
  achados. Sem re-revisão: nenhum blocker e a correção só tocou testes e `AGENTS.md`. O Codex não executou
  os testes (sandbox) nem o audit (DNS); não validou Firebase Auth, regras em produção nem CSP.
- **Em aberto:** telas internas (erro de carga, verificação de e-mail, "Abrindo seu plano") não vistas no
  navegador, sem conta de teste. Push/PR depende de write no `origin`. 13 moderadas vêm do `firebase-tools`
  (devDependency). Passos humanos depois do merge, nesta ordem: deploy na Vercel; `firebase deploy --only
  firestore:rules --project plan-ea4cc`; conferir e remover `VITE_API_KEY` na Vercel; ligar a proteção
  contra enumeração de e-mail; tirar de `admins` os e-mails sem conta; cada admin com senha verifica o e-mail.
- **Commit/PR:** branch `fix/proteger-dados`: `a02b48a`, `03ac5a5`, `1473fdf`, `59ddb6c`, `0f0e975`,
  `cc44fc7`, `a7e460f`, `c87433f`, `82c3f79` (spec `4729f2b`, plano `cbb1e0e`). Sem PR.

## 2026-11-10 — Correção das vulnerabilidades do npm audit

- **O quê:** `npm audit fix` (só patch/minor: `vite` 7.3.2→7.3.8, `uuid` 13.0.0→13.0.2, `esbuild`,
  `postcss`, `ws`, `nanoid`, `@babel/core` e outras transitivas) e `overrides` de `@grpc/grpc-js`
  para `^1.13.6`. Audit foi de 13 vulnerabilidades (1 crítica, 8 altas) para 0.
- **Por quê:** o passo de audit do CI ficava vermelho. Os 4 alertas restantes vinham do
  `@grpc/grpc-js` 1.9.16 dentro do `@firebase/firestore`, que fixa `~1.9.0` até no Firebase 13.2.0;
  o "fix" do npm era voltar ao Firebase 9. O grpc só é usado no build Node do Firestore e não entra
  no bundle do navegador (conferido em `dist/`), então o override não muda o app. Revisar o
  override quando o Firebase subir o grpc-js.
- **Verificação:** `npm ci` ok; `npm run typecheck` sem erros; `npm run build` ok (built in 1.71s);
  `npm audit --audit-level=high` → found 0 vulnerabilities. Preview do build de produção: tela de
  login renderiza no celular (390×844) e no desktop, sem erros no console.
- **Revisão:** Codex (`codex review --base vibecoderpack`), nível Normal: sem achados.
- **Em aberto:** telas internas não testadas após o login (sem credencial de teste).
- **Commit/PR:** `56a273c` na branch `npm-audit-fix`, criada a partir de `vibecoderpack`.

<!--
## AAAA-MM-DD — título curto

- **O quê:** o que foi entregue, em uma ou duas linhas.
- **Por quê:** decisões tomadas e o motivo (o que restringe código também vira comentário no código).
- **Verificação:** comandos rodados no estado final e o resultado (ex.: `test 412/412`, build ok).
- **Revisão:** quem revisou e o nível; achados corrigidos e rejeitados, com motivo.
- **Em aberto:** defeitos conhecidos, riscos aceitos, passos humanos pendentes.
- **Commit/PR:** hash ou link.
-->
