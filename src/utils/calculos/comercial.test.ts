import { describe, expect, it } from 'vitest';
import { divergeMaisDe5Pct, driversDoFunilEDemanda, paraGravar } from './comercial';

describe('paraGravar: o número vai com ponto decimal, que o parseFloat da gravação entende', () => {
    it.each([
        [0.75, 2, '0.75'],
        [1234.56, 2, '1234.56'],
        [2.5, 2, '2.5'],
        [100, 0, '100'],
    ])('%s com %s casas → "%s" (e volta ao mesmo número)', (n, casas, texto) => {
        expect(paraGravar(n, casas)).toBe(texto);
        expect(parseFloat(paraGravar(n, casas))).toBe(n);
    });
});

describe('driversDoFunilEDemanda: sem dado não inventa número', () => {
    const base = { leadsDoAno: 1200, taxas: [50, 30, 5] as unknown[], conversaoDoAnoBase: null, ticketDoFunil: 1234.56, ticketDoAnoBase: 900, receitaDoAnoBase: 1080000 };

    it('com tudo: leads ÷ 12, conversão das três taxas (0,75%), ticket do funil, clientes ativos do ano base', () => {
        const d = driversDoFunilEDemanda(base);
        expect(d.leadsQualificados).toBe(100);
        expect(d.taxaConversao).toBeCloseTo(0.75, 10);
        expect(d.ticketMedio).toBe(1234.56);
        // 1.080.000 ÷ 12 ÷ 900 = 100 clientes ativos por mês.
        expect(d.clientesRecorrentes).toBe(100);
        expect(d.faltas).toEqual([]);
    });

    it('sem taxas no funil e sem conversão medida no ano base: a conversão fica sem número (antes virava 1%)', () => {
        const d = driversDoFunilEDemanda({ ...base, taxas: [0, 30, 5] });
        expect(d.taxaConversao).toBeNull();
        expect(d.faltas.join(' ')).toMatch(/taxas de conversão do funil/);
    });

    it('sem taxas no funil, com conversão medida no ano base: usa a do ano base', () => {
        expect(driversDoFunilEDemanda({ ...base, taxas: [], conversaoDoAnoBase: 2.5 }).taxaConversao).toBe(2.5);
    });

    it('sem ticket do ano base: clientes recorrentes ficam sem número (antes dividia por 1)', () => {
        const d = driversDoFunilEDemanda({ ...base, ticketDoAnoBase: 0 });
        expect(d.clientesRecorrentes).toBeNull();
        // O ticket do funil continua valendo.
        expect(d.ticketMedio).toBe(1234.56);
    });

    it('sem ticket nenhum e sem leads: tudo sem número, e a lista diz o que falta', () => {
        const d = driversDoFunilEDemanda({ leadsDoAno: 0, taxas: [], conversaoDoAnoBase: null, ticketDoFunil: null, ticketDoAnoBase: null, receitaDoAnoBase: null });
        expect(d).toMatchObject({ leadsQualificados: null, taxaConversao: null, ticketMedio: null, clientesRecorrentes: null });
        expect(d.faltas).toHaveLength(4);
    });

    it('texto, NaN ou negativo gravados: tratados como sem dado, nunca NaN', () => {
        const d = driversDoFunilEDemanda({ leadsDoAno: NaN, taxas: ['abc', 30, 5], conversaoDoAnoBase: NaN, ticketDoFunil: -5, ticketDoAnoBase: NaN, receitaDoAnoBase: 100 });
        expect([d.leadsQualificados, d.taxaConversao, d.ticketMedio, d.clientesRecorrentes]).toEqual([null, null, null, null]);
    });
});

describe('divergeMaisDe5Pct: o aviso "qual vale?" de Metas contra o Comercial', () => {
    it.each([
        [2, 0.75, true],
        [0.78, 0.75, false],
        [0.79, 0.75, true],
        [25, 10, true],
        [10.4, 10, false],
        [null, 10, false],
        [0, 10, false],
        ['abc', 10, false],
        [5, 0, false],
    ])('aqui %s, no Comercial %s → %s', (aqui, la, esperado) => {
        expect(divergeMaisDe5Pct(aqui, la)).toBe(esperado);
    });
});
