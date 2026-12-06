import { ActionPlanCategory, ActionPlanItem, KeyResult, Month, MONTHS, MonthlyTrackingData, OKR, ScenarioProjectionData, SetorDoOkr, TaxesData, View } from '../../types';
import { resumoDoCenario } from './resumo';
import { lucroLiquidoMensal, num } from './impostos';
import { calcularForecast, LinhaDoMes, PorMes, realizadoDoMes } from './forecast';
import { idsValidos } from './lancamentoDoMes';
import { descidaDaMeta, entradaDaDescida, IdDaDescida, metaSegura, PlanoParaPonte, totalDoAno } from './orcamentoPelaMeta';

export const SETORES_DO_OKR: { id: SetorDoOkr; nome: string }[] = [
    { id: 'comercial', nome: 'Comercial' },
    { id: 'marketing', nome: 'Marketing' },
    { id: 'pessoas', nome: 'Pessoas' },
    { id: 'financeiro', nome: 'Financeiro' },
    { id: 'operacao', nome: 'Operação' },
];

export const ehSetorDoOkr = (v: unknown): v is SetorDoOkr => SETORES_DO_OKR.some(s => s.id === v);

/** Categoria do plano de ação mais próxima do setor do OKR; sem setor, "Estratégico". */
export const categoriaDoSetor = (setor: SetorDoOkr | undefined): ActionPlanCategory => {
    switch (setor) {
        case 'comercial': return 'Comercial';
        case 'marketing': return 'Marketing';
        case 'pessoas': return 'Pessoas';
        case 'financeiro': return 'Financeiro';
        case 'operacao': return 'Operacional';
        default: return 'Estratégico';
    }
};

const positivo = (v: unknown): number | null => {
    const n = num(v);
    return Number.isFinite(n) && n > 0 ? n : null;
};

/**
 * Os OKRs por setor que a meta pede. Sem meta de receita, nada. Resultado-chave só nasce de número > 0:
 * o sistema não inventa alvo. Ids determinísticos para que montar de novo atualize em vez de duplicar.
 */
// Texto ou número gravado: só o positivo vale (objeto estranho não chega a String()).
const positivoGravado = (v: unknown): number | null => {
    if (typeof v !== 'number' && typeof v !== 'string') return null;
    const n = typeof v === 'number' ? v : parseFloat(v);
    return Number.isFinite(n) && n > 0 ? n : null;
};

/** Soma das contratações planejadas (newHires) de todos os departamentos; nenhuma: null. */
const contratacoesDoAno = (plano: PlanoParaPonte): number | null => {
    const lista: unknown = plano.planData?.hiringProjection;
    const soma = (Array.isArray(lista) ? lista : []).reduce((s: number, d: unknown) => s + (ehObjeto(d) ? positivoGravado(d.newHires) ?? 0 : 0), 0);
    return soma > 0 && Number.isFinite(soma) ? soma : null;
};

// A projeção gravada só com números e textos, para o resumoDoCenario não tropeçar em objeto estranho.
const projecaoSegura = (p: unknown): Partial<ScenarioProjectionData> => {
    if (!ehObjeto(p)) return {};
    const saida: Record<string, unknown> = {};
    for (const [chave, v] of Object.entries(p)) {
        if (Array.isArray(v)) saida[chave] = v.filter(ehObjeto).map(i => ({ ...i, values: soPrimitivos(i.values) }));
        else if (ehObjeto(v)) saida[chave] = soPrimitivos(v);
    }
    return saida as Partial<ScenarioProjectionData>;
};

/**
 * Margem bruta e custo variável sobre a receita do orçamento do cenário base, pelas mesmas fontes do
 * resumoDoCenario (custos = variáveis + impostos sobre vendas). Sem receita no orçamento: null.
 */
export function orcamentoDoCenarioBase(projecao: unknown): { margemBrutaPct: number; custoVariavelPct: number } | null {
    const r = resumoDoCenario(projecaoSegura(projecao));
    const receita = MONTHS.reduce((s, m) => s + (r.receita[m] ?? 0), 0);
    const custos = MONTHS.reduce((s, m) => s + (r.custos[m] ?? 0), 0);
    if (!(receita > 0) || !Number.isFinite(receita) || !Number.isFinite(custos)) return null;
    const custoVariavelPct = custos * 100 / receita;
    if (!Number.isFinite(custoVariavelPct)) return null;
    return { margemBrutaPct: 100 - custoVariavelPct, custoVariavelPct };
}

export function okrsDasMetas(plano: PlanoParaPonte, anoPlano: number, receitaBase: number, turnoverBasePct?: number | null, projecaoBase?: unknown): OKR[] {
    const goals = plano.goals2026;
    const meta = totalDoAno(metaSegura(goals?.financeiras?.metaReceita));
    if (!(meta > 0)) return [];

    const descida = descidaDaMeta(entradaDaDescida(plano));
    const daDescida = (id: IdDaDescida) => positivo(descida.find(l => l.id === id)?.necessario);

    const okr = (setor: SetorDoOkr, objective: string,
        resultados: [origem: string, nome: string, alvo: number | null, unit: KeyResult['unit'], inicio?: number | null][]): OKR => ({
        id: `meta-${setor}`,
        objective,
        setor,
        origem: 'metas',
        keyResults: resultados
            .filter(([, , alvo]) => alvo !== null)
            .map(([origem, name, alvo, unit, inicio]) => ({
                id: `meta-${setor}-${origem}`, name, unit, origemDaMeta: origem,
                startValue: inicio ?? null, currentValue: null, targetValue: alvo,
                ...(alvo !== null ? { valorDeOrigem: alvo } : {}),
            })),
    });

    const lucro = positivo(goals?.financeiras?.metaLucroLiquido);
    // lucro × 100 antes de dividir: lucro absurdo vira Infinity e é descartado, não uma margem gigante.
    const margemBruta = lucro !== null ? lucro * 100 / meta : null;
    const margem = margemBruta !== null && Number.isFinite(margemBruta) ? Math.min(1000, margemBruta) : null;
    // A meta de clientes é de clientes novos por mês (como no resumo do plano): o resultado é a soma do ano.
    const novosNoAno = MONTHS.reduce((s, m) => s + Math.max(0, num(goals?.comerciais?.metaNumClientes?.[m])), 0);
    const metaTurnover = positivo(goals?.pessoas?.metaTurnover);
    const turnoverBase = positivo(turnoverBasePct);
    // Rotatividade é "quanto menos, melhor": só há de onde partir se o ano base estava acima da meta.
    const inicioTurnover = metaTurnover !== null && turnoverBase !== null && turnoverBase > metaTurnover ? turnoverBase : null;
    const orcamento = orcamentoDoCenarioBase(projecaoBase);
    // Margem negativa ou custo zero não viram alvo: o sistema não inventa meta de 0%.
    const margemBrutaOrcada = orcamento && orcamento.margemBrutaPct > 0 ? orcamento.margemBrutaPct : null;
    const custoVariavelOrcado = orcamento && orcamento.custoVariavelPct > 0 ? orcamento.custoVariavelPct : null;
    return [
        okr('comercial', `Bater a meta de faturamento de ${anoPlano}`, [
            ['receita', `Faturamento de ${anoPlano}`, meta, 'currency', positivo(receitaBase)],
            ['vendas', 'Vendas no ano', daDescida('vendas'), 'number'],
            ['ticket', 'Ticket médio por cliente ao mês', positivo(goals?.comerciais?.metaTicketMedio), 'currency'],
            ['clientes', 'Clientes novos no ano', positivo(novosNoAno), 'number'],
        ]),
        okr('marketing', 'Gerar a demanda que a meta pede', [
            ['leads', 'Leads no ano', daDescida('leads'), 'number'],
            ['verba', 'Verba de marketing do ano', daDescida('verba'), 'currency'],
        ]),
        okr('pessoas', 'Ter o time que a meta precisa', [
            ['vendedores', 'Vendedores', daDescida('vendedores'), 'number'],
            ['headcount', 'Pessoas no time', positivo(goals?.pessoas?.metaHeadcount), 'number'],
            ['turnover', 'Rotatividade (turnover) máxima', metaTurnover, 'percentage', inicioTurnover],
            ['td', 'Investimento em treinamento', positivo(goals?.pessoas?.metaInvestimentoTD), 'currency'],
            ['contratacoes', 'Contratações no ano', contratacoesDoAno(plano), 'number'],
        ]),
        okr('financeiro', 'Crescer sobrando dinheiro', [
            ['lucro', 'Lucro líquido do ano', lucro, 'currency'],
            ['margem', 'Margem (lucro ÷ faturamento)', margem, 'percentage'],
        ]),
        okr('operacao', 'Entregar o que foi vendido sem perder qualidade', [
            ['margemBruta', 'Margem bruta', margemBrutaOrcada, 'percentage'],
            ['custoVariavel', 'Custo variável sobre a receita', custoVariavelOrcado, 'percentage'],
        ]),
    ];
}

export interface FaltaParaMontar { itens: string[]; falta: string; view: View; aba?: string }

const NOME_NA_FALTA: Partial<Record<IdDaDescida, string>> = { vendas: 'vendas', leads: 'leads', verba: 'verba', vendedores: 'vendedores' };

/**
 * Os resultados que "Montar a partir das metas" não pôde criar por falta de dado, agrupados pelo que falta, com a
 * tela (e a aba) onde preencher. Sem meta de faturamento, nada: o botão nem monta.
 */
export function faltasParaMontar(plano: PlanoParaPonte, projecaoBase: unknown): FaltaParaMontar[] {
    const meta = totalDoAno(metaSegura(plano.goals2026?.financeiras?.metaReceita));
    if (!(meta > 0)) return [];
    const faltas: FaltaParaMontar[] = [];
    for (const l of descidaDaMeta(entradaDaDescida(plano))) {
        const nome = NOME_NA_FALTA[l.id];
        if (!nome || l.necessario !== null) continue;
        const grupo = faltas.find(f => f.falta === l.oQuePreencher);
        // O que pede os canais (receita, leads, verba) se preenche na aba de demanda; o resto, no funil.
        if (grupo) grupo.itens.push(nome);
        else faltas.push({ itens: [nome], falta: l.oQuePreencher, view: l.view, aba: l.oQuePreencher.includes('canais') ? 'demand' : 'funnel' });
    }
    if (contratacoesDoAno(plano) === null) {
        faltas.push({ itens: ['contratações'], falta: 'as contratações do ano (Comercial e RH)', view: 'commercial-planning', aba: 'hiring' });
    }
    if (orcamentoDoCenarioBase(projecaoBase) === null) {
        faltas.push({ itens: ['margem bruta', 'custo variável sobre a receita'], falta: 'o orçamento do cenário base (Cenários)', view: 'scenario-planning' });
    }
    return faltas;
}

/** Vendas no ano × clientes novos no ano do mesmo objetivo, quando divergem mais de 0,5% (cada venda é um cliente novo). */
export function vendasEClientesDivergem(okr: OKR | null | undefined): { vendas: number; clientes: number } | null {
    if (!ehObjeto(okr) || !Array.isArray(okr.keyResults)) return null;
    const alvo = (origem: string) => numeroGravado(okr.keyResults.find(k => ehObjeto(k) && k.origemDaMeta === origem)?.targetValue);
    const vendas = alvo('vendas');
    const clientes = alvo('clientes');
    if (vendas === null || clientes === null) return null;
    return Math.abs(vendas - clientes) > Math.max(Math.abs(vendas), Math.abs(clientes)) * 0.005 ? { vendas, clientes } : null;
}

const tituloComparavel = (v: unknown) => (typeof v === 'string' ? v.trim().toLowerCase() : '');

/** Já existe objetivo com este título (sem diferença de espaços nas pontas e de maiúsculas)? */
export const jaEhOkr = (okrs: unknown, titulo: string): boolean => {
    const procurado = tituloComparavel(titulo);
    return procurado !== '' && (Array.isArray(okrs) ? okrs : []).some(o => ehObjeto(o) && tituloComparavel(o.objective) === procurado);
};

/**
 * O OKR que nasceu de um objetivo das Metas (mesmo título), com quantos resultados-chave tem e quantas ações do
 * plano de ação estão ligadas a ele. null quando o objetivo ainda não é OKR. Dado estragado conta como ausente.
 */
export function situacaoDoObjetivo(okrs: unknown, acoes: unknown, titulo: string): { okrId: string; resultados: number; acoes: number } | null {
    const procurado = tituloComparavel(titulo);
    if (!procurado) return null;
    const okr = (Array.isArray(okrs) ? okrs : []).find(o => ehObjeto(o) && tituloComparavel(o.objective) === procurado) as Record<string, unknown> | undefined;
    if (!okr) return null;
    const okrId = typeof okr.id === 'string' ? okr.id : '';
    const resultados = Array.isArray(okr.keyResults) ? okr.keyResults.filter(ehObjeto).length : 0;
    const ligadas = okrId ? (Array.isArray(acoes) ? acoes : []).filter(a => ehObjeto(a) && a.okrId === okrId).length : 0;
    return { okrId, resultados, acoes: ligadas };
}

/** Os OKRs que as metas dão hoje para este plano: a mesma chamada no botão "Montar" e no aviso da tela. */
export const okrsDasMetasDoPlano = (plano: PlanoParaPonte, anoPlano: number, turnoverBasePct?: number | null, projecaoBase?: unknown): OKR[] =>
    okrsDasMetas(plano, anoPlano, totalDoAno(plano.planData?.financialSheet?.receitaBruta?.values2025), turnoverBasePct, projecaoBase);

/**
 * Junta os OKRs das metas aos que o aluno já tem. Os atuais ficam na ordem; no OKR de mesmo id, só alvo e início
 * dos resultados de mesma origem mudam (valor atual, nomes e responsável ficam) e os resultados que faltam são
 * acrescentados. OKRs novos vão para o fim. Nunca remove.
 */
export function mesclarOkrs(atuais: OKR[], novos: OKR[]): OKR[] {
    const lista = Array.isArray(atuais) ? atuais : [];
    const idsAtuais = new Set(lista.map(o => o?.id));
    const mesclados = lista.map(atual => {
        const novo = novos.find(n => n.id === atual?.id);
        if (!novo) return atual;
        const krsAtuais = Array.isArray(atual.keyResults) ? atual.keyResults : [];
        const usados = new Set<string>();
        const keyResults = krsAtuais.map(k => {
            // Mesmo número de origem, ou o mesmo resultado (id) que tinha perdido a origem e a recuperou.
            const n = novo.keyResults.find(x => !usados.has(x.id) && ((k?.origemDaMeta && x.origemDaMeta === k.origemDaMeta) || x.id === k?.id));
            if (n) {
                usados.add(n.id);
                const origem = numeroGravado(k?.valorDeOrigem);
                // Alvo ainda igual ao número de onde veio (não foi editado): acompanha a meta, como antes.
                if (origem !== null && mesmoNumero(k?.targetValue, origem)) {
                    // Meta sem início (ex.: sem ano base) não apaga o início que o aluno digitou.
                    return { ...k, targetValue: n.targetValue, startValue: n.startValue ?? k.startValue, origemDaMeta: n.origemDaMeta, valorDeOrigem: n.valorDeOrigem };
                }
                // Alvo editado à mão, ou plano antigo sem a origem gravada: o alvo fica, e a diferença vira aviso
                // na tela, que só troca com o clique em "Atualizar". No plano antigo a origem continua desconhecida:
                // adotar o alvo como origem deixaria a remontagem seguinte sobrescrever um alvo que pode ser digitado.
                return { ...k, origemDaMeta: n.origemDaMeta };
            }
            // O número de origem deixou de existir: o resultado fica como está (alvo e origem), e a tela avisa que
            // a meta de onde ele veio não existe mais; se o número voltar, o resultado volta a acompanhá-lo.
            return k;
        });
        keyResults.push(...novo.keyResults.filter(n => !usados.has(n.id)));
        return { ...atual, setor: atual.setor ?? novo.setor, origem: atual.origem ?? novo.origem, keyResults };
    });
    return [...mesclados, ...novos.filter(n => !idsAtuais.has(n.id))];
}

export interface ResultadoDesatualizado {
    okrId: string;
    krId: string;
    /**
     * mudou: a meta mudou desde que o resultado foi montado. semOrigem: plano antigo, sem o valor de origem
     * gravado, com alvo diferente do que a meta dá hoje. sumiu: a meta de onde o número veio não existe mais.
     */
    tipo: 'mudou' | 'semOrigem' | 'sumiu';
    /** Valor da meta quando o resultado foi montado ou atualizado; null se desconhecido. */
    era: number | null;
    /** Valor que a meta dá hoje; null se ela não existe mais. */
    agora: number | null;
    /** Alvo do resultado, quando diferente de `era` (no "semOrigem", o alvo que está lá); senão null. */
    digitado: number | null;
}

/**
 * Resultados das metas cujo número de origem mudou, é desconhecido e difere do de hoje, ou deixou de existir.
 * `novos` é o que okrsDasMetas dá hoje. Só lê.
 */
export function resultadosDesatualizados(okrs: OKR[] | null | undefined, novos: OKR[]): ResultadoDesatualizado[] {
    if (!Array.isArray(okrs)) return [];
    return okrs.flatMap(o => {
        if (!ehObjeto(o) || !Array.isArray(o.keyResults)) return [];
        const novo = novos.find(n => n.id === o.id);
        return o.keyResults.flatMap((k): ResultadoDesatualizado[] => {
            if (!ehObjeto(k) || typeof k.origemDaMeta !== 'string' || !k.origemDaMeta) return [];
            const era = numeroGravado(k.valorDeOrigem);
            const n = novo?.keyResults.find(x => x.origemDaMeta === k.origemDaMeta);
            const agora = numeroGravado(n?.targetValue);
            const alvo = numeroGravado(k.targetValue);
            if (agora === null) return [{ okrId: o.id, krId: k.id, tipo: 'sumiu', era, agora: null, digitado: null }];
            if (era === null) {
                return alvo !== null && mesmoNumero(alvo, agora) ? [] : [{ okrId: o.id, krId: k.id, tipo: 'semOrigem', era: null, agora, digitado: alvo }];
            }
            if (mesmoNumero(era, agora)) return [];
            return [{ okrId: o.id, krId: k.id, tipo: 'mudou', era, agora, digitado: alvo !== null && !mesmoNumero(alvo, era) ? alvo : null }];
        });
    });
}

// Origens que somam o ano (o realizado é o acumulado de janeiro até o último mês): o progresso parte do zero.
const ORIGENS_ACUMULADAS = new Set(['receita', 'lucro', 'vendas', 'leads', 'contratacoes', 'verba', 'clientes']);

/** Origens que o sistema ainda não mede no ano do plano: a tela diz "ainda não medido" em vez de mostrar 0. */
export const ORIGENS_AINDA_NAO_MEDIDAS: ReadonlySet<string> = new Set(['ticket', 'clientes']);

/** O resultado das metas é um total acumulado no ano (faturamento, lucro, vendas, leads, contratações, verba, clientes novos)? */
export const ehAcumuladoNoAno = (kr: Partial<KeyResult> | null | undefined): boolean =>
    ehObjeto(kr) && typeof kr.origemDaMeta === 'string' && ORIGENS_ACUMULADAS.has(kr.origemDaMeta);

/**
 * Progresso de 0 a 100. Acumulado no ano: atual ÷ alvo (o início gravado é o ano passado e não entra). Nível e
 * resultado digitado à mão: do início ao alvo, e ao contrário quando o alvo é menor ("quanto menos, melhor").
 * Sem atual (vazio, NaN ou dado estragado): 0, para que o vazio não vire 100% num "quanto menos, melhor".
 */
export function progressoDoResultado(kr: Partial<KeyResult> | null | undefined, atual: unknown): number {
    const corrente = numeroGravado(atual);
    if (corrente === null || !ehObjeto(kr)) return 0;
    const alvo = numeroGravado(kr.targetValue) ?? 0;
    const inicio = ehAcumuladoNoAno(kr) ? 0 : numeroGravado(kr.startValue) ?? 0;
    let p = 0;
    if (alvo > inicio) p = ((corrente - inicio) / (alvo - inicio)) * 100;
    else if (alvo < inicio) p = ((inicio - corrente) / (inicio - alvo)) * 100;
    return Number.isFinite(p) ? Math.max(0, Math.min(100, p)) : 0;
}

/**
 * O clique em "Atualizar": troca alvo, início e valor de origem dos resultados desatualizados pedidos (todos,
 * sem `krIds`). Valor atual, nome e o resto ficam. Quem não está desatualizado sai igual.
 */
export function atualizarResultadosDaMeta(okrs: OKR[], novos: OKR[], krIds?: string[]): OKR[] {
    // Origem que sumiu não tem para onde atualizar: o aluno edita ou apaga.
    const pedidos = resultadosDesatualizados(okrs, novos).filter(d => d.tipo !== 'sumiu' && (!krIds || krIds.includes(d.krId)));
    if (pedidos.length === 0) return okrs;
    return okrs.map(o => {
        const doObjetivo = pedidos.filter(d => d.okrId === o.id);
        if (doObjetivo.length === 0) return o;
        const novo = novos.find(n => n.id === o.id)!;
        return {
            ...o,
            keyResults: o.keyResults.map(k => {
                if (!doObjetivo.some(d => d.krId === k.id)) return k;
                const n = novo.keyResults.find(x => x.origemDaMeta === k.origemDaMeta)!;
                return { ...k, targetValue: n.targetValue, startValue: n.startValue ?? k.startValue, valorDeOrigem: n.valorDeOrigem };
            }),
        };
    });
}

/** O realizado acumulado do ano do plano, pela leitura do Forecast; `ultimoMes` é o último mês lançado. */
/** `resultado` é receita − custos − despesas lançados (antes de impostos sobre o lucro), a mesma do Forecast. */
export interface RealizadoDoAno { receita: number; lucroLiquido: number; resultado?: number; ultimoMes: Month | null }

// Dado gravado: só número ou texto chega às contas do Forecast (um objeto quebraria o String() de lá).
const soPrimitivos = (v: unknown): Record<string, number | string> =>
    ehObjeto(v)
        ? Object.fromEntries(Object.entries(v).filter(([, x]) => typeof x === 'string' || (typeof x === 'number' && Number.isFinite(x)))) as Record<string, number | string>
        : {};

/**
 * Receita e lucro líquido realizados do ano, somados dos meses lançados no Lançar o mês: a mesma leitura do
 * Forecast (realizadoDoMes + calcularForecast). Nenhum mês lançado: null. Só lê; nada grava.
 */
export function realizadoDoAnoDoPlano(
    tracking: Partial<Record<Month, MonthlyTrackingData>> | null | undefined,
    projecao: ScenarioProjectionData | null | undefined,
    taxes: Partial<TaxesData> | null | undefined,
): RealizadoDoAno | null {
    const trackingSeguro = ehObjeto(tracking) ? tracking : {};
    const idsVariaveis = idsValidos(ehObjeto(projecao) ? projecao.customCustosVariaveis : undefined);
    const idsFixos = idsValidos(ehObjeto(projecao) ? projecao.customCustosFixos : undefined);
    const realizado = MONTHS.reduce((acc, m) => {
        const mes = (trackingSeguro as Record<string, unknown>)[m];
        acc[m] = ehObjeto(mes) ? realizadoDoMes(soPrimitivos(mes) as unknown as MonthlyTrackingData, idsVariaveis, idsFixos) : null;
        return acc;
    }, {} as PorMes<LinhaDoMes | null>);
    const impostos = soPrimitivos(taxes) as Partial<TaxesData>;
    const f = calcularForecast({
        orcamento: {} as PorMes<LinhaDoMes>, realizado,
        lucroLiquido: (receita, resultado) => lucroLiquidoMensal(impostos, receita, resultado),
    });
    if (f.ultimoMes === null) return null;
    return { receita: f.realizado.receita, lucroLiquido: f.realizado.lucroLiquido, resultado: f.realizado.resultado, ultimoMes: f.ultimoMes };
}

/**
 * O realizado de um resultado das metas: faturamento e lucro acumulados do ano, e a margem (lucro ÷ faturamento
 * acumulados). Outras origens, resultado manual, nenhum mês lançado ou margem sem receita: null.
 */
export function realizadoDoResultado(kr: Partial<KeyResult> | null | undefined, r: RealizadoDoAno | null): number | null {
    if (!r || r.ultimoMes === null || !ehObjeto(kr)) return null;
    const receita = numeroGravado(r.receita);
    const lucro = numeroGravado(r.lucroLiquido);
    switch (kr.origemDaMeta) {
        case 'receita': return receita;
        case 'lucro': return lucro;
        case 'margem': {
            if (receita === null || lucro === null || receita <= 0) return null;
            const m = lucro * 100 / receita;
            return Number.isFinite(m) ? m : null;
        }
        // Ticket e clientes novos do ano do plano não são lançados em lugar nenhum (o Lançar o mês só guarda
        // dinheiro): ficam "ainda não medido", sem inventar fonte.
        default: return null;
    }
}

const ehObjeto = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const idValido = (v: unknown): v is string => typeof v === 'string' && v.length > 0;
// Número gravado no banco: só número finito conta; texto, objeto ou lixo é "sem número".
const numeroGravado = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
// A meta de receita é a soma de 12 meses: a soma em ponto flutuante não pode virar "a meta mudou".
const mesmoNumero = (a: unknown, b: number): boolean => {
    const x = numeroGravado(a);
    return x !== null && Math.abs(x - b) <= Math.max(1e-6, Math.abs(b) * 1e-9);
};

/**
 * OKRs lidos do banco ou vindos da IA: descarta o que não é objeto, dá id a quem não tem (sem id, editar um
 * mexeria em todos os outros sem id) e tira setor fora da lista. OKR já válido sai igual.
 */
export function okrsSeguros(lido: unknown, novoId: () => string): OKR[] {
    if (!Array.isArray(lido)) return [];
    return lido.filter(ehObjeto).map(o => {
        const { setor, ...resto } = o as unknown as OKR;
        const id = idValido(o.id) ? o.id : novoId();
        const keyResults = Array.isArray(o.keyResults)
            ? (o.keyResults as unknown[]).filter(ehObjeto).map(k => (idValido(k.id) ? k : { ...k, id: novoId() }) as unknown as KeyResult)
            : [];
        return {
            ...resto,
            id,
            ...(ehSetorDoOkr(setor) ? { setor } : {}),
            keyResults,
        } as OKR;
    });
}

/** Ações lidas do banco: descarta o que não é objeto e dá id a quem não tem. */
export function acoesSeguras(lido: unknown, novoId: () => string): ActionPlanItem[] {
    if (!Array.isArray(lido)) return [];
    return lido.filter(ehObjeto).map(a => (idValido(a.id) ? a : { ...a, id: novoId() }) as unknown as ActionPlanItem);
}
