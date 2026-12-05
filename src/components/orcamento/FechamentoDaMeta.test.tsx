import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

const { planoFalso } = vi.hoisted(() => ({ planoFalso: {} as any }));
vi.mock('../../hooks/usePlanData', () => ({ usePlan: () => planoFalso }));

import FechamentoDaMeta from './FechamentoDaMeta';
import { formatCurrency as moeda } from '../../utils/formatters';
import { planoDeTeste } from './planoDeTeste.test.apoio';

// O Testing Library troca o espaço fixo do Intl por espaço comum no texto da tela.
const formatCurrency = (v: number) => moeda(v).replace(/\u00a0/g, ' ');

function usar(metaLucroLiquido: number | null) {
    Object.keys(planoFalso).forEach(k => delete planoFalso[k]);
    const base = planoDeTeste();
    Object.assign(planoFalso, base, { goals2026: { ...base.goals2026, financeiras: { ...base.goals2026.financeiras, metaLucroLiquido } } });
}

afterEach(cleanup);

describe('FechamentoDaMeta', () => {
    // Lucro do cenário de teste: 390 mil (margem 26%).
    it('diz o lucro e a margem do cenário', () => {
        usar(200000);
        render(<FechamentoDaMeta cenario="Conservador" />);
        expect(screen.getByText(`Com esta meta e estes custos, o lucro de 2027 é ${formatCurrency(390000)} (margem de 26,0%).`)).toBeTruthy();
    });

    it('lucro acima da meta: fecha', () => {
        usar(200000);
        render(<FechamentoDaMeta cenario="Conservador" />);
        expect(screen.getByText(`A meta de lucro, de ${formatCurrency(200000)}, fecha.`)).toBeTruthy();
    });

    it('lucro abaixo da meta: quanto falta', () => {
        usar(500000);
        render(<FechamentoDaMeta cenario="Conservador" />);
        expect(screen.getByText(`Faltam ${formatCurrency(110000)} para a meta de lucro de ${formatCurrency(500000)}.`)).toBeTruthy();
    });

    it('sem meta de lucro: pede para definir', () => {
        for (const meta of [0, null]) {
            usar(meta);
            render(<FechamentoDaMeta cenario="Conservador" />);
            expect(screen.getByText('Defina a meta de lucro em Metas e Objetivos para saber se fecha.')).toBeTruthy();
            cleanup();
        }
    });

    it("sem meta de receita ativa: não mostra o cartão", () => {
        for (const ajuste of [{ goals2026: { financeiras: { metaReceita: {}, metaLucroLiquido: 200000 } } }, { planData: { scenariosInputMode: { Otimista: "percentage", Conservador: "percentage", Disruptivo: "percentage" } } }]) {
            Object.keys(planoFalso).forEach(k => delete planoFalso[k]);
            Object.assign(planoFalso, planoDeTeste(ajuste));
            const { container } = render(<FechamentoDaMeta cenario="Conservador" />);
            expect(container.innerHTML).toBe("");
            cleanup();
        }
    });
});
