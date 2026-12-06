# Fechar a meta — plano de implementação

> **Para quem executa:** use `executing-plans`. Um commit por tarefa. `usePlanData.tsx`, `App.tsx`, `CommercialPlanning.tsx`: leia por faixa.

**Origem:** Leonardo, 06/12/2026, depois de ver que no plano dele os canais somam 15.000.000, a meta é 26.000.000 e a ponte soma 32,9 milhões: "faz acho que uma aba só pra isso pra forçarmos e poder decidir como fazer". Parte do ramo `feat/de-onde-vem-a-receita` (PR 46: quadro `DeOndeVemAReceita`, só leitura).

**Nível:** Estrutural + Sensível (`App.tsx`, `usePlanData.tsx`).

## Restrições globais

- Nada grava sem clique. Toda opção mostra o antes e o depois ANTES do clique. O sistema não escolhe pela pessoa.
- Plano existente abre com os mesmos números. Campo novo é opcional, validado na carga e na gravação; dado estragado nunca derruba a tela.
- Não mexa em `ponteDaMeta`, `metaEstaExplicada`, `distribuirMeta` (só use). Sem ano fixo. Texto em português simples, com acento. Node 24. Teste visto falhando antes.

## Tarefa 1 — Tela "Fechar a meta" (`src/components/FecharAMeta.tsx`, view nova `'fechar-a-meta'`)

- Menu: no grupo do planejamento, logo depois de "Comercial e RH" e antes de "Funil de Marketing". Etapa nova na trilha (`utils/trilha.ts`), "Fechar a meta": feita quando `metaEstaExplicada(ponte)` OU existe decisão gravada (tarefa 2) cujo retrato ainda bate com a ponte de agora.
- Topo: o quadro `DeOndeVemAReceita` (o mesmo componente). Ele sai do topo de Comercial e RH e de Orçamento e Cenários, onde fica só uma linha com o resultado ("A soma passa da meta em R$ X" / "Faltam R$ X" / "A meta está explicada") e o botão "Fechar a meta".
- Abaixo, "Como você quer fechar?", com as opções do caso:
  - **A soma passa da meta** (plano do dono: 32.929.098,20 contra 26.000.000):
    1. "Subir a meta para R$ {soma}": grava `metaReceita` com `distribuirMeta(soma, receita do ano base)`. Mostra a meta de hoje e a nova, mês a mês recolhido.
    2. "Baixar a receita esperada dos canais para R$ {canais − excesso}": reduz cada canal na mesma proporção (15.000.000 → 8.070.901,80 no exemplo). Só existe quando canais − excesso ≥ 0. Mostra cada canal antes e depois.
    3. "Deixar como está": exige escrever o motivo (texto, até 300 caracteres) e grava a decisão.
  - **Falta para a meta**:
    1. "Baixar a meta para R$ {soma}" (mesma gravação da 1 acima).
    2. "Dizer de onde vem o que falta": para cada alavanca sem dado, o que falta e onde informar; o reajuste médio de preço é digitável aqui mesmo (`updateReajusteMedio`), com o efeito em R$ ao lado; canais com atalho para Comercial e RH › aba 1.
    3. "Deixar como está", com motivo.
  - **Meta explicada:** só a frase verde e a decisão anterior, se houver.
- Sem meta ou sem ano base: as frases do quadro, sem opções.

Exemplos (testes): base 20.000.000, meta 26.000.000, canais 15.000.000 em dois canais (10 e 5 milhões), produtividade 1,9%, sem o resto → soma 35.380.000; opção 1 propõe meta 35.380.000; opção 2 propõe canais 5.620.000 (3.746.666,67 e 1.873.333,33); depois de qualquer uma, o quadro diz "A meta está explicada." Canais 3.000.000 e excesso 4.000.000 → opção 2 não aparece. Canais vazios, meta 26.000.000 → "Faltam R$ 5.620.000,00"; opção 1 propõe meta 20.380.000.

## Tarefa 2 — Decisão gravada (`types.ts`, `usePlanData.tsx`, `services/planos.ts`)

Campo opcional `planData.fechamentoDaMeta?: { decisao: 'subir-meta' | 'baixar-meta' | 'baixar-canais' | 'manter'; motivo?: string; em: string (data ISO); retrato: { meta: number; entregue: number } }`. Validado na carga (qualquer coisa fora disso = ausente) e na gravação; motivo sem HTML, limitado a 300. Não segue na virada de ano. A decisão "manter" vale enquanto `retrato` bater com a ponte atual (tolerância de `metaEstaExplicada`); se os números mudarem, a tela pede decidir de novo e mostra a decisão antiga como histórico.

## Tarefa 3 — "Forçar" sem travar

- Enquanto a meta não fecha e não há decisão válida: faixa âmbar no topo de Orçamento e Cenários, Planejamento Financeiro e Resumo do Plano: "A meta ainda não fecha com o que você planejou. Decida como fechar." com o botão "Fechar a meta". Nenhuma tela é bloqueada.
- O painel inicial ("Seu plano", próximos passos) usa a etapa nova da trilha.

## Foco da revisão

1. Plano existente: nenhum número muda ao abrir; a etapa nova não derruba a contagem de etapas feitas de quem já fechou.
2. Opção 2 com um canal em 0 ou sem receita: sem divisão por zero, sem negativo.
3. Meta gravada mês a mês: o total novo é exatamente o proposto (arredondamento no último mês).
4. Decisão "manter" antiga depois de mudar os canais: volta a pedir decisão.
5. `fechamentoDaMeta` estragado no banco (texto, número, objeto errado): tela abre, campo ignorado.

## Passos humanos

Leonardo decide no plano dele qual opção usar.
