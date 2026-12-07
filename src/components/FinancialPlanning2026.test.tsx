import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const { planoFalso } = vi.hoisted(() => ({ planoFalso: {} as any }));

vi.mock('../hooks/usePlanData', () => ({ usePlan: () => planoFalso }));
// A aba de investimentos tem teste próprio; aqui só importam os rótulos do ano.
vi.mock('./InvestimentosFinanciamentos2026', () => ({ default: () => null }));

import FinancialPlanning2026 from './FinancialPlanning2026';
import { MONTHS } from '../types';
import { calcularPlanoFinanceiro2026 } from '../utils/calculos/planoFinanceiro';

Object.assign(planoFalso, {
    anoPlano: 2027,
    anoBase: 2026,
    planData: { financialPlan2026: { dre: {}, dfc: {}, bp: {} } },
    baseScenario: 'Conservador',
    calculateFinancialPlan2026: vi.fn(),
    setBaseScenario: vi.fn(),
});

// Sem globals no Vitest, o Testing Library não desmonta sozinho entre os testes.
afterEach(cleanup);

describe('FinancialPlanning2026 — anos do plano aberto', () => {
    it('no plano 2027, a DRE totaliza 2027 e nada cita 2025', () => {
        const { container } = render(<FinancialPlanning2026 />);
        expect(container.textContent).toMatch(/Planejamento Financeiro 2027/);
        expect(container.textContent).toMatch(/Total 2027/);
        expect(container.textContent).not.toMatch(/2025/);
    });

    it('no plano 2027, o balanço mostra o saldo de Dez/27', () => {
        const { container } = render(<FinancialPlanning2026 />);
        fireEvent.click(screen.getByRole('button', { name: '4. Balanço' }));
        expect(container.textContent).toMatch(/Saldo Dez\/27/);
        expect(container.textContent).not.toMatch(/Dez\/26/);
    });

    it('no plano 2027, a dica do balanço cita a coluna "Saldo Dez/27" sem código no texto', () => {
        const { container } = render(<FinancialPlanning2026 />);
        fireEvent.click(screen.getByRole('button', { name: '4. Balanço' }));
        const dica = screen.getByText('Dica de Visualização:').closest('p')!;
        expect(dica.textContent).toContain('"Saldo Dez/27"');
        expect(container.textContent).not.toContain('{String(');
        expect(container.textContent).not.toContain('slice(');
    });
});

describe('FinancialPlanning2026 — de onde vem e a aba de investimentos', () => {
    it('a faixa do topo diz de onde vêm a DRE, o caixa e o balanço, sem citar o ano base', () => {
        const irPara = vi.fn();
        const { container } = render(<FinancialPlanning2026 onIrPara={irPara} />);
        expect(container.textContent).toMatch(/o orçamento do cenário escolhido vira DRE/);
        fireEvent.click(screen.getByRole('button', { name: 'Ver Cenários' }));
        expect(irPara).toHaveBeenCalledWith('scenario-planning');
        expect(container.textContent).not.toMatch(/2025/);
    });

    it('a aba de digitar se chama "1. O que vai acontecer em 2027" e abre sozinha quando um atalho pede', () => {
        const { unmount } = render(<FinancialPlanning2026 />);
        expect(screen.getByRole('button', { name: '1. O que vai acontecer em 2027' })).toBeTruthy();
        expect(screen.getByText(/Resultado \(DRE\): o que sobra/)).toBeTruthy();
        unmount();
        render(<FinancialPlanning2026 abaInicial="investimentos" />);
        expect(screen.queryByText(/Resultado \(DRE\): o que sobra/)).toBeNull();
    });
});

const mesesIguais = (v: number) => MONTHS.reduce((acc, m) => ({ ...acc, [m]: v }), {} as Record<string, number>);
const mesesCrescendo = (inicio: number, passo: number) =>
    MONTHS.reduce((acc, m, i) => ({ ...acc, [m]: inicio + passo * i }), {} as Record<string, number>);
const linhaDaTabela = (rotulo: string) => screen.getByText(rotulo).closest('tr')!;

describe('FinancialPlanning2026 — o plano financeiro que fecha', () => {
    afterEach(() => {
        planoFalso.planData = { financialPlan2026: { dre: {}, dfc: {}, bp: {} } };
    });

    it('abas em português simples, o botão de atualizar e o bloco "Como ler"', () => {
        const { container } = render(<FinancialPlanning2026 />);
        ['2. Resultado (DRE)', '3. Fluxo de caixa', '4. Balanço'].forEach(nome => expect(screen.getByRole('button', { name: nome })).toBeTruthy());
        expect(screen.getByRole('button', { name: 'Atualizar o planejamento financeiro' })).toBeTruthy();
        expect(container.textContent).toMatch(/Como ler/);
        expect(container.textContent).toMatch(/O resultado mostra se sobra dinheiro/);
        expect(container.textContent).toMatch(/O fluxo de caixa mostra quando o dinheiro entra e sai/);
        expect(container.textContent).toMatch(/O balanço mostra o que a empresa tem e deve no fim de cada mês/);
    });

    it('a DRE usa os rótulos novos e diz de onde vem cada linha', () => {
        render(<FinancialPlanning2026 />);
        expect(screen.getByText('(=) Resultado da operação (EBITDA)')).toBeTruthy();
        expect(screen.getByText('(-) Custos variáveis (o que foi vendido, comissões e fretes)')).toBeTruthy();
        expect(screen.getByText('(-) Administrativo e outras despesas fixas')).toBeTruthy();
        expect(screen.getByText('(-) Juros de empréstimos')).toBeTruthy();
        expect(screen.getByText('custo do que foi vendido (CMV) + comissões + fretes do cenário')).toBeTruthy();
    });

    it('fluxo de caixa: na coluna do ano, o caixa do início é o de janeiro e o do fim é o de dezembro', () => {
        planoFalso.planData = { financialPlan2026: { dre: {}, bp: {}, dfc: {
            saldoInicialCaixa: mesesCrescendo(1650000, 10000),
            saldoFinalCaixa: mesesCrescendo(1660000, 10000),
            variacaoCaixa: mesesIguais(10000),
        } } };
        render(<FinancialPlanning2026 />);
        fireEvent.click(screen.getByRole('button', { name: '3. Fluxo de caixa' }));
        expect(linhaDaTabela('Caixa no início do mês').textContent).toMatch(/1\.650\.000,00/);
        expect(linhaDaTabela('Caixa no início do mês').textContent).not.toMatch(/20\.460\.000/);
        expect(linhaDaTabela('(=) Caixa no fim do mês').textContent).toMatch(/1\.770\.000,00/);
        expect(linhaDaTabela('(=) Variação do caixa no mês').textContent).toMatch(/120\.000,00/);
        expect(screen.getByText('(±) Contas a receber')).toBeTruthy();
        expect(screen.getByText('(-) Retirada de lucros dos sócios')).toBeTruthy();
    });

    it('balanço com diferença maior que R$ 1 mostra a faixa vermelha; até R$ 1, não', () => {
        planoFalso.planData = { financialPlan2026: { dre: {}, dfc: {}, bp: { conferencia: { ...mesesIguais(0), mar: 1234.5 } } } };
        const { unmount } = render(<FinancialPlanning2026 />);
        fireEvent.click(screen.getByRole('button', { name: '4. Balanço' }));
        expect(screen.getByRole('alert').textContent).toMatch(/O balanço não fecha: diferença de R\$\s1\.234,50\. Avise o suporte\./);
        expect(screen.getByText('Conferência (tem de dar zero)')).toBeTruthy();
        expect(screen.getByText('Patrimônio no início do ano e aportes')).toBeTruthy();
        expect(screen.getByText('Lucros do ano que ficaram na empresa')).toBeTruthy();
        unmount();
        planoFalso.planData = { financialPlan2026: { dre: {}, dfc: {}, bp: { conferencia: { ...mesesIguais(0), mar: 0.5 } } } };
        render(<FinancialPlanning2026 />);
        fireEvent.click(screen.getByRole('button', { name: '4. Balanço' }));
        expect(screen.queryByText(/O balanço não fecha/)).toBeNull();
    });

    it('o cabeçalho não tem número fixo e as abas seguem a ordem de digitar e depois ler', () => {
        const { container } = render(<FinancialPlanning2026 />);
        expect(container.querySelector('h1')!.textContent).toBe('Planejamento Financeiro 2027');
        const abas = Array.from(container.querySelectorAll('nav[aria-label="Abas"] button')).map(b => b.textContent);
        expect(abas).toEqual(['1. O que vai acontecer em 2027', '2. Resultado (DRE)', '3. Fluxo de caixa', '4. Balanço']);
    });

    it('os quatro cartões do topo leem as mesmas linhas das tabelas; caixa negativo mostra a faixa vermelha com o mês', () => {
        const caixa = { ...mesesIguais(5000), mar: -2500, abr: -800, dez: 7000 };
        planoFalso.planData = { financialPlan2026: {
            dre: { lucroLiquido: mesesIguais(1000) },
            dfc: { saldoFinalCaixa: caixa },
            bp: { emprestimosCurtoPrazo: { ...mesesIguais(0), dez: 300 }, emprestimosLongoPrazo: { ...mesesIguais(0), dez: 700 } },
        } };
        render(<FinancialPlanning2026 />);
        const cartao = (titulo: string) => screen.getByText(titulo).closest('[data-cartao]')!.textContent;
        expect(cartao('Sobra no ano (lucro líquido)')).toMatch(/12\.000,00/);
        expect(cartao('Caixa no fim do ano')).toMatch(/7\.000,00/);
        expect(cartao('Menor caixa do ano (mês)')).toMatch(/-R\$\s2\.500,00/);
        expect(cartao('Menor caixa do ano (mês)')).toMatch(/Março/);
        expect(cartao('Dívida no fim do ano')).toMatch(/1\.000,00/);
        expect(screen.getByText(/Em Março o caixa fica negativo em R\$\s2\.500,00: reveja prazos, retirada ou empréstimo\./)).toBeTruthy();
    });

    it('plano ainda não calculado: cartões com "—", sem faixa vermelha', () => {
        render(<FinancialPlanning2026 />);
        expect(screen.getByText('Caixa no fim do ano').closest('[data-cartao]')!.textContent).toMatch(/—/);
        expect(screen.queryByText(/o caixa fica negativo/)).toBeNull();
    });

    it('"Ver: por trimestre" soma o fluxo e pega o último mês do saldo; "só o ano" deixa uma coluna', () => {
        planoFalso.planData = { financialPlan2026: { dre: {}, bp: {}, dfc: {
            variacaoCaixa: { ...mesesIguais(0), jan: 10, fev: 20, mar: 30 },
            saldoInicialCaixa: { ...mesesIguais(0), jan: 90, fev: 100, mar: 120 },
            saldoFinalCaixa: { ...mesesIguais(0), jan: 100, fev: 120, mar: 150 },
        } } };
        render(<FinancialPlanning2026 />);
        fireEvent.click(screen.getByRole('button', { name: '3. Fluxo de caixa' }));
        fireEvent.change(screen.getByLabelText('Ver:'), { target: { value: 'trimestre' } });
        expect(screen.getByRole('columnheader', { name: '1º trimestre' })).toBeTruthy();
        const celulas = (rotulo: string) => Array.from(linhaDaTabela(rotulo).querySelectorAll('td')).map(td => td.textContent);
        // [rótulo, total do ano, 1º tri, 2º, 3º, 4º]
        expect(celulas('(=) Variação do caixa no mês')[2]).toMatch(/R\$\s60,00/);
        expect(celulas('(=) Caixa no fim do mês')[2]).toMatch(/R\$\s150,00/);
        expect(celulas('Caixa no início do mês')[2]).toMatch(/R\$\s90,00/);
        fireEvent.change(screen.getByLabelText('Ver:'), { target: { value: 'ano' } });
        expect(celulas('(=) Variação do caixa no mês')).toHaveLength(2);
    });

    it('valor negativo aparece em vermelho, com o sinal', () => {
        planoFalso.planData = { financialPlan2026: { dfc: {}, bp: {}, dre: { lucroLiquido: { ...mesesIguais(0), jan: -50 } } } };
        render(<FinancialPlanning2026 />);
        const celula = Array.from(linhaDaTabela('(=) Lucro líquido').querySelectorAll('td')).find(td => /-R\$\s50,00/.test(td.textContent!))!;
        expect(celula.className).toMatch(/text-red/);
    });

    it('conta gravada diferente da recalculada mostra o aviso; igual, não', () => {
        const projecao = { receitaBruta: mesesIguais(100000), cmv: mesesIguais(40000) };
        const investment = { workingCapital: {}, financing: { saldoCaixaFinal2025: 1000 } };
        const investment2026 = { investimentos: [], emprestimos: [], aportes: [], jurosDividaAtualPct: null };
        Object.assign(planoFalso, { scenarios2026: { Conservador: { projection: projecao } }, taxes: { regimeTributario: 'Simples Nacional', simplesNacional: 6 } });
        const atual = calcularPlanoFinanceiro2026(projecao as any, planoFalso.taxes, investment as any, investment2026 as any, undefined);
        planoFalso.planData = { investment, investment2026, financialPlan2026: atual };
        const { unmount } = render(<FinancialPlanning2026 />);
        expect(screen.queryByText(/Estes números são de antes da sua última mudança/)).toBeNull();
        unmount();
        planoFalso.planData = { investment, investment2026, financialPlan2026: { ...atual, dre: { ...atual.dre, receitaBruta: mesesIguais(90000) } } };
        render(<FinancialPlanning2026 />);
        expect(screen.getByText('Estes números são de antes da sua última mudança. Clique em Atualizar.')).toBeTruthy();
        delete planoFalso.scenarios2026;
        delete planoFalso.taxes;
    });
});

describe('FinancialPlanning2026 — faixa "Fechar a meta"', () => {
    it('meta que não fecha: faixa âmbar no topo, com o atalho; nada é bloqueado', () => {
        const antes = planoFalso.planData;
        planoFalso.planData = {
            ...antes,
            financialSheet: { receitaBruta: { values2025: { jan: 20_000_000 } } },
            commercialPlanning: { demandPlanning: { channels: [{ id: 'a', name: 'Site', budget: 0, leads: 1, expectedRevenue: 15_000_000 }] } },
        };
        planoFalso.goals2026 = { financeiras: { metaReceita: { jan: 26_000_000 } } };
        const irPara = vi.fn();
        render(<FinancialPlanning2026 onIrPara={irPara} />);
        expect(screen.getByText('A meta ainda não fecha com o que você planejou. Decida como fechar.')).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Fechar a meta' }));
        expect(irPara).toHaveBeenCalledWith('fechar-a-meta');
        expect(screen.getByRole('heading', { name: 'Planejamento Financeiro 2027' })).toBeTruthy();
        planoFalso.planData = antes;
        delete planoFalso.goals2026;
    });
});

describe('FinancialPlanning2026 — o que pode deixar o caixa diferente do real', () => {
    afterEach(() => {
        planoFalso.planData = { financialPlan2026: { dre: {}, dfc: {}, bp: {} } };
    });
    const avisos = () => screen.queryByRole('region', { name: 'O que pode deixar o caixa diferente do real' });

    it('plano sem nada informado: avisa dos saldos estimados, dos impostos no mesmo mês e da retirada em R$ 0', () => {
        render(<FinancialPlanning2026 />);
        const texto = avisos()!.textContent!;
        expect(texto).toMatch(/parte de uma estimativa do que havia a receber \(R\$\s0,00\) e a pagar \(R\$\s0,00\) em 31\/12\/2026/);
        expect(texto).toMatch(/Os impostos saem do caixa no mesmo mês da venda/);
        expect(texto).toMatch(/A retirada de lucros dos sócios está em R\$ 0/);
        expect(texto).not.toMatch(/dívida de longo prazo/);
        expect(texto).not.toMatch(/verba dos canais/);
        // O atalho abre a aba de digitar.
        fireEvent.click(screen.getAllByRole('button', { name: 'Informar na aba 1' })[0]);
        expect(screen.queryByText(/Resultado \(DRE\): o que sobra/)).toBeNull();
    });

    it('tudo informado: a faixa some', () => {
        planoFalso.planData = {
            financialPlan2026: { dre: {}, dfc: {}, bp: {} },
            investment2026: { contasAReceberInicial: 0, contasAPagarInicial: 10, impostosNoMesSeguinte: true, retiradaMensal: 1000 },
        };
        render(<FinancialPlanning2026 />);
        expect(avisos()).toBeNull();
    });

    it('dívida de longo prazo parada e marketing diferente da verba dos canais', () => {
        const irPara = vi.fn();
        planoFalso.planData = {
            financialPlan2026: { dre: { despesasMarketing: mesesIguais(102410) }, dfc: {}, bp: {} },
            investment: { financing: { financiamentoLongoPrazo: 425400 } },
            commercialPlanning: { demandPlanning: { channels: [{ budget: 600000 }, { budget: 400000 }] } },
        };
        render(<FinancialPlanning2026 onIrPara={irPara} />);
        const texto = avisos()!.textContent!;
        expect(texto).toMatch(/A dívida de longo prazo \(R\$\s425\.400,00\) fica parada o ano todo/);
        expect(texto).toMatch(/O marketing do resultado \(R\$\s1\.228\.920,00\) é diferente da verba dos canais \(R\$\s1\.000\.000,00\)/);
        fireEvent.click(screen.getByRole('button', { name: 'Corrigir na Coleta' }));
        expect(irPara).toHaveBeenCalledWith('data-collection', 'investment');
    });

    it('marketing igual à verba dos canais (diferença de centavos): sem aviso', () => {
        planoFalso.planData = {
            financialPlan2026: { dre: { despesasMarketing: mesesIguais(1000000 / 12) }, dfc: {}, bp: {} },
            commercialPlanning: { demandPlanning: { channels: [{ budget: 1000000 }] } },
        };
        render(<FinancialPlanning2026 />);
        expect(avisos()!.textContent).not.toMatch(/verba dos canais/);
    });

    it('fluxo de caixa: lista os meses em que o caixa diminui e o que mais pesa; a linha de impostos a pagar só aparece se existir', () => {
        planoFalso.planData = { financialPlan2026: { dre: {}, bp: {}, dfc: {
            variacaoCaixa: { ...mesesIguais(10), fev: -290788 },
            fci: { ...mesesIguais(0), fev: -300000 },
        } } };
        const { unmount } = render(<FinancialPlanning2026 />);
        fireEvent.click(screen.getByRole('button', { name: '3. Fluxo de caixa' }));
        const lista = screen.getByTestId('meses-de-caixa-menor').textContent!;
        expect(lista).toMatch(/Fevereiro: -R\$\s290\.788,00\. O que mais pesa: investimentos \(-R\$\s300\.000,00\)\./);
        expect(screen.queryByText('(±) Impostos a pagar')).toBeNull();
        unmount();
        planoFalso.planData = { financialPlan2026: { dre: {}, bp: {}, dfc: { variacaoImpostosAPagar: mesesIguais(5) } } };
        render(<FinancialPlanning2026 />);
        fireEvent.click(screen.getByRole('button', { name: '3. Fluxo de caixa' }));
        expect(screen.getByText('(±) Impostos a pagar')).toBeTruthy();
        expect(screen.queryByTestId('meses-de-caixa-menor')).toBeNull();
    });
});
