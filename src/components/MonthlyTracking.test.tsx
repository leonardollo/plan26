import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { formatCurrency } from '../utils/formatters';

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const mesesIguais = (valor: number) => Object.fromEntries(MESES.map(m => [m, valor]));

const { planoFalso } = vi.hoisted(() => ({ planoFalso: {} as any }));

vi.mock('../hooks/usePlanData', () => ({ usePlan: () => planoFalso }));

import MonthlyTracking from './MonthlyTracking';

const projecaoVazia = () => ({
    receitaBruta: {}, impostosSobreFaturamento: {}, folhaPagamento: {}, aluguel: {}, despesasOperacionais: {},
    marketingFixo: {}, administrativo: {}, customCustosFixos: [], cmv: {}, comissoes: {}, fretes: {}, customCustosVariaveis: [],
});

const comCenario = (cenario: Record<string, unknown>) => Object.assign(planoFalso, {
    tracking2026: {},
    scenarios2026: { Conservador: cenario },
    baseScenario: 'Conservador',
    updateTracking2026: vi.fn(),
    generateMonthlyAnalysis: vi.fn(),
});

const AVISO = 'Dados de cenário não encontrados';

// Sem globals no Vitest, o Testing Library não desmonta sozinho entre os testes.
afterEach(cleanup);

describe('MonthlyTracking — projeção do cenário', () => {
    it('lê a projeção do cenário, mesmo com o receitaProjetada antigo vazio no objeto', () => {
        comCenario({
            growthPercentage: 20,
            receitaProjetada: {},
            projection: { ...projecaoVazia(), receitaBruta: mesesIguais(120000) },
        });
        const { container } = render(<MonthlyTracking />);
        expect(screen.queryByText(AVISO)).toBeNull();
        expect(container.textContent).toContain(formatCurrency(120000));
    });

    it('projeção vazia: mostra o aviso', () => {
        comCenario({ growthPercentage: 20, projection: projecaoVazia() });
        render(<MonthlyTracking />);
        expect(screen.getByText(AVISO)).toBeTruthy();
    });
});

describe('MonthlyTracking — a mesma leitura do Lançar o mês', () => {
    const vazio = { receitaRealizada: null, custosRealizados: null, despesasRealizadas: null, analysisText: null };
    const comMeses = (meses: Record<string, Record<string, number>>) => {
        comCenario({ growthPercentage: 0, projection: { ...projecaoVazia(), receitaBruta: mesesIguais(100000) } });
        planoFalso.tracking2026 = Object.fromEntries(Object.entries(meses).map(([m, t]) => [m, { ...vazio, ...t }]));
    };

    it('o título não tem mais o número fixo', () => {
        comMeses({});
        render(<MonthlyTracking />);
        expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Acompanhamento mensal: gráficos e análise');
    });

    it('mês lançado linha por linha: mostra os totais, campos só de leitura e o atalho para Lançar o mês', () => {
        comMeses({ jan: { receitaBruta: 100000, impostos: 8000, cmv: 30000, folha: 20000 } });
        const onIrPara = vi.fn();
        const { container } = render(<MonthlyTracking onIrPara={onIrPara} />);
        expect(screen.queryByLabelText('Receita Realizada')).toBeNull();
        expect(screen.getByText('lançado linha por linha; editar em Lançar o mês')).toBeTruthy();
        expect(container.textContent).toContain(formatCurrency(38000));
        expect(screen.getByText('1 de 12 meses preenchidos')).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Abrir Lançar o mês' }));
        expect(onIrPara).toHaveBeenCalledWith('dre-comparison');
    });

    it('mês lançado pelo resumo: campos editáveis gravando as mesmas chaves (a da receita é a que o mês usa)', () => {
        comMeses({ jan: { receitaBruta: 100000, custosRealizados: 40000 } });
        render(<MonthlyTracking />);
        const receita = screen.getByLabelText('Receita Realizada') as HTMLInputElement;
        fireEvent.focus(receita);
        fireEvent.change(receita, { target: { value: '110000' } });
        fireEvent.blur(receita);
        expect(planoFalso.updateTracking2026).toHaveBeenCalledWith('jan', 'receitaBruta', '110000');
        const custos = screen.getByLabelText('Custos Variáveis Realizados') as HTMLInputElement;
        fireEvent.focus(custos);
        fireEvent.change(custos, { target: { value: '41000' } });
        fireEvent.blur(custos);
        expect(planoFalso.updateTracking2026).toHaveBeenCalledWith('jan', 'custosRealizados', '41000');
    });

    it('mês não lançado: a receita grava receitaRealizada, como hoje', () => {
        comMeses({});
        render(<MonthlyTracking />);
        const receita = screen.getByLabelText('Receita Realizada') as HTMLInputElement;
        fireEvent.focus(receita);
        fireEvent.change(receita, { target: { value: '5000' } });
        fireEvent.blur(receita);
        expect(planoFalso.updateTracking2026).toHaveBeenCalledWith('jan', 'receitaRealizada', '5000');
    });
});
