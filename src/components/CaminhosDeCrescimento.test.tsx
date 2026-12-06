import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';

const { planoFalso, iaFalsa } = vi.hoisted(() => ({ planoFalso: {} as any, iaFalsa: { configurada: true, sugerir: null as any } }));
vi.mock('../hooks/usePlanData', () => ({ usePlan: () => planoFalso }));
vi.mock('../services/geminiService', () => ({
    iaConfigurada: () => iaFalsa.configurada,
    sugerirCaminhosDeCrescimento: (...a: unknown[]) => iaFalsa.sugerir(...a),
}));

import CaminhosDeCrescimento from './CaminhosDeCrescimento';

const mes = (v: number) => Object.fromEntries(['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'].map(m => [m, v]));
const acao = (what: string) => ({ what, why: '', who: '', when: '', where: '', how: '', howMuch: null, category: 'Comercial', priority: 'Alta', expectedResult: '' });
const caminho = (nome: string, acoes = [acao(`Ação de ${nome}`)]) =>
    ({ nome, tipo: 'novo mercado', porQue: `Por que ${nome}`, oQuePrecisa: 'Gente', risco: 'Caixa', acoes });

const montar = (guardados?: unknown[]) => {
    for (const k of Object.keys(planoFalso)) delete planoFalso[k];
    Object.assign(planoFalso, {
        anoPlano: 2027, anoBase: 2026,
        adicionarAcoesSugeridas: vi.fn(),
        guardarCaminhoDeCrescimento: vi.fn(),
        removerCaminhoDeCrescimento: vi.fn(),
        goals2026: { financeiras: { metaReceita: mes(125000) } },
        summary2025: { receitaBrutaTotal: 1000000 },
        planData: { companyProfile: {}, marketAnalysis: {}, analysis: { caminhosDeCrescimento: guardados } },
    });
};

beforeEach(() => {
    iaFalsa.configurada = true;
    iaFalsa.sugerir = vi.fn();
});
afterEach(cleanup);

describe('CaminhosDeCrescimento', () => {
    it('sem chave de IA: mensagem com atalho para Configurações; nada é pedido', () => {
        montar();
        iaFalsa.configurada = false;
        const irPara = vi.fn();
        render(<CaminhosDeCrescimento onIrPara={irPara} />);
        fireEvent.click(screen.getByRole('button', { name: 'Sugerir caminhos de crescimento' }));
        expect(iaFalsa.sugerir).not.toHaveBeenCalled();
        fireEvent.click(screen.getByRole('button', { name: 'Ir para Configurações' }));
        expect(irPara).toHaveBeenCalledWith('settings');
    });

    it('pede com a meta (soma dos meses) e a receita do ano base; mostra os caminhos sem gravar nada', async () => {
        montar();
        iaFalsa.sugerir.mockResolvedValue([caminho('Noivas'), caminho('Cafés')]);
        render(<CaminhosDeCrescimento />);
        fireEvent.click(screen.getByRole('button', { name: 'Sugerir caminhos de crescimento' }));
        const cartoes = await screen.findAllByRole('article');
        expect(cartoes).toHaveLength(2);
        expect(iaFalsa.sugerir.mock.calls[0][1]).toEqual({ metaReceita: 1500000, receitaBase: 1000000 });
        expect(cartoes[0].textContent).toContain('Noivas');
        expect(cartoes[0].textContent).toContain('Por que Noivas');
        expect(planoFalso.adicionarAcoesSugeridas).not.toHaveBeenCalled();
        expect(planoFalso.guardarCaminhoDeCrescimento).not.toHaveBeenCalled();
    });

    it('cada ação: "Adicionar ao plano de ação" grava só ela; "Ignorar" some com ela', async () => {
        montar();
        iaFalsa.sugerir.mockResolvedValue([caminho('Noivas', [acao('Ligar'), acao('Visitar')])]);
        render(<CaminhosDeCrescimento />);
        fireEvent.click(screen.getByRole('button', { name: 'Sugerir caminhos de crescimento' }));
        const [cartao] = await screen.findAllByRole('article');
        fireEvent.click(within(cartao).getAllByRole('button', { name: 'Adicionar ao plano de ação' })[0]);
        expect(planoFalso.adicionarAcoesSugeridas).toHaveBeenCalledTimes(1);
        expect(planoFalso.adicionarAcoesSugeridas.mock.calls[0][0]).toEqual([acao('Ligar')]);
        fireEvent.click(within(cartao).getByRole('button', { name: 'Ignorar' }));
        expect(within(cartao).queryByText('Visitar')).toBeNull();
        expect(planoFalso.adicionarAcoesSugeridas).toHaveBeenCalledTimes(1);
    });

    it('"Guardar este caminho" grava o texto, sem as ações; guardado aparece na lista e pode sair', async () => {
        montar([{ nome: 'Antigo', tipo: 'novo mercado', porQue: '', oQuePrecisa: '', risco: '', guardadoEm: 'x' }]);
        iaFalsa.sugerir.mockResolvedValue([caminho('Noivas')]);
        render(<CaminhosDeCrescimento />);
        const guardados = screen.getByRole('region', { name: 'Caminhos guardados no plano' });
        expect(guardados.textContent).toContain('Antigo');
        fireEvent.click(within(guardados).getByRole('button', { name: 'Tirar do plano' }));
        expect(planoFalso.removerCaminhoDeCrescimento).toHaveBeenCalledWith(expect.objectContaining({ nome: 'Antigo', tipo: 'novo mercado' }));

        fireEvent.click(screen.getByRole('button', { name: 'Sugerir caminhos de crescimento' }));
        const [cartao] = await screen.findAllByRole('article');
        fireEvent.click(within(cartao).getByRole('button', { name: 'Guardar este caminho' }));
        const gravado = planoFalso.guardarCaminhoDeCrescimento.mock.calls[0][0];
        expect(gravado).toEqual({ nome: 'Noivas', tipo: 'novo mercado', porQue: 'Por que Noivas', oQuePrecisa: 'Gente', risco: 'Caixa' });
    });

    it('caminho já guardado: o botão vira "Já guardado"; com 6 guardados, não guarda mais', async () => {
        const seis = Array.from({ length: 6 }, (_, i) => ({ nome: i === 0 ? 'Noivas' : `G${i}`, tipo: 'novo mercado', porQue: '', oQuePrecisa: '', risco: '', guardadoEm: 'x' }));
        montar(seis);
        iaFalsa.sugerir.mockResolvedValue([caminho('Noivas'), caminho('Outro')]);
        render(<CaminhosDeCrescimento />);
        fireEvent.click(screen.getByRole('button', { name: 'Sugerir caminhos de crescimento' }));
        const cartoes = await screen.findAllByRole('article');
        expect((within(cartoes[0]).getByRole('button', { name: 'Já guardado' }) as HTMLButtonElement).disabled).toBe(true);
        expect((within(cartoes[1]).getByRole('button', { name: 'Guardar este caminho' }) as HTMLButtonElement).disabled).toBe(true);
        expect(cartoes[1].textContent).toMatch(/já tem 6 caminhos guardados/);
    });
});
