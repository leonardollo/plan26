import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { formatCurrency } from '../../utils/formatters';

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const mesesIguais = (valor: number) => Object.fromEntries(MESES.map(m => [m, valor]));

const { planoFalso } = vi.hoisted(() => ({ planoFalso: {} as any }));

vi.mock('../../hooks/usePlanData', () => ({ usePlan: () => planoFalso }));

import ReportPreview from './ReportPreview';

const montarPlano = (taxes: Record<string, unknown>, ebitdaMensal2025: number, dre: Record<string, unknown> = {}) =>
    Object.assign(planoFalso, {
        taxes,
        baseScenario: 'Conservador',
        planData: {
            companyProfile: { name: 'Empresa X', industry: 'Varejo' },
            analysis: { planReportAnalysis: '', diagnosisReportAnalysis: '' },
            actionPlan: [],
            productPortfolio: [],
            okrsAndKpis: { okrs: [] },
            marketAnalysis: {
                swot: { strengths: '', weaknesses: '', opportunities: '', threats: '' },
                blueOcean: { factors: [], fourActions: {} },
            },
            commercialPlanning: { salesFunnel: {}, demandPlanning: { channels: [] } },
            financialSheet: { receitaBruta: { values2025: mesesIguais(100000) } },
            financialPlan2026: { dre, dfc: {}, bp: {} },
        },
        goals2026: {
            financeiras: { metaReceita: {} },
            comerciais: { metaNumClientes: {} },
            pessoas: {},
            objetivosEstrategicos: {},
        },
        summary2025: {
            receitaTotal: 0,
            receitaBrutaTotal: 1200000,
            ebitda: ebitdaMensal2025 * 12,
            monthlySummary: MESES.map(m => ({ month: m, receita: 100000, ebitda: ebitdaMensal2025 })),
        },
    });

// Sem globals no Vitest, o Testing Library não desmonta sozinho entre os testes.
afterEach(cleanup);

const linhaDoComparativo = (rotulo: string) =>
    screen.getAllByText(rotulo).map(el => el.closest('tr')).find(tr => tr && tr.querySelectorAll('td').length === 4)!;

describe('ReportPreview — números do relatório do plano', () => {
    it('despesas fixas da DRE: folha 30 mil + operacionais 10 mil = 40 mil, e não 0', () => {
        montarPlano({ regimeTributario: 'Simples Nacional', simplesNacional: 6 }, 50000,
            { despesasFolha: { jan: 30000 }, despesasOperacionais: { jan: 10000 } });
        render(<ReportPreview reportType="plan" onClose={() => {}} />);
        const linha = screen.getByText('(-) Despesas Fixas').closest('tr')!;
        const celulas = linha.querySelectorAll('td');
        expect(celulas[1].textContent).toBe(formatCurrency(40000));
        expect(celulas[celulas.length - 1].textContent).toBe(formatCurrency(40000));
    });

    it('custos variáveis da DRE somam os personalizados: CMV 30 mil + outros 5 mil = 35 mil, e líquida − custos = lucro bruto', () => {
        montarPlano({ regimeTributario: 'Simples Nacional', simplesNacional: 6 }, 50000, {
            receitaLiquida: { jan: 94000 }, custosVariaveis: { jan: 30000 },
            outrosCustosVariaveis: { jan: 5000 }, lucroBruto: { jan: 59000 },
        });
        render(<ReportPreview reportType="plan" onClose={() => {}} />);
        const celulas = screen.getByText('(-) Custos Variáveis').closest('tr')!.querySelectorAll('td');
        expect(celulas[1].textContent).toBe(formatCurrency(35000));
        expect(celulas[celulas.length - 1].textContent).toBe(formatCurrency(35000));
        const jan = (rotulo: string) => screen.getByText(rotulo).closest('tr')!.querySelectorAll('td')[1].textContent;
        expect(jan('(=) Receita Líquida')).toBe(formatCurrency(94000));
        expect(jan('(=) Lucro Bruto')).toBe(formatCurrency(94000 - 35000));
    });

    it('fluxo de caixa do relatório: linhas do método indireto; total do caixa do início = janeiro, do fim = dezembro', () => {
        montarPlano({ regimeTributario: 'Simples Nacional', simplesNacional: 6 }, 50000);
        const crescendo = (inicio: number) => Object.fromEntries(MESES.map((m, i) => [m, inicio + 10000 * i]));
        planoFalso.planData.financialPlan2026.dfc = {
            lucroLiquido: mesesIguais(12000), variacaoContasAReceber: mesesIguais(-2000), fco: mesesIguais(10000),
            saldoInicialCaixa: crescendo(1650000), saldoFinalCaixa: crescendo(1660000),
        };
        render(<ReportPreview reportType="plan" onClose={() => {}} />);
        const total = (rotulo: string) => {
            const celulas = screen.getByText(rotulo).closest('tr')!.querySelectorAll('td');
            return celulas[celulas.length - 1].textContent;
        };
        expect(total('Caixa no início do mês')).toBe(formatCurrency(1650000));
        expect(total('(=) Caixa no fim do mês')).toBe(formatCurrency(1770000));
        expect(total('(±) Contas a receber')).toBe(formatCurrency(-24000));
        expect(total('(=) Caixa da operação (FCO, fluxo de caixa operacional)')).toBe(formatCurrency(120000));
        expect(screen.queryByText('Entradas')).toBeNull();
    });

    it('faturamento por pessoa ao lado do custo por colaborador: no ano e por mês; sem equipe, pede a equipe', () => {
        montarPlano({ regimeTributario: 'Simples Nacional', simplesNacional: 6 }, 50000);
        planoFalso.summary2025.faturamentoPorPessoa = 20000000 / 48;
        const { unmount } = render(<ReportPreview reportType="diagnosis" onClose={() => {}} />);
        const cartao = screen.getByText('Faturamento por pessoa (R$/pessoa no ano)').parentElement!;
        expect(cartao.textContent).toContain(formatCurrency(20000000 / 48));
        expect(cartao.textContent).toContain(`${formatCurrency(20000000 / 48 / 12)} por mês`);
        unmount();
        planoFalso.summary2025.faturamentoPorPessoa = null;
        render(<ReportPreview reportType="diagnosis" onClose={() => {}} />);
        expect(screen.getByText('Faturamento por pessoa (R$/pessoa no ano)').parentElement!.textContent)
            .toContain('informe a equipe em Coleta › Pessoas');
    });

    it('a receita líquida por pessoa tem nome próprio e, sem equipe, não divide por 1', () => {
        montarPlano({ regimeTributario: 'Simples Nacional', simplesNacional: 6 }, 50000);
        Object.assign(planoFalso.summary2025, { receitaTotal: 1000000, headcountMedio: 10 });
        const { unmount } = render(<ReportPreview reportType="diagnosis" onClose={() => {}} />);
        expect(screen.queryByText('Receita/Colaborador')).toBeNull();
        expect(screen.getByText('Receita líquida por pessoa').parentElement!.textContent).toContain(formatCurrency(100000));
        unmount();
        Object.assign(planoFalso.summary2025, { headcountMedio: 0 });
        render(<ReportPreview reportType="diagnosis" onClose={() => {}} />);
        expect(screen.getByText('Receita líquida por pessoa').parentElement!.textContent).toContain('Não informado');
    });

    it('LTV e LTV/CAC sem base de retenção (null): "não medido", nunca R$ 0 nem 0x', () => {
        montarPlano({ regimeTributario: 'Simples Nacional', simplesNacional: 6 }, 50000);
        Object.assign(planoFalso.summary2025, { ltv: null, relacaoLtvCac: null, cac: 1000 });
        render(<ReportPreview reportType="diagnosis" onClose={() => {}} />);
        expect(screen.getByText('Lifetime Value (LTV)').parentElement!.textContent).toContain('não medido');
        const relacao = screen.getByText('Relação LTV/CAC').parentElement!.textContent!;
        expect(relacao).toContain('não medido');
        expect(relacao).not.toContain('0x');
    });

    it('LTV e LTV/CAC medidos: os números', () => {
        montarPlano({ regimeTributario: 'Simples Nacional', simplesNacional: 6 }, 50000);
        Object.assign(planoFalso.summary2025, { ltv: 360000, relacaoLtvCac: 30, cac: 12000 });
        render(<ReportPreview reportType="diagnosis" onClose={() => {}} />);
        expect(screen.getByText('Lifetime Value (LTV)').parentElement!.textContent).toContain(formatCurrency(360000));
        expect(screen.getByText('Relação LTV/CAC').parentElement!.textContent).toContain('30,0x');
    });

    it('sem custos personalizados, a linha mostra só os custos variáveis (30 mil)', () => {
        montarPlano({ regimeTributario: 'Simples Nacional', simplesNacional: 6 }, 50000, { custosVariaveis: { jan: 30000 } });
        render(<ReportPreview reportType="plan" onClose={() => {}} />);
        const celulas = screen.getByText('(-) Custos Variáveis').closest('tr')!.querySelectorAll('td');
        expect(celulas[1].textContent).toBe(formatCurrency(30000));
    });

    it('Simples: o lucro líquido de 2025 é igual ao EBITDA de 2025', () => {
        montarPlano({ regimeTributario: 'Simples Nacional', simplesNacional: 6 }, 50000);
        render(<ReportPreview reportType="plan" onClose={() => {}} />);
        const celulas = linhaDoComparativo('Lucro Líquido').querySelectorAll('td');
        expect(celulas[1].textContent).toBe(formatCurrency(600000));
    });

    it('no plano 2027 (base 2026), o relatório do plano mostra PLAN 2027 e não cita 2025', () => {
        montarPlano({ regimeTributario: 'Simples Nacional', simplesNacional: 6 }, 50000);
        Object.assign(planoFalso, { anoPlano: 2027, anoBase: 2026 });
        render(<ReportPreview reportType="plan" onClose={() => {}} />);
        // O relatório abre num portal no body, fora do container do render.
        const texto = document.body.textContent;
        expect(texto).toMatch(/PLAN 2027/);
        expect(texto).toMatch(/2026/);
        expect(texto).not.toMatch(/2025/);
    });

    describe('margem das metas: a mesma da tela de Metas', () => {
        const metasCom = (lucro: number | null, margemDigitada: number | null) => {
            planoFalso.goals2026 = {
                ...planoFalso.goals2026,
                financeiras: { metaReceita: mesesIguais(125000), metaLucroLiquido: lucro, metaMargemEbitda: margemDigitada },
            };
        };
        // "Margem EBITDA" também aparece no diagnóstico do ano base: procura só na seção das metas.
        const cartao = (rotulo: string) => within(document.getElementById('report-section-goals-plano')!)
            .getByText(rotulo).parentElement!.textContent ?? '';

        it('receita 1.500.000, lucro 225.000, digitada antiga 20: mostra 15,0%', () => {
            montarPlano({ regimeTributario: 'Simples Nacional', simplesNacional: 6 }, 50000);
            metasCom(225000, 20);
            render(<ReportPreview reportType="plan" onClose={() => {}} />);
            const texto = cartao('Margem da meta');
            expect(texto).toContain('15,0%');
            expect(texto).toContain('lucro ÷ receita das metas');
            // A digitada diferente continua à vista, ao lado (acrescentar, nunca remover).
            expect(texto).toContain('margem informada: 20,0%');
        });

        it('digitada igual à calculada, ou 0: sem a nota da informada', () => {
            montarPlano({ regimeTributario: 'Simples Nacional', simplesNacional: 6 }, 50000);
            metasCom(225000, 15);
            render(<ReportPreview reportType="plan" onClose={() => {}} />);
            expect(cartao('Margem da meta')).not.toContain('margem informada');
            cleanup();
            montarPlano({ regimeTributario: 'Simples Nacional', simplesNacional: 6 }, 50000);
            metasCom(225000, 0);
            render(<ReportPreview reportType="plan" onClose={() => {}} />);
            expect(cartao('Margem da meta')).not.toContain('margem informada');
        });

        it('plano antigo sem meta de lucro: a digitada, rotulada "margem informada"', () => {
            montarPlano({ regimeTributario: 'Simples Nacional', simplesNacional: 6 }, 50000);
            metasCom(null, 20);
            render(<ReportPreview reportType="plan" onClose={() => {}} />);
            const texto = cartao('Margem EBITDA');
            expect(texto).toContain('20,0%');
            expect(texto).toContain('margem informada');
        });

        it('sem nada: "não definida"', () => {
            montarPlano({ regimeTributario: 'Simples Nacional', simplesNacional: 6 }, 50000);
            metasCom(null, null);
            render(<ReportPreview reportType="plan" onClose={() => {}} />);
            expect(cartao('Margem EBITDA')).toContain('não definida');
        });
    });

    it('Lucro Real: EBITDA de 50 mil/mês em 2025 dá lucro líquido de 420 mil', () => {
        montarPlano({ regimeTributario: 'Lucro Real' }, 50000);
        render(<ReportPreview reportType="plan" onClose={() => {}} />);
        const celulas = linhaDoComparativo('Lucro Líquido').querySelectorAll('td');
        expect(celulas[1].textContent).toBe(formatCurrency(420000));
    });
});

describe('ReportPreview — valuation no relatório do plano', () => {
    it('com o múltiplo preenchido: a tabela da conta simples, com a nota', () => {
        montarPlano({ regimeTributario: 'Simples Nacional', simplesNacional: 6 }, 250000);
        planoFalso.planData.analysis.valuation = { multiplo: 5, dividaLiquida: 1_000_000 };
        planoFalso.scenarios2026 = { Conservador: { projection: { receitaBruta: mesesIguais(375000) } } };
        render(<ReportPreview reportType="plan" onClose={() => {}} />);
        const tabela = screen.getByRole('table', { name: 'Quanto a empresa vale' });
        const empresa = within(tabela).getByText('Valor da empresa').closest('tr')!.textContent!.replace(/\s/g, ' ');
        expect(empresa).toMatch(/R\$ 15\.000\.000,00.*R\$ 22\.500\.000,00.*\(\+50,0%\)/);
        expect(screen.getByText('É uma conta de referência, não uma avaliação formal.')).toBeTruthy();
    });

    it('sem múltiplo (ou no diagnóstico): nada aparece', () => {
        montarPlano({ regimeTributario: 'Simples Nacional', simplesNacional: 6 }, 250000);
        render(<ReportPreview reportType="plan" onClose={() => {}} />);
        expect(screen.queryByRole('table', { name: 'Quanto a empresa vale' })).toBeNull();
        cleanup();
        montarPlano({ regimeTributario: 'Simples Nacional', simplesNacional: 6 }, 250000);
        planoFalso.planData.analysis.valuation = { multiplo: 5 };
        render(<ReportPreview reportType="diagnosis" onClose={() => {}} />);
        expect(screen.queryByRole('table', { name: 'Quanto a empresa vale' })).toBeNull();
    });
});

describe('ReportPreview — Bowman e as quatro ações do Oceano Azul', () => {
    const comPosicionamento = () => {
        montarPlano({ regimeTributario: 'Simples Nacional', simplesNacional: 6 }, 50000);
        planoFalso.planData.marketAnalysis.blueOcean.fourActions = { eliminate: 'Burocracia', reduce: '', raise: 'Atendimento', create: '' };
        planoFalso.planData.marketAnalysis.bowmanClockProducts = [
            { id: 'b1', name: 'Bolo de noiva', priceLevel: 2, perceivedValue: 5 },
            { id: 'b2', name: '', priceLevel: null, perceivedValue: null },
        ];
    };

    it('relatório do diagnóstico: tabela do Bowman (produto, preço, valor, posição) e das quatro ações preenchidas', () => {
        comPosicionamento();
        render(<ReportPreview reportType="diagnosis" onClose={() => {}} />);
        const bowman = screen.getByRole('table', { name: 'Relógio de Bowman' });
        const linhas = within(bowman).getAllByRole('row');
        expect(linhas).toHaveLength(2); // cabeçalho + o produto com nome
        expect(linhas[1].textContent).toContain('Bolo de noiva');
        expect(linhas[1].textContent).toContain('Baixo Preço / Alto Valor');
        const acoes = screen.getByRole('table', { name: 'Oceano Azul: as quatro ações' });
        expect(within(acoes).getAllByRole('row')).toHaveLength(3);
        expect(acoes.textContent).toContain('Burocracia');
        expect(acoes.textContent).toContain('Atendimento');
    });

    it('relatório do plano: tabela do Bowman no contexto estratégico', () => {
        comPosicionamento();
        render(<ReportPreview reportType="plan" onClose={() => {}} />);
        expect(screen.getByRole('table', { name: 'Relógio de Bowman' }).textContent).toContain('Bolo de noiva');
    });

    it('canvas preenchido aparece nos dois relatórios, só os blocos com texto e como texto (nunca HTML)', () => {
        for (const tipo of ['diagnosis', 'plan'] as const) {
            montarPlano({ regimeTributario: 'Simples Nacional', simplesNacional: 6 }, 50000);
            planoFalso.planData.marketAnalysis.canvas = { propostaDeValor: 'Bolo <b>artesanal</b>', canais: '' };
            const { unmount } = render(<ReportPreview reportType={tipo} onClose={() => {}} />);
            const tabela = screen.getByRole('table', { name: 'Canvas do modelo de negócio' });
            expect(within(tabela).getAllByRole('row')).toHaveLength(2);
            expect(tabela.textContent).toContain('Bolo <b>artesanal</b>');
            expect(tabela.querySelector('b')).toBeNull();
            unmount();
        }
    });

    it('plano antigo sem Bowman nem ações: nada aparece e nada quebra', () => {
        montarPlano({ regimeTributario: 'Simples Nacional', simplesNacional: 6 }, 50000);
        render(<ReportPreview reportType="diagnosis" onClose={() => {}} />);
        expect(screen.queryByRole('table', { name: 'Relógio de Bowman' })).toBeNull();
        expect(screen.queryByRole('table', { name: 'Oceano Azul: as quatro ações' })).toBeNull();
        expect(screen.queryByRole('table', { name: 'Canvas do modelo de negócio' })).toBeNull();
    });
});
