import {
    MONTHS, CustomLineItem, CustomProjectionLineItem, FinancialSheetData, Goals2026, MonthlyData, PlanData,
    ScenarioProjectionData, TaxesData, View,
} from '../../types';
import { projetarCenario } from './cenario';
import { aliquotaDoAnoDoPlano, num } from './impostos';

const mesesComZero = (): MonthlyData => MONTHS.reduce((acc, m) => ({ ...acc, [m]: 0 }), {} as MonthlyData);

export const totalDoAno = (valores: MonthlyData | undefined): number =>
    MONTHS.reduce((s, m) => s + num(valores?.[m]), 0);

/** Reparte a meta do ano pelos meses no desenho do ano base. */
export function distribuirMeta(metaAnual: number, receitaBase: MonthlyData | undefined): MonthlyData {
    const meta = num(metaAnual);
    if (meta <= 0) return mesesComZero();
    const comReceita = MONTHS.filter(m => num(receitaBase?.[m]) > 0);
    if (comReceita.length === 0) {
        return MONTHS.reduce((acc, m) => ({ ...acc, [m]: meta / 12 }), {} as MonthlyData);
    }
    // Mês sem receita no ano base (empresa que abriu no meio do ano) recebe a média dos meses com receita.
    const media = comReceita.reduce((s, m) => s + num(receitaBase?.[m]), 0) / comReceita.length;
    const desenho = MONTHS.reduce((acc, m) => {
        const v = num(receitaBase?.[m]);
        return { ...acc, [m]: v > 0 ? v : media };
    }, {} as MonthlyData);
    const totalDesenho = totalDoAno(desenho);
    return MONTHS.reduce((acc, m) => ({ ...acc, [m]: meta * num(desenho[m]) / totalDesenho }), {} as MonthlyData);
}

/** Projeção em que a receita é a meta. Custos fixos como em projetarCenario (crescimento 0). */
export function projetarPelaMeta(
    base: FinancialSheetData,
    metaReceita: MonthlyData,
    inflacaoPct: number,
    taxes: Partial<TaxesData>,
    anoPlano: number,
    custoContratacoes?: MonthlyData,
): ScenarioProjectionData {
    // Fixos e folha pela regra de sempre: só a receita e o que anda com ela mudam neste modo.
    const fixos = projetarCenario(base, 0, inflacaoPct, taxes, anoPlano, custoContratacoes);
    const receitaBruta = MONTHS.reduce((acc, m) => ({ ...acc, [m]: num(metaReceita?.[m]) }), {} as MonthlyData);
    const aliquota = aliquotaDoAnoDoPlano(taxes, anoPlano, base) / 100;
    const impostosSobreFaturamento = MONTHS.reduce(
        (acc, m) => ({ ...acc, [m]: num(receitaBruta[m]) * aliquota }), {} as MonthlyData,
    );

    // Custo variável = meta × (peso da linha sobre a receita do ano base). Sem receita base, não há peso: 0.
    const receitaAnualBase = totalDoAno(base.receitaBruta?.values2025);
    const proporcional = (dados: MonthlyData | undefined): MonthlyData => {
        const peso = receitaAnualBase > 0 ? totalDoAno(dados) / receitaAnualBase : 0;
        return MONTHS.reduce((acc, m) => ({ ...acc, [m]: num(receitaBruta[m]) * peso }), {} as MonthlyData);
    };
    const proporcionalItens = (itens: CustomLineItem[] | undefined): CustomProjectionLineItem[] =>
        (itens || []).map(item => ({ id: item.id, name: item.name, values: proporcional(item.values2025) }));

    return {
        ...fixos,
        receitaBruta,
        impostosSobreFaturamento,
        cmv: proporcional(base.cmv?.values2025),
        comissoes: proporcional(base.comissoes?.values2025),
        fretes: proporcional(base.fretes?.values2025),
        customCustosVariaveis: proporcionalItens(base.customCustosVariaveis),
    };
}

export type IdDaAlavanca = 'mercado' | 'preco' | 'clientesNovos' | 'clientesPerdidos' | 'produtividade';
export interface LinhaDaPonte { id: IdDaAlavanca; rotulo: string; valor: number; temDado: boolean; explicacao: string; view: View }
export interface EntradaDaPonte {
    receitaBase: number;
    meta: number;
    crescimentoMercadoPct: number | null;
    reajusteMedioPct: number | null;
    /** Soma anual de leads × conversão × ticket dos Drivers. */
    receitaDeClientesNovos: number | null;
    clientesPerdidosNoAno: number | null;
    mediaDeClientesAtivos: number | null;
    ganhoDeProdutividadePct: number | null;
}
export interface Ponte { receitaBase: number; linhas: LinhaDaPonte[]; entregue: number; meta: number; faltaExplicar: number; semHistorico: boolean }

const temNumero = (v: number | null | undefined): v is number => v !== null && v !== undefined && Number.isFinite(v);
const pct = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 1 });

export function ponteDaMeta(e: EntradaDaPonte): Ponte {
    const receitaBase = num(e.receitaBase);
    const meta = num(e.meta);
    const semHistorico = receitaBase <= 0;
    const linha = (id: IdDaAlavanca, rotulo: string, view: View, valor: number | null, explicacao: string): LinhaDaPonte =>
        // O sistema não chuta: sem dado (ou sem ano base para aplicar o dado), a linha vale 0 e pede preenchimento.
        semHistorico || valor === null
            ? { id, rotulo, view, valor: 0, temDado: false, explicacao: '' }
            : { id, rotulo, view, valor, temDado: true, explicacao };

    const perdidosOk = temNumero(e.clientesPerdidosNoAno) && temNumero(e.mediaDeClientesAtivos) && e.mediaDeClientesAtivos > 0;
    const perdidos = perdidosOk
        ? Math.max(-receitaBase, -receitaBase * (e.clientesPerdidosNoAno as number) / (e.mediaDeClientesAtivos as number))
        : null;
    const retencao = perdidosOk ? 100 - (e.clientesPerdidosNoAno as number) / (e.mediaDeClientesAtivos as number) * 100 : 0;

    const linhas: LinhaDaPonte[] = [
        linha('mercado', 'Mercado', 'strategic-analysis',
            temNumero(e.crescimentoMercadoPct) ? receitaBase * e.crescimentoMercadoPct / 100 : null,
            `mercado ${num(e.crescimentoMercadoPct) < 0 ? 'encolhe' : 'cresce'} ${pct(Math.abs(num(e.crescimentoMercadoPct)))}% ao ano`),
        linha('preco', 'Preço', 'scenario-planning',
            temNumero(e.reajusteMedioPct) ? receitaBase * e.reajusteMedioPct / 100 : null,
            `reajuste médio de ${pct(num(e.reajusteMedioPct))}%`),
        linha('clientesNovos', 'Clientes novos', 'commercial-planning',
            temNumero(e.receitaDeClientesNovos) ? e.receitaDeClientesNovos : null,
            'leads × conversão × ticket médio'),
        linha('clientesPerdidos', 'Clientes perdidos', 'data-collection', perdidos,
            `retenção de ${pct(Math.max(0, retencao))}%`),
        linha('produtividade', 'Produtividade', 'commercial-planning',
            temNumero(e.ganhoDeProdutividadePct) ? receitaBase * e.ganhoDeProdutividadePct / 100 : null,
            `ganho da equipe de ${pct(num(e.ganhoDeProdutividadePct))}%`),
    ];
    const entregue = receitaBase + linhas.reduce((s, l) => s + l.valor, 0);
    return { receitaBase, linhas, entregue, meta, faltaExplicar: meta - entregue, semHistorico };
}

/** O que a ponte precisa do plano salvo; a tela e a trilha leem pelo mesmo caminho. */
export interface PlanoParaPonte { planData?: Partial<PlanData> | null; goals2026?: Partial<Goals2026> | null }

export function entradaDaPonte(plano: PlanoParaPonte): EntradaDaPonte {
    const p = plano.planData;
    const drivers = p?.commercialPlanning?.driverBasedPlanning;
    // Mesma conta da tela Comercial (Drivers): a taxa de conversão é guardada em %.
    const receitaDeClientesNovos = MONTHS.reduce((s, m) =>
        s + num(drivers?.leadsQualificados?.[m]) * num(drivers?.taxaConversao?.[m]) / 100 * num(drivers?.ticketMedio?.[m]), 0);
    const clientes = p?.commercial?.clientes;
    const perdidosLancados = MONTHS.filter(m => temNumero(clientes?.clientesPerdidos?.[m]));
    const ativos = MONTHS.map(m => num(clientes?.totalClientesAtivos?.[m])).filter(v => v > 0);
    // Mercado e produtividade nascem 0 de fábrica: zero não prova que alguém preencheu.
    const naoZero = (v: unknown) => (temNumero(v as number) && v !== 0 ? v as number : null);
    const reajuste = p?.orcamentoPelaMeta?.reajusteMedioPct;
    return {
        receitaBase: totalDoAno(p?.financialSheet?.receitaBruta?.values2025),
        meta: totalDoAno(plano.goals2026?.financeiras?.metaReceita),
        crescimentoMercadoPct: naoZero(p?.marketAnalysis?.marketCompetition?.taxaCrescimentoMercado),
        reajusteMedioPct: temNumero(reajuste) ? reajuste : null,
        receitaDeClientesNovos: receitaDeClientesNovos !== 0 ? receitaDeClientesNovos : null,
        clientesPerdidosNoAno: perdidosLancados.length > 0
            ? perdidosLancados.reduce((s, m) => s + num(clientes?.clientesPerdidos?.[m]), 0) : null,
        mediaDeClientesAtivos: ativos.length > 0 ? ativos.reduce((s, v) => s + v, 0) / ativos.length : null,
        ganhoDeProdutividadePct: naoZero(p?.analysis?.peopleAnalytics?.productivityGainFactor),
    };
}

// Abaixo de 0,5% da meta, a diferença é arredondamento de quem planeja, não um buraco no plano.
export const metaEstaExplicada = (ponte: Ponte): boolean =>
    ponte.meta > 0 && Math.abs(ponte.faltaExplicar) < ponte.meta * 0.005;

export interface Fechamento { lucro: number; margemPct: number | null; metaLucro: number | null; falta: number | null; fecha: boolean | null }

export function fechamentoDaMeta(lucroProjetado: number, receitaProjetada: number, metaLucro: number | null): Fechamento {
    const lucro = num(lucroProjetado);
    const receita = num(receitaProjetada);
    const margemPct = receita > 0 ? lucro / receita * 100 : null;
    if (!temNumero(metaLucro) || metaLucro <= 0) return { lucro, margemPct, metaLucro: null, falta: null, fecha: null };
    return { lucro, margemPct, metaLucro, falta: Math.max(0, metaLucro - lucro), fecha: lucro >= metaLucro };
}
