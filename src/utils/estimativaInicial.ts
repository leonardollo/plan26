import { LINHAS_DO_SISTEMA } from './importarPlanilha';
import type { ChaveFinanceira } from './importarPlanilha';

/**
 * As boas-vindas pedem o faturamento do ano e a margem e, a partir deles, preenchem a Coleta de
 * Dados: a receita dividida por 12 e os custos calculados pela margem. São contas nossas, não
 * dado da empresa. Este registro guarda quais linhas ainda são essa estimativa, para a tela
 * dizer isso até a pessoa trocar pelos números reais.
 */
export interface EstimativaInicial {
    campos: ChaveFinanceira[];
}

/** As linhas que ainda são estimativa. Tolera o que vier do plano salvo: só devolve chaves válidas. */
export function camposEstimados(estimativa: unknown): ChaveFinanceira[] {
    const campos = (estimativa as EstimativaInicial | null | undefined)?.campos;
    if (!Array.isArray(campos)) return [];
    return LINHAS_DO_SISTEMA.map(l => l.chave).filter(chave => campos.includes(chave));
}

/** Tira da estimativa as linhas que receberam dado de verdade; sem nenhuma, a estimativa acaba. */
export function semOsCampos(estimativa: unknown, preenchidos: string[]): EstimativaInicial | null {
    const campos = camposEstimados(estimativa).filter(chave => !preenchidos.includes(chave));
    return campos.length > 0 ? { campos } : null;
}

export const rotuloDoCampo = (chave: ChaveFinanceira) =>
    LINHAS_DO_SISTEMA.find(l => l.chave === chave)!.rotulo.replace(/\s*\(R\$\)$/, '').replace(/^\(-\)\s*/, '');
