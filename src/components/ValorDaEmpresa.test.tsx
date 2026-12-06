import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';

const { planoFalso } = vi.hoisted(() => ({ planoFalso: {} as any }));
vi.mock('../hooks/usePlanData', () => ({ usePlan: () => planoFalso }));

import ValorDaEmpresa from './ValorDaEmpresa';

const mes = (v: number) => Object.fromEntries(['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'].map(m => [m, v]));
const semEspaco = (t: string | null) => (t ?? '').replace(/\s/g, ' ');

const montar = (valuation?: Record<string, unknown>, financing: Record<string, unknown> = {}) => {
    for (const k of Object.keys(planoFalso)) delete planoFalso[k];
    Object.assign(planoFalso, {
        anoPlano: 2027, anoBase: 2026, baseScenario: 'Conservador',
        updateValuation: vi.fn(),
        summary2025: { ebitda: 3_000_000 },
        // 375 mil por mês sem custo: EBITDA do plano 4,5 milhões.
        scenarios2026: { Conservador: { projection: { receitaBruta: mes(375_000) } } },
        planData: { investment: { financing }, analysis: { valuation } },
    });
};

afterEach(cleanup);

describe('ValorDaEmpresa', () => {
    it('textos fixos: o campo, a frase do múltiplo e a nota de referência', () => {
        montar();
        render(<ValorDaEmpresa />);
        expect(screen.getByLabelText('Múltiplo (quantas vezes o resultado anual)')).toBeTruthy();
        expect(screen.getByText(/O sistema não sugere o múltiplo\./)).toBeTruthy();
        expect(screen.getByText('É uma conta de referência, não uma avaliação formal.')).toBeTruthy();
    });

    it('sem múltiplo: pede o múltiplo e não mostra valor', () => {
        montar();
        const { container } = render(<ValorDaEmpresa />);
        expect(screen.getByText('Informe o múltiplo para ver a conta.')).toBeTruthy();
        expect(screen.queryByRole('table', { name: 'Quanto a empresa vale' })).toBeNull();
        expect(container.textContent).not.toMatch(/NaN|Infinity/);
    });

    it('exemplo do plano: hoje 15 mi / 14 mi; batendo o plano 22,5 mi / 21,5 mi; diferença 7,5 mi (+50%)', () => {
        montar({ multiplo: 5, dividaLiquida: 1_000_000 });
        render(<ValorDaEmpresa />);
        const tabela = screen.getByRole('table', { name: 'Quanto a empresa vale' });
        expect(within(tabela).getByRole('columnheader', { name: 'Batendo o plano de 2027' })).toBeTruthy();
        const linha = (rotulo: string) => semEspaco(within(tabela).getByText(rotulo).closest('tr')!.textContent);
        expect(linha('Valor da empresa')).toMatch(/R\$ 15\.000\.000,00.*R\$ 22\.500\.000,00.*\+R\$ 7\.500\.000,00 \(\+50,0%\)/);
        expect(linha('Valor para os sócios')).toMatch(/R\$ 14\.000\.000,00.*R\$ 21\.500\.000,00/);
        expect(linha('Resultado da operação (EBITDA)')).toMatch(/R\$ 3\.000\.000,00.*R\$ 4\.500\.000,00/);
    });

    it('sensibilidade: múltiplo − 1, ele mesmo e + 1; múltiplo 1 não mostra a linha do zero com número', () => {
        montar({ multiplo: 5, dividaLiquida: 0 });
        render(<ValorDaEmpresa />);
        const sens = screen.getByRole('table', { name: 'Se o múltiplo fosse outro' });
        const linhas = within(sens).getAllByRole('row').slice(1).map(r => semEspaco(r.textContent));
        expect(linhas).toHaveLength(3);
        expect(linhas[0]).toMatch(/^4.*R\$ 12\.000\.000,00.*R\$ 18\.000\.000,00/);
        expect(linhas[2]).toMatch(/^6.*R\$ 18\.000\.000,00.*R\$ 27\.000\.000,00/);
        cleanup();
        montar({ multiplo: 1, dividaLiquida: 0 });
        const { container } = render(<ValorDaEmpresa />);
        const primeira = within(screen.getByRole('table', { name: 'Se o múltiplo fosse outro' })).getAllByRole('row')[1];
        expect(primeira.textContent).not.toMatch(/R\$/);
        expect(container.textContent).not.toMatch(/NaN|Infinity/);
    });

    it('múltiplo absurdo (1e9): frase do limite, sem número', () => {
        montar({ multiplo: 1e9, dividaLiquida: 0 });
        const { container } = render(<ValorDaEmpresa />);
        expect(container.textContent).toMatch(/acima de 100 vezes/);
        expect(screen.queryByRole('table', { name: 'Quanto a empresa vale' })).toBeNull();
        expect(container.textContent).not.toMatch(/NaN|Infinity/);
    });

    it('resultado negativo hoje: a coluna diz que a conta não se aplica', () => {
        montar({ multiplo: 5, dividaLiquida: 0 });
        planoFalso.summary2025 = { ebitda: -100_000 };
        render(<ValorDaEmpresa />);
        expect(screen.getAllByText('com resultado negativo esta conta não se aplica').length).toBeGreaterThan(0);
    });

    it('dívida líquida sugerida da Coleta: mostra a conta e só grava no "Usar"', () => {
        montar({ multiplo: 5 }, { financiamentoCurtoPrazo: 120_000, financiamentoLongoPrazo: 240_000, saldoCaixaFinal2025: 60_000 });
        render(<ValorDaEmpresa />);
        const nota = screen.getByRole('note', { name: 'Dívida líquida sugerida' });
        expect(semEspaco(nota.textContent)).toMatch(/R\$ 300\.000,00.*dívidas R\$ 360\.000,00 − caixa R\$ 60\.000,00/);
        expect(planoFalso.updateValuation).not.toHaveBeenCalled();
        fireEvent.click(within(nota).getByRole('button', { name: 'Usar' }));
        expect(planoFalso.updateValuation).toHaveBeenCalledWith('dividaLiquida', '300000');
    });

    it('múltiplo digitado ou colado com letra ("1e9", "5abc"): "número inválido", nada gravado e sem conta', () => {
        for (const digitado of ['1e9', '5abc']) {
            cleanup();
            montar({ multiplo: 5, dividaLiquida: 0 });
            render(<ValorDaEmpresa />);
            const campo = screen.getByLabelText('Múltiplo (quantas vezes o resultado anual)');
            fireEvent.focus(campo);
            fireEvent.change(campo, { target: { value: digitado } });
            fireEvent.blur(campo);
            expect(planoFalso.updateValuation).not.toHaveBeenCalled();
            expect(screen.getByText(/Número inválido/)).toBeTruthy();
            expect(screen.queryByRole('table', { name: 'Quanto a empresa vale' })).toBeNull();
            // Corrigir para um número válido volta a gravar e a mostrar a conta.
            fireEvent.focus(campo);
            fireEvent.change(campo, { target: { value: '6' } });
            fireEvent.blur(campo);
            expect(planoFalso.updateValuation).toHaveBeenCalledWith('multiplo', '6');
            expect(screen.queryByText(/Número inválido/)).toBeNull();
        }
    });

    // Tecla por tecla, como o navegador: cada tecla soma um caractere ao que o campo mostra naquele momento.
    // (@testing-library/user-event não está instalado; isto reproduz o mesmo caminho do "1e9" virar 19.)
    const digitarTeclaPorTecla = (campo: HTMLInputElement, texto: string) => {
        fireEvent.focus(campo);
        for (const tecla of texto) fireEvent.change(campo, { target: { value: campo.value + tecla } });
        fireEvent.blur(campo);
    };

    it('"1e9" tecla por tecla: o texto fica como digitado, "Número inválido" e nada gravado', () => {
        montar({ multiplo: 5, dividaLiquida: 0 });
        render(<ValorDaEmpresa />);
        const campo = screen.getByLabelText('Múltiplo (quantas vezes o resultado anual)') as HTMLInputElement;
        fireEvent.change(campo, { target: { value: '' } });
        digitarTeclaPorTecla(campo, '1e9');
        expect(campo.value).toBe('1e9');
        expect(planoFalso.updateValuation).not.toHaveBeenCalledWith('multiplo', '19');
        expect(planoFalso.updateValuation).not.toHaveBeenCalledWith('multiplo', expect.stringMatching(/9/));
        expect(screen.getByText(/Número inválido/)).toBeTruthy();
        expect(screen.queryByRole('table', { name: 'Quanto a empresa vale' })).toBeNull();
    });

    it('"5,5" tecla por tecla grava 5.5', () => {
        montar({ multiplo: null as any });
        render(<ValorDaEmpresa />);
        const campo = screen.getByLabelText('Múltiplo (quantas vezes o resultado anual)') as HTMLInputElement;
        fireEvent.focus(campo);
        for (const tecla of '5,5') fireEvent.change(campo, { target: { value: campo.value + tecla } });
        expect(campo.value).toBe('5,5');
        fireEvent.blur(campo);
        expect(planoFalso.updateValuation).toHaveBeenCalledTimes(1);
        expect(planoFalso.updateValuation).toHaveBeenLastCalledWith('multiplo', '5.5');
        expect(screen.queryByText(/Número inválido/)).toBeNull();
    });

    it('digitar o múltiplo grava; passar pelo campo sem digitar não regrava', () => {
        montar({ multiplo: 5 });
        render(<ValorDaEmpresa />);
        const campo = screen.getByLabelText('Múltiplo (quantas vezes o resultado anual)');
        fireEvent.focus(campo);
        fireEvent.blur(campo);
        expect(planoFalso.updateValuation).not.toHaveBeenCalled();
        fireEvent.focus(campo);
        fireEvent.change(campo, { target: { value: '5,5' } });
        fireEvent.blur(campo);
        expect(planoFalso.updateValuation).toHaveBeenCalledWith('multiplo', '5.5');
    });
});
