import { Goals2026, MONTHS } from '../../types';
import { num } from './impostos';
import { metaSegura, totalDoAno } from './orcamentoPelaMeta';

export interface ConferenciaDasMetas {
    receitaMeta: number;
    /** Soma mês a mês de clientes × ticket; null sem clientes ou sem ticket. */
    receitaPelasMetasComerciais: number | null;
    /** Meta de receita − metas comerciais: positivo = faltam, negativo = sobram. */
    diferenca: number | null;
    margemPct: number | null;
    margemBasePct: number | null;
}

const finitoPositivo = (v: unknown): number | null => {
    const n = num(v);
    return Number.isFinite(n) && n > 0 ? n : null;
};

export function conferirMetas(
    goals: Partial<Goals2026> | null | undefined,
    summaryBase: { receitaBrutaTotal: number; lucroLiquido?: number } | null | undefined,
): ConferenciaDasMetas {
    const receitaMeta = totalDoAno(metaSegura(goals?.financeiras?.metaReceita));
    // O ticket da meta é mensal por cliente, como o "Ticket Médio" do diagnóstico do ano base
    // (receita ÷ 12 ÷ clientes ativos): clientes do mês × ticket = receita do mês.
    const ticket = finitoPositivo(goals?.comerciais?.metaTicketMedio);
    const clientes = goals?.comerciais?.metaNumClientes;
    const totalClientes = MONTHS.reduce((s, m) => s + Math.max(0, num(clientes?.[m])), 0);
    const receitaPelasMetasComerciais = ticket !== null && totalClientes > 0
        ? MONTHS.reduce((s, m) => s + Math.max(0, num(clientes?.[m])) * ticket, 0)
        : null;
    const diferenca = receitaPelasMetasComerciais === null ? null : receitaMeta - receitaPelasMetasComerciais;

    const lucroMeta = finitoPositivo(goals?.financeiras?.metaLucroLiquido);
    const margemPct = lucroMeta !== null && receitaMeta > 0 ? lucroMeta / receitaMeta * 100 : null;

    const receitaBase = num(summaryBase?.receitaBrutaTotal);
    const lucroBase = summaryBase?.lucroLiquido;
    const margemBasePct = receitaBase > 0 && typeof lucroBase === 'number' && Number.isFinite(lucroBase)
        ? lucroBase / receitaBase * 100
        : null;

    return { receitaMeta, receitaPelasMetasComerciais, diferenca, margemPct, margemBasePct };
}
