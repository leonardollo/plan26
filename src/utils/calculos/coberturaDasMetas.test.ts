import { describe, expect, it } from 'vitest';
import { coberturaDasMetas } from './coberturaDasMetas';

const okrs = [
    { id: 'o1', objective: 'Vender mais', keyResults: [
        { id: 'k1', name: 'Faturamento', unit: 'currency', startValue: 100, targetValue: 200 },
        { id: 'k2', name: 'Clientes novos', unit: 'xx', startValue: 'a', targetValue: 50 },
    ] },
    { id: 'o2', objective: 'Time', keyResults: [{ id: 'k3', name: 'Contratar' }, null, { name: 'sem id' }] },
    null, { objective: 'sem id', keyResults: [] },
];

describe('coberturaDasMetas', () => {
    it('conta ações por resultado-chave; os sem ação vêm em "semAcao"', () => {
        const c = coberturaDasMetas(okrs, [
            { id: 'a', okrId: 'o1', keyResultId: 'k1' }, { id: 'b', okrId: 'o1', keyResultId: 'k1' }, { id: 'c', okrId: 'o2', keyResultId: 'k3' },
        ]);
        expect(c.objetivos.map(o => [o.okrId, o.resultados.map(r => [r.krId, r.acoes])])).toEqual([
            ['o1', [['k1', 2], ['k2', 0]]], ['o2', [['k3', 1]]],
        ]);
        expect(c.semAcao.map(r => r.krId)).toEqual(['k2']);
        expect(c.semAcao[0]).toMatchObject({ unidade: 'number', inicio: null, meta: 50, objetivo: 'Vender mais', nome: 'Clientes novos' });
        expect(c.acoesSemMeta).toBe(0);
    });

    it('ação ligada a OKR ou resultado removido conta como sem meta e não quebra; ação nula é ignorada', () => {
        const c = coberturaDasMetas(okrs, [{ okrId: 'apagado', keyResultId: 'k1' }, { okrId: 'o1', keyResultId: 'k9' }, { okrId: 'o1' }, {}, null, 'x']);
        expect(c.acoesSemMeta).toBe(4);
        expect(c.semAcao.map(r => r.krId)).toEqual(['k1', 'k2', 'k3']);
    });

    it('sem OKR ou dado que não é lista: vazio', () => {
        expect(coberturaDasMetas(null, null)).toEqual({ objetivos: [], semAcao: [], acoesSemMeta: 0 });
        expect(coberturaDasMetas('x', { a: 1 })).toEqual({ objetivos: [], semAcao: [], acoesSemMeta: 0 });
    });
});
