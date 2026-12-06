import { describe, expect, it } from 'vitest';
import { dividaLiquidaSugerida, ebitdasDoValuation, MULTIPLO_MAXIMO, valuation, valuationComMudanca } from './valuation';

const semNaN = (v: unknown) => expect(JSON.stringify(v)).not.toMatch(/NaN|Infinity|null,"x"/);

describe('valuation', () => {
    it('exemplo do plano: EBITDA 3 mi → 4,5 mi, múltiplo 5, dívida 1 mi', () => {
        const r = valuation({ ebitdaBase: 3_000_000, ebitdaPlano: 4_500_000, multiplo: 5, dividaLiquida: 1_000_000 });
        expect(r.motivoDoMultiplo).toBeNull();
        expect(r.hoje).toMatchObject({ empresa: 15_000_000, socios: 14_000_000, motivo: null });
        expect(r.plano).toMatchObject({ empresa: 22_500_000, socios: 21_500_000, motivo: null });
        expect(r.diferenca).toEqual({ reais: 7_500_000, pct: 50 });
    });

    it('múltiplo vazio, 0, negativo ou texto: sem número, "informe o múltiplo"', () => {
        for (const multiplo of [null, undefined, 0, -3, 'abc', NaN]) {
            const r = valuation({ ebitdaBase: 3e6, ebitdaPlano: 4e6, multiplo: multiplo as any, dividaLiquida: 0 });
            expect(r.motivoDoMultiplo).toMatch(/informe o múltiplo/i);
            expect(r.hoje.empresa).toBeNull();
            expect(r.plano.empresa).toBeNull();
            expect(r.diferenca).toBeNull();
            semNaN(r);
        }
    });

    it(`múltiplo absurdo (acima de ${MULTIPLO_MAXIMO}, 1e9, Infinity): sem número, com a frase do limite`, () => {
        for (const multiplo of [101, 1e9, Infinity]) {
            const r = valuation({ ebitdaBase: 3e6, ebitdaPlano: 4e6, multiplo, dividaLiquida: 0 });
            expect(r.motivoDoMultiplo).toMatch(/acima de 100/);
            expect(r.hoje.empresa).toBeNull();
            semNaN(r);
        }
    });

    it('EBITDA negativo ou zero no ano base: hoje sem número e com a frase certa; o plano continua', () => {
        const r = valuation({ ebitdaBase: -200_000, ebitdaPlano: 500_000, multiplo: 4, dividaLiquida: 100_000 });
        expect(r.hoje.empresa).toBeNull();
        expect(r.hoje.motivo).toBe('com resultado negativo esta conta não se aplica');
        expect(r.plano).toMatchObject({ empresa: 2_000_000, socios: 1_900_000 });
        expect(r.diferenca).toBeNull();
        expect(valuation({ ebitdaBase: 0, ebitdaPlano: 1, multiplo: 4, dividaLiquida: 0 }).hoje.motivo).toMatch(/resultado zero/);
        semNaN(r);
    });

    it('EBITDA que não é número (plano sem cenário): sem número', () => {
        const r = valuation({ ebitdaBase: 1e6, ebitdaPlano: null, multiplo: 4, dividaLiquida: 0 });
        expect(r.plano.empresa).toBeNull();
        expect(r.plano.motivo).toMatch(/sem o resultado/);
        semNaN(r);
    });

    it('dívida líquida vazia é diferente de zero: valor para os sócios sem número; zero digitado dá o valor da empresa', () => {
        const vazia = valuation({ ebitdaBase: 1e6, ebitdaPlano: 2e6, multiplo: 5, dividaLiquida: null });
        expect(vazia.hoje).toMatchObject({ empresa: 5e6, socios: null });
        const zero = valuation({ ebitdaBase: 1e6, ebitdaPlano: 2e6, multiplo: 5, dividaLiquida: 0 });
        expect(zero.hoje).toMatchObject({ empresa: 5e6, socios: 5e6 });
        // Caixa maior que as dívidas: dívida líquida negativa soma para os sócios.
        expect(valuation({ ebitdaBase: 1e6, ebitdaPlano: 2e6, multiplo: 5, dividaLiquida: -500_000 }).hoje.socios).toBe(5_500_000);
    });

    it('múltiplo com casa decimal (5,5)', () => {
        expect(valuation({ ebitdaBase: 1e6, ebitdaPlano: 1e6, multiplo: 5.5, dividaLiquida: 0 }).hoje.empresa).toBe(5_500_000);
    });
});

describe('ebitdasDoValuation', () => {
    const mes = (v: number) => Object.fromEntries(['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'].map(m => [m, v]));
    it('ano base do resumo; plano pela mesma conta do Resumo (resumoDoCenario do cenário base)', () => {
        const projecao = { receitaBruta: mes(100_000), impostosSobreFaturamento: mes(0), cmv: mes(40_000), folhaPagamento: mes(20_000) } as any;
        const r = ebitdasDoValuation({ ebitda: 300_000 } as any, projecao);
        expect(r.ebitdaBase).toBe(300_000);
        expect(r.ebitdaPlano).toBe(480_000);
    });
    it('sem cenário ou sem resumo: null, nunca NaN', () => {
        expect(ebitdasDoValuation(undefined, undefined)).toEqual({ ebitdaBase: null, ebitdaPlano: null });
    });
});

describe('dividaLiquidaSugerida', () => {
    it('dívidas (curto + longo) − caixa da Coleta', () => {
        expect(dividaLiquidaSugerida({ financiamentoCurtoPrazo: 120_000, financiamentoLongoPrazo: 240_000, saldoCaixaFinal2025: 60_000 } as any))
            .toEqual({ valor: 300_000, dividas: 360_000, caixa: 60_000 });
    });
    it('sem nenhum dos três campos: sem sugestão (vazio não é zero)', () => {
        expect(dividaLiquidaSugerida(undefined)).toBeNull();
        expect(dividaLiquidaSugerida({ financiamentoCurtoPrazo: null, financiamentoLongoPrazo: null, saldoCaixaFinal2025: null } as any)).toBeNull();
    });
});

describe('valuationComMudanca', () => {
    it('grava o número digitado; vazio vira null; o mesmo valor não regrava', () => {
        const a = valuationComMudanca(undefined, 'multiplo', '5.5');
        expect(a).toEqual({ multiplo: 5.5 });
        expect(valuationComMudanca(a, 'multiplo', '5.5')).toBe(a);
        expect(valuationComMudanca(a, 'multiplo', '')).toEqual({ multiplo: null });
        expect(valuationComMudanca(a, 'dividaLiquida', '0')).toEqual({ multiplo: 5.5, dividaLiquida: 0 });
    });
    it('texto que não é número: nada muda', () => {
        const a = { multiplo: 4 };
        expect(valuationComMudanca(a, 'multiplo', 'abc')).toBe(a);
        expect(valuationComMudanca(undefined, 'multiplo', '')).toBeUndefined();
    });
});
