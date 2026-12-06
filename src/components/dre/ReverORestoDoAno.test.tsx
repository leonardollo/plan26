import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { formatCurrency } from '../../utils/formatters';
import { sugerirRevisao } from '../../utils/calculos/lancamentoDoMes';
import type { LinhaDoMes, PorMes } from '../../utils/calculos/forecast';

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'] as const;
const igual = (v: number) => Object.fromEntries(MESES.map(m => [m, v]));

const { planoFalso } = vi.hoisted(() => ({ planoFalso: {} as any }));
vi.mock('../../hooks/usePlanData', () => ({ usePlan: () => planoFalso }));
vi.mock('../../services/geminiService', async (importOriginal) => ({
    ...(await importOriginal<typeof import('../../services/geminiService')>()),
    sugerirRevisaoDoAno: vi.fn(), iaConfigurada: vi.fn(() => true),
}));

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

describe('Rever o resto do ano — sugestão da IA', () => {
    // Fechado fevereiro: a IA sugere março e abril.
    const respostaDaIa = {
        meses: [
            { mes: 'mar' as const, receita: 85000, custos: 36000, despesas: 30000, motivo: 'Ritmo de jan e fev.' },
            { mes: 'abr' as const, receita: 88000, custos: 37000, despesas: 30000, motivo: 'Páscoa.' },
        ],
        avisos: ['A IA devolveu uma sugestão fora do esperado para Janeiro; não usei.'],
    };
    const servico = () => import('../../services/geminiService');
    const abrir = async (revisado: any = undefined, extra: Record<string, unknown> = {}) => {
        montar({ planData: { companyProfile: {} }, ...extra });
        render(<ReverORestoDoAno sugestao={sugestao} orcamento={orcamento} revisado={revisado} mesDaAnalise="fev"
            realizado={realizado} mesFechado="fev" onIrPara={extra.onIrPara as any} />);
        await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Pedir sugestão à IA' })); });
    };

    it('mostra orçado → sugerido por mês, o motivo e o aviso; nada grava sem clique', async () => {
        const s = await servico();
        (s.iaConfigurada as any).mockReturnValue(true);
        (s.sugerirRevisaoDoAno as any).mockResolvedValue(respostaDaIa);
        await abrir();
        const marco = screen.getByTestId('revisao-ia-mar');
        expect(marco.textContent).toContain(`${formatCurrency(100000)} → ${formatCurrency(85000)}`);
        expect(within(marco).getByText('Ritmo de jan e fev.')).toBeTruthy();
        expect(screen.getByText('A IA devolveu uma sugestão fora do esperado para Janeiro; não usei.')).toBeTruthy();
        expect(planoFalso.updateOrcamentoRevisado).not.toHaveBeenCalled();
        expect(s.sugerirRevisaoDoAno).toHaveBeenCalledWith(expect.objectContaining({ mesFechado: 'fev', orcamento, realizado }));
    });

    it('"Usar" em abril grava só abril, nos três campos', async () => {
        const s = await servico();
        (s.sugerirRevisaoDoAno as any).mockResolvedValue(respostaDaIa);
        await abrir();
        fireEvent.click(within(screen.getByTestId('revisao-ia-abr')).getByRole('button', { name: 'Usar' }));
        expect(planoFalso.updateOrcamentoRevisado.mock.calls).toEqual([
            ['abr', 'receita', '88000'], ['abr', 'custos', '37000'], ['abr', 'despesas', '30000'],
        ]);
    });

    it('"Ignorar" tira o mês; "Usar todos" pula o mês já revisado', async () => {
        const s = await servico();
        (s.sugerirRevisaoDoAno as any).mockResolvedValue({
            ...respostaDaIa,
            meses: [...respostaDaIa.meses, { mes: 'mai', receita: 1, custos: 1, despesas: 1, motivo: 'x' }],
        });
        await abrir({ receita: { abr: 90000 } });
        fireEvent.click(within(screen.getByTestId('revisao-ia-mai')).getByRole('button', { name: 'Ignorar' }));
        expect(screen.queryByTestId('revisao-ia-mai')).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Usar todos' }));
        const meses = planoFalso.updateOrcamentoRevisado.mock.calls.map((c: unknown[]) => c[0]);
        expect(meses).toEqual(['mar', 'mar', 'mar']);
    });

    const tela = (mesFechado: 'fev' | 'mar', realizadoAqui: any = realizado) =>
        <ReverORestoDoAno sugestao={sugestao} orcamento={orcamento} revisado={undefined} mesDaAnalise="fev"
            realizado={realizadoAqui} mesFechado={mesFechado} />;

    it('março lançado depois do pedido (fechado fev): a sugestão some e nada grava', async () => {
        const s = await servico();
        (s.iaConfigurada as any).mockReturnValue(true);
        (s.sugerirRevisaoDoAno as any).mockResolvedValue(respostaDaIa);
        montar({ planData: { companyProfile: {} }, anoPlano: 2027, anoBase: 2026 });
        const { rerender } = render(tela('fev'));
        await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Pedir sugestão à IA' })); });
        expect(screen.getByTestId('revisao-ia-mar')).toBeTruthy();
        rerender(tela('mar', { ...realizado, mar: { receita: 70000, custos: 0, despesas: 0 } }));
        expect(screen.queryByTestId('revisao-ia-mar')).toBeNull();
        expect(screen.queryByRole('button', { name: 'Usar todos' })).toBeNull();
        expect(planoFalso.updateOrcamentoRevisado).not.toHaveBeenCalled();
    });

    it('troca do ano do plano: a sugestão some', async () => {
        const s = await servico();
        (s.sugerirRevisaoDoAno as any).mockResolvedValue(respostaDaIa);
        montar({ planData: { companyProfile: {} }, anoPlano: 2027, anoBase: 2026 });
        const { rerender } = render(tela('fev'));
        await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Pedir sugestão à IA' })); });
        expect(screen.getByTestId('revisao-ia-mar')).toBeTruthy();
        planoFalso.anoPlano = 2028;
        planoFalso.anoBase = 2027;
        rerender(tela('fev'));
        expect(screen.queryByTestId('revisao-ia-mar')).toBeNull();
    });

    it('resposta que chega depois de março ser lançado é descartada', async () => {
        const s = await servico();
        let responder: (v: unknown) => void = () => {};
        (s.sugerirRevisaoDoAno as any).mockImplementation(() => new Promise(r => { responder = r; }));
        montar({ planData: { companyProfile: {} }, anoPlano: 2027, anoBase: 2026 });
        const { rerender } = render(tela('fev'));
        await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Pedir sugestão à IA' })); });
        rerender(tela('mar', { ...realizado, mar: { receita: 70000, custos: 0, despesas: 0 } }));
        await act(async () => { responder(respostaDaIa); });
        expect(screen.queryByTestId('revisao-ia-mar')).toBeNull();
        expect(screen.queryByTestId('revisao-ia-abr')).toBeNull();
        expect(screen.queryByText('A IA está pensando...')).toBeNull();
    });

    it('sem nenhum mês válido: diz que não conseguiu', async () => {
        const s = await servico();
        (s.sugerirRevisaoDoAno as any).mockResolvedValue({ meses: [], avisos: [] });
        await abrir();
        expect(screen.getByText('A IA não conseguiu sugerir os meses. Tente de novo ou revise à mão no Forecast.')).toBeTruthy();
    });

    it('sem chave de IA: explica e leva a Configurações, sem chamar a IA', async () => {
        const s = await servico();
        (s.sugerirRevisaoDoAno as any).mockClear();
        (s.iaConfigurada as any).mockReturnValue(false);
        const onIrPara = vi.fn();
        await abrir(undefined, { onIrPara });
        expect(screen.getByText('Para usar a IA, cole a sua chave em Configurações.')).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Ir para Configurações' }));
        expect(onIrPara).toHaveBeenCalledWith('settings');
        expect(s.sugerirRevisaoDoAno).not.toHaveBeenCalled();
        (s.iaConfigurada as any).mockReturnValue(true);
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
        anoPlano: 2027, anoBase: 2026, planData: {}, updateTracking2026: vi.fn(),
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

    it('a IA recebe fevereiro (último lançado) como mês fechado', async () => {
        const s = await import('../../services/geminiService');
        (s.sugerirRevisaoDoAno as any).mockClear();
        (s.sugerirRevisaoDoAno as any).mockResolvedValue({ meses: [], avisos: [] });
        comLancamentos(80000, 84000);
        render(<LancarOMes />);
        await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Pedir sugestão à IA' })); });
        expect(s.sugerirRevisaoDoAno).toHaveBeenCalledWith(expect.objectContaining({ mesFechado: 'fev', anos: { anoPlano: 2027, anoBase: 2026 } }));
    });

    it('dentro de 10%: não aparece', () => {
        comLancamentos(95000, 97000);
        render(<LancarOMes />);
        expect(screen.queryByRole('heading', { name: 'Rever o resto do ano' })).toBeNull();
    });
});
