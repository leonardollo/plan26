import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';

const { planoFalso } = vi.hoisted(() => ({ planoFalso: {} as any }));

vi.mock('../hooks/usePlanData', () => ({ usePlan: () => planoFalso }));

import GoalSetting from './GoalSetting';

Object.assign(planoFalso, {
    anoPlano: 2027,
    anoBase: 2026,
    goals2026: {
        financeiras: { metaReceita: {} },
        comerciais: { metaNumClientes: {} },
        pessoas: {},
        objetivosEstrategicos: {},
    },
    summary2025: { receitaTotal: 0, margemEbitda: 0, novosClientesTotal: 0, ticketMedio: 0, turnoverPercent: 0, headcountFinal: 0 },
    generateGoalSuggestions: vi.fn(),
    updateGoal: vi.fn(),
    updateObjective: vi.fn(),
    updateInflation: vi.fn(),
});

// Sem globals no Vitest, o Testing Library não desmonta sozinho entre os testes.
afterEach(cleanup);

const metasVazias = planoFalso.goals2026;
const todoMes = (v: number) => Object.fromEntries(['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'].map(m => [m, v]));
const texto = (el: HTMLElement) => (el.textContent ?? '').replace(/\s/g, ' ');

describe('GoalSetting — margem mostrada e conferência das metas comerciais', () => {
    afterEach(() => { planoFalso.goals2026 = metasVazias; });

    it('meta 1.500.000 com lucro 150.000 mostra margem de 10,0%; 100 clientes × 1.000 mostram que faltam R$ 300.000', () => {
        planoFalso.goals2026 = {
            financeiras: { metaReceita: todoMes(125_000), metaLucroLiquido: 150_000, metaMargemEbitda: 0 },
            comerciais: { metaNumClientes: todoMes(100), metaTicketMedio: 1000 },
            pessoas: {}, objetivosEstrategicos: {},
        };
        const { container } = render(<GoalSetting />);
        const t = texto(container);
        expect(t).toMatch(/Margem que essa meta dá: 10,0%/);
        expect(t).toMatch(/Suas metas comerciais somam R\$ 1\.200\.000,00; a meta de faturamento é R\$ 1\.500\.000,00; faltam R\$ 300\.000,00/);
        // Sem valor salvo, a margem EBITDA fica recolhida em "Detalhes".
        const detalhes = container.querySelector('details');
        expect(detalhes).not.toBeNull();
        expect(detalhes!.open).toBe(false);
        expect(detalhes!.textContent).toMatch(/Meta de Margem EBITDA/);
    });

    it('plano antigo com margem EBITDA digitada: "Detalhes" abre sozinho e o valor continua lá', () => {
        planoFalso.goals2026 = {
            financeiras: { metaReceita: {}, metaMargemEbitda: 25 },
            comerciais: { metaNumClientes: {} }, pessoas: {}, objetivosEstrategicos: {},
        };
        const { container } = render(<GoalSetting />);
        const detalhes = container.querySelector('details')!;
        expect(detalhes.open).toBe(true);
        expect((detalhes.querySelector('input') as HTMLInputElement).value).toMatch(/25/);
    });

    it('sem clientes ou ticket, pede para preencher; metas comerciais acima da meta mostram que sobram', () => {
        const { container } = render(<GoalSetting />);
        expect(texto(container)).toMatch(/Preencha clientes e ticket para conferir com a meta\./);
        cleanup();
        planoFalso.goals2026 = {
            financeiras: { metaReceita: todoMes(100_000) },
            comerciais: { metaNumClientes: todoMes(100), metaTicketMedio: 1100 },
            pessoas: {}, objetivosEstrategicos: {},
        };
        const r = render(<GoalSetting />);
        expect(texto(r.container)).toMatch(/sobram R\$ 120\.000,00/);
    });

    it('diferença abaixo de 1% da meta: as metas batem', () => {
        planoFalso.goals2026 = {
            financeiras: { metaReceita: todoMes(100_000) },
            comerciais: { metaNumClientes: todoMes(100), metaTicketMedio: 995 },
            pessoas: {}, objetivosEstrategicos: {},
        };
        const { container } = render(<GoalSetting />);
        expect(texto(container)).toMatch(/batem com a meta de faturamento/);
    });
});

describe('GoalSetting — anos do plano aberto', () => {
    it('no plano 2027, as metas são de 2027, o diagnóstico de 2026, e nada cita 2025', () => {
        const { container } = render(<GoalSetting />);
        expect(container.textContent).toMatch(/Metas & Objetivos para 2027/);
        expect(container.textContent).toMatch(/Diagnóstico Rápido 2026/);
        expect(container.textContent).not.toMatch(/2025/);
    });
});
