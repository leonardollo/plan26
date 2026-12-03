import { describe, expect, it } from 'vitest';
import { lerValorDigitado } from './lerValorDigitado';

describe('lerValorDigitado', () => {
    it.each([
        ['1.200.000', 1_200_000],
        ['1.200.000,50', 1_200_000.5],
        ['1,200,000', 1_200_000],
        ['1,200,000.50', 1_200_000.5],
        ['1500000.50', 1_500_000.5],
        ['1500000,5', 1_500_000.5],
        ['1200000', 1_200_000],
        ['1,5', 1.5],
        ['1.5', 1.5],
        ['1.234', 1234],
        ['1,234', 1234],
        ['1.234.5', 12345],
        ['R$ 1.200.000,00', 1_200_000],
        ['  300  ', 300],
    ])('"%s" vira %s', (texto, esperado) => {
        expect(lerValorDigitado(texto)).toBeCloseTo(esperado, 6);
    });

    it.each(['', '   ', ',', '.', 'abc', ',,.'])('"%s" vira null', texto => {
        expect(lerValorDigitado(texto)).toBeNull();
    });
});
