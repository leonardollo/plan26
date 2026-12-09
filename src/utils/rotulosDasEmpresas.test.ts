import { describe, expect, it } from 'vitest';
import { rotulosDasEmpresas } from './rotulosDasEmpresas';

const rotulos = (empresas: { numero: number; nome: string }[]) => [...rotulosDasEmpresas(empresas).values()];

describe('rotulosDasEmpresas', () => {
    it('nomes diferentes aparecem como são', () => {
        expect(rotulos([{ numero: 1, nome: 'Sicscon' }, { numero: 2, nome: 'Hupernikao' }])).toEqual(['Sicscon', 'Hupernikao']);
    });
    it('duas com o mesmo nome ganham o número; a terceira, de outro nome, não', () => {
        expect(rotulos([{ numero: 1, nome: 'Sicscon' }, { numero: 2, nome: 'Sicscon' }, { numero: 3, nome: 'Outra' }]))
            .toEqual(['Sicscon (empresa 1)', 'Sicscon (empresa 2)', 'Outra']);
    });
    it('maiúscula, minúscula e espaço sobrando contam como o mesmo nome', () => {
        expect(rotulos([{ numero: 1, nome: 'SICSCON ' }, { numero: 2, nome: 'sicscon' }])).toEqual(['SICSCON (empresa 1)', 'sicscon (empresa 2)']);
    });
    it('sem nome continua "Empresa N", que já é diferente por si', () => {
        expect(rotulos([{ numero: 1, nome: '' }, { numero: 2, nome: '' }])).toEqual(['Empresa 1', 'Empresa 2']);
    });
    it('lista vazia: nada', () => {
        expect(rotulos([])).toEqual([]);
    });
});
