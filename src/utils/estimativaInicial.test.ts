import { describe, expect, it } from 'vitest';
import { camposEstimados, rotuloDoCampo, semOsCampos } from './estimativaInicial';

describe('estimativa das boas-vindas', () => {
    it('sem registro, ou com registro estragado, não há linha estimada', () => {
        for (const ruim of [undefined, null, {}, { campos: 'receitaBruta' }, 'x', 3]) {
            expect(camposEstimados(ruim)).toEqual([]);
        }
    });

    it('só devolve linhas que existem no sistema, na ordem da tela', () => {
        expect(camposEstimados({ campos: ['cmv', '__proto__', 'receitaBruta', 'inventada'] })).toEqual(['receitaBruta', 'cmv']);
    });

    it('importar a receita tira a receita e mantém os custos estimados', () => {
        const antes = { campos: ['receitaBruta', 'cmv', 'despesasOperacionais'] };
        expect(semOsCampos(antes, ['receitaBruta', 'aluguel'])).toEqual({ campos: ['despesasOperacionais', 'cmv'] });
    });

    it('quando a última linha estimada recebe dado, a estimativa acaba', () => {
        expect(semOsCampos({ campos: ['receitaBruta'] }, ['receitaBruta'])).toBeNull();
        expect(semOsCampos(null, ['receitaBruta'])).toBeNull();
    });

    it('nome da linha sem (R$) e sem (-)', () => {
        expect(rotuloDoCampo('receitaBruta')).toBe('Receita Bruta Total');
        expect(rotuloDoCampo('impostosSobreFaturamento')).toBe('Impostos');
    });
});
