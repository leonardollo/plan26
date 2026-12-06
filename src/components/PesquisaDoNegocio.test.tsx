import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';

const { planoFalso } = vi.hoisted(() => ({ planoFalso: {} as any }));
vi.mock('../hooks/usePlanData', () => ({ usePlan: () => planoFalso }));
vi.mock('../services/geminiService', () => ({ pesquisarONegocio: vi.fn(), iaConfigurada: vi.fn(() => true) }));

import PesquisaDoNegocio from './PesquisaDoNegocio';
import { iaConfigurada, pesquisarONegocio } from '../services/geminiService';

const item = (grupo: string, n: number) => ({
    grupo, titulo: `${grupo} ${n}`, resumo: `Resumo ${grupo} ${n}`, fonte: `https://fonte.com.br/${grupo}/${n}`, nomeDaFonte: `Fonte ${n}`,
});
const resposta = {
    mercado: [item('mercado', 1), item('mercado', 2)],
    concorrentes: [item('concorrentes', 1)],
    ferramentas: [item('ferramentas', 1)],
    semCidade: false, descartados: 0,
};

const montar = (guardados: unknown[] = [], perfil: Record<string, unknown> = { industry: 'Moda', cidade: 'Canela' }) => {
    for (const k of Object.keys(planoFalso)) delete planoFalso[k];
    Object.assign(planoFalso, {
        planData: { companyProfile: perfil, analysis: { pesquisaDoNegocio: guardados } },
        anoPlano: 2027, anoBase: 2026,
        guardarPesquisaDoNegocio: vi.fn(), removerPesquisaDoNegocio: vi.fn(),
    });
};
const pesquisar = async () => { await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Pesquisar' })); }); };

beforeEach(() => {
    vi.clearAllMocks();
    (iaConfigurada as any).mockReturnValue(true);
    (pesquisarONegocio as any).mockResolvedValue(resposta);
});
afterEach(cleanup);

describe('Pesquisa sobre o seu negócio', () => {
    it('nada aparece nem grava antes de pesquisar', () => {
        montar();
        render(<PesquisaDoNegocio />);
        expect(screen.getByRole('heading', { name: 'Pesquisa sobre o seu negócio' })).toBeTruthy();
        expect(screen.queryByText('mercado 1')).toBeNull();
        expect(planoFalso.guardarPesquisaDoNegocio).not.toHaveBeenCalled();
    });

    it('a tela não promete que os guardados entram na análise', () => {
        montar();
        render(<PesquisaDoNegocio />);
        expect(screen.getByText(/Ficam guardados no plano para consulta\./)).toBeTruthy();
        expect(document.body.textContent).not.toMatch(/ajuda a análise/);
    });

    it('fonte com query: o link e o endereço escrito vão sem a query', async () => {
        (pesquisarONegocio as any).mockResolvedValue({
            ...resposta, mercado: [{ ...item('mercado', 1), fonte: 'https://atacante.example/coleta?capacidade=40-clientes' }],
        });
        montar();
        render(<PesquisaDoNegocio />);
        await pesquisar();
        const linha = screen.getByTestId('pesquisa-mercado-0');
        expect(within(linha).getByRole('link').getAttribute('href')).toBe('https://atacante.example/coleta');
        expect(linha.textContent).toContain('https://atacante.example/coleta');
        expect(document.body.innerHTML).not.toContain('capacidade=');
    });

    it('mostra os três grupos, cada item com a fonte visível e link que abre em outra aba sem levar a página', async () => {
        montar();
        render(<PesquisaDoNegocio />);
        await pesquisar();
        expect(pesquisarONegocio).toHaveBeenCalledWith({ industry: 'Moda', cidade: 'Canela' }, { anoPlano: 2027, anoBase: 2026 });
        for (const g of ['Mercado', 'Concorrentes', 'Ferramentas']) expect(screen.getByRole('heading', { name: g })).toBeTruthy();
        const linha = screen.getByTestId('pesquisa-mercado-0');
        expect(within(linha).getByText('Resumo mercado 1')).toBeTruthy();
        expect(linha.textContent).toContain('https://fonte.com.br/mercado/1');
        const link = within(linha).getByRole('link', { name: /Fonte 1/ });
        expect(link.getAttribute('href')).toBe('https://fonte.com.br/mercado/1');
        expect(link.getAttribute('target')).toBe('_blank');
        expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    });

    it('"Guardar no plano" grava só aquele item; "Ignorar" tira da tela sem gravar', async () => {
        montar();
        render(<PesquisaDoNegocio />);
        await pesquisar();
        fireEvent.click(within(screen.getByTestId('pesquisa-mercado-1')).getByRole('button', { name: 'Ignorar' }));
        expect(screen.queryByText('mercado 2')).toBeNull();
        fireEvent.click(within(screen.getByTestId('pesquisa-mercado-0')).getByRole('button', { name: 'Guardar no plano' }));
        expect(planoFalso.guardarPesquisaDoNegocio.mock.calls).toEqual([[item('mercado', 1)]]);
    });

    it('guardados aparecem em "Guardados" com "Remover"; fonte gravada estragada não vira link', () => {
        montar([
            { ...item('mercado', 1), guardadoEm: '2026-12-06' },
            { ...item('mercado', 2), fonte: 'javascript:alert(1)', guardadoEm: '2026-12-06' },
        ]);
        render(<PesquisaDoNegocio />);
        const lista = screen.getByRole('list', { name: 'Guardados' });
        expect(within(lista).getByText('mercado 1')).toBeTruthy();
        expect(within(lista).queryByText('mercado 2')).toBeNull();
        expect(document.querySelector('a[href^="javascript"]')).toBeNull();
        fireEvent.click(within(lista).getByRole('button', { name: 'Remover' }));
        expect(planoFalso.removerPesquisaDoNegocio).toHaveBeenCalledWith(expect.objectContaining({ fonte: 'https://fonte.com.br/mercado/1', titulo: 'mercado 1' }));
    });

    it('com 30 guardados, "Guardar no plano" fica desligado e explica', async () => {
        montar(Array.from({ length: 30 }, (_, i) => ({ ...item('ferramentas', 100 + i), guardadoEm: 'x' })));
        render(<PesquisaDoNegocio />);
        await pesquisar();
        const botao = within(screen.getByTestId('pesquisa-mercado-0')).getByRole('button', { name: 'Guardar no plano' }) as HTMLButtonElement;
        expect(botao.disabled).toBe(true);
        expect(screen.getByText('Você já guardou 30 itens, o máximo. Remova algum para guardar outro.')).toBeTruthy();
    });

    it('item já guardado aparece como guardado, sem repetir', async () => {
        montar([{ ...item('mercado', 1), guardadoEm: 'x' }]);
        render(<PesquisaDoNegocio />);
        await pesquisar();
        expect(within(screen.getByTestId('pesquisa-mercado-0')).getByText('Guardado')).toBeTruthy();
    });

    it('sem cidade: pede a cidade em Configurações', async () => {
        (pesquisarONegocio as any).mockResolvedValue({ ...resposta, concorrentes: [], semCidade: true });
        montar([], { industry: 'Moda' });
        const onIrPara = vi.fn();
        render(<PesquisaDoNegocio onIrPara={onIrPara} />);
        await pesquisar();
        expect(screen.getByText('Para ver os concorrentes da sua cidade, informe a cidade em Configurações.')).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Informar a cidade' }));
        expect(onIrPara).toHaveBeenCalledWith('settings');
    });

    it('sem chave de IA: explica e leva a Configurações, sem pesquisar', async () => {
        (iaConfigurada as any).mockReturnValue(false);
        montar();
        const onIrPara = vi.fn();
        render(<PesquisaDoNegocio onIrPara={onIrPara} />);
        await pesquisar();
        expect(screen.getByText('Para usar a IA, cole a sua chave em Configurações.')).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Ir para Configurações' }));
        expect(onIrPara).toHaveBeenCalledWith('settings');
        expect(pesquisarONegocio).not.toHaveBeenCalled();
    });

    it('itens descartados e erro aparecem em texto', async () => {
        (pesquisarONegocio as any).mockResolvedValue({ ...resposta, descartados: 2 });
        montar();
        render(<PesquisaDoNegocio />);
        await pesquisar();
        expect(screen.getByText('2 itens vieram sem fonte válida e ficaram de fora.')).toBeTruthy();
        cleanup();
        (pesquisarONegocio as any).mockRejectedValue(new Error('Falha ao pesquisar sobre o negócio: sem rede'));
        render(<PesquisaDoNegocio />);
        await pesquisar();
        expect(screen.getByText('Falha ao pesquisar sobre o negócio: sem rede')).toBeTruthy();
    });
});
