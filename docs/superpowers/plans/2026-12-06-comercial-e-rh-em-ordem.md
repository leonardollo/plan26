# Comercial e RH em ordem e conectado — plano de implementação

> **Para quem executa:** use `executing-plans`. Um commit por tarefa. `CommercialPlanning.tsx` e `usePlanData.tsx`: leia por faixa. Fatos de partida em `docs/superpowers/plans/2026-12-06-fila-das-25.md`, seção "Entrega E".

**Origem:** Leonardo, 06/12/2026: "Planejamento Comercial e RH tá confuso e não entendi como fazer, melhora lá e conecta tudo". Limpeza autorizada ("vê o que limpar pra não confundir"). Aprovado: "sim faz tudo".

**Nível:** Estrutural + Sensível (`usePlanData.tsx`).

## Restrições globais

- Dado gravado nunca é apagado. O sistema não chuta: sem dado, "falta informar X" com atalho.
- Mesmos ids de view e de aba interna usados por atalhos de outras telas (`git grep -n "commercial-planning"`).
- Texto de tela em português simples, sem inglês nem falta de acento. Sem ano fixo. Node 24. IA simulada nos testes.

## Tarefa 1 — Erros de conta

- **Decimais perdidos nos Drivers:** "Importar do Funil & Demanda" e "Carregar Base Histórica" passam texto com vírgula (`CommercialPlanning.tsx:965-966, 995-996`) e `updateDriverBasedPlanning` faz `parseFloat` (`usePlanData.tsx:1998`): "0,75" vira 0, "1234,56" vira 1234. Passe números, ou converta com o conversor de número brasileiro que o projeto já usa (ache com `git grep -n "parseBR\|paraNumero\|parseNumber" -- src/utils`). Exemplos: "0,75" → 0,75; "1.234,56" → 1234,56; "2,50" → 2,5.
- **Números inventados:** conversão `|| 1` (`:984`), `activitiesPerRep || 10` (`:93`), LTV = ticket × 12 (`:111`). Sem o dado: "falta informar" e a conta não aparece. O LTV usa o de `summary2025` (já pela retenção).
- **Vendedores necessários (`:849-850`):** hoje compara leads do ano com atividades de vendedor. Regra: vendedores = atendimentos necessários por dia ÷ atendimentos que um vendedor faz por dia, onde atendimentos necessários por dia = leads qualificados para venda (SQL) do ano ÷ dias úteis do ano. Exemplo: 5.040 atendimentos no ano, 252 dias úteis, 4 por vendedor por dia → 20 por dia → 5 vendedores. **Parada:** se "Atividades/Dia por Vendedor" significar outra coisa no resto do código (ex.: prospecções, não atendimentos), pare e relate os usos antes de mudar a conta; ela sobrescreve o "Vai contratar" do comercial (`:862-872`) e mexe na folha.
- Se a conta de vendedores mudar o "Vai contratar" de um plano existente, isso muda a folha do orçamento: a troca só acontece no clique "Usar N vendedores" (hoje é automática). O valor gravado fica até o aluno aceitar. Registre no relatório final.

## Tarefa 2 — Um dado, um lugar

- **Dias úteis:** o campo "Dias Úteis em {ano}" do funil (`:1102`) deixa de ser digitado: mostra o total do Calendário com o atalho "Mudar no Calendário". O valor gravado em `salesFunnel.workingDays` continua sendo lido só quando o Calendário não tem dado.
- **Conversão e ticket:** digitam-se no Funil (as três taxas) e em Demanda (receita e leads por canal, de onde sai o ticket). Em Metas, os campos continuam (são a meta), mas a aba mostra o comparativo que já existe (`MetasXFunil`) logo no topo do Funil: "Sua meta é X; o funil entrega Y". Nos Drivers, conversão e ticket vêm preenchidos do Funil e da Demanda, com "ajustar mês a mês" opcional.
- **Pessoas:** "Pessoas hoje" em Contratações vem de Coleta › Pessoas quando lá há dado (mostra "vem da Coleta", editável com aviso se divergir).

## Tarefa 3 — Abas em ordem, cada uma dizendo o que fazer

Ordem e rótulos novos (ids internos iguais):
1. "1. De onde vêm os clientes" (Demanda)
2. "2. Funil de vendas"
3. "3. Vendedores e contratações" (Contratações)
4. "4. Mês a mês" (Drivers; título "Driver-Based Planning" e "Bottom-Up" saem)
5. "5. Rotina do time" (Plano de Execução, só leitura)
6. "6. Equipe: o que muda no resultado" (só leitura)

No topo da tela, a faixa "Como preencher": três passos que se digitam (1, 2, 3), um opcional (4) e dois que só mostram resultado (5, 6). Em cada aba, duas frases fixas: "O que você faz aqui" e "Para onde vai" (orçamento, metas, ritmo, OKRs), conferidas no código.
Corrija todos os textos sem acento e em inglês listados na fila (`:762, :1083, :1098-1139, :1309-1323`, títulos "Rotina Diaria", "Plano de Execucao", "Gestao", "Projecao", "análise seu funil").

## Tarefa 4 — Resumo que conecta

No topo, quatro cartões lidos do que já existe: "Meta de receita", "O funil entrega" (receita esperada dos canais), "Falta explicar" (diferença, com atalho para a ponte da meta) e "Vendedores: tem / precisa". Sem dado: "falta informar".

## Foco da revisão

1. Plano existente abre com a mesma folha e o mesmo orçamento (nada recalcula sozinho).
2. Número com vírgula, ponto de milhar, vazio, texto: nunca vira 0 calado.
3. Atalhos de outras telas para abas internas continuam abrindo a aba certa.
4. Divisão por zero (0 dias úteis, 0 atendimentos por vendedor): "falta informar".
5. Celular: a barra de seis abas rola de lado.

## Passos humanos

Nenhum.

---

# Acréscimos de 06/12 (segunda leva do dono, depois de olhar as telas no ar)

Leonardo: "o que muda no resultado em pessoas eu não entendi, verifica"; "em metas e objetivos, plano comercial ali, metas de clientes, pra que serve isso? Meta de ticket e taxa de conversão, se eu faço isso em marketing, e pessoas também"; "plano de ação, não preencheu nada".

Visto na tela dele em produção (só leitura), aba "5. Equipe: o que muda no resultado": meta de turnover 12% contra 8,3% de hoje aparece como "Redução de -3,7 pontos" e "Economia estimada R$ 371k ao reduzir turnover de 8,3% para 12,0%"; "Custo projetado: R$ 0, 0 pessoas" porque a meta de headcount está 0; "R$ 425k x 0 = R$ 20,4M"; "ROI meta 0x: cada R$1 retorna R$0"; textos sem acento e "Bottom-Up vs Top-Down".

## Tarefa 5 — Aba "Equipe: o que muda no resultado" certa e curta

- Conta de turnover: meta maior que o atual = "a meta é PIOR que hoje (12% contra 8,3%): custo a mais de R$ X"; nunca "redução" nem "economia". Meta menor = economia. Meta vazia ou 0 = "falta definir a meta de turnover" (0 não é meta). Pessoas que saem = meta % × headcount do ano do plano; headcount do plano vazio/0 → usa pessoas de hoje + contratações da aba Contratações; sem nada → "falta informar". Exemplo (teste): 50 pessoas, turnover 8,33% → 4 saídas; meta 12% → 6 saídas; custo por saída R$ 93.000 → R$ 558.000, R$ 186.000 a mais. Meta 6% → 3 saídas, economia R$ 93.000.
- "Receita pela equipe": faturamento por pessoa × pessoas do ano do plano (mesma regra de headcount acima); nunca multiplica por 0 mostrando outro total. Com 0/vazio: "falta informar quantas pessoas a empresa terá".
- ROI de treinamento com meta vazia: "meta não definida" (não "0x, retorna R$0").
- A tela abre com três frases: o que é ("mostra quanto custa perder gente e quanto cada pessoa fatura"), o que você faz aqui ("nada: é só leitura; as metas se definem em Metas › Pessoas"), o que isso muda no plano (o bônus, ver abaixo).
- **Bônus de produtividade** (soma pontos ao crescimento dos cenários por regra fixa: metade do ROI até 2, 0,5 ponto por 1% da folha em treinamento...): NÃO mude a conta nem desligue nesta entrega (mudaria o orçamento de plano existente; decisão pendente do dono). Só deixe claro: um quadro "Isto soma +1,9 ponto de crescimento (R$ 380.000) ao seu orçamento" com a conta em três linhas e o aviso "regra de referência do sistema, não é medição da sua empresa".
- Acentos e português: "Salário médio", "Absenteísmo", "Gestão", "Projeção", "Referência"; "Bottom-Up/Top-Down" → "pela equipe / pela meta".

## Tarefa 6 — Metas: blocos Comercial e Pessoas sem digitar duas vezes (`GoalSetting.tsx`)

- Cada campo dos blocos Comercial (clientes novos, ticket, conversão) e Pessoas (headcount, turnover, treinamento) ganha "Para que serve" em uma linha, conferida no código (ex.: ticket e conversão → Ritmo por dia e comparação "Metas x Funil"; clientes novos → OKR e Ritmo; headcount → faturamento por pessoa e custo de turnover; treinamento → bônus dos cenários).
- Quando o Planejamento Comercial já tem o dado (taxas do Funil, ticket da Demanda, contratações), o campo mostra "No Planejamento Comercial está X" com o botão "Usar X" e, se o valor digitado diverge em mais de 5%, o aviso "aqui está A, no Comercial está B: qual vale?". Nada troca sozinho.
- Se a pesquisa no código mostrar que um campo desses não é lido por nenhuma conta nem tela, relate (candidato a sair da tela) em vez de inventar uso.

## Tarefa 7 — Plano de Ação: o botão da IA em cima (`ActionPlan.tsx`)

O quadro "As metas estão cobertas?" lista 21 resultados antes do botão "Sugerir ações para o que está sem ação"; o dono não viu o botão ("não preencheu nada"). O botão sobe para o topo do quadro, com a frase "A IA propõe as ações; você aceita uma a uma." A lista fica recolhida por objetivo (mostra "3 resultados sem ação"), abrindo no clique. Plano sem OKR nenhum: o quadro diz "Monte os OKRs a partir das metas" com o atalho.
