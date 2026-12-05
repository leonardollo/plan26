import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const { planoFalso } = vi.hoisted(() => ({ planoFalso: {} as any }));
vi.mock('../../hooks/usePlanData', () => ({ usePlan: () => planoFalso }));

import FechamentoDaMeta from './FechamentoDaMeta';
import { formatCurrency as moeda } from '../../utils/formatters';
import { planoDeTeste } from './planoDeTeste.test.apoio';

// O Testing Library troca o espaço fixo do Intl por espaço comum no texto da tela.
const formatCurrency = (v: number) => moeda(v).replace(/\u00a0/g, ' ');

function usar(metaLucroLiquido: number | null) {
    Object.keys(planoFalso).forEach(k => delete planoFalso[k]);
    const base = planoDeTeste();
    Object.assign(planoFalso, base, { goals2026: { ...base.goals2026, financeiras: { ...base.goals2026.financeiras, metaLucroLiquido } } });
}

afterEach(cleanup);

describe('FechamentoDaMeta', () => {
    // Lucro do cenário de teste: 390 mil (margem 26%).
    it('diz o lucro e a margem do cenário', () => {
        usar(200000);
        render(<FechamentoDaMeta cenario="Conservador" />);
        expect(screen.getByText(`Com esta meta e estes custos, o lucro de 2027 é ${formatCurrency(390000)} (margem de 26,0%).`)).toBeTruthy();
    });

    it('lucro acima da meta: fecha', () => {
        usar(200000);
        render(<FechamentoDaMeta cenario="Conservador" />);
        expect(screen.getByText(`A meta de lucro, de ${formatCurrency(200000)}, fecha.`)).toBeTruthy();
    });

    it('lucro abaixo da meta: quanto falta', () => {
        usar(500000);
        render(<FechamentoDaMeta cenario="Conservador" />);
        expect(screen.getByText(`Faltam ${formatCurrency(110000)} para a meta de lucro de ${formatCurrency(500000)}.`)).toBeTruthy();
    });

    it('sem meta de lucro: pede para definir', () => {
        for (const meta of [0, null]) {
            usar(meta);
            render(<FechamentoDaMeta cenario="Conservador" />);
            expect(screen.getByText('Defina a meta de lucro em Metas e Objetivos para saber se fecha.')).toBeTruthy();
            cleanup();
        }
    });

    it("sem meta de receita ativa: não mostra o cartão", () => {
        for (const ajuste of [{ goals2026: { financeiras: { metaReceita: {}, metaLucroLiquido: 200000 } } }, { planData: { scenariosInputMode: { Otimista: "percentage", Conservador: "percentage", Disruptivo: "percentage" } } }]) {
            Object.keys(planoFalso).forEach(k => delete planoFalso[k]);
            Object.assign(planoFalso, planoDeTeste(ajuste));
            const { container } = render(<FechamentoDaMeta cenario="Conservador" />);
            expect(container.innerHTML).toBe("");
            cleanup();
        }
    });
});

describe('FechamentoDaMeta — sem números do ano base', () => {
    const vazia = () => ({ values2025: {} });
    const semNumeros = () => ({
        receitaBruta: vazia(), impostosSobreFaturamento: vazia(), folhaPagamento: vazia(), aluguel: vazia(),
        despesasOperacionais: vazia(), marketingFixo: vazia(), administrativo: vazia(), customCustosFixos: [],
        cmv: vazia(), comissoes: vazia(), fretes: vazia(), customCustosVariaveis: [],
    });
    function usarFolha(financialSheet: Record<string, any>) {
        Object.keys(planoFalso).forEach(k => delete planoFalso[k]);
        const base = planoDeTeste();
        Object.assign(planoFalso, base, { planData: { ...base.planData, financialSheet } });
    }

    it('sem receita nem custo no ano base: não diz que fecha, e leva à Coleta', () => {
        usarFolha(semNumeros());
        const onIrPara = vi.fn();
        render(<FechamentoDaMeta cenario="Conservador" onIrPara={onIrPara} />);
        expect(screen.getByText('Ainda não dá para saber se fecha: faltam os custos. Lance os números de 2026 na Coleta de Dados.')).toBeTruthy();
        expect(screen.queryByText(/fecha\.$/)).toBeNull();
        expect(screen.queryByText(/Com esta meta e estes custos/)).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Abrir a Coleta de Dados' }));
        expect(onIrPara).toHaveBeenCalledWith('data-collection');
    });

    it('sem receita, mas com algum custo lançado (até em linha personalizada): o "Fecha?" de sempre', () => {
        usarFolha({ ...semNumeros(), customCustosFixos: [{ id: 'f', name: 'Software', values2025: { jan: 100 } }] });
        render(<FechamentoDaMeta cenario="Conservador" />);
        expect(screen.queryByText(/Ainda não dá para saber/)).toBeNull();
        expect(screen.getByText(/Com esta meta e estes custos/)).toBeTruthy();
    });
});
