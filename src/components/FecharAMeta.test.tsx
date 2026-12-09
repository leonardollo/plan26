import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';

const { planoFalso } = vi.hoisted(() => ({ planoFalso: {} as any }));
vi.mock('../hooks/usePlanData', () => ({ usePlan: () => planoFalso }));

import FecharAMeta from './FecharAMeta';
import { comCanais, comMeta, propostaDaMeta, propostaDosCanais } from '../utils/calculos/fecharAMeta';
import { formatCurrency as moeda } from '../utils/formatters';
import { doze, folhaDeTeste, planoDeTeste } from './orcamento/planoDeTeste.test.apoio';

const formatCurrency = (v: number) => moeda(v).replace(/\u00a0/g, ' ');
const tela = () => (document.body.textContent || '').replace(/\u00a0/g, ' ');

/** Os números do exemplo: base 20 mi, meta 26 mi, produtividade 1,9%; canais 10 e 5 mi (ou o que vier). */
function usar(opcoes: { meta?: number; base?: number; canais?: unknown[] } = {}) {
    const { meta = 26_000_000, base = 20_000_000, canais = [
        { id: 'a', name: 'Site', budget: 0, leads: 10, expectedRevenue: 10_000_000 },
        { id: 'b', name: 'Feira', budget: 0, leads: 5, expectedRevenue: 5_000_000 },
    ] } = opcoes;
    Object.keys(planoFalso).forEach(k => delete planoFalso[k]);
    const p = planoDeTeste({
        planData: {
            financialSheet: folhaDeTeste({ receitaBruta: { values2025: base > 0 ? { jan: base } : {} } }),
            marketAnalysis: { marketCompetition: { taxaCrescimentoMercado: 0 } },
            orcamentoPelaMeta: {},
            commercial: { clientes: { totalClientesAtivos: doze(100), novosClientes: {}, clientesPerdidos: {} } },
            commercialPlanning: { demandPlanning: { channels: canais }, driverBasedPlanning: { leadsQualificados: {}, taxaConversao: {}, clientesRecorrentes: {}, ticketMedio: {} } },
            analysis: { strategicScore: { total: 0, components: [] }, peopleAnalytics: { productivityGainFactor: 1.9, projectedRevenue: 0 } },
        },
    });
    p.goals2026 = { ...p.goals2026, financeiras: { metaReceita: meta > 0 ? { jan: meta } : {} } };
    p.baseScenario = 'Conservador';
    p.summary2025 = { faturamentoPorPessoa: null };
    Object.assign(planoFalso, p);
    // Faz o que o hook faz: refaz a proposta do plano de agora e grava a mesma coisa (comMeta / comCanais).
    planoFalso.aplicarFechamentoDaMeta = vi.fn((opcao: 'meta' | 'canais') => {
        const plano = { planData: planoFalso.planData, goals2026: planoFalso.goals2026 };
        if (opcao === 'meta') {
            const proposta = propostaDaMeta(plano);
            if (!proposta) return false;
            planoFalso.goals2026 = comMeta(plano, proposta.meses).goals2026;
        } else {
            const proposta = propostaDosCanais(plano);
            if (!proposta) return false;
            planoFalso.planData = comCanais(plano, proposta).planData;
        }
        return true;
    });
}
const opcoes = () => within(screen.getByRole('region', { name: 'Como você quer fechar?' }));

afterEach(cleanup);

describe('FecharAMeta — a soma passa da meta', () => {
    it('mostra o quadro e as opções com os números: subir para 35.380.000; canais para 5.620.000 (3.746.666,67 e 1.873.333,33)', () => {
        usar();
        render(<FecharAMeta />);
        expect(screen.getByRole('heading', { name: 'De onde vem a receita de 2027' })).toBeTruthy();
        expect(opcoes().getByRole('button', { name: `Subir a meta para ${moeda(35_380_000)}` })).toBeTruthy();
        expect(tela()).toContain(`Meta de hoje: ${formatCurrency(26_000_000)}. Meta nova: ${formatCurrency(35_380_000)}`);
        expect(tela()).toContain(`Baixar a receita esperada dos canais para ${formatCurrency(5_620_000)}`);
        const canais = within(screen.getByRole('listitem', { name: `Baixar a receita esperada dos canais para ${moeda(5_620_000)}` }));
        expect(within(canais.getByText('Site').closest('tr')!).getByText(formatCurrency(3_746_666.67))).toBeTruthy();
        expect(within(canais.getByText('Feira').closest('tr')!).getByText(formatCurrency(1_873_333.33))).toBeTruthy();
        expect(planoFalso.aplicarFechamentoDaMeta).not.toHaveBeenCalled();
    });

    it('subir a meta: depois do clique o quadro diz "A meta está explicada." e as opções somem', () => {
        usar();
        const { rerender } = render(<FecharAMeta />);
        fireEvent.click(opcoes().getByRole('button', { name: `Subir a meta para ${moeda(35_380_000)}` }));
        expect(planoFalso.aplicarFechamentoDaMeta).toHaveBeenCalledWith('meta');
        rerender(<FecharAMeta />);
        expect(screen.getByText('A meta está explicada.')).toBeTruthy();
        expect(screen.queryByRole('region', { name: 'Como você quer fechar?' })).toBeNull();
    });

    it('baixar os canais: depois do clique o quadro diz "A meta está explicada."', () => {
        usar();
        const { rerender } = render(<FecharAMeta />);
        fireEvent.click(opcoes().getByRole('button', { name: 'Baixar a receita dos canais' }));
        rerender(<FecharAMeta />);
        expect(screen.getByText('A meta está explicada.')).toBeTruthy();
    });

    it('canais 3 mi e excesso 4 mi: a opção dos canais não aparece', () => {
        usar({ meta: 19_380_000, canais: [{ id: 'a', name: 'Site', budget: 0, leads: 1, expectedRevenue: 3_000_000 }] });
        render(<FecharAMeta />);
        expect(tela()).toContain('passa da meta em R$ 4.000.000,00');
        expect(screen.queryByText(/Baixar a receita esperada dos canais/)).toBeNull();
    });

    it('plano muda antes do clique: a proposta acompanha (canais 12 mi: meta nova 32.380.000)', () => {
        usar();
        const { rerender } = render(<FecharAMeta />);
        planoFalso.planData = { ...planoFalso.planData, commercialPlanning: { ...planoFalso.planData.commercialPlanning, demandPlanning: { channels: [{ id: 'a', name: 'Site', budget: 0, leads: 1, expectedRevenue: 12_000_000 }] } } };
        rerender(<FecharAMeta />);
        expect(opcoes().getByRole('button', { name: `Subir a meta para ${moeda(32_380_000)}` })).toBeTruthy();
    });
});

describe('FecharAMeta — falta para a meta', () => {
    it('canais vazios: faltam 5.620.000; baixar a meta para 20.380.000; o que falta e onde informar', () => {
        usar({ canais: [] });
        const irPara = vi.fn();
        render(<FecharAMeta onIrPara={irPara} />);
        expect(tela()).toContain(`Faltam ${formatCurrency(5_620_000)} para a meta`);
        expect(opcoes().getByRole('button', { name: `Baixar a meta para ${moeda(20_380_000)}` })).toBeTruthy();
        expect(screen.queryByText(/Baixar a receita esperada dos canais/)).toBeNull();
        expect(tela()).toContain('Clientes novos: falta informar a receita esperada de cada canal, em Comercial e RH › aba 1.');
        fireEvent.click(opcoes().getByRole('button', { name: 'Abrir os canais' }));
        expect(irPara).toHaveBeenCalledWith('commercial-planning', 'demand');
        expect(opcoes().getByRole('textbox', { name: 'Reajuste médio (%)' })).toBeTruthy();
    });

    it('reajuste digitado: mostra o efeito em R$ ao lado e grava pelo updateReajusteMedio', () => {
        usar({ canais: [] });
        planoFalso.planData.orcamentoPelaMeta = { reajusteMedioPct: 5 };
        planoFalso.updateReajusteMedio = vi.fn();
        render(<FecharAMeta />);
        expect(tela()).toContain(`+ ${formatCurrency(1_000_000)} na receita`);
        const campo = opcoes().getByRole('textbox', { name: 'Reajuste médio (%)' });
        fireEvent.focus(campo);
        fireEvent.change(campo, { target: { value: '8' } });
        fireEvent.blur(campo);
        expect(planoFalso.updateReajusteMedio).toHaveBeenCalledWith('8');
    });

    it('baixar a meta: depois do clique, "A meta está explicada."', () => {
        usar({ canais: [] });
        const { rerender } = render(<FecharAMeta />);
        fireEvent.click(opcoes().getByRole('button', { name: `Baixar a meta para ${moeda(20_380_000)}` }));
        rerender(<FecharAMeta />);
        expect(screen.getByText('A meta está explicada.')).toBeTruthy();
    });
});

describe('FecharAMeta — sem opções', () => {
    it('sem meta ou sem ano base: as frases do quadro, sem "Como você quer fechar?"', () => {
        usar({ meta: 0 });
        const { unmount } = render(<FecharAMeta />);
        expect(screen.getByText('Falta a meta de receita, em Metas e Objetivos.')).toBeTruthy();
        expect(screen.queryByRole('region', { name: 'Como você quer fechar?' })).toBeNull();
        unmount();
        usar({ base: 0 });
        render(<FecharAMeta />);
        expect(screen.getByText('Não há receita de 2026 para comparar. A receita do orçamento é a própria meta.')).toBeTruthy();
        expect(screen.queryByRole('region', { name: 'Como você quer fechar?' })).toBeNull();
    });

    it('meta explicada: só a frase verde', () => {
        usar({ canais: [{ id: 'a', name: 'Site', budget: 0, leads: 1, expectedRevenue: 5_620_000 }] });
        render(<FecharAMeta />);
        expect(screen.getByText('A meta está explicada.')).toBeTruthy();
        expect(screen.queryByRole('region', { name: 'Como você quer fechar?' })).toBeNull();
    });
});

describe('FecharAMeta — deixar como está e a decisão gravada', () => {
    const manter = { decisao: 'manter', motivo: 'Meta do conselho', em: '2026-12-06T15:00:00.000Z', retrato: { meta: 26_000_000, entregue: 35_380_000 } };

    it('"Deixar como está" aparece nos dois casos; só grava com motivo, e manda o texto digitado', () => {
        for (const canais of [undefined, []]) {
            usar(canais ? { canais } : {});
            planoFalso.manterAMeta = vi.fn(() => true);
            render(<FecharAMeta />);
            const opcao = within(screen.getByRole('listitem', { name: 'Deixar como está' }));
            const gravar = opcao.getByRole('button', { name: 'Gravar a decisão' }) as HTMLButtonElement;
            expect(gravar.disabled).toBe(true);
            fireEvent.change(opcao.getByRole('textbox'), { target: { value: '   ' } });
            expect(gravar.disabled).toBe(true);
            fireEvent.change(opcao.getByRole('textbox'), { target: { value: 'Meta do conselho' } });
            expect(gravar.disabled).toBe(false);
            fireEvent.click(gravar);
            expect(planoFalso.manterAMeta).toHaveBeenCalledWith('Meta do conselho');
            expect((opcao.getByRole('textbox') as HTMLTextAreaElement).maxLength).toBe(300);
            cleanup();
        }
    });

    it('decisão que ainda bate com a ponte: aparece como gravada, com a data e o motivo', () => {
        usar();
        planoFalso.planData.fechamentoDaMeta = manter;
        render(<FecharAMeta />);
        expect(screen.getByLabelText('Decisão gravada').textContent).toBe('Decisão gravada em 06/12/2026: você decidiu deixar como está. Motivo: Meta do conselho.');
    });

    it('números mudaram depois da decisão: pede decidir de novo e mostra a antiga como histórico', () => {
        usar({ canais: [{ id: 'a', name: 'Site', budget: 0, leads: 1, expectedRevenue: 12_000_000 }] });
        planoFalso.planData.fechamentoDaMeta = manter;
        render(<FecharAMeta />);
        expect(screen.queryByLabelText('Decisão gravada')).toBeNull();
        const anterior = screen.getByLabelText('Decisão anterior').textContent!;
        expect(anterior).toContain('Os números mudaram desde a sua última decisão. Decida de novo.');
        expect(anterior).toContain('Decisão anterior, em 06/12/2026: você decidiu deixar como está. Motivo: Meta do conselho.');
        expect(screen.getByRole('region', { name: 'Como você quer fechar?' })).toBeTruthy();
    });

    it('decisão estragada: a tela abre como se não houvesse decisão', () => {
        usar();
        planoFalso.planData.fechamentoDaMeta = { decisao: 'manter', em: 'ontem', retrato: 'x' };
        render(<FecharAMeta />);
        expect(screen.queryByLabelText('Decisão gravada')).toBeNull();
        expect(screen.queryByLabelText('Decisão anterior')).toBeNull();
        expect(screen.getByRole('region', { name: 'Como você quer fechar?' })).toBeTruthy();
    });
});

describe('FecharAMeta — revisão: reajuste pela ponte e de onde vem o bônus', () => {
    it('reajuste digitado: o efeito é a linha Preço da ponte com o número digitado, antes de gravar', () => {
        usar({ canais: [] });
        planoFalso.updateReajusteMedio = vi.fn();
        render(<FecharAMeta />);
        const campo = opcoes().getByRole('textbox', { name: 'Reajuste médio (%)' });
        fireEvent.focus(campo);
        fireEvent.change(campo, { target: { value: '8' } });
        expect(tela()).toContain(`+ ${formatCurrency(1_600_000)} na receita`);
        expect(planoFalso.updateReajusteMedio).not.toHaveBeenCalled();
    });

    it('reajuste fora de −100% a 1.000%: "número fora do limite" e não grava', () => {
        usar({ canais: [] });
        planoFalso.updateReajusteMedio = vi.fn();
        render(<FecharAMeta />);
        const campo = opcoes().getByRole('textbox', { name: 'Reajuste médio (%)' });
        for (const v of ['2000', '-150']) {
            fireEvent.focus(campo);
            fireEvent.change(campo, { target: { value: v } });
            expect(opcoes().getByText('número fora do limite')).toBeTruthy();
            fireEvent.blur(campo);
            expect(planoFalso.updateReajusteMedio).not.toHaveBeenCalled();
        }
    });

    it('produtividade sem dado: diz que o bônus é calculado e leva a Metas e à Coleta (pessoas)', () => {
        usar({ canais: [] });
        planoFalso.planData.analysis = { strategicScore: { total: 0, components: [] }, peopleAnalytics: { productivityGainFactor: 0, projectedRevenue: 0 } };
        const irPara = vi.fn();
        render(<FecharAMeta onIrPara={irPara} />);
        expect(tela()).toContain('O bônus de produtividade é calculado: depende das metas de pessoas (rotatividade e retorno do treinamento), em Metas e Objetivos, e dos dados de pessoas, na Coleta de Dados.');
        expect(tela()).not.toContain('aba Equipe');
        fireEvent.click(opcoes().getByRole('button', { name: 'Abrir Metas e Objetivos' }));
        expect(irPara).toHaveBeenCalledWith('goal-setting', undefined);
        fireEvent.click(opcoes().getByRole('button', { name: 'Abrir os dados de pessoas' }));
        expect(irPara).toHaveBeenCalledWith('data-collection', 'people');
    });
});

describe('FecharAMeta — guia de preenchimento', () => {
    it('todo ponto do roteiro existe na tela: a soma passa da meta (com decisão gravada) ou falta para a meta', async () => {
        const { roteiroDeFecharAMeta } = await import('../guia/roteiros/fechar-a-meta');
        const { alvosQueFaltam } = await import('../guia/alvos');
        // As opções mudam com o caso: baixar os canais só existe quando passa; dizer de onde vem, só quando falta.
        usar();
        planoFalso.planData.fechamentoDaMeta = { decisao: 'manter', motivo: 'Meta do conselho', em: '2026-12-06T15:00:00.000Z', retrato: { meta: 26_000_000, entregue: 35_380_000 } };
        const quandoPassa = alvosQueFaltam(roteiroDeFecharAMeta, render(<FecharAMeta />).container);
        cleanup();
        usar({ canais: [] });
        const quandoFalta = alvosQueFaltam(roteiroDeFecharAMeta, render(<FecharAMeta />).container);
        expect(quandoPassa).toEqual(['Dizer de onde vem o que falta ([data-guia="fec-opcao-de-onde-vem"])', 'Reajuste médio de preço ([data-guia="fec-reajuste"])']);
        expect(quandoFalta).toEqual(['A decisão gravada ([data-guia="fec-decisao"])', 'Baixar a receita esperada dos canais ([data-guia="fec-opcao-canais"])']);
    });
});
