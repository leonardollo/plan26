import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

const { planoFalso, iaFalsa } = vi.hoisted(() => ({ planoFalso: {} as any, iaFalsa: { configurada: true, sugerirCanvas: null as any } }));
vi.mock('../hooks/usePlanData', () => ({ usePlan: () => planoFalso }));
vi.mock('../services/geminiService', () => ({
    iaConfigurada: () => iaFalsa.configurada,
    sugerirCanvas: (...a: unknown[]) => iaFalsa.sugerirCanvas(...a),
}));

import CanvasDoNegocio from './CanvasDoNegocio';

const montar = (canvas?: Record<string, string>) => {
    for (const k of Object.keys(planoFalso)) delete planoFalso[k];
    Object.assign(planoFalso, {
        anoPlano: 2027, anoBase: 2026,
        updateCanvas: vi.fn(),
        planData: {
            companyProfile: { paraQuemVende: 'Noivas da serra' },
            marketAnalysis: { marketCompetition: { seuDiferencial: '' }, canvas },
            commercialPlanning: { demandPlanning: { channels: [] } },
            productPortfolio: [],
            financialSheet: {},
        },
    });
};

beforeEach(() => {
    iaFalsa.configurada = true;
    iaFalsa.sugerirCanvas = vi.fn();
});
afterEach(cleanup);

describe('CanvasDoNegocio', () => {
    it('os nove blocos, cada um com a pergunta-guia; abrir a tela não grava nada', () => {
        montar();
        render(<CanvasDoNegocio />);
        for (const titulo of ['Parceiros principais', 'Atividades principais', 'Recursos principais', 'Proposta de valor',
            'Relacionamento com o cliente', 'Canais', 'Segmentos de clientes', 'Estrutura de custos', 'Fontes de receita']) {
            expect(screen.getByLabelText(titulo)).toBeTruthy();
        }
        expect(screen.getByText('Por que o cliente compra de você e não do concorrente?')).toBeTruthy();
        expect(planoFalso.updateCanvas).not.toHaveBeenCalled();
    });

    it('escrever num bloco grava só ele', () => {
        montar();
        render(<CanvasDoNegocio />);
        fireEvent.change(screen.getByLabelText('Canais'), { target: { value: 'Loja e Instagram' } });
        expect(planoFalso.updateCanvas).toHaveBeenCalledWith({ canais: 'Loja e Instagram' });
    });

    it('o campo mostra o texto como foi digitado (o espaço no fim não some no meio da digitação)', () => {
        montar({ canais: 'Loja ' });
        render(<CanvasDoNegocio />);
        expect((screen.getByLabelText('Canais') as HTMLTextAreaElement).value).toBe('Loja ');
    });

    it('sugestão do que já foi informado: mostra a origem e só grava no "Usar"', () => {
        montar();
        render(<CanvasDoNegocio />);
        const sugestao = screen.getByRole('note', { name: 'Sugestão para Segmentos de clientes' });
        expect(sugestao.textContent).toContain('Noivas da serra');
        expect(sugestao.textContent).toContain('veio de Configurações › Para quem vende');
        expect(planoFalso.updateCanvas).not.toHaveBeenCalled();
        fireEvent.click(within(sugestao).getByRole('button', { name: 'Usar' }));
        expect(planoFalso.updateCanvas).toHaveBeenCalledWith({ segmentosDeClientes: 'Noivas da serra' });
    });

    it('sem chave de IA: mensagem com atalho para Configurações, e o resto funciona', () => {
        montar();
        iaFalsa.configurada = false;
        const irPara = vi.fn();
        render(<CanvasDoNegocio onIrPara={irPara} />);
        fireEvent.click(screen.getByRole('button', { name: 'Pedir ajuda à IA para completar' }));
        expect(iaFalsa.sugerirCanvas).not.toHaveBeenCalled();
        fireEvent.click(screen.getByRole('button', { name: 'Ir para Configurações' }));
        expect(irPara).toHaveBeenCalledWith('settings');
    });

    it('IA: cada proposta ao lado do valor de hoje; "Usar" grava só aquele bloco; "Usar todas" nunca apaga o que a IA não devolveu', async () => {
        montar({ canais: 'Loja', propostaDeValor: 'Atual' });
        iaFalsa.sugerirCanvas.mockResolvedValue({ propostaDeValor: 'Bolo da avó', relacionamento: 'WhatsApp', fontesDeReceita: 'Bolos' });
        render(<CanvasDoNegocio />);
        fireEvent.click(screen.getByRole('button', { name: 'Pedir ajuda à IA para completar' }));
        const quadro = await screen.findByRole('region', { name: 'Propostas da IA para o canvas' });
        const proposta = within(quadro).getByRole('listitem', { name: 'Proposta de valor' });
        expect(proposta.textContent).toContain('Hoje: Atual');
        expect(proposta.textContent).toContain('Proposta da IA: Bolo da avó');
        expect(within(quadro).getByRole('listitem', { name: 'Relacionamento com o cliente' }).textContent).toContain('Hoje: vazio');
        expect(planoFalso.updateCanvas).not.toHaveBeenCalled();

        fireEvent.click(within(proposta).getByRole('button', { name: 'Usar esta' }));
        expect(planoFalso.updateCanvas).toHaveBeenLastCalledWith({ propostaDeValor: 'Bolo da avó' });

        fireEvent.click(within(within(quadro).getByRole('listitem', { name: 'Fontes de receita' })).getByRole('button', { name: 'Ignorar' }));
        fireEvent.click(within(quadro).getByRole('button', { name: 'Usar todas' }));
        // Só o que sobrou na tela (relacionamento): canais e o que foi ignorado ficam como estão.
        expect(planoFalso.updateCanvas).toHaveBeenLastCalledWith({ relacionamento: 'WhatsApp' });
        await waitFor(() => expect(screen.queryByRole('region', { name: 'Propostas da IA para o canvas' })).toBeNull());
    });

    it('IA devolve nada aproveitável: avisa, sem quadro', async () => {
        montar();
        iaFalsa.sugerirCanvas.mockResolvedValue({});
        render(<CanvasDoNegocio />);
        fireEvent.click(screen.getByRole('button', { name: 'Pedir ajuda à IA para completar' }));
        expect(await screen.findByRole('alert')).toBeTruthy();
        expect(screen.queryByRole('region', { name: 'Propostas da IA para o canvas' })).toBeNull();
    });
});
