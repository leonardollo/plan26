import React, { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import ImpostoPorProdutoCard from './ImpostoPorProdutoCard';
import type { ImpostoPorProduto } from '../../types';

afterEach(cleanup);

const linha = (parte: Partial<ImpostoPorProduto>): ImpostoPorProduto =>
    ({ id: parte.id ?? 'a', nome: '', receita: null, parteTributada: null, anexo: '', aliquota: null, ...parte });

const Caixa: React.FC<{ inicio?: ImpostoPorProduto[]; ehSimples?: boolean; onUsar?: (p: number) => void; aliquotaAtual?: number; produtos?: any[] }> =
    ({ inicio = [], ehSimples = true, onUsar = () => {}, aliquotaAtual = 0, produtos = [] }) => {
        const [linhas, setLinhas] = useState(inicio);
        return (
            <ImpostoPorProdutoCard linhas={linhas} ehSimples={ehSimples} faturamento12Meses={null} produtosDaColeta={produtos}
                aliquotaAtual={aliquotaAtual} onChange={setLinhas} onUsar={onUsar} />
        );
    };

const digitar = (rotulo: string, valor: string) => {
    const campo = screen.getByLabelText(rotulo);
    fireEvent.focus(campo);
    fireEvent.change(campo, { target: { value: valor } });
    fireEvent.blur(campo);
};

describe('ImpostoPorProdutoCard', () => {
    it('Simples com dois anexos: mostra a conta de cada linha, a média e grava ao clicar em Usar', () => {
        const onUsar = vi.fn();
        render(<Caixa onUsar={onUsar} inicio={[
            linha({ id: 'a', nome: 'Loja', receita: 800000, anexo: 'I' }),
            linha({ id: 'b', nome: 'Manutenção', receita: 400000, anexo: 'III' }),
        ]} />);
        expect(screen.getByTestId('resultado-por-produto-1').textContent).toContain('8,83% (tabela do anexo)');
        expect(screen.getByTestId('resultado-por-produto-2').textContent).toContain('13,03% (tabela do anexo)');
        expect(screen.getByTestId('media-por-produto').textContent).toContain('Média: 10,23% sobre a venda');
        fireEvent.click(screen.getByRole('button', { name: 'Usar 10%' }));
        expect(onUsar).toHaveBeenCalledWith(10);
    });

    it('acrescentar linha, preencher receita, parte que paga e imposto: a média aparece', () => {
        render(<Caixa ehSimples={false} />);
        expect(screen.queryByTestId('media-por-produto')).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Acrescentar produto ou serviço' }));
        expect(screen.queryByLabelText('Anexo do Simples')).toBeNull();
        expect(screen.getByTestId('resultado-por-produto-1').textContent).toBe('Falta o imposto (%) desta linha.');
        digitar('Receita do ano (R$), linha 1', '1000000');
        digitar('Quanto dessa receita paga imposto (%), linha 1', '60');
        digitar('Imposto (%), linha 1', '10');
        expect(screen.getByTestId('media-por-produto').textContent).toContain('Média: 6,00% sobre a venda');
        expect(screen.getByRole('button', { name: 'Usar 6%' })).toBeTruthy();
    });

    it('linha incompleta: sem média e o botão fica apagado', () => {
        render(<Caixa inicio={[linha({ receita: 1000 })]} />);
        expect(screen.getByTestId('resultado-por-produto-1').textContent).toBe('Escolha o anexo ou digite o imposto (%).');
        expect((screen.getByRole('button', { name: 'Usar a média' }) as HTMLButtonElement).disabled).toBe(true);
    });

    it('apagar pede confirmação: "Não" mantém, "Sim, apagar" tira a linha', () => {
        render(<Caixa inicio={[linha({ id: 'a', nome: 'Loja', receita: 10, aliquota: 5 })]} />);
        fireEvent.click(screen.getByRole('button', { name: 'Apagar a linha 1: Loja' }));
        fireEvent.click(screen.getByRole('button', { name: 'Não' }));
        expect(screen.getByTestId('linha-por-produto-1')).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Apagar a linha 1: Loja' }));
        fireEvent.click(screen.getByRole('button', { name: 'Sim, apagar' }));
        expect(screen.queryByTestId('linha-por-produto-1')).toBeNull();
    });

    it('traz da Coleta só os produtos que ainda não estão na lista, com a receita', () => {
        render(<Caixa inicio={[linha({ id: 'a', nome: 'loja ' })]} produtos={[
            { id: '1', name: 'Loja', revenue2025: 500 }, { id: '2', name: 'Curso', revenue2025: 300 }, { id: '3', name: ' ', revenue2025: 9 },
        ]} />);
        fireEvent.click(screen.getByRole('button', { name: 'Trazer 1 produto da Coleta de Dados' }));
        const nova = screen.getByTestId('linha-por-produto-2');
        expect((within(nova).getByLabelText('Produto ou serviço') as HTMLInputElement).value).toBe('Curso');
        expect(screen.queryByTestId('linha-por-produto-3')).toBeNull();
        expect(screen.queryByRole('button', { name: /Trazer \d/ })).toBeNull();
    });

    it('passar pelo campo com Tab, sem digitar, não apaga o zero (linha isenta continua isenta)', () => {
        render(<Caixa ehSimples={false} inicio={[linha({ receita: 100, parteTributada: 0, aliquota: 0 })]} />);
        for (const rotulo of ['Quanto dessa receita paga imposto (%), linha 1', 'Imposto (%), linha 1', 'Receita do ano (R$), linha 1']) {
            const campo = screen.getByLabelText(rotulo);
            fireEvent.focus(campo);
            fireEvent.blur(campo);
        }
        expect(screen.getByTestId('resultado-por-produto-1').textContent).toBe('Não paga imposto: entra na média como 0%.');
    });

    it('média igual à do plano: avisa em vez de oferecer gravar de novo; média 0 não pode ser usada', () => {
        const { unmount } = render(<Caixa aliquotaAtual={6} ehSimples={false} inicio={[linha({ receita: 100, aliquota: 6 })]} />);
        expect((screen.getByRole('button', { name: 'O plano já usa 6%' }) as HTMLButtonElement).disabled).toBe(true);
        unmount();
        render(<Caixa ehSimples={false} inicio={[linha({ receita: 100, parteTributada: 0 })]} />);
        expect(screen.getByTestId('resultado-por-produto-1').textContent).toBe('Não paga imposto: entra na média como 0%.');
        expect((screen.getByRole('button', { name: 'Usar a média' }) as HTMLButtonElement).disabled).toBe(true);
    });
});
