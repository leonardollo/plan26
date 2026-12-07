import { MONTHS, MONTH_LABELS } from '../types';
import type { BP2026, DFC2026, DRE2026, FinancialPlan2026, FinancialPlanSheetRow, Month } from '../types';
import { num } from './calculos/impostos';

/**
 * Como a coluna do ano soma a linha: fluxo soma os 12 meses; saldo de início pega janeiro;
 * saldo de fim (e todo o balanço) pega dezembro. Somar saldos dava o "caixa de 49 milhões".
 */
export type TotalDoAno = 'soma' | 'janeiro' | 'dezembro';

export interface LinhaDoPlano<K extends string> {
    key: K;
    label: string;
    /** De onde vem o número, em uma frase curta. */
    deOndeVem?: string;
    isBold?: boolean;
    total?: TotalDoAno;
    /** Linha que só existe quando a pessoa liga a opção: sem o dado, a tabela não mostra a linha. */
    opcional?: boolean;
}

export const LINHAS_DRE: LinhaDoPlano<keyof DRE2026 & string>[] = [
    { key: 'receitaBruta', label: 'Receita bruta', deOndeVem: 'receita do cenário escolhido' },
    { key: 'impostosVendas', label: '(-) Impostos sobre as vendas', deOndeVem: 'receita × alíquota dos impostos da venda' },
    { key: 'receitaLiquida', label: '(=) Receita líquida', deOndeVem: 'receita bruta − impostos sobre as vendas', isBold: true },
    { key: 'custosVariaveis', label: '(-) Custos variáveis (o que foi vendido, comissões e fretes)', deOndeVem: 'custo do que foi vendido (CMV) + comissões + fretes do cenário' },
    { key: 'outrosCustosVariaveis', label: '(-) Outros custos variáveis (os que você criou)', deOndeVem: 'linhas de custo variável que você criou' },
    { key: 'lucroBruto', label: '(=) Lucro bruto', deOndeVem: 'receita líquida − custos variáveis', isBold: true },
    { key: 'despesasFolha', label: '(-) Despesas com pessoal', deOndeVem: 'folha do ano base corrigida + contratações novas' },
    { key: 'despesasMarketing', label: '(-) Despesas de marketing', deOndeVem: 'marketing do cenário' },
    { key: 'despesasOperacionais', label: '(-) Despesas operacionais', deOndeVem: 'despesas operacionais + aluguel do cenário' },
    { key: 'outrasDespesasFixas', label: '(-) Administrativo e outras despesas fixas', deOndeVem: 'administrativo + despesas fixas que você criou + gastos das ações' },
    { key: 'ebitda', label: '(=) Resultado da operação (EBITDA)', deOndeVem: 'lucro bruto − despesas', isBold: true },
    { key: 'depreciacao', label: '(-) Depreciação', deOndeVem: 'desgaste mensal dos investimentos do ano' },
    { key: 'ebit', label: '(=) Resultado depois da depreciação (EBIT)', deOndeVem: 'resultado da operação − depreciação', isBold: true },
    { key: 'despesasFinanceiras', label: '(-) Juros de empréstimos', deOndeVem: 'juros dos empréstimos novos e da dívida atual' },
    { key: 'lucroAntesImpostos', label: '(=) Lucro antes do imposto de renda', deOndeVem: 'resultado depois da depreciação − juros', isBold: true },
    { key: 'irpjCsll', label: '(-) Imposto de renda e contribuição social (IRPJ e CSLL)', deOndeVem: 'pelo regime tributário da tela de Impostos' },
    { key: 'lucroLiquido', label: '(=) Lucro líquido', deOndeVem: 'o que sobra no fim do mês', isBold: true },
];

export const LINHAS_DFC: LinhaDoPlano<keyof DFC2026 & string>[] = [
    { key: 'lucroLiquido', label: 'Lucro líquido', deOndeVem: 'vem do resultado (DRE)' },
    { key: 'depreciacao', label: '(+) Depreciação', deOndeVem: 'é custo no resultado, mas não sai dinheiro do caixa' },
    { key: 'variacaoContasAReceber', label: '(±) Contas a receber', deOndeVem: 'se sobem, tiram do caixa: receita do mês × prazo de recebimento ÷ 30' },
    { key: 'variacaoEstoques', label: '(±) Estoque', deOndeVem: 'se sobe, tira do caixa: CMV do mês × prazo de estoque ÷ 30' },
    { key: 'variacaoFornecedores', label: '(±) Fornecedores', deOndeVem: 'se sobem, deixam no caixa: (custos variáveis + operacionais) × prazo de pagamento ÷ 30' },
    { key: 'variacaoImpostosAPagar', label: '(±) Impostos a pagar', deOndeVem: 'o imposto do mês sai do caixa no mês seguinte; o imposto de renda, no mês depois do trimestre', opcional: true },
    { key: 'fco', label: '(=) Caixa da operação (FCO, fluxo de caixa operacional)', deOndeVem: 'soma das linhas acima', isBold: true },
    { key: 'fci', label: '(-) Investimentos (FCI, fluxo de caixa de investimentos)', deOndeVem: 'compras de bens do ano, no mês da compra', isBold: true },
    { key: 'entradasDeEmprestimos', label: '(+) Empréstimos recebidos', deOndeVem: 'valor dos empréstimos novos, no mês de entrada' },
    { key: 'aportes', label: '(+) Aportes de sócios', deOndeVem: 'aportes informados em Investimentos e financiamentos' },
    { key: 'amortizacaoDeDividas', label: '(-) Pagamento de dívidas (só o principal)', deOndeVem: 'parcela − juros, da dívida nova e da atual; os juros já saíram no lucro' },
    { key: 'retiradaDeLucros', label: '(-) Retirada de lucros dos sócios', deOndeVem: 'valor por mês informado em Investimentos e financiamentos' },
    { key: 'fcf', label: '(=) Caixa dos financiamentos (FCF, fluxo de caixa de financiamentos)', deOndeVem: 'soma dos empréstimos, aportes, pagamentos e retiradas', isBold: true },
    { key: 'variacaoCaixa', label: '(=) Variação do caixa no mês', deOndeVem: 'operação + investimentos + financiamentos', isBold: true },
    { key: 'saldoInicialCaixa', label: 'Caixa no início do mês', deOndeVem: 'em janeiro, o saldo de caixa do fim do ano base', total: 'janeiro' },
    { key: 'saldoFinalCaixa', label: '(=) Caixa no fim do mês', deOndeVem: 'caixa no início + variação do mês', isBold: true, total: 'dezembro' },
];

export const LINHAS_BP: LinhaDoPlano<keyof BP2026 & string>[] = [
    { key: 'caixa', label: 'Caixa', deOndeVem: 'caixa no fim do mês, do fluxo de caixa' },
    { key: 'contasAReceber', label: 'Contas a receber', deOndeVem: 'receita do mês × prazo de recebimento ÷ 30' },
    { key: 'estoques', label: 'Estoque', deOndeVem: 'CMV do mês × prazo de estoque ÷ 30' },
    { key: 'ativoCirculante', label: '(=) Ativo circulante', deOndeVem: 'caixa + contas a receber + estoque', isBold: true },
    { key: 'ativoNaoCirculante', label: '(+) Ativo não circulante', deOndeVem: 'investimentos do ano menos a depreciação' },
    { key: 'totalAtivos', label: '(=) Total de ativos', deOndeVem: 'o que a empresa tem', isBold: true },
    { key: 'fornecedores', label: 'Fornecedores', deOndeVem: '(custos variáveis + operacionais) × prazo de pagamento ÷ 30' },
    { key: 'impostosAPagar', label: 'Impostos a pagar', deOndeVem: 'imposto do mês, pago no mês seguinte, e imposto de renda do trimestre', opcional: true },
    { key: 'emprestimosCurtoPrazo', label: 'Empréstimos de curto prazo', deOndeVem: 'o que vence nos próximos 12 meses' },
    { key: 'passivoCirculante', label: '(=) Passivo circulante', deOndeVem: 'fornecedores + impostos a pagar (se houver) + empréstimos de curto prazo', isBold: true },
    { key: 'emprestimosLongoPrazo', label: '(+) Empréstimos de longo prazo', deOndeVem: 'o que vence depois de 12 meses' },
    { key: 'passivoNaoCirculante', label: '(=) Passivo não circulante', deOndeVem: 'empréstimos de longo prazo', isBold: true },
    { key: 'capitalSocial', label: 'Patrimônio no início do ano e aportes', deOndeVem: 'o que a empresa tinha menos o que devia no fim do ano base + aportes do ano' },
    { key: 'lucrosAcumulados', label: 'Lucros do ano que ficaram na empresa', deOndeVem: 'lucro líquido acumulado − retiradas dos sócios' },
    { key: 'patrimonioLiquido', label: '(=) Patrimônio líquido', deOndeVem: 'soma das duas linhas acima', isBold: true },
    { key: 'totalPassivoPL', label: '(=) Total do passivo e patrimônio', deOndeVem: 'o que a empresa deve + o patrimônio', isBold: true },
    { key: 'conferencia', label: 'Conferência (tem de dar zero)', deOndeVem: 'total de ativos − total do passivo e patrimônio' },
];

/**
 * Valor de uma coluna que junta vários meses (trimestre ou ano). Mesma regra da coluna do ano:
 * fluxo soma; 'janeiro' pega o primeiro mês do período (saldo de início); 'dezembro', o último (saldo de fim).
 * Saldos nunca são somados.
 */
export const totalDoPeriodo = (
    linha: FinancialPlanSheetRow | undefined, meses: readonly Month[], total: TotalDoAno = 'soma',
): number => {
    if (meses.length === 0) return 0;
    if (total === 'janeiro') return num(linha?.[meses[0]]);
    if (total === 'dezembro') return num(linha?.[meses[meses.length - 1]]);
    return meses.reduce((s, m) => s + num(linha?.[m]), 0);
};

/** Valor da coluna do ano. No balanço (saldo), toda linha vale o de dezembro. */
export const totalDoAno = (linha: FinancialPlanSheetRow | undefined, total: TotalDoAno = 'soma'): number =>
    totalDoPeriodo(linha, MONTHS, total);

export type VisaoDaTabela = 'mes' | 'trimestre' | 'ano';

export interface ColunaDaVisao { chave: string; rotulo: string; meses: Month[] }

/** Colunas da tabela para cada "Ver:": 12 meses, 4 trimestres ou só o ano. */
export const colunasDaVisao = (visao: VisaoDaTabela): ColunaDaVisao[] => {
    if (visao === 'ano') return [{ chave: 'ano', rotulo: 'Ano', meses: [...MONTHS] }];
    if (visao === 'trimestre') {
        return [0, 1, 2, 3].map(t => ({ chave: `t${t + 1}`, rotulo: `${t + 1}º trimestre`, meses: MONTHS.slice(t * 3, t * 3 + 3) }));
    }
    return MONTHS.map(m => ({ chave: m, rotulo: MONTH_LABELS[m], meses: [m] }));
};

const numeroValido = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Linha calculada: objeto com ao menos um mês numérico. Plano nunca calculado (ou estragado) não tem. */
const linhaCalculada = (linha: unknown): linha is FinancialPlanSheetRow =>
    !!linha && typeof linha === 'object' && MONTHS.some(m => numeroValido((linha as Record<string, unknown>)[m]));

const linhaDe = (bloco: unknown, chave: string): FinancialPlanSheetRow | undefined => {
    if (!bloco || typeof bloco !== 'object') return undefined;
    const linha = (bloco as Record<string, unknown>)[chave];
    return linhaCalculada(linha) ? linha : undefined;
};

export interface ResumoDoAno {
    lucroLiquido: number | null;
    caixaNoFim: number | null;
    menorCaixa: { mes: Month; valor: number } | null;
    dividaNoFim: number | null;
    primeiroMesNegativo: { mes: Month; valor: number } | null;
}

/**
 * Os cartões do topo do Planejamento Financeiro, lidos das mesmas linhas que as tabelas mostram
 * (DRE lucro líquido, caixa no fim do mês do fluxo de caixa, empréstimos do balanço).
 * Plano ainda não calculado: null (a tela mostra "—", não R$ 0).
 */
export const resumoDoAno = (plano: Partial<FinancialPlan2026> | undefined): ResumoDoAno => {
    const lucro = linhaDe(plano?.dre, 'lucroLiquido');
    const caixa = linhaDe(plano?.dfc, 'saldoFinalCaixa');
    const curto = linhaDe(plano?.bp, 'emprestimosCurtoPrazo');
    const longo = linhaDe(plano?.bp, 'emprestimosLongoPrazo');

    let menorCaixa: ResumoDoAno['menorCaixa'] = null;
    let primeiroMesNegativo: ResumoDoAno['primeiroMesNegativo'] = null;
    if (caixa) {
        MONTHS.forEach(m => {
            const valor = num(caixa[m]);
            if (!menorCaixa || valor < menorCaixa.valor) menorCaixa = { mes: m, valor };
            if (!primeiroMesNegativo && valor < 0) primeiroMesNegativo = { mes: m, valor };
        });
    }

    return {
        lucroLiquido: lucro ? totalDoAno(lucro) : null,
        caixaNoFim: caixa ? totalDoAno(caixa, 'dezembro') : null,
        menorCaixa,
        dividaNoFim: curto || longo ? totalDoAno(curto, 'dezembro') + totalDoAno(longo, 'dezembro') : null,
        primeiroMesNegativo,
    };
};

/** Maior diferença do balanço nos 12 meses (em valor absoluto). Plano sem a linha nova vale 0. */
export const diferencaDoBalanco = (bp: Partial<BP2026> | undefined): number =>
    MONTHS.reduce((maior, m) => Math.max(maior, Math.abs(num(bp?.conferencia?.[m]))), 0);

export interface MesDeCaixaMenor { mes: Month; variacao: number; maiorPeso: { rotulo: string; valor: number } | null }

// O que pode tirar dinheiro do caixa no mês, com o nome que a pessoa lê.
const SAIDAS_DO_CAIXA: { key: string; rotulo: string }[] = [
    { key: 'lucroLiquido', rotulo: 'prejuízo do mês' },
    { key: 'variacaoContasAReceber', rotulo: 'aumento do que os clientes ainda não pagaram' },
    { key: 'variacaoEstoques', rotulo: 'aumento do estoque' },
    { key: 'variacaoFornecedores', rotulo: 'pagamento a fornecedores' },
    { key: 'variacaoImpostosAPagar', rotulo: 'pagamento de impostos' },
    { key: 'fci', rotulo: 'investimentos' },
    { key: 'amortizacaoDeDividas', rotulo: 'pagamento de dívidas' },
    { key: 'retiradaDeLucros', rotulo: 'retirada dos sócios' },
];

/** Meses em que o caixa diminui e a linha do fluxo de caixa que mais pesa em cada um. Plano não calculado: lista vazia. */
export const mesesEmQueOCaixaDiminui = (dfc: Partial<DFC2026> | undefined): MesDeCaixaMenor[] => {
    const variacao = linhaDe(dfc, 'variacaoCaixa');
    if (!variacao) return [];
    return MONTHS.filter(m => num(variacao[m]) < 0).map(m => {
        let maiorPeso: MesDeCaixaMenor['maiorPeso'] = null;
        SAIDAS_DO_CAIXA.forEach(({ key, rotulo }) => {
            const valor = num(linhaDe(dfc, key)?.[m]);
            if (valor < 0 && (!maiorPeso || valor < maiorPeso.valor)) maiorPeso = { rotulo, valor };
        });
        return { mes: m, variacao: num(variacao[m]), maiorPeso };
    });
};
