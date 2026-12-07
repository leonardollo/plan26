import { describe, expect, it } from 'vitest';
import { MONTHS } from '../types';
import type { MonthlyData } from '../types';
import {
    LINHAS_BP, LINHAS_DFC, LINHAS_DRE, colunasDaVisao, diferencaDoBalanco, resumoDoAno, totalDoAno, totalDoPeriodo,
} from './linhasDoPlanoFinanceiro';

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
            'lucroLiquido', 'depreciacao', 'variacaoContasAReceber', 'variacaoEstoques', 'variacaoFornecedores',
            'variacaoImpostosAPagar', 'fco',
            'fci', 'entradasDeEmprestimos', 'aportes', 'amortizacaoDeDividas', 'retiradaDeLucros', 'fcf',
            'variacaoCaixa', 'saldoInicialCaixa', 'saldoFinalCaixa',
        ]);
    });

    it('a linha de impostos a pagar é opcional no fluxo de caixa e no balanço (só aparece com a opção ligada)', () => {
        expect(LINHAS_DFC.filter(l => l.opcional).map(l => l.key)).toEqual(['variacaoImpostosAPagar']);
        expect(LINHAS_BP.filter(l => l.opcional).map(l => l.key)).toEqual(['impostosAPagar']);
    });

    it('o balanço termina na conferência e nomeia o patrimônio em português simples', () => {
        expect(LINHAS_BP[LINHAS_BP.length - 1]).toMatchObject({ key: 'conferencia', label: 'Conferência (tem de dar zero)' });
        expect(LINHAS_BP.find(l => l.key === 'capitalSocial')?.label).toBe('Patrimônio no início do ano e aportes');
        expect(LINHAS_BP.find(l => l.key === 'lucrosAcumulados')?.label).toBe('Lucros do ano que ficaram na empresa');
    });
});

describe('ver por trimestre ou só o ano', () => {
    const fluxo = { jan: 10, fev: 20, mar: 30, abr: 1, mai: 1, jun: 1, jul: 0, ago: 0, set: 0, out: 0, nov: 0, dez: 0 };
    const saldoFim = { jan: 100, fev: 120, mar: 150, abr: 160, mai: 170, jun: 180, jul: 0, ago: 0, set: 0, out: 0, nov: 0, dez: 0 };

    it('fluxo jan 10, fev 20, mar 30 → 1º trimestre 60; saldo final 100, 120, 150 → 150; saldo inicial = o de janeiro', () => {
        const [t1, t2] = colunasDaVisao('trimestre');
        expect(t1.rotulo).toBe('1º trimestre');
        expect(totalDoPeriodo(fluxo, t1.meses)).toBe(60);
        expect(totalDoPeriodo(saldoFim, t1.meses, 'dezembro')).toBe(150);
        expect(totalDoPeriodo(saldoFim, t1.meses, 'janeiro')).toBe(100);
        expect(totalDoPeriodo(saldoFim, t2.meses, 'janeiro')).toBe(160);
        expect(totalDoPeriodo(saldoFim, t2.meses, 'dezembro')).toBe(180);
    });

    it('as visões têm 12, 4 e 1 colunas; a do ano é a mesma regra da coluna do ano', () => {
        expect(colunasDaVisao('mes')).toHaveLength(12);
        expect(colunasDaVisao('trimestre').map(c => c.meses.length)).toEqual([3, 3, 3, 3]);
        const [ano] = colunasDaVisao('ano');
        expect(totalDoPeriodo(saldoFim, ano.meses, 'dezembro')).toBe(totalDoAno(saldoFim, 'dezembro'));
        expect(totalDoPeriodo(fluxo, ano.meses)).toBe(totalDoAno(fluxo));
    });
});

describe('resumoDoAno (cartões do topo)', () => {
    const linha = (valores: number[]) => MONTHS.reduce((acc, m, i) => ({ ...acc, [m]: valores[i] ?? 0 }), {} as MonthlyData);
    const caixa = linha([500, 200, -300, -100, 50, 60, 70, 80, 90, 100, 110, 120]);
    const plano = {
        dre: { lucroLiquido: linha(Array(12).fill(10)) },
        dfc: { saldoFinalCaixa: caixa },
        bp: { emprestimosCurtoPrazo: linha([...Array(11).fill(0), 40]), emprestimosLongoPrazo: linha([...Array(11).fill(0), 60]) },
    } as any;

    it('lê as mesmas linhas das tabelas: lucro somado, caixa de dezembro, menor caixa com o mês, dívida de dezembro', () => {
        const r = resumoDoAno(plano);
        expect(r.lucroLiquido).toBe(120);
        expect(r.caixaNoFim).toBe(120);
        expect(r.menorCaixa).toEqual({ mes: 'mar', valor: -300 });
        expect(r.dividaNoFim).toBe(100);
        expect(r.primeiroMesNegativo).toEqual({ mes: 'mar', valor: -300 });
    });

    it('caixa nunca negativo: sem aviso', () => {
        const r = resumoDoAno({ ...plano, dfc: { saldoFinalCaixa: linha(Array(12).fill(5)) } });
        expect(r.primeiroMesNegativo).toBeNull();
        expect(r.menorCaixa).toEqual({ mes: 'jan', valor: 5 });
    });

    it('plano não calculado ou dado estragado: vazio, não zero, e nunca derruba', () => {
        const vazio = { lucroLiquido: null, caixaNoFim: null, menorCaixa: null, dividaNoFim: null, primeiroMesNegativo: null };
        expect(resumoDoAno(undefined)).toEqual(vazio);
        expect(resumoDoAno({ dre: {}, dfc: {}, bp: {} } as any)).toEqual(vazio);
        expect(resumoDoAno({ dre: 'x', dfc: { saldoFinalCaixa: 'abc' }, bp: { emprestimosCurtoPrazo: { jan: {} } } } as any)).toEqual(vazio);
    });
});

describe('diferencaDoBalanco', () => {
    it('é a maior diferença, em valor absoluto; plano sem a linha vale 0', () => {
        expect(diferencaDoBalanco({ conferencia: { jan: 0, mar: -12.5, dez: 3 } } as any)).toBe(12.5);
        expect(diferencaDoBalanco({} as any)).toBe(0);
        expect(diferencaDoBalanco(undefined)).toBe(0);
    });
});
