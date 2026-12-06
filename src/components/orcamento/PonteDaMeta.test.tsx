import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';

const { planoFalso } = vi.hoisted(() => ({ planoFalso: {} as any }));
vi.mock('../../hooks/usePlanData', () => ({ usePlan: () => planoFalso }));

import PonteDaMeta from './PonteDaMeta';
import { formatCurrency as moeda } from '../../utils/formatters';
import { doze, folhaDeTeste, planoDeTeste } from './planoDeTeste.test.apoio';

// O Testing Library troca o espaço fixo do Intl por espaço comum no texto da tela.
const formatCurrency = (v: number) => moeda(v).replace(/\u00a0/g, ' ');

function usar(extra: Record<string, any> = {}) {
    Object.keys(planoFalso).forEach(k => delete planoFalso[k]);
    Object.assign(planoFalso, planoDeTeste(extra));
}
const linhaDe = (rotulo: string) => screen.getByText(rotulo).closest('tr') as HTMLElement;

afterEach(cleanup);

describe('PonteDaMeta', () => {
    it('mostra a receita do ano base, as cinco alavancas, o que as áreas entregam, a meta e o que falta', () => {
        usar();
        render(<PonteDaMeta cenario="Conservador" />);
        expect(within(linhaDe('Receita de 2026 (o que aconteceu)')).getByText(formatCurrency(1_200_000))).toBeTruthy();
        expect(within(linhaDe('Mercado')).getByText(formatCurrency(48000))).toBeTruthy();
        expect(within(linhaDe('Preço')).getByText(formatCurrency(72000))).toBeTruthy();
        expect(within(linhaDe('Clientes novos')).getByText(formatCurrency(162000))).toBeTruthy();
        expect(within(linhaDe('Clientes perdidos')).getByText(formatCurrency(-60000))).toBeTruthy();
        expect(within(linhaDe('Produtividade')).getByText(formatCurrency(24000))).toBeTruthy();
        expect(within(linhaDe('O que as áreas entregam')).getByText(formatCurrency(1_446_000))).toBeTruthy();
        expect(within(linhaDe('Meta')).getByText(formatCurrency(1_500_000))).toBeTruthy();
        expect(within(linhaDe('Falta explicar')).getByText(formatCurrency(54000))).toBeTruthy();
        expect(screen.queryByText('preencher')).toBeNull();
    });

    it('linha sem dado mostra "preencher" e leva à tela dela', () => {
        usar({ planData: { marketAnalysis: { marketCompetition: { taxaCrescimentoMercado: 0 } }, analysis: { peopleAnalytics: { productivityGainFactor: 0 } } } });
        const onIrPara = vi.fn();
        render(<PonteDaMeta cenario="Conservador" onIrPara={onIrPara} />);
        fireEvent.click(within(linhaDe('Mercado')).getByRole('button', { name: /preencher/ }));
        fireEvent.click(within(linhaDe('Produtividade')).getByRole('button', { name: /preencher/ }));
        expect(onIrPara.mock.calls.map(c => c[0])).toEqual(['strategic-analysis', 'commercial-planning']);
        // 1,2 mi + 72 mil + 162 mil − 60 mil = 1.374.000: faltam 126 mil.
        expect(within(linhaDe('Falta explicar')).getByText(formatCurrency(126000))).toBeTruthy();
    });

    it('o reajuste médio é digitado na própria linha do preço', () => {
        const updateReajusteMedio = vi.fn();
        usar({ updateReajusteMedio });
        render(<PonteDaMeta cenario="Conservador" />);
        const campo = screen.getByLabelText('Reajuste médio (%)');
        fireEvent.focus(campo);
        fireEvent.change(campo, { target: { value: '8' } });
        fireEvent.blur(campo);
        expect(updateReajusteMedio).toHaveBeenCalledWith('8');
    });

    it('distribuir a meta grava os 12 meses no desenho do ano base, somando a meta', () => {
        const updateGoal = vi.fn();
        // Ano base: dezembro vale o dobro dos outros meses (11 × 100 mil + 200 mil = 1,3 mi).
        usar({ updateGoal, goals2026: { financeiras: { metaReceita: {}, metaLucroLiquido: 0 } }, planData: { financialSheet: folhaDeTeste({ receitaBruta: { values2025: { ...doze(100000), dez: 200000 } } }) } });
        render(<PonteDaMeta cenario="Conservador" />);
        // Sem sair do campo antes de clicar: o primeiro clique já distribui.
        fireEvent.change(screen.getByLabelText('Meta de receita de 2027'), { target: { value: '2.600.000' } });
        fireEvent.click(screen.getByRole('button', { name: 'Distribuir pelos meses como em 2026' }));
        expect(updateGoal).toHaveBeenCalledTimes(12);
        const gravado: Record<string, number> = Object.fromEntries(updateGoal.mock.calls.map(c => [c[3], parseFloat(c[2])]));
        expect(updateGoal.mock.calls.every(c => c[0] === 'financeiras' && c[1] === 'metaReceita')).toBe(true);
        expect(gravado.jan).toBeCloseTo(200000);
        expect(gravado.dez).toBeCloseTo(400000);
        expect(Object.values(gravado).reduce((s, v) => s + v, 0)).toBeCloseTo(2_600_000, 2);
    });

    it('sobra: a meta é menor que o que as áreas entregam', () => {
        usar({ goals2026: { financeiras: { metaReceita: doze(100000), metaLucroLiquido: 0 } } });
        render(<PonteDaMeta cenario="Conservador" />);
        // Entregam 1.446.000, meta 1.200.000: sobram 246 mil.
        expect(within(linhaDe('Sobra')).getByText(formatCurrency(246000))).toBeTruthy();
        expect(screen.queryByText('Falta explicar')).toBeNull();
    });

    it('falta menor que 0,5% da meta: a meta está explicada', () => {
        usar({ goals2026: { financeiras: { metaReceita: doze(120500), metaLucroLiquido: 0 } } });
        render(<PonteDaMeta cenario="Conservador" />);
        expect(screen.getByText('A meta está explicada')).toBeTruthy();
    });

    it('sem receita no ano base: só a meta e o aviso, sem tabela nem reajuste', () => {
        usar({ planData: { financialSheet: folhaDeTeste({ receitaBruta: { values2025: {} } }) } });
        render(<PonteDaMeta cenario="Conservador" />);
        expect(screen.getByText('Não há receita de 2026 para comparar. A receita do orçamento é a própria meta.')).toBeTruthy();
        expect(screen.getByLabelText('Meta de receita de 2027')).toBeTruthy();
        expect(screen.queryByRole('table')).toBeNull();
        expect(screen.queryByText('Falta explicar')).toBeNull();
        expect(screen.queryByLabelText('Reajuste médio (%)')).toBeNull();
        expect(screen.queryByText(/repartida igualmente/)).toBeNull();
    });

    it('reajuste 0 gravado continua 0 depois de entrar e sair do campo', () => {
        const updateReajusteMedio = vi.fn();
        usar({ updateReajusteMedio, planData: { orcamentoPelaMeta: { reajusteMedioPct: 0 } } });
        render(<PonteDaMeta cenario="Conservador" />);
        const campo = screen.getByLabelText('Reajuste médio (%)') as HTMLInputElement;
        expect(campo.value).toBe('0');
        fireEvent.focus(campo);
        fireEvent.blur(campo);
        expect(updateReajusteMedio).not.toHaveBeenCalled();
        expect(campo.value).toBe('0');
    });

    describe('distribuir sobre metas digitadas mês a mês', () => {
        // Meta gravada fora do desenho do ano base (base: 100 mil todo mês).
        const digitada = { ...doze(100000), jan: 300000 };
        const montar = () => {
            const updateGoal = vi.fn();
            usar({ updateGoal, goals2026: { financeiras: { metaReceita: digitada, metaLucroLiquido: 0 } } });
            render(<PonteDaMeta cenario="Conservador" />);
            fireEvent.click(screen.getByRole('button', { name: 'Distribuir pelos meses como em 2026' }));
            return updateGoal;
        };

        it('pede confirmação na tela antes de trocar', () => {
            const updateGoal = montar();
            expect(screen.getByText('Isso troca as metas que você digitou mês a mês.')).toBeTruthy();
            expect(updateGoal).not.toHaveBeenCalled();
        });

        it('"Distribuir mesmo assim" grava', () => {
            const updateGoal = montar();
            fireEvent.click(screen.getByRole('button', { name: 'Distribuir mesmo assim' }));
            expect(updateGoal).toHaveBeenCalledTimes(12);
            expect(updateGoal.mock.calls.reduce((s, c) => s + parseFloat(c[2]), 0)).toBeCloseTo(1_400_000, 2);
        });

        it('"Cancelar" não grava e some', () => {
            const updateGoal = montar();
            fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
            expect(updateGoal).not.toHaveBeenCalled();
            expect(screen.queryByText('Isso troca as metas que você digitou mês a mês.')).toBeNull();
        });

        it('meta já no desenho do ano base: distribui sem perguntar', () => {
            const updateGoal = vi.fn();
            usar({ updateGoal });
            render(<PonteDaMeta cenario="Conservador" />);
            fireEvent.click(screen.getByRole('button', { name: 'Distribuir pelos meses como em 2026' }));
            expect(screen.queryByText('Isso troca as metas que você digitou mês a mês.')).toBeNull();
            expect(updateGoal).toHaveBeenCalledTimes(12);
        });
    });

    it('sem meta: só o campo e o aviso de que o cenário usa o crescimento em %', () => {
        usar({ goals2026: { financeiras: { metaReceita: {}, metaLucroLiquido: 0 } } });
        render(<PonteDaMeta cenario="Conservador" />);
        expect(screen.getByLabelText('Meta de receita de 2027')).toBeTruthy();
        expect(screen.getByText('Defina a meta para o orçamento partir dela. Enquanto isso, este cenário usa o crescimento em %.')).toBeTruthy();
        expect(screen.queryByText('Falta explicar')).toBeNull();
    });
});

describe('PonteDaMeta — marketing no orçamento (entrega 2)', () => {
    const drivers = { leadsQualificados: { jan: 90 }, taxaConversao: { jan: 20 }, clientesRecorrentes: {}, ticketMedio: { jan: 9000 } };

    it('com verba nos canais: diz o total do ano e de onde vem', () => {
        usar({ planData: { commercialPlanning: { driverBasedPlanning: drivers, demandPlanning: { analysis: '', channels: [
            { id: 'a', name: 'Google', budget: 80000, leads: 5000, expectedRevenue: 0 },
            { id: 'b', name: 'Insta', budget: 40000, leads: 3000, expectedRevenue: 0 },
        ] } } } });
        render(<PonteDaMeta cenario="Conservador" />);
        expect(screen.getByText(`Marketing no orçamento: ${formatCurrency(120000)} no ano, a verba dos seus canais (Comercial e RH).`)).toBeTruthy();
    });

    it('sem verba nos canais: o do ano base corrigido pela inflação, e pede para cadastrar', () => {
        usar();
        render(<PonteDaMeta cenario="Conservador" />);
        expect(screen.getByText('Marketing no orçamento: o de 2026 corrigido pela inflação. Cadastre a verba dos canais para o orçamento usar o seu plano.')).toBeTruthy();
    });

    it('sem meta: a linha não aparece (o cenário ainda usa o percentual)', () => {
        usar({ goals2026: { inflacaoPrevista: 0, financeiras: { metaReceita: {}, metaMargemEbitda: 0, metaLucroLiquido: 0 } } });
        render(<PonteDaMeta cenario="Conservador" />);
        expect(screen.queryByText(/Marketing no orçamento/)).toBeNull();
    });
});

describe('PonteDaMeta — revisão da entrega 2', () => {
    it('meta em 12 partes iguais (como as boas-vindas gravam) conta como distribuição do sistema: não pede confirmação', () => {
        const updateGoal = vi.fn();
        usar({
            updateGoal,
            goals2026: { financeiras: { metaReceita: doze(125000), metaLucroLiquido: 0 } },
            planData: { financialSheet: folhaDeTeste({ receitaBruta: { values2025: { ...doze(100000), dez: 200000 } } }) },
        });
        render(<PonteDaMeta cenario="Conservador" />);
        fireEvent.click(screen.getByRole('button', { name: 'Distribuir pelos meses como em 2026' }));
        expect(screen.queryByText('Isso troca as metas que você digitou mês a mês.')).toBeNull();
        expect(updateGoal).toHaveBeenCalledTimes(12);
    });

    it('verba dos canais menor que o marketing do ano base corrigido: aviso âmbar', () => {
        usar({
            goals2026: { inflacaoPrevista: 10, financeiras: { metaReceita: doze(125000), metaMargemEbitda: 0, metaLucroLiquido: 0 } },
            planData: {
                financialSheet: folhaDeTeste({ marketingFixo: { values2025: doze(15000) } }),
                commercialPlanning: { demandPlanning: { analysis: '', channels: [{ id: 'a', name: 'G', budget: 120000, leads: 1, expectedRevenue: 0 }] } },
            },
        });
        render(<PonteDaMeta cenario="Conservador" />);
        // 180.000 × 1,10 = 198.000.
        const aviso = screen.getByText(`A verba dos canais (${formatCurrency(120000)}) é menor que o marketing de 2026 corrigido (${formatCurrency(198000)}). O orçamento está usando a verba dos canais. Se há gasto de marketing fora dos canais (agência, ferramentas), cadastre-o como canal.`);
        expect(aviso.className).toMatch(/amber/);
        expect(screen.queryByText(/Marketing no orçamento/)).toBeNull();
    });

    it('verba maior ou igual ao marketing corrigido: a linha de sempre', () => {
        usar({
            planData: {
                financialSheet: folhaDeTeste({ marketingFixo: { values2025: doze(5000) } }),
                commercialPlanning: { demandPlanning: { analysis: '', channels: [{ id: 'a', name: 'G', budget: 120000, leads: 1, expectedRevenue: 0 }] } },
            },
        });
        render(<PonteDaMeta cenario="Conservador" />);
        expect(screen.getByText(/Marketing no orçamento:/)).toBeTruthy();
        expect(screen.queryByText(/é menor que o marketing/)).toBeNull();
    });
});

describe('PonteDaMeta — o que cada linha faz no orçamento', () => {
    it('mesmo texto do quadro: mercado de 4% vale +0,75 ponto (valor continua 4% da base); bônus de 2 soma +2 pontos', () => {
        usar();
        render(<PonteDaMeta cenario="Conservador" />);
        const mercado = within(linhaDe('Mercado'));
        expect(mercado.getByText(/hoje vale \+0,75 ponto de crescimento no cenário em %/)).toBeTruthy();
        expect(mercado.getByText(formatCurrency(48000))).toBeTruthy();
        expect(within(linhaDe('Preço')).getByText('Só explica a meta: o reajuste não muda a receita do orçamento.')).toBeTruthy();
        expect(within(linhaDe('Produtividade')).getByText('No cenário em %, soma +2 pontos ao crescimento (bônus de produtividade).')).toBeTruthy();
    });
});
