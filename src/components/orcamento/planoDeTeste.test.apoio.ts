// Plano falso dos testes da tela de orçamento: receita de 1,2 mi no ano base e meta de 1,5 mi em 2027.
export const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
export const doze = (v: number) => Object.fromEntries(MESES.map(m => [m, v]));
const vazia = () => ({ values2025: {} });

export const folhaDeTeste = (o: Record<string, any> = {}) => ({
    receitaBruta: { values2025: doze(100000) }, impostosSobreFaturamento: vazia(), folhaPagamento: { values2025: doze(30000) },
    aluguel: vazia(), despesasOperacionais: vazia(), marketingFixo: vazia(), administrativo: vazia(), customCustosFixos: [],
    cmv: { values2025: doze(60000) }, comissoes: vazia(), fretes: vazia(), customCustosVariaveis: [], ...o,
});

const projecaoVazia = () => ({
    receitaBruta: {}, impostosSobreFaturamento: {}, folhaPagamento: {}, aluguel: {}, despesasOperacionais: {},
    marketingFixo: {}, administrativo: {}, customCustosFixos: [], cmv: {}, comissoes: {}, fretes: {}, customCustosVariaveis: [],
});

/** Todas as alavancas da ponte preenchidas: 48 mil + 72 mil + 162 mil − 60 mil + 24 mil; falta 54 mil. */
export function planoDeTeste(extra: Record<string, any> = {}) {
    const { planData, ...resto } = extra;
    return {
        anoPlano: 2027, anoBase: 2026, planoDeCliente: null,
        planData: {
            financialSheet: folhaDeTeste(),
            marketAnalysis: { marketCompetition: { taxaCrescimentoMercado: 4 } },
            orcamentoPelaMeta: { reajusteMedioPct: 6 },
            // 90 leads × 20% × 9.000 = 162.000 em janeiro.
            commercialPlanning: { driverBasedPlanning: { leadsQualificados: { jan: 90 }, taxaConversao: { jan: 20 }, clientesRecorrentes: {}, ticketMedio: { jan: 9000 } } },
            commercial: { clientes: { totalClientesAtivos: doze(100), novosClientes: {}, clientesPerdidos: { jan: 5 } } },
            analysis: { strategicScore: { total: 0, components: [] }, peopleAnalytics: { productivityGainFactor: 2, projectedRevenue: 0 } },
            scenariosInputMode: { Otimista: 'percentage', Conservador: 'meta', Disruptivo: 'percentage' },
            scenarioRelatedData: {
                Otimista: { decisionTriggers: '', strategicActions: '', scenarioAnalysis: '' },
                Conservador: { decisionTriggers: '', strategicActions: '', scenarioAnalysis: '' },
                Disruptivo: { decisionTriggers: '', strategicActions: '', scenarioAnalysis: '' },
            },
            investment: undefined, investment2026: undefined,
            ...planData,
        },
        goals2026: { inflacaoPrevista: 0, financeiras: { metaReceita: doze(125000), metaMargemEbitda: 0, metaLucroLiquido: 200000 } },
        scenarios2026: {
            Otimista: { growthPercentage: 20, projection: projecaoVazia() },
            // Receita 1,5 mi, CMV 50%, folha 30 mil/mês, Simples a 0%: lucro 32,5 mil/mês = 390 mil no ano (margem 26%).
            Conservador: { growthPercentage: 10, projection: { ...projecaoVazia(), receitaBruta: doze(125000), cmv: doze(62500), folhaPagamento: doze(30000) } },
            Disruptivo: { growthPercentage: -5, projection: projecaoVazia() },
        },
        taxes: { regimeTributario: 'Simples Nacional', simplesNacional: 0 },
        updateGoal: () => {}, updateReajusteMedio: () => {}, updateScenarioInputMode: () => {},
        ...resto,
    } as any;
}
