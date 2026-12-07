import React from 'react';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';

const { planoFalso } = vi.hoisted(() => ({ planoFalso: {} as any }));

vi.mock('../hooks/usePlanData', () => ({ usePlan: () => planoFalso }));

import InvestimentosFinanciamentos2026 from './InvestimentosFinanciamentos2026';

const emprestimo = { id: 'e1', descricao: 'Banco', valor: 100000, mes: 'jan', jurosMensalPct: 2, parcelas: 24 };

const montarPlano = (bloco: Record<string, any> = {}) => {
    Object.assign(planoFalso, {
        anoPlano: 2026,
        anoBase: 2025,
        planData: {
            investment: { financing: { saldoCaixaFinal2025: 0, financiamentoCurtoPrazo: 120000, financiamentoLongoPrazo: 240000 } },
            investment2026: { investimentos: [], emprestimos: [], aportes: [], jurosDividaAtualPct: null, ...bloco },
        },
        updateJurosDividaAtual: vi.fn(),
        addItemInvestimento2026: vi.fn(),
        updateItemInvestimento2026: vi.fn(),
        removeItemInvestimento2026: vi.fn(),
    });
};

describe('InvestimentosFinanciamentos2026', () => {
    beforeEach(() => { for (const k of Object.keys(planoFalso)) delete planoFalso[k]; });
    // Sem globals no Vitest, o Testing Library não desmonta sozinho entre os testes.
    afterEach(cleanup);

    it('mostra as quatro seções e a dívida atual da Coleta', () => {
        montarPlano();
        render(<InvestimentosFinanciamentos2026 />);
        ['Investimentos 2026', 'Empréstimos novos', 'Aportes de sócios', 'Dívida atual (31/12/2025)']
            .forEach(titulo => expect(screen.getByRole('heading', { name: titulo })).toBeTruthy());
        expect(screen.getByText(/120\.000,00/)).toBeTruthy();
        expect(screen.getByText(/240\.000,00/)).toBeTruthy();
    });

    it('juros do empréstimo novo: a Selic prevista vira referência em texto, sem preencher nada', () => {
        montarPlano({ emprestimos: [{ ...emprestimo, jurosMensalPct: null }] });
        planoFalso.planData.economia = {
            buscadoEm: '2025-12-06T15:00:00.000Z', selicHoje: 15, ipca12m: null, dolar: null,
            focus: { ano: 2026, ipca: null, selic: 12, pib: null, cambio: null },
        };
        render(<InvestimentosFinanciamentos2026 />);
        expect(screen.getByText('Referência: a Selic prevista para 2026 é 12% ao ano (0,95% ao mês). Bancos cobram acima disso.')).toBeTruthy();
        expect((screen.getByLabelText('Juros a.m. do empréstimo (%)') as HTMLInputElement).value).toBe('');
        expect(planoFalso.updateItemInvestimento2026).not.toHaveBeenCalled();
    });

    it('sem foto da economia (ou foto estragada): sem a frase da Selic', () => {
        montarPlano();
        planoFalso.planData.economia = 'abc';
        render(<InvestimentosFinanciamentos2026 />);
        expect(screen.queryByText(/Selic prevista/)).toBeNull();
    });

    it('adicionar chama a função de cada lista', () => {
        montarPlano();
        render(<InvestimentosFinanciamentos2026 />);
        fireEvent.click(screen.getByRole('button', { name: 'Adicionar investimento' }));
        fireEvent.click(screen.getByRole('button', { name: 'Adicionar empréstimo' }));
        fireEvent.click(screen.getByRole('button', { name: 'Adicionar aporte' }));
        expect(planoFalso.addItemInvestimento2026.mock.calls).toEqual([['investimentos'], ['emprestimos'], ['aportes']]);
    });

    it('editar valor e mês chama updateItemInvestimento2026', () => {
        montarPlano({ emprestimos: [{ ...emprestimo, valor: null }] });
        render(<InvestimentosFinanciamentos2026 />);
        // O CurrencyInput só entrega o valor ao sair do campo.
        const valor = screen.getByLabelText('Valor do empréstimo');
        fireEvent.focus(valor);
        fireEvent.change(valor, { target: { value: '100000' } });
        fireEvent.blur(valor);
        expect(planoFalso.updateItemInvestimento2026).toHaveBeenCalledWith('emprestimos', 'e1', 'valor', '100000');
        fireEvent.change(screen.getByLabelText('Mês do empréstimo'), { target: { value: 'mar' } });
        expect(planoFalso.updateItemInvestimento2026).toHaveBeenCalledWith('emprestimos', 'e1', 'mes', 'mar');
    });

    // Cada lista sozinha, com valor vazio, para o CurrencyInput aceitar a digitação.
    const listas = [
        {
            lista: 'investimentos', sufixo: 'investimento',
            item: { id: 'i1', descricao: '', valor: null, mes: 'jan', vidaUtilAnos: null },
            numericos: [['Vida útil (anos)', 'vidaUtilAnos', '10']],
        },
        {
            lista: 'emprestimos', sufixo: 'empréstimo',
            item: { id: 'e1', descricao: '', valor: null, mes: 'jan', jurosMensalPct: null, parcelas: null },
            numericos: [['Juros a.m. do empréstimo (%)', 'jurosMensalPct', '1.5'], ['Nº de parcelas', 'parcelas', '36']],
        },
        {
            lista: 'aportes', sufixo: 'aporte',
            item: { id: 'a1', descricao: '', valor: null, mes: 'jan' },
            numericos: [],
        },
    ];

    listas.forEach(({ lista, sufixo, item, numericos }) => {
        it(`${lista}: editar cada campo chama updateItemInvestimento2026 com os argumentos exatos`, () => {
            montarPlano({ [lista]: [item] });
            render(<InvestimentosFinanciamentos2026 />);
            fireEvent.change(screen.getByLabelText(`Descrição do ${sufixo}`), { target: { value: 'Novo' } });
            const valor = screen.getByLabelText(`Valor do ${sufixo}`);
            fireEvent.focus(valor);
            fireEvent.change(valor, { target: { value: '50000' } });
            fireEvent.blur(valor);
            fireEvent.change(screen.getByLabelText(`Mês do ${sufixo}`), { target: { value: 'jun' } });
            numericos.forEach(([rotulo, , digitado]) =>
                fireEvent.change(screen.getByLabelText(rotulo), { target: { value: digitado } }));
            expect(planoFalso.updateItemInvestimento2026.mock.calls).toEqual([
                [lista, item.id, 'descricao', 'Novo'],
                [lista, item.id, 'valor', '50000'],
                [lista, item.id, 'mes', 'jun'],
                ...numericos.map(([, campo, digitado]) => [lista, item.id, campo, digitado]),
            ]);
        });

        it(`${lista}: remover chama removeItemInvestimento2026 com a lista e o id`, () => {
            montarPlano({ [lista]: [item] });
            render(<InvestimentosFinanciamentos2026 />);
            fireEvent.click(screen.getByRole('button', { name: 'Remover' }));
            expect(planoFalso.removeItemInvestimento2026.mock.calls).toEqual([[lista, item.id]]);
        });
    });

    it('empréstimo mostra a parcela calculada', () => {
        montarPlano({ emprestimos: [emprestimo] });
        render(<InvestimentosFinanciamentos2026 />);
        expect(screen.getByRole('columnheader', { name: 'Parcela (R$)' })).toBeTruthy();
        expect(screen.getByText(/5\.287,11/)).toBeTruthy();
    });

    it('empréstimo sem nº de parcelas mostra o aviso', () => {
        montarPlano({ emprestimos: [{ ...emprestimo, parcelas: null }] });
        render(<InvestimentosFinanciamentos2026 />);
        expect(screen.getByText('Informe o nº de parcelas')).toBeTruthy();
    });

    it('juros da dívida atual chama updateJurosDividaAtual', () => {
        montarPlano();
        render(<InvestimentosFinanciamentos2026 />);
        fireEvent.change(screen.getByLabelText('Juros médios a.m. da dívida atual (%)'), { target: { value: '1.5' } });
        expect(planoFalso.updateJurosDividaAtual).toHaveBeenCalledWith('1.5');
    });
});

describe('InvestimentosFinanciamentos2026 — retirada e prazos do capital de giro', () => {
    beforeEach(() => { for (const k of Object.keys(planoFalso)) delete planoFalso[k]; });
    afterEach(cleanup);

    const comExtras = (bloco: Record<string, any> = {}, workingCapital: Record<string, any> = {}) => {
        montarPlano(bloco);
        planoFalso.planData.investment.workingCapital = workingCapital;
        planoFalso.updateRetiradaMensal = vi.fn();
        planoFalso.updateInvestmentData = vi.fn();
    };

    it('retirada de lucros: mostra o valor, explica e grava pelo atualizador', () => {
        comExtras({ retiradaMensal: null });
        const { container } = render(<InvestimentosFinanciamentos2026 />);
        expect(container.textContent).toMatch(/Sai do caixa todo mês e não entra no resultado\./);
        const campo = screen.getByLabelText('Retirada de lucros dos sócios por mês (R$)');
        fireEvent.focus(campo);
        fireEvent.change(campo, { target: { value: '40000' } });
        fireEvent.blur(campo);
        expect(planoFalso.updateRetiradaMensal).toHaveBeenCalledWith('40000');
    });

    it('os três prazos aparecem com o valor da Coleta e gravam pelo mesmo atualizador', () => {
        comExtras({}, { prazoMedioRecebimento: 30, prazoMedioEstocagem: 0, prazoMedioPagamento: null });
        const { container } = render(<InvestimentosFinanciamentos2026 />);
        expect(container.textContent).toMatch(/0 = à vista \/ sem estoque/);
        expect((screen.getByLabelText('Prazo médio de recebimento (dias)') as HTMLInputElement).value).toBe('30');
        expect((screen.getByLabelText('Prazo médio de estoque (dias)') as HTMLInputElement).value).toBe('0');
        expect((screen.getByLabelText('Prazo médio de pagamento (dias)') as HTMLInputElement).value).toBe('');
        fireEvent.change(screen.getByLabelText('Prazo médio de recebimento (dias)'), { target: { value: '45' } });
        fireEvent.change(screen.getByLabelText('Prazo médio de estoque (dias)'), { target: { value: '10' } });
        fireEvent.change(screen.getByLabelText('Prazo médio de pagamento (dias)'), { target: { value: '28' } });
        expect(planoFalso.updateInvestmentData.mock.calls).toEqual([
            ['workingCapital', 'prazoMedioRecebimento', '45'],
            ['workingCapital', 'prazoMedioEstocagem', '10'],
            ['workingCapital', 'prazoMedioPagamento', '28'],
        ]);
    });
});

describe('InvestimentosFinanciamentos2026 — passar pelo prazo sem digitar não grava', () => {
    beforeEach(() => { for (const k of Object.keys(planoFalso)) delete planoFalso[k]; });
    afterEach(cleanup);

    for (const valor of [0, 30]) {
        it(`com ${valor} nos três prazos: foco e saída sem digitar não chamam a gravação`, () => {
            montarPlano();
            planoFalso.planData.investment.workingCapital = { prazoMedioRecebimento: valor, prazoMedioEstocagem: valor, prazoMedioPagamento: valor };
            planoFalso.updateInvestmentData = vi.fn();
            planoFalso.updateRetiradaMensal = vi.fn();
            render(<InvestimentosFinanciamentos2026 />);
            for (const r of ['Prazo médio de recebimento (dias)', 'Prazo médio de estoque (dias)', 'Prazo médio de pagamento (dias)']) {
                const campo = screen.getByLabelText(r);
                fireEvent.focus(campo);
                fireEvent.blur(campo);
            }
            expect(planoFalso.updateInvestmentData).not.toHaveBeenCalled();
        });
    }
});

describe('InvestimentosFinanciamentos2026 — de onde vem e para onde vai', () => {
    beforeEach(() => { for (const k of Object.keys(planoFalso)) delete planoFalso[k]; });
    afterEach(cleanup);

    it('título do ano do plano, a frase de para que serve e o resumo do que vem e vai', () => {
        montarPlano();
        const { container } = render(<InvestimentosFinanciamentos2026 />);
        expect(screen.getByRole('heading', { name: 'Investimentos e financiamentos de 2026' })).toBeTruthy();
        expect(container.textContent).toMatch(/É aqui que entra tudo o que você vai comprar ou financiar no ano\./);
        expect(container.textContent).toMatch(/as ações do Plano de Ação que têm custo e foram levadas para cá/);
        expect(container.textContent).toMatch(/a situação de 31\/12\/2025 \(caixa e dívidas\), da Coleta de Dados/);
        expect(container.textContent).not.toMatch(/só como referência/);
        expect(container.textContent).toMatch(/cada investimento vira depreciação/);
    });

    it('os atalhos levam ao Plano de Ação e à Coleta de Dados', () => {
        montarPlano();
        const irPara = vi.fn();
        render(<InvestimentosFinanciamentos2026 onIrPara={irPara} />);
        fireEvent.click(screen.getByRole('button', { name: 'Ver Plano de Ação' }));
        expect(irPara).toHaveBeenLastCalledWith('action-plan');
        fireEvent.click(screen.getByRole('button', { name: 'Ver Coleta de Dados' }));
        // Abre a Coleta já na aba Caixa e dívidas.
        expect(irPara).toHaveBeenLastCalledWith('data-collection', 'investment');
    });

    it('no topo: o que entra aqui é o ano do plano; a foto de 31/12 do ano base vem da Coleta, com atalho', () => {
        montarPlano();
        const irPara = vi.fn();
        const { container } = render(<InvestimentosFinanciamentos2026 onIrPara={irPara} />);
        expect(container.textContent).toMatch(/Aqui entra o que vai acontecer em 2026\. A situação de 31\/12\/2025 \(caixa e dívidas\) vem da Coleta\./);
        fireEvent.click(screen.getByRole('button', { name: 'Ver caixa e dívidas na Coleta' }));
        expect(irPara).toHaveBeenLastCalledWith('data-collection', 'investment');
    });

    it('a dívida atual (só leitura) tem o atalho "Corrigir na Coleta"', () => {
        montarPlano();
        const irPara = vi.fn();
        render(<InvestimentosFinanciamentos2026 onIrPara={irPara} />);
        fireEvent.click(screen.getByRole('button', { name: 'Corrigir na Coleta' }));
        expect(irPara).toHaveBeenLastCalledWith('data-collection', 'investment');
    });

    it('os prazos dizem que são o mesmo número da Coleta', () => {
        montarPlano();
        const { container } = render(<InvestimentosFinanciamentos2026 />);
        expect(container.textContent).toMatch(/É o mesmo número da Coleta: mudar aqui muda lá\./);
    });
});

describe('InvestimentosFinanciamentos2026 — saldos de 31/12 e quando os impostos saem do caixa', () => {
    beforeEach(() => { for (const k of Object.keys(planoFalso)) delete planoFalso[k]; });
    afterEach(cleanup);

    const montar = (bloco: Record<string, any> = {}) => {
        montarPlano(bloco);
        // Dezembro do ano base: receita 100 mil, CMV 40 mil; prazos 30 e 15 dias → a receber 100 mil, a pagar 20 mil.
        planoFalso.planData.investment.workingCapital = { prazoMedioRecebimento: 30, prazoMedioEstocagem: 0, prazoMedioPagamento: 15 };
        planoFalso.planData.financialSheet = { receitaBruta: { values2025: { dez: 100000 } }, cmv: { values2025: { dez: 40000 } } };
        planoFalso.updateSaldoInicialDoGiro = vi.fn();
        planoFalso.updateImpostosNoMesSeguinte = vi.fn();
    };

    it('vazio: mostra a estimativa que a conta usa e grava o saldo digitado', () => {
        montar();
        const { container } = render(<InvestimentosFinanciamentos2026 />);
        expect(screen.getByRole('heading', { name: 'A receber e a pagar em 31/12/2025' })).toBeTruthy();
        expect(container.textContent).toMatch(/Sem preencher, o sistema usa a estimativa pelos prazos: R\$\s100\.000,00\./);
        expect(container.textContent).toMatch(/Sem preencher, o sistema usa a estimativa pelos prazos: R\$\s20\.000,00\./);
        const campo = screen.getByLabelText('A receber de clientes (R$)');
        fireEvent.focus(campo);
        fireEvent.change(campo, { target: { value: '300000' } });
        fireEvent.blur(campo);
        expect(planoFalso.updateSaldoInicialDoGiro).toHaveBeenCalledWith('contasAReceberInicial', '300000');
    });

    it('saldo informado (até R$ 0): diz que é o saldo real e mostra a estimativa ao lado', () => {
        montar({ contasAReceberInicial: 300000, contasAPagarInicial: 0 });
        const { container } = render(<InvestimentosFinanciamentos2026 />);
        expect(container.textContent).toMatch(/Você informou o saldo real\. A estimativa pelos prazos seria R\$\s100\.000,00\./);
        expect(container.textContent).toMatch(/Você informou o saldo real\. A estimativa pelos prazos seria R\$\s20\.000,00\./);
        expect(container.textContent).not.toMatch(/Sem preencher, o sistema/);
    });

    it('saldo de R$ 0 informado: passar pelo campo sem digitar não apaga o saldo', () => {
        montar({ contasAReceberInicial: 0, contasAPagarInicial: 0 });
        render(<InvestimentosFinanciamentos2026 />);
        for (const rotulo of ['A receber de clientes (R$)', 'A pagar a fornecedores (R$)']) {
            const campo = screen.getByLabelText(rotulo);
            fireEvent.focus(campo);
            fireEvent.blur(campo);
        }
        expect(planoFalso.updateSaldoInicialDoGiro).not.toHaveBeenCalled();
    });

    it('sem saldo informado (ou R$ 0), não há o que distribuir pelos meses', () => {
        montar({ contasAReceberInicial: 0 });
        render(<InvestimentosFinanciamentos2026 />);
        expect(screen.queryByRole('group', { name: 'Em que mês os clientes pagam esse saldo' })).toBeNull();
        expect(screen.queryByRole('group', { name: 'Em que mês você paga esse saldo' })).toBeNull();
    });

    it('com saldo: 12 meses para distribuir, o que falta vai para janeiro e a digitação grava o mês', () => {
        montar({ contasAReceberInicial: 300000, contasAReceberInicialPorMes: { fev: 150000 } });
        planoFalso.updateSaldoInicialPorMes = vi.fn();
        render(<InvestimentosFinanciamentos2026 />);
        const grupo = screen.getByRole('group', { name: 'Em que mês os clientes pagam esse saldo' });
        expect(grupo.querySelectorAll('input')).toHaveLength(12);
        expect(grupo.textContent).toMatch(/Falta distribuir R\$\s150\.000,00: entra em janeiro/);
        const marco = screen.getByLabelText('Em que mês os clientes pagam esse saldo: Março');
        fireEvent.focus(marco);
        fireEvent.change(marco, { target: { value: '50000' } });
        fireEvent.blur(marco);
        expect(planoFalso.updateSaldoInicialPorMes).toHaveBeenCalledWith('contasAReceberInicialPorMes', 'mar', '50000');
    });

    it('meses somando mais que o saldo: avisa quanto passa; tudo distribuído: diz que está completo', () => {
        montar({
            contasAReceberInicial: 100, contasAReceberInicialPorMes: { jan: 60, fev: 60 },
            contasAPagarInicial: 100, contasAPagarInicialPorMes: { jan: 40, mar: 60 },
        });
        render(<InvestimentosFinanciamentos2026 />);
        expect(screen.getByRole('alert').textContent).toMatch(/Os meses somam R\$\s20,00 a mais que o saldo/);
        expect(screen.getByRole('group', { name: 'Em que mês você paga esse saldo' }).textContent).toMatch(/O saldo todo está distribuído pelos meses\./);
    });

    it('impostos no mês seguinte: desmarcado por padrão, e o clique grava', () => {
        montar();
        const { container } = render(<InvestimentosFinanciamentos2026 />);
        const caixa = screen.getByRole('checkbox', { name: /Pago os impostos da venda no mês seguinte/ }) as HTMLInputElement;
        expect(caixa.checked).toBe(false);
        expect(container.textContent).toMatch(/Marcar não muda o lucro: muda só o mês em que o dinheiro sai\./);
        fireEvent.click(caixa);
        expect(planoFalso.updateImpostosNoMesSeguinte).toHaveBeenCalledWith(true);
    });
});
