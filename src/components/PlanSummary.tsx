

import React, { useEffect, useRef, useState } from 'react';
import { usePlan } from '../hooks/usePlanData';
import type { AcaoSugerida } from '../types';
import { CAMPOS_DA_ACAO_SUGERIDA, validarAcoesSugeridas } from '../utils/acoesSugeridas';
import { formatCurrency, formatNumber, formatPercentage } from '../utils/formatters';
import { resumoDoCenario } from '../utils/calculos/resumo';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Legend, CartesianGrid } from 'recharts';

const ComparisonCard: React.FC<{
    title: string;
    value2025: string;
    value2026: string;
    growth: number;
    growthIsGood: boolean;
}> = ({ title, value2025, value2026, growth, growthIsGood }) => {
    const { anoPlano, anoBase } = usePlan();
    const growthIsPositive = growth >= 0;
    const growthColor = growthIsGood ? (growthIsPositive ? 'text-green-500' : 'text-red-500') : (growthIsPositive ? 'text-red-500' : 'text-green-500');
    const arrow = growthIsPositive ? '▲' : '▼';

    return (
        <div className="bg-white p-4 rounded-2xl shadow-md border border-gray-200">
            <h3 className="text-xs font-semibold text-gray-500 truncate">{title}</h3>
            <div className="mt-3 grid grid-cols-2 gap-2 items-baseline">
                <div>
                    <p className="text-[10px] text-gray-400">{anoBase} Realizado</p>
                    <p className="text-lg font-bold text-gray-700">{value2025}</p>
                </div>
                <div>
                    <p className="text-[10px] text-brand-blue font-medium">{anoPlano} Plano</p>
                    <p className="text-lg font-bold text-gray-900">{value2026}</p>
                </div>
            </div>
            <div className={`mt-2 text-center font-bold text-base ${growthColor} flex items-center justify-center`}>
                <span>{arrow} {formatPercentage(Math.abs(growth))}</span>
            </div>
        </div>
    );
};


const PlanSummary: React.FC = () => {
    const { planData, summary2025, goals2026, scenarios2026, baseScenario, generateStrategicSummaryAndActions, adicionarAcoesSugeridas, anoPlano, anoBase } = usePlan();
    const [isLoading, setIsLoading] = useState(false);
    // Propostas da IA vivem só na tela: nada entra no plano de ação sem o clique, item a item.
    const [propostas, setPropostas] = useState<{ chave: string; acao: AcaoSugerida }[]>([]);
    const [adicionadas, setAdicionadas] = useState(0);
    const [erroDaIa, setErroDaIa] = useState('');
    // Trocar de ano descarta as propostas e a resposta que ainda estava a caminho (geração, como no ImportarLevantamento).
    const geracao = useRef(0);
    useEffect(() => {
        geracao.current += 1;
        setPropostas([]);
        setAdicionadas(0);
        setErroDaIa('');
        setIsLoading(false);
    }, [anoPlano]);

    const sumMonthlyData = (data: { [key: string]: number | null }): number => 
        Object.values(data).reduce((sum, val) => sum + (val || 0), 0);

    const summary2026 = React.useMemo(() => {
        const projection = scenarios2026[baseScenario]?.projection;
        const resumo = resumoDoCenario(projection);
        const receitaTotal = sumMonthlyData(resumo.receita);
        const ebitda = sumMonthlyData(resumo.ebitda);
        // A margem do ano base é sobre a receita líquida; a do ano do plano segue a mesma base para comparar.
        const receitaLiquida = receitaTotal - sumMonthlyData(projection?.impostosSobreFaturamento || {});
        const margemEbitda = receitaLiquida > 0 ? (ebitda / receitaLiquida) * 100 : 0;

        return {
            receitaTotal,
            ebitda,
            margemEbitda,
            novosClientes: sumMonthlyData(goals2026.comerciais.metaNumClientes),
            ticketMedio: goals2026.comerciais.metaTicketMedio,
            headcount: goals2026.pessoas.metaHeadcount,
            turnover: goals2026.pessoas.metaTurnover
        };
    }, [scenarios2026, baseScenario, goals2026]);

    const getGrowth = (newValue?: number, oldValue?: number) => {
        if (oldValue === undefined || newValue === undefined || oldValue === 0) return 0;
        return ((newValue - oldValue) / Math.abs(oldValue)) * 100;
    };
    
    const chartData = [
        { name: 'Receita', base: summary2025.receitaBrutaTotal, plano: summary2026.receitaTotal },
        { name: 'EBITDA', base: summary2025.ebitda, plano: summary2026.ebitda },
    ];

    const kpiData = [
        { name: 'Novos Clientes', base: summary2025.novosClientesTotal, plano: summary2026.novosClientes },
        { name: 'Headcount', base: summary2025.headcountFinal, plano: summary2026.headcount },
    ];

    const handleGenerateAnalysis = async () => {
        const minha = ++geracao.current;
        setIsLoading(true);
        setErroDaIa('');
        setPropostas([]);
        setAdicionadas(0);
        try {
            const acoes = await generateStrategicSummaryAndActions();
            if (minha !== geracao.current) return;
            // Validada de novo aqui: o que fica na tela (e vai para o clique) são só os campos que o quadro mostra.
            setPropostas(validarAcoesSugeridas(acoes).map((acao, i) => ({ chave: `${minha}-${i}`, acao })));
        } catch (error) {
            if (minha !== geracao.current) return;
            setErroDaIa(error instanceof Error ? error.message : 'Não foi possível gerar a análise agora.');
        } finally {
            if (minha === geracao.current) setIsLoading(false);
        }
    };

    const adicionar = (chaves: string[]) => {
        const escolhidas = propostas.filter(p => chaves.includes(p.chave));
        if (!escolhidas.length) return;
        adicionarAcoesSugeridas(escolhidas.map(p => p.acao));
        setAdicionadas(n => n + escolhidas.length);
        setPropostas(lista => lista.filter(p => !chaves.includes(p.chave)));
    };
    const ignorar = (chave: string) => setPropostas(lista => lista.filter(p => p.chave !== chave));


    return (
        <div className="space-y-8">
            <header className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 gradient-border">
                <h1 className="text-3xl font-extrabold text-gray-900 tracking-tight">Resumo do Plano: {anoBase} vs {anoPlano}</h1>
                <p className="text-gray-500 mt-2">
                    Visão executiva comparando os resultados de {anoBase} com as metas e projeções para {anoPlano} (cenário <span className="font-bold">{baseScenario}</span>).
                </p>
            </header>
            
            {/* KPI Cards Section */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                <ComparisonCard 
                    title="Receita Bruta"
                    value2025={formatCurrency(summary2025.receitaBrutaTotal, true)}
                    value2026={formatCurrency(summary2026.receitaTotal, true)}
                    growth={getGrowth(summary2026.receitaTotal, summary2025.receitaBrutaTotal)}
                    growthIsGood={true}
                />
                 <ComparisonCard 
                    title="EBITDA"
                    value2025={formatCurrency(summary2025.ebitda, true)}
                    value2026={formatCurrency(summary2026.ebitda, true)}
                    growth={getGrowth(summary2026.ebitda, summary2025.ebitda)}
                    growthIsGood={true}
                />
                 <ComparisonCard 
                    title="Margem EBITDA"
                    value2025={formatPercentage(summary2025.margemEbitda)}
                    value2026={formatPercentage(summary2026.margemEbitda)}
                    growth={(summary2026.margemEbitda || 0) - summary2025.margemEbitda}
                    growthIsGood={true}
                />
                 <ComparisonCard 
                    title="Novos Clientes"
                    value2025={formatNumber(summary2025.novosClientesTotal)}
                    value2026={formatNumber(summary2026.novosClientes)}
                    growth={getGrowth(summary2026.novosClientes, summary2025.novosClientesTotal)}
                    growthIsGood={true}
                />
                <ComparisonCard 
                    title="Ticket Médio"
                    value2025={formatCurrency(summary2025.ticketMedio)}
                    value2026={formatCurrency(summary2026.ticketMedio)}
                    growth={getGrowth(summary2026.ticketMedio, summary2025.ticketMedio)}
                    growthIsGood={true}
                />
                <ComparisonCard 
                    title="Headcount Final"
                    value2025={formatNumber(summary2025.headcountFinal)}
                    value2026={formatNumber(summary2026.headcount)}
                    growth={getGrowth(summary2026.headcount, summary2025.headcountFinal)}
                    growthIsGood={true}
                />
                <ComparisonCard 
                    title="Turnover Anual"
                    value2025={formatPercentage(summary2025.turnoverPercent)}
                    value2026={formatPercentage(summary2026.turnover)}
                    growth={(summary2026.turnover || 0) - summary2025.turnoverPercent}
                    growthIsGood={false}
                />
            </div>

            {/* Charts Section */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 hover:shadow-md transition-shadow duration-300">
                    <h2 className="text-lg font-bold text-gray-900 mb-4">Financeiro: {anoBase} vs {anoPlano}</h2>
                    <div style={{ width: '100%', height: 300 }}>
                        <ResponsiveContainer>
                            <BarChart data={chartData} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
                                <CartesianGrid strokeDasharray="3 3" />
                                <XAxis dataKey="name" tick={{ fill: '#6B7280', fontSize: 12 }} />
                                <YAxis tickFormatter={(value) => formatCurrency(value, true)} tick={{ fill: '#6B7280', fontSize: 12 }} />
                                <Tooltip formatter={(value: number) => formatCurrency(value)} />
                                <Legend />
                                <Bar dataKey="base" fill="#a1a1aa" name={`${anoBase} (Realizado)`} />
                                <Bar dataKey="plano" fill="#EE7533" name={`${anoPlano} (Plano)`} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                 <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 hover:shadow-md transition-shadow duration-300">
                    <h2 className="text-lg font-bold text-gray-900 mb-4">Operacional: {anoBase} vs {anoPlano}</h2>
                    <div style={{ width: '100%', height: 300 }}>
                        <ResponsiveContainer>
                            <BarChart data={kpiData} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
                                <CartesianGrid strokeDasharray="3 3" />
                                <XAxis dataKey="name" tick={{ fill: '#6B7280', fontSize: 12 }} />
                                <YAxis tickFormatter={(value) => formatNumber(value, true)} tick={{ fill: '#6B7280', fontSize: 12 }} />
                                <Tooltip formatter={(value: number) => formatNumber(value)} />
                                <Legend />
                                <Bar dataKey="base" fill="#a1a1aa" name={`${anoBase} (Realizado)`} />
                                <Bar dataKey="plano" fill="#213242" name={`${anoPlano} (Plano)`} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>
            </div>
            
            {/* AI Strategic Analysis Section */}
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 space-y-4">
                 <div className="flex flex-wrap gap-4 justify-between items-center border-b pb-3">
                    <h2 className="text-xl font-bold text-gray-900">Análise Estratégica & Plano de Ação da IA</h2>
                    <button onClick={handleGenerateAnalysis} disabled={isLoading} className="flex items-center px-4 py-2 text-sm font-semibold text-white bg-brand-orange rounded-xl hover:bg-orange-700 transition-colors shadow-sm disabled:bg-gray-400">
                        {isLoading ? 'Analisando Cenário...' : 'Gerar Análise Estratégica Completa'}
                    </button>
                </div>
                <div className="text-sm text-gray-700 whitespace-pre-wrap bg-gray-50 p-4 rounded-md min-h-[200px] font-sans leading-relaxed">
                    {planData.analysis.strategicSummary || "Clique no botão acima para a IA analisar todos os seus dados (SWOT, Portfólio, Custos, Metas, etc.), gerar um diagnóstico e sugerir ações para o Plano de Ação. Você escolhe uma a uma quais entram no plano de ação."}
                </div>
                {erroDaIa && (
                    <p role="alert" className="p-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg">{erroDaIa}</p>
                )}
                {propostas.length > 0 && (
                    <section aria-label="Ações sugeridas pela IA" className="p-4 bg-orange-50 border border-orange-200 rounded-xl space-y-3">
                        <div className="flex flex-wrap gap-3 justify-between items-center">
                            <h3 className="text-lg font-bold text-gray-900">Ações sugeridas pela IA</h3>
                            <button type="button" onClick={() => adicionar(propostas.map(p => p.chave))}
                                className="px-4 py-2 text-sm font-semibold text-white bg-brand-orange rounded-xl hover:bg-orange-700 transition-colors">
                                Adicionar todas
                            </button>
                        </div>
                        <p className="text-sm text-gray-600">
                            Nada entra no seu plano de ação sem o seu clique. Adicione as que fazem sentido; o que você ignorar não muda nada.
                        </p>
                        <ul className="space-y-3">
                            {propostas.map(({ chave, acao }) => (
                                <li key={chave} className="p-3 bg-white border border-gray-200 rounded-lg space-y-1">
                                    {/* Texto da IA sempre como texto puro: nunca HTML nem link. */}
                                    <p className="font-semibold text-gray-900 break-words">{acao.what}</p>
                                    {/* Todos os campos que o aceite grava, com rótulo: nada escondido do aluno. */}
                                    {CAMPOS_DA_ACAO_SUGERIDA.filter(([campo]) => campo !== 'what').map(([campo, rotulo]) => {
                                        const valor = acao[campo];
                                        const escrito = campo === 'howMuch'
                                            ? (valor === null ? 'não informado' : formatCurrency(valor as number))
                                            : (valor ? String(valor) : 'não informado');
                                        return (
                                            <p key={campo} className="text-sm text-gray-700 break-words">
                                                <span className="font-medium">{rotulo}:</span> {escrito}
                                            </p>
                                        );
                                    })}
                                    <div className="flex flex-wrap gap-2 pt-2">
                                        <button type="button" onClick={() => adicionar([chave])}
                                            className="px-3 py-2 text-sm font-semibold text-white bg-brand-blue rounded-lg hover:opacity-90">
                                            Adicionar ao plano de ação
                                        </button>
                                        <button type="button" onClick={() => ignorar(chave)}
                                            className="px-3 py-2 text-sm font-semibold text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200">
                                            Ignorar
                                        </button>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    </section>
                )}
                {adicionadas > 0 && (
                    <div className="p-4 bg-green-50 border-l-4 border-green-500 text-green-800 rounded-r-lg">
                        <p className="font-bold">Plano de Ação atualizado!</p>
                        <p className="text-sm mt-1">
                            Você adicionou {adicionadas === 1 ? '1 ação' : `${adicionadas} ações`} no seu <strong>Plano de Ação</strong>. Abra o Plano de Ação para revisar, detalhar e atribuir responsáveis.
                        </p>
                    </div>
                )}
            </div>

        </div>
    );
};

export default PlanSummary;