import { describe, expect, it } from 'vitest';
import {
    fotoDaConsulta, fotoDaEconomiaSegura, fotoVelha, fraseDaMetaComEconomia, fraseDaSelicPrevista, selicAoMes,
} from './economiaDoPlano';

const FOTO = {
    buscadoEm: '2026-12-06T15:00:00.000Z',
    selicHoje: 15, ipca12m: 4.5, dolar: 5.4,
    focus: { ano: 2027, ipca: 4.2, selic: 12, pib: 1.8, cambio: 5.5 },
};

describe('fotoDaEconomiaSegura', () => {
    it('foto boa passa igual', () => {
        expect(fotoDaEconomiaSegura(FOTO)).toEqual(FOTO);
    });

    it('número estragado (texto, objeto, NaN, Infinity) vira null; o resto fica', () => {
        const f = fotoDaEconomiaSegura({ ...FOTO, selicHoje: '15', ipca12m: {}, dolar: NaN, focus: { ...FOTO.focus, pib: Infinity } });
        expect(f).toEqual({ ...FOTO, selicHoje: null, ipca12m: null, dolar: null, focus: { ...FOTO.focus, pib: null } });
    });

    it('sem data, data inválida, nada aproveitável ou não objeto: ausente', () => {
        expect(fotoDaEconomiaSegura(undefined)).toBeUndefined();
        expect(fotoDaEconomiaSegura('economia')).toBeUndefined();
        expect(fotoDaEconomiaSegura([])).toBeUndefined();
        expect(fotoDaEconomiaSegura({ ...FOTO, buscadoEm: 'ontem' })).toBeUndefined();
        expect(fotoDaEconomiaSegura({ ...FOTO, buscadoEm: undefined })).toBeUndefined();
        expect(fotoDaEconomiaSegura({ buscadoEm: FOTO.buscadoEm, selicHoje: 'x', focus: 'y' })).toBeUndefined();
    });

    it('focus sem ano inteiro: os números do Focus não valem (não se sabe de que ano são)', () => {
        const f = fotoDaEconomiaSegura({ ...FOTO, focus: { ...FOTO.focus, ano: '2027' } })!;
        expect(f.focus).toEqual({ ano: null, ipca: null, selic: null, pib: null, cambio: null });
        expect(f.selicHoje).toBe(15);
    });
});

describe('fotoDaConsulta', () => {
    it('copia os valores da consulta e marca a hora do clique; o que faltou vira null', () => {
        const agora = new Date('2026-12-06T15:00:00.000Z');
        const foto = fotoDaConsulta({
            consultadoEm: '2026-12-06',
            selic: { valor: 15, data: '2026-12-05' },
            focus: { ano: 2027, ipca: { valor: 4.2, data: '2026-11-28' } },
        }, agora);
        expect(foto).toEqual({
            buscadoEm: '2026-12-06T15:00:00.000Z',
            selicHoje: 15, ipca12m: null, dolar: null,
            focus: { ano: 2027, ipca: 4.2, selic: null, pib: null, cambio: null },
        });
    });
});

describe('selicAoMes', () => {
    it('Selic 12% ao ano → 0,95% ao mês (juro composto)', () => {
        expect(selicAoMes(12)).toBeCloseTo(0.9489, 4);
    });
});

describe('fotoVelha', () => {
    it('mais de 30 dias é velha; 30 ou menos, não; sem foto, não', () => {
        const foto = { ...FOTO, buscadoEm: '2026-11-01T12:00:00.000Z' };
        expect(fotoVelha(foto, new Date('2026-12-01T12:00:00.000Z'))).toBe(false);
        expect(fotoVelha(foto, new Date('2026-12-02T12:00:00.000Z'))).toBe(true);
        expect(fotoVelha(undefined, new Date('2026-12-02T12:00:00.000Z'))).toBe(false);
    });
});

describe('fraseDaMetaComEconomia', () => {
    it('meta 26.000.000 sobre 20.000.000, IPCA 4,2 e PIB 1,8 → cresce 30%; a economia 1,8% com inflação de 4,2%', () => {
        expect(fraseDaMetaComEconomia(26000000, 20000000, FOTO, { anoPlano: 2027, anoBase: 2026 }))
            .toBe('Sua meta cresce 30% sobre 2026; a economia deve crescer 1,8% (PIB) com inflação de 4,2%.');
    });

    it('sem foto, Focus de outro ano, sem PIB e sem IPCA, ou sem receita do ano base: nenhuma frase', () => {
        const anos = { anoPlano: 2027, anoBase: 2026 };
        expect(fraseDaMetaComEconomia(26000000, 20000000, undefined, anos)).toBeNull();
        expect(fraseDaMetaComEconomia(26000000, 20000000, FOTO, { anoPlano: 2028, anoBase: 2027 })).toBeNull();
        expect(fraseDaMetaComEconomia(26000000, 20000000, { ...FOTO, focus: { ...FOTO.focus, pib: null, ipca: null } }, anos)).toBeNull();
        expect(fraseDaMetaComEconomia(26000000, 0, FOTO, anos)).toBeNull();
        expect(fraseDaMetaComEconomia(0, 20000000, FOTO, anos)).toBeNull();
    });

    it('só um dos dois: a frase fala só do que existe', () => {
        const anos = { anoPlano: 2027, anoBase: 2026 };
        expect(fraseDaMetaComEconomia(26000000, 20000000, { ...FOTO, focus: { ...FOTO.focus, ipca: null } }, anos))
            .toBe('Sua meta cresce 30% sobre 2026; a economia deve crescer 1,8% (PIB).');
        expect(fraseDaMetaComEconomia(26000000, 20000000, { ...FOTO, focus: { ...FOTO.focus, pib: null } }, anos))
            .toBe('Sua meta cresce 30% sobre 2026; a inflação prevista é de 4,2%.');
    });
});

describe('fraseDaSelicPrevista', () => {
    it('Selic prevista 12% para 2027 → referência com 0,95% ao mês; de outro ano ou sem foto, nada', () => {
        expect(fraseDaSelicPrevista(FOTO, 2027))
            .toBe('Referência: a Selic prevista para 2027 é 12% ao ano (0,95% ao mês). Bancos cobram acima disso.');
        expect(fraseDaSelicPrevista(FOTO, 2028)).toBeNull();
        expect(fraseDaSelicPrevista(undefined, 2027)).toBeNull();
        expect(fraseDaSelicPrevista({ ...FOTO, focus: { ...FOTO.focus, selic: null } }, 2027)).toBeNull();
    });
});
