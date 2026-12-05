import { describe, expect, it } from 'vitest';
import { ActionPlanItem } from '../../types';
import { acoesQueAImportacaoTroca, mesclarAcoesDoDiagnostico } from './acoesDoDiagnostico';

const acao = (id: string, what: string, extra: Partial<ActionPlanItem> = {}): ActionPlanItem => ({
    id, what, why: '', who: '', when: '', where: '', how: '', howMuch: 0, status: 'Não Iniciado',
    category: 'Estratégico', priority: 'Média', expectedResult: '', ...extra,
});

describe('mesclarAcoesDoDiagnostico', () => {
    const importadaAntiga = acao('dpe-acao-0-111', 'Contratar vendedor');
    const importadaLigada = acao('dpe-acao-1-222', 'Abrir canal', { okrId: 'o1', keyResultId: 'k1' });
    const manual = acao('8f1c-uuid', 'Treinar o time');
    const doOkr = acao('9a2d-uuid', '', { okrId: 'o1', keyResultId: 'k2' });

    it('troca só as importadas sem ligação; ficam as ligadas a um resultado-chave e as criadas depois (mão, IA, OKR)', () => {
        const novas = [acao('dpe-acao-0-333', 'Revisar preços'), acao('dpe-acao-1-444', 'Contratar vendedor')];
        const r = mesclarAcoesDoDiagnostico([importadaAntiga, importadaLigada, manual, doOkr], novas);
        expect(r.map(a => a.id)).toEqual(['dpe-acao-1-222', '8f1c-uuid', '9a2d-uuid', 'dpe-acao-0-333', 'dpe-acao-1-444']);
    });

    it('a importada ligada não volta duplicada: a nova com o mesmo "o quê" fica de fora', () => {
        const r = mesclarAcoesDoDiagnostico([importadaLigada], [acao('dpe-acao-0-555', ' Abrir canal ')]);
        expect(r.map(a => a.id)).toEqual(['dpe-acao-1-222']);
    });

    it('lista atual estragada ou vazia: descarta o que não é ação, não apaga o que é, sem lançar', () => {
        const novas = [acao('dpe-acao-0-1', 'X')];
        expect(mesclarAcoesDoDiagnostico(undefined, novas)).toEqual(novas);
        const estranha = { what: { toString: null } };
        expect(mesclarAcoesDoDiagnostico([null, 'lixo', estranha] as any, novas)).toEqual([estranha, ...novas]);
    });

    it('a tela conta só as que serão trocadas', () => {
        expect(acoesQueAImportacaoTroca([importadaAntiga, importadaLigada, manual, doOkr, null] as any)).toBe(1);
        expect(acoesQueAImportacaoTroca(undefined)).toBe(0);
    });
});
