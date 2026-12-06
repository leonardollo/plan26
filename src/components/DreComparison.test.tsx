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

const vazio = { receitaRealizada: null, custosRealizados: null, despesasRealizadas: null, analysisText: null };
const comMeses = (meses: Record<string, Record<string, number>>) => Object.assign(planoFalso, {
    scenarios2026: { Conservador: { growthPercentage: 10, projection: projecao() } },
    tracking2026: Object.fromEntries(Object.entries(meses).map(([m, t]) => [m, { ...vazio, ...t }])),
    updateTracking2026: vi.fn(), updateOrcamentoRevisado: vi.fn(), generateMonthlyAnalysis: vi.fn(),
    planData: {}, anoPlano: 2027,
    baseScenario: 'Conservador',
    taxes: { regimeTributario: 'Simples Nacional', simplesNacional: 6 },
});
const comTracking = (jan: Record<string, number>) => comMeses({ jan });

// A tabela do ano fica na aba "Ver o ano"; a tela abre em "Lançar o mês".
const abrirOAno = () => {
    render(<DreComparison />);
    fireEvent.click(screen.getByRole('tab', { name: 'Ver o ano' }));
};
const cartao = (titulo: string) => screen.getByText(titulo).parentElement!.textContent;

describe('DreComparison — passo 1 da execução', () => {
    it('o título é o rótulo do menu, com a faixa dos passos no topo', () => {
        comTracking({});
        const onIrPara = vi.fn();
        render(<DreComparison onIrPara={onIrPara} />);
        expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('1. Lançar o mês');
        const faixa = screen.getByRole('navigation', { name: 'Passos da execução' });
        expect(faixa.querySelector('[aria-current="step"]')?.textContent).toBe('1Lançar o mês');
        fireEvent.click(screen.getByRole('button', { name: /Como está o ano/ }));
        expect(onIrPara).toHaveBeenCalledWith('monthly-tracking');
    });
});

describe('DreComparison — receita realizada é bruta', () => {
    it('caminho simples: a receita informada aparece como bruta, a líquida fica vazia e a margem não muda', () => {
        comTracking({ receitaRealizada: 100, custosRealizados: 40, despesasRealizadas: 30 });
        abrirOAno();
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
        abrirOAno();
        expect(realizadoJan('Receita Bruta')).toBe('100');
        expect(realizadoJan('(=) Receita Líquida')).toBe(formatCurrency(90, true));
        expect(realizadoJan('(=) MARGEM DE CONTRIBUIÇÃO')).toBe(formatCurrency(60, true));
    });

    it('foco e saída na receita bruta herdada não gravam receitaBruta', () => {
        comTracking({ receitaRealizada: 100, custosRealizados: 40, despesasRealizadas: 30 });
        abrirOAno();
        const campo = campoJan('Receita Bruta');
        fireEvent.focus(campo);
        fireEvent.blur(campo);
        expect(planoFalso.updateTracking2026).not.toHaveBeenCalledWith('jan', 'receitaBruta', expect.anything());
    });

    it('com impostos lançados, a líquida sai da bruta exibida; a margem não muda', () => {
        comTracking({ receitaRealizada: 100, custosRealizados: 40, impostos: 10 });
        abrirOAno();
        expect(realizadoJan('(=) Receita Líquida')).toBe(formatCurrency(90, true));
        expect(realizadoJan('(=) MARGEM DE CONTRIBUIÇÃO')).toBe(formatCurrency(60, true));
    });

    it('cartão da receita bruta conta todo mês com bruta exibida', () => {
        comTracking({ receitaBruta: 100 });
        abrirOAno();
        const cartao = screen.getByText('Receita Bruta Acumulada (YTD)').parentElement!.textContent;
        expect(cartao).toContain(formatCurrency(100, true));
    });

    it('acumulado do ano: o mês simples continua contando no resultado e no lucro', () => {
        comTracking({ receitaRealizada: 100, custosRealizados: 40, despesasRealizadas: 30 });
        abrirOAno();
        const cartao = (titulo: string) => screen.getByText(titulo).parentElement!.textContent;
        expect(cartao('EBITDA Acumulado (YTD)')).toContain(formatCurrency(30, true));
        expect(cartao('Lucro Líquido (Est.) (YTD)')).toContain(formatCurrency(30, true));
        expect(cartao('Receita Bruta Acumulada (YTD)')).toContain(formatCurrency(100, true));
    });
});

describe('DreComparison — lucro líquido planejado', () => {
    it('Simples: o lucro líquido planejado de jan é igual ao EBITDA (54 mil), não 85% dele', () => {
        comMeses({});
        abrirOAno();
        expect(planejadoJan('(=) EBITDA')).toBe(formatCurrency(54000, true));
        expect(planejadoJan('(=) Lucro Líquido Estimado')).toBe(formatCurrency(54000, true));
    });
});

describe('DreComparison — a tabela do ano lê o realizado como o Forecast e o Lançar o mês', () => {
    const ebitdaJan = () => realizadoJan('(=) EBITDA');

    it('lançamento misto (bruta + impostos + custos simples, sem CMV): os impostos contam uma vez (22 mil → 30 mil)', () => {
        comTracking({ receitaBruta: 100000, impostos: 8000, custosRealizados: 40000, despesasRealizadas: 30000 });
        abrirOAno();
        expect(ebitdaJan()).toBe(formatCurrency(30000, true));
        expect(realizadoJan('(=) MARGEM DE CONTRIBUIÇÃO')).toBe(formatCurrency(60000, true));
        // Líquida − custos variáveis = margem: os custos variáveis mostrados são os custos sem os impostos.
        expect(realizadoJan('(=) Receita Líquida')).toBe(formatCurrency(92000, true));
        expect(realizadoJan('(=) Total Custos Variáveis')).toBe(formatCurrency(32000, true));
    });

    it('B. bruta + detalhe, sem impostos: o resultado aparece (antes "-")', () => {
        comTracking({ receitaBruta: 100000, cmv: 30000, folha: 20000 });
        abrirOAno();
        expect(ebitdaJan()).toBe(formatCurrency(50000, true));
        expect(cartao('EBITDA Acumulado (YTD)')).toContain(formatCurrency(50000, true));
    });

    it('C. bruta diferente da receita do Acompanhamento: vale a bruta (20 mil → 30 mil)', () => {
        comTracking({ receitaBruta: 100000, receitaRealizada: 90000, custosRealizados: 40000, despesasRealizadas: 30000 });
        abrirOAno();
        expect(ebitdaJan()).toBe(formatCurrency(30000, true));
    });

    it('D. receita do Acompanhamento + impostos + CMV: os impostos entram nos custos (40 mil → 32 mil)', () => {
        comTracking({ receitaRealizada: 100000, impostos: 8000, cmv: 30000, despesasRealizadas: 30000 });
        abrirOAno();
        expect(ebitdaJan()).toBe(formatCurrency(32000, true));
    });

    it('E. sem nenhuma despesa lançada: despesas zero e o resultado aparece (antes "-")', () => {
        comTracking({ receitaBruta: 100000, impostos: 8000, cmv: 30000 });
        abrirOAno();
        expect(ebitdaJan()).toBe(formatCurrency(62000, true));
        expect(realizadoJan('(=) Total Despesas Fixas')).toBe(formatCurrency(0, true));
        expect(cartao('EBITDA Acumulado (YTD)')).toContain(formatCurrency(62000, true));
    });

    it('F. mês com receita zero e nada mais não conta como lançado no acumulado', () => {
        comMeses({ jan: { receitaRealizada: 0 }, fev: { receitaRealizada: 100000, custosRealizados: 40000, despesasRealizadas: 30000 } });
        abrirOAno();
        expect(cartao('Receita Bruta Acumulada (YTD)')).not.toContain(formatCurrency(200000, true));
        expect(cartao('Receita Bruta Acumulada (YTD)')).toContain(formatCurrency(100000, true));
        expect(ebitdaJan()).toBe('-');
    });
});

describe('DreComparison — achados das revisões', () => {
    it('passar pela célula sem digitar não grava', () => {
        comTracking({});
        abrirOAno();
        const campo = campoJan('CMV / Custo do Serviço');
        fireEvent.focus(campo);
        fireEvent.blur(campo);
        expect(planoFalso.updateTracking2026).not.toHaveBeenCalled();
    });

    it('mês sem receita: totais dos grupos pela soma dos sub-itens, margem e EBITDA vazios; texto não conta', () => {
        comTracking({ cmv: 30000, comissoes: 'abc' as unknown as number, folha: 20000 });
        abrirOAno();
        expect(realizadoJan('(=) Total Custos Variáveis')).toBe(formatCurrency(30000, true));
        expect(realizadoJan('(=) Total Despesas Fixas')).toBe(formatCurrency(20000, true));
        expect(realizadoJan('(=) MARGEM DE CONTRIBUIÇÃO')).toBe('-');
        expect(realizadoJan('(=) EBITDA')).toBe('-');
    });

    it('custos do resumo menores que os impostos: o total de custos variáveis não fica negativo', () => {
        comTracking({ receitaRealizada: 100000, custosRealizados: 5000, impostos: 8000, despesasRealizadas: 1000 });
        abrirOAno();
        expect(realizadoJan('(=) Total Custos Variáveis')).toBe(formatCurrency(0, true));
    });
});
