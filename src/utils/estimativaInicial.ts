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

// Centavos de folga: o campo de valor regrava com 2 casas ao perder o foco (8333,333… vira 8333,33).
const mesmoValor = (a: number, b: number) => Math.abs(a - b) < 0.01;

const dozeIguais = (valores: MonthlyData | undefined): number | null => {
    const primeiro = valores?.jan ?? 0;
    return primeiro > 0 && MONTHS.every(mes => mesmoValor(valores?.[mes] ?? 0, primeiro)) ? primeiro : null;
};

/** Os 12 meses continuam os mesmos? Passar o foco por uma célula regrava sem mudar nada. */
export function mesmosValores(a: MonthlyData | undefined, b: MonthlyData | undefined): boolean {
    return MONTHS.every(mes => mesmoValor(a?.[mes] ?? 0, b?.[mes] ?? 0));
}

/**
 * Plano feito antes de o registro existir: reconhece o desenho de um total dividido por 12
 * (receita igual nos 12 meses) e o dos custos das boas-vindas (CMV e Despesas Operacionais
 * iguais nos 12 meses, na proporção 60/40). Sem isso, quem já passou pelo assistente
 * continuaria vendo a conta como dado da empresa. Empresa de receita fixa de verdade também
 * cai aqui: por isso o aviso fala do desenho, não das boas-vindas, e some com um clique.
 */
function padraoDasBoasVindas(folha: FinancialSheetData | undefined): ChaveFinanceira[] {
    const campos: ChaveFinanceira[] = [];
    if (dozeIguais(folha?.receitaBruta?.values2025) !== null) campos.push('receitaBruta');
    const cmv = dozeIguais(folha?.cmv?.values2025);
    const despesas = dozeIguais(folha?.despesasOperacionais?.values2025);
    // Cada custo pode ter sido trocado sozinho: a receita real não tira a marca dos custos.
    if (cmv !== null && despesas !== null && Math.abs(cmv - despesas * 1.5) <= cmv * 0.005) campos.push('despesasOperacionais', 'cmv');
    return campos;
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

/** O registro como está, já materializado (num plano antigo, grava o que a detecção achou). */
export const estimativaAtual = (plano: PlanoComFolha) => novaEstimativa(camposEstimados(plano));

/** Tira da estimativa as linhas que receberam dado de verdade; sem nenhuma, a estimativa acaba. */
export function semOsCampos(plano: PlanoComFolha, preenchidos: string[]): EstimativaInicial | null {
    return novaEstimativa(camposEstimados(plano).filter(chave => !preenchidos.includes(chave)));
}

export const rotuloDoCampo = (chave: ChaveFinanceira) =>
    LINHAS_DO_SISTEMA.find(l => l.chave === chave)!.rotulo.replace(/\s*\(R\$\)$/, '').replace(/^\(-\)\s*/, '');
