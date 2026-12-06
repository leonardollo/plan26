import { MONTHS, Month, TaxesData } from '../../types';
import { LIMITE_MENSAL } from './orcamentoPelaMeta';
import { irpjCsllAnual, num } from './impostos';

/** Lucro operacional depois do IRPJ/CSLL do regime (base do ROIC). */
export const nopat = (taxes: Partial<TaxesData>, receitaBrutaAnual: number, ebitdaAnual: number): number =>
    num(ebitdaAnual) - irpjCsllAnual(taxes, receitaBrutaAnual, ebitdaAnual);

/** Meses de lucro bruto por cliente para pagar o CAC; 0 quando não há lucro bruto. */
export const paybackCacMeses = (cac: number, ticketMedioMensal: number, margemBrutaPct: number): number => {
    // O ticket médio já é mensal: dividir por 12 de novo multiplicava o payback por 12.
    const lucroBrutoMensalPorCliente = num(ticketMedioMensal) * (num(margemBrutaPct) / 100);
    return lucroBrutoMensalPorCliente > 0 ? num(cac) / lucroBrutoMensalPorCliente : 0;
};

/** Valor por pessoa (R$/pessoa). Sem pessoas (0, vazio, negativo, texto): null, para a tela pedir a equipe. */
export const porPessoa = (valor: unknown, pessoas: unknown): number | null => {
    const n = num(pessoas);
    return n > 0 ? num(valor) / n : null;
};

/**
 * LTV pela retenção: ticket mensal × margem de contribuição % × tempo de vida em meses, com
 * vida = 12 ÷ (clientes perdidos no ano ÷ média de clientes ativos). Sem perdidos, sem ativos ou sem ticket: null
 * ("não medido"); antes o LTV supunha 3 anos fixos para todo cliente.
 */
export const ltvPelaRetencao = (e: { ticketMensal: unknown; margemContribuicaoPct: unknown; clientesPerdidosNoAno: unknown; mediaClientesAtivos: unknown }): number | null => {
    const ticket = num(e.ticketMensal);
    const perdidos = num(e.clientesPerdidosNoAno);
    const ativos = num(e.mediaClientesAtivos);
    if (ticket <= 0 || perdidos <= 0 || ativos <= 0) return null;
    const vidaEmMeses = 12 / (perdidos / ativos);
    return ticket * (num(e.margemContribuicaoPct) / 100) * vidaEmMeses;
};

/** LTV ÷ CAC. LTV não medido ou CAC zero: null, para a tela dizer "não medido" e os alertas não dispararem. */
export const relacaoLtvCac = (ltv: number | null, cac: unknown): number | null => {
    const c = num(cac);
    return ltv === null || c <= 0 ? null : ltv / c;
};

/** Folha anual em Pessoas × folha do financeiro: mais de 5% de diferença devolve os dois para a tela avisar. */
export const divergenciaDaFolha = (folhaPessoas: unknown, folhaFinanceiro: unknown): { pessoas: number; financeiro: number } | null => {
    const pessoas = num(folhaPessoas);
    const financeiro = num(folhaFinanceiro);
    if (pessoas <= 0 || financeiro <= 0) return null;
    return Math.abs(pessoas - financeiro) / financeiro > 0.05 ? { pessoas, financeiro } : null;
};

/**
 * ROI de marketing: (receita que veio do marketing − investimento) ÷ investimento. A receita é a que a pessoa informou
 * na Coleta › Marketing; sem ela (vazia ou zero), null ("não medido"). Antes a conta usava a receita inteira da empresa.
 */
export const roiDoMarketing = (receitaDoMarketing: unknown, investimento: unknown): number | null => {
    const receita = num(receitaDoMarketing);
    const invest = num(investimento);
    return receita > 0 && invest > 0 ? (receita - invest) / invest : null;
};

/**
 * Série mensal lida do JSON gravado (ex.: receita do marketing): só número ou texto numérico vale, mês a mês, de 0 ao
 * teto mensal. Bloco ausente, null, lista, texto, objeto (até um sem toString) e valor ≤ 0: null ("não informado").
 */
export const serieMensalSegura = (serie: unknown): Record<Month, number | null> => {
    const obj = serie && typeof serie === 'object' && !Array.isArray(serie) ? (serie as Record<string, unknown>) : {};
    return MONTHS.reduce((acc, m) => {
        const v = obj[m];
        const n = typeof v === 'number' || typeof v === 'string' ? num(v) : 0;
        return { ...acc, [m]: n > 0 ? Math.min(n, LIMITE_MENSAL) : null };
    }, {} as Record<Month, number | null>);
};

/** Soma do ano de uma série lida por `serieMensalSegura`: o "não informado" não soma. */
export const somaDaSerie = (serie: unknown): number =>
    Object.values(serieMensalSegura(serie)).reduce((s: number, v) => s + (v ?? 0), 0);

/** Valor digitado numa série nova: só número finito ≥ 0, até o teto mensal; o resto vale 0 ("não informado"). */
export const valorMensalValido = (digitado: string): number => Math.min(Math.max(0, num(digitado)), LIMITE_MENSAL);
