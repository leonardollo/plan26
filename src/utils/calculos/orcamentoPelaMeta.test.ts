import { describe, it, expect } from 'vitest';
import { MONTHS, FinancialSheetData, MonthlyData, TaxesData } from '../../types';
import { projetarCenario } from './cenario';
import {
    distribuirMeta, totalDoAno, projetarPelaMeta, ponteDaMeta, fechamentoDaMeta, EntradaDaPonte, entradaDaPonte, crescimentoEfetivoPct, metaAtiva,
    verbaDeMarketingDosCanais, descidaDaMeta, entradaDaDescida, EntradaDaDescida, LinhaDaDescida,
} from './orcamentoPelaMeta';

const ANO = 2026;
const mesesIguais = (valor: number): MonthlyData =>
    MONTHS.reduce((acc, m) => ({ ...acc, [m]: valor }), {} as MonthlyData);
const linha = (valor: number) => ({ values2025: mesesIguais(valor) });
const vazia = () => ({ values2025: {} as MonthlyData });

const baseDeExemplo = (): FinancialSheetData => ({
    receitaBruta: linha(100000),
    impostosSobreFaturamento: linha(6000),
    folhaPagamento: linha(30000),
    aluguel: linha(10000),
    despesasOperacionais: vazia(),
    marketingFixo: vazia(),
    administrativo: vazia(),
    customCustosFixos: [{ id: 'f1', name: 'Software', values2025: mesesIguais(2000) }],
    cmv: linha(40000),
    comissoes: linha(5000),
    fretes: vazia(),
    customCustosVariaveis: [{ id: 'v1', name: 'Embalagem', values2025: mesesIguais(1000) }],
});
const simples: Partial<TaxesData> = { regimeTributario: 'Simples Nacional', simplesNacional: 6 };

const semNumeroQuebrado = (dados: MonthlyData) =>
    MONTHS.forEach(m => expect(Number.isFinite(dados[m])).toBe(true));

describe('totalDoAno', () => {
    it('soma os 12 meses, ignorando vazios', () => {
        expect(totalDoAno(mesesIguais(10))).toBe(120);
        expect(totalDoAno({ jan: 5, fev: null } as MonthlyData)).toBe(5);
        expect(totalDoAno(undefined)).toBe(0);
    });
});

describe('distribuirMeta', () => {
    it('no desenho do ano base: soma igual à meta', () => {
        const base = { ...mesesIguais(90000), dez: 210000 } as MonthlyData; // 11 × 90 mil + 210 mil = 1,2 mi
        const d = distribuirMeta(1_500_000, base);
        expect(d.jan).toBeCloseTo(1_500_000 * 90000 / 1_200_000);
        expect(d.dez).toBeCloseTo(1_500_000 * 210000 / 1_200_000);
        expect(totalDoAno(d)).toBeCloseTo(1_500_000, 2);
    });

    it('ano base sem receita: 12 partes iguais', () => {
        for (const base of [mesesIguais(0), undefined, {} as MonthlyData]) {
            const d = distribuirMeta(1_500_000, base);
            MONTHS.forEach(m => expect(d[m]).toBeCloseTo(125000));
        }
    });

    it('meses zerados recebem a média dos meses com receita, e tudo soma a meta', () => {
        const base = MONTHS.reduce((acc, m, i) => ({ ...acc, [m]: i < 6 ? 0 : 100000 }), {} as MonthlyData);
        const d = distribuirMeta(1_500_000, base);
        MONTHS.forEach(m => expect(d[m]).toBeCloseTo(125000));
        expect(totalDoAno(d)).toBeCloseTo(1_500_000, 2);
    });

    it('meta zero, negativa ou NaN: todos os meses 0', () => {
        for (const meta of [0, -10, NaN]) {
            const d = distribuirMeta(meta, mesesIguais(100));
            MONTHS.forEach(m => expect(d[m]).toBe(0));
        }
    });
});

describe('projetarPelaMeta', () => {
    const meta = { ...mesesIguais(125000), jan: 150000 } as MonthlyData;

    it('receita é a meta; impostos sobre a meta pela alíquota do ano do plano', () => {
        const p = projetarPelaMeta(baseDeExemplo(), meta, 4.5, simples, ANO);
        expect(p.receitaBruta).toEqual(meta);
        expect(p.impostosSobreFaturamento.jan).toBeCloseTo(9000);
        expect(p.impostosSobreFaturamento.fev).toBeCloseTo(7500);
    });

    it('custos variáveis na proporção do ano base: CMV 40% de 150 mil = 60 mil', () => {
        const p = projetarPelaMeta(baseDeExemplo(), meta, 4.5, simples, ANO);
        expect(p.cmv.jan).toBeCloseTo(60000);
        expect(p.comissoes.jan).toBeCloseTo(7500);
        expect(p.fretes.jan).toBe(0);
        expect(p.customCustosVariaveis[0]).toMatchObject({ id: 'v1', name: 'Embalagem' });
        expect(p.customCustosVariaveis[0].values.jan).toBeCloseTo(1500);
    });

    it('custos fixos e folha iguais aos de projetarCenario com crescimento 0', () => {
        const custo = MONTHS.reduce((acc, m, i) => ({ ...acc, [m]: i >= 6 ? 10000 : 0 }), {} as MonthlyData);
        const p = projetarPelaMeta(baseDeExemplo(), meta, 4.5, simples, ANO, custo);
        const ref = projetarCenario(baseDeExemplo(), 0, 4.5, simples, ANO, custo);
        expect(p.folhaPagamento).toEqual(ref.folhaPagamento);
        expect(p.aluguel).toEqual(ref.aluguel);
        expect(p.despesasOperacionais).toEqual(ref.despesasOperacionais);
        expect(p.marketingFixo).toEqual(ref.marketingFixo);
        expect(p.administrativo).toEqual(ref.administrativo);
        expect(p.customCustosFixos).toEqual(ref.customCustosFixos);
    });

    it('ano base sem receita: custos variáveis 0, sem NaN nem Infinity', () => {
        const base = baseDeExemplo();
        base.receitaBruta = vazia();
        const p = projetarPelaMeta(base, meta, 4.5, simples, ANO);
        [p.receitaBruta, p.impostosSobreFaturamento, p.cmv, p.comissoes, p.fretes, p.folhaPagamento, p.aluguel,
            p.customCustosVariaveis[0].values].forEach(semNumeroQuebrado);
        expect(p.cmv.jan).toBe(0);
    });

    it('meta com meses vazios: esses meses valem 0, sem NaN', () => {
        const p = projetarPelaMeta(baseDeExemplo(), { jan: 100000 } as MonthlyData, 4.5, simples, ANO);
        expect(p.receitaBruta.fev).toBe(0);
        [p.receitaBruta, p.cmv, p.impostosSobreFaturamento].forEach(semNumeroQuebrado);
    });
});

describe('ponteDaMeta', () => {
    const exemplo = (ajuste: Partial<EntradaDaPonte> = {}): EntradaDaPonte => ({
        receitaBase: 1_200_000, meta: 1_500_000,
        crescimentoMercadoPct: 4, reajusteMedioPct: 6, receitaDeClientesNovos: 162_000,
        clientesPerdidosNoAno: 8, mediaDeClientesAtivos: 100, ganhoDeProdutividadePct: 2,
        ...ajuste,
    });
    const valor = (p: ReturnType<typeof ponteDaMeta>, id: string) => p.linhas.find(l => l.id === id)!.valor;
    const fechaASoma = (p: ReturnType<typeof ponteDaMeta>) =>
        expect(p.linhas.reduce((s, l) => s + l.valor, 0) + p.faltaExplicar).toBeCloseTo(p.meta - p.receitaBase, 6);

    it('exemplo: 48 mil + 72 mil + 162 mil − 96 mil + 24 mil; falta 90 mil', () => {
        const p = ponteDaMeta(exemplo());
        expect(valor(p, 'mercado')).toBeCloseTo(48000);
        expect(valor(p, 'preco')).toBeCloseTo(72000);
        expect(valor(p, 'clientesNovos')).toBeCloseTo(162000);
        expect(valor(p, 'clientesPerdidos')).toBeCloseTo(-96000);
        expect(valor(p, 'produtividade')).toBeCloseTo(24000);
        expect(p.entregue).toBeCloseTo(1_410_000);
        expect(p.faltaExplicar).toBeCloseTo(90000);
        expect(p.semHistorico).toBe(false);
        fechaASoma(p);
    });

    it('exemplo da spec: 5 perdidos de 100 → −60 mil; falta 54 mil', () => {
        const p = ponteDaMeta(exemplo({ clientesPerdidosNoAno: 5 }));
        expect(valor(p, 'clientesPerdidos')).toBeCloseTo(-60000);
        expect(p.entregue).toBeCloseTo(1_446_000);
        expect(p.faltaExplicar).toBeCloseTo(54000);
        fechaASoma(p);
    });

    it('a ordem das linhas e a tela de cada uma', () => {
        const p = ponteDaMeta(exemplo());
        expect(p.linhas.map(l => [l.id, l.view])).toEqual([
            ['mercado', 'strategic-analysis'],
            ['preco', 'scenario-planning'],
            ['clientesNovos', 'commercial-planning'],
            ['clientesPerdidos', 'data-collection'],
            ['produtividade', 'commercial-planning'],
        ]);
        p.linhas.forEach(l => { expect(l.temDado).toBe(true); expect(l.rotulo).not.toBe(''); });
    });

    it('mercado encolhendo tira receita', () => {
        expect(valor(ponteDaMeta(exemplo({ crescimentoMercadoPct: -5 })), 'mercado')).toBeCloseTo(-60000);
    });

    it('linha sem dado vale 0 e temDado falso', () => {
        const p = ponteDaMeta(exemplo({
            crescimentoMercadoPct: null, reajusteMedioPct: null, receitaDeClientesNovos: null, ganhoDeProdutividadePct: null,
        }));
        ['mercado', 'preco', 'clientesNovos', 'produtividade'].forEach(id => {
            const l = p.linhas.find(x => x.id === id)!;
            expect(l.valor).toBe(0);
            expect(l.temDado).toBe(false);
        });
        fechaASoma(p);
    });

    it('clientes perdidos sem um dos dados ou com média 0: zero e sem dado', () => {
        for (const ajuste of [{ clientesPerdidosNoAno: null }, { mediaDeClientesAtivos: null }, { mediaDeClientesAtivos: 0 }]) {
            const l = ponteDaMeta(exemplo(ajuste)).linhas.find(x => x.id === 'clientesPerdidos')!;
            expect(l.valor).toBe(0);
            expect(l.temDado).toBe(false);
        }
    });

    it('perdidos maiores que a média: limitado a −receita base', () => {
        expect(valor(ponteDaMeta(exemplo({ clientesPerdidosNoAno: 300 })), 'clientesPerdidos')).toBeCloseTo(-1_200_000);
    });

    it('meta menor que o ano passado: falta negativo (sobra), e a soma fecha', () => {
        const p = ponteDaMeta(exemplo({ meta: 1_000_000 }));
        expect(p.faltaExplicar).toBeCloseTo(-410_000);
        fechaASoma(p);
    });

    it('sem histórico: linhas zeradas sem dado, falta explicar = meta', () => {
        const p = ponteDaMeta(exemplo({ receitaBase: 0 }));
        expect(p.semHistorico).toBe(true);
        p.linhas.forEach(l => { expect(l.valor).toBe(0); expect(l.temDado).toBe(false); });
        expect(p.faltaExplicar).toBe(1_500_000);
        expect(Number.isFinite(p.entregue)).toBe(true);
    });
});

describe('fechamentoDaMeta', () => {
    it('lucro abaixo da meta: falta a diferença', () => {
        expect(fechamentoDaMeta(150_000, 1_500_000, 200_000)).toEqual({
            lucro: 150_000, margemPct: 10, metaLucro: 200_000, falta: 50_000, fecha: false,
        });
    });
    it('lucro igual ou acima: fecha, falta 0', () => {
        expect(fechamentoDaMeta(200_000, 1_000_000, 200_000)).toMatchObject({ falta: 0, fecha: true, margemPct: 20 });
        expect(fechamentoDaMeta(250_000, 1_000_000, 200_000)).toMatchObject({ falta: 0, fecha: true });
    });
    it('sem meta de lucro (null ou ≤ 0): falta e fecha null', () => {
        expect(fechamentoDaMeta(100, 1000, null)).toMatchObject({ metaLucro: null, falta: null, fecha: null });
        expect(fechamentoDaMeta(100, 1000, 0)).toMatchObject({ falta: null, fecha: null });
    });
    it('receita zero: margem null', () => {
        expect(fechamentoDaMeta(-100, 0, 50).margemPct).toBeNull();
    });
});

describe('entradaDaPonte', () => {
    const plano = (planData: Record<string, any> = {}, metaReceita: MonthlyData = mesesIguais(125000)) => ({
        planData: { financialSheet: baseDeExemplo(), ...planData } as any,
        goals2026: { financeiras: { metaReceita, metaMargemEbitda: 0, metaLucroLiquido: 0 } } as any,
    });

    it('plano recém-criado: só receita base e meta; o resto sem dado', () => {
        const e = entradaDaPonte(plano({
            marketAnalysis: { marketCompetition: { taxaCrescimentoMercado: 0 } },
            commercialPlanning: { driverBasedPlanning: { leadsQualificados: {}, taxaConversao: {}, clientesRecorrentes: {}, ticketMedio: {} } },
            commercial: { clientes: { totalClientesAtivos: {}, novosClientes: {}, clientesPerdidos: {} } },
            analysis: { peopleAnalytics: { productivityGainFactor: 0, projectedRevenue: 0 } },
        }));
        expect(e).toEqual({
            receitaBase: 1_200_000, meta: 1_500_000, crescimentoMercadoPct: null, reajusteMedioPct: null,
            receitaDeClientesNovos: null, clientesPerdidosNoAno: null, mediaDeClientesAtivos: null, ganhoDeProdutividadePct: null,
        });
    });

    it('plano antigo sem os blocos: sem erro, tudo sem dado', () => {
        const e = entradaDaPonte({ planData: null, goals2026: null });
        expect(e.receitaBase).toBe(0);
        expect(e.meta).toBe(0);
        expect(e.receitaDeClientesNovos).toBeNull();
    });

    it('lê mercado, reajuste, drivers (conversão em %), clientes e produtividade', () => {
        const e = entradaDaPonte(plano({
            marketAnalysis: { marketCompetition: { taxaCrescimentoMercado: 4 } },
            orcamentoPelaMeta: { reajusteMedioPct: 6 },
            // 100 leads × 15% × 900 = 13.500 em jan e fev; os outros meses sem dado.
            commercialPlanning: { driverBasedPlanning: {
                leadsQualificados: { jan: 100, fev: 100 }, taxaConversao: { jan: 15, fev: 15 },
                clientesRecorrentes: { jan: 50 }, ticketMedio: { jan: 900, fev: 900 },
            } },
            // Média como no resumo do ano base: todo mês lançado, zero incluído: (90 + 110 + 0) ÷ 3.
            commercial: { clientes: { totalClientesAtivos: { jan: 90, fev: 110, mar: 0 }, clientesPerdidos: { jan: 3, fev: 5 } } },
            analysis: { peopleAnalytics: { productivityGainFactor: 2, projectedRevenue: 0 } },
        }));
        expect(e.crescimentoMercadoPct).toBe(4);
        expect(e.reajusteMedioPct).toBe(6);
        expect(e.receitaDeClientesNovos).toBeCloseTo(27000);
        expect(e.clientesPerdidosNoAno).toBe(8);
        expect(e.mediaDeClientesAtivos).toBeCloseTo(200 / 3);
        expect(e.ganhoDeProdutividadePct).toBe(2);
    });

    it('reajuste digitado como 0 é dado (não reajustar), mercado encolhendo também', () => {
        const e = entradaDaPonte(plano({
            orcamentoPelaMeta: { reajusteMedioPct: 0 },
            marketAnalysis: { marketCompetition: { taxaCrescimentoMercado: -3 } },
        }));
        expect(e.reajusteMedioPct).toBe(0);
        expect(e.crescimentoMercadoPct).toBe(-3);
    });
});

describe('clientes perdidos (revisão)', () => {
    const base: EntradaDaPonte = {
        receitaBase: 1_200_000, meta: 1_500_000, crescimentoMercadoPct: null, reajusteMedioPct: null,
        receitaDeClientesNovos: null, clientesPerdidosNoAno: 0, mediaDeClientesAtivos: 100, ganhoDeProdutividadePct: null,
    };
    it('zero perdidos: sem dado e valor +0, nunca −0', () => {
        const l = ponteDaMeta(base).linhas.find(x => x.id === 'clientesPerdidos')!;
        expect(l.temDado).toBe(false);
        expect(Object.is(l.valor, 0)).toBe(true);
    });
    it('perdidos lançados como zero no plano: sem dado', () => {
        const e = entradaDaPonte({ planData: { financialSheet: baseDeExemplo(), commercial: { clientes: { totalClientesAtivos: mesesIguais(100), clientesPerdidos: { jan: 0 } } } } as any });
        expect(e.clientesPerdidosNoAno).toBeNull();
        expect(e.mediaDeClientesAtivos).toBe(100);
    });
    it('clientes ativos todos zero: média sem dado', () => {
        const e = entradaDaPonte({ planData: { commercial: { clientes: { totalClientesAtivos: mesesIguais(0), clientesPerdidos: { jan: 3 } } } } as any });
        expect(e.mediaDeClientesAtivos).toBeNull();
        expect(e.clientesPerdidosNoAno).toBe(3);
    });
});

describe('metaAtiva e crescimentoEfetivoPct', () => {
    it('meta ativa só no modo meta com meta > 0', () => {
        expect(metaAtiva('meta', mesesIguais(10))).toBe(true);
        expect(metaAtiva('meta', {})).toBe(false);
        expect(metaAtiva('meta', mesesIguais(-10))).toBe(false);
        expect(metaAtiva('percentage', mesesIguais(10))).toBe(false);
        expect(metaAtiva(undefined, mesesIguais(10))).toBe(false);
    });
    it('fora do modo meta devolve exatamente o crescimento de hoje', () => {
        expect(crescimentoEfetivoPct('percentage', mesesIguais(125000), 1_200_000, 21.3)).toBe(21.3);
        expect(crescimentoEfetivoPct('manual', mesesIguais(125000), 1_200_000, 8.5)).toBe(8.5);
        expect(crescimentoEfetivoPct('meta', {}, 1_200_000, 8.5)).toBe(8.5);
    });
    it('meta ativa: meta ÷ receita base − 1', () => {
        expect(crescimentoEfetivoPct('meta', mesesIguais(125000), 1_200_000, 8.5)).toBeCloseTo(25);
        expect(crescimentoEfetivoPct('meta', mesesIguais(90000), 1_200_000, 8.5)).toBeCloseTo(-10);
    });
    it('meta ativa sem receita base: null', () => {
        expect(crescimentoEfetivoPct('meta', mesesIguais(125000), 0, 8.5)).toBeNull();
    });
});

describe('limites (revisão de segurança)', () => {
    const finitos = (d: MonthlyData) => MONTHS.forEach(m => expect(Number.isFinite(d[m])).toBe(true));
    it('meta mensal acima de 1e12 vira 1e12; negativa vira 0', () => {
        const p = projetarPelaMeta(baseDeExemplo(), { ...mesesIguais(1e308), fev: -500 } as MonthlyData, 4.5, simples, ANO);
        expect(p.receitaBruta.jan).toBe(1e12);
        expect(p.receitaBruta.fev).toBe(0);
        [p.receitaBruta, p.cmv, p.impostosSobreFaturamento, p.customCustosVariaveis[0].values].forEach(finitos);
    });
    it('ano base com meses de 1e308: nada sai NaN ou Infinity', () => {
        const base = baseDeExemplo();
        base.receitaBruta = linha(1e308);
        base.cmv = linha(1e308);
        const p = projetarPelaMeta(base, mesesIguais(100000), 4.5, simples, ANO);
        [p.receitaBruta, p.cmv, p.comissoes, p.impostosSobreFaturamento].forEach(finitos);
        finitos(distribuirMeta(1_500_000, linha(1e308).values2025));
        finitos(distribuirMeta(1e308, mesesIguais(100)));
        const e = entradaDaPonte({ planData: { financialSheet: base } as any, goals2026: { financeiras: { metaReceita: mesesIguais(1e308) } } as any });
        expect(Number.isFinite(e.receitaBase)).toBe(true);
        expect(e.meta).toBe(12e12);
        const ponte = ponteDaMeta({ ...e, crescimentoMercadoPct: 4, reajusteMedioPct: 6 });
        [ponte.entregue, ponte.faltaExplicar, ...ponte.linhas.map(l => l.valor)].forEach(v => expect(Number.isFinite(v)).toBe(true));
        const c = crescimentoEfetivoPct("meta", mesesIguais(1e308), 1e-300, 0);
        expect(c === null || Number.isFinite(c)).toBe(true);
    });
    it('percentuais da ponte limitados a [−100, 1000]', () => {
        const p = ponteDaMeta({
            receitaBase: 1000, meta: 2000, crescimentoMercadoPct: 1e6, reajusteMedioPct: -500,
            receitaDeClientesNovos: null, clientesPerdidosNoAno: null, mediaDeClientesAtivos: null, ganhoDeProdutividadePct: 2000,
        });
        const valor = (id: string) => p.linhas.find(l => l.id === id)!.valor;
        expect(valor('mercado')).toBe(10000);
        expect(valor('preco')).toBe(-1000);
        expect(valor('produtividade')).toBe(10000);
    });
    it('lista de custos personalizados que não é lista: tratada como vazia', () => {
        const base = { ...baseDeExemplo(), customCustosVariaveis: {} as any };
        expect(projetarPelaMeta(base, mesesIguais(100000), 4.5, { ...simples }, ANO).customCustosVariaveis).toEqual([]);
    });
});

describe('verba de marketing dos canais (entrega 2)', () => {
    const comCanais = (channels: unknown) => ({ commercialPlanning: { demandPlanning: { channels, analysis: '' } } } as any);
    const baseComMarketing = (): FinancialSheetData => ({ ...baseDeExemplo(), marketingFixo: linha(5000) });

    it('soma só as verbas positivas e finitas dos canais', () => {
        expect(verbaDeMarketingDosCanais(comCanais([
            { id: 'a', name: 'Google', budget: 80000, leads: 5000, expectedRevenue: 0 },
            { id: 'b', name: 'Insta', budget: 40000, leads: 3000, expectedRevenue: 0 },
            { id: 'c', name: 'Zero', budget: 0, leads: 0, expectedRevenue: 0 },
            { id: 'd', name: 'Nulo', budget: null, leads: 0, expectedRevenue: 0 },
            { id: 'e', name: 'Negativo', budget: -5000, leads: 0, expectedRevenue: 0 },
            { id: 'f', name: 'Apagado', budget: NaN, leads: 0, expectedRevenue: 0 },
            { id: 'g', name: 'Infinito', budget: Infinity, leads: 0, expectedRevenue: 0 },
        ]))).toBe(120000);
    });

    it('lista que não é lista, ou plano sem comercial: 0', () => {
        expect(verbaDeMarketingDosCanais(comCanais({}))).toBe(0);
        expect(verbaDeMarketingDosCanais(comCanais(null))).toBe(0);
        expect(verbaDeMarketingDosCanais({} as any)).toBe(0);
        expect(verbaDeMarketingDosCanais(undefined)).toBe(0);
        expect(verbaDeMarketingDosCanais(comCanais([null, 'x', { budget: 'abc' }]))).toBe(0);
    });

    it('com verba de 120 mil no ano, marketing é 10 mil por mês no lugar do ano base + inflação', () => {
        const p = projetarPelaMeta(baseComMarketing(), mesesIguais(125000), 4.5, { ...simples }, ANO, undefined, 120000);
        MONTHS.forEach(m => expect(p.marketingFixo[m]).toBeCloseTo(10000));
        // O resto não muda por causa da verba.
        const sem = projetarPelaMeta(baseComMarketing(), mesesIguais(125000), 4.5, { ...simples }, ANO);
        expect({ ...p, marketingFixo: null }).toEqual({ ...sem, marketingFixo: null });
    });

    it('sem verba (ausente, 0, negativa, NaN ou Infinity): regra antiga, 5.000 × 1,045 = 5.225', () => {
        [undefined, 0, -1000, NaN, Infinity].forEach(verba => {
            const p = projetarPelaMeta(baseComMarketing(), mesesIguais(125000), 4.5, { ...simples }, ANO, undefined, verba);
            MONTHS.forEach(m => expect(p.marketingFixo[m]).toBeCloseTo(5225));
            semNumeroQuebrado(p.marketingFixo);
        });
    });

    it('verba absurda fica dentro do limite e não sai Infinity', () => {
        const p = projetarPelaMeta(baseComMarketing(), mesesIguais(125000), 4.5, { ...simples }, ANO, undefined, 1e300);
        semNumeroQuebrado(p.marketingFixo);
        expect(p.marketingFixo.jan).toBeLessThanOrEqual(1e12);
    });
});

describe('descidaDaMeta (entrega 2)', () => {
    // Meta 1,5 mi; a base atual entrega 1,284 mi; ticket 900; funil 10% × 50% × 40% = 2%;
    // canais: 8.000 leads e 120 mil de verba (15 por lead); 20 atividades/dia × 252 dias; 2 vendedores.
    const exemplo = (o: Partial<EntradaDaDescida> = {}): EntradaDaDescida => ({
        meta: 1_500_000, receitaDaBaseAtual: 1_284_000, ticketMedio: 900, conversaoLeadEmVendaPct: 2,
        leadsPlanejados: 8000, verbaPlanejada: 120000, receitaNovaPlanejada: 150000,
        atividadesPorVendedorAoAno: 5040, sqlPorLeadPct: 5, vendedoresPlanejados: 2, ...o,
    });
    const porId = (linhas: LinhaDaDescida[]) => Object.fromEntries(linhas.map(l => [l.id, l]));

    it('exemplo completo: receita nova, vendas, leads, verba e vendedores', () => {
        const d = porId(descidaDaMeta(exemplo()));
        expect(d.receitaNova).toMatchObject({ necessario: 216000, planejado: 150000, falta: 66000, unidade: 'dinheiro' });
        expect(d.vendas).toMatchObject({ necessario: 240, planejado: 160, falta: 80, unidade: 'numero' });
        expect(d.leads).toMatchObject({ necessario: 12000, planejado: 8000, falta: 4000 });
        expect(d.verba.necessario).toBeCloseTo(180000);
        expect(d.verba).toMatchObject({ planejado: 120000, unidade: 'dinheiro' });
        expect(d.verba.falta).toBeCloseTo(60000);
        expect(d.vendedores).toMatchObject({ necessario: 3, planejado: 2, falta: 1 });
        descidaDaMeta(exemplo()).forEach(l => expect(l.view).toBe('commercial-planning'));
    });

    it('a base já entrega mais que a meta: receita nova 0, nunca negativa, e nada falta', () => {
        const d = porId(descidaDaMeta(exemplo({ receitaDaBaseAtual: 1_600_000 })));
        expect(d.receitaNova.necessario).toBe(0);
        expect(d.vendas.necessario).toBe(0);
        expect(d.leads.necessario).toBe(0);
        expect(d.vendedores.necessario).toBe(0);
        Object.values(d).forEach(l => expect(l.falta).toBe(0));
    });

    it('planejado acima do necessário: falta 0', () => {
        const d = porId(descidaDaMeta(exemplo({ leadsPlanejados: 20000, vendedoresPlanejados: 5 })));
        expect(d.leads.falta).toBe(0);
        expect(d.vendedores.falta).toBe(0);
    });

    it('ticket 0 ou nulo: vendas, leads, verba e vendedores ficam sem número e pedem os dados do ticket', () => {
        [0, null, -10, NaN].forEach(ticketMedio => {
            const d = porId(descidaDaMeta(exemplo({ ticketMedio })));
            expect(d.receitaNova.necessario).toBe(216000);
            (['vendas', 'leads', 'verba', 'vendedores'] as const).forEach(id => {
                expect(d[id].necessario).toBeNull();
                expect(d[id].falta).toBeNull();
                expect(d[id].oQuePreencher).toMatch(/receita esperada e os leads dos canais, e as taxas do funil/);
            });
        });
    });

    it('conversão 0 ou nula: leads, verba e vendedores sem número e pedem o funil; vendas continua', () => {
        [0, null].forEach(conversaoLeadEmVendaPct => {
            const d = porId(descidaDaMeta(exemplo({ conversaoLeadEmVendaPct })));
            expect(d.vendas.necessario).toBe(240);
            expect(d.vendas.planejado).toBeNull();
            (['leads', 'verba', 'vendedores'] as const).forEach(id => {
                expect(d[id].necessario).toBeNull();
                expect(d[id].oQuePreencher).toMatch(/funil/);
            });
        });
    });

    it('sem leads ou sem verba nos canais: não há custo por lead, a verba fica sem número', () => {
        [{ leadsPlanejados: 0 }, { verbaPlanejada: 0 }].forEach(o => {
            const d = porId(descidaDaMeta(exemplo(o)));
            expect(d.verba.necessario).toBeNull();
            expect(d.verba.oQuePreencher).toMatch(/canais/);
            expect(d.leads.necessario).toBe(12000);
        });
    });

    it('atividades 0 ou nulas: vendedores sem número; o resto continua', () => {
        [0, null].forEach(atividadesPorVendedorAoAno => {
            const d = porId(descidaDaMeta(exemplo({ atividadesPorVendedorAoAno })));
            expect(d.vendedores.necessario).toBeNull();
            expect(d.vendedores.oQuePreencher).toMatch(/atividades/);
            expect(d.leads.necessario).toBe(12000);
        });
    });

    it('vendedores contam prospecções (leads) + atendimentos (SQL): 12.000 leads e 30% viram SQL → 15.600 ÷ 5.040 → 4', () => {
        const d = porId(descidaDaMeta(exemplo({ sqlPorLeadPct: 30 })));
        expect(d.vendedores).toMatchObject({ necessario: 4, planejado: 2, falta: 2 });
        // Funil 10% × 50%: 12.000 + 600 atendimentos = 12.600 ÷ 5.040 → 3.
        expect(porId(descidaDaMeta(exemplo({ sqlPorLeadPct: 5 }))).vendedores.necessario).toBe(3);
        // Sem a taxa, ou zerada (o padrão do plano novo): vendedores sem número, pedindo a conversão; o resto continua.
        for (const sqlPorLeadPct of [null, undefined, 0]) {
            const d = porId(descidaDaMeta(exemplo({ sqlPorLeadPct })));
            expect(d.vendedores.necessario).toBeNull();
            expect(d.vendedores.oQuePreencher).toMatch(/conversão do funil \(leads → atendimentos\)/);
            expect(d.leads.necessario).toBe(12000);
        }
    });

    it('vendas e leads quebrados arredondam para cima; nada sai NaN ou Infinity', () => {
        const d = porId(descidaDaMeta(exemplo({ ticketMedio: 1000, conversaoLeadEmVendaPct: 3 })));
        // 216.000 ÷ 1.000 = 216 vendas; 216 ÷ 3% = 7.200 leads.
        expect(d.vendas.necessario).toBe(216);
        expect(d.leads.necessario).toBe(7200);
        const q = porId(descidaDaMeta(exemplo({ ticketMedio: 7, conversaoLeadEmVendaPct: 0.3 })));
        expect(q.vendas.necessario).toBe(Math.ceil(216000 / 7));
        descidaDaMeta(exemplo({ meta: Infinity, ticketMedio: 1e-300 })).forEach(l => {
            if (l.necessario !== null) expect(Number.isFinite(l.necessario)).toBe(true);
        });
    });
});

describe('entradaDaDescida (entrega 2)', () => {
    const plano = (planData: Record<string, any> = {}) => ({
        planData: {
            financialSheet: { receitaBruta: { values2025: mesesIguais(100000) } },
            marketAnalysis: { marketCompetition: { taxaCrescimentoMercado: 4 } },
            orcamentoPelaMeta: { reajusteMedioPct: 6 },
            commercial: { clientes: { totalClientesAtivos: mesesIguais(100), clientesPerdidos: { jan: 5 } } },
            analysis: { peopleAnalytics: { productivityGainFactor: 2 } },
            commercialPlanning: {
                driverBasedPlanning: { leadsQualificados: { jan: 90 }, taxaConversao: { jan: 20 }, ticketMedio: { jan: 800, fev: 1000, mar: 0 } },
                demandPlanning: { analysis: '', channels: [
                    { id: 'a', name: 'Google', budget: 80000, leads: 5000, expectedRevenue: 96000 },
                    { id: 'b', name: 'Insta', budget: 40000, leads: 3000, expectedRevenue: 48000 },
                    { id: 'c', name: 'Ruim', budget: null, leads: -5, expectedRevenue: NaN },
                ] },
                salesFunnel: { conversionRateLeadToMql: 10, conversionRateMqlToSql: 50, conversionRateSqlToSale: 40, activitiesPerRep: 20, workingDays: 252 },
            },
            hiringProjection: [
                { id: 'h1', department: 'Comercial', currentHeadcount: 1, newHires: 1, avgAnnualCost: 0 },
                { id: 'h2', department: 'Financeiro', currentHeadcount: 4, newHires: 0, avgAnnualCost: 0 },
            ],
            ...planData,
        } as any,
        goals2026: { financeiras: { metaReceita: mesesIguais(125000) } } as any,
    });

    it('lê o plano: base atual sem clientes novos, ticket do funil, canais e vendedores', () => {
        const e = entradaDaDescida(plano());
        expect(e.meta).toBe(1_500_000);
        // 1,2 mi + 48 mil + 72 mil − 60 mil + 24 mil (os clientes novos dos Drivers ficam de fora).
        expect(e.receitaDaBaseAtual).toBeCloseTo(1_284_000);
        // Ticket por venda como em Comercial e RH: 144 mil ÷ (8.000 leads × 2%) = 900. Os Drivers (800 e 1.000) não entram.
        expect(e.ticketMedio).toBeCloseTo(900);
        expect(e.conversaoLeadEmVendaPct).toBeCloseTo(2);
        expect(e.leadsPlanejados).toBe(8000);
        expect(e.verbaPlanejada).toBe(120000);
        expect(e.receitaNovaPlanejada).toBe(144000);
        expect(e.atividadesPorVendedorAoAno).toBe(5040);
        // Lead em SQL: 10% × 50% = 5% (cada SQL é um atendimento do vendedor).
        expect(e.sqlPorLeadPct).toBeCloseTo(5);
        expect(e.vendedoresPlanejados).toBe(2);
    });

    it('sem vendas planejadas nos canais: o ticket médio do funil; sem ele, null (os Drivers são por cliente ao mês)', () => {
        const semCanais = (salesFunnel: Record<string, any>) => plano({ commercialPlanning: {
            driverBasedPlanning: { ticketMedio: { jan: 800 } }, demandPlanning: { analysis: '', channels: [] }, salesFunnel,
        } });
        expect(entradaDaDescida(semCanais({ conversionRateLeadToMql: 10, conversionRateMqlToSql: 50, conversionRateSqlToSale: 40, avgTicket: 700 })).ticketMedio).toBe(700);
        expect(entradaDaDescida(semCanais({ conversionRateLeadToMql: 10, conversionRateMqlToSql: 50, conversionRateSqlToSale: 40, avgTicket: 0 })).ticketMedio).toBeNull();
        // Leads sem conversão também não dão vendas planejadas.
        const semFunil = plano({ commercialPlanning: {
            demandPlanning: { analysis: '', channels: [{ id: 'a', name: 'G', budget: 1, leads: 100, expectedRevenue: 5000 }] }, salesFunnel: { avgTicket: 0 },
        } });
        expect(entradaDaDescida(semFunil).ticketMedio).toBeNull();
    });

    it('canais com leads e conversão mas sem receita esperada: ticket do funil, não 0', () => {
        const e = entradaDaDescida(plano({ commercialPlanning: {
            demandPlanning: { analysis: '', channels: [{ id: 'a', name: 'G', budget: 1, leads: 100, expectedRevenue: 0 }] },
            salesFunnel: { conversionRateLeadToMql: 10, conversionRateMqlToSql: 50, conversionRateSqlToSale: 40, avgTicket: 650 },
        } }));
        expect(e.ticketMedio).toBe(650);
    });

    it('plano vazio: nada quebra, tudo nulo ou zero, base nunca negativa', () => {
        const e = entradaDaDescida({ planData: {}, goals2026: {} });
        expect(e).toMatchObject({
            meta: 0, receitaDaBaseAtual: 0, ticketMedio: null, conversaoLeadEmVendaPct: null, leadsPlanejados: 0,
            verbaPlanejada: 0, receitaNovaPlanejada: 0, atividadesPorVendedorAoAno: null, vendedoresPlanejados: 0,
        });
        const encolhendo = entradaDaDescida(plano({ marketAnalysis: { marketCompetition: { taxaCrescimentoMercado: -100 } }, orcamentoPelaMeta: { reajusteMedioPct: -100 } }));
        expect(encolhendo.receitaDaBaseAtual).toBe(0);
    });

    it('uma taxa do funil faltando: conversão nula', () => {
        const e = entradaDaDescida(plano({ commercialPlanning: { salesFunnel: { conversionRateLeadToMql: 10, conversionRateMqlToSql: 0, conversionRateSqlToSale: 40 } } }));
        expect(e.conversaoLeadEmVendaPct).toBeNull();
        expect(e.atividadesPorVendedorAoAno).toBeNull();
    });
});

describe('revisão da entrega 2: descida', () => {
    const exemplo = (o: Partial<EntradaDaDescida> = {}): EntradaDaDescida => ({
        meta: 1_500_000, receitaDaBaseAtual: 1_284_000, ticketMedio: 900, conversaoLeadEmVendaPct: 2,
        leadsPlanejados: 8000, verbaPlanejada: 120000, receitaNovaPlanejada: 150000,
        atividadesPorVendedorAoAno: 5040, sqlPorLeadPct: 5, vendedoresPlanejados: 2, ...o,
    });

    it('sem receita nova necessária: todas as linhas 0 e "ok", sem pedir ticket, funil nem canais', () => {
        const linhas = descidaDaMeta(exemplo({
            receitaDaBaseAtual: 1_600_000, ticketMedio: null, conversaoLeadEmVendaPct: null, leadsPlanejados: 0,
            verbaPlanejada: 0, atividadesPorVendedorAoAno: null,
        }));
        linhas.forEach(l => {
            expect(l.necessario).toBe(0);
            expect(l.falta).toBe(0);
        });
    });

    it('falta decidida pelo que a tela mostra: planejado de 159,8 vendas aparece como 160 e não falta', () => {
        // 144 mil ÷ 900 = 160 vendas; 7.990 leads × 2% = 159,8.
        const d = Object.fromEntries(descidaDaMeta(exemplo({ receitaDaBaseAtual: 1_356_000, leadsPlanejados: 7990 })).map(l => [l.id, l]));
        expect(d.vendas.necessario).toBe(160);
        expect(d.vendas.planejado).toBe(160);
        expect(d.vendas.falta).toBe(0);
    });

    it('dinheiro: diferença menor que meio centavo não falta', () => {
        // Receita nova necessária 216.000; planejado 215.999,996.
        const d = Object.fromEntries(descidaDaMeta(exemplo({ receitaNovaPlanejada: 215_999.996 })).map(l => [l.id, l]));
        expect(d.receitaNova.falta).toBe(0);
        const d2 = Object.fromEntries(descidaDaMeta(exemplo({ receitaNovaPlanejada: 215_999.99 })).map(l => [l.id, l]));
        expect(d2.receitaNova.falta).toBeCloseTo(0.01);
    });
});

describe('revisão da entrega 2: clientes novos com uma fonte só', () => {
    const plano = (commercialPlanning: Record<string, any>) => ({
        planData: { financialSheet: baseDeExemplo(), commercialPlanning } as any,
        goals2026: { financeiras: { metaReceita: mesesIguais(125000) } } as any,
    });
    const drivers = { leadsQualificados: { jan: 90 }, taxaConversao: { jan: 20 }, clientesRecorrentes: {}, ticketMedio: { jan: 9000 } };
    const linhaNova = (e: EntradaDaPonte) => ponteDaMeta(e).linhas.find(l => l.id === 'clientesNovos')!;

    it('com receita esperada nos canais, a ponte usa os canais (e não os Drivers)', () => {
        const e = entradaDaPonte(plano({ driverBasedPlanning: drivers, demandPlanning: { analysis: '', channels: [
            { id: 'a', name: 'G', budget: 1, leads: 1, expectedRevenue: 100000 },
            { id: 'b', name: 'I', budget: 1, leads: 1, expectedRevenue: 50000 },
            { id: 'c', name: 'X', budget: 1, leads: 1, expectedRevenue: NaN },
        ] } }));
        expect(e.receitaDeClientesNovos).toBe(150000);
        expect(linhaNova(e).valor).toBe(150000);
        expect(linhaNova(e).explicacao).toBe('receita esperada dos canais de Comercial e RH');
    });

    it('sem canais (ou receita esperada 0), cai nos Drivers', () => {
        [[], [{ id: 'a', name: 'G', budget: 1, leads: 1, expectedRevenue: 0 }], { nao: 'lista' }].forEach(channels => {
            const e = entradaDaPonte(plano({ driverBasedPlanning: drivers, demandPlanning: { analysis: '', channels } }));
            expect(e.receitaDeClientesNovos).toBeCloseTo(162000);
            expect(linhaNova(e).explicacao).toBe('leads × conversão × ticket da aba Mês a mês (Comercial e RH)');
        });
    });

    it('ponte e descida mostram o mesmo planejado de clientes novos', () => {
        const p = plano({ driverBasedPlanning: drivers, demandPlanning: { analysis: '', channels: [{ id: 'a', name: 'G', budget: 1, leads: 1, expectedRevenue: 150000 }] } });
        const receitaNova = descidaDaMeta(entradaDaDescida(p)).find(l => l.id === 'receitaNova')!;
        expect(receitaNova.planejado).toBe(linhaNova(entradaDaPonte(p)).valor);
    });
});
