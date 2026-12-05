import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { formatCurrency } from '../../utils/formatters';
import { sugerirRevisao } from '../../utils/calculos/lancamentoDoMes';
import type { LinhaDoMes, PorMes } from '../../utils/calculos/forecast';

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'] as const;
const igual = (v: number) => Object.fromEntries(MESES.map(m => [m, v]));

const { planoFalso } = vi.hoisted(() => ({ planoFalso: {} as any }));
vi.mock('../../hooks/usePlanData', () => ({ usePlan: () => planoFalso }));

import ReverORestoDoAno from './ReverORestoDoAno';
import LancarOMes from './LancarOMes';

afterEach(cleanup);

const orcamento: PorMes<LinhaDoMes> = Object.fromEntries(MESES.map(m => [m, { receita: 100000, custos: 40000, despesas: 30000 }]));
const realizado: PorMes<LinhaDoMes | null> = { jan: { receita: 80000, custos: 0, despesas: 0 }, fev: { receita: 84000, custos: 0, despesas: 0 } };
const sugestao = sugerirRevisao(orcamento, realizado)!;

const montar = (extra: Record<string, unknown> = {}) => {
    Object.assign(planoFalso, {
        updateOrcamentoRevisado: vi.fn(), generateMonthlyAnalysis: vi.fn().mockResolvedValue(undefined),
        tracking2026: {}, ...extra,
    });
};

describe('Rever o resto do ano', () => {
    it('mostra o motivo, diz que é uma conta, e não grava nada ao abrir', () => {
        montar();
        render(<ReverORestoDoAno sugestao={sugestao} orcamento={orcamento} revisado={undefined} mesDaAnalise="fev" />);
        expect(screen.getByText('A receita lançada está 18% abaixo do orçado em 2 meses.')).toBeTruthy();
        expect(screen.getByText(/pelo ritmo dos meses lançados/)).toBeTruthy();
        expect(screen.getByRole('row', { name: /Março/ }).textContent).toContain(formatCurrency(82000));
        expect(planoFalso.updateOrcamentoRevisado).not.toHaveBeenCalled();
    });

    it('Aplicar num mês grava só a receita (no Forecast os custos acompanham a receita revisada)', () => {
        montar();
        render(<ReverORestoDoAno sugestao={sugestao} orcamento={orcamento} revisado={undefined} mesDaAnalise="fev" />);
        fireEvent.click(screen.getByRole('button', { name: 'Aplicar em março' }));
        expect(planoFalso.updateOrcamentoRevisado.mock.calls).toEqual([['mar', 'receita', '82000']]);
    });

    it('mês com só custos ou despesas revisados não é pulado; o rótulo diz que é a receita', () => {
        montar();
        render(<ReverORestoDoAno sugestao={sugestao} orcamento={orcamento} revisado={{ custos: { mai: 1 }, despesas: { jun: 2 } }} mesDaAnalise="fev" />);
        expect(screen.queryByText(/já revisad/)).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Aplicar em todos' }));
        const meses = planoFalso.updateOrcamentoRevisado.mock.calls.map((c: unknown[]) => c[0]);
        expect(meses).toContain('mai');
        expect(meses).toContain('jun');
    });

    it('falha da IA vira mensagem na tela', async () => {
        montar({ generateMonthlyAnalysis: vi.fn().mockRejectedValue(new Error('sem chave')) });
        render(<ReverORestoDoAno sugestao={sugestao} orcamento={orcamento} revisado={undefined} mesDaAnalise="fev" />);
        await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Pedir análise à IA' })); });
        expect(screen.getByText('Não foi possível gerar a análise agora. Confira a chave da IA em Perfil e tente de novo.')).toBeTruthy();
    });

    it('análise que não é texto não aparece; a que é tem título com o mês', () => {
        montar({ tracking2026: { fev: { analysisText: 42 } } });
        const { unmount } = render(<ReverORestoDoAno sugestao={sugestao} orcamento={orcamento} revisado={undefined} mesDaAnalise="fev" />);
        expect(screen.queryByText('Análise de fevereiro')).toBeNull();
        unmount();
        montar({ tracking2026: { fev: { analysisText: 'ok' } } });
        render(<ReverORestoDoAno sugestao={sugestao} orcamento={orcamento} revisado={undefined} mesDaAnalise="fev" />);
        expect(screen.getByText('Análise de fevereiro')).toBeTruthy();
    });

    it('Aplicar em todos pula o mês já revisado, que só troca por clique nele', () => {
        montar();
        const revisado = { receita: { abr: 90000 } };
        render(<ReverORestoDoAno sugestao={sugestao} orcamento={orcamento} revisado={revisado} mesDaAnalise="fev" />);
        expect(screen.getByText(/^receita já revisada:/).textContent).toBe(`receita já revisada: ${formatCurrency(90000)}`);
        fireEvent.click(screen.getByRole('button', { name: 'Aplicar em todos' }));
        const meses = planoFalso.updateOrcamentoRevisado.mock.calls.map((c: unknown[]) => c[0]);
        expect(meses).not.toContain('abr');
        expect(new Set(meses).size).toBe(9);
        fireEvent.click(screen.getByRole('button', { name: 'Trocar pela sugestão em abril' }));
        expect(planoFalso.updateOrcamentoRevisado).toHaveBeenCalledWith('abr', 'receita', '82000');
    });

    it('Ver no Forecast leva à tela do Forecast', () => {
        montar();
        const onIrPara = vi.fn();
        render(<ReverORestoDoAno sugestao={sugestao} orcamento={orcamento} revisado={undefined} mesDaAnalise="fev" onIrPara={onIrPara} />);
        fireEvent.click(screen.getByRole('button', { name: 'Ver no Forecast' }));
        expect(onIrPara).toHaveBeenCalledWith('forecast');
    });

    it('Pedir análise à IA chama a análise do mês e mostra o texto como texto', async () => {
        montar({ tracking2026: { fev: { analysisText: '**Atenção** <b>x</b>' } } });
        render(<ReverORestoDoAno sugestao={sugestao} orcamento={orcamento} revisado={undefined} mesDaAnalise="fev" />);
        await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Pedir análise à IA' })); });
        expect(planoFalso.generateMonthlyAnalysis).toHaveBeenCalledWith('fev');
        expect(screen.getByText('**Atenção** <b>x</b>')).toBeTruthy();
        expect(document.querySelector('b')).toBeNull();
    });
});

describe('Lançar o mês mostra o cartão quando a receita sai do orçado', () => {
    const projecao = () => ({
        receitaBruta: igual(100000), impostosSobreFaturamento: igual(0), folhaPagamento: igual(30000), aluguel: {},
        despesasOperacionais: {}, marketingFixo: {}, administrativo: {}, customCustosFixos: [],
        cmv: igual(40000), comissoes: {}, fretes: {}, customCustosVariaveis: [],
    });
    const comLancamentos = (jan: number, fev: number) => montar({
        scenarios2026: { Conservador: { growthPercentage: 0, projection: projecao() } }, baseScenario: 'Conservador',
        anoPlano: 2027, planData: {}, updateTracking2026: vi.fn(),
        tracking2026: {
            jan: { receitaRealizada: jan, custosRealizados: 30000, despesasRealizadas: 30000 },
            fev: { receitaRealizada: fev, custosRealizados: 30000, despesasRealizadas: 30000 },
        },
    });

    it('18% abaixo: aparece', () => {
        comLancamentos(80000, 84000);
        render(<LancarOMes />);
        expect(screen.getByRole('heading', { name: 'Rever o resto do ano' })).toBeTruthy();
    });

    it('dentro de 10%: não aparece', () => {
        comLancamentos(95000, 97000);
        render(<LancarOMes />);
        expect(screen.queryByRole('heading', { name: 'Rever o resto do ano' })).toBeNull();
    });
});
