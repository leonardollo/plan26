import { MONTHS } from '../types';
import type { FinancialSheetData, MonthlyData, PlanData } from '../types';
import { LINHAS_DO_SISTEMA } from './importarPlanilha';
import type { ChaveFinanceira } from './importarPlanilha';

/**
 * As boas-vindas pedem o faturamento do ano e a margem e, a partir deles, preenchem a Coleta de
 * Dados: a receita dividida por 12 e os custos calculados pela margem (60% em CMV, 40% em
 * Despesas Operacionais). São contas nossas, não dado da empresa. Este registro guarda quais
 * linhas ainda são essa estimativa, para a tela dizer isso até a pessoa trocar pelos reais.
 */
export interface EstimativaInicial {
    campos: ChaveFinanceira[];
}

type PlanoComFolha = Pick<PlanData, 'estimativaInicial'> & { financialSheet?: FinancialSheetData };

/** Tolera o que vier do plano salvo: só devolve chaves que existem, na ordem da tela. */
function camposValidos(estimativa: unknown): ChaveFinanceira[] {
    const campos = (estimativa as EstimativaInicial | null | undefined)?.campos;
    if (!Array.isArray(campos)) return [];
    return LINHAS_DO_SISTEMA.map(l => l.chave).filter(chave => campos.includes(chave));
}

const dozeIguais = (valores: MonthlyData | undefined): number | null => {
    const primeiro = valores?.jan ?? 0;
    return primeiro > 0 && MONTHS.every(mes => valores?.[mes] === primeiro) ? primeiro : null;
};

/**
 * Plano feito antes de o registro existir: reconhece o desenho que só as boas-vindas deixam
 * (12 meses iguais de receita; CMV e Despesas Operacionais iguais, na proporção 60/40).
 * Sem isso, quem já passou pelo assistente continuaria vendo a conta como dado da empresa.
 */
function padraoDasBoasVindas(folha: FinancialSheetData | undefined): ChaveFinanceira[] {
    if (dozeIguais(folha?.receitaBruta?.values2025) === null) return [];
    const cmv = dozeIguais(folha?.cmv?.values2025);
    const despesas = dozeIguais(folha?.despesasOperacionais?.values2025);
    const proporcao6040 = cmv !== null && despesas !== null && Math.abs(cmv - despesas * 1.5) <= cmv * 0.005;
    return proporcao6040 ? ['receitaBruta', 'despesasOperacionais', 'cmv'] : ['receitaBruta'];
}

/** As linhas que ainda são estimativa neste plano. */
export function camposEstimados(plano: PlanoComFolha): ChaveFinanceira[] {
    // undefined = plano anterior ao registro; null = a pessoa já confirmou ou trocou tudo.
    if (plano.estimativaInicial === undefined) return padraoDasBoasVindas(plano.financialSheet);
    return camposValidos(plano.estimativaInicial);
}

export function novaEstimativa(campos: string[]): EstimativaInicial | null {
    const validos = camposValidos({ campos });
    return validos.length > 0 ? { campos: validos } : null;
}

/** Tira da estimativa as linhas que receberam dado de verdade; sem nenhuma, a estimativa acaba. */
export function semOsCampos(plano: PlanoComFolha, preenchidos: string[]): EstimativaInicial | null {
    return novaEstimativa(camposEstimados(plano).filter(chave => !preenchidos.includes(chave)));
}

export const rotuloDoCampo = (chave: ChaveFinanceira) =>
    LINHAS_DO_SISTEMA.find(l => l.chave === chave)!.rotulo.replace(/\s*\(R\$\)$/, '').replace(/^\(-\)\s*/, '');
