import {
    MONTHS, BP2026, DFC2026, DRE2026, FinancialPlan2026, FinancialSheetData, InvestmentData2026, MonthlyData, PlanData,
    ScenarioProjectionData, TaxesData,
} from '../../types';
import { irpjCsllMensal, num } from './impostos';
import {
    aportes2026, dividaAtual, emprestimosNovos, investimento2026Vazio, investimentos2026,
} from './investimentos';

const somaDosItens = (itens: { values?: MonthlyData }[] | undefined, m: string) =>
    (itens || []).reduce((s, i) => s + num(i?.values?.[m]), 0);

/**
 * DRE, DFC (método indireto) e BP do ano do plano a partir da projeção do cenário base.
 * `anoBase` (a Coleta, valores do ano base) dá o capital de giro inicial pelo dezembro do ano base.
 */
export const calcularPlanoFinanceiro2026 = (
    proj: ScenarioProjectionData,
    taxes: Partial<TaxesData>,
    investment: PlanData['investment'],
    investment2026?: InvestmentData2026,
    anoBase?: FinancialSheetData,
): FinancialPlan2026 => {
    // Planos antigos podem trazer a projeção incompleta; linha ausente vale 0.
    const p = (proj || {}) as Partial<ScenarioProjectionData>;
    const bloco = investment2026 ?? investimento2026Vazio();
    const inv = investimentos2026(bloco.investimentos);
    const emp = emprestimosNovos(bloco.emprestimos);
    const divida = dividaAtual(investment?.financing, bloco.jurosDividaAtualPct);
    const aportes = aportes2026(bloco.aportes);
    const linha = (dados: MonthlyData | undefined): MonthlyData =>
        MONTHS.reduce((acc, m) => ({ ...acc, [m]: num(dados?.[m]) }), {} as MonthlyData);

    const dre: DRE2026 = {} as any;
    dre.receitaBruta = linha(p.receitaBruta);
    dre.impostosVendas = linha(p.impostosSobreFaturamento);
    dre.receitaLiquida = {};
    dre.custosVariaveis = {};
    dre.outrosCustosVariaveis = {};
    dre.lucroBruto = {};
    dre.despesasFolha = {};
    dre.despesasMarketing = {};
    dre.despesasOperacionais = {};
    dre.outrasDespesasFixas = {};
    dre.ebitda = {};
    dre.depreciacao = {};
    dre.ebit = {};
    dre.despesasFinanceiras = {};
    dre.lucroAntesImpostos = {};
    dre.irpjCsll = {};
    dre.lucroLiquido = {};

    MONTHS.forEach(m => {
        const rb = num(dre.receitaBruta[m]);
        const imp = num(dre.impostosVendas[m]);
        dre.receitaLiquida[m] = rb - imp;

        dre.custosVariaveis[m] = num(p.cmv?.[m]) + num(p.comissoes?.[m]) + num(p.fretes?.[m]);

        const custVarCustom = somaDosItens(p.customCustosVariaveis, m);
        dre.outrosCustosVariaveis[m] = custVarCustom;

        dre.lucroBruto[m] = dre.receitaLiquida[m]! - dre.custosVariaveis[m]! - custVarCustom;

        dre.despesasFolha[m] = num(p.folhaPagamento?.[m]);
        dre.despesasMarketing[m] = num(p.marketingFixo?.[m]);
        dre.despesasOperacionais[m] = num(p.despesasOperacionais?.[m]) + num(p.aluguel?.[m]);
        dre.outrasDespesasFixas[m] = num(p.administrativo?.[m]) + somaDosItens(p.customCustosFixos, m);

        const totalDespesas = dre.despesasFolha[m]! + dre.despesasMarketing[m]! + dre.despesasOperacionais[m]! + dre.outrasDespesasFixas[m]!;
        dre.ebitda[m] = dre.lucroBruto[m]! - totalDespesas;

        dre.depreciacao[m] = num(inv.depreciacao[m]);
        dre.ebit[m] = dre.ebitda[m]! - dre.depreciacao[m]!;
        dre.despesasFinanceiras[m] = num(emp.juros[m]) + num(divida.juros[m]);
        dre.lucroAntesImpostos[m] = dre.ebit[m]! - dre.despesasFinanceiras[m]!;
    });

    // IRPJ/CSLL pelo regime tributário (no Real, apurado no acumulado do ano).
    dre.irpjCsll = irpjCsllMensal(taxes, dre.receitaBruta, dre.lucroAntesImpostos);
    MONTHS.forEach(m => {
        dre.lucroLiquido[m] = dre.lucroAntesImpostos[m]! - num(dre.irpjCsll[m]);
    });

    const { giro, giroDoMes } = giroDoPlano(p, investment);
    const estimado = giroDoAnoBase(anoBase, giroDoMes) ?? giro[0];
    // Saldo real de 31/12 informado pela pessoa vale mais que a estimativa pelos prazos. Vazio não é zero: usa a estimativa.
    const giroInicial: Giro = {
        ...estimado,
        contasAReceber: saldoInformado(bloco.contasAReceberInicial) ?? estimado.contasAReceber,
        fornecedores: saldoInformado(bloco.contasAPagarInicial) ?? estimado.fornecedores,
    };

    // O saldo de 31/12 que a pessoa distribuiu pelos meses fica em aberto até o mês em que ela disse que entra (ou sai).
    // Sem distribuição, tudo se resolve em janeiro, como sempre: a parcela em aberto é 0 e nada muda.
    const receberAntigo = distribuicaoDoSaldo(bloco.contasAReceberInicial, bloco.contasAReceberInicialPorMes).emAberto;
    const pagarAntigo = distribuicaoDoSaldo(bloco.contasAPagarInicial, bloco.contasAPagarInicialPorMes).emAberto;
    const giroDoCaixa: Giro[] = giro.map((g, i) => ({
        ...g,
        contasAReceber: g.contasAReceber + receberAntigo[i],
        fornecedores: g.fornecedores + pagarAntigo[i],
    }));

    // Só com a opção ligada: imposto da venda pago no mês seguinte; IRPJ/CSLL no mês seguinte ao fim do trimestre.
    // Desligada (ou ausente, plano antigo), nenhuma linha nova é criada e os números são os de sempre.
    const impostosDepois = bloco.impostosNoMesSeguinte === true;
    const impostosAPagar = MONTHS.map((m, i) => {
        let irDoTrimestre = 0;
        for (let k = i - (i % 3); k <= i; k++) irDoTrimestre += num(dre.irpjCsll[MONTHS[k]]);
        return num(dre.impostosVendas[m]) + irDoTrimestre;
    });
    // O imposto de dezembro do ano base é pago em janeiro; sem ele, vale o de janeiro (não inventa um salto).
    // O imposto de renda do último trimestre do ano base não é conhecido e não entra.
    const impostosAPagarInicial = impostosDepois
        ? (saldoInformado(anoBase?.impostosSobreFaturamento?.values2025?.dez) ?? num(dre.impostosVendas.jan))
        : 0;

    // Posição inicial (fim do ano base). O ativo não circulante do ano base não é acompanhado: só o do ano do plano.
    const caixaInicial = num(investment?.financing?.saldoCaixaFinal2025);
    const dividaInicial = valorPositivo(investment?.financing?.financiamentoCurtoPrazo)
        + valorPositivo(investment?.financing?.financiamentoLongoPrazo);
    const patrimonioInicial = caixaInicial + giroInicial.contasAReceber + giroInicial.estoques
        - giroInicial.fornecedores - impostosAPagarInicial - dividaInicial;
    const retirada = valorPositivo(bloco.retiradaMensal);

    const dfc = {} as DFC2026;
    (['lucroLiquido', 'depreciacao', 'variacaoContasAReceber', 'variacaoEstoques', 'variacaoFornecedores', 'fco', 'fci',
        'entradasDeEmprestimos', 'aportes', 'amortizacaoDeDividas', 'retiradaDeLucros', 'fcf',
        'variacaoCaixa', 'saldoInicialCaixa', 'saldoFinalCaixa'] as const).forEach(k => { dfc[k] = {}; });
    let caixa = caixaInicial;

    MONTHS.forEach((m, i) => {
        const antes = i === 0 ? giroInicial : giroDoCaixa[i - 1];
        const agora = giroDoCaixa[i];
        // Cada linha guarda o efeito no caixa: aumento de contas a receber e de estoque consome caixa.
        dfc.lucroLiquido[m] = dre.lucroLiquido[m]!;
        dfc.depreciacao[m] = dre.depreciacao[m]!;
        dfc.variacaoContasAReceber[m] = antes.contasAReceber - agora.contasAReceber;
        dfc.variacaoEstoques[m] = antes.estoques - agora.estoques;
        dfc.variacaoFornecedores[m] = agora.fornecedores - antes.fornecedores;
        dfc.fco[m] = dfc.lucroLiquido[m]! + dfc.depreciacao[m]! + dfc.variacaoContasAReceber[m]!
            + dfc.variacaoEstoques[m]! + dfc.variacaoFornecedores[m]!;
        if (impostosDepois) {
            const variacao = impostosAPagar[i] - (i === 0 ? impostosAPagarInicial : impostosAPagar[i - 1]);
            (dfc.variacaoImpostosAPagar ??= {})[m] = variacao;
            dfc.fco[m] = dfc.fco[m]! + variacao;
        }
        // O CAPEX do ano base não entra mais: já foi gasto. Só os investimentos do ano do plano saem do caixa.
        dfc.fci[m] = num(inv.fci[m]);
        // Só o principal sai aqui: os juros já saíram no lucro líquido.
        dfc.entradasDeEmprestimos[m] = num(emp.entradas[m]);
        dfc.aportes[m] = num(aportes[m]);
        dfc.amortizacaoDeDividas[m] = -((num(emp.parcelas[m]) - num(emp.juros[m])) + num(divida.amortizacao[m]));
        dfc.retiradaDeLucros[m] = -retirada;
        dfc.fcf[m] = dfc.entradasDeEmprestimos[m]! + dfc.aportes[m]! + dfc.amortizacaoDeDividas[m]! + dfc.retiradaDeLucros[m]!;

        dfc.variacaoCaixa[m] = dfc.fco[m]! + dfc.fci[m]! + dfc.fcf[m]!;
        dfc.saldoInicialCaixa[m] = caixa;
        caixa += dfc.variacaoCaixa[m]!;
        dfc.saldoFinalCaixa[m] = caixa;
    });

    const bp = {} as BP2026;
    (['caixa', 'contasAReceber', 'estoques', 'ativoCirculante', 'ativoNaoCirculante', 'totalAtivos', 'fornecedores',
        'emprestimosCurtoPrazo', 'passivoCirculante', 'emprestimosLongoPrazo', 'passivoNaoCirculante', 'capitalSocial',
        'lucrosAcumulados', 'patrimonioLiquido', 'totalPassivoPL', 'conferencia'] as const).forEach(k => { bp[k] = {}; });
    let aportesAcumulados = 0;
    let lucrosAcumulados = 0;

    MONTHS.forEach((m, i) => {
        bp.caixa[m] = dfc.saldoFinalCaixa[m];
        bp.contasAReceber[m] = giroDoCaixa[i].contasAReceber;
        bp.estoques[m] = giroDoCaixa[i].estoques;
        bp.ativoCirculante[m] = bp.caixa[m]! + bp.contasAReceber[m]! + bp.estoques[m]!;
        bp.ativoNaoCirculante[m] = num(inv.ativoNaoCirculante[m]);
        bp.totalAtivos[m] = bp.ativoCirculante[m]! + bp.ativoNaoCirculante[m]!;

        bp.fornecedores[m] = giroDoCaixa[i].fornecedores;
        bp.emprestimosCurtoPrazo[m] = num(divida.curtoPrazo[m]) + num(emp.curtoPrazo[m]);
        bp.emprestimosLongoPrazo[m] = num(divida.longoPrazo[m]) + num(emp.longoPrazo[m]);
        bp.passivoCirculante[m] = bp.fornecedores[m]! + bp.emprestimosCurtoPrazo[m]!;
        if (impostosDepois) {
            (bp.impostosAPagar ??= {})[m] = impostosAPagar[i];
            bp.passivoCirculante[m] = bp.passivoCirculante[m]! + impostosAPagar[i];
        }
        bp.passivoNaoCirculante[m] = bp.emprestimosLongoPrazo[m];

        // O patrimônio é construído, não é a sobra do balanço: assim a conferência mostra se algo não fecha.
        aportesAcumulados += dfc.aportes[m]!;
        lucrosAcumulados += dre.lucroLiquido[m]! - retirada;
        bp.capitalSocial[m] = patrimonioInicial + aportesAcumulados;
        bp.lucrosAcumulados[m] = lucrosAcumulados;
        bp.patrimonioLiquido[m] = bp.capitalSocial[m]! + bp.lucrosAcumulados[m]!;
        bp.totalPassivoPL[m] = bp.passivoCirculante[m]! + bp.passivoNaoCirculante[m]! + bp.patrimonioLiquido[m]!;
        bp.conferencia[m] = bp.totalAtivos[m]! - bp.totalPassivoPL[m]!;
    });

    return { dre, dfc, bp };
};

// Valor vazio, texto ou negativo vale 0.
const valorPositivo = (valor: unknown): number => Math.max(0, num(valor));
const prazoEmDias = valorPositivo;

export type Giro = { contasAReceber: number; estoques: number; fornecedores: number };

/** Saldo digitado: número finito e não negativo. Vazio, texto ou negativo = não informado (não é zero). */
const saldoInformado = (valor: unknown): number | undefined =>
    typeof valor === 'number' && Number.isFinite(valor) && valor >= 0 ? valor : undefined;

export interface DistribuicaoDoSaldo {
    /** Quanto do saldo de 31/12 ainda está em aberto no fim de cada mês (jan a dez). */
    emAberto: number[];
    /** Parte do saldo que a pessoa não pôs em mês nenhum: entra (ou sai) em janeiro. */
    semDistribuir: number;
    /** Quanto a soma dos meses passa do saldo: o que passa é ignorado, na ordem dos meses. */
    aMais: number;
    /** Há ao menos um mês preenchido. */
    distribuido: boolean;
}

/**
 * Em que mês o saldo de 31/12 do ano base entra (a receber) ou sai (a pagar). Sem saldo informado ou sem
 * nenhum mês preenchido, tudo acontece em janeiro (nada fica em aberto). Valor de mês vazio, texto ou negativo vale 0.
 */
export const distribuicaoDoSaldo = (saldo: unknown, porMes: unknown): DistribuicaoDoSaldo => {
    const total = saldoInformado(saldo);
    const meses = porMes && typeof porMes === 'object' ? porMes as Record<string, unknown> : {};
    const valores = MONTHS.map(m => saldoInformado(meses[m]) ?? 0);
    const soma = valores.reduce((a, b) => a + b, 0);
    if (total === undefined || soma === 0) return { emAberto: MONTHS.map(() => 0), semDistribuir: 0, aMais: 0, distribuido: false };
    // Diferença em centavos inteiros: 100,10 + 200,20 não pode virar "falta R$ 0,00" por resto de ponto flutuante.
    const diferenca = Math.round((total - soma) * 100) / 100;
    const semDistribuir = Math.max(0, diferenca);
    let resta = total;
    const emAberto = valores.map((v, i) => {
        resta -= Math.min(resta, v + (i === 0 ? semDistribuir : 0));
        return resta;
    });
    return { emAberto, semDistribuir, aMais: Math.max(0, -diferenca), distribuido: true };
};

/** Capital de giro de cada mês do plano, pelos prazos médios. Prazo vazio, 0, texto ou negativo vale 0 dias (o sistema não chuta 30). */
const giroDoPlano = (p: Partial<ScenarioProjectionData>, investment: PlanData['investment'] | undefined) => {
    const capitalDeGiro = investment?.workingCapital;
    const prazoReceb = prazoEmDias(capitalDeGiro?.prazoMedioRecebimento);
    const prazoEstoque = prazoEmDias(capitalDeGiro?.prazoMedioEstocagem);
    const prazoPagto = prazoEmDias(capitalDeGiro?.prazoMedioPagamento);
    const giroDoMes = (receita: number, cmv: number, comprasEOperacao: number): Giro => ({
        contasAReceber: receita * prazoReceb / 30,
        // Estoque é só do que foi vendido (CMV): comissão e frete não ficam na prateleira.
        estoques: cmv * prazoEstoque / 30,
        fornecedores: comprasEOperacao * prazoPagto / 30,
    });
    const giro = MONTHS.map(m => giroDoMes(
        num(p.receitaBruta?.[m]), num(p.cmv?.[m]),
        // Mesma ordem de soma da DRE (custos variáveis + operacionais): o resultado tem de sair idêntico ao gravado.
        (num(p.cmv?.[m]) + num(p.comissoes?.[m]) + num(p.fretes?.[m])) + (num(p.despesasOperacionais?.[m]) + num(p.aluguel?.[m])),
    ));
    return { giro, giroDoMes };
};

/**
 * O que o sistema estima de a receber, estoque e a pagar em 31/12 do ano base, quando a pessoa não informa o saldo real:
 * as fórmulas dos prazos sobre dezembro do ano base (ou sobre janeiro do plano, sem dezembro).
 */
export const giroInicialEstimado = (
    proj: ScenarioProjectionData | undefined, investment: PlanData['investment'] | undefined, anoBase?: FinancialSheetData,
): Giro => {
    const { giro, giroDoMes } = giroDoPlano((proj || {}) as Partial<ScenarioProjectionData>, investment);
    return giroDoAnoBase(anoBase, giroDoMes) ?? giro[0];
};

/**
 * Capital de giro do fim do ano base, pelas mesmas fórmulas aplicadas a dezembro do ano base.
 * Receita de dezembro ausente (vazia ou não numérica: o ano base pode ainda estar correndo) devolve
 * `undefined` e a posição inicial vira a de janeiro. Dezembro com 0 informado é posição válida (zerada).
 */
const giroDoAnoBase = (
    anoBase: FinancialSheetData | undefined,
    giroDoMes: (receita: number, cmv: number, comprasEOperacao: number) => Giro,
): Giro | undefined => {
    const dez = (linha: { values2025?: MonthlyData } | undefined) => num(linha?.values2025?.dez);
    const receitaDez = anoBase?.receitaBruta?.values2025?.dez as unknown;
    const informada = typeof receitaDez === 'number' ? Number.isFinite(receitaDez)
        : typeof receitaDez === 'string' && receitaDez.trim() !== '' && Number.isFinite(parseFloat(receitaDez));
    if (!anoBase || !informada) return undefined;
    const cmv = dez(anoBase.cmv);
    return giroDoMes(
        dez(anoBase.receitaBruta), cmv,
        cmv + dez(anoBase.comissoes) + dez(anoBase.fretes) + dez(anoBase.despesasOperacionais) + dez(anoBase.aluguel),
    );
};

/** Custos variáveis da DRE: CMV + comissões + fretes + custos variáveis personalizados. */
export const custosVariaveisDaDre = (dre: Partial<DRE2026> | undefined): MonthlyData =>
    MONTHS.reduce((acc, m) => ({
        ...acc,
        [m]: num(dre?.custosVariaveis?.[m]) + num(dre?.outrosCustosVariaveis?.[m]),
    }), {} as MonthlyData);

/** Despesas fixas da DRE: folha + marketing + operacionais (com aluguel) + outras despesas fixas. */
export const despesasFixasDaDre = (dre: Partial<DRE2026> | undefined): MonthlyData =>
    MONTHS.reduce((acc, m) => ({
        ...acc,
        [m]: num(dre?.despesasFolha?.[m]) + num(dre?.despesasMarketing?.[m])
            + num(dre?.despesasOperacionais?.[m]) + num(dre?.outrasDespesasFixas?.[m]),
    }), {} as MonthlyData);
