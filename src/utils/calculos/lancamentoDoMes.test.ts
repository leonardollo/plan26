import { describe, it, expect } from 'vitest';
import { MONTHS, Month, MonthlyData, MonthlyTrackingData, ScenarioProjectionData } from '../../types';
import type { LinhaDoMes, PorMes } from './forecast';
import {
    chaveDaReceita, lancadoEmItensRemovidos, lancadoLinhaPorLinha, linhasDoMes, resultadoOrcado, resultadoRealizado, sugerirRevisao,
    valorDoLancamento,
} from './lancamentoDoMes';

const track = (campos: Record<string, number | string | null>): MonthlyTrackingData =>
    ({ receitaRealizada: null, custosRealizados: null, despesasRealizadas: null, analysisText: null, ...campos });
const igual = (v: number): MonthlyData => MONTHS.reduce((acc, m) => ({ ...acc, [m]: v }), {} as MonthlyData);

const projecao = (extra: Partial<ScenarioProjectionData> = {}): ScenarioProjectionData => ({
    receitaBruta: igual(100000), impostosSobreFaturamento: igual(8000),
    folhaPagamento: igual(20000), aluguel: igual(5000), despesasOperacionais: igual(2000),
    marketingFixo: igual(2000), administrativo: igual(1000),
    customCustosFixos: [{ id: 'f1', name: 'Software', values: igual(500) }],
    cmv: igual(25000), comissoes: igual(5000), fretes: igual(1500),
    customCustosVariaveis: [{ id: 'v1', name: 'Embalagem', values: igual(500) }],
    ...extra,
});

const orcamentoIgual = (receita: number, custos: number, despesas: number): PorMes<LinhaDoMes> =>
    MONTHS.reduce((acc, m) => ({ ...acc, [m]: { receita, custos, despesas } }), {} as PorMes<LinhaDoMes>);

describe('linhasDoMes', () => {
    it('as linhas da Coleta, na mesma ordem, com os personalizados do cenário', () => {
        const linhas = linhasDoMes(projecao(), undefined, 'jan');
        expect(linhas.map(l => l.chave)).toEqual([
            'receitaBruta', 'impostos', 'folha', 'aluguel', 'operacional', 'marketing', 'administrativo', 'custom_f1',
            'cmv', 'comissoes', 'fretes', 'custom_v1',
        ]);
        expect(linhas.map(l => l.rotulo)).toEqual([
            'Receita Bruta Total', '(-) Impostos', 'Folha de Pagamento', 'Aluguel', 'Despesas Operacionais', 'Marketing',
            'Administrativo', 'Software', 'CMV', 'Comissões', 'Fretes', 'Embalagem',
        ]);
        expect(linhas.map(l => l.grupo)).toEqual([
            'receita', 'impostos', 'fixas', 'fixas', 'fixas', 'fixas', 'fixas', 'fixas',
            'variaveis', 'variaveis', 'variaveis', 'variaveis',
        ]);
    });

    it('orçado, realizado, diferença em reais e em %, e a cor pelo maiorEhMelhor', () => {
        const linhas = linhasDoMes(projecao(), track({ receitaBruta: 90000, cmv: 30000 }), 'jan');
        const receita = linhas.find(l => l.chave === 'receitaBruta')!;
        expect(receita).toMatchObject({ orcado: 100000, realizado: 90000, diferenca: -10000, maiorEhMelhor: true });
        expect(receita.diferencaPct).toBeCloseTo(-10);
        const cmv = linhas.find(l => l.chave === 'cmv')!;
        expect(cmv).toMatchObject({ orcado: 25000, realizado: 30000, diferenca: 5000, diferencaPct: 20, maiorEhMelhor: false });
        const folha = linhas.find(l => l.chave === 'folha')!;
        expect(folha).toMatchObject({ orcado: 20000, realizado: null, diferenca: null, diferencaPct: null });
    });

    it('sem orçamento: orcado null e diferença null; orçado zero: diferença em reais, % "—" (null)', () => {
        const semCenario = linhasDoMes(undefined, track({ receitaBruta: 5000 }), 'jan');
        expect(semCenario[0]).toMatchObject({ orcado: null, realizado: 5000, diferenca: null, diferencaPct: null });
        const zerado = linhasDoMes(projecao({ fretes: igual(0) }), track({ fretes: 300 }), 'jan').find(l => l.chave === 'fretes')!;
        expect(zerado).toMatchObject({ orcado: 0, realizado: 300, diferenca: 300, diferencaPct: null });
    });

    it('item personalizado nulo ou sem id fica de fora sem derrubar', () => {
        const p = projecao({
            customCustosVariaveis: [null, { id: '', name: 'x', values: {} }, { name: 'y' }, { id: 'v2', name: 'Taxa', values: igual(10) }] as never,
        });
        expect(linhasDoMes(p, undefined, 'jan').filter(l => l.chave.startsWith('custom_')).map(l => l.chave))
            .toEqual(['custom_f1', 'custom_v2']);
    });

    it('a linha da receita edita a chave que o mês já usa (a do Acompanhamento, se foi por lá)', () => {
        const linhas = linhasDoMes(projecao(), track({ receitaRealizada: 70000 }), 'jan');
        expect(linhas[0]).toMatchObject({ chave: 'receitaRealizada', realizado: 70000 });
    });
});

describe('chaveDaReceita e lancadoLinhaPorLinha', () => {
    it('chave: bruta se lançada; senão a do Acompanhamento se lançada; senão o padrão', () => {
        expect(chaveDaReceita(track({ receitaBruta: 1, receitaRealizada: 2 }), 'receitaRealizada')).toBe('receitaBruta');
        expect(chaveDaReceita(track({ receitaRealizada: 2 }), 'receitaBruta')).toBe('receitaRealizada');
        expect(chaveDaReceita(undefined, 'receitaBruta')).toBe('receitaBruta');
        expect(chaveDaReceita(track({}), 'receitaRealizada')).toBe('receitaRealizada');
    });

    it('linha por linha só quando algum item principal foi lançado (mesmo critério do total)', () => {
        // Zero sozinho não é lançamento (o campo antigo gravava 0 ao perder o foco).
        expect(lancadoLinhaPorLinha(track({ receitaBruta: 1, cmv: 0 }))).toBe(false);
        expect(lancadoLinhaPorLinha(track({ receitaBruta: 1, cmv: 5 }))).toBe(true);
        expect(lancadoLinhaPorLinha(track({ receitaBruta: 1, folha: 10 }))).toBe(true);
        expect(lancadoLinhaPorLinha(track({ receitaBruta: 1, impostos: 10, custosRealizados: 40 }))).toBe(false);
        expect(lancadoLinhaPorLinha(track({ receitaRealizada: 1, custom_v1: 5 }))).toBe(false);
        expect(lancadoLinhaPorLinha(undefined)).toBe(false);
    });
});

describe('resultadoOrcado e resultadoRealizado', () => {
    it('orçado: receita, custos (com impostos), despesas, resultado e margem', () => {
        expect(resultadoOrcado(projecao(), 'jan')).toEqual({
            receita: 100000, custos: 40000, despesas: 30500, resultado: 29500, margemPct: 29.5,
        });
    });

    it('orçado sem cenário ou todo zero: null ("sem orçamento"); receita zero: margem null', () => {
        expect(resultadoOrcado(undefined, 'jan')).toBeNull();
        const zero = projecao();
        (Object.keys(zero) as (keyof ScenarioProjectionData)[]).forEach(k => {
            if (!Array.isArray(zero[k])) (zero as unknown as Record<string, MonthlyData>)[k] = igual(0);
        });
        expect(resultadoOrcado({ ...zero, customCustosFixos: [], customCustosVariaveis: [] }, 'jan')).toBeNull();
        expect(resultadoOrcado(projecao({ receitaBruta: igual(0) }), 'jan')?.margemPct).toBeNull();
    });

    it('realizado em cima de realizadoDoMes: lançamento misto conta os impostos uma vez', () => {
        const t = track({ receitaBruta: 100000, impostos: 8000, custosRealizados: 40000, despesasRealizadas: 30000 });
        expect(resultadoRealizado(t, [], [])).toEqual({
            receita: 100000, custos: 40000, despesas: 30000, resultado: 30000, margemPct: 30,
        });
    });

    it('realizado linha por linha soma impostos e personalizados; mês não lançado: null', () => {
        const t = track({ receitaBruta: 100000, impostos: 8000, cmv: 30000, custom_v1: 1000, folha: 20000, custom_f1: 500 });
        expect(resultadoRealizado(t, ['v1'], ['f1'])).toEqual({
            receita: 100000, custos: 39000, despesas: 20500, resultado: 40500, margemPct: 40.5,
        });
        expect(resultadoRealizado(undefined, [], [])).toBeNull();
        expect(resultadoRealizado(track({ receitaRealizada: 0 }), [], [])).toBeNull();
    });

    it('receita realizada zero com custos: margem null', () => {
        expect(resultadoRealizado(track({ receitaRealizada: 0, despesasRealizadas: 30 }), [], [])?.margemPct).toBeNull();
    });
});

describe('sugerirRevisao', () => {
    const orc = orcamentoIgual(100000, 40000, 30000);
    const lancado = (valores: Partial<Record<Month, number>>): PorMes<LinhaDoMes | null> =>
        Object.fromEntries(Object.entries(valores).map(([m, r]) => [m, { receita: r as number, custos: 0, despesas: 0 }]));

    it('exemplo do plano: jan e fev a 80 e 84 mil → fator 0,82 de março a dezembro', () => {
        const s = sugerirRevisao(orc, lancado({ jan: 80000, fev: 84000 }))!;
        expect(s.fator).toBeCloseTo(0.82);
        expect(s.meses.map(m => m.mes)).toEqual(MONTHS.slice(2));
        expect(s.meses[0]).toEqual({ mes: 'mar', receita: 82000, custos: 32800, despesas: 30000 });
        expect(s.motivo).toBe('A receita lançada está 18% abaixo do orçado em 2 meses.');
    });

    it('dentro de 10%: sem sugestão (95 e 97 mil); exatamente 10%: também não', () => {
        expect(sugerirRevisao(orc, lancado({ jan: 95000, fev: 97000 }))).toBeNull();
        expect(sugerirRevisao(orc, lancado({ jan: 90000 }))).toBeNull();
        expect(sugerirRevisao(orc, lancado({ jan: 110000 }))).toBeNull();
        expect(sugerirRevisao(orc, lancado({ jan: 89000 }))).not.toBeNull();
    });

    it('receita muito acima: fator limitado a 1,5, e o motivo diz', () => {
        const s = sugerirRevisao(orc, lancado({ jan: 300000, fev: 300000 }))!;
        expect(s.fator).toBe(1.5);
        expect(s.meses[0]).toEqual({ mes: 'mar', receita: 150000, custos: 60000, despesas: 30000 });
        expect(s.motivo).toBe('A receita lançada está 200% acima do orçado em 2 meses. Para não exagerar, a sugestão usa no máximo 50% a mais.');
    });

    it('realizado zero: fator limitado a 0,5', () => {
        const realizado: PorMes<LinhaDoMes | null> = { jan: { receita: 0, custos: 0, despesas: 30000 } };
        const s = sugerirRevisao(orc, realizado)!;
        expect(s.fator).toBe(0.5);
        expect(s.motivo).toBe('A receita lançada está 100% abaixo do orçado em 1 mês. Para não exagerar, a sugestão usa no máximo 50% a menos.');
    });

    it('só um mês lançado: os outros onze; só dezembro restante: um mês', () => {
        expect(sugerirRevisao(orc, lancado({ jan: 50000 }))!.meses).toHaveLength(11);
        const ateNov = lancado(Object.fromEntries(MONTHS.slice(0, 11).map(m => [m, 70000])));
        const s = sugerirRevisao(orc, ateNov)!;
        expect(s.meses).toEqual([{ mes: 'dez', receita: 70000, custos: 28000, despesas: 30000 }]);
        expect(s.motivo).toBe('A receita lançada está 30% abaixo do orçado em 11 meses.');
    });

    it('sem mês lançado, sem mês restante, ou sem orçado nos meses lançados: null', () => {
        expect(sugerirRevisao(orc, {})).toBeNull();
        expect(sugerirRevisao(orc, lancado(Object.fromEntries(MONTHS.map(m => [m, 50000]))))).toBeNull();
        expect(sugerirRevisao(orcamentoIgual(0, 0, 0), lancado({ jan: 50000 }))).toBeNull();
    });

    it('mês pulado (não lançado) também recebe sugestão; valores em centavos', () => {
        const s = sugerirRevisao(orcamentoIgual(30000, 10000, 5000), lancado({ jan: 20000, mar: 20000 }))!;
        expect(s.meses.map(m => m.mes)).toEqual(['fev', ...MONTHS.slice(3)]);
        expect(s.meses[0]).toEqual({ mes: 'fev', receita: 20000, custos: 6666.67, despesas: 5000 });
    });
});

describe('achados das revisões', () => {
    it('chaveDaReceita: receitaBruta 0 com receitaRealizada lançada edita a do Acompanhamento', () => {
        expect(chaveDaReceita(track({ receitaBruta: 0, receitaRealizada: 100000 }), 'receitaBruta')).toBe('receitaRealizada');
        expect(chaveDaReceita(track({ receitaBruta: 0 }), 'receitaRealizada')).toBe('receitaBruta');
    });

    it('linhasDoMes: mês sem orçamento (tudo zero) mostra orçado null e diferença null', () => {
        const zerada = { ...projecao(), receitaBruta: igual(0), impostosSobreFaturamento: igual(0), folhaPagamento: igual(0),
            aluguel: igual(0), despesasOperacionais: igual(0), marketingFixo: igual(0), administrativo: igual(0),
            cmv: igual(0), comissoes: igual(0), fretes: igual(0), customCustosFixos: [], customCustosVariaveis: [] };
        const linhas = linhasDoMes(zerada, track({ cmv: 100 }), 'jan');
        expect(linhas.every(l => l.orcado === null && l.diferenca === null && l.diferencaPct === null)).toBe(true);
    });

    it('lançado em item que não existe mais no orçamento: soma à parte, só o diferente de zero', () => {
        const t = track({ receitaBruta: 1, custom_v1: 10, custom_velho: 300, custom_outro: 0, custom_f1: 5, custom_antigo: 200 });
        expect(lancadoEmItensRemovidos(t, ['v1'], ['f1'])).toBe(500);
        expect(lancadoEmItensRemovidos(undefined, [], [])).toBe(0);
    });

    it('valorDoLancamento: vazio vira null, só número finito no limite, só chave conhecida', () => {
        expect(valorDoLancamento('cmv', '')).toEqual({ valor: null });
        expect(valorDoLancamento('cmv', '1500.5')).toEqual({ valor: 1500.5 });
        expect(valorDoLancamento('cmv', '1e20')).toEqual({ valor: 1e12 });
        expect(valorDoLancamento('cmv', '-1e20')).toEqual({ valor: -1e12 });
        expect(valorDoLancamento('cmv', 'abc')).toBeNull();
        expect(valorDoLancamento('cmv', 'Infinity')).toBeNull();
        expect(valorDoLancamento('custom_abc', '10')).toEqual({ valor: 10 });
        expect(valorDoLancamento('custom_', '10')).toBeNull();
        expect(valorDoLancamento('__proto__', '10')).toBeNull();
        expect(valorDoLancamento('qualquer', '10')).toBeNull();
        expect(valorDoLancamento('analysisText', '**texto**')).toEqual({ valor: '**texto**' });
        ['receitaBruta', 'impostos', 'comissoes', 'fretes', 'folha', 'aluguel', 'marketing', 'administrativo', 'operacional',
            'receitaRealizada', 'custosRealizados', 'despesasRealizadas'].forEach(c => expect(valorDoLancamento(c, '1')).toEqual({ valor: 1 }));
    });
});
