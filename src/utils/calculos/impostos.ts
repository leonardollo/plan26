import { FinancialSheetData, MONTHS, MonthlyData, TaxesData } from '../../types';
import { ABA, SECAO_FORA_DA_OPERACAO } from '../levantamento/chaves';

// Lucro Real: IRPJ 15% + adicional de 10% sobre o que passar de R$ 20 mil/mês + CSLL 9% (Lei 9.249/95 e 9.430/96).
const IRPJ_ALIQUOTA = 0.15;
const IRPJ_ADICIONAL_ALIQUOTA = 0.10;
const IRPJ_ADICIONAL_LIMITE_MENSAL = 20000;
const CSLL_ALIQUOTA = 0.09;

export type Regime = 'Simples Nacional' | 'Lucro Presumido' | 'Lucro Real';
export const REGIMES: readonly Regime[] = ['Simples Nacional', 'Lucro Presumido', 'Lucro Real'];

/** Um dos três regimes, exatamente como gravado; qualquer outra coisa (vazio, texto livre) dá null. */
export const regimeConhecido = (valor: unknown): Regime | null =>
    REGIMES.includes(valor as Regime) ? (valor as Regime) : null;

/** null, undefined, NaN e string vazia valem 0. */
export const num = (valor: unknown): number => {
    let n: number;
    if (typeof valor === 'number') n = valor;
    else if (typeof valor === 'string') n = parseFloat(valor);
    else {
        // Objeto gravado no banco sem toString usável ({ toString: null }) fazia o String() lançar e derrubar a tela:
        // vale vazio. O que já convertia sem lançar continua dando o mesmo número.
        try { n = parseFloat(String(valor ?? '')); } catch { n = NaN; }
    }
    return Number.isFinite(n) ? n : 0;
};

// Regime vazio ou desconhecido (planos antigos) conta como Simples, o padrão do app.
const regimeDe = (taxes: Partial<TaxesData>): Regime => regimeConhecido(taxes.regimeTributario) ?? 'Simples Nacional';

/** Alíquota (em %) dos impostos sobre a receita bruta, sem IRPJ e CSLL fora do Simples. */
export const aliquotaDeducao = (taxes: Partial<TaxesData>): number => {
    const efetiva = num(taxes.aliquotaEfetiva);
    if (efetiva > 0) return efetiva;
    if (regimeDe(taxes) === 'Simples Nacional') return num(taxes.simplesNacional);
    // IRPJ e CSLL ficam de fora: no Presumido e no Real eles são calculados à parte.
    return num(taxes.iss) + num(taxes.icms) + num(taxes.pis) + num(taxes.cofins);
};

// ano-real:início
// EC 132/2023 e LC 214/2025: em 2027 o PIS e a COFINS deixam de existir e entra a CBS.
export const ANO_DA_CBS = 2027;
// 11,2% de CBS + 0,1% de IBS em 2027-28; referência do TCU de 28/10/2026. Atualizar quando o Senado fixar a alíquota.
export const CBS_DE_REFERENCIA = 11.3;
// ano-real:fim

const somaDoAno = (valores: MonthlyData | undefined): number =>
    MONTHS.reduce((s, m) => s + num(valores?.[m]), 0);

/** Soma só os meses do ano base que têm receita E imposto lançados; `mesesComReceita` conta os que têm receita. */
export function numerosDoAnoBase(base: Partial<FinancialSheetData>): {
    receita: number; impostos: number; meses: number; mesesComReceita: number;
} {
    let receita = 0, impostos = 0, meses = 0, mesesComReceita = 0;
    MONTHS.forEach(m => {
        const r = num(base.receitaBruta?.values2025?.[m]);
        const i = num(base.impostosSobreFaturamento?.values2025?.[m]);
        if (r > 0) mesesComReceita++;
        if (r > 0 && i > 0) { receita += r; impostos += i; meses++; }
    });
    return { receita, impostos, meses, mesesComReceita };
}

/** Impostos ÷ receita bruta do ano base, em %, só dos meses com receita e imposto. null quando não há nenhum. */
export function aliquotaPelosNumerosDoAnoBase(base: Partial<FinancialSheetData>): number | null {
    const { receita, impostos, meses } = numerosDoAnoBase(base);
    if (meses === 0) return null;
    return (impostos / receita) * 100;
}

/** true quando, em todos os meses lançados, o imposto é a receita × a alíquota (o que o app grava em
 *  `applyTaxesTo2025`, com 1 centavo de folga): essa linha não serve para conferir a alíquota. */
export function linhaPreenchidaPeloApp(base: Partial<FinancialSheetData>, aliquota: number): boolean {
    let lancados = 0;
    for (const m of MONTHS) {
        const r = num(base.receitaBruta?.values2025?.[m]);
        const i = num(base.impostosSobreFaturamento?.values2025?.[m]);
        if (r <= 0 || i <= 0) continue;
        lancados++;
        if (Math.abs(i - (r * aliquota) / 100) > 0.01 + 1e-9) return false;
    }
    return lancados > 0;
}

export type AnexoDoSimples = 'I' | 'II' | 'III' | 'IV' | 'V';

const ANEXOS_POR_ALGARISMO: Record<string, AnexoDoSimples> = { '1': 'I', '2': 'II', '3': 'III', '4': 'IV', '5': 'V' };

/** Lê "Anexo III", "anexo 3", "iii", "3". null quando não reconhece. */
export function lerAnexoDoSimples(texto: string | null | undefined): AnexoDoSimples | null {
    const limpo = String(texto ?? '').trim().toLowerCase().replace(/^anexo\s*/, '').trim().toUpperCase();
    if (limpo === 'I' || limpo === 'II' || limpo === 'III' || limpo === 'IV' || limpo === 'V') return limpo;
    return ANEXOS_POR_ALGARISMO[limpo] ?? null;
}

// ano-real:início
// LC 123/2006, tabelas da LC 155/2016. Cada faixa: [teto do faturamento de 12 meses, alíquota nominal %, parcela a deduzir R$].
const FAIXAS_DO_SIMPLES: Record<AnexoDoSimples, Array<[number, number, number]>> = {
    I: [[180000, 4, 0], [360000, 7.3, 5940], [720000, 9.5, 13860], [1800000, 10.7, 22500], [3600000, 14.3, 87300], [4800000, 19, 378000]],
    II: [[180000, 4.5, 0], [360000, 7.8, 5940], [720000, 10, 13860], [1800000, 11.2, 22500], [3600000, 14.7, 85500], [4800000, 30, 720000]],
    III: [[180000, 6, 0], [360000, 11.2, 9360], [720000, 13.5, 17640], [1800000, 16, 35640], [3600000, 21, 125640], [4800000, 33, 648000]],
    IV: [[180000, 4.5, 0], [360000, 9, 8100], [720000, 10.2, 12420], [1800000, 14, 39780], [3600000, 22, 183780], [4800000, 33, 828000]],
    V: [[180000, 15.5, 0], [360000, 18, 4500], [720000, 19.5, 9900], [1800000, 20.5, 17100], [3600000, 23, 62100], [4800000, 30.5, 540000]],
};
// ano-real:fim

/** Faixa do Simples (1 a 6) em que cai o faturamento de 12 meses; null fora de 0 a 4.800.000. */
export function faixaDoSimples(faturamento12Meses: number): number | null {
    if (!(faturamento12Meses > 0)) return null;
    const indice = FAIXAS_DO_SIMPLES.I.findIndex(([teto]) => faturamento12Meses <= teto);
    return indice === -1 ? null : indice + 1;
}

/** Faixa, alíquota nominal (%) e parcela a deduzir (R$) do anexo para o faturamento; null fora de 0 a 4.800.000. */
export function faixaDoSimplesDoAnexo(
    anexo: AnexoDoSimples,
    faturamento12Meses: number,
): { faixa: number; nominal: number; parcela: number } | null {
    const faixa = faixaDoSimples(faturamento12Meses);
    if (faixa === null) return null;
    const [, nominal, parcela] = FAIXAS_DO_SIMPLES[anexo][faixa - 1];
    return { faixa, nominal, parcela };
}

/** Alíquota efetiva do Simples (LC 123/2006, tabelas da LC 155/2016), em %: (RBT12 × alíquota − parcela) ÷ RBT12.
 *  null quando o faturamento é ≤ 0 ou passa de 4.800.000. */
export function aliquotaEfetivaDoSimples(anexo: AnexoDoSimples, faturamento12Meses: number): number | null {
    const f = faixaDoSimplesDoAnexo(anexo, faturamento12Meses);
    if (f === null) return null;
    return ((faturamento12Meses * (f.nominal / 100) - f.parcela) / faturamento12Meses) * 100;
}

/** Os números da conta da CBS sugerida: receita e custos variáveis do ano base (CMV, comissões, fretes e os outros). */
export const contaDaCbs = (base: Partial<FinancialSheetData>): { receita: number; variaveis: number; cbs: number } => {
    const receita = somaDoAno(base.receitaBruta?.values2025);
    const variaveis =
        somaDoAno(base.cmv?.values2025) +
        somaDoAno(base.comissoes?.values2025) +
        somaDoAno(base.fretes?.values2025) +
        (base.customCustosVariaveis ?? []).reduce((s, item) => s + somaDoAno(item?.values2025), 0);
    if (receita <= 0) return { receita, variaveis, cbs: CBS_DE_REFERENCIA };
    // A CBS é não cumulativa: o crédito das compras, aproximado pelos custos variáveis, sai do imposto.
    const fracao = Math.min(1, Math.max(0, 1 - variaveis / receita));
    return { receita, variaveis, cbs: CBS_DE_REFERENCIA * fracao };
};

/** CBS sugerida (em %) a partir da base: a referência sobre a parte da receita que não é custo variável. */
export const cbsSugerida = (base: Partial<FinancialSheetData>): number => contaDaCbs(base).cbs;

/** Alíquota (em %) dos impostos sobre a receita no ano do plano; a partir da CBS, ela substitui PIS e COFINS. */
export const aliquotaDoAnoDoPlano = (
    taxes: Partial<TaxesData>,
    anoPlano: number,
    base: Partial<FinancialSheetData>,
): number => {
    if (anoPlano < ANO_DA_CBS) return aliquotaDeducao(taxes);
    const efetiva = num(taxes.aliquotaEfetiva);
    if (efetiva > 0) return efetiva;
    if (regimeDe(taxes) === 'Simples Nacional') return num(taxes.simplesNacional);
    // Campo apagado grava 0: vazio ou zero usa a sugestão, como a alíquota efetiva.
    const cbsDigitada = num(taxes.cbsEfetiva);
    const cbs = cbsDigitada > 0 ? cbsDigitada : cbsSugerida(base);
    return num(taxes.iss) + num(taxes.icms) + cbs;
};

// Imposto do Lucro Real sobre uma base positiva acumulada em `meses` meses.
const irpjCsllLucroReal = (base: number, meses: number): number => {
    if (base <= 0) return 0;
    const adicional = Math.max(0, base - IRPJ_ADICIONAL_LIMITE_MENSAL * meses);
    return IRPJ_ALIQUOTA * base + IRPJ_ADICIONAL_ALIQUOTA * adicional + CSLL_ALIQUOTA * base;
};

const zerado = (): MonthlyData => MONTHS.reduce((acc, m) => ({ ...acc, [m]: 0 }), {} as MonthlyData);

// Lucro Presumido com alíquota efetiva: IRPJ e CSLL estão dentro dela, salvo quando o aluno responde que não.
// Resposta ausente (plano antigo) vale sim, para a DRE de plano existente não mudar.
const efetivaJaIncluiIrpjCsll = (taxes: Partial<TaxesData>): boolean =>
    num(taxes.aliquotaEfetiva) > 0 && taxes.aliquotaIncluiIrpjCsll !== false;

/** IRPJ + CSLL de cada mês pelo regime. Os 12 meses estão sempre presentes. */
export const irpjCsllMensal = (
    taxes: Partial<TaxesData>,
    receitaBruta: MonthlyData,
    lair: MonthlyData,
): MonthlyData => {
    const resultado = zerado();
    const regime = regimeDe(taxes);

    // Simples: o DAS já inclui IRPJ e CSLL.
    if (regime === 'Simples Nacional') return resultado;

    if (regime === 'Lucro Presumido') {
        if (efetivaJaIncluiIrpjCsll(taxes)) return resultado;
        const aliquota = (num(taxes.irpj) + num(taxes.csll)) / 100;
        MONTHS.forEach(m => { resultado[m] = aliquota * num(receitaBruta?.[m]); });
        return resultado;
    }

    // Real: apuração anual com compensação de prejuízo no ano; o mês recebe a variação do acumulado.
    let lairAcumulado = 0;
    let impostoAnterior = 0;
    MONTHS.forEach((m, indice) => {
        lairAcumulado += num(lair?.[m]);
        const impostoAcumulado = irpjCsllLucroReal(lairAcumulado, indice + 1);
        resultado[m] = impostoAcumulado - impostoAnterior;
        impostoAnterior = impostoAcumulado;
    });
    return resultado;
};

/** IRPJ + CSLL do ano inteiro, como um único período de 12 meses. */
export const irpjCsllAnual = (
    taxes: Partial<TaxesData>,
    receitaBrutaAnual: number,
    lairAnual: number,
): number => {
    const regime = regimeDe(taxes);
    if (regime === 'Simples Nacional') return 0;
    if (regime === 'Lucro Presumido') {
        if (efetivaJaIncluiIrpjCsll(taxes)) return 0;
        return ((num(taxes.irpj) + num(taxes.csll)) / 100) * num(receitaBrutaAnual);
    }
    return irpjCsllLucroReal(num(lairAnual), MONTHS.length);
};

/** O IRPJ e a CSLL estão dentro da alíquota? 'nao-respondido': Presumido com o percentual único e a resposta ausente
 *  (padrão de plano antigo), que a conta trata como "sim". */
export type RespostaDoIr = 'sim' | 'nao' | 'nao-respondido';

export interface TotalDeImpostos {
    /** Impostos sobre a venda, em % da receita (a alíquota que o plano usa). */
    sobreAVenda: number;
    /** IRPJ + CSLL à parte, em % da receita; null no Lucro Real sem lucro do cenário ou sem receita. */
    irpjCsll: number | null;
    total: number;
    incluiIr: RespostaDoIr;
}

/**
 * O total de impostos sobre a receita do ano do plano: a venda mais o IRPJ e a CSLL à parte, pelas mesmas funções que
 * a DRE usa (aliquotaDoAnoDoPlano e irpjCsllAnual). Só mostra: não muda nenhuma conta do plano.
 */
export const totalDeImpostosSobreAReceita = (
    taxes: Partial<TaxesData>,
    entrada: { receita: unknown; lucroDoCenario: number | null; anoPlano: number; base: Partial<FinancialSheetData> },
): TotalDeImpostos => {
    const sobreAVenda = aliquotaDoAnoDoPlano(taxes, entrada.anoPlano, entrada.base);
    const receita = num(entrada.receita);
    const regime = regimeDe(taxes);
    const pronto = (irpjCsll: number | null, incluiIr: RespostaDoIr): TotalDeImpostos =>
        ({ sobreAVenda, irpjCsll, total: sobreAVenda + (irpjCsll ?? 0), incluiIr });
    if (regime === 'Simples Nacional') return pronto(0, 'sim');
    if (regime === 'Lucro Presumido') {
        if (efetivaJaIncluiIrpjCsll(taxes)) return pronto(0, taxes.aliquotaIncluiIrpjCsll === true ? 'sim' : 'nao-respondido');
        // No Presumido o IR é um percentual da receita: sem receita, o percentual continua valendo.
        const sobre = receita > 0 ? receita : 100;
        return pronto((irpjCsllAnual(taxes, sobre, 0) / sobre) * 100, 'nao');
    }
    if (entrada.lucroDoCenario === null || !(receita > 0)) return pronto(null, 'nao');
    return pronto((irpjCsllAnual(taxes, receita, num(entrada.lucroDoCenario)) / receita) * 100, 'nao');
};

// Lucro Presumido: presunção do lucro sobre a receita (Lei 9.249/95, art. 15 e 20): serviços 32% para IRPJ e CSLL;
// comércio e indústria 8% para o IRPJ e 12% para a CSLL.
const PRESUNCAO: Record<AtividadeDoPresumido, { irpj: number; csll: number }> = {
    servicos: { irpj: 0.32, csll: 0.32 },
    comercio: { irpj: 0.08, csll: 0.12 },
};
// LC 224/2025: a parte da receita do ano acima de R$ 5 milhões tem a presunção acrescida de 10%.
export const LIMITE_DA_PRESUNCAO_MAIOR = 5_000_000;
export const ACRESCIMO_DA_PRESUNCAO = 0.10;
// PLP 299/2026 (aprovado no Congresso, aguardando sanção em 06/12): sobe o acréscimo para 20%.
export const ACRESCIMO_DO_PROJETO = 0.20;
// Adicional do IRPJ: 10% sobre a base que passar de R$ 20 mil por mês (Lei 9.249/95), R$ 240 mil no ano.
export const IRPJ_ADICIONAL_LIMITE_ANUAL =IRPJ_ADICIONAL_LIMITE_MENSAL * 12;

export type AtividadeDoPresumido = 'servicos' | 'comercio';

export interface ContaDoPresumido {
    receita: number;
    /** Presunção do IRPJ até o limite e acima dele (0,32 e 0,352 em serviços). */
    presuncaoIrpj: number; presuncaoIrpjAcima: number;
    presuncaoCsll: number; presuncaoCsllAcima: number;
    receitaAteOLimite: number; receitaAcimaDoLimite: number;
    /** Base do IRPJ: a parte até o limite e a parte acima, em reais. */
    baseAteOLimite: number; baseAcimaDoLimite: number; baseIrpj: number;
    baseCsll: number;
    irpjNormal: number; adicional: number; irpj: number; csll: number; total: number;
    /** Em % da receita: IRPJ e CSLL com quatro casas (o que o botão "Usar" grava), o total com duas (só mostra). */
    irpjPct: number; csllPct: number; totalPct: number;
}

const duasCasas = (valor: number) => Math.round(valor * 100) / 100;
const quatroCasas = (valor: number) => Math.round(valor * 10000) / 10000;

/**
 * IRPJ e CSLL do Lucro Presumido pela lei, sobre a receita do ano: presunção (com o acréscimo sobre o que passa de
 * R$ 5 milhões), IRPJ de 15% com o adicional de 10% acima de R$ 240 mil, CSLL de 9%. null sem receita.
 */
export function irpjCsllPresumido(entrada: {
    receitaAnual: unknown; tipo: AtividadeDoPresumido; acrescimo: typeof ACRESCIMO_DA_PRESUNCAO | typeof ACRESCIMO_DO_PROJETO;
}): ContaDoPresumido | null {
    const receita = num(entrada.receitaAnual);
    if (!(receita > 0)) return null;
    const { irpj: presuncaoIrpj, csll: presuncaoCsll } = PRESUNCAO[entrada.tipo];
    const presuncaoIrpjAcima = presuncaoIrpj * (1 + entrada.acrescimo);
    const presuncaoCsllAcima = presuncaoCsll * (1 + entrada.acrescimo);
    const receitaAteOLimite = Math.min(receita, LIMITE_DA_PRESUNCAO_MAIOR);
    const receitaAcimaDoLimite = Math.max(0, receita - LIMITE_DA_PRESUNCAO_MAIOR);
    const baseAteOLimite = receitaAteOLimite * presuncaoIrpj;
    const baseAcimaDoLimite = receitaAcimaDoLimite * presuncaoIrpjAcima;
    const baseIrpj = baseAteOLimite + baseAcimaDoLimite;
    const baseCsll = receitaAteOLimite * presuncaoCsll + receitaAcimaDoLimite * presuncaoCsllAcima;
    const irpjNormal = IRPJ_ALIQUOTA * baseIrpj;
    const adicional = IRPJ_ADICIONAL_ALIQUOTA * Math.max(0, baseIrpj - IRPJ_ADICIONAL_LIMITE_ANUAL);
    const irpj = irpjNormal + adicional;
    const csll = CSLL_ALIQUOTA * baseCsll;
    const total = irpj + csll;
    return {
        receita, presuncaoIrpj, presuncaoIrpjAcima, presuncaoCsll, presuncaoCsllAcima, receitaAteOLimite, receitaAcimaDoLimite,
        baseAteOLimite, baseAcimaDoLimite, baseIrpj, baseCsll, irpjNormal, adicional, irpj, csll, total,
        // Quatro casas no que grava: com duas, a DRE de 26 milhões ficava R$ 1.680 abaixo do total anunciado.
        irpjPct: quatroCasas((irpj / receita) * 100), csllPct: quatroCasas((csll / receita) * 100), totalPct: duasCasas((total / receita) * 100),
    };
}

// Linha "Imposto de renda e CSLL" da aba 2 do levantamento (fora da operação); colunas B a M = janeiro a dezembro.
const ABA_FINANCEIRO = ABA.financeiro;
const LINHA_IRPJ_CSLL = `${SECAO_FORA_DA_OPERACAO}imposto-de-renda-e-csll`;
const COLUNAS_DOS_MESES = 'BCDEFGHIJKLM'.split('');

/**
 * IRPJ e CSLL pagos à parte que o aluno informou no levantamento, e o % da receita do ano base.
 * null sem levantamento, sem a linha, com a linha zerada ou sem receita.
 */
export const irpjCsllDoLevantamento = (
    levantamento: { abas?: Record<string, { campos?: Record<string, { colunas?: Record<string, unknown> } | undefined> } | undefined> } | undefined,
    receitaDoAnoBase: number,
): { valor: number; percentual: number } | null => {
    const colunas = levantamento?.abas?.[ABA_FINANCEIRO]?.campos?.[LINHA_IRPJ_CSLL]?.colunas;
    const valor = COLUNAS_DOS_MESES.reduce((s, c) => s + Math.max(0, num(colunas?.[c])), 0);
    if (!(valor > 0) || !(num(receitaDoAnoBase) > 0)) return null;
    return { valor, percentual: (valor / num(receitaDoAnoBase)) * 100 };
};

/** Percentual sugerido no meio ponto mais próximo (6,65 → 6,5; 13,87 → 14); empate sobe (6,25 → 6,5). */
export const arredondarParaMeioPonto = (valor: number): number => Math.round(valor * 2) / 2;

/**
 * Alíquota sugerida como aparece e grava: o meio ponto; positiva que o meio ponto zeraria (0,2) fica com uma casa,
 * porque 0 é lido pelas contas como "sem alíquota". Pode dar 0 (0,04): quem chama descarta.
 */
export const aliquotaSugeridaRedonda = (valor: number): number => {
    const meio = arredondarParaMeioPonto(valor);
    return meio > 0 ? meio : Math.round(valor * 10) / 10;
};

/** O percentual de meio ponto como texto, sem zero sobrando: 6,5 e 14. */
export const textoDoMeioPonto = (valor: number): string =>
    valor.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 1 });

// Mais de 3 pontos de diferença entre o sugerido e o que a empresa pagou pede conferência; a folga evita o erro de
// ponto flutuante (9,65 − 6,65 dá 3,0000000000000004).
const DIFERENCA_QUE_PEDE_CONFERENCIA = 3;

export interface ConferenciaDaAliquota {
    /** Pago ÷ receita do ano base, em %; null sem um dos dois. */
    pagaHoje: number | null;
    /** A tabela do Simples para a receita meta, em %; só no Simples, com anexo e meta. */
    pelaTabelaDoSimples: number | null;
    alerta: string | null;
    /** Sem o valor pago não há com o que conferir: a tela pede o número. */
    pedido: string | null;
}

/** Confere a alíquota sugerida pela IA com o que a empresa pagou de verdade e com a tabela do Simples. */
export const conferirAliquotaSugerida = (entrada: {
    sugerida: number | null | undefined;
    pagoAnoBase: unknown;
    receitaAnoBase: unknown;
    regime: unknown;
    anexo: unknown;
    receitaMeta: unknown;
    anoBase: number;
}): ConferenciaDaAliquota => {
    const pago = num(entrada.pagoAnoBase);
    const receita = num(entrada.receitaAnoBase);
    const pagaHoje = pago > 0 && receita > 0 ? (pago / receita) * 100 : null;
    const anexo = lerAnexoDoSimples(typeof entrada.anexo === 'string' ? entrada.anexo : null);
    const noSimples = (regimeConhecido(entrada.regime) ?? 'Simples Nacional') === 'Simples Nacional';
    const pelaTabelaDoSimples = noSimples && anexo && num(entrada.receitaMeta) > 0
        ? aliquotaEfetivaDoSimples(anexo, num(entrada.receitaMeta))
        : null;
    const sugerida = typeof entrada.sugerida === 'number' && Number.isFinite(entrada.sugerida) ? entrada.sugerida : null;
    const alerta = sugerida !== null && pagaHoje !== null && Math.abs(sugerida - pagaHoje) > DIFERENCA_QUE_PEDE_CONFERENCIA + 1e-9
        ? `A IA sugeriu ${textoDoMeioPonto(sugerida)}%, mas em ${entrada.anoBase} você pagou ${textoDoMeioPonto(arredondarParaMeioPonto(pagaHoje))}% da receita. Confira antes de usar.`
        : null;
    return {
        pagaHoje,
        pelaTabelaDoSimples,
        alerta,
        pedido: pagaHoje === null ? `Sem o que foi pago em ${entrada.anoBase}: informe os impostos pagos para eu conferir.` : null,
    };
};

const SECAO_DOS_IMPOSTOS_SOBRE_A_VENDA = 'mes/impostos-sobre-a-venda/';

/**
 * O que o levantamento trouxe de imposto pago no ano base, por tipo: cada linha de "Impostos sobre a venda" e a de
 * IRPJ e CSLL, somando janeiro a dezembro; linha zerada fica de fora. O nome vem da chave da planilha (modelo nosso),
 * nunca do texto digitado na coluna A: este nome vai para o prompt da IA.
 */
export const impostosPagosPorTipoDoLevantamento = (
    levantamento: { abas?: Record<string, { campos?: Record<string, { colunas?: Record<string, unknown> } | undefined> } | undefined> } | undefined,
): Array<{ nome: string; valor: number }> => {
    const campos = levantamento?.abas?.[ABA_FINANCEIRO]?.campos ?? {};
    return Object.entries(campos)
        .filter(([chave]) => chave.startsWith(SECAO_DOS_IMPOSTOS_SOBRE_A_VENDA) || chave === LINHA_IRPJ_CSLL)
        .map(([chave, campo]) => ({
            nome: chave === LINHA_IRPJ_CSLL ? 'IRPJ e CSLL' : chave.slice(SECAO_DOS_IMPOSTOS_SOBRE_A_VENDA.length).replace(/-/g, ' ').trim(),
            valor: COLUNAS_DOS_MESES.reduce((s, c) => s + Math.max(0, num(campo?.colunas?.[c])), 0),
        }))
        .filter(p => p.nome && p.valor > 0);
};

/** Teto de faturamento anual do Simples: o da última faixa da tabela (o mesmo para todos os anexos). */
export const LIMITE_DO_SIMPLES = FAIXAS_DO_SIMPLES.I[FAIXAS_DO_SIMPLES.I.length - 1][0];

export type FaltaNoComparativo = 'meta' | 'anexo' | 'acimaDoSimples' | 'impostosSobreAVenda' | 'irpjCsll' | 'lucro' | 'respostaDoIr';
export interface EstimativaDoRegime {
    regime: Regime;
    atual: boolean;
    /** Imposto do ano sobre a meta de receita, em reais; null quando falta dado. */
    imposto: number | null;
    /** O imposto sobre a meta, em %. */
    percentual: number | null;
    falta: FaltaNoComparativo | null;
    /** Só com a falta 'respostaDoIr': o imposto sobre a venda, em %, que já se sabe. */
    sobreAVenda?: number;
}

/**
 * Quanto daria em cada regime, sobre a meta de receita do ano do plano, só com as contas que já existem:
 * - o regime atual usa os números do plano (o que a DRE usa);
 * - Simples fora do atual: a tabela pelo anexo escolhido;
 * - Presumido e Real fora do atual: os impostos sobre a venda dos Detalhes. Antes da CBS, PIS e COFINS mudam de um
 *   regime para o outro, então os campos de outro regime não servem e a linha pede o dado;
 * - IR: Presumido pelos percentuais de IRPJ e CSLL; Real pelo lucro antes do imposto da DRE do cenário base. Real
 *   simulado (fora do atual): esse lucro volta a somar os impostos sobre a venda do regime atual e desconta os do Real,
 *   sobre a receita do cenário.
 * Onde falta dado, a linha diz o que falta: nunca um número chutado.
 */
export const compararRegimes = (entrada: {
    taxes: Partial<TaxesData>;
    anoPlano: number;
    base: Partial<FinancialSheetData>;
    receitaMeta: number;
    /** Do ano do plano, pela DRE do cenário base (com os impostos do regime atual); null sem projeção. */
    cenario: { receita: number; impostosSobreAVenda: number; lucroAntesImpostos: number } | null;
}): EstimativaDoRegime[] => {
    const { taxes, anoPlano, base, cenario } = entrada;
    const meta = num(entrada.receitaMeta);
    const atual = regimeDe(taxes);
    const efetiva = num(taxes.aliquotaEfetiva);
    const pronto = (regime: Regime, imposto: number): EstimativaDoRegime =>
        ({ regime, atual: regime === atual, imposto, percentual: (imposto / meta) * 100, falta: null });
    const faltando = (regime: Regime, falta: FaltaNoComparativo): EstimativaDoRegime =>
        ({ regime, atual: regime === atual, imposto: null, percentual: null, falta });

    // Impostos sobre a venda (sem IR) de Presumido ou Real, pelos campos dos Detalhes.
    const consumoPelosDetalhes = (regime: Regime): number | null => {
        const camposServem = regime === atual || anoPlano >= ANO_DA_CBS;
        const t = { ...taxes, regimeTributario: regime, aliquotaEfetiva: 0 };
        const temImposto = anoPlano >= ANO_DA_CBS
            ? num(taxes.iss) + num(taxes.icms) > 0
            : num(taxes.iss) + num(taxes.icms) + num(taxes.pis) + num(taxes.cofins) > 0;
        return camposServem && temImposto ? aliquotaDoAnoDoPlano(t, anoPlano, base) : null;
    };

    return REGIMES.map((regime): EstimativaDoRegime => {
        if (!(meta > 0)) return faltando(regime, 'meta');
        if (regime === 'Simples Nacional') {
            const doPlano = regime === atual ? aliquotaDoAnoDoPlano(taxes, anoPlano, base) : 0;
            if (doPlano > 0) return pronto(regime, (meta * doPlano) / 100);
            const anexo = lerAnexoDoSimples(taxes.anexoSimples);
            if (!anexo) return faltando(regime, 'anexo');
            const pelaTabela = aliquotaEfetivaDoSimples(anexo, meta);
            return pelaTabela === null ? faltando(regime, 'acimaDoSimples') : pronto(regime, (meta * pelaTabela) / 100);
        }
        const consumo = regime === atual && efetiva > 0 ? aliquotaDoAnoDoPlano(taxes, anoPlano, base) : consumoPelosDetalhes(regime);
        if (consumo === null) return faltando(regime, 'impostosSobreAVenda');
        const sobreAVenda = (meta * consumo) / 100;
        if (regime === 'Lucro Presumido') {
            const ir = num(taxes.irpj) + num(taxes.csll);
            // Sem resposta (plano antigo), o número único pode não ter o IR: comparar ele com o Real seria torto.
            if (regime === atual && efetiva > 0 && taxes.aliquotaIncluiIrpjCsll === undefined) {
                return { ...faltando(regime, 'respostaDoIr'), sobreAVenda: consumo };
            }
            // Número único que inclui o IR: nada à parte. Com "Não", o IR à parte precisa dos percentuais: sem eles,
            // pede o dado em vez de somar zero.
            if (regime === atual && efetiva > 0 && taxes.aliquotaIncluiIrpjCsll !== false) return pronto(regime, sobreAVenda);
            if (!(ir > 0)) return faltando(regime, 'irpjCsll');
            return pronto(regime, sobreAVenda + (meta * ir) / 100);
        }
        if (cenario === null) return faltando(regime, 'lucro');
        const lucro = regime === atual
            ? cenario.lucroAntesImpostos
            : cenario.lucroAntesImpostos + cenario.impostosSobreAVenda - (num(cenario.receita) * consumo) / 100;
        return pronto(regime, sobreAVenda + irpjCsllAnual({ regimeTributario: 'Lucro Real' }, meta, lucro));
    });
};

/** Lucro líquido de cada mês: LAIR menos IRPJ/CSLL do regime. */
export const lucroLiquidoMensal = (
    taxes: Partial<TaxesData>,
    receitaBruta: MonthlyData,
    lair: MonthlyData,
): MonthlyData => {
    const ir = irpjCsllMensal(taxes, receitaBruta, lair);
    return MONTHS.reduce((acc, m) => ({ ...acc, [m]: num(lair?.[m]) - (ir[m] ?? 0) }), {} as MonthlyData);
};

// ===== A conta do sistema pelas regras do governo (quando a IA não fecha o número) =====

/** Uma parcela da estimativa: o percentual sobre a receita (quatro casas, o que o "Usar" grava), a conta e a origem. */
export interface ParcelaDaEstimativa {
    chave: 'venda' | 'ir' | 'simples';
    nome: string;
    /** null quando falta dado (falta) ou quando não há número possível (aviso). */
    percentual: number | null;
    conta: string;
    origem: string;
    /** As partes da conta, sem o resultado ("ISS 3% + CBS 9,1%"); só quando há número. */
    composicao?: string;
    /** O dado que falta, em texto para a tela ("Falta informar ..."). */
    falta?: string;
    /** O campo dos Detalhes que resolve a falta. */
    campoQueFalta?: 'iss' | 'icms' | 'cbsEfetiva';
    /** Sem número por outra razão (Simples acima do limite). */
    aviso?: string;
    /** IR do Presumido: os dois percentuais que o "Usar" grava. */
    irpj?: number; csll?: number;
    /** false: a DRE já faz esta conta sozinha (IR do Lucro Real); a tela não oferece "Usar". */
    gravavel: boolean;
}

export interface EstimativaDoSistema {
    regime: Regime;
    parcelas: ParcelaDaEstimativa[];
    /** Soma das parcelas (quatro casas); null quando alguma parcela está sem número. */
    total: number | null;
    /** O que falta, curto, para "incompleto: falta ...". */
    faltam: string[];
}

// ano-real:início
// Lei 9.718/98: no Lucro Presumido, PIS e COFINS cumulativos de 0,65% e 3%, até a CBS.
const PIS_CUMULATIVO = 0.65;
const COFINS_CUMULATIVA = 3;
// ano-real:fim

// Na tela, duas casas; o número que o "Usar" grava (percentual, irpj, csll) segue com quatro.
const pctTexto = (valor: number) => `${valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
const reaisTexto = (valor: number) =>
    valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 0, maximumFractionDigits: 0 });

/**
 * O imposto do ano do plano pelas regras do governo, parcela por parcela, sem chutar: parcela sem dado fica com
 * `falta` e o total fica null. Só mostra; nada grava.
 * - Presumido: ISS (serviços) ou ICMS (comércio), dos Detalhes ou do levantamento; CBS (a digitada ou `cbsSugerida`)
 *   a partir de ANO_DA_CBS, antes PIS e COFINS cumulativos; IRPJ e CSLL por `irpjCsllPresumido`.
 * - Real: a venda como no Presumido (antes da CBS, PIS e COFINS dos Detalhes); IR sobre o lucro do cenário.
 * - Simples: a tabela do anexo sobre a receita do ano.
 */
export function estimativaDeImpostosDoAno(entrada: {
    taxes: Partial<TaxesData>;
    tipo: AtividadeDoPresumido;
    anoPlano: number;
    anoBase: number;
    /** Receita do ano do plano (a meta). */
    receitaDoAno: unknown;
    base: Partial<FinancialSheetData>;
    /** O que o levantamento trouxe de imposto pago no ano base, por tipo (impostosPagosPorTipoDoLevantamento). */
    pagosPorTipo: Array<{ nome: string; valor: number }>;
    acrescimo: typeof ACRESCIMO_DA_PRESUNCAO | typeof ACRESCIMO_DO_PROJETO;
    /** Do cenário base, para o IR do Lucro Real; null sem projeção. */
    cenario: { receita: number; impostosSobreAVenda: number; lucroAntesImpostos: number } | null;
}): EstimativaDoSistema {
    const { taxes, tipo, anoPlano, anoBase, base } = entrada;
    const regime = regimeDe(taxes);
    const receita = num(entrada.receitaDoAno);
    const faltam: string[] = [];
    const pronto = (parcelas: ParcelaDaEstimativa[]): EstimativaDoSistema => {
        const completo = parcelas.every(p => p.percentual !== null);
        return {
            regime, parcelas, faltam,
            total: completo ? quatroCasas(parcelas.reduce((s, p) => s + (p.percentual ?? 0), 0)) : null,
        };
    };

    if (regime === 'Simples Nacional') {
        const nome = 'Simples Nacional (guia única, com o imposto de renda dentro)';
        const anexo = lerAnexoDoSimples(taxes.anexoSimples);
        if (!anexo) {
            faltam.push('o anexo do Simples');
            return pronto([{ chave: 'simples', nome, percentual: null, conta: '', origem: 'Tabela do Simples (LC 123/2006)', falta: 'o anexo do Simples (item 1)', gravavel: true }]);
        }
        if (!(receita > 0)) {
            faltam.push(`a meta de receita de ${anoPlano}`);
            return pronto([{ chave: 'simples', nome, percentual: null, conta: '', origem: 'Tabela do Simples (LC 123/2006)', falta: `a meta de receita de ${anoPlano} (em Metas)`, gravavel: true }]);
        }
        const faixa = faixaDoSimplesDoAnexo(anexo, receita);
        const efetiva = aliquotaEfetivaDoSimples(anexo, receita);
        if (faixa === null || efetiva === null) {
            const aviso = `A receita de ${anoPlano} (${reaisTexto(receita)}) passa do limite do Simples (${reaisTexto(LIMITE_DO_SIMPLES)} por ano): o Simples não vale. Fale com o contador.`;
            faltam.push('um regime que caiba na receita');
            return pronto([{ chave: 'simples', nome, percentual: null, conta: '', origem: 'Tabela do Simples (LC 123/2006)', aviso, gravavel: true }]);
        }
        const percentual = quatroCasas(efetiva);
        return pronto([{
            chave: 'simples', nome, percentual, gravavel: true, composicao: `Simples Nacional, anexo ${anexo}, faixa ${faixa.faixa}`,
            conta: `Anexo ${anexo}, faixa ${faixa.faixa}: (${reaisTexto(receita)} × ${pctTexto(faixa.nominal)} − ${reaisTexto(faixa.parcela)}) ÷ ${reaisTexto(receita)} = ${pctTexto(percentual)}`,
            origem: 'Tabela do Simples (LC 123/2006, tabelas da LC 155/2016), sobre a meta de receita',
        }]);
    }

    // --- Imposto sobre a venda: ISS ou ICMS + CBS (ou PIS e COFINS antes dela) ---
    const venda = ((): ParcelaDaEstimativa => {
        const nome = 'Imposto sobre a venda';
        const campoLocal = tipo === 'servicos' ? 'iss' : 'icms';
        const siglaLocal = tipo === 'servicos' ? 'ISS' : 'ICMS';
        const receitaBase = somaDoAno(base.receitaBruta?.values2025);
        const doLevantamento = entrada.pagosPorTipo.find(p => p.nome === campoLocal && p.valor > 0);
        let local: { valor: number; origem: string } | null = null;
        // 0 não conta: é o padrão de todo plano novo (initialTaxes), igual ao "nunca preenchido". Quem não paga diz
        // isso no controle explícito; o levantamento vem antes da falta.
        if (num(taxes[campoLocal]) > 0) {
            local = { valor: num(taxes[campoLocal]), origem: `${siglaLocal} informado nos Detalhes` };
        } else if (taxes.semIssNemIcms === true) {
            local = { valor: 0, origem: 'Você marcou que não paga ISS nem ICMS' };
        } else if (doLevantamento && receitaBase > 0) {
            const valor = (doLevantamento.valor / receitaBase) * 100;
            local = { valor, origem: `${siglaLocal} pago em ${anoBase} no levantamento: ${reaisTexto(doLevantamento.valor)} ÷ ${reaisTexto(receitaBase)} de receita` };
        }
        const partes: string[] = [];
        const origens: string[] = [];
        let soma = 0;
        let falta: string | undefined;
        let campoQueFalta: ParcelaDaEstimativa['campoQueFalta'];
        if (local) {
            partes.push(taxes.semIssNemIcms === true && !(num(taxes[campoLocal]) > 0)
                ? `${siglaLocal} 0% (não paga)` : `${siglaLocal} ${pctTexto(quatroCasas(local.valor))}`);
            origens.push(local.origem);
            soma += local.valor;
        } else {
            falta = tipo === 'servicos'
                ? 'o percentual de ISS da sua cidade (2% a 5%)'
                : 'o percentual de ICMS que você paga sobre a venda (pergunte ao contador)';
            campoQueFalta = campoLocal;
            faltam.push(`o ${siglaLocal}`);
        }
        if (anoPlano >= ANO_DA_CBS) {
            if (num(taxes.cbsEfetiva) > 0) {
                partes.push(`CBS ${pctTexto(quatroCasas(num(taxes.cbsEfetiva)))}`);
                origens.push('CBS informada nos Detalhes');
                soma += num(taxes.cbsEfetiva);
            } else {
                const c = contaDaCbs(base);
                const referencia = `alíquota de referência de ${pctTexto(CBS_DE_REFERENCIA)} calculada pelo TCU; o Senado ainda pode mudar`;
                if (!(c.receita > 0) || !(c.variaveis > 0)) {
                    // Sem compras, a conta daria a referência cheia calada (ou nada): o sistema pede o dado.
                    if (!falta) {
                        falta = !(c.receita > 0)
                            ? `a receita de ${anoBase} na Coleta, para o crédito da CBS (${referencia})`
                            : `os custos variáveis (compras) de ${anoBase} na Coleta, para o crédito da CBS; sem compras, a CBS é a referência cheia de ${pctTexto(CBS_DE_REFERENCIA)} (informe-a nos Detalhes)`;
                        campoQueFalta = 'cbsEfetiva';
                    }
                    faltam.push('o crédito da CBS');
                } else {
                    partes.push(`CBS ${pctTexto(quatroCasas(c.cbs))}`);
                    origens.push(`CBS: ${pctTexto(CBS_DE_REFERENCIA)} × (1 − ${reaisTexto(c.variaveis)} de custos variáveis ÷ ${reaisTexto(c.receita)} de receita em ${anoBase}); o crédito das compras é aproximado pelos custos variáveis (CMV, comissões, fretes e outros). ${referencia[0].toUpperCase()}${referencia.slice(1)}`);
                    soma += c.cbs;
                }
            }
        } else if (regime === 'Lucro Presumido') {
            partes.push(`PIS ${pctTexto(PIS_CUMULATIVO)} + COFINS ${pctTexto(COFINS_CUMULATIVA)}`);
            origens.push('PIS e COFINS cumulativos do Lucro Presumido (Lei 9.718/98)');
            soma += PIS_CUMULATIVO + COFINS_CUMULATIVA;
        } else if (num(taxes.pis) + num(taxes.cofins) > 0) {
            // 0 e 0 é o padrão do plano novo, não um PIS e COFINS informados.
            partes.push(`PIS ${pctTexto(num(taxes.pis))} + COFINS ${pctTexto(num(taxes.cofins))}`);
            origens.push('PIS e COFINS informados nos Detalhes');
            soma += num(taxes.pis) + num(taxes.cofins);
        } else {
            falta = falta ?? 'o PIS e a COFINS do Lucro Real (9,25% menos os créditos das compras): pergunte ao contador';
            faltam.push('o PIS e a COFINS');
        }
        const percentual = falta ? null : quatroCasas(soma);
        return {
            chave: 'venda', nome, percentual, gravavel: true, falta, campoQueFalta,
            ...(percentual === null ? {} : { composicao: partes.join(' + ') }),
            conta: percentual === null ? partes.join(' + ') : `${partes.join(' + ')} = ${pctTexto(percentual)}`,
            origem: origens.join('. '),
        };
    })();

    // --- Imposto de renda e contribuição social ---
    const ir = ((): ParcelaDaEstimativa => {
        const nome = 'Imposto de renda e contribuição social (IRPJ e CSLL)';
        if (regime === 'Lucro Presumido') {
            const c = irpjCsllPresumido({ receitaAnual: receita, tipo, acrescimo: entrada.acrescimo });
            if (!c) {
                faltam.push(`a meta de receita de ${anoPlano}`);
                return { chave: 'ir', nome, percentual: null, conta: '', origem: '', falta: `a meta de receita de ${anoPlano} (em Metas)`, gravavel: true };
            }
            const percentual = quatroCasas(c.irpjPct + c.csllPct);
            return {
                chave: 'ir', nome, percentual, irpj: c.irpjPct, csll: c.csllPct, gravavel: true,
                conta: `IRPJ ${pctTexto(c.irpjPct)} + CSLL ${pctTexto(c.csllPct)} = ${pctTexto(percentual)} (${reaisTexto(c.total)} sobre ${reaisTexto(receita)})`,
                origem: `Presunção de ${pctTexto(c.presuncaoIrpj * 100)} da receita (${pctTexto(c.presuncaoIrpjAcima * 100)} no que passa de ${reaisTexto(LIMITE_DA_PRESUNCAO_MAIOR)}), IRPJ de 15% com o adicional de 10% acima de ${reaisTexto(IRPJ_ADICIONAL_LIMITE_ANUAL)} e CSLL de 9%`,
            };
        }
        const cen = entrada.cenario;
        if (cen === null || !(num(cen.receita) > 0)) {
            faltam.push(`o lucro de ${anoPlano}`);
            return { chave: 'ir', nome, percentual: null, conta: '', origem: '', falta: `o lucro projetado de ${anoPlano} (monte os cenários)`, gravavel: false };
        }
        // O lucro do cenário já desconta o imposto sobre a venda de hoje: troca pelo da venda proposta, senão o total
        // anunciado não é o que o orçamento cobra depois do "Usar".
        if (venda.percentual === null) {
            return { chave: 'ir', nome, percentual: null, conta: '', origem: 'O lucro depende do imposto sobre a venda, que ainda falta', gravavel: false };
        }
        const vendaProposta = (num(cen.receita) * venda.percentual) / 100;
        const lucro = num(cen.lucroAntesImpostos) + num(cen.impostosSobreAVenda) - vendaProposta;
        const valor = irpjCsllAnual({ regimeTributario: 'Lucro Real' }, cen.receita, lucro);
        const percentual = quatroCasas((valor / num(cen.receita)) * 100);
        return {
            chave: 'ir', nome, percentual, gravavel: false,
            conta: `${reaisTexto(valor)} sobre o lucro de ${reaisTexto(lucro)} (o do cenário, ${reaisTexto(num(cen.lucroAntesImpostos))}, com a venda de ${pctTexto(venda.percentual)} no lugar de ${reaisTexto(num(cen.impostosSobreAVenda))}) = ${pctTexto(percentual)} da receita do cenário`,
            origem: 'IRPJ de 15% com o adicional de 10% acima de R$ 20 mil por mês e CSLL de 9%, sobre o lucro do cenário base. A DRE já faz esta conta sozinha',
        };
    })();

    return pronto([venda, ir]);
}
