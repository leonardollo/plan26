import { describe, expect, it } from 'vitest';
import { validarResultadosSugeridos } from './resultadosSugeridos';

describe('validarResultadosSugeridos', () => {
    it('até 4 resultados com nome; unidade fora da lista vira número; valores inválidos viram vazio', () => {
        const r = validarResultadosSugeridos({
            resultados: [
                { nome: ' NPS de 80 ', unidade: 'number', valorAtual: 60, meta: 80 },
                { nome: 'Receita do Sudeste', unidade: 'currency', meta: 'muito' },
                { nome: '', unidade: 'number' },
                { nome: 'Indicação', unidade: 'kg', valorAtual: Infinity, meta: -5 },
                { nome: 'Quatro', unidade: 'percentage', meta: 10 },
                { nome: 'Cinco', unidade: 'number' },
            ],
        });
        expect(r).toEqual([
            { nome: 'NPS de 80', unidade: 'number', valorAtual: 60, meta: 80 },
            { nome: 'Receita do Sudeste', unidade: 'currency', valorAtual: null, meta: null },
            { nome: 'Indicação', unidade: 'number', valorAtual: null, meta: -5 },
            { nome: 'Quatro', unidade: 'percentage', valorAtual: null, meta: 10 },
        ]);
    });

    it('resposta estragada: lista vazia', () => {
        for (const r of [null, 'x', [], {}, { resultados: 'x' }, { resultados: [null, 3, 'a'] }]) {
            expect(validarResultadosSugeridos(r)).toEqual([]);
        }
    });

    it('nome longo é cortado em 200; texto com HTML continua texto', () => {
        const [r] = validarResultadosSugeridos({ resultados: [{ nome: '<img src=x onerror=alert(1)>' + 'a'.repeat(300), unidade: 'number' }] });
        expect(r.nome.length).toBe(200);
        expect(r.nome.startsWith('<img')).toBe(true);
    });
});
