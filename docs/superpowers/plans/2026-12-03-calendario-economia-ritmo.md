# Calendário, economia e ritmo diário (entrega 4 de "tudo conectado")

> **Para quem executa:** use superpowers:executing-plans, tarefa por tarefa. Passos com `- [ ]`.

**Spec:** `docs/superpowers/specs/2026-12-03-tudo-conectado-design.md`, "Entrega 4" (aprovada pelo Leonardo em
2026-12-03). **Ramo:** `feat/calendario-economia-ritmo`. **Nível:** Estrutural + Sensível (`usePlanData.tsx`,
`src/services/`, chamada a serviço externo).

**Pedido, nas palavras dele:** "Quero uma aba de economia com a tendência de juros, Selic, oportunidade, previsão
de tempo para o ano, feriados, dias úteis, datas importantes, que tudo isso conta para o faturamento. Quero uma
aba também para bater o faturamento: quanto eu tenho que fazer por dia, de acordo com os dias úteis, e quanto por
hora, e calcular também com base nas minhas metas comerciais."

**Objetivo:** duas telas novas, "Calendário e economia" e "Ritmo: quanto por dia", alimentadas por contas puras.

**Arquitetura:** `src/utils/calculos/calendario.ts` (feriados e dias úteis, conta determinística, sem rede),
`src/utils/calculos/ritmo.ts` (meta por dia e por hora), `src/services/bancoCentral.ts` (busca Selic, IPCA,
dólar e a previsão do Focus nas APIs públicas do Banco Central, direto do navegador). Um bloco novo e opcional
`planData.calendario`. Nenhuma conta existente muda.

## Restrições globais

- **Plano existente abre com os mesmos números.** O "252 dias úteis" do funil (`salesFunnel.workingDays`) não é
  alterado sozinho: a tela oferece "usar N dias úteis do calendário" e o aluno clica.
- **Sem dado, não inventa.** Mês sem meta usa o orçamento e diz isso; sem os dois, pede a meta.
- **Rede:** só GET, sem credenciais, sem nenhum dado do usuário na URL, só para `api.bcb.gov.br` e
  `olinda.bcb.gov.br`. Tempo máximo de 10 s. Resposta validada (número finito, data válida) antes de usar.
  Falhou: mostra o último valor guardado com a data, ou "não foi possível buscar; digite o valor". Nada da
  resposta vai para `dangerouslySetInnerHTML`. Sem chamada automática ao abrir o app: só ao abrir a tela, e no
  máximo uma vez por dia (guarda a data da consulta).
- "Previsão do tempo para o ano" não existe como dado confiável: a tela diz isso em uma linha e mostra os meses
  fortes e fracos do próprio negócio (campo do levantamento, `planData.levantamento`, e a receita do ano base por mês).
- Texto livre do aluno: aparado, até 80 caracteres por nome de data, até 60 datas.
- Admin vendo plano de cliente: mesma regra das outras gravações do hook.
- Ambiente: `npx -y -p node@24 node node_modules/vitest/vitest.mjs run <arquivos>` e
  `npx -y -p node@24 node node_modules/typescript/bin/tsc --noEmit`. `usePlanData.tsx` só por faixa de linhas. Um
  comando por chamada. Arquivos com " 2" no nome são lixo do iCloud. Teste só vale visto falhando. Testes de
  serviço com `fetch` falso; nenhum teste chama a rede.

## Foco da revisão

1. Feriado que cai no fim de semana não desconta dia útil; feriado marcado duas vezes (nacional + do aluno na
   mesma data) desconta uma vez.
2. Empresa que abre sábado (6 dias) ou todos os dias (7): os dias úteis seguem os dias de funcionamento.
3. Mês corrente em andamento: "faltam N dias úteis" conta de hoje (inclusive) ao fim do mês; no último dia
   útil já passado, N = 0 e a tela não divide por zero.
4. API do Banco Central fora do ar, lenta, ou devolvendo formato diferente: a tela continua usável.
5. Ano do plano bissexto e Páscoa em março: Carnaval, Sexta-feira Santa e Corpus Christi nas datas certas.

---

### Tarefa 1: calendário (conta pura)

**Arquivos:** `src/utils/calculos/calendario.ts` + teste; `src/types.ts`.

```ts
export interface DataMarcada { id: string; data: string /* AAAA-MM-DD */; nome: string; tipo: 'feriado' | 'data' }
export interface CalendarioDoPlano { diasPorSemana: number /* 1..7, padrão 5 */; horasPorDia: number /* 1..24, padrão 8 */;
  contarPontosFacultativos: boolean; datas: DataMarcada[]; economia?: EconomiaGuardada }
export function pascoa(ano: number): Date;
export function feriadosNacionais(ano: number): { data: string; nome: string; facultativo: boolean }[];
export function datasDoComercio(ano: number): { data: string; nome: string }[];
export function diasUteisPorMes(ano: number, cal: Partial<CalendarioDoPlano> | undefined): Record<Month, number>;
export function diasUteisRestantes(hoje: Date, cal: Partial<CalendarioDoPlano> | undefined): number; // de hoje ao fim do mês
```

- Nacionais fixos: 1/1, 21/4, 1/5, 7/9, 12/10, 2/11, 15/11, 20/11 (Consciência Negra, nacional desde 2024), 25/12.
  Móvel: Sexta-feira Santa (Páscoa − 2). Pontos facultativos (só contam se `contarPontosFacultativos`): segunda e
  terça de Carnaval (Páscoa − 48 e − 47) e Corpus Christi (Páscoa + 60).
- Dias de funcionamento: 5 = segunda a sexta; 6 = segunda a sábado; 7 = todos; menos que 5 = os primeiros N a
  partir de segunda. Feriado em dia de funcionamento desconta 1.
- Comércio: Dia do Consumidor 15/3, Dia das Mães (2º domingo de maio), Dia dos Namorados 12/6, Dia dos Pais (2º
  domingo de agosto), Dia das Crianças 12/10, Black Friday (4ª sexta de novembro), Natal 25/12.
- Exemplos: Páscoa 2027 = 28/3/2027; 2026 = 5/4/2026; 2024 = 31/3/2024. Sexta-feira Santa 2027 = 26/3. Carnaval
  2027 = 8 e 9/2. Corpus Christi 2027 = 27/5. Dia das Mães 2027 = 9/5. Black Friday 2027 = 26/11. Janeiro de
  2027 com 5 dias/semana = 20 dias úteis (21 de segunda a sexta menos 1/1, sexta). Escreva os outros 11 meses de
  2027 à mão no teste (conte no calendário, não com a função) e o total do ano.
- Teste: 6 e 7 dias por semana; feriado do aluno num sábado com 5 dias (não desconta) e com 6 (desconta);
  data duplicada; `cal` undefined = padrão.

- [ ] testes falhando · implementar · testes + tsc · commit `feat: calendario do ano com feriados e dias uteis`

### Tarefa 2: ritmo (conta pura)

**Arquivos:** `src/utils/calculos/ritmo.ts` + teste.

```ts
export interface RitmoDoMes { mes: Month; alvo: number; origem: 'meta' | 'orcamento' | 'nenhuma'; diasUteis: number;
  porDia: number | null; porHora: number | null; vendasPorDia: number | null; leadsPorDia: number | null; porVendedorPorDia: number | null }
export function ritmoDoAno(e: { meta: MonthlyData | undefined; orcamento: MonthlyData | undefined; diasUteis: Record<Month, number>;
  horasPorDia: number; ticketMedio: number | null; taxaConversaoPct: number | null; vendedores: number | null }): RitmoDoMes[];
export function ritmoDoQueFalta(alvoDoMes: number, realizadoAteAgora: number, diasUteisRestantes: number): { falta: number; porDia: number | null };
```

- `porDia = alvo ÷ diasUteis`; `porHora = porDia ÷ horasPorDia`; `vendasPorDia = porDia ÷ ticket`;
  `leadsPorDia = vendasPorDia ÷ (conversão/100)`; `porVendedorPorDia = porDia ÷ vendedores`. Divisor ausente ou
  zero → null (nunca Infinity/NaN).
- Exemplos: alvo 132.000, 21 dias, 8 h → 6.285,71 por dia e 785,71 por hora. Ticket 1.000 → 6,29 vendas/dia;
  conversão 20% → 31,43 leads/dia; 3 vendedores → 2.095,24 por vendedor por dia. Faltam: alvo 132.000,
  realizado 80.000, 6 dias → 52.000 e 8.666,67/dia; 0 dias → `porDia` null; realizado acima do alvo → falta 0.

- [ ] testes falhando · implementar · testes + tsc · commit `feat: ritmo por dia e por hora`

### Tarefa 3: economia (Banco Central)

**Arquivos:** `src/services/bancoCentral.ts` + teste (com `fetch` falso).

```ts
export interface Indicador { valor: number; data: string /* AAAA-MM-DD */ }
export interface EconomiaGuardada { consultadoEm: string; selic?: Indicador; ipca12m?: Indicador; dolar?: Indicador;
  focus?: { ano: number; ipca?: Indicador; selic?: Indicador; pib?: Indicador; cambio?: Indicador } }
export async function buscarEconomia(anoPlano: number, buscar?: typeof fetch): Promise<EconomiaGuardada>;
```

- SGS (CORS aberto, conferido em 2026-12-03): `https://api.bcb.gov.br/dados/serie/bcdata.sgs.<codigo>/dados/ultimos/1?formato=json`
  → `[{"data":"09/12/2026","valor":"13.75"}]`. Códigos: 432 (meta Selic, % a.a.), 13522 (IPCA acumulado em 12
  meses, %), 1 (dólar comercial venda, R$).
- Focus (CORS conferido): `https://olinda.bcb.gov.br/olinda/servico/Expectativas/versao/v1/odata/ExpectativasMercadoAnuais`
  com `$top=1`, `$filter=Indicador eq '<I>' and DataReferencia eq '<ano>'`, `$orderby=Data desc`, `$format=json`,
  `$select=Indicador,Data,DataReferencia,Mediana` → `{"value":[{"Indicador":"IPCA","Data":"2026-11-27","DataReferencia":"2027","Mediana":5.1885}]}`.
  Indicadores: `IPCA`, `Selic`, `PIB Total`, `Câmbio`.
- Cada indicador é independente: um que falha fica ausente, os outros entram (`Promise.allSettled`). Tudo falhou →
  lança erro com mensagem em português. Valor validado: finito, Selic/IPCA entre -50 e 200, dólar entre 0,1 e 100.

- [ ] testes falhando · implementar · testes + tsc · commit `feat: indicadores do Banco Central`

### Tarefa 4: as duas telas

**Arquivos:** `src/components/CalendarioEEconomia.tsx`, `src/components/RitmoDiario.tsx` + testes;
`src/hooks/usePlanData.tsx` (`updateCalendario`, normalização do bloco ao ler), `src/types.ts` (`View` ganha
`'calendario-economia'` e `'ritmo-diario'`), `Sidebar.tsx` (os dois itens depois de "Metas"), `AreaDoPlano.tsx`.

**Calendário e economia:**
1. "Como a sua empresa funciona": dias por semana e horas por dia (pré-preenchidos, sem gravar, com o que veio no
   levantamento: `campo/dias-de-funcionamento-por-semana` e `campo/horas-de-funcionamento-por-dia` da aba
   `1-empresa`; botão "usar" grava) e a caixa "contar Carnaval e Corpus Christi como folga".
2. O ano em 12 cartões: dias úteis do mês, feriados e datas do comércio do mês; total do ano; ao lado, "o plano
   comercial usa N dias úteis" com o botão "Usar os N do calendário" (grava `salesFunnel.workingDays`).
3. "Feriados da sua cidade e datas do seu setor": lista para acrescentar (data, nome, feriado ou data importante).
4. Economia: Selic, inflação de 12 meses e dólar de hoje, e o que o mercado espera para {anoPlano} (Focus), cada um
   com a data. Uma frase por indicador dizendo o que muda no plano ("juro alto encarece empréstimo e parcelamento";
   "a inflação esperada é o piso do seu reajuste de preço"). Botão "Usar X% como inflação prevista nas Metas"
   (chama `updateInflation`). Botão "Atualizar". Sem rede: último valor guardado + data, ou campos em branco.
5. "Clima e sazonalidade": a linha sobre previsão do tempo e os meses fortes e fracos (levantamento + receita do
   ano base por mês, em barras simples).

**Ritmo: quanto por dia:** tabela de 12 meses (alvo, de onde vem, dias úteis, por dia, por hora, vendas por dia,
leads por dia, por vendedor) + total; no topo, o cartão do mês corrente quando o ano do plano é o ano corrente:
"Faltam R$ X em N dias úteis: R$ Y por dia", usando o realizado do mês (`realizadoDoMes` de
`src/utils/calculos/forecast.ts`). Fora do ano do plano, o cartão mostra o primeiro mês. Ticket, conversão e
vendedores vêm das metas comerciais e do funil; o que faltar aparece como "informe em Metas" com atalho.
A tabela cabe em 1280px sem rolagem lateral (mesmo padrão da Coleta); no celular, rola.

Testes: os exemplos das tarefas 1–2 aparecendo na tela; "Usar" grava uma vez; economia com `fetch` falso (sucesso,
falha total, falha parcial); nenhum efeito de gravação ao montar; menu com os dois itens.

**Parada:** se `updateInflation` ou `salesFunnel.workingDays` tiverem efeito que mude número de plano existente
sem clique, pare e reporte.

- [ ] testes falhando · implementar · suíte inteira + tsc · commit `feat: telas de calendario, economia e ritmo`
