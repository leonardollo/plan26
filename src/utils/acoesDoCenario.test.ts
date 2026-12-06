import { describe, expect, it } from 'vitest';
import { acaoDaLinha, linhaJaEstaNoPlano, linhasDasAcoesDoCenario } from './acoesDoCenario';
import { validarAcoesSugeridas } from './acoesSugeridas';

describe('linhasDasAcoesDoCenario', () => {
    it('cada linha não vazia, sem marcador de lista, sem repetir', () => {
        expect(linhasDasAcoesDoCenario('- Acelerar contratações\n\n  • Aumentar verba  \n1. Abrir filial\n2) abrir filial\n*   \n')).toEqual([
            'Acelerar contratações', 'Aumentar verba', 'Abrir filial',
        ]);
    });

    it('texto que não é texto: nada; até 200 linhas de até 500 caracteres', () => {
        expect(linhasDasAcoesDoCenario(null)).toEqual([]);
        expect(linhasDasAcoesDoCenario({})).toEqual([]);
        const muitas = Array.from({ length: 250 }, (_, i) => `Ação ${i}`).join('\n');
        expect(linhasDasAcoesDoCenario(muitas)).toHaveLength(200);
        expect(linhasDasAcoesDoCenario('x'.repeat(900))[0]).toHaveLength(500);
    });

    it('linha com HTML continua texto', () => {
        expect(linhasDasAcoesDoCenario('<img src=x onerror=alert(1)>')).toEqual(['<img src=x onerror=alert(1)>']);
    });
});

describe('linhaJaEstaNoPlano e acaoDaLinha', () => {
    it('compara o "o quê" sem espaços nas pontas e sem maiúsculas; lista estragada não quebra', () => {
        expect(linhaJaEstaNoPlano('Abrir filial', [null, { what: ' abrir FILIAL ' }])).toBe(true);
        expect(linhaJaEstaNoPlano('Abrir filial', [{ what: 'Abrir loja' }])).toBe(false);
        expect(linhaJaEstaNoPlano('Abrir filial', 'x')).toBe(false);
    });

    it('a proposta passa na validação das propostas sem mudar', () => {
        expect(validarAcoesSugeridas([acaoDaLinha('Abrir filial')])).toEqual([acaoDaLinha('Abrir filial')]);
    });
});
