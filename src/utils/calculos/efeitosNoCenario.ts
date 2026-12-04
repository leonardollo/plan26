import { Goals2026, PlanData, ScenarioInputMode, ScenarioName } from '../../types';
import { metaAtiva, totalDoAno } from './orcamentoPelaMeta';
import type { DetalheDoBonus } from './analise';

export interface EfeitoNoCenario {
    /** Pontos percentuais que a nota (ou o bônus) soma ao crescimento do cenário. */
    pontosPct: number;
    /** Quanto isso vale em reais no ano, sobre a receita do ano base. null sem receita no ano base ou sem efeito. */
    reaisNoAno: number | null;
    /** false quando o cenário não usa o crescimento em % (modo manual ou meta): a nota não mexe na receita. */
    vale: boolean;
    porQueNaoVale?: string;
}

type Entrada = Pick<PlanData, 'analysis' | 'financialSheet'>;
type Modos = Partial<Record<ScenarioName, ScenarioInputMode>> | undefined;

// Mesmas regras de usePlanData (projecaoDoCenario): manual nunca é recalculado; meta ativa projeta pela meta;
// fora disso a receita é a do ano base × (1 + crescimento + nota + bônus).
function efeito(pontos: number, plano: Entrada, cenarioBase: ScenarioName, modos: Modos, goals: Goals2026 | undefined): EfeitoNoCenario {
    const pontosPct = Number.isFinite(pontos) ? pontos : 0;
    const modo = modos?.[cenarioBase];
    if (modo === 'manual') {
        return { pontosPct, reaisNoAno: null, vale: false, porQueNaoVale: 'o cenário está em modo manual: a receita é a que você digitou' };
    }
    if (metaAtiva(modo, goals?.financeiras?.metaReceita)) {
        return { pontosPct, reaisNoAno: null, vale: false, porQueNaoVale: 'a receita vem da sua meta; a nota mostra quanto do crescimento a estratégia explica' };
    }
    const base = totalDoAno(plano?.financialSheet?.receitaBruta?.values2025);
    return { pontosPct, reaisNoAno: base > 0 ? base * pontosPct / 100 : null, vale: true };
}

/** Quanto a nota estratégica soma ao crescimento do cenário base, em % e em R$. */
export const efeitoDaNotaEstrategica = (plano: Entrada, cenarioBase: ScenarioName, modos: Modos, goals: Goals2026 | undefined): EfeitoNoCenario =>
    efeito(plano?.analysis?.strategicScore?.total || 0, plano, cenarioBase, modos, goals);

/** Quanto o bônus de produtividade da equipe soma ao crescimento do cenário base, em % e em R$. */
export const efeitoDaProdutividade = (plano: Entrada, cenarioBase: ScenarioName, modos: Modos, goals: Goals2026 | undefined): EfeitoNoCenario =>
    efeito(plano?.analysis?.peopleAnalytics?.productivityGainFactor || 0, plano, cenarioBase, modos, goals);

const n = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
const pontos = (v: number) => `${n(v)} ${Math.abs(v) > 1 ? 'pontos' : 'ponto'}`;

/** A conta do bônus de produtividade em frases, com os números do plano: uma linha por parcela e o total. */
export function linhasDaContaDoBonus(d: DetalheDoBonus, total: number): string[] {
    const turnover = d.turnoverBonus > 0
        ? `Turnover: de ${n(d.turnoverAtual)}% para a meta de ${n(d.metaTurnover)}%: soma ${pontos(d.turnoverBonus)} (cada ponto a menos vale 0,5, até 3).`
        : d.turnoverAtual > 0
            ? `Turnover: não soma (a meta de ${n(d.metaTurnover)}% não é menor que os ${n(d.turnoverAtual)}% de hoje).`
            : 'Turnover: não soma (não há desligamentos lançados na Coleta de Dados).';
    const roi = d.metaRoi > d.roiAtual
        ? `ROI de treinamento: de ${n(d.roiAtual)}x para a meta de ${n(d.metaRoi)}x: soma ${pontos(d.treinamentoBonus)} (cada 1x a mais vale 1,5, até 3).`
        : d.roiAtual > 0
            ? `ROI de treinamento: ${n(d.roiAtual)}x já está na meta; mantê-lo soma ${pontos(d.treinamentoBonus)} (metade do ROI, até 2).`
            : 'ROI de treinamento: não soma (não há dados de treinamento lançados).';
    const td = d.tdPercentFolha !== null
        ? `Investimento em treinamento: ${n(d.tdPercentFolha)}% da folha: soma ${pontos(d.investTDBonus)} (1% soma 0,5; 3% soma 1,5; 5% ou mais soma 2).`
        : 'Investimento em treinamento: não soma (falta a folha ou o valor investido em treinamento).';
    return [turnover, roi, td, `Total: ${pontos(total)} no crescimento de cada cenário.`];
}
