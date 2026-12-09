
import React, { useState, useMemo, useRef } from 'react';
import { usePlan } from '../hooks/usePlanData';
import { ScenarioName, ScenarioData, Month, MONTHS, MONTH_LABELS, ScenarioInputMode, MonthlyData, View } from '../types';
import { formatCurrency, formatPercentage } from '../utils/formatters';
import CurrencyInput from './shared/CurrencyInput';
import clsx from 'clsx';
import { useFocoNaLinhaNova } from './shared/useFocoNaLinhaNova';
import FinancialDataRow from './shared/FinancialDataRow';
import { DICAS } from './shared/dicasFinanceiras';
import PonteDaMeta from './orcamento/PonteDaMeta';
import ResultadoDaMeta from './orcamento/ResultadoDaMeta';
import FaixaFecharAMeta from './orcamento/FaixaFecharAMeta';
import FechamentoDaMeta from './orcamento/FechamentoDaMeta';
import DescidaDaMeta from './orcamento/DescidaDaMeta';
import ComoSeConecta, { IrPara } from './shared/ComoSeConecta';
import { crescimentoEfetivoPct, totalDoAno } from '../utils/calculos/orcamentoPelaMeta';
import { acaoDaLinha, linhaJaEstaNoPlano, linhasDasAcoesDoCenario, LOTE_DE_LINHAS } from '../utils/acoesDoCenario';

/**
 * "Levar para o Plano de Ação": cada linha do texto vira uma proposta de ação (o quê = a linha), aceita uma a uma.
 * As propostas saem do texto de agora, então editar o texto refaz a lista; o texto digitado nunca é apagado.
 */
const LevarParaOPlano: React.FC<{ cenario: ScenarioName; onIrPara?: IrPara }> = ({ cenario, onIrPara }) => {
    const { planData, adicionarAcoesSugeridas } = usePlan();
    const [aberto, setAberto] = useState(false);
    const [ignoradas, setIgnoradas] = useState<string[]>([]);
    const linhas = linhasDasAcoesDoCenario(planData.scenarioRelatedData?.[cenario]?.strategicActions);
    const jaNoPlano = linhas.filter(l => linhaJaEstaNoPlano(l, planData.actionPlan));
    // Primeiro tira as já aceitas e as ignoradas, depois limita o lote: assim a 16ª linha aparece quando abre vaga.
    const pendentes = linhas.filter(l => !ignoradas.includes(l) && !linhaJaEstaNoPlano(l, planData.actionPlan));
    const lote = pendentes.slice(0, LOTE_DE_LINHAS);
    const visiveis = [...jaNoPlano, ...lote];
    return (
        <div className="mt-2 space-y-2 no-print">
            <button type="button" onClick={() => { setAberto(true); setIgnoradas([]); }} disabled={linhas.length === 0}
                className="text-xs px-2 py-1 bg-brand-blue text-white rounded hover:opacity-80 disabled:bg-gray-400">
                Levar para o Plano de Ação
            </button>
            {linhas.length === 0 && <p className="text-xs text-gray-500">Escreva uma ação por linha para levar ao Plano de Ação.</p>}
            {aberto && visiveis.length > 0 && (
                <div role="region" aria-label={`Ações do cenário ${cenario} para o Plano de Ação`} className="p-3 bg-orange-50 border border-orange-200 rounded-lg space-y-2">
                    <p className="text-xs text-gray-600">Cada linha vira uma ação no Plano de Ação (categoria Estratégico). Nada entra sem o seu clique.</p>
                    {pendentes.length > LOTE_DE_LINHAS && (
                        <p className="text-xs text-gray-600">Mostrando {LOTE_DE_LINHAS} de {pendentes.length}; aceite ou ignore para ver as próximas.</p>
                    )}
                    <ul className="space-y-2">
                        {visiveis.map(linha => (
                            <li key={linha} className="flex flex-wrap items-center justify-between gap-2 text-sm bg-white border border-gray-200 rounded-md p-2">
                                {/* A linha é texto digitado: sempre texto puro, nunca HTML nem link. */}
                                <span className="break-words min-w-0">{linha}</span>
                                {jaNoPlano.includes(linha) ? (
                                    <span className="text-xs font-semibold text-green-700">já está no Plano de Ação</span>
                                ) : (
                                    <span className="flex gap-2">
                                        <button type="button" onClick={() => adicionarAcoesSugeridas([acaoDaLinha(linha)])}
                                            aria-label={`Adicionar ao Plano de Ação: ${linha}`}
                                            className="text-xs px-2 py-1 bg-brand-blue text-white rounded hover:opacity-80">Adicionar</button>
                                        <button type="button" onClick={() => setIgnoradas(l => [...l, linha])}
                                            aria-label={`Ignorar: ${linha}`}
                                            className="text-xs px-2 py-1 bg-gray-100 text-gray-700 rounded hover:bg-gray-200">Ignorar</button>
                                    </span>
                                )}
                            </li>
                        ))}
                    </ul>
                    {onIrPara && <button type="button" onClick={() => onIrPara('action-plan')} className="text-xs font-semibold text-brand-orange hover:underline">Abrir o Plano de Ação</button>}
                </div>
            )}
        </div>
    );
};

const sumMonthlyData = (data: MonthlyData): number => data ? Object.values(data).reduce((s, v) => s + (v || 0), 0) : 0;

/** O que é cada cenário, em uma frase, para quem vai escolher o cenário base. */
const FRASE_DO_CENARIO: Record<ScenarioName, string> = {
    Otimista: 'O ano em que as coisas dão certo.',
    Conservador: 'O ano com o pé no chão. Bom para decidir o caixa.',
    Disruptivo: 'O ano de uma aposta grande, como produto ou mercado novo.',
};

const ScenarioPlanning: React.FC<{ onIrPara?: IrPara }> = ({ onIrPara }) => {
    const raizRef = useRef<HTMLDivElement>(null);
    const pedirFocoNaLinhaNova = useFocoNaLinhaNova(raizRef);
    const { 
        scenarios2026, 
        planData,
        updateScenarioGrowthPercentage,
        updateScenarioInputMode,
        updateScenarioProjectionValue,
        updateScenarioProjectionAllValues,
        updateScenarioCustomItem,
        updateScenarioCustomItemAllValues,
        addScenarioCustomItem,
        removeScenarioCustomItem,
        updateDecisionTrigger,
        updateStrategicAction,
        generateDecisionTriggers,
        getStrategicScoreAnalysis,
        recalculateScenario,
        recalculateAllScenarios,
        anoPlano,
        anoBase,
        planoDeCliente,
        goals2026,
        baseScenario,
        setBaseScenario,
    } = usePlan();

    const [isLoading, setIsLoading] = useState<Record<string, boolean>>({});
    // O aviso só aparece depois do clique que trocou o cenário base, nesta visita à tela.
    const [baseTrocadaPara, setBaseTrocadaPara] = useState<ScenarioName | null>(null);
    const usarComoBase = (cenario: ScenarioName) => {
        setBaseScenario(cenario);
        setBaseTrocadaPara(cenario);
    };
    // Um cenário por vez na tela (abas); a impressão sai com os três. Começa no cenário base.
    const CENARIOS: ScenarioName[] = ['Otimista', 'Conservador', 'Disruptivo'];
    const [cenarioEscolhido, setCenarioEscolhido] = useState<ScenarioName | null>(null);
    const cenarioAberto: ScenarioName = cenarioEscolhido ?? (CENARIOS.includes(baseScenario) ? baseScenario : 'Conservador');
    const irAteOCenario = (cenario: ScenarioName) => {
        setCenarioEscolhido(cenario);
        // O cenário só existe na tela depois de a aba abrir.
        setTimeout(() => document.getElementById(`cenario-${cenario}`)?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }), 0);
    };
    const { productivityGainFactor } = planData.analysis.peopleAnalytics;


    const handleGenerateTriggers = async (scenario: ScenarioName) => {
        setIsLoading(prev => ({ ...prev, [`triggers-${scenario}`]: true }));
        await generateDecisionTriggers(scenario);
        setIsLoading(prev => ({ ...prev, [`triggers-${scenario}`]: false }));
    };

    const handleGenerateAnalysis = async (scenarioName: ScenarioName) => {
        setIsLoading(prev => ({...prev, [`analysis-${scenarioName}`]: true}));
        await getStrategicScoreAnalysis(scenarioName);
        setIsLoading(prev => ({...prev, [`analysis-${scenarioName}`]: false}));
    }

    const renderBudgetTable = (scenarioName: ScenarioName) => {
        const scenario = scenarios2026[scenarioName];
        if (!scenario || !scenario.projection) {
            return <div className="p-4 text-center text-gray-500">Carregando dados do cenário...</div>;
        }
        const { projection } = scenario;
        const isManual = planData.scenariosInputMode[scenarioName] === 'manual';

        // --- CALCULATIONS for display ---
        const receitaBrutaTotal = sumMonthlyData(projection.receitaBruta);
        const impostosTotal = sumMonthlyData(projection.impostosSobreFaturamento);
        const receitaLiquidaTotal = receitaBrutaTotal - impostosTotal;
        
        const customFixosTotal = (projection.customCustosFixos || []).reduce((s, i) => s + sumMonthlyData(i.values), 0);
        const custosFixosTotal = sumMonthlyData(projection.folhaPagamento) + sumMonthlyData(projection.aluguel) + sumMonthlyData(projection.despesasOperacionais) + sumMonthlyData(projection.marketingFixo) + sumMonthlyData(projection.administrativo) + customFixosTotal;
        
        const customVariaveisTotal = (projection.customCustosVariaveis || []).reduce((s, i) => s + sumMonthlyData(i.values), 0);
        const custosVariaveisTotal = sumMonthlyData(projection.cmv) + sumMonthlyData(projection.comissoes) + sumMonthlyData(projection.fretes) + customVariaveisTotal;
        
        const margemContribuicaoTotal = receitaLiquidaTotal - custosVariaveisTotal;
        const ebitdaTotal = margemContribuicaoTotal - custosFixosTotal;
        const margemEbitda = receitaLiquidaTotal > 0 ? (ebitdaTotal / receitaLiquidaTotal) * 100 : 0;

        const monthlyReceitaLiquida = MONTHS.reduce((acc, m) => ({...acc, [m]: (projection.receitaBruta?.[m] || 0) - (projection.impostosSobreFaturamento?.[m] || 0)}), {} as MonthlyData);
        const monthlyMargemContribuicao = MONTHS.reduce((acc, m) => {
            const customVar = (projection.customCustosVariaveis || []).reduce((s, i) => s + (i.values?.[m] || 0), 0);
            return {...acc, [m]: (monthlyReceitaLiquida[m] || 0) - ((projection.cmv?.[m] || 0) + (projection.comissoes?.[m] || 0) + (projection.fretes?.[m] || 0) + customVar)}
        }, {} as MonthlyData);
         const monthlyEbitda = MONTHS.reduce((acc, m) => {
            const customFix = (projection.customCustosFixos || []).reduce((s, i) => s + (i.values?.[m] || 0), 0);
            return {...acc, [m]: (monthlyMargemContribuicao[m] || 0) - ((projection.folhaPagamento?.[m] || 0) + (projection.aluguel?.[m] || 0) + (projection.despesasOperacionais?.[m] || 0) + (projection.marketingFixo?.[m] || 0) + (projection.administrativo?.[m] || 0) + customFix)}
        }, {} as MonthlyData);

        const handleAddItem = (type: 'customCustosFixos' | 'customCustosVariaveis') => {
            if (!isManual) {
                updateScenarioInputMode(scenarioName, 'manual');
            }
            pedirFocoNaLinhaNova(`${scenarioName}-${type}`);
            addScenarioCustomItem(scenarioName, type);
        };

        return (
             <div data-guia="orc-tabela" className="@container -mx-6 overflow-x-auto xl:overflow-x-hidden border-y border-gray-100 bg-white">
                <table className="w-full table-fixed min-w-[1100px] xl:min-w-0 text-sm">
                    <thead className="bg-gray-50 text-gray-500">
                        <tr>
                            <th className="sticky left-0 bg-gray-50 z-10 w-44 px-2 py-3 text-left font-semibold">Indicador</th>
                            <th className="w-[84px] px-1 py-3 text-right text-xs font-semibold">Total {anoPlano}</th>
                            {MONTHS.map(m => <th key={m} title={MONTH_LABELS[m]} aria-label={MONTH_LABELS[m]} className="px-0 py-3 text-center text-xs font-medium">{MONTH_LABELS[m].slice(0, 3)}</th>)}
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                        <tr className="bg-orange-50/50"><td colSpan={14} className="p-2.5 font-bold text-orange-700 text-sm">RECEITA</td></tr>
                        <FinancialDataRow label="Receita Bruta Total (R$)" rowData={{values: projection.receitaBruta}} onUpdate={isManual ? (m,v) => updateScenarioProjectionValue(scenarioName, 'receitaBruta', m, v) : undefined} onUpdateAll={isManual ? (v) => updateScenarioProjectionAllValues(scenarioName, 'receitaBruta', v) : undefined} seasonalReference={planData.financialSheet.receitaBruta.values2025} hint={DICAS.receitaBruta}/>
                        <FinancialDataRow label="(-) Impostos (R$)" rowData={{values: projection.impostosSobreFaturamento}} onUpdate={isManual ? (m,v) => updateScenarioProjectionValue(scenarioName, 'impostosSobreFaturamento', m, v) : undefined} onUpdateAll={isManual ? (v) => updateScenarioProjectionAllValues(scenarioName, 'impostosSobreFaturamento', v) : undefined} seasonalReference={planData.financialSheet.impostosSobreFaturamento.values2025} hint={DICAS.impostos}/>
                        <FinancialDataRow label="(=) Receita Líquida (R$)" rowData={{values: monthlyReceitaLiquida}} calculatedValue={receitaLiquidaTotal} isTotal={true} />
                        
                        <tr className="bg-blue-50/50"><td colSpan={14} className="p-2.5 font-bold text-blue-700 text-sm">CUSTOS FIXOS</td></tr>
                        <FinancialDataRow label="Folha de Pagamento (R$)" rowData={{values: projection.folhaPagamento}} onUpdate={isManual ? (m,v) => updateScenarioProjectionValue(scenarioName, 'folhaPagamento', m, v) : undefined} onUpdateAll={isManual ? (v) => updateScenarioProjectionAllValues(scenarioName, 'folhaPagamento', v) : undefined} seasonalReference={planData.financialSheet.folhaPagamento.values2025} hint={DICAS.folha}/>
                        <FinancialDataRow label="Aluguel (R$)" rowData={{values: projection.aluguel}} onUpdate={isManual ? (m,v) => updateScenarioProjectionValue(scenarioName, 'aluguel', m, v) : undefined} onUpdateAll={isManual ? (v) => updateScenarioProjectionAllValues(scenarioName, 'aluguel', v) : undefined} seasonalReference={planData.financialSheet.aluguel.values2025} hint={DICAS.aluguel}/>
                        <FinancialDataRow label="Despesas Operacionais (R$)" rowData={{values: projection.despesasOperacionais}} onUpdate={isManual ? (m,v) => updateScenarioProjectionValue(scenarioName, 'despesasOperacionais', m, v) : undefined} onUpdateAll={isManual ? (v) => updateScenarioProjectionAllValues(scenarioName, 'despesasOperacionais', v) : undefined} seasonalReference={planData.financialSheet.despesasOperacionais.values2025} hint={DICAS.despesasOperacionais}/>
                        <FinancialDataRow label="Marketing (R$)" rowData={{values: projection.marketingFixo}} onUpdate={isManual ? (m,v) => updateScenarioProjectionValue(scenarioName, 'marketingFixo', m, v) : undefined} onUpdateAll={isManual ? (v) => updateScenarioProjectionAllValues(scenarioName, 'marketingFixo', v) : undefined} seasonalReference={planData.financialSheet.marketingFixo.values2025} hint={DICAS.marketing}/>
                        <FinancialDataRow label="Administrativo (R$)" rowData={{values: projection.administrativo}} onUpdate={isManual ? (m,v) => updateScenarioProjectionValue(scenarioName, 'administrativo', m, v) : undefined} onUpdateAll={isManual ? (v) => updateScenarioProjectionAllValues(scenarioName, 'administrativo', v) : undefined} seasonalReference={planData.financialSheet.administrativo.values2025} hint={DICAS.administrativo}/>
                        {(projection.customCustosFixos || []).map(item => (
                            <FinancialDataRow key={item.id} label={item.name} rowData={{values: item.values}} onUpdateName={isManual ? (v) => updateScenarioCustomItem(scenarioName, 'customCustosFixos', item.id, 'name', v) : undefined} onUpdate={isManual ? (m,v) => updateScenarioCustomItem(scenarioName, 'customCustosFixos', item.id, m, v) : undefined} onUpdateAll={isManual ? (v) => updateScenarioCustomItemAllValues(scenarioName, 'customCustosFixos', item.id, v) : undefined} onRemove={isManual ? () => removeScenarioCustomItem(scenarioName, 'customCustosFixos', item.id) : undefined} isCustom={true} grupoDaLinha={`${scenarioName}-customCustosFixos`} seasonalReference={planData.financialSheet.customCustosFixos.find(c => c.id === item.id)?.values2025} />
                        ))}
                        <tr>
                            <td className="sticky left-0 bg-white z-10 p-3">
                                <button 
                                    onClick={() => handleAddItem('customCustosFixos')} 
                                    className="text-brand-orange font-semibold hover:text-orange-700 no-print flex items-center gap-1"
                                >
                                    + Adicionar Custo Fixo
                                    {!isManual && <span className="text-[10px] bg-orange-100 text-orange-800 px-1 rounded border border-orange-200">(Muda para Manual)</span>}
                                </button>
                            </td>
                            <td colSpan={13}></td>
                        </tr>
                        <FinancialDataRow label="(=) Total Custos Fixos (R$)" calculatedValue={custosFixosTotal} isTotal={true}/>

                        <tr className="bg-amber-50/50"><td colSpan={14} className="p-2.5 font-bold text-amber-700 text-sm">CUSTOS VARIÁVEIS</td></tr>
                        <FinancialDataRow label="CMV (R$)" rowData={{values: projection.cmv}} onUpdate={isManual ? (m,v) => updateScenarioProjectionValue(scenarioName, 'cmv', m, v) : undefined} onUpdateAll={isManual ? (v) => updateScenarioProjectionAllValues(scenarioName, 'cmv', v) : undefined} seasonalReference={planData.financialSheet.cmv.values2025} hint={DICAS.cmv}/>
                        <FinancialDataRow label="Comissões (R$)" rowData={{values: projection.comissoes}} onUpdate={isManual ? (m,v) => updateScenarioProjectionValue(scenarioName, 'comissoes', m, v) : undefined} onUpdateAll={isManual ? (v) => updateScenarioProjectionAllValues(scenarioName, 'comissoes', v) : undefined} seasonalReference={planData.financialSheet.comissoes.values2025} hint={DICAS.comissoes}/>
                        <FinancialDataRow label="Fretes (R$)" rowData={{values: projection.fretes}} onUpdate={isManual ? (m,v) => updateScenarioProjectionValue(scenarioName, 'fretes', m, v) : undefined} onUpdateAll={isManual ? (v) => updateScenarioProjectionAllValues(scenarioName, 'fretes', v) : undefined} seasonalReference={planData.financialSheet.fretes.values2025} hint={DICAS.fretes}/>
                        {(projection.customCustosVariaveis || []).map(item => (
                            <FinancialDataRow key={item.id} label={item.name} rowData={{values: item.values}} onUpdateName={isManual ? (v) => updateScenarioCustomItem(scenarioName, 'customCustosVariaveis', item.id, 'name', v) : undefined} onUpdate={isManual ? (m,v) => updateScenarioCustomItem(scenarioName, 'customCustosVariaveis', item.id, m, v) : undefined} onUpdateAll={isManual ? (v) => updateScenarioCustomItemAllValues(scenarioName, 'customCustosVariaveis', item.id, v) : undefined} onRemove={isManual ? () => removeScenarioCustomItem(scenarioName, 'customCustosVariaveis', item.id) : undefined} isCustom={true} grupoDaLinha={`${scenarioName}-customCustosVariaveis`} seasonalReference={planData.financialSheet.customCustosVariaveis.find(c => c.id === item.id)?.values2025}/>
                        ))}
                        <tr>
                            <td className="sticky left-0 bg-white z-10 p-3">
                                <button 
                                    onClick={() => handleAddItem('customCustosVariaveis')}
                                    className="text-brand-orange font-semibold hover:text-orange-700 no-print flex items-center gap-1"
                                >
                                    + Adicionar Custo Variável
                                    {!isManual && <span className="text-[10px] bg-orange-100 text-orange-800 px-1 rounded border border-orange-200">(Muda para Manual)</span>}
                                </button>
                            </td>
                            <td colSpan={13}></td>
                        </tr>
                         <FinancialDataRow label="(=) Total Custos Variáveis (R$)" calculatedValue={custosVariaveisTotal} isTotal={true}/>
                        
                        <tr className="bg-emerald-50/50"><td colSpan={14} className="p-2.5 font-bold text-emerald-700 text-sm">RESULTADOS</td></tr>
                        <FinancialDataRow label="Margem de Contribuição (R$)" rowData={{values: monthlyMargemContribuicao}} calculatedValue={margemContribuicaoTotal} isTotal={true} hint="Receita Líquida - Custos Variáveis"/>
                        <FinancialDataRow label="EBITDA (R$)" rowData={{values: monthlyEbitda}} calculatedValue={ebitdaTotal} isTotal={true} hint="Margem de Contrib. - Custos Fixos"/>
                        <FinancialDataRow label="Margem EBITDA (%)" calculatedValue={margemEbitda} isPercentage={true} isTotal={true} hint="(EBITDA / Receita Líquida)"/>
                    </tbody>
                </table>
            </div>
        );
    }


    // Dados resumidos para comparacao
    const scenarioSummary = useMemo(() => {
        return (['Otimista', 'Conservador', 'Disruptivo'] as ScenarioName[]).map(name => {
            const s = scenarios2026[name];
            if (!s?.projection) return { name, receita: 0, ebitda: 0, margem: 0, crescimento: 0 as number | null };
            const p = s.projection;
            const recBruta = sumMonthlyData(p.receitaBruta);
            const impostos = sumMonthlyData(p.impostosSobreFaturamento);
            const recLiq = recBruta - impostos;
            const custFixos = sumMonthlyData(p.folhaPagamento) + sumMonthlyData(p.aluguel) + sumMonthlyData(p.despesasOperacionais) + sumMonthlyData(p.marketingFixo) + sumMonthlyData(p.administrativo) + (p.customCustosFixos || []).reduce((sum, i) => sum + sumMonthlyData(i.values), 0);
            const custVar = sumMonthlyData(p.cmv) + sumMonthlyData(p.comissoes) + sumMonthlyData(p.fretes) + (p.customCustosVariaveis || []).reduce((sum, i) => sum + sumMonthlyData(i.values), 0);
            const ebitda = recLiq - custVar - custFixos;
            const margem = recLiq > 0 ? (ebitda / recLiq) * 100 : 0;
            // No modo meta o percentual digitado não é usado: o selo mostra o crescimento que a meta pede.
            const crescimento = crescimentoEfetivoPct(
                planData.scenariosInputMode?.[name], goals2026?.financeiras?.metaReceita,
                totalDoAno(planData.financialSheet?.receitaBruta?.values2025),
                (s.growthPercentage || 0) + planData.analysis.strategicScore.total + productivityGainFactor,
            );
            return { name, receita: recLiq, ebitda, margem, crescimento };
        });
    }, [scenarios2026, planData.analysis.strategicScore.total, productivityGainFactor, planData.scenariosInputMode, goals2026, planData.financialSheet]);

    const scenarioColors: Record<string, { bg: string; border: string; text: string; badge: string }> = {
        'Otimista': { bg: 'bg-emerald-50', border: 'border-emerald-200', text: 'text-emerald-700', badge: 'bg-emerald-100' },
        'Conservador': { bg: 'bg-blue-50', border: 'border-blue-200', text: 'text-blue-700', badge: 'bg-blue-100' },
        'Disruptivo': { bg: 'bg-purple-50', border: 'border-purple-200', text: 'text-purple-700', badge: 'bg-purple-100' },
    };

    return (
        <div ref={raizRef} className="space-y-8">
            <FaixaFecharAMeta onIrPara={onIrPara} />
            <header className="flex flex-col sm:flex-row justify-between items-start gap-4">
                <div>
                    <h1 className="text-3xl font-extrabold text-gray-900 tracking-tight">Orçamento e Cenários {anoPlano}</h1>
                    <p className="text-gray-500 mt-1">
                        Projete o orçamento de {anoPlano} em diferentes cenários e defina gatilhos e ações estratégicas.
                    </p>
                </div>
                <div className="flex flex-wrap gap-2">
                    <button data-guia="orc-recalcular"
                        onClick={() => recalculateAllScenarios()}
                        className="flex items-center gap-2 px-5 py-2.5 font-semibold text-white bg-brand-orange rounded-xl hover:bg-orange-700 shadow-md shadow-orange-200 btn-glow shadow-sm text-sm no-print transition-colors"
                        title={`Recalcular todos os cenários com base nos dados atuais de ${anoBase}`}
                    >
                        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" /></svg>
                        Recalcular Todos
                    </button>
                    <button 
                        onClick={() => window.print()}
                        className="flex items-center gap-2 px-5 py-2.5 font-semibold text-white bg-gray-800 rounded-xl hover:bg-gray-700 shadow-sm text-sm no-print transition-colors"
                    >
                        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" /></svg>
                        Imprimir
                    </button>
                </div>
            </header>

            {/* O cenário base vai para o resto do plano (usePlanData: financialPlan2026, resumoDoCenario do Acompanhamento,
                Forecast e Ritmo leem scenarios2026[baseScenario]); nota, bônus, contratações e verba entram na conta do cenário. */}
            <ComoSeConecta
                paraQueServe="Três versões do ano. O cenário base é o orçamento que o resto do plano usa."
                vemDe={[
                    { texto: 'o ano passado', view: 'data-collection', rotuloDoAtalho: 'Abrir Coleta de Dados' },
                    { texto: 'a meta', view: 'goal-setting', rotuloDoAtalho: 'Abrir Metas' },
                    { texto: 'a nota da estratégia', view: 'strategic-analysis', rotuloDoAtalho: 'Abrir Análise Estratégica' },
                    { texto: 'o bônus da equipe', view: 'commercial-planning', aba: 'people-analytics', rotuloDoAtalho: 'Abrir a aba Equipe' },
                    { texto: 'a verba dos canais (no modo meta)', view: 'commercial-planning', aba: 'demand', rotuloDoAtalho: 'Abrir os canais' },
                    { texto: 'as contratações', view: 'commercial-planning', aba: 'hiring', rotuloDoAtalho: 'Abrir as contratações' },
                ]}
                vaiPara={[
                    { texto: 'o plano financeiro', view: 'financial-planning', rotuloDoAtalho: 'Ver Planejamento Financeiro' },
                    { texto: 'o lançamento de cada mês', view: 'dre-comparison', rotuloDoAtalho: 'Ver Lançar o mês' },
                    { texto: 'a previsão', view: 'forecast', rotuloDoAtalho: 'Ver Previsão de fechamento' },
                    { texto: 'o ritmo por dia', view: 'ritmo-diario', rotuloDoAtalho: 'Ver Ritmo por dia' },
                ]}
                onIrPara={onIrPara}
            >
                <p>O cenário base é o que você escolhe em Planejamento Financeiro.</p>
            </ComoSeConecta>

            {/* COMPARACAO LADO A LADO DOS 3 CENARIOS */}
            <section data-guia="orc-comparativo" aria-labelledby="comparativo-de-cenarios" className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 hover:shadow-md transition-shadow duration-300">
                <h2 id="comparativo-de-cenarios" className="text-lg font-bold text-gray-900 mb-1">Comparativo de Cenários</h2>
                <p className="text-xs text-gray-400 mb-2">Visão rápida dos 3 cenários lado a lado</p>
                <p className="text-sm text-gray-700 mb-5">
                    Escolha qual dos 3 vira o orçamento de {anoPlano}. O escolhido é o cenário base: é ele que o Planejamento Financeiro, o lançamento de cada mês e a previsão usam.
                </p>
                {baseTrocadaPara && (
                    <div role="status" className="mb-5 p-3 rounded-xl border border-amber-200 bg-amber-50 text-sm text-amber-900 flex flex-wrap items-center gap-3 no-print">
                        <span>O cenário base agora é o {baseTrocadaPara}. Abra o Planejamento Financeiro e clique em "Atualizar o planejamento financeiro" para refazer as contas com ele.</span>
                        {onIrPara && (
                            <button type="button" onClick={() => onIrPara('financial-planning')} className="font-semibold text-brand-orange hover:underline">
                                Abrir o Planejamento Financeiro
                            </button>
                        )}
                    </div>
                )}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {scenarioSummary.map(s => {
                        const colors = scenarioColors[s.name] || scenarioColors['Conservador'];
                        const ehBase = baseScenario === s.name;
                        // Margem em reais: "de cada R$ 100". Sem receita não há o que dizer.
                        const sobra = Math.round(Math.abs(s.margem) * 10) / 10;
                        return (
                            <div key={s.name} className={clsx("p-5 rounded-2xl border flex flex-col", colors.bg, ehBase ? 'border-brand-orange ring-2 ring-brand-orange' : colors.border)}>
                                {ehBase && (
                                    <p className="mb-2"><span className="px-2.5 py-1 rounded-full text-xs font-bold bg-brand-orange text-white">Cenário base</span></p>
                                )}
                                <div className="flex items-center justify-between mb-1">
                                    <span className={clsx("text-lg font-extrabold", colors.text)}>{s.name}</span>
                                    <span className={clsx("px-2.5 py-1 rounded-full text-xs font-bold", colors.badge, colors.text)}>
                                        {s.crescimento === null ? 'pela meta' : `${formatPercentage(s.crescimento, 1)} crescimento`}
                                    </span>
                                </div>
                                <p className="text-sm text-gray-600 mb-4">{FRASE_DO_CENARIO[s.name]}</p>
                                <div className="space-y-3">
                                    <div>
                                        <p className="text-xs text-gray-500">Receita Líquida Projetada</p>
                                        <p className="text-xl font-extrabold text-gray-900">{formatCurrency(s.receita, true)}</p>
                                    </div>
                                    <div className="flex gap-4">
                                        <div className="flex-1">
                                            <p className="text-xs text-gray-500">EBITDA</p>
                                            <p className={clsx("text-base font-bold", s.ebitda >= 0 ? 'text-emerald-600' : 'text-red-500')}>{formatCurrency(s.ebitda, true)}</p>
                                        </div>
                                        <div className="flex-1">
                                            <p className="text-xs text-gray-500">Margem EBITDA</p>
                                            <p className={clsx("text-base font-bold", s.margem >= 15 ? 'text-emerald-600' : s.margem >= 5 ? 'text-amber-600' : 'text-red-500')}>{formatPercentage(s.margem, 1)}</p>
                                        </div>
                                    </div>
                                    {/* Barra visual de margem */}
                                    <div>
                                        <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
                                            <div className={clsx("h-full rounded-full transition-all", s.margem >= 15 ? 'bg-emerald-500' : s.margem >= 5 ? 'bg-amber-500' : 'bg-red-400')} style={{ width: `${Math.min(Math.max(s.margem, 0), 50) * 2}%` }} />
                                        </div>
                                    </div>
                                    {s.receita > 0 && (
                                        <p className="text-sm text-gray-700">
                                            De cada R$ 100 que entram, {s.margem >= 0 ? 'sobram' : 'faltam'} R$ {sobra.toLocaleString('pt-BR')} na operação.
                                        </p>
                                    )}
                                </div>
                                <div className="mt-4 pt-4 border-t border-black/5 flex flex-col gap-2 no-print">
                                    {ehBase ? (
                                        <p className="text-sm font-semibold text-gray-800">É este que o resto do plano usa.</p>
                                    ) : (
                                        <button type="button" onClick={() => usarComoBase(s.name)}
                                            className="px-4 py-2 text-sm font-semibold text-white bg-brand-orange rounded-xl hover:bg-orange-700 transition-colors shadow-sm">
                                            Usar o {s.name} como base
                                        </button>
                                    )}
                                    <button type="button" onClick={() => irAteOCenario(s.name)} className="text-sm font-semibold text-brand-blue hover:underline text-left">
                                        Ver e editar o {s.name}
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </section>

            {/* O quadro "De onde vem a receita" mora em Fechar a meta; aqui fica o resultado, em qualquer modo. */}
            <ResultadoDaMeta onIrPara={onIrPara} comFaixa />

            <div data-guia="orc-abas" className="no-print bg-white p-4 rounded-2xl shadow-sm border border-gray-100">
                <p id="abas-dos-cenarios" className="text-sm font-semibold text-gray-700 mb-2">Veja e edite um cenário por vez:</p>
                <div role="tablist" aria-labelledby="abas-dos-cenarios" className="flex flex-wrap gap-2">
                    {CENARIOS.map(nome => (
                        <button key={nome} type="button" role="tab" id={`aba-${nome}`} aria-selected={cenarioAberto === nome} aria-controls={`cenario-${nome}`}
                            onClick={() => setCenarioEscolhido(nome)}
                            className={clsx("px-4 py-2 text-sm font-semibold rounded-xl border transition-colors",
                                cenarioAberto === nome ? 'bg-brand-blue text-white border-brand-blue' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50')}>
                            {nome}{baseScenario === nome ? ' (base)' : ''}
                        </button>
                    ))}
                </div>
                <p className="text-xs text-gray-500 mt-2">Os três continuam salvos e calculados; a impressão sai com os três.</p>
            </div>

            {CENARIOS.map(scenarioName => (
                <div key={scenarioName} id={`cenario-${scenarioName}`} role="tabpanel" aria-labelledby={`aba-${scenarioName}`} hidden={cenarioAberto !== scenarioName}
                    className={clsx("bg-white p-6 rounded-2xl shadow-sm border border-gray-100 space-y-4 scroll-mt-4", cenarioAberto !== scenarioName && 'cenario-fora-da-aba')}>
                    <div className="flex flex-wrap items-center gap-3">
                        <h2 className={clsx("text-2xl font-extrabold", scenarioColors[scenarioName]?.text || 'text-blue-700')}>{`Cenário ${scenarioName}`}</h2>
                        {baseScenario === scenarioName && <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-brand-orange text-white">Cenário base</span>}
                    </div>
                    
                    <div data-guia="orc-modo" className="flex items-center gap-4 no-print">
                        <label className="text-sm font-medium">Modo de projeção:</label>
                        <div className="flex rounded-md shadow-sm">
                            <button onClick={() => updateScenarioInputMode(scenarioName, 'percentage')} className={clsx("px-3 py-1 text-sm font-semibold rounded-l-md", planData.scenariosInputMode[scenarioName] === 'percentage' ? 'bg-brand-orange text-white' : 'bg-gray-200 text-gray-700')}>% Crescimento</button>
                            <button onClick={() => updateScenarioInputMode(scenarioName, 'manual')} className={clsx("px-3 py-1 text-sm font-semibold", planData.scenariosInputMode[scenarioName] === 'manual' ? 'bg-brand-orange text-white' : 'bg-gray-200 text-gray-700')}>Manual</button>
                            <button onClick={() => updateScenarioInputMode(scenarioName, 'meta')} className={clsx("px-3 py-1 text-sm font-semibold rounded-r-md", planData.scenariosInputMode?.[scenarioName] === 'meta' ? 'bg-brand-orange text-white' : 'bg-gray-200 text-gray-700')}>Partir da meta</button>
                        </div>
                    </div>

                    {planData.scenariosInputMode?.[scenarioName] === 'meta' && (
                        <div className="space-y-4">
                            <p className="text-sm text-gray-600">
                                {planoDeCliente
                                    ? 'A receita deste cenário passa a ser a meta de receita do plano.'
                                    : 'A receita deste cenário passa a ser a sua meta de receita.'}
                            </p>
                            <PonteDaMeta cenario={scenarioName} onIrPara={onIrPara} />
                            <DescidaDaMeta cenario={scenarioName} onIrPara={onIrPara} />
                            <FechamentoDaMeta cenario={scenarioName} onIrPara={onIrPara} />
                        </div>
                    )}

                    {planData.scenariosInputMode[scenarioName] === 'percentage' && (
                        <div className="bg-gray-50 p-4 rounded-lg border space-y-4">
                            <div className="flex flex-wrap items-center gap-3">
                                <div>
                                    <label className="block text-xs font-medium text-gray-500 text-center">Crescimento Base</label>
                                    <div className="relative mt-1">
                                        <CurrencyInput
                                            value={scenarios2026[scenarioName].growthPercentage ?? null}
                                            onChange={(v) => updateScenarioGrowthPercentage(scenarioName, v)}
                                            className="w-28 p-2 text-center border border-gray-300 rounded-xl focus:ring-brand-orange focus:border-brand-orange bg-white text-gray-900"
                                        />
                                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500">%</span>
                                    </div>
                                </div>
                                <div className="text-2xl font-light text-gray-500 pt-4">+</div>
                                <div>
                                    <label className="block text-xs font-medium text-gray-500 text-center">Fator Estratégico</label>
                                    <div className="relative mt-1">
                                        <div className="w-28 p-2 border border-gray-200 rounded-md bg-gray-200 text-center font-bold text-gray-900">
                                            {formatPercentage(planData.analysis.strategicScore.total, 1)}
                                        </div>
                                    </div>
                                </div>
                                <div className="text-2xl font-light text-gray-500 pt-4">+</div>
                                <div>
                                    <label className="block text-xs font-medium text-green-600 text-center">Bônus Produtividade</label>
                                    <div className="relative mt-1">
                                        <div className="w-28 p-2 border border-green-200 rounded-md bg-green-100 text-center font-bold text-green-700">
                                            {formatPercentage(productivityGainFactor, 1)}
                                        </div>
                                    </div>
                                </div>
                                <div className="text-2xl font-light text-gray-500 pt-4">=</div>
                                <div className="flex-1 min-w-[150px]">
                                    <label className="block text-xs font-medium text-brand-blue text-center">Crescimento Total</label>
                                    <div className="relative mt-1">
                                        <div className="w-full p-2 border-2 border-brand-orange rounded-md bg-orange-50 text-center font-bold text-brand-orange text-lg">
                                            {formatPercentage((scenarios2026[scenarioName].growthPercentage || 0) + planData.analysis.strategicScore.total + productivityGainFactor, 1)}
                                        </div>
                                    </div>
                                </div>
                                <div className="flex items-end pb-1">
                                    <button 
                                        onClick={() => {
                                            if(window.confirm(`Isso irá sobrescrever todos os valores manuais deste cenário com base no crescimento ajustado sobre ${anoBase}. Continuar?`)) {
                                                recalculateScenario(scenarioName);
                                            }
                                        }}
                                        className="px-3 py-2 bg-gray-800 text-white text-sm rounded-xl hover:bg-gray-700 transition-colors shadow-sm"
                                        title={`Recalcular com base nos dados atuais de ${anoBase}`}
                                    >
                                        Recalcular Projeção
                                    </button>
                                </div>
                            </div>
                            
                             <div className="p-4 bg-green-50 border border-green-200 rounded-lg mt-4">
                                <div className="flex items-start">
                                    <div className="flex-shrink-0 bg-green-100 p-2 rounded-full text-green-600 mr-3">
                                        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                                            <path d="M13 6a3 3 0 11-6 0 3 3 0 016 0zM18 8a2 2 0 11-4 0 2 2 0 014 0zM14 15a4 4 0 00-8 0v3h8v-3zM6 8a2 2 0 11-4 0 2 2 0 014 0zM16 18v-3a5.972 5.972 0 00-.75-2.906A3.005 3.005 0 0119 15v3h-3zM4.75 12.094A5.973 5.973 0 004 15v3H1v-3a3 3 0 013.75-2.906z" />
                                        </svg>
                                    </div>
                                    <div className="flex-1">
                                        <p className="text-sm font-bold text-green-800">Como o Bônus de Produtividade é calculado:</p>
                                        <p className="text-xs text-green-700 mt-1">O bônus reflete o ganho de eficiência esperado da sua equipe, baseado em 3 fatores:</p>
                                        <div className="grid grid-cols-3 gap-2 mt-2">
                                            <div className="bg-white p-2 rounded border border-green-200 text-center">
                                                <p className="text-[10px] text-gray-500 font-medium">Redução de Turnover</p>
                                                <p className="text-xs text-green-700 mt-0.5">Cada 1pp de redução = 0,5% de ganho (máx. 3%)</p>
                                            </div>
                                            <div className="bg-white p-2 rounded border border-green-200 text-center">
                                                <p className="text-[10px] text-gray-500 font-medium">ROI de Treinamento</p>
                                                <p className="text-xs text-green-700 mt-0.5">Melhoria no ROI de T&D = equipe mais produtiva (máx. 3%)</p>
                                            </div>
                                            <div className="bg-white p-2 rounded border border-green-200 text-center">
                                                <p className="text-[10px] text-gray-500 font-medium">Investimento em T&D</p>
                                                <p className="text-xs text-green-700 mt-0.5">% da folha investido em capacitação (máx. 2%)</p>
                                            </div>
                                        </div>
                                        <p className="text-xs text-green-600 mt-2 font-medium">Resultado: {formatPercentage(productivityGainFactor)} de ganho estimado por colaborador, já incluído no Crescimento Total acima.</p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}
                    
                    {renderBudgetTable(scenarioName)}

                    <div className="mt-6 p-4 bg-blue-50 border border-blue-200 text-blue-800 rounded-2xl no-print">
                        <p className="font-bold">Como funciona a projeção?</p>
                        <p className="text-sm mt-1">
                           No modo <strong>% Crescimento</strong>, o sistema projeta {anoPlano} aplicando o "Crescimento Ajustado" sobre os dados de {anoBase}. Ao clicar em <strong>Adicionar Custo</strong> ou editar uma célula, o sistema mudará automaticamente para o modo <strong>Manual</strong>, permitindo personalização total.
                        </p>
                    </div>
                    
                    <div data-guia="orc-acoes" className="mt-4">
                        <h3 className="text-lg font-bold text-brand-blue mb-2">Análise e Ações Estratégicas</h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div>
                                <div className="flex justify-between items-center mb-1">
                                    <label className="block text-sm font-medium text-gray-700">Gatilhos de Decisão</label>
                                    <button onClick={() => handleGenerateTriggers(scenarioName)} disabled={isLoading[`triggers-${scenarioName}`]} className="text-xs px-2 py-1 bg-brand-orange text-white rounded hover:opacity-80 disabled:bg-gray-400 no-print">
                                        {isLoading[`triggers-${scenarioName}`] ? 'Gerando...' : 'Sugerir gatilhos de decisão com IA'}
                                    </button>
                                </div>
                                <textarea
                                    value={planData.scenarioRelatedData[scenarioName].decisionTriggers}
                                    onChange={e => updateDecisionTrigger(scenarioName, e.target.value)}
                                    rows={5}
                                    className="w-full p-2 border border-gray-300 rounded-md bg-white text-gray-900"
                                    placeholder={`Ex: NPS > 75; Pipeline 20% acima da meta`}
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700">Ações Estratégicas</label>
                                <textarea
                                    value={planData.scenarioRelatedData[scenarioName].strategicActions}
                                    onChange={e => updateStrategicAction(scenarioName, e.target.value)}
                                    rows={5}
                                    className="w-full p-2 border border-gray-300 rounded-md mt-1 bg-white text-gray-900"
                                    placeholder={`Uma ação por linha. Ex.:\nAcelerar contratações em vendas\nAumentar a verba de marketing`}
                                />
                                <LevarParaOPlano cenario={scenarioName} onIrPara={onIrPara} />
                            </div>
                             <div className="md:col-span-2 bg-gray-50 p-4 rounded-lg border">
                                <div className="flex flex-wrap gap-4 justify-between items-center">
                                    <div>
                                        <h4 className="font-bold text-sm text-gray-800">Análise do Cenário com IA</h4>
                                        <p className="text-xs text-gray-500">Isto não cria ações; para ações, use o botão acima.</p>
                                    </div>
                                    <button onClick={() => handleGenerateAnalysis(scenarioName)} disabled={isLoading[`analysis-${scenarioName}`]} className="text-xs px-2 py-1 bg-brand-orange text-white rounded hover:opacity-80 disabled:bg-gray-400 no-print">
                                        {isLoading[`analysis-${scenarioName}`] ? 'Analisando...' : 'Explicar o efeito da nota estratégica com IA'}
                                    </button>
                                </div>
                                <div className="mt-2 text-xs text-gray-700 whitespace-pre-wrap bg-white p-3 rounded-md min-h-[70px] border">
                                    {planData.scenarioRelatedData[scenarioName].scenarioAnalysis || "Clique no botão para que a IA explique como a sua nota estratégica influencia este cenário."}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            ))}
        </div>
    );
};

export default ScenarioPlanning;
