import React from 'react';
import clsx from 'clsx';
import { usePlan } from '../../hooks/usePlanData';
import { FinancialSheetData, MONTHS, ScenarioName, View } from '../../types';
import { formatCurrency, formatPercentage } from '../../utils/formatters';
import { calcularPlanoFinanceiro2026 } from '../../utils/calculos/planoFinanceiro';
import { fechamentoDaMeta, metaAtiva, totalDoAno } from '../../utils/calculos/orcamentoPelaMeta';

const temValor = (valores: unknown) =>
    MONTHS.some(m => { const v = Number((valores as Record<string, unknown> | undefined)?.[m]); return Number.isFinite(v) && v !== 0; });

/** Algum número lançado na Coleta: receita, qualquer custo fixo ou variável, inclusive as linhas personalizadas. */
const temNumeroNaColeta = (folha: Partial<FinancialSheetData> | undefined): boolean => {
    if (!folha) return false;
    const listas = [folha.customCustosFixos, folha.customCustosVariaveis].flatMap(l => (Array.isArray(l) ? l : []));
    return Object.entries(folha).some(([chave, linha]) =>
        !chave.startsWith('custom') && typeof linha === 'object' && linha !== null && temValor((linha as { values2025?: unknown }).values2025))
        || listas.some(item => temValor(item?.values2025));
};

/** "Fecha?": o lucro do cenário contra a meta de lucro. */
const FechamentoDaMeta: React.FC<{ cenario: ScenarioName; onIrPara?: (v: View) => void }> = ({ cenario, onIrPara }) => {
    const { planData, goals2026, scenarios2026, taxes, anoPlano, anoBase } = usePlan();
    // Sem meta de receita ativa o cenário projeta pelo %: o "fecha?" da meta não tem o que dizer.
    if (!metaAtiva(planData.scenariosInputMode?.[cenario], goals2026?.financeiras?.metaReceita)) return null;
    // Sem receita nem custo no ano base, a projeção tem custo zero e "fecharia" qualquer meta: não dá para afirmar.
    if (!temNumeroNaColeta(planData.financialSheet)) {
        return (
            <section className="bg-white p-5 rounded-2xl border border-gray-200 space-y-2" aria-label={`A meta de lucro fecha? Cenário ${cenario}`}>
                <h3 className="text-lg font-bold text-gray-900">Fecha?</h3>
                <p className="text-sm font-semibold text-amber-700">
                    {`Ainda não dá para saber se fecha: faltam os custos. Lance os números de ${anoBase} na Coleta de Dados.`}
                </p>
                {onIrPara && (
                    <button type="button" onClick={() => onIrPara('data-collection')} className="text-sm text-brand-orange font-semibold hover:underline no-print">
                        Abrir a Coleta de Dados
                    </button>
                )}
            </section>
        );
    }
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
