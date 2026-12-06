import { describe, expect, it } from 'vitest';
import { MONTHS } from '../types';
import type { MonthlyData } from '../types';
import { LINHAS_BP, LINHAS_DFC, LINHAS_DRE, diferencaDoBalanco, totalDoAno } from './linhasDoPlanoFinanceiro';

const crescendo = (inicio: number, passo: number): MonthlyData =>
    MONTHS.reduce((acc, m, i) => ({ ...acc, [m]: inicio + passo * i }), {} as MonthlyData);

describe('coluna do ano', () => {
    // Saldos de 1.650.000 a 1.760.000: somar dava 20.460.000 de "saldo inicial".
    const saldos = crescendo(1650000, 10000);

    it('saldo inicial do ano = o de janeiro; saldo final = o de dezembro; fluxo soma', () => {
        expect(totalDoAno(saldos, 'janeiro')).toBe(1650000);
        expect(totalDoAno(saldos, 'dezembro')).toBe(1760000);
        expect(totalDoAno(crescendo(100, 0))).toBe(1200);
    });

    it('linha ausente ou estragada vale 0, sem NaN', () => {
        expect(totalDoAno(undefined)).toBe(0);
        expect(totalDoAno({ jan: 'abc' as any, dez: null }, 'dezembro')).toBe(0);
    });

    it('no fluxo de caixa, só o caixa do início pega janeiro e só o do fim pega dezembro', () => {
        const especiais = LINHAS_DFC.filter(l => l.total && l.total !== 'soma').map(l => [l.key, l.total]);
        expect(especiais).toEqual([['saldoInicialCaixa', 'janeiro'], ['saldoFinalCaixa', 'dezembro']]);
    });
});

describe('rótulos', () => {
    it('toda linha diz de onde vem e nenhuma sigla aparece sem o nome por extenso', () => {
        [...LINHAS_DRE, ...LINHAS_DFC, ...LINHAS_BP].forEach(l => {
            expect(l.deOndeVem, l.key).toBeTruthy();
            ['EBITDA', 'EBIT', 'FCO', 'FCI', 'FCF', 'IRPJ'].forEach(sigla => {
                if (new RegExp(`\\b${sigla}\\b`).test(l.label)) expect(l.label, l.key).toMatch(/\(.*\)/);
            });
        });
    });

    it('o fluxo de caixa mostra as linhas do método indireto, nesta ordem', () => {
        expect(LINHAS_DFC.map(l => l.key)).toEqual([
            'lucroLiquido', 'depreciacao', 'variacaoContasAReceber', 'variacaoEstoques', 'variacaoFornecedores', 'fco',
            'fci', 'entradasDeEmprestimos', 'aportes', 'amortizacaoDeDividas', 'retiradaDeLucros', 'fcf',
            'variacaoCaixa', 'saldoInicialCaixa', 'saldoFinalCaixa',
        ]);
    });

    it('o balanço termina na conferência e nomeia o patrimônio em português simples', () => {
        expect(LINHAS_BP[LINHAS_BP.length - 1]).toMatchObject({ key: 'conferencia', label: 'Conferência (tem de dar zero)' });
        expect(LINHAS_BP.find(l => l.key === 'capitalSocial')?.label).toBe('Patrimônio no início do ano e aportes');
        expect(LINHAS_BP.find(l => l.key === 'lucrosAcumulados')?.label).toBe('Lucros do ano que ficaram na empresa');
    });
});

describe('diferencaDoBalanco', () => {
    it('é a maior diferença, em valor absoluto; plano sem a linha vale 0', () => {
        expect(diferencaDoBalanco({ conferencia: { jan: 0, mar: -12.5, dez: 3 } } as any)).toBe(12.5);
        expect(diferencaDoBalanco({} as any)).toBe(0);
        expect(diferencaDoBalanco(undefined)).toBe(0);
    });
});
