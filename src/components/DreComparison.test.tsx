import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { formatCurrency } from '../utils/formatters';

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const mesesIguais = (valor: number) => Object.fromEntries(MESES.map(m => [m, valor]));

const { planoFalso } = vi.hoisted(() => ({ planoFalso: {} as any }));

vi.mock('../hooks/usePlanData', () => ({ usePlan: () => planoFalso }));

import DreComparison from './DreComparison';

afterEach(cleanup);

const projecao = () => ({
    receitaBruta: mesesIguais(100000), impostosSobreFaturamento: mesesIguais(6000), cmv: mesesIguais(40000),
    folhaPagamento: {}, aluguel: {}, despesasOperacionais: {}, marketingFixo: {}, administrativo: {},
    comissoes: {}, fretes: {}, customCustosFixos: [], customCustosVariaveis: [],
});

// Valor planejado de jan: primeira célula de valor da linha com o rótulo dado.
const planejadoJan = (rotulo: string) => {
    const celulaDoRotulo = screen.getByText(rotulo);
    return celulaDoRotulo.closest('tr')!.querySelectorAll('td')[1].textContent;
};

// Valor realizado de jan: a célula depois do planejado (campo ou texto).
const realizadoJan = (rotulo: string) => {
    const celula = screen.getByText(rotulo).closest('tr')!.querySelectorAll('td')[2];
    const campo = celula.querySelector('input');
    return campo ? campo.value : celula.textContent;
};

const campoJan = (rotulo: string) => screen.getByText(rotulo).closest('tr')!.querySelectorAll('td')[2].querySelector('input')!;

const comTracking =(jan: Record<string, number>) => Object.assign(planoFalso, {
    scenarios2026: { Conservador: { growthPercentage: 10, projection: projecao() } },
    tracking2026: { jan: { receitaRealizada: null, custosRealizados: null, despesasRealizadas: null, analysisText: null, ...jan } },
    updateTracking2026: vi.fn(),
    baseScenario: 'Conservador',
    taxes: { regimeTributario: 'Simples Nacional', simplesNacional: 6 },
});

describe('DreComparison — receita realizada é bruta', () => {
    it('caminho simples: a receita informada aparece como bruta, a líquida fica vazia e a margem não muda', () => {
        comTracking({ receitaRealizada: 100, custosRealizados: 40, despesasRealizadas: 30 });
        render(<DreComparison />);
        // A receita informada aparece como dica do campo, não como valor: sair do campo não grava receitaBruta.
        expect(realizadoJan('Receita Bruta')).toBe('');
        expect(campoJan('Receita Bruta').placeholder).toBe('100');
        expect(realizadoJan('(=) Receita Líquida')).toBe('-');
        expect(realizadoJan('(=) MARGEM DE CONTRIBUIÇÃO')).toBe(formatCurrency(60, true));
        expect(realizadoJan('(=) EBITDA')).toBe(formatCurrency(30, true));
        expect(realizadoJan('(=) Lucro Líquido Estimado')).toBe(formatCurrency(30, true));
    });

    it('caminho detalhado: líquida = bruta − impostos e margem = líquida − custos variáveis', () => {
        comTracking({ receitaBruta: 100, impostos: 10, cmv: 30 });
        render(<DreComparison />);
        expect(realizadoJan('Receita Bruta')).toBe('100');
        expect(realizadoJan('(=) Receita Líquida')).toBe(formatCurrency(90, true));
        expect(realizadoJan('(=) MARGEM DE CONTRIBUIÇÃO')).toBe(formatCurrency(60, true));
    });

    it('foco e saída na receita bruta herdada não gravam receitaBruta', () => {
        comTracking({ receitaRealizada: 100, custosRealizados: 40, despesasRealizadas: 30 });
        render(<DreComparison />);
        const campo = campoJan('Receita Bruta');
        fireEvent.focus(campo);
        fireEvent.blur(campo);
        expect(planoFalso.updateTracking2026).not.toHaveBeenCalledWith('jan', 'receitaBruta', expect.anything());
    });

    it('com impostos lançados, a líquida sai da bruta exibida; a margem não muda', () => {
        comTracking({ receitaRealizada: 100, custosRealizados: 40, impostos: 10 });
        render(<DreComparison />);
        expect(realizadoJan('(=) Receita Líquida')).toBe(formatCurrency(90, true));
        expect(realizadoJan('(=) MARGEM DE CONTRIBUIÇÃO')).toBe(formatCurrency(60, true));
    });

    it('cartão da receita bruta conta todo mês com bruta exibida', () => {
        comTracking({ receitaBruta: 100 });
        render(<DreComparison />);
        const cartao = screen.getByText('Receita Bruta Acumulada (YTD)').parentElement!.textContent;
        expect(cartao).toContain(formatCurrency(100, true));
    });

    it('acumulado do ano: o mês simples continua contando no resultado e no lucro', () => {
        comTracking({ receitaRealizada: 100, custosRealizados: 40, despesasRealizadas: 30 });
        render(<DreComparison />);
        const cartao = (titulo: string) => screen.getByText(titulo).parentElement!.textContent;
        expect(cartao('EBITDA Acumulado (YTD)')).toContain(formatCurrency(30, true));
        expect(cartao('Lucro Líquido (Est.) (YTD)')).toContain(formatCurrency(30, true));
        expect(cartao('Receita Bruta Acumulada (YTD)')).toContain(formatCurrency(100, true));
    });
});

describe('DreComparison — lucro líquido planejado', () => {
    it('Simples: o lucro líquido planejado de jan é igual ao EBITDA (54 mil), não 85% dele', () => {
        Object.assign(planoFalso, {
            scenarios2026: { Conservador: { growthPercentage: 10, projection: projecao() } },
            tracking2026: {},
            updateTracking2026: vi.fn(),
            baseScenario: 'Conservador',
            taxes: { regimeTributario: 'Simples Nacional', simplesNacional: 6 },
        });
        render(<DreComparison />);
        expect(planejadoJan('(=) EBITDA')).toBe(formatCurrency(54000, true));
        expect(planejadoJan('(=) Lucro Líquido Estimado')).toBe(formatCurrency(54000, true));
    });
});
