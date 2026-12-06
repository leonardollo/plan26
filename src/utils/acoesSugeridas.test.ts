import { describe, expect, it } from 'vitest';
import { acaoDoPlano, CAMPOS_DA_ACAO_SUGERIDA, validarAcoesSugeridas } from './acoesSugeridas';

const acao = (x: Record<string, unknown> = {}) => ({
    what: 'Contratar um vendedor', why: 'Funil não chega à meta', who: 'Sócio', when: 'Março', where: 'Loja', how: 'Anúncio',
    howMuch: 5000, category: 'Comercial', priority: 'Alta', expectedResult: 'Mais 10 vendas por mês', ...x,
});

describe('validarAcoesSugeridas', () => {
    it('resposta com 3 ações válidas: as 3, com os mesmos campos', () => {
        const r = validarAcoesSugeridas([acao(), acao({ what: 'B' }), acao({ what: 'C' })]);
        expect(r).toHaveLength(3);
        expect(r[0]).toEqual(acao());
    });

    it('ação sem o "o quê" (vazio, só espaços, não texto) é descartada', () => {
        const r = validarAcoesSugeridas([acao({ what: '' }), acao({ what: '   ' }), acao({ what: 42 }), acao({ what: undefined }), acao({ what: 'Fica' })]);
        expect(r.map(a => a.what)).toEqual(['Fica']);
    });

    it('textos limitados a 500 caracteres', () => {
        const longo = 'x'.repeat(900);
        const [a] = validarAcoesSugeridas([acao({ what: longo, why: longo, who: longo, when: longo, where: longo, how: longo, expectedResult: longo })]);
        for (const campo of ['what', 'why', 'who', 'when', 'where', 'how', 'expectedResult'] as const) expect(a[campo]).toHaveLength(500);
    });

    it('custo só se for número finito ≥ 0; senão vazio (null)', () => {
        const custos = [0, 1500.5, -1, NaN, Infinity, -Infinity, '5000', null, undefined];
        const r = validarAcoesSugeridas(custos.map(howMuch => acao({ howMuch })));
        expect(r.map(a => a.howMuch)).toEqual([0, 1500.5, null, null, null, null, null, null, null]);
    });

    it('no máximo 15 propostas', () => {
        const r = validarAcoesSugeridas(Array.from({ length: 20 }, (_, i) => acao({ what: `A${i}` })));
        expect(r).toHaveLength(15);
        expect(r[14].what).toBe('A14');
    });

    it('categoria e prioridade fora da lista viram as padrão de hoje (Estratégico, Alta); campos de texto faltando viram vazio', () => {
        const [a] = validarAcoesSugeridas([{ what: 'Só o quê', category: 'Hackear', priority: 'Urgente' }]);
        expect(a).toEqual({
            what: 'Só o quê', why: '', who: '', when: '', where: '', how: '', howMuch: null,
            category: 'Estratégico', priority: 'Alta', expectedResult: '',
        });
    });

    it('resposta que não é lista, ou itens que não são objeto: nada', () => {
        for (const v of [undefined, null, 'texto', 3, {}]) expect(validarAcoesSugeridas(v)).toEqual([]);
        expect(validarAcoesSugeridas([null, 'a', 1, acao()])).toHaveLength(1);
    });

    it('campos extras da resposta não passam (nem id, status ou ligação a OKR)', () => {
        const [a] = validarAcoesSugeridas([acao({ id: 'x', status: 'Concluído', okrId: 'o', levadaComoGasto: true })]);
        expect(Object.keys(a).sort()).toEqual(['category', 'expectedResult', 'how', 'howMuch', 'priority', 'what', 'when', 'where', 'who', 'why']);
    });

    it('a proposta tem exatamente os campos que o quadro mostra (lista fechada)', () => {
        const [a] = validarAcoesSugeridas([acao({ segredo: 'x' })]);
        expect(Object.keys(a).sort()).toEqual(CAMPOS_DA_ACAO_SUGERIDA.map(([c]) => c).sort());
    });
});

describe('acaoDoPlano', () => {
    it('mesmo formato de hoje: id novo e status "Não Iniciado"', () => {
        const [s] = validarAcoesSugeridas([acao()]);
        expect(acaoDoPlano(s, 'id-1')).toEqual({ ...acao(), id: 'id-1', status: 'Não Iniciado' });
    });
});
