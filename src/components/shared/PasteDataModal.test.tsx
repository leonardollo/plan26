import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import PasteDataModal from './PasteDataModal';
import type { FinancialSheetData } from '../../types';

const LINHAS = [
    'receitaBruta', 'impostosSobreFaturamento', 'folhaPagamento', 'aluguel', 'despesasOperacionais',
    'marketingFixo', 'administrativo', 'cmv', 'comissoes', 'fretes',
];
const folha = (preenchidas: Record<string, number> = {}) => ({
    ...Object.fromEntries(LINHAS.map(l => [l, { values2025: l in preenchidas ? { jan: preenchidas[l] } : {} }])),
    customCustosFixos: [],
    customCustosVariaveis: [],
}) as unknown as FinancialSheetData;

const linha = (rotulo: string, valor: string) => [rotulo, ...Array(12).fill(valor)].join('\t');
const PLANILHA = [
    linha('Faturamento Bruto', '100'),
    linha('Aluguel', '10'),
    linha('% CMV sobre Vendas', '50%'),
    linha('Embalagens', '5'),
].join('\n');

function abrir(onImport = vi.fn(), onClose = vi.fn(), folhaAtual = folha()) {
    render(<PasteDataModal isOpen onClose={onClose} onImport={onImport} folhaAtual={folhaAtual} anoBase={2026} />);
    return { onImport, onClose };
}

const colar = (texto: string) => {
    fireEvent.change(screen.getByLabelText('Dados copiados da planilha'), { target: { value: texto } });
    fireEvent.click(screen.getByRole('button', { name: 'Ver o que vai entrar' }));
};

afterEach(cleanup);

describe('PasteDataModal — prévia antes de gravar', () => {
    it('colar não grava: mostra o que entra, o que o sistema não conhece e o que não veio', () => {
        const { onImport } = abrir();
        colar(PLANILHA);
        expect(onImport).not.toHaveBeenCalled();
        expect(screen.getByText('Vai entrar (2)')).toBeTruthy();
        expect(screen.getByText('O sistema não conhece (1)')).toBeTruthy();
        expect(screen.getByText('Ficam de fora (1)')).toBeTruthy();
        expect(screen.getByText('Não vieram na planilha (8)')).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Importar 2 linhas' })).toBeTruthy();
    });

    it('confirmar entrega só o reconhecido; a linha desconhecida só entra se a pessoa escolher o grupo', () => {
        const { onImport, onClose } = abrir();
        colar(PLANILHA);
        fireEvent.change(screen.getByLabelText('O que fazer com Embalagens'), { target: { value: 'customCustosVariaveis' } });
        fireEvent.click(screen.getByRole('button', { name: 'Importar 3 linhas' }));
        expect(onImport).toHaveBeenCalledTimes(1);
        const [reconhecidas, extras] = onImport.mock.calls[0];
        expect(reconhecidas.map((l: { chave: string }) => l.chave)).toEqual(['receitaBruta', 'aluguel']);
        expect(extras).toEqual([{ destino: 'customCustosVariaveis', nome: 'Embalagens', valores: expect.objectContaining({ jan: 5, dez: 5 }) }]);
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('avisa quando a linha vai substituir o que já está preenchido', () => {
        abrir(vi.fn(), vi.fn(), folha({ aluguel: 9 }));
        colar(PLANILHA);
        expect(screen.getAllByText('substitui o que já está preenchido')).toHaveLength(1);
    });

    it('texto sem tabela dá aviso e não abre a prévia', () => {
        const { onImport } = abrir();
        colar('oi, tudo bem?');
        expect(screen.getByRole('alert').textContent).toMatch(/Não encontrei nenhuma linha com números/);
        expect(onImport).not.toHaveBeenCalled();
    });

    it('cancelar na prévia não grava nada', () => {
        const { onImport, onClose } = abrir();
        colar(PLANILHA);
        fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
        expect(onImport).not.toHaveBeenCalled();
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('só linhas que o sistema calcula: nada a importar, botão desativado', () => {
        abrir();
        colar(linha('Total Custos Fixos', '10'));
        expect((screen.getByRole('button', { name: 'Importar 0 linhas' }) as HTMLButtonElement).disabled).toBe(true);
    });
});
