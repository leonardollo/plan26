# Importar o levantamento: o arquivo .xlsx inteiro, sem colar nada

> **Para quem executa:** use superpowers:executing-plans, tarefa por tarefa. Passos com `- [ ]`.

**Pedido do Leonardo (2026-12-03):** "o arquivo de importação tem que poder ser ele inteiro, não colar nada. E
preciso garantir que isso vai tá certo." A planilha sai para os alunos em 2026-12-04; o formato dela está fechado.

**Objetivo:** o aluno envia o arquivo `PLAN-levantamento-2026.xlsx` preenchido; o sistema lê as nove abas, mostra
o que entendeu e só grava depois da confirmação.

**Arquitetura:** três camadas puras em `src/utils/levantamento/` (ler o .xlsx → interpretar por chave → montar o
que vai para o plano), uma tela de prévia no molde de `src/components/ImportFromDpe.tsx`, e um aplicador em
`usePlanData.tsx` no molde de `aplicarImportacaoDpe`. Sem biblioteca nova: o .xlsx é um ZIP de XML, lido com
`DecompressionStream('deflate-raw')` e `DOMParser`.

**Nível:** Estrutural + Sensível (`src/hooks/usePlanData.tsx`). Ramo `feat/importar-levantamento`.

## O formato do arquivo (já pronto, não mudar)

- Gerador: `scripts/levantamento/gerar_modelo.py` (Python + openpyxl; leia-o: é a definição do formato).
  Planilha vazia: `public/modelos/PLAN-levantamento-2026.xlsx`.
- Toda linha de dado tem uma **chave fixa na coluna Z** (oculta). `Z1` de cada aba:
  `PLAN-LEVANTAMENTO v1;anoBase=2026;aba=<slug>`. O importador lê **pela chave**, nunca pelo texto da coluna A
  (o aluno troca nomes) nem por número de linha.
- Três tipos de chave: `mes/<seção>/<linha>` (valores em B..M = jan..dez; A = nome, que o aluno pode ter trocado);
  `campo/<nome>` (valor na coluna B); `lista/<id>` (várias linhas com a mesma chave; colunas na ordem do gerador).
- Fórmulas (totais, "Levar para o PLAN", "Conferência") **não são lidas**: o arquivo gerado não traz valor em
  cache. Os totais são somados pelo importador.
- Gabarito: `src/utils/levantamento/__fixtures__/levantamento-preenchido.xlsx` (gerado, texto embutido na célula),
  `levantamento-salvo-pelo-excel.xlsx` (o mesmo, regravado pelo Excel: textos em `sharedStrings`), e
  `levantamento-preenchido.esperado.json` (o que há em cada chave, coluna a coluna, escrito pelo gerador).

## Restrições globais

- **Em branco não apaga:** célula vazia no arquivo nunca zera nem substitui o que já está no plano.
- **Preenchido substitui o campo**, e a prévia mostra "tinha X, vai ficar Y" quando X ≠ Y e X não é vazio.
- **Listas somam:** produtos, concorrentes, SWOT, contratações, empréstimos, investimentos entram ao lado do que
  existe; item com o mesmo nome (sem diferenciar maiúsculas e acentos) é atualizado, não duplicado.
- Nada é gravado antes do "Confirmar". Arquivo com problema grave não oferece o botão.
- Tudo o que foi lido fica guardado em `planData.levantamento = { versao, anoBase, importadoEm, abas }`, inclusive
  o que ainda não tem tela (ex.: horas de funcionamento). A prévia lista esses itens como "guardado; ainda sem
  tela no PLAN". Plano antigo sem o campo abre igual (teste).
- Limites: arquivo até 5 MB; número fora de `±LIMITE_MENSAL` (de `orcamentoPelaMeta.ts`), NaN ou texto em campo
  numérico vira problema na prévia, não é gravado. Texto: aparado e cortado em 500 caracteres. Nenhum
  `dangerouslySetInnerHTML`. O arquivo é lido só no navegador; não é enviado a lugar nenhum.
- Admin vendo plano de cliente: mesma regra de `aplicarImportacaoDpe`.
- Ambiente: `npx -y -p node@24 node node_modules/vitest/vitest.mjs run <arquivos>` e
  `npx -y -p node@24 node node_modules/typescript/bin/tsc --noEmit`. `usePlanData.tsx` só por faixa de linhas.
  Um comando por chamada. Arquivos com " 2" no nome são lixo do iCloud. Teste só vale visto falhando.

## Foco da revisão

1. Arquivo salvo por Excel, Google Planilhas, Numbers ou LibreOffice: textos em `sharedStrings` ou embutidos,
   números com muitas casas (`3093.0000000000005`), célula de data, booleano, erro (`#DIV/0!`): nada disso quebra.
2. Arquivo errado: não é .xlsx, é .xlsx de outra coisa, é o levantamento de outro ano, é uma versão futura
   (`v2`), está sem uma aba: mensagem clara em português, sem gravar.
3. Aluno que preencheu só a aba 2: importa o que há, sem inventar o resto e sem apagar nada.
4. Reimportar o mesmo arquivo duas vezes: o plano fica igual ao da primeira vez (sem duplicar listas).
5. Mês preenchido pela metade (só jan–jun): os meses vazios ficam vazios, não viram zero.

---

### Tarefa 1: ler o .xlsx

**Arquivos:** `src/utils/levantamento/lerXlsx.ts` + teste.

```ts
export type ValorDeCelula = string | number | null;
export interface AbaLida { nome: string; celulas: Map<string, ValorDeCelula> }   // "B6" -> valor; sem fórmulas
export class ArquivoInvalido extends Error {}
export async function lerXlsx(arquivo: ArrayBuffer): Promise<AbaLida[]>;
```

- ZIP: ler o diretório central (fim do arquivo), entradas com método 0 (sem compressão) e 8 (deflate).
- `xl/workbook.xml` + `xl/_rels/workbook.xml.rels` dão nome → arquivo da aba. `xl/sharedStrings.xml` se existir
  (texto pode vir em vários `<t>` dentro de `<r>`). Célula: `t="s"`, `t="inlineStr"`, `t="str"`, `t="b"`,
  `t="e"` (vira null), sem `t` (número). Célula com `<f>` é ignorada (null).
- Testes: os dois fixtures dão o mesmo resultado; ZIP corrompido, arquivo de texto e .docx renomeado lançam
  `ArquivoInvalido`.

- [ ] testes falhando · implementar · testes + tsc · commit `feat: leitor de xlsx sem biblioteca`

### Tarefa 2: interpretar por chave

**Arquivos:** `src/utils/levantamento/interpretar.ts` + teste.

```ts
export interface LinhaLida { chave: string; nome: string | null; colunas: Record<string, ValorDeCelula> } // "A".."Y"
export interface Levantamento {
  versao: string; anoBase: number;
  abas: Record<string, { campos: Record<string, LinhaLida>; listas: Record<string, LinhaLida[]> }>; // por slug da aba
}
export interface Problema { gravidade: 'impede' | 'aviso'; aba?: string; onde?: string; mensagem: string }
export function interpretar(abas: AbaLida[], anoBaseDoPlano: number): { levantamento: Levantamento | null; problemas: Problema[] };
```

- `impede`: sem a marca `PLAN-LEVANTAMENTO` em nenhuma aba; versão diferente de `v1`; aba de dados faltando.
- `aviso`: `anoBase` do arquivo ≠ o do plano ("este levantamento é de 2026 e o plano aberto usa 2027");
  texto em célula numérica; linhas de lista totalmente vazias são descartadas em silêncio.
- **Teste-gabarito (o que garante):** para os dois fixtures, cada chave e cada coluna de
  `levantamento-preenchido.esperado.json` aparece no `Levantamento` com o mesmo valor (números com tolerância de
  0,005), e não há chave no arquivo que o JSON não tenha. Mais: toda chave que a Tarefa 3 consome existe na
  planilha vazia de `public/modelos/` (teste que lê o arquivo de verdade), para o gerador e o importador nunca
  se desencontrarem.

- [ ] testes falhando · implementar · testes + tsc · commit `feat: interpreta o levantamento por chave`

### Tarefa 3: do levantamento para o plano

**Arquivos:** `src/utils/levantamento/paraOPlano.ts` + teste. Leia `src/types.ts` e `src/services/dpeImport.ts`
(`PatchPlano`, `ItemRelatorio`, e como ele monta cada bloco) antes: reaproveite `PatchPlano` e `ItemRelatorio`,
estendendo-os só com o que faltar.

```ts
export interface ItemDaPrevia extends ItemRelatorio { antes?: string; depois?: string; situacao: 'novo' | 'substitui' | 'igual' | 'guardado' }
export interface ResultadoDoLevantamento {
  patch: PatchPlano; goals2026: Partial<Goals2026>; impostos: Partial<TaxesData>;   // use o tipo real de taxes
  extras: { reajusteMedioPct?: number; contratacoes: ...; emprestimos: ...; investimentosPlanejados: ...; canais: ... };
  previa: ItemDaPrevia[]; resumoPorAba: { aba: string; preenchidos: number; total: number }[];
}
export function levantamentoParaOPlano(lev: Levantamento, plano: PlanData, metas: Goals2026, impostos: TaxesData): ResultadoDoLevantamento;
```

Para onde vai cada coisa (o que não estiver aqui e não tiver campo óbvio em `types.ts` fica só em
`planData.levantamento`, situação `guardado`):

| Aba | Destino |
|---|---|
| 1. Empresa | `companyProfile` (nome, CNPJ, ramo); `taxes` (regime, anexo, alíquota média → o campo que `aliquotaDoAnoDoPlano` lê; total pago no ano anterior) |
| 2. Financeiro | `financialSheet`: cada uma das 10 linhas do sistema = soma, mês a mês, das linhas da seção (Receita, Impostos, CMV, Comissões, Fretes, Folha, Aluguel, Operacionais, Marketing, Administrativo). Mês sem nenhuma linha preenchida na seção fica ausente. "Outros custos fixos" preenchidos viram `customCustosFixos` com o nome digitado. A seção "Fora da operação" fica guardada. Importar a aba 2 limpa a marca de estimativa das linhas que vieram (como `semOsCampos` faz no DPE) |
| 3. Produtos e clientes | `productPortfolio` (nome, receita, custo, quantidade); o resto guardado ou no campo equivalente, se houver |
| 4. Comercial | `commercial.clientes`, `funilComercial`, `pipeline` mês a mês; canais → canais de demanda do planejamento comercial, se o tipo comportar (verba, leads, receita esperada), senão guardado; time de vendas → campos equivalentes do funil, se houver |
| 5. Pessoas | `people.headcount`, `custos`, `treinamento`, `clima`; setores → "atuais" do plano de contratações por departamento, se o tipo comportar |
| 6. Marketing | `marketing.investimentos` e `performance` |
| 7. Caixa e dívidas | `investment` (capital de giro, prazos, saldo, financiamento); empréstimos e investimentos planejados → `investment2026` |
| 8. Mercado | análise de mercado (tamanho, crescimento, nº de concorrentes, diferencial), concorrentes, SWOT |
| 9. Metas | `goals2026`: meta de receita distribuída com `distribuirMeta` (de `orcamentoPelaMeta.ts`) pelo desenho do ano base lido na aba 2; lucro, clientes, ticket, inflação, rotatividade, T&D, objetivos; reajuste → `orcamentoPelaMeta.reajusteMedioPct`; contratações → plano de contratações |

Exemplos (viram testes):
- Aba 2 com "Produto 1" jan = 50.000 e "Produto 2" jan = 500 → `receitaBruta.jan` = 50.500. Folha com 6 linhas de
  100 em jan → `folhaPagamento.jan` = 600.
- Só jan–jun preenchidos → `receitaBruta` tem 6 meses; jul–dez ausentes.
- Plano já com `aluguel.jan = 3.000` e arquivo com a seção Aluguel vazia → aluguel intocado, sem item na prévia.
- Plano com `aluguel.jan = 3.000` e arquivo com 3.500 → prévia "tinha 3.000, vai ficar 3.500", situação `substitui`.
- Produto "Consulta" já no portfólio e "consulta" no arquivo → atualizado, não duplicado.
- Meta de 1.500.000 com aba 2 preenchida → 12 meses somando 1.500.000, no desenho da receita do ano base.

**Parada:** se um destino da tabela exigir mudar uma conta existente ou um tipo de forma incompatível com planos
salvos, não mude: guarde em `levantamento` e reporte.

- [ ] testes falhando · implementar · testes + tsc · commit `feat: levantamento vira alteração do plano`

### Tarefa 4: aplicar no plano

**Arquivos:** `src/types.ts`, `src/hooks/usePlanData.tsx` (ao lado de `aplicarImportacaoDpe`, ~linha 1682) + teste
do hook no padrão existente.

`aplicarLevantamento(resultado: ResultadoDoLevantamento, bruto: Levantamento): void`: uma única atualização de
estado (planData, metas e impostos coerentes); junta bloco a bloco como o DPE faz; grava `planData.levantamento`.
Testes: aplicar duas vezes dá o mesmo plano; plano sem `levantamento` abre igual; zerar o plano apaga o campo.

- [ ] testes falhando · implementar · testes + tsc · commit `feat: aplica o levantamento no plano`

### Tarefa 5: a tela

**Arquivos:** `src/components/ImportarLevantamento.tsx` + teste; `View` ganha `'importar-levantamento'`; item no
menu logo acima de "Importar diagnóstico" (mesmo grupo); rota em `AreaDoPlano.tsx`; na Coleta de Dados, um
botão "Enviar o levantamento (.xlsx)" ao lado do de importar planilha; na trilha, a etapa "Números" oferece o atalho.

1. **Baixar:** "Ainda não tem a planilha? Baixe o levantamento" (link para `/modelos/PLAN-levantamento-2026.xlsx`).
2. **Enviar:** área de soltar arquivo + botão "Escolher arquivo" (`accept=".xlsx"`).
3. **Prévia**, antes de gravar: problemas no topo (os que impedem em vermelho, sem botão de confirmar); um cartão
   por aba com "N de M campos preenchidos"; a lista do que entra, do que substitui (antes → depois) e do que fica
   só guardado; e o resumo do ano calculado do arquivo (receita, impostos, custos variáveis, custos fixos,
   resultado), com a frase "Confira com a aba Conferência da sua planilha".
4. **Confirmar** grava e mostra "Levantamento importado" com atalho para a Coleta; **Cancelar** não grava nada.

Testes: fixture preenchido → prévia mostra os totais do ano esperados e o botão; confirmar chama
`aplicarLevantamento` uma vez; arquivo inválido → mensagem e sem botão; cancelar não chama.

- [ ] testes falhando · implementar · testes + tsc · commit `feat: tela de importar o levantamento`

## Paradas

- Não mexer em `supabase/`, nem no formato da planilha, nem em `scripts/levantamento/gerar_modelo.py` (se achar
  defeito no formato, pare e reporte: a planilha já foi enviada aos alunos).
- Se qualquer teste existente mudar de resultado, parar e reportar.
