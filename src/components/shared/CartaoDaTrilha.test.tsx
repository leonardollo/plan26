import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const { planoFalso } = vi.hoisted(() => ({ planoFalso: {} as any }));
vi.mock('../../hooks/usePlanData', () => ({ usePlan: () => planoFalso }));

import CartaoDaTrilha from './CartaoDaTrilha';

const doze = (v: number) => Object.fromEntries(['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'].map(m => [m, v]));
const folha = (o: Record<string, any> = {}) => ({
    receitaBruta: { values2025: {} }, impostosSobreFaturamento: { values2025: {} }, folhaPagamento: { values2025: {} }, aluguel: { values2025: {} },
    despesasOperacionais: { values2025: {} }, marketingFixo: { values2025: {} }, administrativo: { values2025: {} }, customCustosFixos: [],
    cmv: { values2025: {} }, comissoes: { values2025: {} }, fretes: { values2025: {} }, customCustosVariaveis: [], ...o,
});
const swotCheia = { strengths: 'a', weaknesses: 'b', opportunities: 'c', threats: 'd' };

/** Empresa e números reais feitos; o resto em branco. */
function plano(extra: Record<string, any> = {}) {
    Object.keys(planoFalso).forEach(k => delete planoFalso[k]);
    Object.assign(planoFalso, {
        anoPlano: 2027, anoBase: 2026, planoDeCliente: null,
        planData: {
            companyProfile: { name: 'Padaria', industry: 'Alimentação' },
            financialSheet: folha({ receitaBruta: { values2025: doze(1000) }, cmv: { values2025: doze(300) } }),
            estimativaInicial: null,
            marketAnalysis: { swot: { strengths: '', weaknesses: '', opportunities: '', threats: '' } },
            okrsAndKpis: { okrs: [], kpis: {} }, commercialPlanning: { demandPlanning: { channels: [] } }, hiringProjection: [],
        },
        goals2026: { financeiras: { metaReceita: {} } }, scenarios2026: { Conservador: { growthPercentage: 10 } }, taxes: { iss: 0 },
        ...extra,
    });
}

const completo = () => plano({
    taxes: { iss: 5 },
    goals2026: { financeiras: { metaReceita: doze(1000) } },
    planData: {
        companyProfile: { name: 'Padaria', industry: 'Alimentação' },
        financialSheet: folha({ receitaBruta: { values2025: doze(1000) }, cmv: { values2025: doze(300) } }), estimativaInicial: null,
        marketAnalysis: { swot: swotCheia },
        okrsAndKpis: { okrs: [{ id: '1', objective: 'O', keyResults: [{ id: 'k', name: 'KR' }] }], kpis: {} },
        commercialPlanning: { demandPlanning: { channels: [{ id: 'c', name: 'X', budget: 10 }] } }, hiringProjection: [],
        scenarioRelatedData: { Otimista: { decisionTriggers: 'Se vender mais' } },
    },
});

afterEach(cleanup);

describe('CartaoDaTrilha', () => {
    it('mostra a contagem, a barra e o próximo passo', () => {
        plano();
        render(<CartaoDaTrilha onIrPara={() => {}} />);
        expect(screen.getByText('Seu plano 2027')).toBeTruthy();
        expect(screen.getByText('2 de 8 etapas feitas')).toBeTruthy();
        const barra = screen.getByRole('progressbar', { name: 'Etapas feitas do plano' });
        expect(barra.getAttribute('aria-valuenow')).toBe('2');
        expect(barra.getAttribute('aria-valuemax')).toBe('8');
        expect(screen.getByText(/Próximo passo: Impostos/)).toBeTruthy();
    });

    it('"Continuar" leva para a tela da próxima etapa', () => {
        plano();
        const onIrPara = vi.fn();
        render(<CartaoDaTrilha onIrPara={onIrPara} />);
        fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
        expect(onIrPara).toHaveBeenCalledWith('taxes');
    });

    it('"Ver as etapas" abre a lista com o estado de cada uma e cada item navega', () => {
        plano();
        const onIrPara = vi.fn();
        render(<CartaoDaTrilha onIrPara={onIrPara} />);
        expect(screen.queryByRole('list')).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Ver as etapas' }));
        expect(screen.getAllByRole('listitem')).toHaveLength(8);
        expect(screen.getAllByText('Feita')).toHaveLength(2);
        expect(screen.getAllByText('Em branco')).toHaveLength(6);
        expect(screen.getByText('no menu: Coleta de Dados 2026')).toBeTruthy();
        expect(screen.getByText('no menu: Configurações')).toBeTruthy();
        expect(screen.queryByText('no menu: Impostos')).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Análise estratégica' }));
        expect(onIrPara).toHaveBeenCalledWith('strategic-analysis');
        fireEvent.click(screen.getByRole('button', { name: 'Esconder as etapas' }));
        expect(screen.queryByRole('list')).toBeNull();
    });

    it('etapa dos números começada por estimativa: diz para trocar a estimativa pelos números reais', () => {
        plano();
        planoFalso.planData.estimativaInicial = { campos: ['cmv'] };
        render(<CartaoDaTrilha onIrPara={() => {}} />);
        expect(screen.getByText(/Próximo passo: Números de 2026/)).toBeTruthy();
        expect(screen.getByText(/trocar a estimativa pelos números reais/)).toBeTruthy();
    });

    it('próximo passo nos números: oferece enviar o levantamento; em outra etapa, não', () => {
        plano();
        planoFalso.planData.estimativaInicial = { campos: ['cmv'] };
        const onIrPara = vi.fn();
        render(<CartaoDaTrilha onIrPara={onIrPara} />);
        fireEvent.click(screen.getByRole('button', { name: 'Enviar o levantamento (.xlsx)' }));
        expect(onIrPara).toHaveBeenCalledWith('importar-levantamento');
        cleanup();
        plano();
        render(<CartaoDaTrilha onIrPara={() => {}} />);
        expect(screen.queryByRole('button', { name: 'Enviar o levantamento (.xlsx)' })).toBeNull();
    });

    it('com as oito feitas: "Plano completo" e os três destinos', () => {
        completo();
        const onIrPara = vi.fn();
        render(<CartaoDaTrilha onIrPara={onIrPara} />);
        expect(screen.getByText('Plano completo')).toBeTruthy();
        expect(screen.queryByRole('button', { name: 'Continuar' })).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Ver o plano financeiro' }));
        fireEvent.click(screen.getByRole('button', { name: 'Ver o resumo' }));
        fireEvent.click(screen.getByRole('button', { name: 'Gerar o relatório' }));
        expect(onIrPara.mock.calls.map(c => c[0])).toEqual(['financial-planning', 'plan-summary', 'report-generator']);
    });

    it('plano de cliente aberto pelo admin diz "Plano do cliente"', () => {
        plano({ planoDeCliente: { uid: 'c1' } });
        render(<CartaoDaTrilha onIrPara={() => {}} />);
        expect(screen.getByText('Plano do cliente 2027')).toBeTruthy();
        expect(screen.queryByText(/Seu plano/)).toBeNull();
    });

    it('não entra na impressão', () => {
        plano();
        const { container } = render(<CartaoDaTrilha onIrPara={() => {}} />);
        expect((container.firstChild as HTMLElement).className).toMatch(/no-print/);
    });
});
