import { describe, expect, it } from 'vitest';
import { contaDoImpostoPorProduto, impostoPorProdutoLido, LIMITE_DE_LINHAS_POR_PRODUTO } from './impostoPorProduto';
import type { ImpostoPorProduto } from '../../types';

const linha = (parte: Partial<ImpostoPorProduto>): ImpostoPorProduto =>
    ({ id: parte.id ?? 'a', nome: '', receita: null, parteTributada: null, anexo: '', aliquota: null, ...parte });

describe('contaDoImpostoPorProduto', () => {
    it('Simples com dois anexos: a faixa vem do faturamento da empresa inteira e cada linha usa a sua tabela', () => {
        const conta = contaDoImpostoPorProduto([
            linha({ id: 'a', receita: 800000, anexo: 'I' }),
            linha({ id: 'b', receita: 400000, anexo: 'III' }),
        ], true);
        expect(conta.faturamentoDaFaixa).toBe(1200000);
        expect(conta.linhas[0].aliquota).toBeCloseTo(8.825, 3);
        expect(conta.linhas[1].aliquota).toBeCloseTo(13.03, 3);
        expect(conta.linhas[0].imposto).toBeCloseTo(70600, 2);
        expect(conta.linhas[1].imposto).toBeCloseTo(52120, 2);
        expect(conta.media).toBeCloseTo(10.2267, 3);
    });

    it('o faturamento informado da empresa manda na faixa, mesmo com linhas que somam menos', () => {
        const conta = contaDoImpostoPorProduto([linha({ receita: 100000, anexo: 'III' })], true, 1200000);
        expect(conta.linhas[0].aliquota).toBeCloseTo(13.03, 3);
    });

    it('parte da receita que não paga imposto entra como 0%', () => {
        const conta = contaDoImpostoPorProduto([
            linha({ id: 'a', receita: 1000000, parteTributada: 60, aliquota: 10 }),
            linha({ id: 'b', receita: 500000, parteTributada: 0 }),
        ], false);
        expect(conta.linhas[0].imposto).toBe(60000);
        expect(conta.linhas[1]).toMatchObject({ aliquota: 0, imposto: 0, falta: null });
        expect(conta.media).toBeCloseTo(4, 6);
    });

    it('alíquota digitada vale mais que o anexo', () => {
        const conta = contaDoImpostoPorProduto([linha({ receita: 100000, anexo: 'III', aliquota: 5 })], true);
        expect(conta.linhas[0]).toMatchObject({ aliquota: 5, origem: 'digitada', imposto: 5000 });
    });

    it('sem média enquanto uma linha com receita não tem imposto: diz o que falta', () => {
        const simples = contaDoImpostoPorProduto([linha({ id: 'a', receita: 100, aliquota: 5 }), linha({ id: 'b', receita: 100 })], true);
        expect(simples.media).toBeNull();
        expect(simples.linhas[1].falta).toBe('anexoOuAliquota');
        expect(contaDoImpostoPorProduto([linha({ receita: 100 })], false).linhas[0].falta).toBe('aliquota');
    });

    it('fora do Simples o anexo guardado é ignorado', () => {
        expect(contaDoImpostoPorProduto([linha({ receita: 100, anexo: 'III' })], false).linhas[0].falta).toBe('aliquota');
    });

    it('acima do limite do Simples pede a alíquota; linha sem receita não entra na média', () => {
        expect(contaDoImpostoPorProduto([linha({ receita: 6000000, anexo: 'I' })], true).linhas[0].falta).toBe('acimaDoSimples');
        const conta = contaDoImpostoPorProduto([linha({ id: 'a', receita: 100, aliquota: 10 }), linha({ id: 'b', aliquota: 50 })], false);
        expect(conta.linhas[1].falta).toBe('receita');
        expect(conta.media).toBe(10);
    });

    it('lista vazia: sem média', () => {
        expect(contaDoImpostoPorProduto([], true).media).toBeNull();
    });

    it('números fora do intervalo são contidos: parte acima de 100 vale 100, receita negativa vale 0', () => {
        const conta = contaDoImpostoPorProduto([linha({ receita: 1000, parteTributada: 250, aliquota: 10 }), linha({ id: 'b', receita: -50, aliquota: 10 })], false);
        expect(conta.linhas[0].imposto).toBe(100);
        expect(conta.receitaTotal).toBe(1000);
    });
});

describe('impostoPorProdutoLido', () => {
    it('o que não é lista vale ausente', () => {
        for (const ruim of [undefined, null, 'x', 3, { a: 1 }]) expect(impostoPorProdutoLido(ruim)).toBeUndefined();
    });

    it('fica só o que tem o formato certo: sem id, repetido e não-objeto saem; texto e número são conferidos', () => {
        const lido = impostoPorProdutoLido([
            { id: 'a', nome: 'Consultoria', receita: 1000, parteTributada: 150, anexo: 'anexo 3', aliquota: -2, extra: '<script>' },
            { id: 'a', nome: 'repetida' },
            { nome: 'sem id' },
            'texto', null,
            { id: 'b', nome: 7, receita: '1000', anexo: 'X', aliquota: Infinity },
        ]);
        expect(lido).toEqual([
            { id: 'a', nome: 'Consultoria', receita: 1000, parteTributada: 100, anexo: 'III', aliquota: null },
            { id: 'b', nome: '', receita: null, parteTributada: null, anexo: '', aliquota: null },
        ]);
    });

    it('corta o nome em 120 letras e a lista no limite de linhas', () => {
        const muitas = Array.from({ length: LIMITE_DE_LINHAS_POR_PRODUTO + 10 }, (_, i) => ({ id: `l${i}`, nome: 'n'.repeat(500) }));
        const lido = impostoPorProdutoLido(muitas)!;
        expect(lido).toHaveLength(LIMITE_DE_LINHAS_POR_PRODUTO);
        expect(lido[0].nome).toHaveLength(120);
    });
});
