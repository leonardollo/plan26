import { describe, it, expect } from 'vitest';
import {
    MONTHS, FinancialSheetData, InvestmentData2026, MonthlyData, PlanData, ScenarioProjectionData, TaxesData,
} from '../../types';
import { projetarCenario } from './cenario';

// Ano do plano dos testes antigos: 2026, ainda com PIS e COFINS.
const ANO = 2026;
import { calcularPlanoFinanceiro2026, despesasFixasDaDre, distribuicaoDoSaldo, giroInicialEstimado } from './planoFinanceiro';
import { normalizarInvestimento2026 } from './investimentos';
import { mesesEmQueOCaixaDiminui } from '../linhasDoPlanoFinanceiro';

const mesesIguais = (valor: number): MonthlyData =>
    MONTHS.reduce((acc, m) => ({ ...acc, [m]: valor }), {} as MonthlyData);

const linha = (valor: number) => ({ values2025: mesesIguais(valor) });

const baseDeExemplo = (): FinancialSheetData => ({
    receitaBruta: linha(100000),
    impostosSobreFaturamento: linha(6000),
    folhaPagamento: linha(30000),
    aluguel: linha(10000),
    despesasOperacionais: { values2025: {} },
    marketingFixo: { values2025: {} },
    administrativo: { values2025: {} },
    customCustosFixos: [],
    cmv: linha(40000),
    comissoes: { values2025: {} },
    fretes: { values2025: {} },
    customCustosVariaveis: [],
});

const simples: Partial<TaxesData> = { regimeTributario: 'Simples Nacional', simplesNacional: 6 };
const real: Partial<TaxesData> = { regimeTributario: 'Lucro Real' };
const investimento = {
    financing: { saldoCaixaFinal2025: 0 },
    capex: { totalCapex: 0 },
    workingCapital: { prazoMedioRecebimento: 30, prazoMedioEstocagem: 30, prazoMedioPagamento: 30 },
} as unknown as PlanData['investment'];

// Otimista da Tarefa 2: receita 120 mil, impostos 7.200, CMV 48 mil, aluguel 10.450, folha 31.350.
const otimista = () => projetarCenario(baseDeExemplo(), 20, 4.5, simples, ANO);

describe('calcularPlanoFinanceiro2026', () => {
    it('Simples: EBITDA 23 mil, IRPJ/CSLL 0 e lucro líquido igual ao EBITDA', () => {
        const { dre } = calcularPlanoFinanceiro2026(otimista(), simples, investimento);
        expect(dre.ebitda.jan).toBeCloseTo(23000);
        expect(dre.irpjCsll.jan).toBe(0);
        expect(dre.lucroLiquido.jan).toBeCloseTo(23000);
    });

    it('Real: IRPJ/CSLL de jan = 0,24 × 23 mil + 0,10 × 3 mil e o FCO desconta o imposto', () => {
        const { dre, dfc } = calcularPlanoFinanceiro2026(otimista(), real, investimento);
        expect(dre.irpjCsll.jan).toBeCloseTo(5820);
        expect(dfc.fco.jan).toBeCloseTo(23000 - 5820);
    });

    it('projeção incompleta (plano antigo) não gera NaN', () => {
        const { dre, dfc, bp } = calcularPlanoFinanceiro2026({ receitaBruta: { jan: 1000 } } as any, {}, {} as any);
        MONTHS.forEach(m => {
            expect(Number.isNaN(dre.lucroLiquido[m])).toBe(false);
            expect(Number.isNaN(dfc.saldoFinalCaixa[m])).toBe(false);
            expect(Number.isNaN(bp.totalPassivoPL[m])).toBe(false);
        });
    });
});

const bloco = (o: Partial<InvestmentData2026> = {}): InvestmentData2026 =>
    ({ investimentos: [], emprestimos: [], aportes: [], jurosDividaAtualPct: null, ...o });
const comFinanciamento = (curto: number, longo: number, caixa = 0) =>
    ({ ...investimento, financing: { saldoCaixaFinal2025: caixa, financiamentoCurtoPrazo: curto, financiamentoLongoPrazo: longo } } as unknown as PlanData['investment']);
const emprestimo100mil = { id: 'e1', descricao: 'Banco', valor: 100000, mes: 'jan' as const, jurosMensalPct: 2, parcelas: 24 };

describe('calcularPlanoFinanceiro2026 com o bloco de 2026', () => {
    it('FCI não usa mais o CAPEX de 2025', () => {
        const comCapex = { ...investimento, capex: { totalCapex: 120000 } } as unknown as PlanData['investment'];
        const { dfc } = calcularPlanoFinanceiro2026(otimista(), simples, comCapex);
        MONTHS.forEach(m => expect(dfc.fci[m]).toBe(0));
    });

    it('investimento: FCI, depreciação na DRE e ativo não circulante', () => {
        const { dre, dfc, bp } = calcularPlanoFinanceiro2026(otimista(), simples, investimento, bloco({
            investimentos: [{ id: 'i1', descricao: 'Máquina', valor: 120000, mes: 'mar', vidaUtilAnos: 5 }],
        }));
        expect(dfc.fci.mar).toBe(-120000);
        expect(dre.depreciacao.abr).toBeCloseTo(2000);
        expect(dre.ebit.abr).toBeCloseTo(dre.ebitda.abr! - 2000);
        expect(bp.ativoNaoCirculante.dez).toBeCloseTo(102000);
    });

    it('empréstimo novo: entrada e principal no FCF, juros na DRE (e no FCO pelo lucro), dívida no Balanço', () => {
        const sem = calcularPlanoFinanceiro2026(otimista(), simples, investimento);
        const { dre, dfc, bp } = calcularPlanoFinanceiro2026(otimista(), simples, investimento, bloco({ emprestimos: [emprestimo100mil] }));
        expect(dfc.fcf.jan).toBeCloseTo(100000);
        // Parcela de 5.287,11 = 2.000 de juros (já saíram no lucro) + 3.287,11 de principal.
        expect(dfc.fcf.fev).toBeCloseTo(-3287.11, 2);
        expect(dre.despesasFinanceiras.fev).toBeCloseTo(2000, 2);
        expect(dfc.fco.fev).toBeCloseTo(sem.dfc.fco.fev! - 2000, 2);
        expect(dfc.variacaoCaixa.fev).toBeCloseTo(sem.dfc.variacaoCaixa.fev! - 5287.11, 2);
        expect(bp.passivoCirculante.dez).toBeCloseTo(bp.fornecedores.dez! + bp.emprestimosCurtoPrazo.dez!);
        expect(bp.emprestimosLongoPrazo.dez).toBeGreaterThan(0);
        expect(bp.passivoNaoCirculante.dez).toBeCloseTo(bp.emprestimosLongoPrazo.dez!);
    });

    it('dívida atual: amortização no FCF, juros na DRE, LP parado', () => {
        const { dre, dfc, bp } = calcularPlanoFinanceiro2026(otimista(), simples, comFinanciamento(120000, 240000), bloco({ jurosDividaAtualPct: 1 }));
        // Antes o FCF levava 10.000 de amortização + 3.600 de juros; os juros agora saem pelo lucro líquido.
        expect(dfc.fcf.jan).toBeCloseTo(-10000);
        expect(dfc.fcf.fev).toBeCloseTo(-10000);
        expect(dfc.variacaoCaixa.jan).toBeCloseTo(23000 - 3600 - 10000);
        expect(dre.despesasFinanceiras.jan).toBeCloseTo(3600);
        expect(bp.emprestimosCurtoPrazo.dez).toBeCloseTo(0);
        MONTHS.forEach(m => expect(bp.emprestimosLongoPrazo[m]).toBe(240000));
    });

    it('aporte entra no FCF e não mexe na DRE', () => {
        const sem = calcularPlanoFinanceiro2026(otimista(), simples, investimento);
        const { dre, dfc } = calcularPlanoFinanceiro2026(otimista(), simples, investimento, bloco({
            aportes: [{ id: 'a1', descricao: 'Sócio', valor: 50000, mes: 'mai' }],
        }));
        expect(dfc.fcf.mai).toBe(50000);
        expect(dre.lucroLiquido).toEqual(sem.dre.lucroLiquido);
    });

    it('Lucro Real: depreciação e juros reduzem o IRPJ/CSLL', () => {
        const proj = { receitaBruta: mesesIguais(100000), cmv: mesesIguais(50000) } as unknown as ScenarioProjectionData;
        const regimeReal: Partial<TaxesData> = { regimeTributario: 'Lucro Real' };
        const b = bloco({
            // Vida útil de 1 mês: R$ 2 mil de depreciação só em fevereiro.
            investimentos: [{ id: 'i1', descricao: 'X', valor: 2000, mes: 'jan', vidaUtilAnos: 1 / 12 }],
            // Uma parcela em fevereiro: R$ 2 mil de juros só em fevereiro.
            emprestimos: [{ ...emprestimo100mil, parcelas: 1 }],
        });
        const { dre } = calcularPlanoFinanceiro2026(proj, regimeReal, investimento, b);
        expect(dre.ebitda.jan).toBeCloseTo(50000);
        expect(dre.irpjCsll.jan).toBeCloseTo(15000);
        expect(dre.irpjCsll.fev).toBeCloseTo(13640);
        const controle = calcularPlanoFinanceiro2026(proj, regimeReal, investimento);
        expect(controle.dre.irpjCsll.fev).toBeCloseTo(15000);
    });

    it('Presumido: IRPJ/CSLL igual com e sem investimento e empréstimo', () => {
        const presumido: Partial<TaxesData> = { regimeTributario: 'Lucro Presumido', irpj: 4.8, csll: 2.88 };
        const sem = calcularPlanoFinanceiro2026(otimista(), presumido, investimento);
        const com = calcularPlanoFinanceiro2026(otimista(), presumido, investimento, bloco({
            investimentos: [{ id: 'i1', descricao: 'X', valor: 120000, mes: 'mar', vidaUtilAnos: 5 }],
            emprestimos: [emprestimo100mil],
        }));
        expect(sem.dre.irpjCsll.jan).toBeGreaterThan(0);
        expect(com.dre.irpjCsll).toEqual(sem.dre.irpjCsll);
    });

    it('todos os blocos juntos: Balanço fecha e caixa bate com a DFC', () => {
        const { dfc, bp } = calcularPlanoFinanceiro2026(otimista(), real, comFinanciamento(120000, 240000, 30000), bloco({
            investimentos: [{ id: 'i1', descricao: 'X', valor: 120000, mes: 'mar', vidaUtilAnos: 5 }],
            emprestimos: [emprestimo100mil],
            aportes: [{ id: 'a1', descricao: 'Sócio', valor: 50000, mes: 'mai' }],
            jurosDividaAtualPct: 1,
        }));
        MONTHS.forEach(m => expect(bp.totalAtivos[m]).toBeCloseTo(bp.totalPassivoPL[m]!));
        const somaFluxos = MONTHS.reduce((s, m) => s + dfc.fco[m]! + dfc.fci[m]! + dfc.fcf[m]!, 0);
        expect(bp.caixa.dez).toBeCloseTo(30000 + somaFluxos);
        expect(bp.passivoNaoCirculante.dez).toBeGreaterThan(240000);
    });

    it('campos apagados (null) não geram NaN', () => {
        const { dre, dfc, bp } = calcularPlanoFinanceiro2026(otimista(), real, comFinanciamento(120000, 240000), {
            investimentos: [{ id: 'i1', descricao: '', valor: null, mes: null, vidaUtilAnos: null }],
            emprestimos: [{ id: 'e1', descricao: '', valor: null, mes: null, jurosMensalPct: null, parcelas: null }],
            aportes: [{ id: 'a1', descricao: '', valor: null, mes: null }],
            jurosDividaAtualPct: null,
        });
        [dre, dfc, bp].forEach(demo => Object.values(demo).forEach(linha =>
            MONTHS.forEach(m => expect(Number.isNaN((linha as MonthlyData)[m])).toBe(false))));
    });
});

// Números da auditoria de 06/12: receita perto de 26 milhões no ano, caixa inicial 1.650.000, prazos 30/10/28.
const mesesCrescendo = (inicio: number, passo: number): MonthlyData =>
    MONTHS.reduce((acc, m, i) => ({ ...acc, [m]: inicio + passo * i }), {} as MonthlyData);
const projAuditoria = (): ScenarioProjectionData => ({
    receitaBruta: mesesCrescendo(2000000, 30000),
    impostosSobreFaturamento: mesesCrescendo(120000, 1800),
    folhaPagamento: mesesIguais(400000),
    aluguel: mesesIguais(60000),
    despesasOperacionais: mesesIguais(90000),
    marketingFixo: mesesIguais(50000),
    administrativo: mesesIguais(70000),
    customCustosFixos: [],
    cmv: mesesCrescendo(800000, 12000),
    comissoes: mesesCrescendo(60000, 900),
    fretes: mesesCrescendo(40000, 600),
    customCustosVariaveis: [],
} as unknown as ScenarioProjectionData);
const baseAuditoria = (): FinancialSheetData => ({
    ...baseDeExemplo(),
    receitaBruta: { values2025: { ...mesesIguais(1900000), dez: 1950000 } },
    cmv: { values2025: { ...mesesIguais(760000), dez: 780000 } },
    comissoes: linha(57000),
    fretes: linha(38000),
    aluguel: linha(57000),
    despesasOperacionais: linha(85000),
});
const prazos = (r: unknown, e: unknown, p: unknown) =>
    ({ prazoMedioRecebimento: r, prazoMedioEstocagem: e, prazoMedioPagamento: p, cicloFinanceiro: null });
const investimentoAuditoria = (o: { curto?: number; longo?: number; wc?: ReturnType<typeof prazos> } = {}) => ({
    capex: { totalCapex: 0 },
    workingCapital: o.wc ?? prazos(30, 10, 28),
    financing: { saldoCaixaFinal2025: 1650000, financiamentoCurtoPrazo: o.curto ?? 0, financiamentoLongoPrazo: o.longo ?? 0 },
} as unknown as PlanData['investment']);
const tudoJunto = (o: Partial<InvestmentData2026> = {}) => bloco({
    investimentos: [{ id: 'i1', descricao: 'Máquina', valor: 600000, mes: 'mar', vidaUtilAnos: 5 }],
    emprestimos: [{ id: 'e1', descricao: 'Banco', valor: 500000, mes: 'fev', jurosMensalPct: 1.5, parcelas: 36 }],
    aportes: [{ id: 'a1', descricao: 'Sócio', valor: 200000, mes: 'jun' }],
    jurosDividaAtualPct: 1.2,
    retiradaMensal: 40000,
    ...o,
});
const anterior = (i: number) => MONTHS[i - 1];

describe('o balanço fecha sozinho', () => {
    const presumido: Partial<TaxesData> = { regimeTributario: 'Lucro Presumido', irpj: 4.8, csll: 2.88 };
    const casos: [string, Partial<TaxesData>][] = [['Lucro Real', real], ['Lucro Presumido', presumido], ['Simples', simples]];

    casos.forEach(([nome, regime]) => {
        it(`${nome}: investimento, empréstimo novo, dívida antiga, aporte e retirada juntos fecham nos 12 meses`, () => {
            const inv = investimentoAuditoria({ curto: 240000, longo: 900000 });
            const { dre, dfc, bp } = calcularPlanoFinanceiro2026(projAuditoria(), regime, inv, tudoJunto(), baseAuditoria());
            // Posição inicial: caixa + contas a receber + estoque − fornecedores − dívida antiga.
            const cr0 = 1950000 * 30 / 30;
            const est0 = 780000 * 10 / 30;
            const forn0 = (780000 + 57000 + 38000 + 85000 + 57000) * 28 / 30;
            const pl0 = 1650000 + cr0 + est0 - forn0 - 240000 - 900000;
            const aporteDoMes = (m: string) => (m === 'jun' ? 200000 : 0);

            MONTHS.forEach((m, i) => {
                expect(Math.abs(bp.conferencia[m]!)).toBeLessThan(0.01);
                expect(Math.abs(bp.totalAtivos[m]! - bp.totalPassivoPL[m]!)).toBeLessThan(0.01);
                expect(bp.patrimonioLiquido[m]).toBeCloseTo(bp.capitalSocial[m]! + bp.lucrosAcumulados[m]!, 6);

                const plAntes = i === 0 ? pl0 : bp.patrimonioLiquido[anterior(i)]!;
                expect(bp.patrimonioLiquido[m]! - plAntes).toBeCloseTo(dre.lucroLiquido[m]! + aporteDoMes(m) - 40000, 2);

                const caixaAntes = i === 0 ? 1650000 : bp.caixa[anterior(i)]!;
                expect(dfc.variacaoCaixa[m]).toBeCloseTo(bp.caixa[m]! - caixaAntes, 2);
                expect(dfc.saldoInicialCaixa[m]).toBeCloseTo(caixaAntes, 2);
            });
            expect(bp.capitalSocial.dez).toBeCloseTo(pl0 + 200000, 2);
        });
    });

    it('sem nada novo, o patrimônio de dezembro sobe exatamente o lucro líquido de dezembro', () => {
        const { dre, bp } = calcularPlanoFinanceiro2026(projAuditoria(), real, investimentoAuditoria(), undefined, baseAuditoria());
        expect(bp.patrimonioLiquido.dez! - bp.patrimonioLiquido.nov!).toBeCloseTo(dre.lucroLiquido.dez!, 2);
        expect(bp.lucrosAcumulados.dez).toBeCloseTo(MONTHS.reduce((s, m) => s + dre.lucroLiquido[m]!, 0), 2);
    });
});

describe('capital de giro', () => {
    it('contas a receber = receita × prazo ÷ 30; estoque = só o CMV × prazo ÷ 30; fornecedores = custos variáveis + operacionais × prazo ÷ 30', () => {
        const { bp } = calcularPlanoFinanceiro2026(projAuditoria(), real, investimentoAuditoria(), undefined, baseAuditoria());
        expect(bp.contasAReceber.jan).toBeCloseTo(2000000);
        expect(bp.estoques.jan).toBeCloseTo(800000 * 10 / 30);
        expect(bp.fornecedores.jan).toBeCloseTo((800000 + 60000 + 40000 + 90000 + 60000) * 28 / 30);
    });

    [0, null, '', 'abc', -15, undefined].forEach(prazo => {
        it(`prazo ${JSON.stringify(prazo)} vale 0 dias: nada a receber, sem estoque, sem fornecedores`, () => {
            const inv = investimentoAuditoria({ wc: prazos(prazo, prazo, prazo) });
            const { bp } = calcularPlanoFinanceiro2026(projAuditoria(), real, inv, undefined, baseAuditoria());
            MONTHS.forEach(m => {
                expect(bp.contasAReceber[m]).toBe(0);
                expect(bp.estoques[m]).toBe(0);
                expect(bp.fornecedores[m]).toBe(0);
                expect(Math.abs(bp.conferencia[m]!)).toBeLessThan(0.01);
            });
        });
    });

    it('a variação do capital de giro de janeiro parte do dezembro do ano base', () => {
        const { dfc } = calcularPlanoFinanceiro2026(projAuditoria(), real, investimentoAuditoria(), undefined, baseAuditoria());
        // Contas a receber sobem de 1.950.000 para 2.000.000: tiram 50.000 do caixa.
        expect(dfc.variacaoContasAReceber.jan).toBeCloseTo(-50000);
        // Estoque de 260.000 para 266.666,67.
        expect(dfc.variacaoEstoques.jan).toBeCloseTo(-(800000 - 780000) * 10 / 30);
        expect(dfc.variacaoFornecedores.jan).toBeCloseTo(((800000 + 60000 + 40000 + 90000 + 60000) - (780000 + 57000 + 38000 + 85000 + 57000)) * 28 / 30);
    });

    it('dezembro do ano base informado como 0 é posição válida: contas a receber iniciais 0', () => {
        const proj = { receitaBruta: mesesIguais(100000) } as unknown as ScenarioProjectionData;
        const inv = { workingCapital: prazos(30, 0, 0), financing: { saldoCaixaFinal2025: 0 } } as unknown as PlanData['investment'];
        const base = { ...baseDeExemplo(), receitaBruta: { values2025: { ...mesesIguais(100000), dez: 0 } } };
        const { dfc, bp } = calcularPlanoFinanceiro2026(proj, simples, inv, undefined, base);
        expect(dfc.variacaoContasAReceber.jan).toBeCloseTo(-100000);
        // Patrimônio inicial 0: não ganha 100.000 inventados.
        expect(bp.capitalSocial.jan).toBeCloseTo(0);
    });

    [undefined, null, '', 'abc'].forEach(ausente => {
        it(`dezembro do ano base ausente (${JSON.stringify(ausente)}): posição inicial de janeiro`, () => {
            const proj = { receitaBruta: mesesIguais(100000) } as unknown as ScenarioProjectionData;
            const inv = { workingCapital: prazos(30, 0, 0), financing: { saldoCaixaFinal2025: 0 } } as unknown as PlanData['investment'];
            const base = { ...baseDeExemplo(), receitaBruta: { values2025: { ...mesesIguais(100000), dez: ausente as any } } };
            const { dfc, bp } = calcularPlanoFinanceiro2026(proj, simples, inv, undefined, base);
            expect(dfc.variacaoContasAReceber.jan).toBe(0);
            expect(bp.capitalSocial.jan).toBeCloseTo(100000);
        });
    });

    it('sem o ano base, a posição inicial é a de janeiro: nada varia em janeiro', () => {
        const { dfc } = calcularPlanoFinanceiro2026(projAuditoria(), real, investimentoAuditoria());
        expect(dfc.variacaoContasAReceber.jan).toBe(0);
        expect(dfc.variacaoEstoques.jan).toBe(0);
        expect(dfc.variacaoFornecedores.jan).toBe(0);
    });

    it('receita crescendo com prazo 30: o caixa da operação fica abaixo do lucro', () => {
        const { dre, dfc } = calcularPlanoFinanceiro2026(projAuditoria(), real, investimentoAuditoria({ wc: prazos(30, 0, 0) }), undefined, baseAuditoria());
        expect(dfc.fco.fev).toBeCloseTo(dre.lucroLiquido.fev! - 30000);
        expect(dfc.fco.fev!).toBeLessThan(dre.lucroLiquido.fev!);
    });
});

describe('fluxo de caixa pelo método indireto', () => {
    it('as linhas somam os subtotais e os juros não saem duas vezes', () => {
        const inv = investimentoAuditoria({ curto: 240000, longo: 900000 });
        const { dre, dfc } = calcularPlanoFinanceiro2026(projAuditoria(), real, inv, tudoJunto(), baseAuditoria());
        MONTHS.forEach(m => {
            expect(dfc.lucroLiquido[m]).toBeCloseTo(dre.lucroLiquido[m]!, 6);
            expect(dfc.depreciacao[m]).toBeCloseTo(dre.depreciacao[m]!, 6);
            expect(dfc.fco[m]).toBeCloseTo(dfc.lucroLiquido[m]! + dfc.depreciacao[m]! + dfc.variacaoContasAReceber[m]!
                + dfc.variacaoEstoques[m]! + dfc.variacaoFornecedores[m]!, 6);
            expect(dfc.fcf[m]).toBeCloseTo(dfc.entradasDeEmprestimos[m]! + dfc.aportes[m]! + dfc.amortizacaoDeDividas[m]!
                + dfc.retiradaDeLucros[m]!, 6);
            expect(dfc.variacaoCaixa[m]).toBeCloseTo(dfc.fco[m]! + dfc.fci[m]! + dfc.fcf[m]!, 6);
        });
        // Dívida antiga: só o principal (240.000 ÷ 12) sai no financiamento; os juros já saíram no lucro.
        expect(dfc.amortizacaoDeDividas.jan).toBeCloseTo(-20000);
        expect(dfc.entradasDeEmprestimos.fev).toBe(500000);
        expect(dfc.aportes.jun).toBe(200000);
        expect(dfc.retiradaDeLucros.jan).toBe(-40000);
    });
});

describe('retirada de lucros dos sócios', () => {
    it('40.000 por mês: caixa de dezembro e lucros acumulados 480.000 menores, resultado igual', () => {
        const sem = calcularPlanoFinanceiro2026(projAuditoria(), real, investimentoAuditoria(), bloco(), baseAuditoria());
        const com = calcularPlanoFinanceiro2026(projAuditoria(), real, investimentoAuditoria(), bloco({ retiradaMensal: 40000 }), baseAuditoria());
        expect(sem.bp.caixa.dez! - com.bp.caixa.dez!).toBeCloseTo(480000, 2);
        expect(sem.bp.lucrosAcumulados.dez! - com.bp.lucrosAcumulados.dez!).toBeCloseTo(480000, 2);
        expect(com.dre).toEqual(sem.dre);
    });

    it('retirada vazia, negativa ou texto vale 0', () => {
        const sem = calcularPlanoFinanceiro2026(projAuditoria(), real, investimentoAuditoria(), bloco(), baseAuditoria());
        [null, -5000, 'abc'].forEach(r => {
            const com = calcularPlanoFinanceiro2026(projAuditoria(), real, investimentoAuditoria(), bloco({ retiradaMensal: r as any }), baseAuditoria());
            expect(com.bp.caixa.dez).toBeCloseTo(sem.bp.caixa.dez!, 6);
        });
    });
});

describe('despesasFixasDaDre', () => {
    it('soma folha, marketing, operacionais (com aluguel) e outras despesas fixas', () => {
        const { dre } = calcularPlanoFinanceiro2026(otimista(), simples, investimento);
        expect(despesasFixasDaDre(dre).jan).toBeCloseTo(41800);
    });
});

// Base: dezembro do ano base com receita 100 mil, imposto 6 mil, CMV 40 mil e aluguel 10 mil; prazos de 30 dias.
// Estimativa em 31/12: a receber 100 mil, a pagar 50 mil. No plano: a receber 120 mil, a pagar 58.450, imposto 7.200.
describe('caixa mais perto do real: saldos de 31/12 e impostos no mês seguinte', () => {
    const calc = (o: Partial<InvestmentData2026> = {}, taxes = simples, base: FinancialSheetData | null = baseDeExemplo()) =>
        calcularPlanoFinanceiro2026(otimista(), taxes, investimento, bloco(o), base ?? undefined);
    const fecha = (bp: Record<string, MonthlyData>) => MONTHS.forEach(m => expect(bp.conferencia[m]).toBeCloseTo(0, 6));

    it('sem os campos novos (ou vazios), o plano sai idêntico e sem linha nova', () => {
        const antes = JSON.stringify(calcularPlanoFinanceiro2026(otimista(), simples, investimento, bloco(), baseDeExemplo()));
        expect(JSON.stringify(calc({ contasAReceberInicial: null, contasAPagarInicial: null, impostosNoMesSeguinte: false }))).toBe(antes);
        const { dfc, bp } = calc();
        expect('variacaoImpostosAPagar' in dfc).toBe(false);
        expect('impostosAPagar' in bp).toBe(false);
        expect(dfc.variacaoContasAReceber.jan).toBeCloseTo(100000 - 120000);
    });

    it('a receber real de 300 mil: janeiro recebe a diferença, o lucro não muda e o balanço fecha', () => {
        const sem = calc();
        const { dre, dfc, bp } = calc({ contasAReceberInicial: 300000 });
        expect(dfc.variacaoContasAReceber.jan).toBeCloseTo(300000 - 120000);
        expect(dfc.saldoFinalCaixa.dez! - sem.dfc.saldoFinalCaixa.dez!).toBeCloseTo(200000);
        expect(dre.lucroLiquido).toEqual(sem.dre.lucroLiquido);
        fecha(bp);
    });

    it('a pagar real de 0 é saldo válido (não é "vazio")', () => {
        const { dfc, bp } = calc({ contasAPagarInicial: 0 });
        expect(dfc.variacaoFornecedores.jan).toBeCloseTo(58450);
        fecha(bp);
    });

    it('saldo negativo, NaN ou texto vale "não informado": usa a estimativa', () => {
        const antes = JSON.stringify(calc());
        for (const ruim of [-5, NaN, Infinity, '300000']) {
            expect(JSON.stringify(calc({ contasAReceberInicial: ruim as any, contasAPagarInicial: ruim as any }))).toBe(antes);
        }
    });

    it('impostos no mês seguinte (Simples): janeiro paga os 6 mil de dezembro, o lucro não muda e o balanço fecha', () => {
        const sem = calc();
        const { dre, dfc, bp } = calc({ impostosNoMesSeguinte: true });
        expect(dfc.variacaoImpostosAPagar.jan).toBeCloseTo(7200 - 6000);
        expect(dfc.variacaoImpostosAPagar.fev).toBeCloseTo(0);
        expect(dfc.fco.jan! - sem.dfc.fco.jan!).toBeCloseTo(1200);
        expect(bp.impostosAPagar.dez).toBeCloseTo(7200);
        expect(bp.passivoCirculante.dez! - sem.bp.passivoCirculante.dez!).toBeCloseTo(7200);
        expect(dfc.saldoFinalCaixa.dez! - sem.dfc.saldoFinalCaixa.dez!).toBeCloseTo(1200);
        expect(dre.lucroLiquido).toEqual(sem.dre.lucroLiquido);
        fecha(bp);
    });

    it('sem dezembro do ano base, janeiro não inventa salto de imposto', () => {
        const { dfc, bp } = calc({ impostosNoMesSeguinte: true }, simples, null);
        expect(dfc.variacaoImpostosAPagar.jan).toBeCloseTo(0);
        fecha(bp);
    });

    it('Lucro Real: o imposto de renda do 1º trimestre sai em abril', () => {
        const { dre, dfc, bp } = calc({ impostosNoMesSeguinte: true }, real);
        const ir = (m: 'jan' | 'fev' | 'mar' | 'abr') => dre.irpjCsll[m]!;
        expect(ir('jan')).toBeGreaterThan(0);
        expect(bp.impostosAPagar.mar! - dre.impostosVendas.mar!).toBeCloseTo(ir('jan') + ir('fev') + ir('mar'));
        expect(dfc.variacaoImpostosAPagar.abr! - (dre.impostosVendas.abr! - dre.impostosVendas.mar!))
            .toBeCloseTo(ir('abr') - (ir('jan') + ir('fev') + ir('mar')));
        fecha(bp);
    });

    it('a estimativa mostrada na tela é a que a conta usa', () => {
        expect(giroInicialEstimado(otimista(), investimento, baseDeExemplo())).toEqual({ contasAReceber: 100000, estoques: 40000, fornecedores: 50000 });
        // Sem dezembro do ano base: a posição de janeiro do plano.
        expect(giroInicialEstimado(otimista(), investimento).contasAReceber).toBeCloseTo(120000);
        expect(giroInicialEstimado(undefined, undefined)).toEqual({ contasAReceber: 0, estoques: 0, fornecedores: 0 });
    });

    it('campos estragados no banco são apagados na carga', () => {
        const lido = normalizarInvestimento2026({ contasAReceberInicial: 'x', contasAPagarInicial: -1, impostosNoMesSeguinte: 'sim', retiradaMensal: 5 });
        expect('contasAReceberInicial' in lido).toBe(false);
        expect('contasAPagarInicial' in lido).toBe(false);
        expect('impostosNoMesSeguinte' in lido).toBe(false);
        expect(lido.retiradaMensal).toBe(5);
        const bom = normalizarInvestimento2026({ contasAReceberInicial: 10, contasAPagarInicial: 0, impostosNoMesSeguinte: true });
        expect(bom).toMatchObject({ contasAReceberInicial: 10, contasAPagarInicial: 0, impostosNoMesSeguinte: true });
    });

    it('meses em que o caixa diminui, com o que mais pesa', () => {
        const dfc = {
            variacaoCaixa: { ...mesesIguais(10), fev: -300, mar: -50 },
            fci: { ...mesesIguais(0), fev: -250 },
            variacaoContasAReceber: { ...mesesIguais(0), fev: -100, mar: 20 },
            lucroLiquido: { ...mesesIguais(5), mar: -70 },
        };
        expect(mesesEmQueOCaixaDiminui(dfc as any)).toEqual([
            { mes: 'fev', variacao: -300, maiorPeso: { rotulo: 'investimentos', valor: -250 } },
            { mes: 'mar', variacao: -50, maiorPeso: { rotulo: 'prejuízo do mês', valor: -70 } },
        ]);
        expect(mesesEmQueOCaixaDiminui(undefined)).toEqual([]);
    });
});

// Saldo real a receber de 300 mil em 31/12; no plano, a receber dos meses = 120 mil; a pagar dos meses = 58.450.
describe('saldo de 31/12 distribuído pelos meses', () => {
    const calc = (o: Partial<InvestmentData2026> = {}) =>
        calcularPlanoFinanceiro2026(otimista(), simples, investimento, bloco(o), baseDeExemplo());
    const fecha = (bp: Record<string, MonthlyData>) => MONTHS.forEach(m => expect(bp.conferencia[m]).toBeCloseTo(0, 6));

    it('sem meses preenchidos (ausente, vazio ou só zeros), o plano sai idêntico: tudo em janeiro', () => {
        const antes = JSON.stringify(calc({ contasAReceberInicial: 300000, contasAPagarInicial: 80000 }));
        for (const porMes of [undefined, {}, { jan: 0, fev: 0 }, 'x', { jan: -5, fev: 'a' }]) {
            expect(JSON.stringify(calc({
                contasAReceberInicial: 300000, contasAPagarInicial: 80000,
                contasAReceberInicialPorMes: porMes as any, contasAPagarInicialPorMes: porMes as any,
            }))).toBe(antes);
        }
    });

    it('a receber: 100 mil em janeiro, 150 mil em fevereiro, 50 mil em março; o caixa do fim do ano é o mesmo', () => {
        const tudoEmJaneiro = calc({ contasAReceberInicial: 300000 });
        const { dre, dfc, bp } = calc({ contasAReceberInicial: 300000, contasAReceberInicialPorMes: { jan: 100000, fev: 150000, mar: 50000 } });
        // Janeiro: saldo de 300 mil vira 120 mil dos meses + 200 mil ainda em aberto.
        expect(dfc.variacaoContasAReceber.jan).toBeCloseTo(300000 - 320000);
        expect(dfc.variacaoContasAReceber.fev).toBeCloseTo(150000);
        expect(dfc.variacaoContasAReceber.mar).toBeCloseTo(50000);
        expect(dfc.variacaoContasAReceber.abr).toBeCloseTo(0);
        expect(bp.contasAReceber.jan).toBeCloseTo(320000);
        expect(bp.contasAReceber.mar).toBeCloseTo(120000);
        expect(dfc.saldoFinalCaixa.jan! - tudoEmJaneiro.dfc.saldoFinalCaixa.jan!).toBeCloseTo(-200000);
        expect(dfc.saldoFinalCaixa.dez).toBeCloseTo(tudoEmJaneiro.dfc.saldoFinalCaixa.dez!);
        expect(dre.lucroLiquido).toEqual(tudoEmJaneiro.dre.lucroLiquido);
        fecha(bp);
    });

    it('a pagar: 80 mil, com 30 mil em março e o resto (50 mil) em janeiro', () => {
        const tudoEmJaneiro = calc({ contasAPagarInicial: 80000 });
        const { dfc, bp } = calc({ contasAPagarInicial: 80000, contasAPagarInicialPorMes: { mar: 30000 } });
        expect(bp.fornecedores.jan).toBeCloseTo(58450 + 30000);
        expect(dfc.variacaoFornecedores.mar).toBeCloseTo(-30000);
        expect(dfc.saldoFinalCaixa.jan! - tudoEmJaneiro.dfc.saldoFinalCaixa.jan!).toBeCloseTo(30000);
        expect(dfc.saldoFinalCaixa.dez).toBeCloseTo(tudoEmJaneiro.dfc.saldoFinalCaixa.dez!);
        fecha(bp);
    });

    it('meses somando mais que o saldo: o que passa é ignorado, na ordem dos meses', () => {
        const d = distribuicaoDoSaldo(100, { jan: 60, fev: 60, mar: 60 });
        expect(d).toEqual({ emAberto: [40, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], semDistribuir: 0, aMais: 80, distribuido: true });
        fecha(calc({ contasAReceberInicial: 100, contasAReceberInicialPorMes: { jan: 60, fev: 60, mar: 60 } }).bp);
    });

    it('distribuição sem saldo informado não vale nada; dezembro deixa o resto em aberto até dezembro', () => {
        expect(distribuicaoDoSaldo(null, { fev: 10 }).distribuido).toBe(false);
        expect(distribuicaoDoSaldo(100, { dez: 100 }).emAberto).toEqual([100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 0]);
        expect(distribuicaoDoSaldo(100, { fev: 30 })).toMatchObject({ semDistribuir: 70, aMais: 0, emAberto: [30, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] });
    });

    it('centavos: soma que bate com o saldo não vira "falta" nem "a mais" por resto de ponto flutuante', () => {
        expect(distribuicaoDoSaldo(300.3, { jan: 100.1, fev: 200.2 })).toMatchObject({ semDistribuir: 0, aMais: 0 });
        expect(distribuicaoDoSaldo(0.3, { jan: 0.1, fev: 0.2 })).toMatchObject({ semDistribuir: 0, aMais: 0 });
        expect(distribuicaoDoSaldo(100, { jan: 99.99 })).toMatchObject({ semDistribuir: 0.01, aMais: 0 });
        expect(distribuicaoDoSaldo(100, { jan: 100.01 })).toMatchObject({ semDistribuir: 0, aMais: 0.01 });
    });

    it('distribuição estragada no banco é limpa na carga', () => {
        expect('contasAReceberInicialPorMes' in normalizarInvestimento2026({ contasAReceberInicialPorMes: 'x' })).toBe(false);
        expect('contasAPagarInicialPorMes' in normalizarInvestimento2026({ contasAPagarInicialPorMes: [1, 2] })).toBe(false);
        expect(normalizarInvestimento2026({ contasAReceberInicialPorMes: { jan: 10, fev: -1, mar: 'a', xyz: 5, abr: Infinity } }).contasAReceberInicialPorMes)
            .toEqual({ jan: 10 });
    });
});
