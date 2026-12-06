import { describe, expect, it } from 'vitest';
import { oQueFazNoOrcamento, pontosDoMercado } from './oQueFazNoOrcamento';

describe('o que cada linha da ponte faz no orçamento', () => {
    it('mercado: a parcela "Tendência de Mercado" da nota estratégica, calculada na hora', () => {
        expect(pontosDoMercado(8)).toBe(1.5);
        expect(pontosDoMercado(12)).toBe(3);
        expect(pontosDoMercado(3)).toBe(0.75);
        // Sem crescimento informado (0, vazio ou texto), a nota estratégica conta −1,5.
        for (const v of [0, null, undefined, 'x']) expect(pontosDoMercado(v)).toBe(-1.5);
        expect(oQueFazNoOrcamento('mercado', { crescimentoMercadoPct: 8, bonusPct: 0, anoBase: 2026 })).toContain('hoje vale +1,5 ponto de crescimento no cenário em %');
        expect(oQueFazNoOrcamento('mercado', { crescimentoMercadoPct: 12, bonusPct: 0, anoBase: 2026 })).toContain('hoje vale +3 pontos de crescimento');
        expect(oQueFazNoOrcamento('mercado', { crescimentoMercadoPct: 0, bonusPct: 0, anoBase: 2026 })).toContain('hoje vale −1,5 ponto de crescimento');
    });

    it('preço, clientes novos e perdidos só explicam a meta; produtividade soma o bônus', () => {
        const e = { crescimentoMercadoPct: 0, bonusPct: 1.9, anoBase: 2031 };
        expect(oQueFazNoOrcamento('preco', e)).toBe('Só explica a meta: o reajuste não muda a receita do orçamento.');
        expect(oQueFazNoOrcamento('clientesNovos', e)).toBe('A receita esperada dos canais só explica a meta. O que muda o orçamento é a verba dos canais, que vira o marketing do cenário em modo Partir da meta.');
        expect(oQueFazNoOrcamento('clientesPerdidos', e)).toBe('Só explica a meta: mostra quanto da receita de 2031 você perde se a retenção continuar igual.');
        expect(oQueFazNoOrcamento('produtividade', e)).toBe('No cenário em %, soma +1,9 ponto ao crescimento (bônus de produtividade).');
        expect(oQueFazNoOrcamento('produtividade', { ...e, bonusPct: 2.5 })).toBe('No cenário em %, soma +2,5 pontos ao crescimento (bônus de produtividade).');
    });
});
