import { Goals2026, MONTHS, PlanData } from '../../types';
import { num } from './impostos';
import { metaSegura, totalDoAno } from './orcamentoPelaMeta';

export interface ConferenciaDasMetas {
    receitaMeta: number;
    /** Receita que clientes de hoje + novos × ticket dão no ano; null sem ticket ou sem clientes ativos do ano base. */
    receitaPelasMetasComerciais: number | null;
    /** Meta de receita − metas comerciais: positivo = faltam, negativo = sobram. */
    diferenca: number | null;
    margemPct: number | null;
    margemBasePct: number | null;
    clientesAtivosBase: number | null;
    ticket: number | null;
}

const finitoPositivo = (v: unknown): number | null => {
    const n = num(v);
    return Number.isFinite(n) && n > 0 ? n : null;
};

// Margem absurda (lucro enorme sobre receita mínima) não pode virar Infinity na tela.
const margemSegura = (lucro: number, receita: number): number | null => {
    const m = lucro * 100 / receita;
    return Number.isFinite(m) ? Math.min(1000, Math.max(-1000, m)) : null;
};

/** Clientes ativos no fim do ano base: o último mês preenchido (> 0) da Coleta. */
export function clientesAtivosNoFimDoAnoBase(planData: Partial<PlanData> | null | undefined): number | null {
    const ativos = planData?.commercial?.clientes?.totalClientesAtivos;
    for (let i = MONTHS.length - 1; i >= 0; i--) {
        const v = ativos?.[MONTHS[i]];
        if (v === null || v === undefined) continue;
        return finitoPositivo(v);
    }
    return null;
}

export function conferirMetas(
    goals: Partial<Goals2026> | null | undefined,
    summaryBase: { receitaBrutaTotal: number; lucroLiquido?: number } | null | undefined,
    clientesAtivosBase: number | null | undefined,
): ConferenciaDasMetas {
    const receitaMeta = totalDoAno(metaSegura(goals?.financeiras?.metaReceita));
    // A meta de clientes é de clientes NOVOS por mês (como no resumo e nos prompts); o ticket é mensal por
    // cliente, como o "Ticket Médio" do diagnóstico (receita ÷ 12 ÷ clientes ativos). Cada mês fatura
    // (ativos de hoje + novos acumulados até ele) × ticket; clientes perdidos não entram nesta conta.
    const ticket = finitoPositivo(goals?.comerciais?.metaTicketMedio);
    const ativos = finitoPositivo(clientesAtivosBase);
    const novos = goals?.comerciais?.metaNumClientes;
    let receitaPelasMetasComerciais: number | null = null;
    if (ticket !== null && ativos !== null) {
        let acumulado = 0;
        const soma = MONTHS.reduce((s, m) => {
            acumulado += Math.max(0, num(novos?.[m]));
            return s + (ativos + acumulado) * ticket;
        }, 0);
        receitaPelasMetasComerciais = Number.isFinite(soma) ? soma : null;
    }
    const diferenca = receitaPelasMetasComerciais === null ? null : receitaMeta - receitaPelasMetasComerciais;

    const lucroMeta = finitoPositivo(goals?.financeiras?.metaLucroLiquido);
    const margemPct = lucroMeta !== null && receitaMeta > 0 ? margemSegura(lucroMeta, receitaMeta) : null;

    const receitaBase = num(summaryBase?.receitaBrutaTotal);
    const lucroBase = summaryBase?.lucroLiquido;
    const margemBasePct = receitaBase > 0 && typeof lucroBase === 'number' && Number.isFinite(lucroBase)
        ? margemSegura(lucroBase, receitaBase)
        : null;

    return { receitaMeta, receitaPelasMetasComerciais, diferenca, margemPct, margemBasePct, clientesAtivosBase: ativos, ticket };
}
