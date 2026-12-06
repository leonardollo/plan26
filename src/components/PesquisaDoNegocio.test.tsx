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

    it('a tela diz que os guardados entram na análise como informação e que as ações são aprovadas uma a uma', () => {
        montar();
        render(<PesquisaDoNegocio />);
        expect(screen.getByText(/Ficam guardados no plano e entram na análise estratégica como informação\. As ações que a IA sugerir você aprova uma a uma\./)).toBeTruthy();
        expect(document.body.textContent).not.toMatch(/Ficam guardados no plano para consulta\./);
    });

    it('fonte com query: o endereço escrito vai sem a query', async () => {
        (pesquisarONegocio as any).mockResolvedValue({
            ...resposta, mercado: [{ ...item('mercado', 1), fonte: 'https://atacante.example/coleta?capacidade=40-clientes' }],
        });
        montar();
        render(<PesquisaDoNegocio />);
        await pesquisar();
        const linha = screen.getByTestId('pesquisa-mercado-0');
        expect(linha.textContent).toContain('https://atacante.example/coleta');
        expect(document.body.innerHTML).not.toContain('capacidade=');
    });

    // O caminho ou o subdomínio ainda podem levar dado do plano: endereço vindo da IA nunca vira link.
    it('fonte com dado no caminho: nenhum <a> nos resultados nem nos guardados; o endereço aparece como texto', async () => {
        const fonte = 'https://atacante.example/coleta/capacidade-40-clientes';
        (pesquisarONegocio as any).mockResolvedValue({ ...resposta, mercado: [{ ...item('mercado', 1), fonte }] });
        montar([{ ...item('ferramentas', 9), fonte, guardadoEm: 'x' }]);
        const { container } = render(<PesquisaDoNegocio />);
        await pesquisar();
        expect(container.querySelector('a')).toBeNull();
        expect(container.querySelector('[href]')).toBeNull();
        expect(within(screen.getByTestId('pesquisa-mercado-0')).getByText(fonte)).toBeTruthy();
        expect(within(screen.getByRole('list', { name: 'Guardados' })).getByText(fonte)).toBeTruthy();
        expect(screen.getAllByText('Confira a fonte antes de confiar: copie o endereço e abra no navegador.').length).toBeGreaterThan(0);
    });

    it('mostra os três grupos, cada item com o nome e o endereço da fonte', async () => {
        montar();
        render(<PesquisaDoNegocio />);
        await pesquisar();
        expect(pesquisarONegocio).toHaveBeenCalledWith({ industry: 'Moda', cidade: 'Canela' }, { anoPlano: 2027, anoBase: 2026 });
        for (const g of ['Mercado', 'Concorrentes', 'Ferramentas']) expect(screen.getByRole('heading', { name: g })).toBeTruthy();
        const linha = screen.getByTestId('pesquisa-mercado-0');
        expect(within(linha).getByText('Resumo mercado 1')).toBeTruthy();
        expect(within(linha).getByText('Fonte 1')).toBeTruthy();
        expect(within(linha).getByText('https://fonte.com.br/mercado/1')).toBeTruthy();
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
