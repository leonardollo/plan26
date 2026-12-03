import React from 'react';
import clsx from 'clsx';
import { usePlan } from '../../hooks/usePlanData';
import { ScenarioName } from '../../types';
import { formatCurrency, formatPercentage } from '../../utils/formatters';
import { calcularPlanoFinanceiro2026 } from '../../utils/calculos/planoFinanceiro';
import { fechamentoDaMeta, metaAtiva, totalDoAno } from '../../utils/calculos/orcamentoPelaMeta';

/** "Fecha?": o lucro do cenário contra a meta de lucro. */
const FechamentoDaMeta: React.FC<{ cenario: ScenarioName }> = ({ cenario }) => {
    const { planData, goals2026, scenarios2026, taxes, anoPlano } = usePlan();
    // Sem meta de receita ativa o cenário projeta pelo %: o "fecha?" da meta não tem o que dizer.
    if (!metaAtiva(planData.scenariosInputMode?.[cenario], goals2026?.financeiras?.metaReceita)) return null;
    const projecao = scenarios2026[cenario]?.projection;
    // A mesma DRE do plano financeiro, mas sobre este cenário: o lucro é o lucro líquido, depois de IRPJ/CSLL.
    const dre = calcularPlanoFinanceiro2026(projecao, taxes, planData.investment, planData.investment2026).dre;
    const f = fechamentoDaMeta(totalDoAno(dre.lucroLiquido), totalDoAno(projecao?.receitaBruta), goals2026?.financeiras?.metaLucroLiquido ?? null);

    return (
        <section className="bg-white p-5 rounded-2xl border border-gray-200 space-y-2" aria-label={`A meta de lucro fecha? Cenário ${cenario}`}>
            <h3 className="text-lg font-bold text-gray-900">Fecha?</h3>
            <p className="text-sm text-gray-700">
                {`Com esta meta e estes custos, o lucro de ${anoPlano} é ${formatCurrency(f.lucro)}${f.margemPct === null ? '' : ` (margem de ${formatPercentage(f.margemPct, 1)})`}.`}
            </p>
            <p className={clsx('text-sm font-semibold', f.fecha === true ? 'text-emerald-700' : f.fecha === false ? 'text-red-600' : 'text-amber-700')}>
                {f.fecha === null
                    ? 'Defina a meta de lucro em Metas e Objetivos para saber se fecha.'
                    : f.fecha
                        ? `A meta de lucro, de ${formatCurrency(f.metaLucro)}, fecha.`
                        : `Faltam ${formatCurrency(f.falta)} para a meta de lucro de ${formatCurrency(f.metaLucro)}.`}
            </p>
        </section>
    );
};

export default FechamentoDaMeta;
