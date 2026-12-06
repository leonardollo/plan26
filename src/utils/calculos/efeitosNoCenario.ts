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
function efeito(quem: 'nota' | 'bonus', pontos: number, plano: Entrada, cenarioBase: ScenarioName, modos: Modos, goals: Goals2026 | undefined): EfeitoNoCenario {
    const pontosPct = Number.isFinite(pontos) ? pontos : 0;
    const modo = modos?.[cenarioBase];
    if (modo === 'manual') {
        return { pontosPct, reaisNoAno: null, vale: false, porQueNaoVale: 'o cenário está em modo manual: a receita é a que você digitou' };
    }
    if (metaAtiva(modo, goals?.financeiras?.metaReceita)) {
        // A ponte da meta tem a linha Produtividade (bônus) quando há bônus; a nota não aparece nela.
        const motivo = quem === 'nota' ? 'a nota não entra nessa conta'
            : pontosPct !== 0 ? 'o bônus aparece na ponte da meta como Produtividade' : 'o bônus não entra nessa conta';
        return { pontosPct, reaisNoAno: null, vale: false, porQueNaoVale: `a receita vem da sua meta; ${motivo}` };
    }
    const base = totalDoAno(plano?.financialSheet?.receitaBruta?.values2025);
    return { pontosPct, reaisNoAno: base > 0 ? base * pontosPct / 100 : null, vale: true };
}

/** Quanto a nota estratégica soma ao crescimento do cenário base, em % e em R$. */
export const efeitoDaNotaEstrategica = (plano: Entrada, cenarioBase: ScenarioName, modos: Modos, goals: Goals2026 | undefined): EfeitoNoCenario =>
    efeito('nota', plano?.analysis?.strategicScore?.total || 0, plano, cenarioBase, modos, goals);

/** Quanto o bônus de produtividade da equipe soma ao crescimento do cenário base, em % e em R$. */
export const efeitoDaProdutividade = (plano: Entrada, cenarioBase: ScenarioName, modos: Modos, goals: Goals2026 | undefined): EfeitoNoCenario =>
    efeito('bonus', plano?.analysis?.peopleAnalytics?.productivityGainFactor || 0, plano, cenarioBase, modos, goals);

// Uma casa decimal quando ela mostra o valor; duas quando uma esconderia a diferença (as parcelas têm de somar o total).
const casas = (v: number) => (Math.abs(Math.round(v * 10) / 10 - v) < 0.005 ? 1 : 2);
const n = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: casas(v) });
/** "1,5 pontos" / "1 ponto": o plural segue o número escrito, não o valor cru. */
export const pontosEscritos = (v: number): string => {
    if (Math.abs(v) < 0.05) return '0 ponto'; // menos que isso não aparece com uma casa: vale zero
    const escrito = Number(v.toFixed(casas(v)));
    return `${n(v)} ${Math.abs(escrito) > 1 ? 'pontos' : 'ponto'}`;
};
const pontos = pontosEscritos;

/** A conta do bônus de produtividade em frases, com os números do plano: uma linha por parcela e o total. */
export function linhasDaContaDoBonus(d: DetalheDoBonus, total: number): string[] {
    const turnover = d.turnoverAtual > 0 && !(d.metaTurnover > 0)
        // Meta vazia ou 0% é "sem meta" e não soma (analise.ts): a frase diz isso e como passar a somar.
        ? 'Você ainda não definiu a meta de turnover (ou ela está em 0%): não soma pontos. Para somar, digite a meta de verdade, por exemplo 10%.'
        : d.turnoverBonus > 0
        ? `Turnover: de ${n(d.turnoverAtual)}% para a meta de ${n(d.metaTurnover)}%: soma ${pontos(d.turnoverBonus)} (cada ponto a menos vale 0,5, até 3).`
        : d.turnoverAtual > 0
            ? `Turnover: não soma (a meta de ${n(d.metaTurnover)}% não é menor que os ${n(d.turnoverAtual)}% de hoje).`
            : 'Turnover: não soma (não há desligamentos lançados na Coleta de Dados).';
    const roi = d.metaRoi > d.roiAtual
        ? `ROI de treinamento: de ${n(d.roiAtual)}x para a meta de ${n(d.metaRoi)}x: soma ${pontos(d.treinamentoBonus)} (cada 1x a mais vale 1,5, até 3; nunca menos que metade do ROI de hoje, até 2).`
        : d.roiAtual > 0 && !d.metaRoi
            ? `Você ainda não definiu a meta de ROI. A conta trata como meta 0x: o ROI de hoje (${n(d.roiAtual)}x) soma ${pontos(d.treinamentoBonus)} (metade do ROI, até 2).`
        : d.roiAtual > 0
            ? `ROI de treinamento: ${n(d.roiAtual)}x já está na meta; mantê-lo soma ${pontos(d.treinamentoBonus)} (metade do ROI, até 2).`
            : 'ROI de treinamento: não soma (não há dados de treinamento lançados).';
    const td = d.tdPercentFolha !== null
        ? `Investimento em treinamento: ${n(d.tdPercentFolha)}% da folha: soma ${pontos(d.investTDBonus)} (1% soma 0,5; 3% soma 1,5; 5% ou mais soma 2).`
        : 'Investimento em treinamento: não soma (falta a folha ou o valor investido em treinamento).';
    return [turnover, roi, td, `Total: ${pontos(total)} no crescimento dos cenários em modo % de crescimento.`];
}
