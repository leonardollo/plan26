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

/** CBS sugerida (em %) a partir da base: a referência sobre a parte da receita que não é custo variável. */
export const cbsSugerida = (base: Partial<FinancialSheetData>): number => {
    const receita = somaDoAno(base.receitaBruta?.values2025);
    if (receita <= 0) return CBS_DE_REFERENCIA;
    // A CBS é não cumulativa: o crédito das compras, aproximado pelos custos variáveis, sai do imposto.
    const variaveis =
        somaDoAno(base.cmv?.values2025) +
        somaDoAno(base.comissoes?.values2025) +
        somaDoAno(base.fretes?.values2025) +
        (base.customCustosVariaveis ?? []).reduce((s, item) => s + somaDoAno(item?.values2025), 0);
    const fracao = Math.min(1, Math.max(0, 1 - variaveis / receita));
    return CBS_DE_REFERENCIA * fracao;
};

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
