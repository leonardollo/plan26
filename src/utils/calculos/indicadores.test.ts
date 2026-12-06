import { describe, it, expect } from 'vitest';
import { TaxesData } from '../../types';
import { divergenciaDaFolha, ltvPelaRetencao, roiDoMarketing, serieMensalSegura, somaDaSerie, nopat, paybackCacMeses, porPessoa, relacaoLtvCac } from './indicadores';

const simples: Partial<TaxesData> = { regimeTributario: 'Simples Nacional', simplesNacional: 6 };
const real: Partial<TaxesData> = { regimeTributario: 'Lucro Real' };

describe('nopat', () => {
    it('Simples: EBITDA 600 mil continua 600 mil (o DAS já inclui o IR)', () => {
        expect(nopat(simples, 1200000, 600000)).toBeCloseTo(600000);
    });

    it('Real: EBITDA 600 mil dá 420 mil (e não 456 mil do × 0,76)', () => {
        expect(nopat(real, 1200000, 600000)).toBeCloseTo(420000);
    });
});

describe('paybackCacMeses', () => {
    it('CAC 1.200, ticket mensal 1.000 e margem 40%: 3 meses', () => {
        expect(paybackCacMeses(1200, 1000, 40)).toBeCloseTo(3);
    });

    it('ticket 0: 0, sem divisão por zero', () => {
        expect(paybackCacMeses(1200, 0, 40)).toBe(0);
    });
});

describe('porPessoa', () => {
    it('receita 20.000.000 e média de 48 pessoas: 416.666,67 por pessoa no ano', () => {
        expect(porPessoa(20000000, 48)).toBeCloseTo(416666.67, 2);
        expect(porPessoa(20000000, 48)! / 12).toBeCloseTo(34722.22, 2);
    });

    it('sem pessoas (0, vazio, negativo, texto): null, nunca Infinity nem NaN', () => {
        [0, null, undefined, -3, 'abc'].forEach(p => expect(porPessoa(20000000, p as any)).toBeNull());
    });

    it('valor estragado vale 0', () => {
        expect(porPessoa('abc' as any, 10)).toBe(0);
    });
});

describe('ltvPelaRetencao', () => {
    it('exemplo do plano: ticket 10.000, margem 60%, 200 ativos, 40 perdidos → vida 60 meses → LTV 360.000', () => {
        expect(ltvPelaRetencao({ ticketMensal: 10000, margemContribuicaoPct: 60, clientesPerdidosNoAno: 40, mediaClientesAtivos: 200 })).toBeCloseTo(360000, 2);
    });

    it('perde mais clientes do que tem na média: vida curta, sem quebrar (200 ativos, 400 perdidos → 6 meses)', () => {
        expect(ltvPelaRetencao({ ticketMensal: 1000, margemContribuicaoPct: 50, clientesPerdidosNoAno: 400, mediaClientesAtivos: 200 })).toBeCloseTo(3000, 2);
    });

    it('sem base de retenção (nenhum perdido ou nenhum ativo): null, não 0 nem um prazo inventado', () => {
        expect(ltvPelaRetencao({ ticketMensal: 10000, margemContribuicaoPct: 60, clientesPerdidosNoAno: 0, mediaClientesAtivos: 200 })).toBeNull();
        expect(ltvPelaRetencao({ ticketMensal: 10000, margemContribuicaoPct: 60, clientesPerdidosNoAno: 40, mediaClientesAtivos: 0 })).toBeNull();
    });

    it('sem ticket: null', () => {
        expect(ltvPelaRetencao({ ticketMensal: 0, margemContribuicaoPct: 60, clientesPerdidosNoAno: 40, mediaClientesAtivos: 200 })).toBeNull();
    });
});

describe('relacaoLtvCac', () => {
    it('LTV 360.000 e CAC 12.000: 30', () => {
        expect(relacaoLtvCac(360000, 12000)).toBeCloseTo(30);
    });

    it('LTV não medido ou CAC zero: null', () => {
        expect(relacaoLtvCac(null, 12000)).toBeNull();
        expect(relacaoLtvCac(360000, 0)).toBeNull();
    });
});

describe('divergenciaDaFolha', () => {
    it('Pessoas 1.000.000 e financeiro 900.000 (11% de diferença): avisa com os dois números', () => {
        expect(divergenciaDaFolha(1000000, 900000)).toEqual({ pessoas: 1000000, financeiro: 900000 });
    });

    it('diferença de até 5% não avisa (945.000 contra 900.000 é exatamente 5%)', () => {
        expect(divergenciaDaFolha(945000, 900000)).toBeNull();
        expect(divergenciaDaFolha(946000, 900000)).not.toBeNull();
    });

    it('um dos lados vazio: nada a comparar', () => {
        expect(divergenciaDaFolha(0, 900000)).toBeNull();
        expect(divergenciaDaFolha(1000000, 0)).toBeNull();
    });
});

describe('roiDoMarketing', () => {
    it('investimento 1.200.000 e receita informada 4.800.000: 3,0 (300%)', () => {
        expect(roiDoMarketing(4800000, 1200000)).toBeCloseTo(3, 10);
    });

    it('receita do marketing não informada (vazia ou zero): null, não a receita inteira da empresa', () => {
        expect(roiDoMarketing(0, 1200000)).toBeNull();
        expect(roiDoMarketing(undefined, 1200000)).toBeNull();
    });

    it('sem investimento: null', () => {
        expect(roiDoMarketing(4800000, 0)).toBeNull();
    });
});

describe('serieMensalSegura (receita do marketing lida do JSON gravado)', () => {
    it('{ jan: 400000, fev: { toString: null } }: janeiro vale, fevereiro é "não informado", sem lançar erro', () => {
        const serie = { jan: 400000, fev: { toString: null } };
        expect(() => serieMensalSegura(serie)).not.toThrow();
        expect(serieMensalSegura(serie).jan).toBe(400000);
        expect(serieMensalSegura(serie).fev).toBeNull();
        expect(somaDaSerie(serie)).toBe(400000);
    });

    it('texto numérico soma como número, não concatena', () => {
        expect(somaDaSerie({ jan: '400000', fev: 100000 })).toBe(500000);
    });

    it('bloco ausente, null, lista, texto ou objeto estranho: tudo "não informado"', () => {
        for (const v of [undefined, null, [400000], 'abc', 42, { jan: [1] }, { jan: {} }]) {
            expect(somaDaSerie(v), JSON.stringify(v)).toBe(0);
        }
    });

    it('negativo, NaN e Infinity não valem; acima do teto mensal, o teto', () => {
        expect(somaDaSerie({ jan: -5, fev: NaN, mar: Infinity })).toBe(0);
        expect(serieMensalSegura({ jan: 1e20 }).jan).toBe(1e12);
    });
});
