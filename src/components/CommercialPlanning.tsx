
import React, { useState, useMemo } from 'react';
import { usePlan } from '../hooks/usePlanData';
import { SalesFunnelData, HiringProjectionItem, DriverBasedPlanningData, Month, MONTHS, MONTH_LABELS, MonthlyData, DemandChannel, PeopleGoals } from '../types';
import { formatCurrency, formatNumber, formatPercentage } from '../utils/formatters';
import CurrencyInput from './shared/CurrencyInput';
import clsx from 'clsx';
import ComoSeConecta, { IrPara, LinhaDoEfeito } from './shared/ComoSeConecta';
import MetasXFunil from './shared/MetasXFunil';
import { efeitoDaProdutividade, linhasDaContaDoBonus, pontosEscritos } from '../utils/calculos/efeitosNoCenario';
import { custoDoTurnover, pessoasDoAnoDoPlano, pessoasHojeEContratacoes, receitaPelaEquipe as contaDaReceitaPelaEquipe } from '../utils/calculos/equipe';
import { ultimoLancado } from '../utils/calculos/sugestoesDeMetas';
import { detalheDoBonus } from '../utils/calculos/analise';
import { calendarioSeguro, diasUteisPorMes } from '../utils/calculos/calendario';
import { anualDoMensal, custoContratacoesMensal, custoDasNovasNoAno, custoMensalPorPessoa } from '../utils/calculos/contratacoes';
import { porPessoa } from '../utils/calculos/indicadores';
import { driversDoFunilEDemanda, faltaDosVendedores, informado, paraGravar, receitaDoMesAMes, receitaDosClientesDeHojeProposta, vendedoresPelaConta } from '../utils/calculos/comercial';
import { num } from '../utils/calculos/impostos';
import { entradaDaPonte, metaEstaExplicada, ponteDaMeta } from '../utils/calculos/orcamentoPelaMeta';
import ResultadoDaMeta from './orcamento/ResultadoDaMeta';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Legend, PieChart, Pie, Cell, LineChart, Line, CartesianGrid, RadarChart, Radar, PolarGrid, PolarAngleAxis, PolarRadiusAxis, AreaChart, Area } from 'recharts';


type CommercialPlanningTab = 'demand' | 'funnel' | 'execution' | 'hiring' | 'driver-based' | 'people-analytics';

// --- HELPER FUNCTIONS (LOCAL) ---
const sumMonthlyData = (data?: MonthlyData): number => data ? Object.values(data).reduce((sum, val) => sum + (Number(val) || 0), 0) : 0;
const avgMonthlyData = (data?: MonthlyData): number => {
    if (!data) return 0;
    const values = Object.values(data).filter(v => v !== undefined && v !== null);
    return values.length > 0 ? values.reduce((sum, val) => sum + (val || 0), 0) / values.length : 0;
};


/**
 * Dias úteis que o Plano de Execução usa: o total do Calendário do ano do plano, a mesma conta do Calendário e do
 * Ritmo diário. Total 0 ou inválido (ano sem número) cai em 252, para a meta diária nunca dividir por zero.
 * O campo do Funil de Vendas não entra aqui: ele vale só para as contas do próprio funil.
 */
const diasUteisDoPlanoDeExecucao = (anoPlano: number | undefined, calendario: unknown): number => {
    const total = diasUteisDoCalendario(anoPlano, calendario);
    return total > 0 ? total : 252;
};

/** Total de dias úteis do Calendário no ano do plano; 0 quando não há conta (ano sem número). */
function diasUteisDoCalendario(anoPlano: number | undefined, calendario: unknown): number {
    const uteis = diasUteisPorMes(Number(anoPlano), calendarioSeguro(calendario));
    const total = MONTHS.reduce((s, m) => s + (uteis[m] || 0), 0);
    return Number.isFinite(total) && total > 0 ? total : 0;
}

// --- SUB-COMPONENTS ---
const InfoBox: React.FC<{ label: string; value: string; hint: string; color?: string }> = ({ label, value, hint, color }) => (
    <div className="bg-gray-50 p-4 rounded-lg text-center border">
        <p className="text-sm text-gray-500">{label}</p>
        <p className={clsx("text-2xl font-bold my-1", color || "text-gray-900")}>{value}</p>
        <p className="text-xs text-gray-500">{hint}</p>
    </div>
);

const InputField: React.FC<{
    label: string;
    value: number | undefined;
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
    prefix?: string;
    suffix?: string;
    hint: string;
    guia?: string;
}> = ({ label, value, onChange, prefix, suffix, hint, guia }) => (
    <div data-guia={guia}>
        <label className="block text-sm font-medium text-gray-700">{label}</label>
        <div className="mt-1 relative rounded-md shadow-sm">
            {prefix && <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3"><span className="text-gray-500 sm:text-sm">{prefix}</span></div>}
            <CurrencyInput
                value={value ?? null}
                onChange={(v) => onChange({ target: { value: v } } as any)}
                className={`block w-full rounded-xl border border-gray-300 shadow-sm focus:border-brand-orange focus:ring-brand-orange sm:text-sm p-2 ${prefix ? 'pl-8' : ''} ${suffix ? 'pr-12' : ''}`}
                placeholder="0"
            />
            {suffix && <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3"><span className="text-gray-500 sm:text-sm">{suffix}</span></div>}
        </div>
        <p className="mt-1 text-xs text-gray-500">{hint}</p>
    </div>
);

// --- EXECUTION PLAN COMPONENT ---
const ExecutionPlanTab: React.FC = () => {
    const { planData, goals2026, summary2025, anoPlano } = usePlan();
    const { salesFunnel, demandPlanning, driverBasedPlanning } = planData.commercialPlanning || {};
    const diasDoPlano = diasUteisDoPlanoDeExecucao(anoPlano, planData.calendario);

    const executionData = useMemo(() => {
        const channels = demandPlanning?.channels || [];
        const totalLeads = channels.reduce((sum, ch) => sum + (ch.leads || 0), 0);
        const totalRevenue = channels.reduce((sum, ch) => sum + (ch.expectedRevenue || 0), 0);
        const totalBudget = channels.reduce((sum, ch) => sum + (ch.budget || 0), 0);

        const txLeadToMql = (salesFunnel?.conversionRateLeadToMql || 0) / 100;
        const txMqlToSql = (salesFunnel?.conversionRateMqlToSql || 0) / 100;
        const txSqlToSale = (salesFunnel?.conversionRateSqlToSale || 0) / 100;
        const fullConversion = txLeadToMql * txMqlToSql * txSqlToSale;

        const salesNeeded = totalLeads * fullConversion;
        const avgTicket = salesNeeded > 0 ? totalRevenue / salesNeeded : (summary2025.ticketMedio || 0);
        const workingDays = diasDoPlano;

        // Monthly breakdown
        const monthlyLeads = totalLeads / 12;
        const monthlySales = salesNeeded / 12;
        const monthlyRevenue = totalRevenue / 12;
        const weeklyLeads = monthlyLeads / 4.3;
        const dailyLeads = monthlyLeads / (workingDays / 12);
        const dailySales = monthlySales / (workingDays / 12);
        const dailyRevenue = monthlyRevenue / (workingDays / 12);

        // Reps calculation
        const commercialDept = (planData.hiringProjection || []).find(d => (d.department || '').toLowerCase() === 'comercial');
        const totalReps = (commercialDept?.currentHeadcount || 0) + (commercialDept?.newHires || 0);
        const leadsPerRep = totalReps > 0 ? dailyLeads / totalReps : dailyLeads;
        const salesPerRep = totalReps > 0 ? monthlySales / totalReps : monthlySales;
        const revenuePerRep = totalReps > 0 ? monthlyRevenue / totalReps : monthlyRevenue;

        // CAC
        const cac = salesNeeded > 0 ? totalBudget / salesNeeded : 0;
        // LTV do ano base (pela retenção). Sem ele, "falta informar": ticket × 12 era um número inventado.
        const ltv = typeof summary2025.ltv === 'number' && Number.isFinite(summary2025.ltv) && summary2025.ltv > 0 ? summary2025.ltv : null;
        const ltvCacRatio = ltv !== null && cac > 0 ? ltv / cac : null;

        // Scorecard metrics
        const metaReceita = goals2026.financeiras?.metaReceita || {};
        const totalMetaReceita = sumMonthlyData(metaReceita);
        // A mesma conta da aba Mês a mês (uma função só).
        const mesAMes = receitaDoMesAMes(driverBasedPlanning);
        const driverRevenue = driverBasedPlanning ? mesAMes.totais.receitaTotal : 0;

        const gap = totalMetaReceita - driverRevenue;
        const gapPercent = totalMetaReceita > 0 ? (gap / totalMetaReceita) * 100 : 0;

        // Monthly targets for chart
        const monthlyTargets = MONTHS.map((m, i) => {
            const metaRec = metaReceita[m] || 0;
            const driverRec = driverBasedPlanning ? mesAMes.meses[i].receitaTotal : 0;
            return {
                name: MONTH_LABELS[m].substring(0, 3),
                meta: metaRec,
                projecao: driverRec,
            };
        });

        return {
            totalLeads, totalRevenue, totalBudget, salesNeeded, avgTicket,
            workingDays, fullConversion,
            monthlyLeads, monthlySales, monthlyRevenue,
            weeklyLeads, dailyLeads, dailySales, dailyRevenue,
            totalReps, leadsPerRep, salesPerRep, revenuePerRep,
            cac, ltv, ltvCacRatio,
            totalMetaReceita, driverRevenue, gap, gapPercent,
            monthlyTargets,
        };
    }, [planData, goals2026, summary2025, salesFunnel, demandPlanning, driverBasedPlanning, diasDoPlano]);

    // Radar data for scorecard
    const radarData = useMemo(() => {
        const maxLeads = executionData.totalLeads || 1;
        const maxConv = 100;
        const maxTicket = executionData.avgTicket * 2 || 1;
        const maxReps = executionData.totalReps * 1.5 || 1;

        return [
            { subject: 'Volume de leads', A: Math.min(100, (executionData.totalLeads / maxLeads) * 100), fullMark: 100 },
            { subject: 'Conversão', A: Math.min(100, executionData.fullConversion * 100 * 10), fullMark: 100 },
            { subject: 'Ticket médio', A: Math.min(100, (executionData.avgTicket / maxTicket) * 100), fullMark: 100 },
            { subject: 'Equipe', A: Math.min(100, (executionData.totalReps / maxReps) * 100), fullMark: 100 },
            { subject: 'LTV/CAC', A: Math.min(100, ((executionData.ltvCacRatio ?? 0) / 5) * 100), fullMark: 100 },
        ];
    }, [executionData]);

    return (
        <div className="space-y-6 mt-6">
            {/* Header KPIs */}
            <div data-guia="com-rotina-indicadores" className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
                <div className="bg-gradient-to-br from-brand-orange to-orange-600 text-white p-4 rounded-2xl shadow-lg">
                    <p className="text-xs font-medium opacity-80 uppercase">Meta de receita do ano</p>
                    <p className="text-xl font-extrabold mt-1">{formatCurrency(executionData.totalMetaReceita, true)}</p>
                </div>
                <div className="bg-gradient-to-br from-brand-dark to-gray-800 text-white p-4 rounded-2xl shadow-lg">
                    <p className="text-xs font-medium opacity-80 uppercase">Vendas necessárias</p>
                    <p className="text-xl font-extrabold mt-1">{formatNumber(executionData.salesNeeded)}</p>
                    <p className="text-[10px] opacity-60">{formatNumber(executionData.monthlySales)}/mês</p>
                </div>
                <div className="bg-white p-4 rounded-2xl shadow-sm border">
                    <p className="text-xs font-medium text-gray-500 uppercase">Ticket médio</p>
                    <p className="text-xl font-extrabold text-gray-900 mt-1">{formatCurrency(executionData.avgTicket, true)}</p>
                </div>
                <div className="bg-white p-4 rounded-2xl shadow-sm border">
                    <p className="text-xs font-medium text-gray-500 uppercase">CAC</p>
                    <p className="text-xl font-extrabold text-red-600 mt-1">{formatCurrency(executionData.cac, true)}</p>
                </div>
                <div className="bg-white p-4 rounded-2xl shadow-sm border">
                    <p className="text-xs font-medium text-gray-500 uppercase">LTV (valor do cliente)</p>
                    {executionData.ltv === null ? (
                        <p className="text-sm text-amber-700 mt-1">Falta informar os clientes perdidos do ano base, na Coleta</p>
                    ) : (
                        <p className="text-xl font-extrabold text-green-600 mt-1">{formatCurrency(executionData.ltv, true)}</p>
                    )}
                </div>
                {executionData.ltvCacRatio === null ? (
                    <div className="p-4 rounded-2xl shadow-sm border bg-white">
                        <p className="text-xs font-medium text-gray-500 uppercase">LTV/CAC</p>
                        <p className="text-sm text-amber-700 mt-1">Falta informar o LTV e a verba dos canais</p>
                    </div>
                ) : (
                    <div className={clsx("p-4 rounded-2xl shadow-sm border", executionData.ltvCacRatio >= 3 ? "bg-green-50 border-green-200" : executionData.ltvCacRatio >= 1 ? "bg-yellow-50 border-yellow-200" : "bg-red-50 border-red-200")}>
                        <p className="text-xs font-medium text-gray-500 uppercase">LTV/CAC</p>
                        <p className={clsx("text-xl font-extrabold mt-1", executionData.ltvCacRatio >= 3 ? "text-green-700" : executionData.ltvCacRatio >= 1 ? "text-yellow-700" : "text-red-700")}>{formatNumber(executionData.ltvCacRatio)}x</p>
                        <p className="text-[10px] text-gray-500">{executionData.ltvCacRatio >= 3 ? 'Saudável' : executionData.ltvCacRatio >= 1 ? 'Atenção' : 'Crítico'}</p>
                    </div>
                )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Rotina Diária do Vendedor */}
                <div data-guia="com-rotina-vendedor" className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                    <h3 className="text-lg font-bold text-gray-900 border-b pb-2 mb-4 flex items-center gap-2">
                        <span className="w-8 h-8 bg-brand-orange/10 rounded-lg flex items-center justify-center text-brand-orange">
                            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                        </span>
                        Rotina diária do vendedor
                    </h3>
                    <p className="text-sm text-gray-500 mb-4">O que cada vendedor precisa entregar <strong>TODO DIA</strong> para bater a meta:</p>
                    
                    <div className="space-y-3">
                        <div className="flex items-center justify-between p-3 bg-blue-50 rounded-xl border border-blue-100">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 bg-blue-500 rounded-xl flex items-center justify-center text-white font-bold text-sm">1</div>
                                <div>
                                    <p className="font-semibold text-gray-900">Prospectar / Contatar Leads</p>
                                    <p className="text-xs text-gray-500">Ligações, e-mails, mensagens</p>
                                </div>
                            </div>
                            <div className="text-right">
                                <p className="text-2xl font-extrabold text-blue-700">{formatNumber(Math.ceil(executionData.leadsPerRep))}</p>
                                <p className="text-[10px] text-gray-500">contatos/dia</p>
                            </div>
                        </div>

                        <div className="flex items-center justify-between p-3 bg-purple-50 rounded-xl border border-purple-100">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 bg-purple-500 rounded-xl flex items-center justify-center text-white font-bold text-sm">2</div>
                                <div>
                                    <p className="font-semibold text-gray-900">Reuniões e apresentações</p>
                                    <p className="text-xs text-gray-500">Qualificar e apresentar a solução</p>
                                </div>
                            </div>
                            <div className="text-right">
                                {/* Sem a taxa Lead > MQL não há conta: antes usava 30% sem avisar. */}
                                {(salesFunnel?.conversionRateLeadToMql ?? 0) > 0 ? (
                                    <p className="text-2xl font-extrabold text-purple-700">{formatNumber(Math.ceil(executionData.leadsPerRep * (salesFunnel?.conversionRateLeadToMql ?? 0) / 100))}</p>
                                ) : (
                                    <p className="text-sm font-semibold text-amber-700">Falta informar a taxa Lead &gt; MQL do funil</p>
                                )}
                                <p className="text-[10px] text-gray-500">reuniões/dia</p>
                            </div>
                        </div>

                        <div className="flex items-center justify-between p-3 bg-orange-50 rounded-xl border border-orange-100">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 bg-brand-orange rounded-xl flex items-center justify-center text-white font-bold text-sm">3</div>
                                <div>
                                    <p className="font-semibold text-gray-900">Propostas enviadas</p>
                                    <p className="text-xs text-gray-500">Propostas comerciais formais</p>
                                </div>
                            </div>
                            <div className="text-right">
                                <p className="text-2xl font-extrabold text-brand-orange">{formatNumber(Math.max(1, Math.ceil(executionData.salesPerRep * 1.5 / (executionData.workingDays / 12))))}</p>
                                <p className="text-[10px] text-gray-500">propostas/dia</p>
                            </div>
                        </div>

                        <div className="flex items-center justify-between p-3 bg-green-50 rounded-xl border border-green-100">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 bg-green-500 rounded-xl flex items-center justify-center text-white font-bold text-sm">4</div>
                                <div>
                                    <p className="font-semibold text-gray-900">Fechamentos (vendas)</p>
                                    <p className="text-xs text-gray-500">Meta de conversão final</p>
                                </div>
                            </div>
                            <div className="text-right">
                                <p className="text-2xl font-extrabold text-green-700">{formatNumber(executionData.salesPerRep, false)}</p>
                                <p className="text-[10px] text-gray-500">vendas/mês</p>
                            </div>
                        </div>
                    </div>

                    <div className="mt-4 p-3 bg-gray-50 rounded-xl border text-center">
                        <p className="text-sm text-gray-600">Meta de faturamento por vendedor</p>
                        <p className="text-2xl font-extrabold text-gray-900">{formatCurrency(executionData.revenuePerRep, true)}<span className="text-sm font-normal text-gray-500">/mês</span></p>
                    </div>
                </div>

                {/* Scorecard Radar */}
                <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                    <h3 className="text-lg font-bold text-gray-900 border-b pb-2 mb-4 flex items-center gap-2">
                        <span className="w-8 h-8 bg-brand-dark/10 rounded-lg flex items-center justify-center text-brand-dark">
                            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" /></svg>
                        </span>
                        Placar comercial
                    </h3>

                    <div className="h-[280px] w-full">
                        <ResponsiveContainer width="100%" height="100%">
                            <RadarChart data={radarData}>
                                <PolarGrid stroke="#e5e7eb" />
                                <PolarAngleAxis dataKey="subject" tick={{ fontSize: 11, fill: '#6b7280' }} />
                                <PolarRadiusAxis angle={90} domain={[0, 100]} tick={false} axisLine={false} />
                                <Radar name="Desempenho" dataKey="A" stroke="#EE7533" fill="#EE7533" fillOpacity={0.3} strokeWidth={2} />
                            </RadarChart>
                        </ResponsiveContainer>
                    </div>

                    <div className="grid grid-cols-2 gap-3 mt-4">
                        <div className="p-3 bg-gray-50 rounded-lg text-center">
                            <p className="text-xs text-gray-500">Equipe comercial</p>
                            <p className="text-xl font-extrabold text-gray-900">{executionData.totalReps}</p>
                            <p className="text-[10px] text-gray-500">vendedores</p>
                        </div>
                        <div className="p-3 bg-gray-50 rounded-lg text-center">
                            <p className="text-xs text-gray-500">Conversão total</p>
                            <p className="text-xl font-extrabold text-gray-900">{formatPercentage(executionData.fullConversion * 100)}</p>
                            <p className="text-[10px] text-gray-500">de lead em venda</p>
                        </div>
                        <div className="p-3 bg-gray-50 rounded-lg text-center">
                            <p className="text-xs text-gray-500">Leads necessários</p>
                            <p className="text-xl font-extrabold text-gray-900">{formatNumber(executionData.totalLeads)}</p>
                            <p className="text-[10px] text-gray-500">no ano</p>
                        </div>
                        <div className="p-3 bg-gray-50 rounded-lg text-center">
                            <p className="text-xs text-gray-500">Verba de marketing</p>
                            <p className="text-xl font-extrabold text-gray-900">{formatCurrency(executionData.totalBudget, true)}</p>
                            <p className="text-[10px] text-gray-500">no ano</p>
                        </div>
                    </div>
                </div>
            </div>

            {/* Meta vs Projeção Chart */}
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                <h3 className="text-lg font-bold text-gray-900 border-b pb-2 mb-4 flex items-center gap-2">
                    <span className="w-8 h-8 bg-green-100 rounded-lg flex items-center justify-center text-green-600">
                        <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" /></svg>
                    </span>
                    Meta x receita projetada (por mês)
                </h3>
                
                <div className={clsx("mb-4 p-4 rounded-xl border", executionData.gap > 0 ? "bg-red-50 border-red-200" : "bg-green-50 border-green-200")}>
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-sm font-semibold text-gray-700">
                                {executionData.gap > 0 ? 'Falta: sua projeção está abaixo da meta' : 'Sua projeção supera a meta'}
                            </p>
                            <p className="text-xs text-gray-500 mt-1">
                                Meta: {formatCurrency(executionData.totalMetaReceita)} | Projeção (aba Mês a mês): {formatCurrency(executionData.driverRevenue)}
                            </p>
                        </div>
                        <div className="text-right">
                            <p className={clsx("text-2xl font-extrabold", executionData.gap > 0 ? "text-red-600" : "text-green-600")}>
                                {executionData.gap > 0 ? '-' : '+'}{formatCurrency(Math.abs(executionData.gap), true)}
                            </p>
                            <p className="text-xs text-gray-500">{formatPercentage(Math.abs(executionData.gapPercent))}</p>
                        </div>
                    </div>
                </div>

                <div className="h-[300px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={executionData.monthlyTargets} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} />
                            <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                            <YAxis tickFormatter={(val) => `R$${Math.round(val / 1000).toLocaleString('pt-BR')}k`} tick={{ fontSize: 10 }} />
                            <Tooltip formatter={(value: number) => formatCurrency(value)} />
                            <Legend />
                            <Area type="monotone" dataKey="meta" name="Meta" stroke="#EE7533" fill="#EE7533" fillOpacity={0.1} strokeWidth={2} strokeDasharray="5 5" />
                            <Area type="monotone" dataKey="projecao" name="Projeção" stroke="#213242" fill="#213242" fillOpacity={0.15} strokeWidth={2} />
                        </AreaChart>
                    </ResponsiveContainer>
                </div>
            </div>

            {/* Plano de Execução Semanal */}
            <div data-guia="com-rotina-tabela" className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                <h3 className="text-lg font-bold text-gray-900 border-b pb-2 mb-4 flex items-center gap-2">
                    <span className="w-8 h-8 bg-purple-100 rounded-lg flex items-center justify-center text-purple-600">
                        <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" /></svg>
                    </span>
                    Rotina do time: a meta dividida por ano, trimestre, mês, semana e dia
                </h3>

                <div className="overflow-x-auto">
                    <table className="min-w-full text-sm">
                        <thead className="bg-brand-dark text-white">
                            <tr>
                                <th className="px-4 py-3 text-left font-semibold">Indicador</th>
                                <th className="px-4 py-3 text-right font-semibold">Anual</th>
                                <th className="px-4 py-3 text-right font-semibold">Trimestral</th>
                                <th className="px-4 py-3 text-right font-semibold">Mensal</th>
                                <th className="px-4 py-3 text-right font-semibold">Semanal</th>
                                <th className="px-4 py-3 text-right font-semibold">Diário</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-200">
                            <tr className="hover:bg-gray-50">
                                <td className="px-4 py-3 font-medium text-gray-900">Receita (R$)</td>
                                <td className="px-4 py-3 text-right font-semibold">{formatCurrency(executionData.totalRevenue, true)}</td>
                                <td className="px-4 py-3 text-right">{formatCurrency(executionData.totalRevenue / 4, true)}</td>
                                <td className="px-4 py-3 text-right">{formatCurrency(executionData.monthlyRevenue, true)}</td>
                                <td className="px-4 py-3 text-right">{formatCurrency(executionData.monthlyRevenue / 4.3, true)}</td>
                                <td className="px-4 py-3 text-right font-bold text-brand-orange">{formatCurrency(executionData.dailyRevenue, true)}</td>
                            </tr>
                            <tr className="hover:bg-gray-50">
                                <td className="px-4 py-3 font-medium text-gray-900">Vendas (un.)</td>
                                <td className="px-4 py-3 text-right font-semibold">{formatNumber(executionData.salesNeeded)}</td>
                                <td className="px-4 py-3 text-right">{formatNumber(executionData.salesNeeded / 4)}</td>
                                <td className="px-4 py-3 text-right">{formatNumber(executionData.monthlySales)}</td>
                                <td className="px-4 py-3 text-right">{formatNumber(executionData.monthlySales / 4.3)}</td>
                                <td className="px-4 py-3 text-right font-bold text-brand-orange">{formatNumber(executionData.dailySales)}</td>
                            </tr>
                            <tr className="hover:bg-gray-50">
                                <td className="px-4 py-3 font-medium text-gray-900">Leads necessários</td>
                                <td className="px-4 py-3 text-right font-semibold">{formatNumber(executionData.totalLeads)}</td>
                                <td className="px-4 py-3 text-right">{formatNumber(executionData.totalLeads / 4)}</td>
                                <td className="px-4 py-3 text-right">{formatNumber(executionData.monthlyLeads)}</td>
                                <td className="px-4 py-3 text-right">{formatNumber(executionData.weeklyLeads)}</td>
                                <td className="px-4 py-3 text-right font-bold text-brand-orange">{formatNumber(executionData.dailyLeads)}</td>
                            </tr>
                            <tr className="bg-brand-orange/5 hover:bg-brand-orange/10">
                                <td className="px-4 py-3 font-bold text-brand-orange">Meta por vendedor (R$)</td>
                                <td className="px-4 py-3 text-right font-bold">{formatCurrency(executionData.revenuePerRep * 12, true)}</td>
                                <td className="px-4 py-3 text-right font-bold">{formatCurrency(executionData.revenuePerRep * 3, true)}</td>
                                <td className="px-4 py-3 text-right font-bold text-brand-orange">{formatCurrency(executionData.revenuePerRep, true)}</td>
                                <td className="px-4 py-3 text-right">{formatCurrency(executionData.revenuePerRep / 4.3, true)}</td>
                                <td className="px-4 py-3 text-right">{formatCurrency(executionData.revenuePerRep / (executionData.workingDays / 12), true)}</td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Checklist de Execução */}
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                <h3 className="text-lg font-bold text-gray-900 border-b pb-2 mb-4 flex items-center gap-2">
                    <span className="w-8 h-8 bg-yellow-100 rounded-lg flex items-center justify-center text-yellow-600">
                        <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" /></svg>
                    </span>
                    Como o dono acompanha (passo a passo)
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-3">
                        <h4 className="font-bold text-brand-dark text-sm uppercase tracking-wider">Todo dia</h4>
                        {[
                            { title: 'Reunião de 15 minutos com a equipe', desc: 'Alinhar as metas do dia, revisar as negociações e tirar bloqueios.' },
                            { title: 'Acompanhar as atividades no sistema de vendas', desc: 'Ver se cada vendedor está cumprindo a meta de contatos do dia.' },
                            { title: 'Acompanhar propostas em aberto', desc: 'Retomar o contato nas propostas com mais de 48 horas sem resposta.' },
                            { title: 'Registrar todos os contatos', desc: 'Garantir que o time registra cada contato, reunião e proposta.' },
                        ].map((item, i) => (
                            <div key={i} className="flex gap-3 p-3 bg-gray-50 rounded-xl border">
                                <div className="w-6 h-6 bg-brand-orange rounded-full flex items-center justify-center text-white text-xs font-bold flex-shrink-0 mt-0.5">{i + 1}</div>
                                <div>
                                    <p className="font-semibold text-gray-900 text-sm">{item.title}</p>
                                    <p className="text-xs text-gray-500">{item.desc}</p>
                                </div>
                            </div>
                        ))}
                    </div>

                    <div className="space-y-3">
                        <h4 className="font-bold text-brand-dark text-sm uppercase tracking-wider">Toda semana</h4>
                        {[
                            { title: 'Reunião das negociações (30 minutos)', desc: 'Revisar todas as oportunidades em aberto e definir prioridades.' },
                            { title: 'Análise da conversão por etapa', desc: 'Achar onde o funil está travando e agir na causa.' },
                            { title: 'Treino com simulação', desc: 'Praticar objeções, apresentação e técnicas de fechamento com o time.' },
                            { title: 'Revisar meta x realizado', desc: 'Comparar o resultado da semana com a meta e ajustar a rota se for preciso.' },
                        ].map((item, i) => (
                            <div key={i} className="flex gap-3 p-3 bg-gray-50 rounded-xl border">
                                <div className="w-6 h-6 bg-brand-dark rounded-full flex items-center justify-center text-white text-xs font-bold flex-shrink-0 mt-0.5">{i + 1}</div>
                                <div>
                                    <p className="font-semibold text-gray-900 text-sm">{item.title}</p>
                                    <p className="text-xs text-gray-500">{item.desc}</p>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                <div className="mt-6 p-4 bg-brand-orange/5 border border-brand-orange/20 rounded-xl">
                    <h4 className="font-bold text-brand-orange text-sm uppercase tracking-wider mb-3">Todo mês (fechamento)</h4>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        {[
                            { title: 'Análise do resultado', desc: 'Comparar meta x realizado, achar os desvios e anotar o que aprendeu.' },
                            { title: 'Classificação dos vendedores', desc: 'Reconhecer os melhores e criar um plano de ação para os que ficaram abaixo.' },
                            { title: 'Ajuste de rota', desc: 'Recalibrar metas, verba de marketing e canais para o próximo mês.' },
                        ].map((item, i) => (
                            <div key={i} className="p-3 bg-white rounded-lg border">
                                <p className="font-semibold text-gray-900 text-sm">{item.title}</p>
                                <p className="text-xs text-gray-500 mt-1">{item.desc}</p>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
};

// Porcentagem curta: "12%" e "8,3%", como se fala.
const pctCurto = (v: number) => `${v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;

const PeopleAnalyticsDashboard: React.FC<{ onIrPara?: IrPara }> = ({ onIrPara }) => {
    const { planData, goals2026, summary2025, anoPlano, anoBase, baseScenario } = usePlan();

    // Faturamento por pessoa: um número só no app, pela receita BRUTA (o mesmo de summary2025 e da projeção pela
    // equipe em analise.ts). Sem equipe: null, "não informado".
    const revenuePerEmployee2025 = summary2025.faturamentoPorPessoa ?? null;
    // Plano sem a análise gravada (ou com lixo nela) abre com bônus 0, sem derrubar a tela.
    const productivityGainFactor = num(planData.analysis?.peopleAnalytics?.productivityGainFactor);
    const revenuePerEmployee2026 = revenuePerEmployee2025 === null ? null : revenuePerEmployee2025 * (1 + productivityGainFactor / 100);
    const faturamentoPorPessoa = (v: number | null) => (v === null ? 'Não informado' : formatCurrency(v, true));
    const pessoasGoals: Partial<PeopleGoals> = goals2026?.pessoas ?? {};
    const salarioMedio2025 = num(summary2025.salarioMedioMensal);
    const custoAnualColab2025 = num(summary2025.custoColaboradorAno);
    const turnover2025 = num(summary2025.turnoverPercent);
    const turnoverMeta2026 = num(pessoasGoals.metaTurnover);
    const roi2025 = num(summary2025.roiTreinamento);
    const roiMeta2026 = num(pessoasGoals.metaRoiTreinamento);
    const absenteismoMeta = num(pessoasGoals.metaAbsenteismo);

    // Pessoas do ano do plano: a meta de headcount; vazia, as pessoas e as contratações da aba 3. A mesma regra
    // vale para o custo do turnover e para a receita pela equipe.
    // Pessoas de hoje: setores informados na aba 3; sem nenhum, a Coleta › Pessoas (a mesma regra da sugestão em Metas).
    const equipe = pessoasHojeEContratacoes(planData.hiringProjection, ultimoLancado(planData.people?.headcount?.totalColaboradores));
    const pessoasDoPlano = pessoasDoAnoDoPlano({ metaHeadcount: pessoasGoals.metaHeadcount, pessoasHoje: equipe.hoje, contratacoes: equipe.contratacoes });
    // Turnover de hoje medido: equipe no ano base e algum desligamento lançado (0 incluído). 0% medido é dado.
    const desligamentosLancados = [planData.people?.headcount?.desligamentosVoluntarios, planData.people?.headcount?.desligamentosInvoluntarios]
        .some(serie => ultimoLancado(serie) !== null);
    const turnoverMedido = num(summary2025.headcountMedio) > 0 && desligamentosLancados;
    const origemDasPessoas = pessoasDoPlano?.origem === 'meta' ? 'meta de Metas › Pessoas'
        : equipe.origemHoje === 'coleta' ? 'hoje (Coleta › Pessoas) + contratações da aba 3' : 'hoje + contratações da aba 3';
    const faltaPessoas = 'Falta informar quantas pessoas a empresa terá: a meta de headcount em Metas › Pessoas, ou as pessoas e as contratações na aba 3.';

    // Custo de trocar uma pessoa: 75% do custo anual dela (referência abaixo).
    const custoPorSaida = custoAnualColab2025 * 0.75;
    const turnover = custoDoTurnover({ turnoverAtualPct: turnoverMedido ? turnover2025 : null, metaPct: turnoverMeta2026, pessoas: pessoasDoPlano?.pessoas ?? null, custoPorSaida });
    // A mesma conta do quadro "De onde vem a receita" (equipe.ts).
    const receitaPelaEquipe = contaDaReceitaPelaEquipe({ pessoas: pessoasDoPlano, faturamentoPorPessoa: revenuePerEmployee2025, bonusPct: productivityGainFactor })?.receita ?? null;
    const metaDeReceita = sumMonthlyData(goals2026?.financeiras?.metaReceita);

    // A conta do bônus é a mesma de analise.ts (a que o cenário usa); a tela só a conta em frases e em reais.
    // O bônus fica como está: mudar a regra mudaria o orçamento de plano existente (decisão pendente do dono).
    const conta = detalheDoBonus(planData.people, pessoasGoals as PeopleGoals);
    const efeitoDoBonus = efeitoDaProdutividade(planData, baseScenario, planData.scenariosInputMode, goals2026);
    const mostraReais = efeitoDoBonus.vale && efeitoDoBonus.reaisNoAno !== null && Math.abs(efeitoDoBonus.pontosPct) >= 0.05;

    const temMetaTurnover = turnoverMeta2026 > 0;
    const corDoTurnover = !temMetaTurnover || turnover.tipo !== 'conta' || turnover.comparacao === null
        ? 'bg-gray-50 border-gray-200'
        : turnover.comparacao === 'pior' ? 'bg-red-50 border-red-200' : 'bg-green-50 border-green-200';

    return (
        <div className="space-y-6 mt-6">
            <ComoSeConecta
                paraQueServe="Mostra quanto custa perder gente e quanto cada pessoa fatura."
                vemDe={[
                    { texto: 'a aba Pessoas da Coleta de Dados', view: 'data-collection', aba: 'people', rotuloDoAtalho: 'Abrir Coleta de Dados' },
                    { texto: 'as metas de pessoas', view: 'goal-setting', rotuloDoAtalho: 'Abrir Metas' },
                ]}
                vaiPara={[
                    { texto: 'o crescimento dos cenários em modo % de crescimento (o bônus, abaixo)', view: 'scenario-planning', rotuloDoAtalho: 'Ver Cenários' },
                    { texto: 'a receita pela equipe é só para comparar com a meta e não muda o orçamento' },
                ]}
                onIrPara={onIrPara}
            />

            <section data-guia="com-bonus" aria-label="Bônus de produtividade" className="rounded-2xl border border-green-200 bg-green-50 p-4 text-sm text-gray-800 space-y-2">
                {mostraReais ? (
                    <p className="text-base font-bold text-green-900">
                        {`Isto soma +${pontosEscritos(efeitoDoBonus.pontosPct)} de crescimento (${(efeitoDoBonus.reaisNoAno as number) > 0 ? '+' : ''}${formatCurrency(efeitoDoBonus.reaisNoAno)}) ao seu orçamento.`}
                    </p>
                ) : (
                    <LinhaDoEfeito oQue="O bônus" efeito={efeitoDoBonus} />
                )}
                <p className="font-semibold text-green-900">A conta do bônus de produtividade:</p>
                <ul className="list-disc pl-5">
                    {linhasDaContaDoBonus(conta, productivityGainFactor).map(l => <li key={l}>{l}</li>)}
                </ul>
                <p className="text-xs text-gray-600">O bônus vem de três coisas: redução do turnover, melhora do ROI de treinamento e investimento em treinamento sobre a folha. É regra de referência do sistema, não é medição da sua empresa.</p>
                {((conta.turnoverAtual > 0 && !(conta.metaTurnover > 0)) || (conta.roiAtual > 0 && !conta.metaRoi)) && onIrPara && (
                    <button type="button" onClick={() => onIrPara('goal-setting')} className="text-brand-orange font-semibold hover:underline">Definir as metas de pessoas</button>
                )}
            </section>

            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
                <div className="bg-white p-4 rounded-2xl shadow-sm border">
                    <p className="text-xs font-medium text-gray-500">{`Pessoas em ${anoBase}`}</p>
                    <p className="text-2xl font-extrabold text-gray-900 mt-1">{formatNumber(summary2025.headcountFinal || summary2025.headcountMedio)}</p>
                </div>
                <div className="bg-white p-4 rounded-2xl shadow-sm border">
                    <p className="text-xs font-medium text-gray-500">{`Pessoas em ${anoPlano}`}</p>
                    {pessoasDoPlano === null ? (
                        <p className="text-sm text-amber-700 mt-1">Falta informar</p>
                    ) : (
                        <>
                            <p className="text-2xl font-extrabold text-gray-900 mt-1">{formatNumber(pessoasDoPlano.pessoas)}</p>
                            <p className="text-xs text-gray-400">{origemDasPessoas}</p>
                        </>
                    )}
                </div>
                <div className="bg-white p-4 rounded-2xl shadow-sm border">
                    <p className="text-xs font-medium text-gray-500">Salário médio</p>
                    <p className="text-xl font-extrabold text-gray-900 mt-1">{formatCurrency(salarioMedio2025)}</p>
                    <p className="text-xs text-gray-400">por mês, por pessoa</p>
                </div>
                <div className="bg-white p-4 rounded-2xl shadow-sm border">
                    <p className="text-xs font-medium text-gray-500">Custo anual por pessoa</p>
                    <p className="text-xl font-extrabold text-gray-900 mt-1">{formatCurrency(custoAnualColab2025, true)}</p>
                    <p className="text-xs text-gray-400">salário + encargos + benefícios</p>
                    {summary2025.divergenciaDaFolha && (
                        <p className="text-xs text-amber-700 mt-1">{`A folha em Pessoas (${formatCurrency(summary2025.divergenciaDaFolha.pessoas)}) não bate com a do financeiro (${formatCurrency(summary2025.divergenciaDaFolha.financeiro)}).`}</p>
                    )}
                </div>
                <div className="bg-white p-4 rounded-2xl shadow-sm border">
                    <p className="text-xs font-medium text-gray-500">Faturamento por pessoa</p>
                    {summary2025.faturamentoPorPessoa == null ? (
                        <p className="text-sm text-amber-700 mt-1">Não informado: informe a equipe em Coleta › Pessoas</p>
                    ) : (
                        <>
                            <p className="text-xl font-extrabold text-gray-900 mt-1">{formatCurrency(summary2025.faturamentoPorPessoa)}</p>
                            <p className="text-xs text-gray-400">{`R$/pessoa no ano; ${formatCurrency(summary2025.faturamentoPorPessoa / 12)} por mês`}</p>
                        </>
                    )}
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-gray-50 p-5 rounded-xl border text-center">
                    <p className="text-xs font-bold text-gray-500 uppercase mb-1">{`Faturamento por pessoa ${anoBase}`}</p>
                    <p className="text-2xl font-extrabold text-gray-900">{faturamentoPorPessoa(revenuePerEmployee2025)}</p>
                    <p className="text-xs text-gray-400 mt-1">{revenuePerEmployee2025 === null ? 'informe a equipe em Coleta › Pessoas' : 'receita bruta ÷ média de pessoas'}</p>
                </div>
                <div className="bg-green-50 p-5 rounded-xl border border-green-200 text-center">
                    <p className="text-xs font-bold text-green-700 uppercase mb-1">Bônus de produtividade</p>
                    <p className="text-2xl font-extrabold text-green-600">+{formatPercentage(productivityGainFactor)}</p>
                    <p className="text-xs text-green-600/70 mt-1">pela regra de referência acima</p>
                </div>
                <div className="bg-brand-orange/5 p-5 rounded-xl border border-brand-orange/20 text-center">
                    <p className="text-xs font-bold text-brand-orange uppercase mb-1">{`Faturamento por pessoa ${anoPlano}`}</p>
                    <p className="text-2xl font-extrabold text-brand-orange">{faturamentoPorPessoa(revenuePerEmployee2026)}</p>
                    <p className="text-xs text-gray-400 mt-1">o de hoje + o bônus de produtividade</p>
                </div>
            </div>

            <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                <h3 className="text-lg font-bold text-gray-900 border-b pb-2 mb-4">{`Metas de gestão de pessoas (${anoBase} x ${anoPlano})`}</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    <div className={clsx('p-5 rounded-xl border', corDoTurnover)}>
                        <div className="flex justify-between items-start mb-3">
                            <p className="text-sm font-bold text-gray-800">Turnover</p>
                            <span className="text-xs bg-white px-2 py-0.5 rounded-full border">menor é melhor</span>
                        </div>
                        <p className="text-sm text-gray-700">{`${anoBase}: ${pctCurto(turnover2025)}`}</p>
                        <p className="text-sm text-gray-700">{`Meta ${anoPlano}: ${temMetaTurnover ? pctCurto(turnoverMeta2026) : 'não definida'}`}</p>
                        <p className="text-xs text-gray-500 mt-2">
                            {!temMetaTurnover ? 'Falta definir a meta de turnover (0 não é meta).'
                                : !turnoverMedido ? 'Sem turnover medido hoje: não há com o que comparar.'
                                : turnoverMeta2026 > turnover2025 ? `A meta é ${pctCurto(turnoverMeta2026 - turnover2025).replace('%', '')} pontos pior que hoje.`
                                : turnoverMeta2026 < turnover2025 ? `Redução de ${pctCurto(turnover2025 - turnoverMeta2026).replace('%', '')} pontos.`
                                : 'Igual a hoje.'}
                        </p>
                    </div>

                    <div className="p-5 rounded-xl border bg-gray-50 border-gray-200">
                        <div className="flex justify-between items-start mb-3">
                            <p className="text-sm font-bold text-gray-800">ROI de treinamento</p>
                            <span className="text-xs bg-white px-2 py-0.5 rounded-full border">maior é melhor</span>
                        </div>
                        <p className="text-sm text-gray-700">{`${anoBase}: ${formatNumber(roi2025)}x`}</p>
                        <p className="text-sm text-gray-700">{`Meta ${anoPlano}: ${roiMeta2026 > 0 ? `${formatNumber(roiMeta2026)}x` : 'meta não definida'}`}</p>
                        <p className="text-xs text-gray-500 mt-2">{roiMeta2026 > 0 ? `Cada R$ 1 investido retorna R$ ${formatNumber(roiMeta2026)}.` : 'Defina a meta em Metas › Pessoas.'}</p>
                    </div>

                    <div className="p-5 rounded-xl border bg-gray-50 border-gray-200">
                        <div className="flex justify-between items-start mb-3">
                            <p className="text-sm font-bold text-gray-800">Absenteísmo</p>
                            <span className="text-xs bg-white px-2 py-0.5 rounded-full border">menor é melhor</span>
                        </div>
                        <p className="text-sm text-gray-700">{`Meta ${anoPlano}: ${absenteismoMeta > 0 ? pctCurto(absenteismoMeta) : 'meta não definida'}`}</p>
                        <p className="text-xs text-gray-500 mt-2">Meta de faltas e atrasos. Por enquanto é só uma meta: não entra na conta do bônus.</p>
                    </div>
                </div>
            </div>

            <section data-guia="com-custo-turnover" aria-label="Custo do turnover" className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 space-y-2 text-sm text-gray-800">
                <h3 className="text-lg font-bold text-gray-900 border-b pb-2 mb-2">Quanto custa perder gente</h3>
                {turnover.tipo === 'semMeta' ? (
                    <p className="text-amber-800">
                        Falta definir a meta de turnover (0 não é meta).{' '}
                        {onIrPara && <button type="button" onClick={() => onIrPara('goal-setting')} className="text-brand-orange font-semibold hover:underline">Abrir Metas</button>}
                    </p>
                ) : turnover.tipo === 'semPessoas' ? (
                    <p className="text-amber-800">{faltaPessoas}</p>
                ) : (
                    <>
                        <p>{`Com ${formatNumber(turnover.pessoas)} pessoas em ${anoPlano} (${origemDasPessoas}):`}</p>
                        {turnover.saidasHoje !== null && (
                            <p>{`Hoje (${pctCurto(turnover2025)}): ${formatNumber(turnover.saidasHoje)} saídas${turnover.custoHoje !== null ? ` × ${formatCurrency(custoPorSaida)} = ${formatCurrency(turnover.custoHoje)}` : ''}`}</p>
                        )}
                        <p>{`Com a meta (${pctCurto(turnoverMeta2026)}): ${formatNumber(turnover.saidasMeta)} saídas${turnover.custoMeta !== null ? ` × ${formatCurrency(custoPorSaida)} = ${formatCurrency(turnover.custoMeta)}` : ''}`}</p>
                        {turnover.custoMeta === null && <p className="text-amber-800">Falta informar o custo por pessoa (a folha em Coleta › Pessoas) para ver em reais.</p>}
                        {turnover.comparacao === null ? (
                            <p className="text-amber-800">Falta informar os desligamentos de hoje (Coleta › Pessoas) para comparar.</p>
                        ) : (
                            <p className={clsx('font-semibold', turnover.comparacao === 'pior' ? 'text-red-700' : turnover.comparacao === 'melhor' ? 'text-green-700' : 'text-gray-800')}>
                                {turnover.comparacao === 'igual' ? 'A meta é igual a hoje: o custo não muda.'
                                    : `A meta é ${turnover.comparacao === 'pior' ? 'pior' : 'melhor'} que hoje (${pctCurto(turnoverMeta2026)} contra ${pctCurto(turnover2025)})`
                                        + (turnover.diferenca === null ? '.'
                                            : turnover.comparacao === 'pior' ? `: custo a mais de ${formatCurrency(Math.max(0, turnover.diferenca))}.`
                                            : `: economia de ${formatCurrency(Math.max(0, -turnover.diferenca))}.`)}
                            </p>
                        )}
                    </>
                )}
                <p className="text-xs text-gray-500">
                    <strong>Referência:</strong> o custo de trocar uma pessoa fica entre 50% e 200% do custo anual dela (SHRM, associação americana de RH). Usamos 75%: recrutamento, treinamento, produtividade perdida e efeito na equipe.
                </p>
            </section>

            <section data-guia="com-receita-pela-equipe" aria-label="Receita pela equipe" className="bg-gradient-to-br from-brand-dark to-gray-800 p-6 rounded-2xl shadow-lg text-white space-y-3">
                <h3 className="text-lg font-bold border-b border-white/20 pb-2">Receita pela equipe</h3>
                <p className="text-sm text-white/70">Se cada pessoa faturar o previsto, quanto a empresa fatura no ano?</p>
                {pessoasDoPlano === null ? (
                    <p className="text-sm font-semibold text-amber-200">{faltaPessoas}</p>
                ) : revenuePerEmployee2026 === null ? (
                    <p className="text-sm font-semibold text-amber-200">Falta informar a equipe de hoje em Coleta › Pessoas (para o faturamento por pessoa).</p>
                ) : (
                    <>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div className="bg-white/10 p-4 rounded-xl text-center">
                                <p className="text-xs font-medium text-white/60 uppercase">{`Faturamento por pessoa ${anoPlano}`}</p>
                                <p className="text-xl font-extrabold mt-1">{formatCurrency(revenuePerEmployee2026)}</p>
                            </div>
                            <div className="bg-white/10 p-4 rounded-xl text-center">
                                <p className="text-xs font-medium text-white/60 uppercase">{`× pessoas em ${anoPlano}`}</p>
                                <p className="text-xl font-extrabold mt-1">{`${formatNumber(pessoasDoPlano.pessoas)} pessoas`}</p>
                                <p className="text-xs text-white/60">{origemDasPessoas}</p>
                            </div>
                            <div className="bg-brand-orange p-4 rounded-xl text-center shadow-lg">
                                <p className="text-xs font-medium text-white/80 uppercase">= Receita pela equipe</p>
                                <p className="text-2xl font-extrabold mt-1">{formatCurrency(receitaPelaEquipe)}</p>
                            </div>
                        </div>
                        <p className="text-xs text-white/60">
                            <strong>Pela equipe x pela meta:</strong>{' '}
                            {metaDeReceita > 0
                                ? `a meta de receita de ${anoPlano} é ${formatCurrency(metaDeReceita)}. Se pela equipe der menos, faltam pessoas ou produtividade; se der mais, a equipe tem folga.`
                                : `defina a meta de receita em Metas para comparar.`}
                        </p>
                    </>
                )}
            </section>
        </div>
    );
};


// --- MAIN COMPONENT ---
// Os ids não mudam: atalhos de outras telas (Cenários, OKRs, Metas × Funil) abrem as abas por eles.
const TABS: { id: CommercialPlanningTab; label: string; tipo: 'digita' | 'opcional' | 'leitura' }[] = [
    { id: 'demand', label: '1. De onde vêm os clientes', tipo: 'digita' },
    { id: 'funnel', label: '2. Funil de vendas', tipo: 'digita' },
    { id: 'hiring', label: '3. Vendedores e contratações', tipo: 'digita' },
    { id: 'driver-based', label: '4. Mês a mês', tipo: 'opcional' },
    { id: 'execution', label: '5. Rotina do time', tipo: 'leitura' },
    { id: 'people-analytics', label: '6. Equipe: o que muda no resultado', tipo: 'leitura' },
];
const ABAS_DO_COMERCIAL: CommercialPlanningTab[] = TABS.map(t => t.id);
const TIPO_DO_PASSO: Record<'digita' | 'opcional' | 'leitura', string> = {
    digita: 'você digita',
    opcional: 'opcional',
    leitura: 'só mostra o resultado',
};

// Duas frases fixas por aba, conferidas no código: Cenários (orcamentoPelaMeta, cenario, contratacoes), Metas (ponte e
// Metas × Funil), Ritmo por dia (entradaDaDescida, equipePorMes) e OKRs (okrsDasMetas).
const PASSO_DA_ABA: Record<CommercialPlanningTab, { faz: string; vai: string }> = {
    demand: {
        faz: 'digite cada canal de venda: a verba, os leads e a receita esperada no ano.',
        vai: 'orçamento (a verba vira o marketing, no cenário em modo meta), metas (a receita esperada entra na ponte da meta), ritmo por dia (o ticket) e OKRs (a descida da meta).',
    },
    funnel: {
        faz: 'digite as três taxas de conversão e quantas atividades (prospecções + atendimentos) um vendedor faz por dia. Os dias úteis vêm do Calendário.',
        vai: 'orçamento (a descida da meta, no cenário em modo meta), ritmo por dia (o ticket e a conversão), OKRs (vendas, leads e vendedores) e a conta de vendedores do Comercial na aba 3, que só muda o plano no clique em "Usar".',
    },
    hiring: {
        faz: 'por setor, digite quem já trabalha, quantos vão entrar, em que mês e quanto cada um custa por mês.',
        vai: 'orçamento (a folha de cada cenário que não esteja em modo manual), ritmo por dia (os vendedores do Comercial) e OKRs (as contratações).',
    },
    'driver-based': {
        faz: 'se quiser, ajuste leads, conversão, clientes recorrentes e ticket mês a mês. É opcional.',
        vai: 'metas (a ponte da meta usa esta receita só quando os canais da aba 1 não têm receita esperada) e a comparação com a meta na aba 5.',
    },
    execution: {
        faz: 'nada: é só leitura. Mostra a meta dividida por mês, semana e dia, e a rotina do time.',
        vai: 'a lugar nenhum: serve para acompanhar o time no dia a dia.',
    },
    'people-analytics': {
        faz: 'nada: é só leitura. As metas de pessoas se definem em Metas › Pessoas.',
        vai: 'orçamento: o bônus de produtividade soma ao crescimento dos cenários em modo % de crescimento.',
    },
};

const CommercialPlanning: React.FC<{ abaInicial?: string; onIrPara?: IrPara }> = ({ abaInicial, onIrPara }) => {
    const { planData, goals2026, updateCommercialPlanning, addDemandChannel, removeDemandChannel, updateDemandChannel, generateChannelAnalysis, updateHiringProjectionItem, addHiringProjectionItem, removeHiringProjectionItem, generateFunnelSuggestions, summary2025, updateDriverBasedPlanning, anoPlano, anoBase } = usePlan();
    // Atalho de outra tela pode pedir uma aba; nome desconhecido abre em Demanda.
    const [activeTab, setActiveTab] = useState<CommercialPlanningTab>(ABAS_DO_COMERCIAL.find(a => a === abaInicial) ?? 'demand');
    const [isLoading, setIsLoading] = useState<Record<string, boolean>>({});
    // O que faltou na última importação para os Drivers: sem o dado, o driver não é gravado.
    const [faltasDaImportacao, setFaltasDaImportacao] = useState<string[]>([]);

    const { demandPlanning, salesFunnel, driverBasedPlanning } = planData.commercialPlanning || {};
    // Dias úteis: o Calendário manda; o funil usa o número gravado nele (copiado do Calendário no clique).
    const diasDoCalendario = diasUteisDoCalendario(anoPlano, planData.calendario);
    const diasDoFunilGravados = salesFunnel?.workingDays != null && num(salesFunnel.workingDays) > 0 ? num(salesFunnel.workingDays) : null;

    // --- Demand Planning Tab Calculations ---
    const demandTotals = useMemo(() => {
        const channels = demandPlanning?.channels || [];
        const totalBudget = channels.reduce((sum, ch) => sum + (ch.budget || 0), 0);
        const totalLeads = channels.reduce((sum, ch) => sum + (ch.leads || 0), 0);
        const totalRevenue = channels.reduce((sum, ch) => sum + (ch.expectedRevenue || 0), 0);
        const avgCpl = totalLeads > 0 ? totalBudget / totalLeads : 0;
        const totalRoi = totalBudget > 0 ? (totalRevenue - totalBudget) / totalBudget : 0;
        return { totalBudget, totalLeads, totalRevenue, avgCpl, totalRoi };
    }, [demandPlanning]);

    // --- Sales Funnel Tab Calculations ---
    const funnelCalculations = useMemo(() => {
        if (!salesFunnel) return { totalLeadsGoal: 0, totalRevenueGoal: 0, mqlsNeeded: 0, sqlsNeeded: 0, salesNeeded: 0, dailyActivitiesNeeded: 0, repsNeeded: null as number | null, contaDosVendedores: null as ReturnType<typeof vendedoresPelaConta>, faltaDaConta: null as string | null, avgTicket: 0 };
        
        const totalLeadsGoal = demandTotals.totalLeads;
        const totalRevenueGoal = demandTotals.totalRevenue;

        const txLeadToMql = (salesFunnel.conversionRateLeadToMql || 0) / 100;
        const txMqlToSql = (salesFunnel.conversionRateMqlToSql || 0) / 100;
        const txSqlToSale = (salesFunnel.conversionRateSqlToSale || 0) / 100;

        const mqlsNeeded = totalLeadsGoal * txLeadToMql;
        const sqlsNeeded = mqlsNeeded * txMqlToSql;
        const salesNeeded = sqlsNeeded * txSqlToSale;
        
        const avgTicket = salesNeeded > 0 ? totalRevenueGoal / salesNeeded : (salesFunnel.avgTicket || 0);

        const dias = diasDoFunilGravados ?? 0;
        const dailyActivitiesNeeded = dias > 0 ? totalLeadsGoal / dias : 0;

        const commercialDept = (planData.hiringProjection || []).find(d => (d.department || '').toLowerCase() === 'comercial');
        // Cada lead é uma prospecção e cada SQL é um atendimento: as duas somam as atividades do time.
        // Taxa Lead > MQL ou MQL > SQL em branco ou 0 (o padrão do plano novo): os SQLs ficam sem número (falta).
        const tx1 = informado(salesFunnel.conversionRateLeadToMql);
        const tx2 = informado(salesFunnel.conversionRateMqlToSql);
        const entrada = {
            leadsDoAno: totalLeadsGoal, sqlsDoAno: tx1 !== null && tx2 !== null ? totalLeadsGoal * tx1 / 100 * tx2 / 100 : null,
            atividadesPorDia: salesFunnel.activitiesPerRep, diasUteis: diasDoFunilGravados,
            vendedoresHoje: commercialDept?.currentHeadcount, rampaMeses: salesFunnel.rampUpTime,
        };
        const contaDosVendedores = vendedoresPelaConta(entrada);
        const faltaDaConta = contaDosVendedores ? null
            : faltaDosVendedores(entrada) ?? 'um tempo até o vendedor novo render 100% menor que 24 meses';
        const repsNeeded: number | null = contaDosVendedores?.vendedores ?? null;
        return { totalLeadsGoal, totalRevenueGoal, mqlsNeeded, sqlsNeeded, salesNeeded, dailyActivitiesNeeded, repsNeeded, contaDosVendedores, faltaDaConta, avgTicket };
    }, [demandTotals, salesFunnel, planData.hiringProjection, diasDoFunilGravados]);

    // O "Vai contratar" do Comercial só muda no clique em "Usar": a conta não reescreve a folha sozinha.
    const vendedoresDoComercial = useMemo(() => {
        const conta = funnelCalculations.contaDosVendedores;
        const setor = (planData.hiringProjection || []).find(d => (d.department || '').toLowerCase() === 'comercial');
        if (!conta || !setor) return null;
        const hoje = num(setor.currentHeadcount);
        // "Vai contratar" vazio não é zero: a tela diz que está sem número e oferece gravar o da conta, mesmo 0.
        const noPlano = informado(setor.newHires);
        return { id: setor.id, pede: conta.vendedores, hoje, noPlano, contratar: conta.contratar, difere: noPlano !== conta.contratar };
    }, [funnelCalculations.contaDosVendedores, planData.hiringProjection]);

    const avisoDosVendedores = () => {
        const v = vendedoresDoComercial;
        if (!v) return null;
        return (
            <div className={clsx('rounded-xl border p-3 text-sm', v.difere ? 'border-amber-300 bg-amber-50 text-amber-900' : 'border-gray-200 bg-white text-gray-700')}>
                <p>{v.noPlano === null
                    ? `A conta pede ${formatNumber(v.pede)} vendedores. Você tem ${formatNumber(v.hoje)} e o "Vai contratar" do plano ainda está sem número.`
                    : `A conta pede ${formatNumber(v.pede)} vendedores. Você tem ${formatNumber(v.hoje)} e o plano está com ${formatNumber(v.noPlano)} para contratar.`}</p>
                {v.difere && (
                    <button type="button" onClick={() => updateHiringProjectionItem(v.id, 'newHires', String(v.contratar))} className="mt-1 text-brand-orange font-semibold hover:underline">
                        {`Usar: contratar ${formatNumber(v.contratar)}`}
                    </button>
                )}
            </div>
        );
    };
    
    // --- Hiring Tab Calculations ---
    const hiringTotals = useMemo(() => {
        const hiringProjection = planData.hiringProjection || [];
        const totalCurrent = hiringProjection.reduce((sum, item) => sum + (item.currentHeadcount || 0), 0);
        const totalNew = hiringProjection.reduce((sum, item) => sum + (item.newHires || 0), 0);
        const totalBudget = hiringProjection.reduce((sum, item) => {
            const headcount2026 = (item.currentHeadcount || 0) + (item.newHires || 0);
            return sum + (headcount2026 * (item.avgAnnualCost || 0));
        }, 0);
        // O que vai para o orçamento: só as novas, só os meses trabalhados (o mesmo que a folha soma).
        const totalNovasNoAno = hiringProjection.reduce((sum, item) => sum + custoDasNovasNoAno(item), 0);
        const custoMensal = custoContratacoesMensal(hiringProjection);
        const aMaisNaFolha = MONTHS.reduce((sum, m) => sum + (custoMensal[m] || 0), 0);
        return { totalCurrent, totalNew, totalBudget, totalNovasNoAno, aMaisNaFolha };
    }, [planData.hiringProjection]);

    // Produtividade: faturamento por pessoa hoje (ano base) e no plano (meta de receita ÷ equipe no fim do ano).
    const produtividade = useMemo(() => {
        const hoje = summary2025?.faturamentoPorPessoa ?? null;
        const metaDoAno = MONTHS.reduce((s, m) => s + (Number(goals2026?.financeiras?.metaReceita?.[m]) || 0), 0);
        const noPlano = metaDoAno > 0 ? porPessoa(metaDoAno, hiringTotals.totalCurrent + hiringTotals.totalNew) : null;
        const variacao = hoje && hoje > 0 && noPlano !== null ? (noPlano / hoje - 1) * 100 : null;
        return { hoje, noPlano, variacao };
    }, [summary2025?.faturamentoPorPessoa, goals2026?.financeiras?.metaReceita, hiringTotals]);

    // --- Driver-Based Planning Calculations ---
    const driverCalculations = useMemo(() => {
        const { meses, totais } = receitaDoMesAMes(driverBasedPlanning);
        return { monthlyResults: driverBasedPlanning ? meses : [], totals: totais };
    }, [driverBasedPlanning]);


    // --- AI HANDLERS ---
    const handleGenerateFunnelSuggestions = async () => {
        setIsLoading(prev => ({ ...prev, funnel: true }));
        await generateFunnelSuggestions();
        setIsLoading(prev => ({ ...prev, funnel: false }));
    };

    const handleGenerateChannelAnalysis = async () => {
        setIsLoading(prev => ({ ...prev, channel: true }));
        await generateChannelAnalysis();
        setIsLoading(prev => ({ ...prev, channel: false }));
    };

    /**
     * Pré-preenche os drivers com o que o ano base realmente foi.
     *
     * Antes, quando não havia conversão medida, a função chutava 5% e derivava
     * os leads desse chute (leads = novos clientes ÷ 0,05), entregando um
     * número 20× inventado com cara de "veio do ano base". Se o dado não existe, o
     * campo fica em branco — em branco a pessoa percebe e preenche; número
     * errado ela usa.
     */
    const handlePrefillDrivers = () => {
        const leadsMedidos = Object.values(planData.commercial?.funilComercial?.leadsGerados || {})
            .reduce<number>((a, v) => a + num(v), 0);
        const conversao = summary2025.temBaseConversao ? summary2025.taxaConversaoLeadCliente : null;
        const ticket = summary2025.ticketMedio || null;
        const clientesFim = summary2025.monthlySummary[11]?.receita && ticket
            ? summary2025.monthlySummary[11].receita / ticket
            : null;

        MONTHS.forEach(m => {
            if (leadsMedidos > 0) updateDriverBasedPlanning('leadsQualificados', m, paraGravar(leadsMedidos / 12, 0));
            if (conversao !== null) updateDriverBasedPlanning('taxaConversao', m, paraGravar(conversao, 2));
            if (ticket !== null) updateDriverBasedPlanning('ticketMedio', m, paraGravar(ticket, 2));
            if (clientesFim !== null) updateDriverBasedPlanning('clientesRecorrentes', m, paraGravar(clientesFim, 0));
            // O ano base é contado por clientes recorrentes × ticket: a receita dos clientes de hoje importada antes
            // sairia na frente e misturaria a projeção nova com os números do ano base. Limpa o mês que a tiver.
            if (informado(driverBasedPlanning?.receitaDaBase?.[m]) !== null) updateDriverBasedPlanning('receitaDaBase', m, '');
        });
    };

    // O que os Drivers recebem do Funil e da Demanda: a mesma conta no texto da aba e no botão de importar.
    const driversPropostos = driversDoFunilEDemanda({
        leadsDoAno: demandTotals.totalLeads,
        taxas: [salesFunnel?.conversionRateLeadToMql, salesFunnel?.conversionRateMqlToSql, salesFunnel?.conversionRateSqlToSale],
        conversaoDoAnoBase: summary2025.temBaseConversao ? summary2025.taxaConversaoLeadCliente : null,
        ticketDoFunil: funnelCalculations.avgTicket,
        ticketDoAnoBase: summary2025.ticketMedio,
        receitaDoAnoBase: summary2025.receitaTotal,
    });

    // Receita de quem já é cliente: o que a ponte da meta (Fechar a meta) entrega sem os clientes novos.
    const receitaDeHojeProposta = receitaDosClientesDeHojeProposta(
        ponteDaMeta(entradaDaPonte({ planData, goals2026 })), planData.financialSheet?.receitaBruta?.values2025,
    );
    // O que o clique em "Importar" vai gravar, já arredondado como será gravado: o total anunciado é o que a tabela mostra depois.
    const propostaDaImportacao = (() => {
        const iguais = (v: number | null, casas: number) => v === null ? undefined
            : MONTHS.reduce((acc, m) => ({ ...acc, [m]: Number(paraGravar(v, casas)) }), {} as MonthlyData);
        const drivers = {
            leadsQualificados: iguais(driversPropostos.leadsQualificados, 0) ?? driverBasedPlanning?.leadsQualificados,
            taxaConversao: iguais(driversPropostos.taxaConversao, 2) ?? driverBasedPlanning?.taxaConversao,
            ticketMedio: iguais(driversPropostos.ticketMedio, 2) ?? driverBasedPlanning?.ticketMedio,
            clientesRecorrentes: driverBasedPlanning?.clientesRecorrentes,
            receitaDaBase: receitaDeHojeProposta ?? driverBasedPlanning?.receitaDaBase,
        };
        return receitaDoMesAMes(drivers).totais;
    })();

    const handleImportFromFunnel = () => {
        const proposta = driversPropostos;

        MONTHS.forEach(m => {
            if (receitaDeHojeProposta) updateDriverBasedPlanning('receitaDaBase', m, paraGravar(num(receitaDeHojeProposta[m]), 2));
            if (proposta.leadsQualificados !== null) updateDriverBasedPlanning('leadsQualificados', m, paraGravar(proposta.leadsQualificados, 0));
            if (proposta.taxaConversao !== null) updateDriverBasedPlanning('taxaConversao', m, paraGravar(proposta.taxaConversao, 2));
            if (proposta.ticketMedio !== null) updateDriverBasedPlanning('ticketMedio', m, paraGravar(proposta.ticketMedio, 2));

            const currentRecurrent = driverBasedPlanning?.clientesRecorrentes[m];
            // Com a receita dos clientes de hoje gravada, os clientes recorrentes não entram na conta: não há o que propor.
            if (!receitaDeHojeProposta && proposta.clientesRecorrentes !== null && (currentRecurrent === undefined || currentRecurrent === null || Number(currentRecurrent) === 0)) {
                 updateDriverBasedPlanning('clientesRecorrentes', m, paraGravar(proposta.clientesRecorrentes, 0));
            }
        });
        setFaltasDaImportacao(proposta.faltas);
    };

    // --- RENDER FUNCTIONS FOR TABS ---
    const renderDemandPlanningTab = () => {
        const channels = demandPlanning?.channels || [];
        const COLORS = ['#EE7533', '#213242', '#28A745', '#FFC107', '#6f42c1', '#dc3545'];
        const chartData = channels.map(ch => ({ name: ch.name, value: ch.expectedRevenue || 0}));
        
        return (
            <div className="space-y-6 mt-6">
                <div data-guia="com-canais" className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 hover:shadow-md transition-shadow duration-300">
                     <h3 className="text-lg font-bold text-gray-900 border-b pb-2 mb-4">De onde vêm os clientes: cada canal</h3>
                     <div className="overflow-x-auto">
                        <table className="min-w-full divide-y divide-gray-200 text-sm">
                            <thead className="bg-gray-100">
                                <tr>
                                    <th className="px-4 py-2 text-left font-medium text-gray-600 w-1/4">Canal</th>
                                    <th className="px-4 py-2 text-right font-medium text-gray-600">Orçamento (R$)</th>
                                    <th className="px-4 py-2 text-right font-medium text-gray-600">Leads no ano</th>
                                    <th className="px-4 py-2 text-right font-medium text-gray-600">Receita esperada (R$)</th>
                                    <th className="px-4 py-2 text-right font-medium text-gray-600">Custo por lead (R$)</th>
                                    <th className="px-4 py-2 text-right font-medium text-gray-600">ROI</th>
                                    <th></th>
                                </tr>
                            </thead>
                            <tbody className="bg-white divide-y divide-gray-200">
                                {channels.map(ch => {
                                    const cpl = (ch.leads || 0) > 0 ? (ch.budget || 0) / ch.leads! : 0;
                                    const roi = (ch.budget || 0) > 0 ? ((ch.expectedRevenue || 0) - ch.budget!) / ch.budget! : 0;
                                    return (
                                        <tr key={ch.id}>
                                            <td><input type="text" value={ch.name} onChange={e => updateDemandChannel(ch.id, 'name', e.target.value)} className="w-full p-2 bg-transparent border-0 focus:ring-1 focus:ring-brand-orange rounded-md"/></td>
                                            <td><CurrencyInput value={ch.budget ?? null} onChange={(v) => updateDemandChannel(ch.id, 'budget', v)} className="w-full p-2 text-right border-0 focus:ring-1 focus:ring-brand-orange rounded-md"/></td>
                                            <td><CurrencyInput value={ch.leads ?? null} onChange={(v) => updateDemandChannel(ch.id, 'leads', v)} className="w-full p-2 text-right border-0 focus:ring-1 focus:ring-brand-orange rounded-md"/></td>
                                            <td><CurrencyInput value={ch.expectedRevenue ?? null} onChange={(v) => updateDemandChannel(ch.id, 'expectedRevenue', v)} className="w-full p-2 text-right border-0 focus:ring-1 focus:ring-brand-orange rounded-md"/></td>
                                            <td className="px-4 py-2 text-right text-gray-600 font-semibold">{formatCurrency(cpl)}</td>
                                            <td className="px-4 py-2 text-right text-gray-600 font-semibold">{formatNumber(roi)}x</td>
                                            <td className="text-center"><button onClick={() => removeDemandChannel(ch.id)} className="text-red-400 hover:text-red-600">&times;</button></td>
                                        </tr>
                                    )
                                })}
                            </tbody>
                             <tfoot className="bg-gray-100 font-bold">
                                <tr>
                                    <td className="px-4 py-2 text-left">Total</td>
                                    <td className="px-4 py-2 text-right">{formatCurrency(demandTotals.totalBudget)}</td>
                                    <td className="px-4 py-2 text-right">{formatNumber(demandTotals.totalLeads)}</td>
                                    <td className="px-4 py-2 text-right">{formatCurrency(demandTotals.totalRevenue)}</td>
                                    <td className="px-4 py-2 text-right">{formatCurrency(demandTotals.avgCpl)}</td>
                                    <td className="px-4 py-2 text-right">{formatNumber(demandTotals.totalRoi)}x</td>
                                    <td></td>
                                </tr>
                             </tfoot>
                        </table>
                     </div>
                     <p className="mt-3 text-sm text-gray-600">Coloque aqui só a receita de clientes novos. Quem já é cliente entra pela receita de {anoBase}, menos os clientes perdidos. Sua empresa não prospecta? Deixe os canais vazios: a receita vem da base de clientes, do preço e do mercado, e a conta de vendedores fica sem número (você digita as contratações na aba 3).</p>
                     <button data-guia="com-adicionar-canal" onClick={addDemandChannel} className="mt-2 text-brand-orange font-semibold hover:text-orange-700 text-sm">+ Adicionar canal</button>
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                     <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 hover:shadow-md transition-shadow duration-300">
                        <h3 className="text-lg font-bold text-brand-blue mb-4">Receita por canal</h3>
                        <div style={{width: '100%', height: 250}}>
                            <ResponsiveContainer>
                                <PieChart>
                                    <Pie data={chartData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={100} fill="#8884d8" label={({ name, value }: { name?: string; value?: number }) => `${name ?? ''}: ${formatCurrency(value ?? 0, true)}`}>
                                        {chartData.map((entry, index) => <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />)}
                                    </Pie>
                                    <Tooltip formatter={(value: number) => formatCurrency(value)} />
                                    <Legend />
                                </PieChart>
                            </ResponsiveContainer>
                        </div>
                     </div>
                     <div data-guia="com-ia-canais" className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 space-y-4">
                        <div className="flex justify-between items-center">
                            <h3 className="text-lg font-bold text-brand-blue">Análise dos canais com IA</h3>
                            <button onClick={handleGenerateChannelAnalysis} disabled={isLoading.channel} className="flex items-center px-3 py-2 text-xs font-semibold text-white bg-brand-orange rounded-xl hover:bg-orange-700 shadow-md shadow-orange-200 btn-glow transition-colors shadow-sm disabled:bg-gray-400">
                                {isLoading.channel ? 'Analisando...' : 'Gerar análise'}
                            </button>
                        </div>
                        <div className="text-sm text-gray-700 whitespace-pre-wrap bg-gray-50 p-4 rounded-md min-h-[220px]">
                            {demandPlanning?.analysis || "A IA vai analisar seus canais, o custo por lead e o retorno de cada um, e sugerir como dividir a verba."}
                        </div>
                    </div>
                </div>
            </div>
        );
    }
    
    const renderFunnelTab = () => {
        if (!salesFunnel) return <div className="p-4 text-center text-gray-500">Carregando dados do funil...</div>;
        return (
            <>
            <div data-guia="com-metas-x-funil" className="mt-6">
                {/* Conversão e ticket se digitam aqui e na Demanda; as metas só conferem se o funil chega lá. */}
                <MetasXFunil onde="funil" onIrPara={onIrPara} />
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mt-6">
                <div className="space-y-6">
                    <div data-guia="com-taxas" className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 space-y-4">
                         <h3 className="text-lg font-bold text-brand-blue">Taxas do funil</h3>
                         <InputField label="Conversão de lead em MQL (%)" value={salesFunnel.conversionRateLeadToMql} onChange={e => updateCommercialPlanning('salesFunnel', 'conversionRateLeadToMql', e.target.value)} hint="MQL: lead que o marketing considera pronto para conversar" suffix="%" />
                         <InputField label="Conversão de MQL em SQL (%)" value={salesFunnel.conversionRateMqlToSql} onChange={e => updateCommercialPlanning('salesFunnel', 'conversionRateMqlToSql', e.target.value)} hint="SQL: lead que o vendedor aceita atender" suffix="%" />
                         <InputField label="Conversão de SQL em venda (%)" value={salesFunnel.conversionRateSqlToSale} onChange={e => updateCommercialPlanning('salesFunnel', 'conversionRateSqlToSale', e.target.value)} hint="Taxa de fechamento" suffix="%" />
                         <InputField label="Atividades por dia de um vendedor (prospecções + atendimentos)" value={salesFunnel.activitiesPerRep} onChange={e => updateCommercialPlanning('salesFunnel', 'activitiesPerRep', e.target.value)} hint="Some os leads que ele contata (prospecção) e os SQLs que ele atende num dia." guia="com-atividades" />
                         {/* Um dado, um lugar: os dias úteis se mudam no Calendário. O funil guarda uma cópia, trocada só
                             no clique, para um plano existente não mudar sozinho os vendedores (e a folha do Comercial). */}
                         <div data-guia="com-dias-uteis">
                            <p className="block text-sm font-medium text-gray-700">{`Dias úteis em ${anoPlano}`}</p>
                            <p className="mt-1 text-sm text-gray-800">
                                {diasDoFunilGravados === null ? 'Falta informar: o funil ainda não tem dias úteis.' : `O funil usa ${diasDoFunilGravados} dias úteis`}
                                {diasDoCalendario > 0 && `; o Calendário tem ${diasDoCalendario}.`}
                            </p>
                            <div className="mt-1 flex flex-wrap gap-3 text-xs">
                                {diasDoCalendario > 0 && diasDoFunilGravados !== diasDoCalendario && (
                                    <button type="button" onClick={() => updateCommercialPlanning('salesFunnel', 'workingDays', String(diasDoCalendario))} className="text-brand-orange font-semibold hover:underline">{`Usar os ${diasDoCalendario} do Calendário`}</button>
                                )}
                                {onIrPara && <button type="button" onClick={() => onIrPara('calendario-economia')} className="text-brand-orange font-semibold hover:underline">Mudar no Calendário</button>}
                            </div>
                         </div>
                         <InputField label="Tempo até um vendedor novo render 100% (meses)" value={salesFunnel.rampUpTime} onChange={e => updateCommercialPlanning('salesFunnel', 'rampUpTime', e.target.value)} hint="Tempo para um novo vendedor ser 100% produtivo." suffix="meses" guia="com-rampa" />
                    </div>
                     <div data-guia="com-ia-funil" className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 space-y-4">
                         <div className="flex justify-between items-center">
                            <h3 className="text-lg font-bold text-brand-blue">Melhorar o funil com IA</h3>
                            <button onClick={handleGenerateFunnelSuggestions} disabled={isLoading.funnel} className="flex items-center px-3 py-2 text-xs font-semibold text-white bg-brand-orange rounded-xl hover:bg-orange-700 shadow-md shadow-orange-200 btn-glow transition-colors shadow-sm disabled:bg-gray-400">
                                 {isLoading.funnel ? 'Gerando...' : 'Gerar sugestões'}
                             </button>
                         </div>
                         <div className="text-sm text-gray-700 whitespace-pre-wrap bg-gray-50 p-4 rounded-md min-h-[150px]">
                            {planData.commercialPlanning?.funnelSuggestions || "Clique no botão para a IA, como especialista em crescimento, analisar seu funil e sugerir melhorias."}
                         </div>
                     </div>
                </div>
                <div className="space-y-6">
                    <div data-guia="com-funil-pede" className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 space-y-4">
                        <h3 className="text-lg font-bold text-brand-blue">O que o funil pede</h3>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <InfoBox label="Leads no ano" value={formatNumber(funnelCalculations.totalLeadsGoal)} hint="Vem dos canais (aba 1)" />
                            <InfoBox label="Receita esperada no ano" value={formatCurrency(funnelCalculations.totalRevenueGoal)} hint="Vem dos canais (aba 1)" />
                            <InfoBox label="MQLs necessários" value={formatNumber(funnelCalculations.mqlsNeeded)} hint="Leads prontos para conversar" />
                            <InfoBox label="SQLs necessários" value={formatNumber(funnelCalculations.sqlsNeeded)} hint="Leads que o vendedor atende" />
                            <InfoBox label="Vendas necessárias" value={formatNumber(funnelCalculations.salesNeeded)} hint="Total no ano" />
                            <InfoBox label="Ticket médio por venda" value={formatCurrency(funnelCalculations.avgTicket)} hint="Receita ÷ vendas" />
                        </div>
                    </div>
                     <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 space-y-4">
                        <h3 className="text-lg font-bold text-brand-blue">O que o time faz por dia</h3>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                             <InfoBox label="Leads por dia" value={formatNumber(funnelCalculations.dailyActivitiesNeeded)} hint="Para alimentar o funil" />
                             <InfoBox label="Atividades de venda por dia" value={funnelCalculations.contaDosVendedores === null || diasDoFunilGravados === null ? 'Falta informar' : formatNumber(funnelCalculations.contaDosVendedores.atividadesNoAno / diasDoFunilGravados)} hint="Prospecções + atendimentos do time" />
                        </div>
                    </div>
                    <div data-guia="com-vendedores" className="bg-brand-blue text-white p-6 rounded-2xl shadow-sm border">
                        <h3 className="text-lg font-bold">Vendedores necessários</h3>
                        {funnelCalculations.repsNeeded === null ? (
                            <p className="text-lg font-semibold my-2 text-center">{`Falta informar ${funnelCalculations.faltaDaConta ?? 'os leads dos canais, as atividades por dia de um vendedor e os dias úteis'}`}</p>
                        ) : (
                            <p className="text-5xl font-extrabold my-2 text-center">{formatNumber(Math.ceil(funnelCalculations.repsNeeded))}</p>
                        )}
                         <p className="text-sm text-center opacity-80">(leads + SQLs do ano) ÷ (atividades por dia de um vendedor × dias úteis).</p>
                    </div>
                    {avisoDosVendedores()}
                </div>
            </div>
            </>
        );
    }

    const renderHiringTab = () => {
        const CAMPO_DA_TABELA = 'w-32 p-2 text-right border-none bg-transparent focus:ring-2 focus:ring-brand-orange focus:ring-inset rounded-md';
        const TH_DIREITA = 'px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider';
        const custoMensalReferencia = (summary2025.custoColaboradorAno || 0) / 12;
        // Pessoas no fim do ano base, da Coleta › Pessoas; sem dado lá, a linha não aparece.
        const pessoasNaColeta = num(summary2025.headcountFinal) > 0 ? num(summary2025.headcountFinal) : null;
        const variacao = produtividade.variacao;
        return (
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 mt-6">
            <h2 className="text-lg font-bold text-gray-900 border-b pb-2 mb-4">Contratações de {anoPlano}</h2>

            <div data-guia="com-contratacoes-resumo" className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-3">
                {[
                    { rotulo: 'Pessoas hoje', valor: formatNumber(hiringTotals.totalCurrent) },
                    { rotulo: `Vai contratar em ${anoPlano}`, valor: formatNumber(hiringTotals.totalNew) },
                    { rotulo: `Equipe no fim de ${anoPlano}`, valor: formatNumber(hiringTotals.totalCurrent + hiringTotals.totalNew) },
                    { rotulo: `Quanto entra a mais na folha em ${anoPlano}`, valor: formatCurrency(hiringTotals.aMaisNaFolha) },
                ].map(({ rotulo, valor }) => (
                    <div key={rotulo} className="rounded-xl border border-gray-200 bg-gray-50 p-3">
                        <p className="text-xs font-medium text-gray-500">{rotulo}</p>
                        <p className="text-xl font-extrabold text-gray-900 mt-1">{valor}</p>
                    </div>
                ))}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
                <div className="rounded-xl border border-gray-200 bg-white p-3">
                    <p className="text-xs font-medium text-gray-500">Faturamento por pessoa hoje</p>
                    {produtividade.hoje === null ? (
                        <p className="text-sm text-amber-700 mt-1">Não informado: informe a equipe em Coleta › Pessoas</p>
                    ) : (
                        <>
                            <p className="text-xl font-extrabold text-gray-900 mt-1">{formatCurrency(produtividade.hoje)}</p>
                            <p className="text-xs text-gray-500">{`${formatCurrency(produtividade.hoje / 12)} por mês, em ${anoBase}`}</p>
                        </>
                    )}
                </div>
                <div className="rounded-xl border border-gray-200 bg-white p-3">
                    <p className="text-xs font-medium text-gray-500">Faturamento por pessoa no plano</p>
                    {produtividade.noPlano === null ? (
                        <p className="text-sm text-amber-700 mt-1">Não informado: defina a meta de receita e a equipe</p>
                    ) : (
                        <>
                            <p className="text-xl font-extrabold text-gray-900 mt-1">{formatCurrency(produtividade.noPlano)}</p>
                            <p className="text-xs text-gray-500">
                                {`meta de receita de ${anoPlano} ÷ equipe no fim do ano`}
                                {variacao !== null && (
                                    <span className={clsx('ml-1 font-semibold', variacao >= 0 ? 'text-green-700' : 'text-red-700')}>
                                        {`${variacao >= 0 ? '+' : ''}${formatPercentage(variacao)} em relação a hoje`}
                                    </span>
                                )}
                            </p>
                        </>
                    )}
                </div>
            </div>

            {pessoasNaColeta !== null && (
                <div className="mb-4 rounded-xl border border-gray-200 bg-white p-3 text-sm text-gray-700 space-y-1">
                    <p>{`Na Coleta › Pessoas estão ${formatNumber(pessoasNaColeta)} pessoas (vem da Coleta). A coluna "Pessoas hoje" continua editável por setor.`}</p>
                    {pessoasNaColeta !== hiringTotals.totalCurrent && (
                        <p className="font-medium text-amber-800">{`Aqui os setores somam ${formatNumber(hiringTotals.totalCurrent)}; na Coleta estão ${formatNumber(pessoasNaColeta)}: qual vale?`}</p>
                    )}
                    {onIrPara && <button type="button" onClick={() => onIrPara('data-collection', 'people')} className="text-brand-orange font-semibold hover:underline">Abrir Coleta › Pessoas</button>}
                </div>
            )}

            <div className="mb-4 p-4 bg-blue-50 border-l-4 border-blue-400 text-blue-800 text-sm rounded-r-lg space-y-1">
                <p>Digite o custo de uma pessoa por mês: salário + encargos + benefícios.</p>
                <p>{`O sistema soma na folha só as novas contratações, a partir do mês de entrada; quem já trabalha entra pela folha de ${anoBase} corrigida.`}</p>
                <p className="font-medium text-blue-900">{`Em ${anoBase}, cada pessoa custou em média ${formatCurrency(custoMensalReferencia)} por mês (${formatCurrency(summary2025.custoColaboradorAno || 0)} por ano).`}</p>
                {summary2025.divergenciaDaFolha && (
                    <p className="font-medium text-amber-800">{`A folha em Pessoas (${formatCurrency(summary2025.divergenciaDaFolha.pessoas)}) não bate com a do financeiro (${formatCurrency(summary2025.divergenciaDaFolha.financeiro)}).`}</p>
                )}
            </div>

            {vendedoresDoComercial && <div className="mb-4">{avisoDosVendedores()}</div>}

            <div data-guia="com-tabela-contratacoes" className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                     <thead className="bg-gray-100">
                        <tr>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Setor</th>
                            <th className={TH_DIREITA}>Pessoas hoje</th>
                            <th className={TH_DIREITA}>Vai contratar</th>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Mês de entrada</th>
                            <th className={clsx(TH_DIREITA, 'font-bold text-gray-700')}>Custo por pessoa por mês (R$)</th>
                            <th className={TH_DIREITA}>Custo por pessoa por ano (R$)</th>
                            <th className={clsx(TH_DIREITA, 'font-bold text-gray-700')}>{`Custo das novas em ${anoPlano}`}</th>
                            <th className={TH_DIREITA}>Equipe no fim do ano</th>
                            <th className={TH_DIREITA}>Custo da equipe inteira em um ano cheio (referência)</th>
                            <th className="px-2 py-3"></th>
                        </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                        {(planData.hiringProjection || []).map(item => {
                            const equipeNoFim = (item.currentHeadcount || 0) + (item.newHires || 0);
                            const equipeInteiraNoAno = equipeNoFim * (item.avgAnnualCost || 0);
                            return (
                                <tr key={item.id} className="hover:bg-gray-50">
                                    <td className="px-4 py-2"><input type="text" aria-label="Setor" value={item.department} onChange={(e) => updateHiringProjectionItem(item.id, 'department', e.target.value)} className="w-full bg-transparent border-b border-transparent focus:border-brand-orange focus:outline-none" /></td>
                                    <td className="px-4 py-2"><CurrencyInput aria-label="Pessoas hoje" value={item.currentHeadcount ?? null} onChange={(v) => updateHiringProjectionItem(item.id, 'currentHeadcount', v)} className="w-28 p-2 text-right border-none bg-transparent focus:ring-2 focus:ring-brand-orange focus:ring-inset rounded-md" /></td>
                                    <td className="px-4 py-2"><CurrencyInput aria-label="Vai contratar" value={item.newHires ?? null} onChange={(v) => updateHiringProjectionItem(item.id, 'newHires', v)} className="w-28 p-2 text-right border-none bg-transparent focus:ring-2 focus:ring-brand-orange focus:ring-inset rounded-md" /></td>
                                    <td className="px-4 py-2">
                                        {/* Item antigo sem mesEntrada vale janeiro, como no cálculo da folha. */}
                                        <select aria-label="Mês de entrada" value={item.mesEntrada ?? 'jan'} onChange={(e) => updateHiringProjectionItem(item.id, 'mesEntrada', e.target.value)} className="p-2 bg-transparent border-none focus:ring-2 focus:ring-brand-orange focus:ring-inset rounded-md">
                                            {MONTHS.map(m => <option key={m} value={m}>{MONTH_LABELS[m].substring(0, 3)}</option>)}
                                        </select>
                                    </td>
                                    {/* Mensal e anual são o mesmo dado (avgAnnualCost = mensal × 12): mudar um muda o outro. */}
                                    <td className="px-4 py-2"><CurrencyInput aria-label="Custo por pessoa por mês (R$)" value={custoMensalPorPessoa(item.avgAnnualCost)} onChange={(v) => {
                                        // O campo entrega o mensal arredondado em centavos mesmo sem digitação: sem mudança real,
                                        // não regrava (senão 100.000 viraria 99.999,96).
                                        const atual = custoMensalPorPessoa(item.avgAnnualCost);
                                        const digitado = parseFloat(v);
                                        if (atual === null ? v === '' : Number.isFinite(digitado) && Math.abs(digitado - atual) < 0.005) return;
                                        updateHiringProjectionItem(item.id, 'avgAnnualCost', anualDoMensal(v));
                                    }} className={clsx(CAMPO_DA_TABELA, 'font-semibold')} /></td>
                                    <td className="px-4 py-2"><CurrencyInput aria-label="Custo por pessoa por ano (R$)" value={item.avgAnnualCost ?? null} onChange={(v) => updateHiringProjectionItem(item.id, 'avgAnnualCost', v)} className={CAMPO_DA_TABELA} /></td>
                                    <td className="px-4 py-2 text-right font-bold text-gray-900">{formatCurrency(custoDasNovasNoAno(item))}</td>
                                    <td className="px-4 py-2 text-right font-semibold text-gray-700">{formatNumber(equipeNoFim)}</td>
                                    <td className="px-4 py-2 text-right text-gray-500">{formatCurrency(equipeInteiraNoAno)}</td>
                                    <td className="px-2 py-2 text-center"><button aria-label="Remover setor" onClick={() => removeHiringProjectionItem(item.id)} className="text-red-400 hover:text-red-600 font-bold text-lg">&times;</button></td>
                                </tr>
                            );
                        })}
                    </tbody>
                    <tfoot className="bg-gray-100">
                        <tr className="font-bold text-sm text-gray-800">
                            <td className="px-4 py-3">Total</td>
                            <td className="px-4 py-3 text-right">{formatNumber(hiringTotals.totalCurrent)}</td>
                            <td className="px-4 py-3 text-right">{formatNumber(hiringTotals.totalNew)}</td>
                            <td className="px-4 py-3"></td>
                            <td className="px-4 py-3"></td>
                            <td className="px-4 py-3"></td>
                            <td className="px-4 py-3 text-right">{formatCurrency(hiringTotals.totalNovasNoAno)}</td>
                            <td className="px-4 py-3 text-right">{formatNumber(hiringTotals.totalCurrent + hiringTotals.totalNew)}</td>
                            <td className="px-4 py-3 text-right">{formatCurrency(hiringTotals.totalBudget)}</td>
                            <td></td>
                        </tr>
                    </tfoot>
                </table>
            </div>
            <p className="mt-2 text-xs text-gray-500">O custo das novas contratações entra na folha a partir deste mês</p>
            <p className="mt-1 text-xs font-semibold text-gray-700">{`"Custo das novas em ${anoPlano}" conta só os meses trabalhados. É este número que vai para o orçamento.`}</p>
            <p className="mt-1 text-xs text-gray-500">Custo da equipe inteira, para referência. No orçamento entra só a parte das novas contratações.</p>
             <div className="mt-4"><button onClick={addHiringProjectionItem} className="text-brand-orange font-semibold hover:text-orange-700">+ Adicionar setor</button></div>
        </div>
        );
    };
    
    const renderDriverBasedPlanningTab = () => {
        const metaReceita = goals2026.financeiras?.metaReceita || {};
        const totalMetaReceita = sumMonthlyData(metaReceita);
        const diff = totalMetaReceita - driverCalculations.totals.receitaTotal;
        const diffPercent = totalMetaReceita > 0 ? (diff / totalMetaReceita) * 100 : 0;
        
        const currentLeads = driverCalculations.totals.leadsQualificados;
        const currentTicket = driverCalculations.totals.ticketMedio;
        const currentConversion = driverCalculations.totals.taxaConversao / 100;
        const currentRecurrentClients = driverCalculations.totals.clientesRecorrentes;
        
        // Plano antigo (sem a receita dos clientes de hoje): a conta de sempre. Conta nova: a receita informada.
        const recurrentRevenue = driverCalculations.totals.pelaReceita
            ? driverCalculations.totals.receitaDosClientesDeHoje
            : currentRecurrentClients * currentTicket;
        const requiredTotalNewRevenue = totalMetaReceita - recurrentRevenue;
        
        let requiredLeads = 0;
        let requiredConversion = 0;
        
        if (currentTicket > 0 && currentConversion > 0) {
             requiredLeads = requiredTotalNewRevenue / (currentTicket * currentConversion);
        }
        
        if (currentTicket > 0 && currentLeads > 0) {
            requiredConversion = (requiredTotalNewRevenue / (currentTicket * currentLeads)) * 100;
        }

        const isGap = diff > 0;

        return (
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 mt-6 space-y-4">
                <div className="flex flex-wrap gap-4 justify-between items-center">
                    <h2 className="text-lg font-bold text-gray-900">Mês a mês: a receita de {anoPlano} por leads, conversão e ticket</h2>
                    <div className="flex gap-2">
                        <button data-guia="com-importar" onClick={handleImportFromFunnel} className="text-sm text-brand-orange bg-orange-50 px-3 py-1 rounded hover:bg-orange-100 border border-orange-200 font-medium">
                            Importar do Funil e da Demanda
                        </button>
                        <button data-guia="com-carregar" onClick={handlePrefillDrivers} className="text-sm text-gray-600 bg-gray-50 px-3 py-1 rounded hover:bg-gray-100 border border-gray-200">
                            Carregar o que foi {anoBase}
                        </button>
                    </div>
                </div>

                <p className="text-sm text-gray-700">
                    {driversPropostos.taxaConversao === null ? 'A conversão vem do Funil (falta informar as três taxas)'
                        : driversPropostos.origemConversao === 'anoBase' ? `A conversão de ${formatPercentage(driversPropostos.taxaConversao, 2)} veio do ano base (o Funil está sem as taxas)`
                        : `A conversão de ${formatPercentage(driversPropostos.taxaConversao, 2)} vem do Funil`}
                    {'; '}
                    {driversPropostos.ticketMedio === null ? 'o ticket vem da Demanda (falta informar a receita esperada dos canais)'
                        : driversPropostos.origemTicket === 'anoBase' ? `o ticket de ${formatCurrency(driversPropostos.ticketMedio)} veio do ano base (a Demanda está sem receita esperada)`
                        : `o ticket de ${formatCurrency(driversPropostos.ticketMedio)} vem da Demanda`}
                    {'. Clique em "Importar do Funil" para preencher os meses; ajustar mês a mês é opcional.'}
                </p>

                <div data-testid="proposta-do-mes-a-mes" className="rounded-xl border border-gray-200 bg-gray-50 p-3 text-sm text-gray-700">
                    <p className="font-semibold text-gray-900">O que "Importar do Funil e da Demanda" vai gravar nos 12 meses</p>
                    <ul className="mt-1 list-disc space-y-1 pl-5">
                        {receitaDeHojeProposta
                            ? <li>Receita dos clientes de hoje: {formatCurrency(sumMonthlyData(receitaDeHojeProposta))} no ano (ano base + mercado + preço − clientes perdidos + produtividade, a mesma conta de Fechar a meta), repartida como no ano base.</li>
                            : <li>Receita dos clientes de hoje: nada (falta a receita do ano base). Vale a conta antiga, por clientes recorrentes.</li>}
                        <li>
                            Clientes novos: {driversPropostos.leadsQualificados === null ? 'leads sem número' : `${formatNumber(Number(paraGravar(driversPropostos.leadsQualificados, 0)))} leads por mês`}
                            {driversPropostos.taxaConversao !== null && `, conversão de ${formatPercentage(driversPropostos.taxaConversao, 2)}`}
                            {driversPropostos.ticketMedio !== null && `, ticket de ${formatCurrency(driversPropostos.ticketMedio)}`}.
                        </li>
                        <li>Receita projetada depois de importar: <strong>{formatCurrency(propostaDaImportacao.receitaTotal)}</strong>. Nada muda até você clicar.</li>
                    </ul>
                </div>

                {faltasDaImportacao.length > 0 && (
                    <p className="p-3 bg-amber-50 border border-amber-200 text-amber-800 rounded-xl text-sm">{`Falta informar: ${faltasDaImportacao.join('; ')}. Esses campos não foram preenchidos.`}</p>
                )}

                <div className="p-4 bg-blue-50 border border-blue-200 text-blue-800 rounded-2xl">
                    <p className="font-bold">Como funciona?</p>
                    <p className="text-sm mt-1">
                        Aqui a sua <strong>meta</strong> fica ao lado do que os <strong>números do mês a mês</strong> entregam. Se faltar, mude os números abaixo para achar o caminho (mais leads? conversão melhor?).
                    </p>
                </div>

                <div data-guia="com-tabela-mes-a-mes" className="overflow-x-auto rounded-lg border">
                     <table className="min-w-full text-sm">
                        <thead className="bg-brand-blue text-white">
                            <tr>
                                <th className="p-3 text-left font-semibold sticky left-0 bg-brand-blue z-10 w-[200px]">Item</th>
                                {MONTHS.map(m => <th key={m} className="p-2 text-center font-medium">{MONTH_LABELS[m].substring(0,3)}</th>)}
                                <th className="p-3 text-right font-semibold sticky right-0 bg-brand-blue z-10 w-[120px]">Total ou média</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-200">
                            {(['receitaDaBase', 'leadsQualificados', 'taxaConversao', 'clientesRecorrentes', 'ticketMedio'] as const).map(key => {
                                const isPercent = key === 'taxaConversao';
                                const isCurrency = key === 'ticketMedio' || key === 'receitaDaBase';
                                const totalVal = driverCalculations.totals[key];
                                const formatFn = isCurrency ? formatCurrency : (isPercent ? formatPercentage : formatNumber);
                                const labelMap = {
                                    receitaDaBase: 'Receita dos clientes de hoje (R$)',
                                    leadsQualificados: 'Leads qualificados',
                                    taxaConversao: 'Taxa de conversão (%)',
                                    clientesRecorrentes: 'Clientes recorrentes',
                                    ticketMedio: 'Ticket médio (R$)',
                                };
                                return (
                                    <tr key={key}>
                                        <td className="p-3 font-medium sticky left-0 bg-white z-10">{labelMap[key]}</td>
                                        {MONTHS.map(m => (
                                            <td key={m} className="p-0 text-right">
                                                <CurrencyInput
                                                    aria-label={`${labelMap[key]}: ${MONTH_LABELS[m]}`}
                                                    value={driverBasedPlanning?.[key]?.[m] ?? null}
                                                    onChange={(v) => updateDriverBasedPlanning(key, m, v)}
                                                    className="w-24 p-2 text-right border-none bg-transparent focus:ring-2 focus:ring-brand-orange focus:ring-inset"
                                                    placeholder="0"
                                                />
                                            </td>
                                        ))}
                                        <td className="p-3 text-right font-bold sticky right-0 bg-white z-10">{formatFn(totalVal)}</td>
                                    </tr>
                                )
                            })}
                             <tr className="bg-gray-50 font-semibold">
                                <td className="p-3 sticky left-0 bg-gray-50 z-10">(=) Clientes novos</td>
                                {driverCalculations.monthlyResults.map((r, i) => <td key={i} className="p-2 text-right">{formatNumber(r.novosClientes)}</td>)}
                                <td className="p-3 text-right font-bold sticky right-0 bg-gray-50 z-10">{formatNumber(driverCalculations.totals.novosClientes)}</td>
                            </tr>
                            <tr className="bg-gray-100 font-bold text-gray-900">
                                <td className="p-3 sticky left-0 bg-gray-50 z-10">(=) Receita projetada (R$)</td>
                                {driverCalculations.monthlyResults.map((r, i) => <td key={i} className="p-2 text-right">{formatCurrency(r.receitaTotal)}</td>)}
                                <td className="p-3 text-right sticky right-0 bg-gray-50 z-10">{formatCurrency(driverCalculations.totals.receitaTotal)}</td>
                            </tr>
                        </tbody>
                     </table>
                </div>

                <p className="text-sm text-gray-700">
                    <strong>Como a receita do mês é calculada:</strong> receita dos clientes de hoje + clientes novos (leads × conversão) × ticket.
                    {' '}Nos meses em que a receita dos clientes de hoje está vazia, vale a conta antiga: (clientes recorrentes + clientes novos) × ticket.
                    {driverCalculations.totals.pelaReceita && ' Nos meses com a receita dos clientes de hoje preenchida, os clientes recorrentes não entram na conta.'}
                </p>

                <div data-guia="com-meta-x-mes-a-mes" className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <InfoBox label="Meta de receita" value={formatCurrency(totalMetaReceita)} hint="Definida em Metas." />
                    <div className={clsx("p-4 rounded-lg text-center border", diff > 0 ? "bg-red-50 border-red-200" : "bg-green-50 border-green-200")}>
                        <p className="text-sm font-medium">{diff > 0 ? "Falta para a meta" : "Acima da meta"}</p>
                        <p className={clsx("text-2xl font-bold my-1", diff > 0 ? "text-red-700" : "text-green-700")}>{formatCurrency(Math.abs(diff))}</p>
                        <p className="text-xs">{formatPercentage(Math.abs(diffPercent))} da meta</p>
                    </div>
                </div>
                
                <div className={clsx("mt-4 p-4 border rounded-lg", isGap ? "bg-orange-50 border-orange-200" : "bg-green-50 border-green-200")}>
                    <h4 className={clsx("font-bold mb-2", isGap ? "text-orange-800" : "text-green-800")}>
                        {isGap ? 'Como fechar o que falta' : 'O que bastaria para a meta exata'}
                    </h4>
                    <p className="text-sm text-gray-700 mb-3">
                        {isGap
                            ? `Para fechar os ${formatCurrency(diff)} que faltam, ajuste os números do mês a mês. Veja as opções:`
                            : `Você já passou da meta em ${formatCurrency(Math.abs(diff))}. Para bater a meta exata, bastaria:`
                        }
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className={clsx("bg-white p-3 rounded border", isGap ? "border-orange-100" : "border-green-100")}>
                            <p className="text-xs text-gray-500 font-semibold uppercase">Opção A: mais leads</p>
                            <p className="text-sm mt-1">Gerar <strong className="text-gray-900">{formatNumber(requiredLeads)} leads</strong> no ano.</p>
                            <p className="text-xs text-gray-400">({formatNumber(requiredLeads - currentLeads)} em relação ao atual)</p>
                        </div>
                        <div className={clsx("bg-white p-3 rounded border", isGap ? "border-orange-100" : "border-green-100")}>
                            <p className="text-xs text-gray-500 font-semibold uppercase">Opção B: conversão melhor</p>
                            <p className="text-sm mt-1">Taxa de conversão de <strong className="text-gray-900">{formatPercentage(requiredConversion)}</strong>.</p>
                            <p className="text-xs text-gray-400">({formatPercentage(requiredConversion - driverCalculations.totals.taxaConversao)} pontos percentuais)</p>
                        </div>
                    </div>
                </div>

            </div>
        )
    };

    // Uma faixa por aba: cada afirmação foi conferida no código (orcamentoPelaMeta, contratacoes, cenario).
    // A aba da equipe tem a sua dentro do próprio painel, porque a conta do bônus usa dados que só ele lê.
    // Só leitura: a receita que os canais somam contra a meta de faturamento, quando as duas existem e diferem.
    const metaDeReceita = sumMonthlyData(goals2026?.financeiras?.metaReceita);
    const linhaCanaisXMeta = metaDeReceita > 0 && Math.abs(demandTotals.totalRevenue - metaDeReceita) >= 1 ? (
        <p>
            Os canais somam {formatCurrency(demandTotals.totalRevenue)}; a sua meta é {formatCurrency(metaDeReceita)}. A diferença vem de quem já é cliente: veja o quadro em Fechar a meta.{' '}
            {onIrPara && <button type="button" onClick={() => onIrPara('goal-setting')} className="text-brand-orange font-semibold hover:underline">Ver Metas</button>}
        </p>
    ) : null;

    // Resumo do topo: só lê o que já existe. Meta e "falta explicar" são os da ponte da meta (a mesma função
    // dos Cenários), para o número daqui ser o mesmo de lá.
    const resumoDoComercial = () => {
        const ponte = ponteDaMeta(entradaDaPonte({ planData, goals2026 }));
        const comercial = (planData.hiringProjection || []).find(d => (d.department || '').toLowerCase() === 'comercial');
        const vendedoresHoje = comercial ? num(comercial.currentHeadcount) : null;
        const precisa = funnelCalculations.repsNeeded === null ? null : Math.ceil(funnelCalculations.repsNeeded);
        const falta = (texto: string) => <p className="text-sm text-amber-700 mt-1">{`Falta informar ${texto}`}</p>;
        const valor = (texto: string) => <p className="text-xl font-extrabold text-gray-900 mt-1">{texto}</p>;
        const cartoes: { rotulo: string; corpo: React.ReactNode }[] = [
            { rotulo: 'Meta de receita', corpo: ponte.meta > 0 ? valor(formatCurrency(ponte.meta)) : falta('a meta de receita, em Metas') },
            { rotulo: 'O funil entrega', corpo: demandTotals.totalRevenue > 0
                ? <>{valor(formatCurrency(demandTotals.totalRevenue))}<p className="text-xs text-gray-500">receita esperada dos canais</p></>
                : falta('a receita esperada dos canais, na aba 1') },
            { rotulo: ponte.meta > 0 && !ponte.semHistorico && metaEstaExplicada(ponte) ? 'Meta explicada'
                : ponte.meta > 0 && !ponte.semHistorico && ponte.faltaExplicar < 0 ? 'Passa da meta' : 'Falta explicar',
              corpo: !(ponte.meta > 0) ? falta('a meta de receita, em Metas')
                : ponte.semHistorico ? falta('a receita do ano base, na Coleta de Dados')
                : <>
                    {metaEstaExplicada(ponte)
                        ? valor('Meta explicada')
                        : valor(formatCurrency(Math.abs(ponte.faltaExplicar)))}
                    <p className="text-xs text-gray-500">{metaEstaExplicada(ponte) ? 'a soma bate com a meta' : ponte.faltaExplicar < 0 ? 'os canais trazem mais do que a meta precisa' : 'falta para a meta'}</p>
                    {onIrPara && <button type="button" onClick={() => onIrPara('fechar-a-meta')} className="text-xs text-brand-orange font-semibold hover:underline">Ver de onde vem a receita</button>}
                </> },
            { rotulo: 'Vendedores: tem / precisa', corpo: vendedoresHoje === null || precisa === null
                ? falta(vendedoresHoje === null ? 'o setor Comercial, na aba 3' : (funnelCalculations.faltaDaConta ?? 'os leads dos canais e as atividades por dia do funil'))
                : <>{valor(`${formatNumber(vendedoresHoje)} / ${formatNumber(precisa)}`)}<p className="text-xs text-gray-500">vendedores hoje / necessários pelo funil</p></> },
        ];
        return (
            <section data-guia="com-resumo" aria-label="Resumo do Comercial" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {cartoes.map(c => (
                    <div key={c.rotulo} className="rounded-xl border border-gray-200 bg-white p-3">
                        <p className="text-xs font-medium text-gray-500">{c.rotulo}</p>
                        {c.corpo}
                    </div>
                ))}
            </section>
        );
    };

    const faixaDaAba = () => {
        switch (activeTab) {
            case 'demand':
                return (
                    <ComoSeConecta
                        paraQueServe="Quanto cada canal traz de leads e de receita."
                        vemDe={[{ texto: 'o que você digita nos canais' }]}
                        vaiPara={[
                            { texto: 'a verba dos canais vira o marketing do orçamento, no cenário em modo meta', view: 'scenario-planning', rotuloDoAtalho: 'Ver Cenários' },
                            { texto: 'a receita esperada dos canais entra na ponte da meta' },
                        ]}
                        onIrPara={onIrPara}
                    >{linhaCanaisXMeta}</ComoSeConecta>
                );
            case 'funnel':
                return (
                    <ComoSeConecta
                        paraQueServe="Quantas vendas, leads e vendedores os canais pedem."
                        vemDe={[{ texto: 'os canais da aba 1 e as taxas que você digita aqui' }]}
                        vaiPara={[
                            { texto: 'a descida da meta em Orçamento e Cenários (no cenário em modo meta)', view: 'scenario-planning', rotuloDoAtalho: 'Ver Cenários' },
                            { texto: 'o ritmo por dia: o ticket e a conversão do funil', view: 'ritmo-diario', rotuloDoAtalho: 'Ver Ritmo por dia' },
                            { texto: 'a conta de vendedores do Comercial (aba 3): o "Vai contratar" só muda no clique em "Usar"' },
                        ]}
                        onIrPara={onIrPara}
                    >{linhaCanaisXMeta}</ComoSeConecta>
                );
            case 'execution':
                return (
                    <ComoSeConecta
                        paraQueServe="O que os canais e o funil planejam, dividido por mês, semana e dia."
                        vemDe={[{ texto: 'o funil de vendas e os canais' }]}
                        vaiPara={[{ texto: 'a rotina do time: esta aba só mostra a conta e não muda o orçamento' }]}
                        onIrPara={onIrPara}
                    >
                        {linhaCanaisXMeta}
                        <p>
                            {`A conta usa ${diasUteisDoPlanoDeExecucao(anoPlano, planData.calendario)} dias úteis no ano, os do Calendário de ${anoPlano}. Para mudar, ajuste o Calendário. ${diasDoFunilGravados === null ? 'O Funil de Vendas ainda não tem dias úteis: falta informar.' : `O Funil de Vendas usa ${diasDoFunilGravados} nas contas dele.`}`}{' '}
                            <button type="button" onClick={() => setActiveTab('funnel')} className="text-brand-orange font-semibold hover:underline">Ver os dias úteis do Funil de Vendas</button>
                            {onIrPara && (
                                <>
                                    {' '}
                                    <button type="button" onClick={() => onIrPara('calendario-economia')} className="text-brand-orange font-semibold hover:underline">Abrir Calendário e economia</button>
                                </>
                            )}
                        </p>
                    </ComoSeConecta>
                );
            case 'hiring':
                return (
                    <ComoSeConecta
                        paraQueServe="Cada contratação entra na folha a partir do mês de entrada."
                        vemDe={[{ texto: 'o que você digita aqui: quantas pessoas entram, quanto cada uma custa e quando entram' }]}
                        vaiPara={[
                            { texto: 'a folha do orçamento de cada cenário que não esteja em modo manual', view: 'scenario-planning', rotuloDoAtalho: 'Ver Cenários' },
                            { texto: 'os vendedores planejados da descida da meta, do Ritmo por dia e da Rotina do time (departamento Comercial)' },
                        ]}
                        onIrPara={onIrPara}
                    >
                        <p>No departamento Comercial, o Funil faz a conta dos vendedores: (leads + SQLs do ano) ÷ (atividades por dia de um vendedor × dias úteis). O número que você digita só muda quando você clica em "Usar". Nos outros departamentos vale o que você digita.</p>
                    </ComoSeConecta>
                );
            case 'driver-based':
                return (
                    <ComoSeConecta
                        paraQueServe="Uma segunda forma de chegar à receita: leads × conversão × ticket médio, mês a mês."
                        vemDe={[{ texto: 'o que você digita aqui, mês a mês' }]}
                        vaiPara={[{ texto: 'a ponte da meta, só quando os canais da aba 1 não têm receita esperada', view: 'scenario-planning', rotuloDoAtalho: 'Ver Cenários' }]}
                        onIrPara={onIrPara}
                    />
                );
            default:
                return null;
        }
    };

    return (
        <div className="space-y-8">
            <header className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 gradient-border">
                <h1 className="text-3xl font-extrabold text-gray-900 tracking-tight">Planejamento Comercial e RH</h1>
                <p className="text-gray-500 mt-2">
                    De onde vêm os clientes, quantos vendedores você precisa e quem vai contratar em {anoPlano}.
                </p>
            </header>

            {resumoDoComercial()}
            <ResultadoDaMeta onIrPara={onIrPara} />

            <section aria-label="Como preencher" className="rounded-2xl border border-gray-200 bg-white p-4 text-sm">
                <p className="font-semibold text-gray-900">Como preencher</p>
                <ol className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {TABS.map(tab => (
                        <li key={tab.id}>
                            <button type="button" onClick={() => setActiveTab(tab.id)} className="w-full text-left rounded-xl border border-gray-100 bg-gray-50 px-3 py-2 hover:border-brand-orange">
                                <span className="font-medium text-gray-900">{tab.label}</span>{' '}
                                <span className={clsx('text-xs', tab.tipo === 'digita' ? 'text-brand-orange font-semibold' : 'text-gray-500')}>{TIPO_DO_PASSO[tab.tipo]}</span>
                            </button>
                        </li>
                    ))}
                </ol>
            </section>

            <div className="border-b border-gray-200">
                {/* Seis abas: no celular a barra rola de lado. */}
                <nav data-guia="com-abas" className="-mb-px flex space-x-4 overflow-x-auto" aria-label="Abas do Comercial e RH">
                    {TABS.map(tab => (
                        <button
                            key={tab.id}
                            type="button"
                            data-guia={`com-aba-${tab.id}`}
                            data-guia-abre=""
                            aria-current={activeTab === tab.id ? 'page' : undefined}
                            onClick={() => setActiveTab(tab.id)}
                            className={clsx(
                                'whitespace-nowrap pb-4 px-1 border-b-2 font-medium text-sm',
                                activeTab === tab.id
                                ? 'border-brand-orange text-brand-orange'
                                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                            )}
                        >
                            {tab.label}
                        </button>
                    ))}
                </nav>
            </div>

            <section aria-label="O que fazer nesta aba" className="rounded-2xl border border-brand-orange/20 bg-brand-orange/5 p-4 text-sm text-gray-800 space-y-1">
                <p><strong>O que você faz aqui:</strong> {PASSO_DA_ABA[activeTab].faz}</p>
                <p><strong>Para onde vai:</strong> {PASSO_DA_ABA[activeTab].vai}</p>
            </section>

            {faixaDaAba()}

            <div>
                {activeTab === 'demand' && renderDemandPlanningTab()}
                {activeTab === 'funnel' && renderFunnelTab()}
                {activeTab === 'execution' && <ExecutionPlanTab />}
                {activeTab === 'hiring' && renderHiringTab()}
                {activeTab === 'driver-based' && renderDriverBasedPlanningTab()}
                {activeTab === 'people-analytics' && <PeopleAnalyticsDashboard onIrPara={onIrPara} />}
            </div>
        </div>
    );
};

export default CommercialPlanning;
