import { MONTHS, HiringProjectionItem, MonthlyData } from '../../types';
import { num } from './impostos';

/** Custo mensal das novas contratações, do mês de entrada até dezembro. Os 12 meses estão sempre presentes. */
export const custoContratacoesMensal = (itens: HiringProjectionItem[] | undefined): MonthlyData => {
    const custo = MONTHS.reduce((acc, m) => ({ ...acc, [m]: 0 }), {} as MonthlyData);
    (itens || []).forEach(item => {
        const mensal = num(item?.newHires) * num(item?.avgAnnualCost) / 12;
        if (mensal === 0) return;
        // Mês vazio ou desconhecido (plano antigo) vale janeiro.
        const inicio = Math.max(0, MONTHS.indexOf(item?.mesEntrada ?? 'jan'));
        MONTHS.forEach((m, i) => { if (i >= inicio) custo[m] = custo[m]! + mensal; });
    });
    return custo;
};

// Mês vazio ou desconhecido (plano antigo) vale janeiro, como na folha.
const mesesTrabalhados = (item: HiringProjectionItem | undefined): number =>
    MONTHS.length - Math.max(0, MONTHS.indexOf(item?.mesEntrada ?? 'jan'));

/** Custo das novas contratações no ano do plano: só os meses trabalhados. É o que entra no orçamento. */
export const custoDasNovasNoAno = (item: HiringProjectionItem | undefined): number =>
    num(item?.newHires) * num(item?.avgAnnualCost) / 12 * mesesTrabalhados(item);

/** Custo de uma pessoa por mês, lido do anual gravado (`avgAnnualCost`). Vazio: null. */
export const custoMensalPorPessoa = (avgAnnualCost: number | null | undefined): number | null =>
    avgAnnualCost === null || avgAnnualCost === undefined ? null : num(avgAnnualCost) / 12;

/** O mensal digitado vira o anual gravado (× 12). Vazio ou texto: '' (apaga, como no campo anual). */
export const anualDoMensal = (mensalDigitado: string): string => {
    const n = parseFloat(mensalDigitado);
    return Number.isFinite(n) ? String(n * 12) : '';
};
