# Impostos em uma pergunta (entrega 1 de "tudo conectado")

> **Para quem executa:** use superpowers:executing-plans, tarefa por tarefa. Passos com `- [ ]`.

**Spec:** `docs/superpowers/specs/2026-12-03-tudo-conectado-design.md`, "Entrega 1" (aprovada pelo Leonardo em
2026-12-03). **Ramo:** `feat/impostos-uma-pergunta`. **Nível:** Estrutural (tela + uma conta pura nova; não toca
`usePlanData.tsx` nem `services/`).

**Objetivo:** a aba de configuração de Impostos abre com uma pergunta só (a alíquota média sobre a venda), oferece
três jeitos de chegar ao número, e recolhe o resto sem perder nada.

**Arquitetura:** o "campo único" é o `taxes.aliquotaEfetiva` que já existe e que já vence todos os outros em
`aliquotaDeducao` / `aliquotaDoAnoDoPlano` (`src/utils/calculos/impostos.ts`). Nenhuma conta existente muda. Entram
duas funções puras novas no mesmo arquivo e a reorganização de `renderConfigTab` em `src/components/Taxes.tsx`
(linhas ~169-296).

## Restrições globais

- **Nenhum número de plano existente muda ao abrir a tela.** Nada é gravado sem clique do aluno.
- **Nada é apagado.** Os campos de detalhe continuam existindo, com os valores digitados.
- Textos em português simples, sem jargão. Sem `dangerouslySetInnerHTML`.
- Ambiente: `npx -y -p node@24 node node_modules/vitest/vitest.mjs run <arquivos>` e
  `npx -y -p node@24 node node_modules/typescript/bin/tsc --noEmit`. Um comando por chamada, sem `cd`. Arquivos com
  " 2" no nome são lixo do iCloud. Teste só vale visto falhando. As outras abas da tela (cenário, simulador,
  engenharia, sugestão) não mudam.

## Foco da revisão

1. Plano antigo com `aliquotaEfetiva` vazia e ISS/PIS/COFINS preenchidos: a tela mostra a alíquota que as contas
   já usam (a soma), e os detalhes abrem sozinhos; nada muda de valor.
2. Coleta vazia ou receita zero: o cálculo pelo ano base fica desabilitado com explicação, sem dividir por zero.
3. Faturamento acima de R$ 4,8 milhões no Simples, anexo vazio ou escrito de outro jeito ("anexo 3", "III"):
   mensagem clara, sem número inventado.
4. Lucro Real: IRPJ e CSLL são calculados à parte; a sugestão pelo ano base avisa que a linha de impostos da
   Coleta pode incluí-los.
5. Ano do plano ≥ 2027 fora do Simples com alíquota única preenchida: o aviso da CBS que já existe continua.

---

### Tarefa 1: as duas contas

**Arquivos:** `src/utils/calculos/impostos.ts` + `src/utils/calculos/impostos.test.ts` (existente ou novo).

```ts
/** Impostos ÷ receita bruta do ano base, em %. null quando não há receita ou não há imposto lançado. */
export function aliquotaPelosNumerosDoAnoBase(base: Partial<FinancialSheetData>): number | null;

export type AnexoDoSimples = 'I' | 'II' | 'III' | 'IV' | 'V';
/** Lê "Anexo III", "anexo 3", "iii", "3". null quando não reconhece. */
export function lerAnexoDoSimples(texto: string | null | undefined): AnexoDoSimples | null;
/** Alíquota efetiva do Simples (LC 123/2006, tabelas da LC 155/2016), em %: (RBT12 × alíquota − parcela) ÷ RBT12.
 *  null quando o faturamento é ≤ 0 ou passa de 4.800.000. */
export function aliquotaEfetivaDoSimples(anexo: AnexoDoSimples, faturamento12Meses: number): number | null;
```

Faixas (até): 180.000 · 360.000 · 720.000 · 1.800.000 · 3.600.000 · 4.800.000. Alíquota nominal % / parcela a deduzir R$:

| Anexo | 1ª | 2ª | 3ª | 4ª | 5ª | 6ª |
|---|---|---|---|---|---|---|
| I | 4,00 / 0 | 7,30 / 5.940 | 9,50 / 13.860 | 10,70 / 22.500 | 14,30 / 87.300 | 19,00 / 378.000 |
| II | 4,50 / 0 | 7,80 / 5.940 | 10,00 / 13.860 | 11,20 / 22.500 | 14,70 / 85.500 | 30,00 / 720.000 |
| III | 6,00 / 0 | 11,20 / 9.360 | 13,50 / 17.640 | 16,00 / 35.640 | 21,00 / 125.640 | 33,00 / 648.000 |
| IV | 4,50 / 0 | 9,00 / 8.100 | 10,20 / 12.420 | 14,00 / 39.780 | 22,00 / 183.780 | 33,00 / 828.000 |
| V | 15,50 / 0 | 18,00 / 4.500 | 19,50 / 9.900 | 20,50 / 17.100 | 23,00 / 62.100 | 30,50 / 540.000 |

Coloque as tabelas entre os marcadores `// ano-real:início` / `// ano-real:fim` que o arquivo já usa.

Testes (valores exatos, tolerância 0,005):
- Anexo III, 1.200.000 → 13,03. Anexo I, 1.200.000 → 8,825. Anexo I, 180.000 → 4,00. Anexo I, 180.000,01 → 2ª faixa
  (≈ 4,00). Anexo V, 100.000 → 15,50. Anexo II, 4.800.000 → 15,00. Qualquer anexo, 4.800.000,01 → null. 0 e negativo → null.
- `lerAnexoDoSimples`: "Anexo III", "anexo 3", " iii ", "3" → 'III'; "Anexo IV" → 'IV' (não 'I' nem 'V'); "", "VI", "abc" → null.
- `aliquotaPelosNumerosDoAnoBase`: receita 1.200.000 e impostos 96.000 → 8,0; receita 0 → null; impostos 0 → null;
  meses faltando contam como zero; base `{}` → null.

- [ ] testes falhando · implementar · testes + tsc · commit `feat: aliquota pelos numeros do ano base e pela tabela do Simples`

### Tarefa 2: a tela

**Arquivos:** `src/components/Taxes.tsx` (`renderConfigTab`) + `src/components/Taxes.test.tsx`.

Ordem nova da aba de configuração (o cartão "Resumo do Impacto Tributário" continua no topo como está):

1. **Cartão "Quanto de imposto você paga sobre cada R$ 100 que vende?"** com o campo `aliquotaEfetiva`
   (rótulo "Imposto sobre a venda (%)", grande). Embaixo, uma linha "O plano está usando X%" com
   `aliquotaDoAnoDoPlano(taxes, anoPlano, baseDoPlano)` e de onde vem ("do número acima" / "da soma dos impostos
   em Detalhes" / "do Simples em Detalhes"). Alíquota digitada acima de 40 → aviso amarelo "Acima de 40% é raro.
   Confira com o contador." (não bloqueia). No Lucro Real, manter a dica "não inclua IRPJ e CSLL".
2. **"Não sabe o número? Três jeitos de chegar nele"**, três cartões lado a lado (empilham no celular):
   - **Pelos números de {anoBase}:** mostra "R$ impostos ÷ R$ receita = X%" e o botão "Usar X%". Sem dado:
     botão desabilitado e "Lance a receita e os impostos de {anoBase} na Coleta de Dados primeiro." No Lucro Real,
     acrescenta "Se a linha de impostos da Coleta inclui IRPJ e CSLL, desconte-os."
   - **Pela tabela do Simples** (só quando o regime é Simples): usa o anexo (campo que já existe; trocar o texto
     livre por uma lista I–V que continua gravando "Anexo III" etc. e mostra o valor antigo se não for
     reconhecido) e o faturamento dos últimos 12 meses (a receita do ano base; se não houver, um campo para digitar,
     que não é gravado no plano). Mostra "Faixa N: (faturamento × a% − parcela) ÷ faturamento = X%" e "Usar X%".
     Acima de 4,8 milhões: "Acima do limite do Simples. Fale com o contador." Fora do Simples o cartão diz
     "A tabela vale só para o Simples Nacional."
   - **Com ajuda da IA:** botão "Pedir ajuda à IA" que leva para a aba "Sugestão" que já existe (`setActiveTab`).
   - "Usar X%" grava `updateTaxes('aliquotaEfetiva', valor com 2 casas)` e mais nada.
3. **Regime tributário** (como hoje; define o imposto sobre o lucro).
4. **Detalhes** (`<details>`): tudo o que existia (Simples %, ISS, ICMS, CBS, PIS, COFINS, IRPJ, CSLL, encargos da
   folha, valores pagos), com os mesmos campos e comportamento. Abre sozinho quando `aliquotaEfetiva` está vazia
   **e** algum campo de detalhe tem valor, ou quando o regime não é Simples e IRPJ/CSLL têm de ser informados
   (Lucro Presumido sem alíquota única). Cada bloco ganha uma frase dizendo para que serve:
   - Impostos separados: "Só use se preferir informar imposto por imposto. Com o número de cima preenchido, estes são ignorados." (exceto IRPJ/CSLL no Presumido sem alíquota única e a regra do Real, que já existem: diga-as).
   - Encargos sobre folha: "Para sua referência. Ainda não entram em nenhuma conta do plano: a folha da Coleta já deve vir com encargos."
   - Valores pagos: "Para sua referência e para a análise da IA. Não entram no orçamento."

Testes (Testing Library, no padrão do arquivo):
- Coleta com receita 1.200.000 e impostos 96.000 → aparece "8,00%" e, ao clicar em "Usar", `updateTaxes` é chamado
  com `('aliquotaEfetiva', '8')` ou `'8.00'` (use o formato que `updateTaxes` já recebe dos outros campos) uma vez.
- Coleta vazia → botão desabilitado e a frase da Coleta.
- Simples, "Anexo III", receita 1.200.000 → "13,03%"; clicar grava 13.03.
- Plano antigo (efetiva vazia, ISS 5, PIS 0,65, COFINS 3, Lucro Presumido) → Detalhes aberto, e nenhum
  `updateTaxes` ao montar a tela.
- Plano novo vazio → Detalhes fechado. Alíquota 45 → aviso. "Pedir ajuda à IA" muda para a aba Sugestão.
- Os testes existentes de `Taxes.test.tsx` continuam passando (ajuste só seletor que mudou de lugar; se um teste
  existente mudar de RESULTADO, pare e reporte).

- [ ] testes falhando · implementar · suíte inteira + tsc · commit `feat: impostos em uma pergunta`
