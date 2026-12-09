import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';

const { planoFalso } = vi.hoisted(() => ({ planoFalso: {} as any }));

vi.mock('../hooks/usePlanData', () => ({ usePlan: () => planoFalso }));

// Aqui a aba 1 é a de verdade (o outro teste da tela troca por um componente vazio): o guia passa por ela.
import FinancialPlanning2026 from './FinancialPlanning2026';
import { roteiroDoFinanceiro } from '../guia/roteiros/financial-planning';
import { alvosQueFaltam } from '../guia/alvos';

Object.assign(planoFalso, {
    anoPlano: 2027,
    anoBase: 2026,
    planData: {
        financialPlan2026: { dre: {}, dfc: {}, bp: {} },
        investment: { financing: { saldoCaixaFinal2025: 0, financiamentoCurtoPrazo: 120000, financiamentoLongoPrazo: 240000 } },
        // Saldo a receber informado e maior que zero: é o que faz aparecer o quadro "em que mês os clientes pagam".
        investment2026: { investimentos: [], emprestimos: [], aportes: [], jurosDividaAtualPct: null, contasAReceberInicial: 90000 },
    },
    baseScenario: 'Conservador',
    calculateFinancialPlan2026: vi.fn(),
    setBaseScenario: vi.fn(),
});

afterEach(cleanup);

describe('FinancialPlanning2026 — guia de preenchimento', () => {
    it('todo ponto do roteiro existe na tela, abrindo a aba que cada passo pede', async () => {
        const { container } = render(<FinancialPlanning2026 />);
        // O guia anda passo a passo: cada passo abre a sua aba (data-guia-abre) e a tela redesenha antes de conferir.
        const faltam: string[] = [];
        for (const passo of roteiroDoFinanceiro.passos) {
            const soEste = { ...roteiroDoFinanceiro, passos: [passo] };
            await act(async () => { alvosQueFaltam(soEste, container); });
            faltam.push(...alvosQueFaltam(soEste, container));
        }
        expect(faltam).toEqual([]);
        // O guia só troca de aba: nunca aperta o botão que recalcula nem o que troca o cenário.
        expect(planoFalso.calculateFinancialPlan2026).not.toHaveBeenCalled();
        expect(planoFalso.setBaseScenario).not.toHaveBeenCalled();
    });

    it('nenhum passo manda abrir um botão que grava', () => {
        const abre = new Set(roteiroDoFinanceiro.passos.map(p => p.abrir).filter(Boolean));
        expect([...abre].sort()).toEqual([
            '[data-guia="fin-aba-bp"]', '[data-guia="fin-aba-dfc"]', '[data-guia="fin-aba-dre"]', '[data-guia="fin-aba-investimentos"]',
        ]);
    });
});
