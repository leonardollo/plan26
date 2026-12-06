import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { formatCurrency } from '../../utils/formatters';

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const igual = (v: number) => Object.fromEntries(MESES.map(m => [m, v]));

const { planoFalso } = vi.hoisted(() => ({ planoFalso: {} as any }));
vi.mock('../../hooks/usePlanData', () => ({ usePlan: () => planoFalso }));

import LancarOMes from './LancarOMes';

afterEach(cleanup);
beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2027, 5, 15)); // junho de 2027, ano do plano
});
afterEach(() => vi.useRealTimers());

const projecao = () => ({
    receitaBruta: igual(100000), impostosSobreFaturamento: igual(8000),
    folhaPagamento: igual(20000), aluguel: igual(5000), despesasOperacionais: igual(2000),
    marketingFixo: igual(2000), administrativo: igual(1000),
    customCustosFixos: [{ id: 'f1', name: 'Software', values: igual(500) }],
    cmv: igual(25000), comissoes: igual(5000), fretes: igual(0),
    customCustosVariaveis: [null, { id: 'v1', name: 'Embalagem', values: igual(500) }],
});
const vazio = { receitaRealizada: null, custosRealizados: null, despesasRealizadas: null, analysisText: null };

const montar = (meses: Record<string, Record<string, number>>, extra: Record<string, unknown> = {}) => {
    Object.assign(planoFalso, {
        scenarios2026: { Conservador: { growthPercentage: 10, projection: projecao() } },
        tracking2026: Object.fromEntries(Object.entries(meses).map(([m, t]) => [m, { ...vazio, ...t }])),
        updateTracking2026: vi.fn(), updateOrcamentoRevisado: vi.fn(), generateMonthlyAnalysis: vi.fn(),
        planData: {}, baseScenario: 'Conservador', anoPlano: 2027, ...extra,
    });
    return render(<LancarOMes />);
};

const RAPIDO = 'Jeito rápido (3 números)';
const DETALHADO = 'Jeito detalhado (linha por linha)';

const campo = (rotulo: string, mes = 'março') => screen.getByLabelText(`${rotulo} realizado em ${mes}`) as HTMLInputElement;
const digitar = (input: HTMLInputElement, valor: string) => {
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: valor } });
    fireEvent.blur(input);
};

describe('Lançar o mês', () => {
    it('abre no primeiro mês não lançado e não grava nada ao abrir nem ao trocar de mês', () => {
        montar({ jan: { receitaRealizada: 90000 }, fev: { receitaBruta: 95000, cmv: 20000 } });
        expect(screen.getByRole('heading', { name: 'Março de 2027' })).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Próximo mês' }));
        expect(screen.getByRole('heading', { name: 'Abril de 2027' })).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Mês anterior' }));
        fireEvent.click(screen.getByRole('button', { name: /^Janeiro: lançado/ }));
        expect(screen.getByRole('heading', { name: 'Janeiro de 2027' })).toBeTruthy();
        expect(planoFalso.updateTracking2026).not.toHaveBeenCalled();
    });

    it('bolinhas dizem o que foi lançado e qual é o mês atual', () => {
        montar({ jan: { receitaRealizada: 90000 } });
        expect(screen.getByRole('button', { name: 'Janeiro: lançado' })).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Fevereiro: não lançado' })).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Junho: não lançado, mês atual' })).toBeTruthy();
    });

    it('só o resumo: grava receitaBruta, custosRealizados e despesasRealizadas', () => {
        montar({});
        digitar(campo('Receita bruta', 'janeiro'), '80.000');
        digitar(campo('Custos variáveis e impostos', 'janeiro'), '30000');
        digitar(campo('Despesas fixas', 'janeiro'), '25000');
        expect(planoFalso.updateTracking2026.mock.calls).toEqual([
            ['jan', 'receitaBruta', '80000'], ['jan', 'custosRealizados', '30000'], ['jan', 'despesasRealizadas', '25000'],
        ]);
    });

    it('mês lançado pelo Acompanhamento: o resumo edita a mesma chave (receitaRealizada)', () => {
        montar({ jan: { receitaRealizada: 90000, custosRealizados: 40000 } });
        fireEvent.click(screen.getByRole('button', { name: /^Janeiro/ }));
        expect(campo('Receita bruta', 'janeiro').value).not.toBe('');
        digitar(campo('Receita bruta', 'janeiro'), '91000');
        expect(planoFalso.updateTracking2026).toHaveBeenCalledWith('jan', 'receitaRealizada', '91000');
    });

    it('passar pelos campos com Tab, sem digitar, não grava', () => {
        montar({});
        const c = campo('Receita bruta', 'janeiro');
        fireEvent.focus(c);
        fireEvent.blur(c);
        expect(planoFalso.updateTracking2026).not.toHaveBeenCalled();
    });

    it('linha por linha: as linhas da Coleta com os personalizados válidos; grava a chave da linha', () => {
        montar({ jan: { receitaRealizada: 1 }, fev: { receitaBruta: 1, cmv: 1 } });
        // Mês vazio segue o jeito do último lançado (linha por linha).
        const tabela = screen.getByRole('table', { name: 'Orçado e realizado de março' });
        const rotulos = within(tabela).getAllByRole('rowheader').map(c => c.textContent);
        expect(rotulos).toEqual([
            'Receita Bruta Total', '(-) Impostos', 'Folha de Pagamento', 'Aluguel', 'Despesas Operacionais', 'Marketing',
            'Administrativo', 'Software', 'CMV', 'Comissões', 'Fretes', 'Embalagem',
        ]);
        digitar(campo('CMV'), '30000');
        digitar(campo('Embalagem'), '600');
        expect(planoFalso.updateTracking2026).toHaveBeenCalledWith('mar', 'cmv', '30000');
        expect(planoFalso.updateTracking2026).toHaveBeenCalledWith('mar', 'custom_v1', '600');
    });

    it('diferença em reais e em %, e "—" quando o orçado é zero', () => {
        montar({ mar: { receitaBruta: 90000, cmv: 30000, fretes: 300 } });
        fireEvent.click(screen.getByRole('button', { name: /^Março/ }));
        const linha = (rotulo: string) => screen.getByRole('rowheader', { name: rotulo }).closest('tr')!.textContent;
        expect(linha('CMV')).toContain(`+${formatCurrency(5000)}`);
        expect(linha('CMV')).toContain('+20%');
        expect(linha('Receita Bruta Total')).toContain(`−${formatCurrency(10000)}`);
        expect(linha('Fretes')).toContain(`+${formatCurrency(300)}`);
        expect(linha('Fretes')).toContain('—');
    });

    it('mês com detalhe visto pelo resumo: aviso e os grupos lançados por linha só de leitura, com o total', () => {
        montar({ mar: { receitaBruta: 100000, impostos: 8000, cmv: 30000, folha: 20000 } });
        fireEvent.click(screen.getByRole('button', { name: /^Março/ }));
        fireEvent.click(screen.getByRole('button', { name: RAPIDO }));
        expect(screen.getByText('Este mês já tem lançamento linha por linha. O jeito rápido mostra o total dele; para mudar, edite as linhas no jeito detalhado.')).toBeTruthy();
        const custos = screen.getByLabelText('Custos variáveis e impostos realizado em março');
        expect(custos.tagName).not.toBe('INPUT');
        expect(custos.textContent).toBe(formatCurrency(38000));
    });

    it('resultado do mês: orçado × realizado, lançamento misto conta os impostos uma vez', () => {
        montar({ jan: { receitaBruta: 100000, impostos: 8000, custosRealizados: 40000, despesasRealizadas: 30000 } });
        fireEvent.click(screen.getByRole('button', { name: /^Janeiro/ }));
        const quadro = screen.getByRole('region', { name: 'Resultado de janeiro' });
        const linha = (rotulo: string) => within(quadro).getByRole('rowheader', { name: rotulo }).closest('tr')!.textContent;
        expect(linha('Resultado')).toContain(formatCurrency(30000));
        expect(linha('Resultado')).toContain(formatCurrency(31000)); // orçado: 100.000 − 38.500 − 30.500
        expect(linha('Margem')).toContain('30,0%');
    });

    it('sem cenário: "sem orçamento" e a tela abre; ano sem lançamento explica', () => {
        montar({}, { scenarios2026: {} });
        expect(screen.getAllByText('sem orçamento').length).toBeGreaterThan(0);
        expect(screen.getByText('Nenhum mês lançado ainda. Comece pelo primeiro mês que já fechou.')).toBeTruthy();
    });

    it('mês futuro avisa que ainda não chegou', () => {
        montar({});
        fireEvent.click(screen.getByRole('button', { name: /^Agosto/ }));
        expect(screen.getByText(/Este mês ainda não chegou/)).toBeTruthy();
    });
});

describe('Lançar o mês — achados das revisões', () => {
    // A moeda tem espaço não separável; o texto do elemento é comparado sem normalizar.
    const exato = (texto: string) => (_: string, el: Element | null) => el?.textContent === texto && ![...(el?.children ?? [])].some(c => c.textContent === texto);

    it('o jeito de lançar não troca sozinho enquanto se digita', () => {
        const { rerender } = montar({ jan: { receitaBruta: 100000, cmv: 30000 } });
        // fev vazio abre em "Linha por linha" (como o último mês lançado).
        expect(screen.getByRole('button', { name: DETALHADO }).getAttribute('aria-pressed')).toBe('true');
        digitar(campo('Receita Bruta Total', 'fevereiro'), '90000');
        planoFalso.tracking2026 = { ...planoFalso.tracking2026, fev: { ...vazio, receitaBruta: 90000 } };
        rerender(<LancarOMes />);
        expect(screen.getByRole('button', { name: DETALHADO }).getAttribute('aria-pressed')).toBe('true');
    });

    it('trava por grupo no resumo: folha lançada trava só as despesas', () => {
        montar({ mar: { receitaBruta: 100000, custosRealizados: 40000, despesasRealizadas: 30000, folha: 25000 } });
        fireEvent.click(screen.getByRole('button', { name: /^Março/ }));
        fireEvent.click(screen.getByRole('button', { name: RAPIDO }));
        expect(campo('Receita bruta').tagName).toBe('INPUT');
        expect(campo('Custos variáveis e impostos').tagName).toBe('INPUT');
        expect(screen.getByLabelText('Despesas fixas realizado em março').tagName).not.toBe('INPUT');
    });

    it('linha por linha: grupo cujo total ainda vem do resumo avisa no cabeçalho', () => {
        montar({ mar: { receitaBruta: 100000, custosRealizados: 40000, despesasRealizadas: 30000, folha: 25000 } });
        fireEvent.click(screen.getByRole('button', { name: /^Março/ }));
        expect(screen.getByText(exato(`O total deste grupo (${formatCurrency(40000)}) ainda vem do jeito rápido (3 números). Ele passa a ser a soma das linhas quando você lançar CMV, comissões ou fretes.`))).toBeTruthy();
        expect(screen.queryByText(/quando você lançar folha/)).toBeNull();
    });

    it('lançado em item removido do orçamento: aviso, sem somar', () => {
        montar({ mar: { receitaBruta: 100000, custom_velho: 300 } });
        fireEvent.click(screen.getByRole('button', { name: /^Março/ }));
        expect(screen.getByText(exato(`Há ${formatCurrency(300)} lançados neste mês em itens que não existem mais no orçamento. Eles não entram no total.`))).toBeTruthy();
    });
});

describe('Lançar o mês — um lugar só para digitar', () => {
    const resultado = (mes: string) => within(screen.getByRole('region', { name: `Resultado de ${mes}` }))
        .getByRole('rowheader', { name: 'Resultado' }).closest('tr')!.textContent;

    it('a escolha do jeito fica no topo do lançamento, com os dois nomes novos', () => {
        montar({});
        const lancamento = screen.getByRole('region', { name: 'Lançamento de janeiro' });
        const botoes = within(lancamento).getAllByRole('button').map(b => b.textContent);
        expect(botoes.slice(0, 2)).toEqual([RAPIDO, DETALHADO]);
    });

    it('mês com só os 3 totais (lançado no Acompanhamento) abre no rápido; trocar de jeito e voltar não grava nem muda o resultado', () => {
        // jan: 90.000 − 40.000 − 30.000 = 20.000
        montar({ jan: { receitaRealizada: 90000, custosRealizados: 40000, despesasRealizadas: 30000 } });
        fireEvent.click(screen.getByRole('button', { name: /^Janeiro/ }));
        expect(screen.getByRole('button', { name: RAPIDO }).getAttribute('aria-pressed')).toBe('true');
        expect(resultado('janeiro')).toContain(formatCurrency(20000));
        fireEvent.click(screen.getByRole('button', { name: DETALHADO }));
        // No detalhado a receita é a mesma (mesma chave) e os grupos avisam que o total ainda vem do jeito rápido.
        expect(campo('Receita Bruta Total', 'janeiro').value).not.toBe('');
        expect(screen.getAllByText(/O total deste grupo .* ainda vem do jeito rápido/, { selector: 'span' })).toHaveLength(2);
        expect(resultado('janeiro')).toContain(formatCurrency(20000));
        fireEvent.click(screen.getByRole('button', { name: RAPIDO }));
        expect(resultado('janeiro')).toContain(formatCurrency(20000));
        expect(planoFalso.updateTracking2026).not.toHaveBeenCalled();
    });

    it('mês lançado linha por linha abre no detalhado; ver no rápido mostra os mesmos totais', () => {
        // jan: 100.000 − (8.000 + 30.000) − 20.000 = 42.000
        montar({ jan: { receitaBruta: 100000, impostos: 8000, cmv: 30000, folha: 20000 } });
        fireEvent.click(screen.getByRole('button', { name: /^Janeiro/ }));
        expect(screen.getByRole('button', { name: DETALHADO }).getAttribute('aria-pressed')).toBe('true');
        expect(resultado('janeiro')).toContain(formatCurrency(42000));
        fireEvent.click(screen.getByRole('button', { name: RAPIDO }));
        expect(screen.getByLabelText('Custos variáveis e impostos realizado em janeiro').textContent).toBe(formatCurrency(38000));
        expect(resultado('janeiro')).toContain(formatCurrency(42000));
        expect(planoFalso.updateTracking2026).not.toHaveBeenCalled();
    });
});

describe('Lançar o mês — editar depois de trocar de jeito', () => {
    const resultado = (mes: string) => within(screen.getByRole('region', { name: `Resultado de ${mes}` }))
        .getByRole('rowheader', { name: 'Resultado' }).closest('tr')!.textContent;
    const exato = (texto: string) => (_: string, el: Element | null) => el?.textContent === texto && ![...(el?.children ?? [])].some(c => c.textContent === texto);
    const jan = { receitaRealizada: 90000, custosRealizados: 40000, despesasRealizadas: 30000 };

    it('(a) lançado no rápido com 40.000 de custos; no detalhado, CMV 10.000: a tela diz os dois números e os 40.000 ficam gravados', () => {
        const { rerender } = montar({ jan });
        fireEvent.click(screen.getByRole('button', { name: /^Janeiro/ }));
        fireEvent.click(screen.getByRole('button', { name: DETALHADO }));
        digitar(campo('CMV', 'janeiro'), '10000');
        expect(planoFalso.updateTracking2026.mock.calls).toEqual([['jan', 'cmv', '10000']]);
        planoFalso.tracking2026 = { jan: { ...vazio, ...jan, cmv: 10000 } };
        rerender(<LancarOMes />);
        expect(screen.getByText(exato(`O total de custos do mês era ${formatCurrency(40000)} pelo jeito rápido; passa a ser ${formatCurrency(10000)}, a soma das linhas. Os ${formatCurrency(40000)} continuam guardados: apagar as linhas volta ao total do jeito rápido.`))).toBeTruthy();
        // 90.000 − 10.000 − 30.000
        expect(resultado('janeiro')).toContain(formatCurrency(50000));
        expect(planoFalso.tracking2026.jan.custosRealizados).toBe(40000);
    });

    it('(b) apagar a linha digitada devolve o total do jeito rápido', () => {
        const { rerender } = montar({ jan: { ...jan, cmv: 10000 } });
        fireEvent.click(screen.getByRole('button', { name: /^Janeiro/ }));
        expect(screen.getByRole('button', { name: DETALHADO }).getAttribute('aria-pressed')).toBe('true');
        digitar(campo('CMV', 'janeiro'), '');
        expect(planoFalso.updateTracking2026).toHaveBeenCalledWith('jan', 'cmv', '');
        planoFalso.tracking2026 = { jan: { ...vazio, ...jan, cmv: null } };
        rerender(<LancarOMes />);
        // 90.000 − 40.000 − 30.000, e o aviso volta a dizer que o total vem do jeito rápido.
        expect(resultado('janeiro')).toContain(formatCurrency(20000));
        expect(screen.getAllByText(/ainda vem do jeito rápido/, { selector: 'span' }).length).toBeGreaterThan(0);
    });
});
