import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

vi.mock('../../hooks/usePlanData', () => ({ usePlan: () => ({ anoBase: 2026 }) }));

import MarketingDataSheet from './MarketingDataSheet';

afterEach(cleanup);

const montar = (summary: Record<string, unknown>) => render(
    <MarketingDataSheet
        data={{ investimentos: { investimentoTotal: { jan: 1000 }, midiaPaga: {}, conteudo: {} }, performance: { impressoes: {}, cliques: {}, conversoes: {} } } as any}
        onUpdate={vi.fn()}
        summary={{ receitaBrutaTotal: 100000, investimentoMarketingTotal: 1000, cac: 100, roiMarketing: 0, ...summary } as any}
        financialSheet={{ receitaBruta: { values2025: { jan: 100000 } } } as any}
        commercial={{ clientes: { novosClientes: { jan: 10 } } } as any}
    />,
);

describe('MarketingDataSheet — LTV/CAC', () => {
    it('sem base de retenção (null): o total diz "não medido" e os meses ficam "-", sem NaN nem 0x', () => {
        montar({ ltv: null, relacaoLtvCac: null });
        const linha = screen.getByText('Relação LTV/CAC').closest('tr')!;
        const celulas = linha.querySelectorAll('td');
        expect(celulas[1].textContent).toBe('não medido');
        expect(celulas[2].textContent).toBe('-');
        expect(linha.textContent).not.toMatch(/NaN|0x/);
    });

    it('medido: total e janeiro (LTV 360.000 ÷ CAC de janeiro 100 = 3.600x)', () => {
        montar({ ltv: 360000, relacaoLtvCac: 3600 });
        const celulas = screen.getByText('Relação LTV/CAC').closest('tr')!.querySelectorAll('td');
        expect(celulas[1].textContent).toBe('3.600x');
        expect(celulas[2].textContent).toBe('3.600x');
    });
});
