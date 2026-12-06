import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';

const { planoFalso } = vi.hoisted(() => ({ planoFalso: {} as any }));
vi.mock('../hooks/usePlanData', () => ({ usePlan: () => planoFalso }));

import Forecast from './Forecast';
import { formatCurrency as moeda } from '../utils/formatters';

// O Testing Library troca o espaço fixo do Intl por espaço comum no texto da tela.
const formatCurrency = (v: number) => moeda(v).replace(/ /g, ' ');

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const porMes = (f: (m: string) => number) => Object.fromEntries(MESES.map(m => [m, f(m)]));
// Exemplo da spec: meta de 1,5 mi, 450 mil de jan a abr e 131.250 em cada mês de mai a dez; orçamento = meta.
const metaDaSpec = porMes(m => (['jan', 'fev', 'mar', 'abr'].includes(m) ? 112500 : 131250));
const projecao = (receita: Record<string, number>) => ({
    receitaBruta: receita, impostosSobreFaturamento: {}, cmv: porMes(() => 0), comissoes: {}, fretes: {},
    folhaPagamento: porMes(() => 0), aluguel: {}, despesasOperacionais: {}, marketingFixo: {}, administrativo: {},
    customCustosFixos: [], customCustosVariaveis: [],
});
const lancado = (receita: number) => ({ receitaRealizada: receita, custosRealizados: 0, despesasRealizadas: 0, analysisText: null });

function usar(o: { meta?: Record<string, number>; tracking?: Record<string, any>; revisado?: any; metaLucro?: number } = {}) {
    Object.keys(planoFalso).forEach(k => delete planoFalso[k]);
    Object.assign(planoFalso, {
        anoPlano: 2027,
        planData: { orcamentoRevisado: o.revisado },
        goals2026: { financeiras: { metaReceita: o.meta ?? metaDaSpec, metaMargemEbitda: 0, metaLucroLiquido: o.metaLucro ?? 0 } },
        scenarios2026: { Conservador: { growthPercentage: 0, projection: projecao(metaDaSpec) } },
        baseScenario: 'Conservador',
        tracking2026: o.tracking ?? { jan: lancado(100000), fev: lancado(100000), mar: lancado(100000), abr: lancado(110000) },
        taxes: { regimeTributario: 'Simples Nacional', simplesNacional: 0 },
        updateOrcamentoRevisado: vi.fn(),
    });
}

afterEach(cleanup);
const resumo = () => within(screen.getByRole('region', { name: 'Resumo do forecast' }));

describe('Forecast — resumo', () => {
    it('o título é o rótulo do menu, com a faixa dos passos no topo e o ano na frase', () => {
        usar();
        render(<Forecast />);
        expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('3. Previsão de fechamento');
        expect(screen.getByRole('navigation', { name: 'Passos da execução' }).querySelector('[aria-current="step"]')?.textContent).toBe('3Previsão de fechamento');
        expect(screen.getByText('No ritmo atual, 2027 fecha em quanto? E quanto falta por mês para bater a meta?')).toBeTruthy();
    });

    it('exemplo da spec: os quatro números do quadro', () => {
        usar();
        render(<Forecast />);
        const r = resumo();
        expect(r.getByText(formatCurrency(1500000))).toBeTruthy();
        expect(r.getByText(formatCurrency(410000))).toBeTruthy();
        expect(r.getByText(`(meta até abril: ${formatCurrency(450000)} · 91%)`)).toBeTruthy();
        expect(r.getByText(formatCurrency(410000 + 1050000 * 410 / 450))).toBeTruthy();
        expect(r.getByText(`${formatCurrency(1500000 - 410000 - 1050000 * 410 / 450)} abaixo da meta`)).toBeTruthy();
        expect(r.getByText('Para bater a meta, de maio a dezembro:')).toBeTruthy();
        expect(r.getByText(`${formatCurrency(136250)} por mês`)).toBeTruthy();
        expect(r.getByText(`(o orçamento previa ${formatCurrency(131250)})`)).toBeTruthy();
    });

    it('sem meta: avisa, compara com o orçamento e leva a Metas', () => {
        usar({ meta: porMes(() => 0) });
        const onIrPara = vi.fn();
        render(<Forecast onIrPara={onIrPara} />);
        expect(screen.getByText('Você ainda não definiu a meta do ano. Comparando com o orçamento.')).toBeTruthy();
        expect(resumo().getByText(`(orçamento até abril: ${formatCurrency(450000)} · 91%)`)).toBeTruthy();
        expect(resumo().queryByText('Meta do ano')).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Definir a meta' }));
        expect(onIrPara).toHaveBeenCalledWith('goal-setting');
    });

    it('sem lançamento: só a meta, o orçamento e o botão de lançar', () => {
        usar({ tracking: {} });
        const onIrPara = vi.fn();
        render(<Forecast onIrPara={onIrPara} />);
        const r = resumo();
        expect(r.getByText('Meta do ano')).toBeTruthy();
        expect(r.getByText('Orçamento do ano')).toBeTruthy();
        expect(r.queryByText(/No ritmo atual/)).toBeNull();
        expect(r.queryByText(/Realizado até/)).toBeNull();
        expect(screen.getByText('Lance o que já aconteceu no passo 1, Lançar o mês, para ver o ritmo do ano.')).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Lançar o realizado' }));
        expect(onIrPara).toHaveBeenCalledWith('dre-comparison');
    });

    it('meses pulados: avisa quais faltam', () => {
        usar({ tracking: { jan: lancado(100000), abr: lancado(110000) } });
        render(<Forecast />);
        expect(screen.getByText('Faltam lançar: fev, mar. Entraram pelo orçamento.')).toBeTruthy();
        expect(resumo().getByText('Para bater a meta, nos 10 meses que faltam:')).toBeTruthy();
    });

    it('meses pulados: o percentual compara só com a meta dos meses lançados', () => {
        const meta = porMes(() => 100);
        usar({ meta, tracking: { jan: lancado(100), mar: lancado(100) } });
        render(<Forecast />);
        expect(resumo().getByText(`(meta dos meses lançados: ${formatCurrency(200)} · 100%)`)).toBeTruthy();
    });

    it('um só mês restante: "em dezembro"', () => {
        usar({ tracking: Object.fromEntries(MESES.slice(0, 11).map(m => [m, lancado(100000)])) });
        render(<Forecast />);
        expect(resumo().getByText('Para bater a meta, em dezembro:')).toBeTruthy();
    });

    it('meta já batida: diz isso, sem valor por mês', () => {
        usar({ tracking: { jan: lancado(2000000) } });
        render(<Forecast />);
        expect(resumo().getByText('Meta do ano já batida.')).toBeTruthy();
        expect(resumo().queryByText(/por mês/)).toBeNull();
    });

    it('ano completo: o fechamento contra a meta, sem "quanto falta por mês"', () => {
        usar({ tracking: Object.fromEntries(MESES.map(m => [m, lancado(130000)])) });
        render(<Forecast />);
        expect(screen.getByText(`O ano fechou em ${formatCurrency(1560000)}: ${formatCurrency(60000)} acima da meta.`)).toBeTruthy();
        expect(screen.queryByText(/Para bater a meta/)).toBeNull();
        expect(resumo().queryByText(/No ritmo atual/)).toBeNull();
    });
});

describe('Forecast — três leituras', () => {
    it('sem revisão: pelo orçamento e no ritmo atual, com as cinco linhas e a meta de lucro', () => {
        usar({ metaLucro: 1000000 });
        render(<Forecast />);
        const tabela = within(screen.getByRole('table', { name: 'Três leituras do ano' }));
        expect(tabela.getByText('Pelo orçamento')).toBeTruthy();
        expect(tabela.getByText('No ritmo atual')).toBeTruthy();
        expect(tabela.queryByText('Orçamento revisado')).toBeNull();
        for (const linha of ['Receita', 'Custos variáveis e impostos', 'Despesas fixas', 'Resultado antes do imposto de renda', 'Lucro líquido', 'Meta de lucro']) {
            expect(tabela.getByText(linha)).toBeTruthy();
        }
        // Pelo orçamento: 410 mil + 1.050.000 = 1.460.000, sem custo: lucro 1,46 mi; 460 mil acima da meta de lucro.
        expect(tabela.getAllByText(formatCurrency(1460000)).length).toBeGreaterThan(0);
        expect(tabela.getByText(`${formatCurrency(1000000)} (+${formatCurrency(460000)})`)).toBeTruthy();
    });

    it('com revisão: aparece a coluna do orçamento revisado', () => {
        usar({ revisado: { receita: { mai: 200000 } } });
        render(<Forecast />);
        const tabela = within(screen.getByRole('table', { name: 'Três leituras do ano' }));
        expect(tabela.getByText('Orçamento revisado')).toBeTruthy();
        expect(tabela.getAllByText(formatCurrency(1460000 - 131250 + 200000)).length).toBeGreaterThan(0);
    });
});

describe('Forecast — rever o resto do ano', () => {
    it('digitar uma revisão chama o atualizador', () => {
        usar();
        render(<Forecast />);
        const campo = screen.getByLabelText('Receita revisada de maio');
        fireEvent.focus(campo);
        fireEvent.change(campo, { target: { value: '140000' } });
        fireEvent.blur(campo);
        expect(planoFalso.updateOrcamentoRevisado).toHaveBeenCalledWith('mai', 'receita', '140000');
    });

    it('mês lançado aparece com o realizado, sem campo', () => {
        usar();
        render(<Forecast />);
        expect(screen.queryByLabelText('Receita revisada de janeiro')).toBeNull();
        const linha = within(screen.getByRole('row', { name: /Janeiro/ }));
        expect(linha.getByText('lançado')).toBeTruthy();
    });

    it('"Voltar ao original" apaga a revisão dos três campos do mês', () => {
        usar({ revisado: { receita: { mai: 200000 }, despesas: { mai: 10 } } });
        render(<Forecast />);
        fireEvent.click(screen.getByRole('button', { name: 'Voltar ao original em maio' }));
        expect(planoFalso.updateOrcamentoRevisado).toHaveBeenCalledWith('mai', 'receita', '');
        expect(planoFalso.updateOrcamentoRevisado).toHaveBeenCalledWith('mai', 'custos', '');
        expect(planoFalso.updateOrcamentoRevisado).toHaveBeenCalledWith('mai', 'despesas', '');
        expect(screen.queryByRole('button', { name: 'Voltar ao original em junho' })).toBeNull();
    });

    it('receita revisada sem custos revisados: o campo de custos mostra os custos que acompanham', () => {
        usar({ revisado: { receita: { mai: 262500 } } });
        planoFalso.scenarios2026.Conservador.projection.cmv = porMes(() => 52500);
        render(<Forecast />);
        // Maio: receita 131.250 → 262.500 (o dobro); custos 52.500 → 105.000.
        expect((screen.getByLabelText('Custos revisados de maio') as HTMLInputElement).placeholder).toBe('105.000');
        expect((screen.getByLabelText('Custos revisados de junho') as HTMLInputElement).placeholder).toBe('original');
    });

    it('item personalizado nulo ou sem id não derruba a tela', () => {
        usar();
        planoFalso.scenarios2026.Conservador.projection.customCustosVariaveis = [null, { name: 'sem id' }];
        planoFalso.scenarios2026.Conservador.projection.customCustosFixos = [null];
        render(<Forecast />);
        expect(screen.getByRole('region', { name: 'Resumo do forecast' })).toBeTruthy();
    });

    it('plano antigo, sem orçamento revisado nem metas: abre sem erro', () => {
        usar();
        planoFalso.planData = {};
        planoFalso.goals2026 = undefined;
        planoFalso.tracking2026 = undefined;
        render(<Forecast />);
        expect(screen.getByText('Você ainda não definiu a meta do ano. Comparando com o orçamento.')).toBeTruthy();
    });
});
