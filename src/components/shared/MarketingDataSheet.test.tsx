import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

vi.mock('../../hooks/usePlanData', () => ({ usePlan: () => ({ anoBase: 2026 }) }));

import MarketingDataSheet from './MarketingDataSheet';

afterEach(cleanup);

const montar = (summary: Record<string, unknown>) => render(
    <MarketingDataSheet
        data={{ investimentos: { investimentoTotal: { jan: 1000 }, midiaPaga: {}, conteudo: {} }, performance: { impressoes: {}, cliques: {}, conversoes: {} } } as any}
        onUpdate={vi.fn()}
        summary={{ receitaBrutaTotal: 100000, investimentoMarketingTotal: 1000, cac: 100, roiMarketing: 0, ...summary } as any}
        financialSheet={{ receitaBruta: { values2025: { jan: 100000 } } } as any}
        commercial={{ clientes: { novosClientes: { jan: 10 } } } as any}
    />,
);

describe('MarketingDataSheet — LTV/CAC', () => {
    it('sem base de retenção (null): o total diz "não medido" e os meses ficam "-", sem NaN nem 0x', () => {
        montar({ ltv: null, relacaoLtvCac: null });
        const linha = screen.getByText('Relação LTV/CAC').closest('tr')!;
        const celulas = linha.querySelectorAll('td');
        expect(celulas[1].textContent).toBe('não medido');
        expect(celulas[2].textContent).toBe('-');
        expect(linha.textContent).not.toMatch(/NaN|0x/);
    });

    it('medido: total e janeiro (LTV 360.000 ÷ CAC de janeiro 100 = 3.600x)', () => {
        montar({ ltv: 360000, relacaoLtvCac: 3600 });
        const celulas = screen.getByText('Relação LTV/CAC').closest('tr')!.querySelectorAll('td');
        expect(celulas[1].textContent).toBe('3.600x');
        expect(celulas[2].textContent).toBe('3.600x');
    });
});

describe('MarketingDataSheet — ROI de marketing só com receita informada', () => {
    const NAO_MEDIDO = 'não medido: informe a receita que veio do marketing em Coleta › Marketing';
    const montarRoi = (resultado: unknown, roiMarketing: number | null) => render(
        <MarketingDataSheet
            data={{ investimentos: { investimentoTotal: { jan: 100000, fev: 100000 }, midiaPaga: {}, conteudo: {} }, performance: { impressoes: {}, cliques: {}, conversoes: {} }, ...(resultado ? { resultado } : {}) } as any}
            onUpdate={vi.fn()}
            summary={{ receitaBrutaTotal: 2000000, investimentoMarketingTotal: 200000, cac: 100, ltv: null, relacaoLtvCac: null, roiMarketing } as any}
            financialSheet={{ receitaBruta: { values2025: { jan: 1000000, fev: 1000000 } } } as any}
            commercial={{ clientes: { novosClientes: {} } } as any}
        />,
    );

    it('o campo novo, com a frase de como preencher', () => {
        montarRoi(undefined, null);
        const linha = screen.getByText('Receita que veio do marketing (R$)').closest('tr')!;
        expect(linha.textContent).toContain('Quanto da receita do mês você sabe que veio das ações de marketing. Se não sabe, deixe vazio.');
        expect(linha.querySelectorAll('input')).toHaveLength(12);
    });

    it('campo vazio: total e meses "não medido"/"-", nunca a receita inteira da empresa (900%)', () => {
        montarRoi(undefined, null);
        const celulas = screen.getByText('ROI Marketing (%)').closest('tr')!.querySelectorAll('td');
        expect(celulas[1].textContent).toBe(NAO_MEDIDO);
        expect(celulas[2].textContent).toBe('-');
        expect(screen.getByText('ROI Marketing (%)').closest('tr')!.textContent).not.toMatch(/900/);
    });

    it('com receita informada em janeiro (400.000 contra 100.000): 300% em janeiro; fevereiro sem receita fica "-"', () => {
        montarRoi({ receitaDoMarketing: { jan: 400000 } }, 1);
        const celulas = screen.getByText('ROI Marketing (%)').closest('tr')!.querySelectorAll('td');
        expect(celulas[1].textContent).toBe('100,0%');
        expect(celulas[2].textContent).toBe('300,0%');
        expect(celulas[3].textContent).toBe('-');
    });
});

describe('MarketingDataSheet — receita do marketing gravada estranha', () => {
    it('{ jan: 400000, fev: { toString: null } }: a planilha abre, janeiro 300% e fevereiro "-"', () => {
        expect(() => render(
            <MarketingDataSheet
                data={{ investimentos: { investimentoTotal: { jan: 100000, fev: 100000 }, midiaPaga: {}, conteudo: {} }, performance: { impressoes: {}, cliques: {}, conversoes: {} }, resultado: { receitaDoMarketing: { jan: '400000', fev: { toString: null } } } } as any}
                onUpdate={vi.fn()}
                summary={{ receitaBrutaTotal: 2000000, investimentoMarketingTotal: 200000, cac: 100, ltv: null, relacaoLtvCac: null, roiMarketing: 1 } as any}
                financialSheet={{ receitaBruta: { values2025: { jan: 1000000, fev: 1000000 } } } as any}
                commercial={{ clientes: { novosClientes: {} } } as any}
            />,
        )).not.toThrow();
        const celulas = screen.getByText('ROI Marketing (%)').closest('tr')!.querySelectorAll('td');
        expect(celulas[2].textContent).toBe('300,0%');
        expect(celulas[3].textContent).toBe('-');
    });
});
