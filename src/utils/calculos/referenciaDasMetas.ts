import { MONTHS, MonthlyData, ScenarioInputMode, ScenarioName, ScenarioProjectionData } from '../../types';
import { num } from './impostos';
import { distribuirMeta, LIMITE_MENSAL, metaAtiva, totalDoAno } from './orcamentoPelaMeta';
import { resumoDoCenario } from './resumo';

/** Faturamento (receita bruta), EBITDA e margem EBITDA (sobre a receita líquida, como no Orçamento e na Coleta). */
export interface NumerosDeReferencia { faturamento: number; ebitda: number; margemPct: number | null }

export interface ReferenciaDasMetas {
    /** O ano base, pela Coleta de Dados. null sem faturamento lançado. */
    anoBase: NumerosDeReferencia | null;
    /** O cenário base do Orçamento. null sem receita projetada. */
    orcamento: (NumerosDeReferencia & { cenario: ScenarioName; segueAMeta: boolean }) | null;
    /** A meta de receita digitada, e quanto ela cresce sobre o ano base. null sem meta. */
    meta: { faturamento: number; crescimentoPct: number | null; diferencaDoOrcamento: number | null } | null;
}

const finito = (v: unknown): number => (Number.isFinite(num(v)) ? num(v) : 0);
const somaFinita = (valores: MonthlyData | undefined): number => MONTHS.reduce((s, m) => s + finito(valores?.[m]), 0);
const margem = (ebitda: number, receitaLiquida: number): number | null =>
    (receitaLiquida > 0 ? (ebitda / receitaLiquida) * 100 : null);

interface Entrada {
    resumoDoAnoBase: { receitaBrutaTotal?: number; receitaTotal?: number; ebitda?: number } | null | undefined;
    cenarioBase: ScenarioName | undefined;
    projecaoDoCenarioBase: Partial<ScenarioProjectionData> | undefined;
    modoDoCenarioBase: ScenarioInputMode | undefined;
    metaReceita: MonthlyData | undefined;
}

/**
 * Os números que a pessoa já tem na hora de digitar a meta: o ano que passou e o que o orçamento projeta.
 * Só leitura: nada aqui grava no plano.
 */
export function referenciaDasMetas(e: Entrada): ReferenciaDasMetas {
    const faturamentoBase = finito(e.resumoDoAnoBase?.receitaBrutaTotal);
    const ebitdaBase = finito(e.resumoDoAnoBase?.ebitda);
    const anoBase = faturamentoBase > 0
        ? { faturamento: faturamentoBase, ebitda: ebitdaBase, margemPct: margem(ebitdaBase, finito(e.resumoDoAnoBase?.receitaTotal)) }
        : null;

    const resumo = resumoDoCenario(e.projecaoDoCenarioBase);
    const faturamentoOrcado = somaFinita(resumo.receita);
    const ebitdaOrcado = somaFinita(resumo.ebitda);
    const liquidaOrcada = faturamentoOrcado - somaFinita(e.projecaoDoCenarioBase?.impostosSobreFaturamento);
    const orcamento = e.cenarioBase && faturamentoOrcado > 0
        ? {
            cenario: e.cenarioBase, faturamento: faturamentoOrcado, ebitda: ebitdaOrcado,
            margemPct: margem(ebitdaOrcado, liquidaOrcada), segueAMeta: metaAtiva(e.modoDoCenarioBase, e.metaReceita),
        }
        : null;

    const faturamentoDaMeta = Math.max(0, finito(totalDoAno(e.metaReceita)));
    const meta = faturamentoDaMeta > 0
        ? {
            faturamento: faturamentoDaMeta,
            crescimentoPct: anoBase ? (faturamentoDaMeta / anoBase.faturamento - 1) * 100 : null,
            // Com o cenário seguindo a meta, a receita dele é a própria meta: não há diferença a mostrar.
            diferencaDoOrcamento: orcamento && !orcamento.segueAMeta ? faturamentoDaMeta - orcamento.faturamento : null,
        }
        : null;

    return { anoBase, orcamento, meta };
}

/**
 * A meta do ano repartida pelos 12 meses, em centavos inteiros, no desenho do ano base.
 * A soma bate com o digitado até o centavo e nenhum mês sai negativo: cada mês é arredondado para baixo
 * e os centavos que sobram vão, um a um, para os meses que mais perderam no arredondamento.
 */
export function metaDoAnoPorMes(metaAnual: unknown, receitaBase: MonthlyData | undefined): MonthlyData {
    // Mesmo teto de distribuirMeta: acima dele a sobra seria o excesso inteiro, não centavos.
    const totalEmCentavos = Math.round(Math.min(LIMITE_MENSAL * 12, Math.max(0, finito(metaAnual))) * 100);
    const exatos = distribuirMeta(totalEmCentavos / 100, receitaBase);
    const partes = MONTHS.map(m => {
        const centavos = Math.max(0, finito(exatos[m]) * 100);
        return { m, inteiro: Math.floor(centavos), resto: centavos - Math.floor(centavos) };
    });
    let sobra = totalEmCentavos - partes.reduce((s, p) => s + p.inteiro, 0);
    const porResto = [...partes].sort((a, b) => b.resto - a.resto);
    for (let i = 0; sobra > 0 && porResto.length > 0; i = (i + 1) % porResto.length, sobra -= 1) porResto[i].inteiro += 1;
    return partes.reduce((acc, p) => ({ ...acc, [p.m]: p.inteiro / 100 }), {} as MonthlyData);
}
