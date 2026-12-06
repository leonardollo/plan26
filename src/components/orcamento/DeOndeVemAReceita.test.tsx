import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';

const { planoFalso } = vi.hoisted(() => ({ planoFalso: {} as any }));
vi.mock('../../hooks/usePlanData', () => ({ usePlan: () => planoFalso }));

import DeOndeVemAReceita from './DeOndeVemAReceita';
import { formatCurrency as moeda } from '../../utils/formatters';
import { doze, folhaDeTeste, planoDeTeste } from './planoDeTeste.test.apoio';

const formatCurrency = (v: number) => moeda(v).replace(/ /g, ' ');
const jan = (v: number) => ({ jan: v });
const canal = (receita: number) => ({ demandPlanning: { channels: receita > 0 ? [{ id: 'c1', name: 'Site', budget: 0, leads: 10, expectedRevenue: receita }] : [] } });

/** Os números do dono: base 20 mi, meta 26 mi, canais 15 mi, bônus 1,9; sem mercado, reajuste nem perdidos. */
function usar(opcoes: { meta?: number; base?: number; canais?: number; planData?: Record<string, any>; extra?: Record<string, any> } = {}) {
    const { meta = 26_000_000, base = 20_000_000, canais = 15_000_000, planData = {}, extra = {} } = opcoes;
    Object.keys(planoFalso).forEach(k => delete planoFalso[k]);
    const p = planoDeTeste({
        planData: {
            financialSheet: folhaDeTeste({ receitaBruta: { values2025: base > 0 ? jan(base) : {} } }),
            marketAnalysis: { marketCompetition: { taxaCrescimentoMercado: 0 } },
            orcamentoPelaMeta: {},
            commercial: { clientes: { totalClientesAtivos: doze(100), novosClientes: {}, clientesPerdidos: {} } },
            commercialPlanning: { ...canal(canais), driverBasedPlanning: { leadsQualificados: {}, taxaConversao: {}, clientesRecorrentes: {}, ticketMedio: {} } },
            analysis: { strategicScore: { total: 0, components: [] }, peopleAnalytics: { productivityGainFactor: 1.9, projectedRevenue: 0 } },
            ...planData,
        },
        ...extra,
    });
    p.goals2026 = { ...p.goals2026, financeiras: { metaReceita: meta > 0 ? jan(meta) : {} } };
    p.baseScenario = 'Conservador';
    p.summary2025 = { faturamentoPorPessoa: null };
    Object.assign(planoFalso, p);
}
const linhaDe = (rotulo: string) => screen.getByText(rotulo).closest('tr') as HTMLElement;
const tela = () => (document.body.textContent || '').replace(/ /g, ' ');

afterEach(cleanup);

describe('DeOndeVemAReceita', () => {
    it('com os números do dono: sem dado vira "falta informar", a soma é 35,38 mi e passa da meta em 9,38 mi', () => {
        usar();
        const irPara = vi.fn();
        render(<DeOndeVemAReceita onIrPara={irPara} />);
        expect(screen.getByRole('heading', { name: 'De onde vem a receita de 2027' })).toBeTruthy();
        expect(within(linhaDe('Preço')).getByText(/falta informar o reajuste médio de preço \(campo que aparece no cenário em modo Partir da meta\)/)).toBeTruthy();
        for (const r of ['Mercado', 'Clientes perdidos']) {
            expect(within(linhaDe(r)).getByText('falta informar')).toBeTruthy();
            expect(within(linhaDe(r)).queryByText(/R\$/)).toBeNull();
        }
        fireEvent.click(within(linhaDe('Mercado')).getByRole('button'));
        expect(irPara).toHaveBeenCalledWith('strategic-analysis');
        expect(within(linhaDe('Clientes novos')).getByText(`+ ${formatCurrency(15_000_000)}`)).toBeTruthy();
        expect(within(linhaDe('Soma')).getByText(formatCurrency(35_380_000))).toBeTruthy();
        expect(within(linhaDe('Meta de receita')).getByText(formatCurrency(26_000_000))).toBeTruthy();
        expect(tela()).toContain('passa da meta em R$ 9.380.000,00');
    });

    it('canais vazios: faltam 6 mi', () => {
        usar({ canais: 0, planData: { analysis: { strategicScore: { total: 0, components: [] }, peopleAnalytics: { productivityGainFactor: 0, projectedRevenue: 0 } } } });
        render(<DeOndeVemAReceita />);
        expect(tela()).toContain('Faltam R$ 6.000.000,00 para a meta');
    });

    it('soma igual à meta: "A meta está explicada."', () => {
        usar({ canais: 6_000_000, planData: { analysis: { strategicScore: { total: 0, components: [] }, peopleAnalytics: { productivityGainFactor: 0, projectedRevenue: 0 } } } });
        render(<DeOndeVemAReceita />);
        expect(screen.getByText('A meta está explicada.')).toBeTruthy();
    });

    it('diferença de 50 mil numa meta de 26 mi (menos de 0,5%) está explicada, como na ponte', () => {
        usar({ canais: 6_050_000, planData: { analysis: { strategicScore: { total: 0, components: [] }, peopleAnalytics: { productivityGainFactor: 0, projectedRevenue: 0 } } } });
        render(<DeOndeVemAReceita />);
        expect(screen.getByText('A meta está explicada.')).toBeTruthy();
    });

    it('sem meta e sem ano base: as frases da ponte, sem tabela', () => {
        usar({ meta: 0 });
        const { unmount } = render(<DeOndeVemAReceita />);
        expect(screen.getByText('Falta a meta de receita, em Metas e Objetivos.')).toBeTruthy();
        expect(screen.queryByText('Soma')).toBeNull();
        unmount();
        usar({ base: 0 });
        render(<DeOndeVemAReceita />);
        expect(screen.getByText('Não há receita de 2026 para comparar. A receita do orçamento é a própria meta.')).toBeTruthy();
    });

    it('outros números: cenário base e equipe (pessoas × por pessoa × bônus); ausentes dizem "falta informar"', () => {
        usar({ extra: { summary2025: { faturamentoPorPessoa: 416_666.67 } }, planData: { hiringProjection: [{ department: 'X', currentHeadcount: 60, newHires: 6 }] } });
        planoFalso.goals2026.pessoas = { metaHeadcount: 66 };
        planoFalso.summary2025 = { faturamentoPorPessoa: 416_666.67 };
        render(<DeOndeVemAReceita />);
        expect(tela()).toContain(`O cenário base (Conservador) projeta ${formatCurrency(1_500_000)} de receita bruta`);
        expect(tela()).toMatch(/A equipe sustenta R\$ 28\.02\d\.\d{3},\d{2}: 66 pessoas × R\$ 416\.666,67 por pessoa × \(1 \+ bônus de 1,9%\)/);
        cleanup();
        usar();
        planoFalso.scenarios2026.Conservador.projection.receitaBruta = {};
        render(<DeOndeVemAReceita />);
        expect(tela()).toContain('O cenário base: falta informar');
        expect(tela()).toContain('A equipe sustenta: falta informar');
    });
});
