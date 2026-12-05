import { describe, expect, it } from 'vitest';
import { ActionPlanItem } from '../../types';
import { acoesQueAImportacaoTroca, chaveDaAcaoDoDiagnostico, comIdentidadeDoDiagnostico, mesclarAcoesDoDiagnostico } from './acoesDoDiagnostico';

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

    it('importada antes desta entrega (sem identidade) e ligada: não volta duplicada quando o conteúdo é o mesmo', () => {
        const nova = acao('dpe-acao-0-555', ' Abrir canal ', { origemDoDiagnostico: chaveDaAcaoDoDiagnostico('Abrir canal', '', '') });
        const r = mesclarAcoesDoDiagnostico([importadaLigada], [nova]);
        expect(r.map(a => a.id)).toEqual(['dpe-acao-1-222']);
    });

    it('ação manual com o mesmo título de uma do diagnóstico não a suprime (a da Ana não apaga a do Bruno)', () => {
        const daAna = acao('uuid-ana', 'Contratar vendedor', { who: 'Ana' });
        const doBruno = acao('dpe-acao-0-9', 'Contratar vendedor', { who: 'Bruno', origemDoDiagnostico: chaveDaAcaoDoDiagnostico('Contratar vendedor', 'Bruno', '') });
        expect(mesclarAcoesDoDiagnostico([daAna], [doBruno]).map(a => a.id)).toEqual(['uuid-ana', 'dpe-acao-0-9']);
    });

    it('importada ligada e renomeada pelo aluno: a próxima importação não traz a original de novo', () => {
        const chave = chaveDaAcaoDoDiagnostico('Abrir canal', 'Bruno', 'mar/2027');
        const renomeada = acao('dpe-acao-1-222', 'Abrir canal no Instagram', { who: 'Bruno', okrId: 'o1', keyResultId: 'k1', origemDoDiagnostico: chave });
        const deNovo = acao('dpe-acao-0-777', 'Abrir canal', { who: 'Bruno', when: 'mar/2027', origemDoDiagnostico: chave });
        expect(mesclarAcoesDoDiagnostico([renomeada], [deNovo]).map(a => a.id)).toEqual(['dpe-acao-1-222']);
    });

    it('a identidade: título, responsável e prazo, sem diferença de espaços, maiúsculas e acentos; repetida na mesma importação ganha #2', () => {
        expect(chaveDaAcaoDoDiagnostico('  Abrir  Canal ', 'JOÃO', 'Mar ')).toBe(chaveDaAcaoDoDiagnostico('abrir canal', 'joao', 'mar'));
        expect(chaveDaAcaoDoDiagnostico('Abrir canal', 'Ana', '')).not.toBe(chaveDaAcaoDoDiagnostico('Abrir canal', 'Bruno', ''));
        // Separador dentro do texto não pode juntar duas ações diferentes na mesma chave.
        expect(chaveDaAcaoDoDiagnostico('A|B', 'C', 'D')).not.toBe(chaveDaAcaoDoDiagnostico('A', 'B|C', 'D'));
        const [a, b] = comIdentidadeDoDiagnostico([acao('dpe-acao-0-1', 'X'), acao('dpe-acao-1-2', 'x ')]);
        expect(a.origemDoDiagnostico).toBe(chaveDaAcaoDoDiagnostico('X', '', ''));
        expect(b.origemDoDiagnostico).toBe(`${chaveDaAcaoDoDiagnostico('X', '', '')}#2`);
        expect(chaveDaAcaoDoDiagnostico({ toString: null } as any, null as any, 5 as any)).toBe(chaveDaAcaoDoDiagnostico('', '', '5'));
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
