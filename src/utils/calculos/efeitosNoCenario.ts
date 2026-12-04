import { Goals2026, PlanData, ScenarioInputMode, ScenarioName } from '../../types';
import { metaAtiva, totalDoAno } from './orcamentoPelaMeta';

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
