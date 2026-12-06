import { describe, expect, it } from 'vitest';
import { fonteSegura, guardarItem, itemDaPesquisa, MAX_GUARDADOS, pesquisaGuardada, removerItem } from './pesquisaDoNegocio';

const item = (n: number, extra: Record<string, unknown> = {}) => ({
    grupo: 'mercado' as const, titulo: `Título ${n}`, resumo: `Resumo ${n}`, fonte: `https://exemplo.com.br/${n}`, nomeDaFonte: 'Exemplo', ...extra,
});

describe('pesquisa do negócio: só fonte http/https, texto curto', () => {
    it('fonte: http e https passam; javascript:, data:, texto e vazio não', () => {
        expect(fonteSegura('https://sebrae.com.br/x')).toBe('https://sebrae.com.br/x');
        expect(fonteSegura('http://ibge.gov.br')).toBe('http://ibge.gov.br/');
        expect(fonteSegura('javascript:alert(1)')).toBeNull();
        expect(fonteSegura('data:text/html,<b>x</b>')).toBeNull();
        expect(fonteSegura('sebrae.com.br')).toBeNull();
        expect(fonteSegura('')).toBeNull();
        expect(fonteSegura(42)).toBeNull();
    });

    it('item sem fonte ou sem título é descartado; resumo passa de 400 caracteres e é cortado; sem nome, o domínio', () => {
        expect(itemDaPesquisa('mercado', { titulo: 'x', resumo: 'y' })).toBeNull();
        expect(itemDaPesquisa('mercado', { ...item(1), titulo: '  ' })).toBeNull();
        const longo = itemDaPesquisa('mercado', { ...item(1), resumo: `a\nb${'x'.repeat(600)}`, nomeDaFonte: '' })!;
        expect(longo.resumo.startsWith('a b')).toBe(true);
        expect(longo.resumo).toHaveLength(400);
        expect(longo.nomeDaFonte).toBe('exemplo.com.br');
    });

    it('guardar: só o item clicado, sem repetir, até 30', () => {
        const um = guardarItem(undefined, item(1), '2026-12-06T10:00:00.000Z');
        expect(um).toEqual([{ ...item(1), guardadoEm: '2026-12-06T10:00:00.000Z' }]);
        expect(guardarItem(um, item(1), 'depois')).toEqual(um);
        const cheia = Array.from({ length: MAX_GUARDADOS }, (_, i) => ({ ...item(i), guardadoEm: 'x' }));
        expect(guardarItem(cheia, item(99), 'y')).toHaveLength(MAX_GUARDADOS);
    });

    it('remover tira só aquele item', () => {
        const dois = [{ ...item(1), guardadoEm: 'a' }, { ...item(2), guardadoEm: 'b' }];
        expect(removerItem(dois, item(1))).toEqual([dois[1]]);
    });

    it('lista gravada estragada: fica só o que vale (plano antigo: vazia)', () => {
        expect(pesquisaGuardada(undefined)).toEqual([]);
        expect(pesquisaGuardada('x')).toEqual([]);
        const lida = pesquisaGuardada([
            { ...item(1), guardadoEm: 'a' },
            { ...item(2), fonte: 'javascript:alert(1)', guardadoEm: 'b' },
            { ...item(3), grupo: 'outro', guardadoEm: 'c' },
            null,
        ]);
        expect(lida.map(i => i.titulo)).toEqual(['Título 1']);
    });
});
