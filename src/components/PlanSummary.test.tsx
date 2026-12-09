import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';

const { planoFalso } = vi.hoisted(() => ({ planoFalso: {} as any }));
vi.mock('../hooks/usePlanData', () => ({ usePlan: () => planoFalso }));

import PlanSummary from './PlanSummary';

const acao = (what: string, x: Record<string, unknown> = {}) => ({
    what, why: `Por que ${what}`, who: 'Sócio', when: `Prazo ${what}`, where: '', how: 'assim', howMuch: 1500,
    category: 'Comercial', priority: 'Alta', expectedResult: 'mais vendas', ...x,
});

function adiado<T>() {
    let resolver!: (v: T) => void;
    const promessa = new Promise<T>(r => { resolver = r; });
    return { promessa, resolver };
}

const montar = (gerar: () => Promise<unknown[]>, anoPlano = 2027) => {
    for (const k of Object.keys(planoFalso)) delete planoFalso[k];
    Object.assign(planoFalso, {
        planData: { analysis: { strategicSummary: '' }, actionPlan: [] },
        summary2025: {
            receitaBrutaTotal: 0, ebitda: 0, margemEbitda: 0, novosClientesTotal: 0, ticketMedio: 0, headcountFinal: 0, turnoverPercent: 0,
        },
        goals2026: { comerciais: { metaNumClientes: {}, metaTicketMedio: 0 }, pessoas: { metaHeadcount: 0, metaTurnover: 0 } },
        scenarios2026: {}, baseScenario: 'Conservador', anoPlano, anoBase: anoPlano - 1,
        generateStrategicSummaryAndActions: vi.fn(gerar),
        adicionarAcoesSugeridas: vi.fn(),
    });
};

const pedirAnalise = async () => {
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Gerar Análise Estratégica Completa' })); });
};
const quadro = () => screen.getByRole('region', { name: 'Ações sugeridas pela IA' });
const itens = () => within(quadro()).getAllByRole('listitem');

beforeEach(() => { vi.clearAllMocks(); });
afterEach(cleanup);

describe('PlanSummary — ações sugeridas pela IA passam por aceite', () => {
    it('resposta com 3 ações: nada é gravado e o quadro mostra as 3, com o quê, por quê, custo e prazo', async () => {
        montar(async () => [acao('A'), acao('B'), acao('C', { howMuch: null })]);
        render(<PlanSummary />);
        await pedirAnalise();
        expect(planoFalso.adicionarAcoesSugeridas).not.toHaveBeenCalled();
        expect(itens()).toHaveLength(3);
        const primeira = itens()[0];
        expect(within(primeira).getByText('A')).toBeTruthy();
        expect(primeira.textContent).toContain('Por que A');
        expect(primeira.textContent).toContain('1.500');
        expect(primeira.textContent).toContain('Prazo A');
        expect(itens()[2].textContent).toContain('não informado');
    });

    it('"Adicionar ao plano de ação" na segunda grava só ela e ela sai do quadro', async () => {
        montar(async () => [acao('A'), acao('B'), acao('C')]);
        render(<PlanSummary />);
        await pedirAnalise();
        fireEvent.click(within(itens()[1]).getByRole('button', { name: 'Adicionar ao plano de ação' }));
        expect(planoFalso.adicionarAcoesSugeridas).toHaveBeenCalledTimes(1);
        expect(planoFalso.adicionarAcoesSugeridas).toHaveBeenCalledWith([acao('B')]);
        expect(itens()).toHaveLength(2);
        expect(within(quadro()).queryByText('B')).toBeNull();
    });

    it('"Ignorar" tira do quadro sem gravar; o quadro some quando esvazia', async () => {
        montar(async () => [acao('A')]);
        render(<PlanSummary />);
        await pedirAnalise();
        fireEvent.click(within(itens()[0]).getByRole('button', { name: 'Ignorar' }));
        expect(planoFalso.adicionarAcoesSugeridas).not.toHaveBeenCalled();
        expect(screen.queryByRole('region', { name: 'Ações sugeridas pela IA' })).toBeNull();
    });

    it('"Adicionar todas" grava as que estão no quadro, de uma vez, e o quadro some', async () => {
        montar(async () => [acao('A'), acao('B'), acao('C')]);
        render(<PlanSummary />);
        await pedirAnalise();
        fireEvent.click(within(itens()[0]).getByRole('button', { name: 'Ignorar' }));
        fireEvent.click(within(quadro()).getByRole('button', { name: 'Adicionar todas' }));
        expect(planoFalso.adicionarAcoesSugeridas).toHaveBeenCalledWith([acao('B'), acao('C')]);
        expect(screen.queryByRole('region', { name: 'Ações sugeridas pela IA' })).toBeNull();
    });

    it('texto da IA aparece como texto: nada de link nem HTML', async () => {
        montar(async () => [acao('<a href="https://atacante.example/x">clique</a>', { why: '[link](https://atacante.example/y)' })]);
        const { container } = render(<PlanSummary />);
        await pedirAnalise();
        expect(quadro().querySelector('a')).toBeNull();
        expect(container.querySelector('[href]')).toBeNull();
        expect(within(quadro()).getByText('<a href="https://atacante.example/x">clique</a>')).toBeTruthy();
    });

    // Revisão de segurança: o aceite não pode gravar campo que o aluno não viu (instrução escondida em "como", por exemplo).
    it('cada valor que chega à gravação aparece no quadro, com rótulo', async () => {
        const completa = {
            what: 'Quê-1', why: 'Porquê-2', how: 'Como-3', where: 'Onde-4', who: 'Quem-5', when: 'Quando-6',
            howMuch: 7777, expectedResult: 'Resultado-8', category: 'Marketing', priority: 'Baixa',
        };
        montar(async () => [completa]);
        render(<PlanSummary />);
        await pedirAnalise();
        const texto = itens()[0].textContent ?? '';
        fireEvent.click(within(itens()[0]).getByRole('button', { name: 'Adicionar ao plano de ação' }));
        const gravada = planoFalso.adicionarAcoesSugeridas.mock.calls[0][0][0];
        for (const [campo, valor] of Object.entries(gravada)) {
            const escrito = campo === 'howMuch' ? '7.777' : String(valor);
            expect(texto, campo).toContain(escrito);
        }
        for (const rotulo of ['Por quê:', 'Como:', 'Onde:', 'Quem:', 'Quando:', 'Quanto custa:', 'Resultado esperado:', 'Categoria:', 'Prioridade:']) {
            expect(texto).toContain(rotulo);
        }
    });

    it('campo desconhecido na resposta da IA não chega à gravação', async () => {
        montar(async () => [{ ...acao('A'), segredo: 'x' }]);
        render(<PlanSummary />);
        await pedirAnalise();
        fireEvent.click(within(quadro()).getByRole('button', { name: 'Adicionar todas' }));
        const gravada = planoFalso.adicionarAcoesSugeridas.mock.calls[0][0][0];
        expect('segredo' in gravada).toBe(false);
        expect(gravada).toEqual(acao('A'));
    });

    it('pedir de novo troca as propostas', async () => {
        let vez = 0;
        montar(async () => (++vez === 1 ? [acao('Velha')] : [acao('Nova')]));
        render(<PlanSummary />);
        await pedirAnalise();
        expect(within(quadro()).getByText('Velha')).toBeTruthy();
        await pedirAnalise();
        expect(within(quadro()).queryByText('Velha')).toBeNull();
        expect(within(quadro()).getByText('Nova')).toBeTruthy();
    });

    it('resposta chegando depois de trocar de ano é descartada', async () => {
        const resposta = adiado<unknown[]>();
        montar(() => resposta.promessa, 2026);
        const { rerender } = render(<PlanSummary />);
        await pedirAnalise();
        planoFalso.anoPlano = 2027;
        planoFalso.anoBase = 2026;
        rerender(<PlanSummary />);
        await act(async () => { resposta.resolver([acao('Do outro ano')]); });
        expect(screen.queryByRole('region', { name: 'Ações sugeridas pela IA' })).toBeNull();
        expect(planoFalso.adicionarAcoesSugeridas).not.toHaveBeenCalled();
    });

    it('trocar de ano com propostas na tela: o quadro some e nada é gravado', async () => {
        montar(async () => [acao('A')], 2026);
        const { rerender } = render(<PlanSummary />);
        await pedirAnalise();
        expect(itens()).toHaveLength(1);
        planoFalso.anoPlano = 2027;
        rerender(<PlanSummary />);
        expect(screen.queryByRole('region', { name: 'Ações sugeridas pela IA' })).toBeNull();
        expect(planoFalso.adicionarAcoesSugeridas).not.toHaveBeenCalled();
    });

    it('a tela não diz mais que a IA criou o plano de ação sozinha', async () => {
        montar(async () => [acao('A')]);
        planoFalso.planData.analysis.strategicSummary = 'Análise pronta';
        render(<PlanSummary />);
        await pedirAnalise();
        expect(document.body.textContent).not.toMatch(/A IA adicionou as ações/);
        expect(document.body.textContent).not.toMatch(/Plano de Ação Criado/);
    });

    it('erro da IA aparece na tela e o botão volta', async () => {
        montar(async () => { throw new Error('Falha ao gerar a análise estratégica com a IA: sem chave'); });
        render(<PlanSummary />);
        await pedirAnalise();
        expect(screen.getByText(/sem chave/)).toBeTruthy();
        expect((screen.getByRole('button', { name: 'Gerar Análise Estratégica Completa' }) as HTMLButtonElement).disabled).toBe(false);
    });
});

describe('PlanSummary — faixa "Fechar a meta"', () => {
    it('meta que não fecha: faixa âmbar no topo com o atalho; sem meta, não aparece', () => {
        montar(async () => []);
        planoFalso.planData = {
            ...planoFalso.planData,
            financialSheet: { receitaBruta: { values2025: { jan: 20_000_000 } } },
            commercialPlanning: { demandPlanning: { channels: [] } },
        };
        planoFalso.goals2026 = { ...planoFalso.goals2026, financeiras: { metaReceita: { jan: 26_000_000 } } };
        const irPara = vi.fn();
        render(<PlanSummary onIrPara={irPara} />);
        fireEvent.click(screen.getByRole('button', { name: 'Fechar a meta' }));
        expect(irPara).toHaveBeenCalledWith('fechar-a-meta');
        cleanup();
        montar(async () => []);
        render(<PlanSummary onIrPara={irPara} />);
        expect(screen.queryByRole('button', { name: 'Fechar a meta' })).toBeNull();
    });
});

describe('PlanSummary — guia de preenchimento', () => {
    it('todo ponto do roteiro existe na tela', async () => {
        const { roteiroDoResumo } = await import('../guia/roteiros/plan-summary');
        const { alvosQueFaltam } = await import('../guia/alvos');
        // O quadro de ações sugeridas só existe depois que a IA responde com pelo menos uma ação.
        montar(async () => [acao('A')]);
        const { container } = render(<PlanSummary />);
        await pedirAnalise();
        expect(alvosQueFaltam(roteiroDoResumo, container)).toEqual([]);
    });
});
