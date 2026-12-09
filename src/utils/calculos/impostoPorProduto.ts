import type { ImpostoPorProduto } from '../../types';
import { aliquotaEfetivaDoSimples, lerAnexoDoSimples, num } from './impostos';

export type FaltaNaLinha = 'receita' | 'aliquota' | 'anexoOuAliquota' | 'acimaDoSimples';

export interface LinhaCalculada {
    id: string;
    receita: number;
    /** Parte da receita da linha que paga imposto, de 0 a 100. Vazio vale 100. */
    parteTributada: number;
    /** Imposto (%) sobre a parte que paga. null quando falta informação. */
    aliquota: number | null;
    /** De onde veio a alíquota: digitada na linha ou calculada pela tabela do anexo. */
    origem: 'digitada' | 'anexo' | null;
    imposto: number | null;
    falta: FaltaNaLinha | null;
}

export interface ContaPorProduto {
    linhas: LinhaCalculada[];
    receitaTotal: number;
    impostoTotal: number;
    /** Imposto total ÷ receita total, em %. null enquanto alguma linha com receita não tem como ser calculada. */
    media: number | null;
    /** Faturamento usado para achar a faixa do Simples: o informado ou, sem ele, a soma das linhas. */
    faturamentoDaFaixa: number;
}

const entre0e100 = (valor: number) => Math.min(100, Math.max(0, valor));

/**
 * Imposto sobre a venda quando ele muda de um produto ou serviço para outro.
 * No Simples, a faixa vem do faturamento da empresa inteira (todas as linhas juntas) e cada linha usa a tabela
 * do seu anexo. Uma alíquota digitada na linha vale mais que o anexo. A parte que não paga imposto entra como 0%.
 */
export function contaDoImpostoPorProduto(
    linhas: readonly ImpostoPorProduto[],
    ehSimples: boolean,
    faturamento12Meses?: number | null,
): ContaPorProduto {
    const receitaTotal = linhas.reduce((soma, l) => soma + Math.max(0, num(l.receita)), 0);
    const faturamentoDaFaixa = num(faturamento12Meses) > 0 ? num(faturamento12Meses) : receitaTotal;
    const calculadas = linhas.map((l): LinhaCalculada => {
        const receita = Math.max(0, num(l.receita));
        const parteTributada = l.parteTributada === null || l.parteTributada === undefined ? 100 : entre0e100(num(l.parteTributada));
        const digitada = l.aliquota !== null && l.aliquota !== undefined;
        const anexo = ehSimples ? lerAnexoDoSimples(l.anexo) : null;
        let aliquota: number | null = null;
        let origem: LinhaCalculada['origem'] = null;
        let falta: FaltaNaLinha | null = null;
        if (digitada) {
            aliquota = entre0e100(num(l.aliquota));
            origem = 'digitada';
        } else if (parteTributada === 0) {
            aliquota = 0;
        } else if (anexo) {
            aliquota = aliquotaEfetivaDoSimples(anexo, faturamentoDaFaixa);
            if (aliquota === null) falta = faturamentoDaFaixa > 0 ? 'acimaDoSimples' : 'receita';
            else origem = 'anexo';
        } else {
            falta = ehSimples ? 'anexoOuAliquota' : 'aliquota';
        }
        if (!falta && receita <= 0) falta = 'receita';
        const imposto = aliquota === null ? null : receita * (parteTributada / 100) * (aliquota / 100);
        return { id: l.id, receita, parteTributada, aliquota, origem, imposto, falta };
    });
    const comReceita = calculadas.filter(l => l.receita > 0);
    const completa = comReceita.length > 0 && comReceita.every(l => l.imposto !== null);
    const impostoTotal = comReceita.reduce((soma, l) => soma + (l.imposto ?? 0), 0);
    return {
        linhas: calculadas,
        receitaTotal,
        impostoTotal,
        media: completa && receitaTotal > 0 ? (impostoTotal / receitaTotal) * 100 : null,
        faturamentoDaFaixa,
    };
}

const texto = (valor: unknown, limite: number): string => (typeof valor === 'string' ? valor.slice(0, limite) : '');
const numeroOuNulo = (valor: unknown): number | null =>
    typeof valor === 'number' && Number.isFinite(valor) && valor >= 0 ? valor : null;

export const LIMITE_DE_LINHAS_POR_PRODUTO = 50;

/** A lista como veio do plano gravado: só linhas com o formato certo, textos cortados e números válidos. */
export function impostoPorProdutoLido(lido: unknown): ImpostoPorProduto[] | undefined {
    if (!Array.isArray(lido)) return undefined;
    const vistos = new Set<string>();
    const linhas: ImpostoPorProduto[] = [];
    for (const item of lido) {
        if (linhas.length >= LIMITE_DE_LINHAS_POR_PRODUTO) break;
        if (!item || typeof item !== 'object') continue;
        const bruto = item as Record<string, unknown>;
        const id = texto(bruto.id, 80);
        if (!id || vistos.has(id)) continue;
        vistos.add(id);
        const parte = numeroOuNulo(bruto.parteTributada);
        const aliquota = numeroOuNulo(bruto.aliquota);
        linhas.push({
            id,
            nome: texto(bruto.nome, 120),
            receita: numeroOuNulo(bruto.receita),
            parteTributada: parte === null ? null : Math.min(100, parte),
            anexo: lerAnexoDoSimples(texto(bruto.anexo, 20)) ?? '',
            aliquota: aliquota === null ? null : Math.min(100, aliquota),
        });
    }
    return linhas;
}
