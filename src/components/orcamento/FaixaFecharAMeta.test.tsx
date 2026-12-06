import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const { planoFalso } = vi.hoisted(() => ({ planoFalso: {} as any }));
vi.mock('../../hooks/usePlanData', () => ({ usePlan: () => planoFalso }));

import FaixaFecharAMeta from './FaixaFecharAMeta';
import { folhaDeTeste, planoDeTeste } from './planoDeTeste.test.apoio';

const FRASE = 'A meta ainda não fecha com o que você planejou. Decida como fechar.';

/** Base 20 mi, meta 26 mi (ou outra), canais com a receita dada; sem as outras alavancas. */
function usar(canais: number, meta = 26_000_000, base = 20_000_000, fechamentoDaMeta?: unknown) {
    Object.keys(planoFalso).forEach(k => delete planoFalso[k]);
    const p = planoDeTeste({
        planData: {
            financialSheet: folhaDeTeste({ receitaBruta: { values2025: base > 0 ? { jan: base } : {} } }),
            marketAnalysis: { marketCompetition: { taxaCrescimentoMercado: 0 } },
            orcamentoPelaMeta: {},
            commercial: { clientes: {} },
            commercialPlanning: { demandPlanning: { channels: canais > 0 ? [{ id: 'a', name: 'Site', budget: 0, leads: 1, expectedRevenue: canais }] : [] }, driverBasedPlanning: {} },
            analysis: { peopleAnalytics: { productivityGainFactor: 0 } },
            ...(fechamentoDaMeta !== undefined ? { fechamentoDaMeta } : {}),
        },
    });
    p.goals2026 = { ...p.goals2026, financeiras: { metaReceita: meta > 0 ? { jan: meta } : {} } };
    Object.assign(planoFalso, p);
}

afterEach(cleanup);

describe('FaixaFecharAMeta', () => {
    it('passa ou falta, sem decisão: faixa âmbar com o botão que leva a Fechar a meta', () => {
        for (const canais of [15_000_000, 0]) {
            usar(canais);
            const irPara = vi.fn();
            render(<FaixaFecharAMeta onIrPara={irPara} />);
            expect(screen.getByText(FRASE)).toBeTruthy();
            fireEvent.click(screen.getByRole('button', { name: 'Fechar a meta' }));
            expect(irPara).toHaveBeenCalledWith('fechar-a-meta');
            cleanup();
        }
    });

    it('meta explicada (dentro de 0,5%), sem meta ou sem ano base: nada', () => {
        for (const [canais, meta, base] of [[6_000_000, 26_000_000, 20_000_000], [6_050_000, 26_000_000, 20_000_000], [0, 0, 20_000_000], [0, 26_000_000, 0]]) {
            usar(canais, meta, base);
            const { container } = render(<FaixaFecharAMeta />);
            expect(container.textContent).toBe('');
            cleanup();
        }
    });

    it('decisão válida esconde a faixa; decisão de outros números não', () => {
        const decisao = { decisao: 'manter', motivo: 'ok', em: '2026-12-06T10:00:00.000Z', retrato: { meta: 26_000_000, entregue: 35_000_000 } };
        usar(15_000_000, 26_000_000, 20_000_000, decisao);
        const { container } = render(<FaixaFecharAMeta />);
        expect(container.textContent).toBe('');
        cleanup();
        usar(12_000_000, 26_000_000, 20_000_000, decisao);
        render(<FaixaFecharAMeta />);
        expect(screen.getByText(FRASE)).toBeTruthy();
    });
});
