import { describe, expect, it } from 'vitest';
import { camposEstimados, novaEstimativa, rotuloDoCampo, semOsCampos } from './estimativaInicial';
import type { FinancialSheetData } from '../types';

const doze = (v: number) => Object.fromEntries(['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'].map(m => [m, v]));
const folha = (linhas: Record<string, Record<string, number>>) => ({
    ...Object.fromEntries(Object.entries(linhas).map(([chave, valores]) => [chave, { values2025: valores }])),
}) as unknown as FinancialSheetData;

describe('estimativa das boas-vindas — registro no plano', () => {
    it('registro estragado não vira linha estimada', () => {
        for (const ruim of [null, {}, { campos: 'receitaBruta' }, 'x', 3]) {
            expect(camposEstimados({ estimativaInicial: ruim as never })).toEqual([]);
        }
    });

    it('só devolve linhas que existem no sistema, na ordem da tela', () => {
        expect(camposEstimados({ estimativaInicial: { campos: ['cmv', '__proto__', 'receitaBruta', 'inventada'] as never } }))
            .toEqual(['receitaBruta', 'cmv']);
        expect(novaEstimativa(['inventada'])).toBeNull();
    });

    it('preencher a receita tira a receita e mantém os custos estimados', () => {
        const plano = { estimativaInicial: novaEstimativa(['receitaBruta', 'cmv', 'despesasOperacionais']) };
        expect(semOsCampos(plano, ['receitaBruta', 'aluguel'])).toEqual({ campos: ['despesasOperacionais', 'cmv'] });
    });

    it('quando a última linha estimada recebe dado, a estimativa acaba', () => {
        expect(semOsCampos({ estimativaInicial: { campos: ['receitaBruta'] } }, ['receitaBruta'])).toBeNull();
        expect(semOsCampos({ estimativaInicial: null }, ['receitaBruta'])).toBeNull();
    });

    it('nome da linha sem (R$) e sem (-)', () => {
        expect(rotuloDoCampo('receitaBruta')).toBe('Receita Bruta Total');
        expect(rotuloDoCampo('impostosSobreFaturamento')).toBe('Impostos');
    });
});

describe('estimativa das boas-vindas — plano anterior ao registro', () => {
    it('receita em 12 meses iguais e custos 60/40: as três linhas são estimativa', () => {
        const antigo = { financialSheet: folha({ receitaBruta: doze(10000), cmv: doze(4800), despesasOperacionais: doze(3200) }) };
        expect(camposEstimados(antigo)).toEqual(['receitaBruta', 'despesasOperacionais', 'cmv']);
    });

    it('receita em 12 meses iguais e custos em outra proporção: só a receita', () => {
        const antigo = { financialSheet: folha({ receitaBruta: doze(10000), cmv: doze(5000), despesasOperacionais: doze(1000) }) };
        expect(camposEstimados(antigo)).toEqual(['receitaBruta']);
    });

    it('receita que varia de um mês para o outro, zerada ou ausente não é estimativa', () => {
        expect(camposEstimados({ financialSheet: folha({ receitaBruta: { ...doze(10000), dez: 12000 } }) })).toEqual([]);
        expect(camposEstimados({ financialSheet: folha({ receitaBruta: doze(0) }) })).toEqual([]);
        expect(camposEstimados({ financialSheet: folha({ receitaBruta: {} }) })).toEqual([]);
        expect(camposEstimados({})).toEqual([]);
    });

    it('receita já trocada pela real e custos 60/40 ainda do assistente: os custos seguem marcados', () => {
        const antigo = { financialSheet: folha({ receitaBruta: { ...doze(10000), dez: 12000 }, cmv: doze(4800), despesasOperacionais: doze(3200) }) };
        expect(camposEstimados(antigo)).toEqual(['despesasOperacionais', 'cmv']);
    });

    it('o arredondamento de centavos ao sair do campo não desfaz o desenho', () => {
        const antigo = { financialSheet: folha({ receitaBruta: { ...doze(8333.333333), jan: 8333.33 } }) };
        expect(camposEstimados(antigo)).toEqual(['receitaBruta']);
    });

    it('depois de confirmar (null), o mesmo desenho não volta a ser estimativa', () => {
        const confirmado = { estimativaInicial: null, financialSheet: folha({ receitaBruta: doze(10000) }) };
        expect(camposEstimados(confirmado)).toEqual([]);
    });

    it('trocar uma linha num plano antigo mantém as outras marcadas', () => {
        const antigo = { financialSheet: folha({ receitaBruta: doze(10000), cmv: doze(4800), despesasOperacionais: doze(3200) }) };
        expect(semOsCampos(antigo, ['receitaBruta'])).toEqual({ campos: ['despesasOperacionais', 'cmv'] });
    });
});
