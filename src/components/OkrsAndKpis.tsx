

import React, { useMemo, useState } from 'react';
import { usePlan } from '../hooks/usePlanData';
import { MONTH_LABELS } from '../types';
import type { ActionPlanItem, OKR, KeyResult, KPI, Month, OkrsAndKpis, View } from '../types';
import { formatCurrency, formatNumber, formatPercentage } from '../utils/formatters';
import CurrencyInput from './shared/CurrencyInput';
import clsx from 'clsx';
import ComoSeConecta, { type IrPara } from './shared/ComoSeConecta';
import { ehAcumuladoNoAno, ORIGENS_AINDA_NAO_MEDIDAS, RealizadoDoAno, faltasParaMontar, progressoDoResultado, vendasEClientesDivergem, okrsDasMetasDoPlano, realizadoDoAnoDoPlano, realizadoDoResultado, resultadosDesatualizados, ResultadoDesatualizado, SETORES_DO_OKR } from '../utils/calculos/okrsDasMetas';
import { metaSegura, totalDoAno } from '../utils/calculos/orcamentoPelaMeta';
import { ehIndicadorDoKpi, indicadorMedidoNoAnoDoPlano, INDICADORES_DO_KPI, realDoAnoBase, realizadoDoIndicador } from '../utils/calculos/indicadoresDosKpis';

type KpiDepartment = keyof OkrsAndKpis['kpis'];

const getUnitFormatter = (unit: KeyResult['unit']) => {
    switch (unit) {
        case 'currency': return (v: number | undefined) => formatCurrency(v, true);
        case 'percentage': return (v: number | undefined) => formatPercentage(v);
        default: return (v: number | undefined) => formatNumber(v, true);
    }
};

const numeroFinito = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

// Valor inteiro no aviso da meta: o formato compacto ("1,5M") esconderia uma mudança de 1.500.000 para 1.540.000.
const valorPorExtenso = (unit: KeyResult['unit'], v: number) =>
    unit === 'currency' ? formatCurrency(v) : unit === 'percentage' ? formatPercentage(v, 2) : formatNumber(v);

const KeyResultRow: React.FC<{
    okrId: string;
    kr: KeyResult;
    onUpdate: (okrId: string, krId: string, field: keyof Omit<KeyResult, 'id'>, value: string) => void;
    onRemove: (okrId: string, krId: string) => void;
    onIrPara?: (v: View) => void;
    onNovaAcao: (okrId: string, krId: string) => void;
    aviso?: ResultadoDesatualizado;
    onAtualizar?: (krId: string) => void;
    /** O acumulado do Lançar o mês, quando o resultado é de faturamento, lucro ou margem e há mês lançado. */
    realizado?: { valor: number; ateMes: Month } | null;
    /** Ações do Plano de Ação ligadas a este resultado. */
    acoes?: ActionPlanItem[];
    anoPlano?: number;
}> = ({ okrId, kr, onUpdate, onRemove, onIrPara, onNovaAcao, aviso, onAtualizar, realizado, acoes = [], anoPlano }) => {
    // Valor gravado que não é número finito (vazio, NaN, objeto estranho) conta como vazio.
    const atualDigitado = numeroFinito(kr.currentValue);
    // O digitado vence; vazio, vale o realizado lançado só para a barra (não grava no plano).
    const usaRealizado = atualDigitado === null && !!realizado;
    const progress = progressoDoResultado(kr, usaRealizado ? realizado!.valor : atualDigitado);
    const acumulado = ehAcumuladoNoAno(kr);
    const origemSumiu = aviso?.tipo === 'sumiu';

    return (
        <div data-guia="okr-resultado" className="space-y-2 py-3 border-t border-gray-200">
            <div className="flex justify-between items-center">
                <input
                    type="text"
                    value={kr.name}
                    title={kr.name}
                    onChange={(e) => onUpdate(okrId, kr.id, 'name', e.target.value)}
                    className="w-full text-sm font-medium text-gray-700 bg-transparent border-0 focus:ring-1 focus:ring-brand-orange rounded-md"
                />
                 <button onClick={() => onRemove(okrId, kr.id)} className="text-red-400 hover:text-red-600 text-lg">&times;</button>
            </div>
            {kr.origemDaMeta && !origemSumiu && (
                <div className="flex items-center gap-2 text-xs">
                    <span className="px-2 py-0.5 rounded-full bg-blue-50 text-brand-blue font-semibold">vem da meta</span>
                    {onIrPara && (
                        <button type="button" onClick={() => onIrPara('goal-setting')} className="text-brand-orange font-semibold hover:underline">ver em Metas</button>
                    )}
                </div>
            )}
            {/* Origem que sumiu não tem "Atualizar": não há número novo; o aluno edita ou apaga o resultado. */}
            {origemSumiu && (
                <p className="text-xs bg-amber-50 border border-amber-200 rounded-md px-2 py-1 text-amber-900">A meta de onde este número veio não existe mais</p>
            )}
            {aviso && !origemSumiu && aviso.agora !== null && (
                <div className="flex flex-wrap items-center gap-2 text-xs bg-amber-50 border border-amber-200 rounded-md px-2 py-1">
                    <span className="text-amber-900">
                        {aviso.tipo === 'semOrigem' || aviso.era === null
                            ? <>A meta hoje dá {valorPorExtenso(kr.unit, aviso.agora)}; este resultado está com {aviso.digitado !== null ? valorPorExtenso(kr.unit, aviso.digitado) : 'o alvo vazio'}</>
                            : <>A meta mudou: era {valorPorExtenso(kr.unit, aviso.era)}, agora {valorPorExtenso(kr.unit, aviso.agora)}
                                {aviso.digitado !== null && <> (você digitou {valorPorExtenso(kr.unit, aviso.digitado)})</>}</>}
                    </span>
                    {onAtualizar && (
                        <button type="button" onClick={() => onAtualizar(kr.id)} className="text-brand-orange font-semibold hover:underline">Atualizar</button>
                    )}
                </div>
            )}
            {/* Rotatividade é "quanto menos, melhor": sem início, a barra partiria de zero e mentiria o progresso. */}
            {kr.origemDaMeta === 'turnover' && kr.startValue == null ? (
                <p data-guia="okr-progresso" className="text-xs text-gray-500">informe o início para ver o progresso</p>
            ) : (
                <div data-guia="okr-progresso" className="flex items-center space-x-2">
                    <div className="w-full bg-gray-200 rounded-full h-2.5">
                        <div className="bg-brand-orange h-2.5 rounded-full" style={{ width: `${progress}%` }}></div>
                    </div>
                    <span className="text-xs font-semibold text-brand-orange">{Math.round(progress)}%</span>
                </div>
            )}
            {realizado && (usaRealizado ? (
                <p className="text-xs text-gray-700">
                    <span className="font-semibold">{valorPorExtenso(kr.unit, realizado.valor)}</span>{' '}
                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-semibold">vem do Lançar o mês (até {MONTH_LABELS[realizado.ateMes].toLowerCase()})</span>
                </p>
            ) : (
                <p className="text-xs text-gray-500">
                    o Lançar o mês mostra {valorPorExtenso(kr.unit, realizado.valor)} (até {MONTH_LABELS[realizado.ateMes].toLowerCase()}){' '}
                    {onIrPara && <button type="button" onClick={() => onIrPara('dre-comparison')} className="text-brand-orange font-semibold hover:underline">Abrir Lançar o mês</button>}
                </p>
            ))}
            {!realizado && typeof kr.origemDaMeta === 'string' && ORIGENS_AINDA_NAO_MEDIDAS.has(kr.origemDaMeta) && (
                <p className="text-xs text-gray-500">Realizado: ainda não medido em {anoPlano} (o Lançar o mês não guarda clientes nem ticket).</p>
            )}
            {/* Duas colunas: em quatro, o cartão estreito cortava "1.572.000" e o nome da unidade. */}
            <div data-guia="okr-resultado-numeros" className="grid grid-cols-2 gap-2 text-xs">
                <div>
                    <label className="font-semibold text-gray-500">Unidade</label>
                    <select value={kr.unit} onChange={(e) => onUpdate(okrId, kr.id, 'unit', e.target.value)} className="w-full p-1 border-gray-300 rounded-md">
                        <option value="number">Número</option>
                        <option value="currency">Moeda</option>
                        <option value="percentage">Percentual</option>
                    </select>
                </div>
                 <div>
                    {/* No acumulado do ano o início gravado é o ano passado: fica à vista, mas o progresso parte do zero. */}
                    <label className="font-semibold text-gray-500">{acumulado ? 'Ano passado' : 'Início'}</label>
                    <CurrencyInput value={numeroFinito(kr.startValue)} onChange={(v) => onUpdate(okrId, kr.id, 'startValue', v)} className="w-full p-1 border border-gray-300 rounded-md text-sm"/>
                 </div>
                 <div>
                    <label className="font-semibold text-gray-500">Atual</label>
                    <CurrencyInput value={atualDigitado} onChange={(v) => onUpdate(okrId, kr.id, 'currentValue', v)} className="w-full p-1 border border-gray-300 rounded-md text-sm"/>
                 </div>
                 <div>
                    <label className="font-semibold text-gray-500">Meta</label>
                     <CurrencyInput value={numeroFinito(kr.targetValue)} onChange={(v) => onUpdate(okrId, kr.id, 'targetValue', v)} className="w-full p-1 border border-gray-300 rounded-md text-sm"/>
                 </div>
            </div>
            {acoes.length > 0 && (
                <div className="text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-gray-600">Ações ({acoes.length})</span>
                        {onIrPara && <button type="button" onClick={() => onIrPara('action-plan')} className="text-brand-orange font-semibold hover:underline">Ver no Plano de Ação</button>}
                    </div>
                    <ul className="mt-1 space-y-0.5">
                        {acoes.map(a => (
                            <li key={a.id} className="flex justify-between gap-2">
                                <span className="text-gray-700 truncate">{typeof a.what === 'string' && a.what.trim() ? a.what : '(ação sem nome)'}</span>
                                <span className="text-gray-500 flex-shrink-0">{typeof a.status === 'string' ? a.status : ''}</span>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
            <button type="button" data-guia="okr-nova-acao" onClick={() => onNovaAcao(okrId, kr.id)} className="text-xs text-brand-orange font-semibold hover:text-orange-700">+ Ação para este resultado</button>
        </div>
    );
};

const KpiDashboard: React.FC<{ realizadoDoAno: RealizadoDoAno | null }> = ({ realizadoDoAno }) => {
    const { planData, summary2025, addKpi, updateKpi, removeKpi, anoPlano, anoBase } = usePlan();
    const [activeTab, setActiveTab] = useState<KpiDepartment>('financeiro');
    const TABS: { id: KpiDepartment; label: string; }[] = [
        { id: 'financeiro', label: 'Financeiro' }, { id: 'comercial', label: 'Comercial' }, { id: 'pessoas', label: 'Pessoas' }, { id: 'operacoes', label: 'Operações' }
    ];

    return (
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 hover:shadow-md transition-shadow duration-300">
             <div className="border-b border-gray-200 overflow-x-auto">
                <nav data-guia="okr-kpi-abas" className="-mb-px flex space-x-8" aria-label="Tabs">
                    {TABS.map(tab => (
                        <button key={tab.id} onClick={() => setActiveTab(tab.id)} className={clsx("whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm", activeTab === tab.id ? 'border-brand-orange text-brand-orange' : 'border-transparent text-gray-500 hover:text-gray-700')}>
                            {tab.label}
                        </button>
                    ))}
                </nav>
            </div>
            <div className="mt-4 overflow-x-auto">
                 <table className="min-w-full divide-y divide-gray-200">
                     <thead className="bg-gray-50">
                        <tr>
                            <th data-guia="okr-kpi-indicador" className="px-4 py-2 text-left font-medium text-gray-600 w-2/5">Indicador (KPI)</th>
                            <th className="px-4 py-2 text-center font-medium text-gray-600">Unidade</th>
                            <th data-guia="okr-kpi-ligar" className="px-4 py-2 text-left font-medium text-gray-600">Ligar a um número do sistema</th>
                            <th data-guia="okr-kpi-real" className="px-4 py-2 text-right font-medium text-gray-600">Real {anoBase}</th>
                            <th data-guia="okr-kpi-realizado" className="px-4 py-2 text-right font-medium text-gray-600">Realizado até agora em {anoPlano}</th>
                            <th data-guia="okr-kpi-meta" className="px-4 py-2 text-right font-medium text-gray-600">Meta {anoPlano}</th>
                            <th></th>
                        </tr>
                     </thead>
                     <tbody className="bg-white divide-y divide-gray-200">
                        {planData.okrsAndKpis.kpis[activeTab].map(kpi => {
                            const formatter = getUnitFormatter(kpi.unit);
                            // Indicador gravado fora da lista conta como não ligado: o KPI abre como antes.
                            const ligado = ehIndicadorDoKpi(kpi.indicador) ? kpi.indicador : null;
                            const real = ligado ? realDoAnoBase(ligado, summary2025) : null;
                            const realizado = ligado ? realizadoDoIndicador(ligado, realizadoDoAno) : null;
                            const nome = kpi.name?.trim() || 'KPI';
                            return (
                                <tr key={kpi.id}>
                                    <td><input type="text" value={kpi.name} onChange={e => updateKpi(activeTab, kpi.id, 'name', e.target.value)} className="w-full bg-transparent p-2 border-0 focus:ring-1 focus:ring-brand-orange rounded-md"/></td>
                                    <td className="text-center">
                                         <select value={kpi.unit} onChange={(e) => updateKpi(activeTab, kpi.id, 'unit', e.target.value)} className="p-1 border-gray-300 rounded-md">
                                            <option value="number">Número</option>
                                            <option value="currency">Moeda</option>
                                            <option value="percentage">Percentual</option>
                                        </select>
                                    </td>
                                    <td className="p-2">
                                        <select aria-label={`Ligar ${nome} a um número do sistema`} value={ligado ?? ''}
                                            onChange={(e) => updateKpi(activeTab, kpi.id, 'indicador', e.target.value)} className="p-1 border-gray-300 rounded-md text-sm">
                                            <option value="">Não ligado (digitar)</option>
                                            {INDICADORES_DO_KPI.map(i => <option key={i.id} value={i.id}>{i.nome}</option>)}
                                        </select>
                                    </td>
                                    <td className="text-right p-2 text-gray-600">
                                        {ligado
                                            ? (real !== null
                                                ? <span className="font-semibold" title={`Vem da Coleta de ${anoBase}`}>{formatter(real)}</span>
                                                : <span className="text-xs text-gray-500">não medido em {anoBase}</span>)
                                            : <CurrencyInput value={numeroFinito(kpi.value2025)} onChange={(v) => updateKpi(activeTab, kpi.id, 'value2025', v)}
                                                aria-label={`Real ${anoBase} de ${nome}`} soGravaSeEditou percentual={kpi.unit === 'percentage'}
                                                className="w-full bg-transparent p-2 text-right border-0 focus:ring-1 focus:ring-brand-orange rounded-md"/>}
                                    </td>
                                    <td className="text-right p-2 text-gray-600">
                                        {!ligado
                                            ? <span className="text-xs text-gray-400">ligue a um número do sistema</span>
                                            : realizado !== null && realizadoDoAno?.ultimoMes
                                                ? <span className="font-semibold">{formatter(realizado)} <span className="text-xs font-normal text-gray-500">(até {MONTH_LABELS[realizadoDoAno.ultimoMes].toLowerCase()})</span></span>
                                                : <span className="text-xs text-gray-500">{indicadorMedidoNoAnoDoPlano(ligado) ? `nenhum mês lançado em ${anoPlano}` : `ainda não medido em ${anoPlano}`}</span>}
                                    </td>
                                    <td><CurrencyInput value={numeroFinito(kpi.target2026)} onChange={(v) => updateKpi(activeTab, kpi.id, 'target2026', v)} soGravaSeEditou percentual={kpi.unit === 'percentage'} aria-label={`Meta ${anoPlano} de ${nome}`} className="w-full bg-transparent p-2 text-right border-0 focus:ring-1 focus:ring-brand-orange rounded-md"/></td>
                                    <td className="text-center"><button onClick={() => removeKpi(activeTab, kpi.id)} className="text-red-400 hover:text-red-600">&times;</button></td>
                                </tr>
                            )
                        })}
                     </tbody>
                 </table>
                 <button data-guia="okr-kpi-novo" onClick={() => addKpi(activeTab)} className="mt-2 text-brand-orange font-semibold hover:text-orange-700 text-sm">+ Adicionar KPI</button>
            </div>
        </div>
    );
}

type FiltroDeSetor = 'todos' | 'sem-setor' | NonNullable<OKR['setor']>;

const OkrsAndKpis: React.FC<{ onIrPara?: IrPara }> = ({ onIrPara }) => {
    const { planData, goals2026, summary2025, tracking2026, scenarios2026, baseScenario, taxes, generateOkrKpiSuggestions, mesclarOkrsDasMetas, atualizarResultadosDaMeta, updateOkrDetalhe, adicionarAcaoDoOkr, addOkr, updateOkr, removeOkr, addKeyResult, updateKeyResult, removeKeyResult, anoPlano } = usePlan();
    const [isLoading, setIsLoading] = useState(false);
    const [filtro, setFiltro] = useState<FiltroDeSetor>('todos');
    const temMeta = totalDoAno(metaSegura(goals2026?.financeiras?.metaReceita)) > 0;
    // Só leitura: o aviso compara com o que as metas dão hoje; o alvo só troca no clique em "Atualizar".
    const projecaoBase = scenarios2026?.[baseScenario]?.projection;
    const desatualizados = useMemo(() => resultadosDesatualizados(planData.okrsAndKpis.okrs,
        okrsDasMetasDoPlano({ planData, goals2026 }, anoPlano, summary2025?.turnoverPercent, projecaoBase)), [planData, goals2026, anoPlano, summary2025, projecaoBase]);
    const faltas = useMemo(() => faltasParaMontar({ planData, goals2026 }, projecaoBase), [planData, goals2026, projecaoBase]);
    const avisoDe = (okrId: string, krId: string) => desatualizados.find(d => d.okrId === okrId && d.krId === krId);
    // "Atualizar todos" conta só quem tem número novo: origem que sumiu não atualiza.
    const atualizaveis = desatualizados.filter(d => d.tipo !== 'sumiu').length;
    // Lista gravada pode ter item nulo: só entra ação com id e ligada a um resultado.
    const acoesLigadas = (Array.isArray(planData.actionPlan) ? planData.actionPlan : [])
        .filter((a): a is ActionPlanItem => !!a && typeof a === 'object' && typeof a.id === 'string' && typeof a.keyResultId === 'string');
    const realizadoDoAno = useMemo(() => realizadoDoAnoDoPlano(tracking2026, scenarios2026?.[baseScenario]?.projection, taxes),
        [tracking2026, scenarios2026, baseScenario, taxes]);
    const realizadoDe = (kr: KeyResult) => {
        const valor = realizadoDoResultado(kr, realizadoDoAno);
        return valor !== null && realizadoDoAno?.ultimoMes ? { valor, ateMes: realizadoDoAno.ultimoMes } : null;
    };
    const okrsVisiveis = planData.okrsAndKpis.okrs.filter(o =>
        filtro === 'todos' ? true : filtro === 'sem-setor' ? !o.setor : o.setor === filtro);

    const handleGenerate = async () => {
        setIsLoading(true);
        await generateOkrKpiSuggestions();
        setIsLoading(false);
    };

    return (
        <div className="space-y-8">
            <header className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 gradient-border">
                <h1 className="text-3xl font-extrabold text-gray-900 tracking-tight">OKRs e KPIs</h1>
                <p className="text-gray-500 mt-2">
                    Defina os seus objetivos e resultados-chave (OKRs) e acompanhe os seus indicadores (KPIs).
                </p>
            </header>

            <ComoSeConecta
                paraQueServe="O que cada setor precisa entregar para a meta acontecer."
                vemDe={[{ texto: 'a meta de faturamento e a descida da meta (leads, vendas, verba e vendedores)', view: 'goal-setting', rotuloDoAtalho: 'Ver Metas' }]}
                vaiPara={[{ texto: 'cada resultado-chave pode virar ações', view: 'action-plan', rotuloDoAtalho: 'Ver Plano de Ação' }]}
                onIrPara={onIrPara}
            />

            <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 hover:shadow-md transition-shadow duration-300">
                 <div className="flex flex-wrap justify-between items-center gap-2 border-b pb-2">
                    <h2 className="text-lg font-bold text-gray-900">OKRs Estratégicos {anoPlano}</h2>
                    <div className="flex flex-wrap gap-2">
                        <button type="button" data-guia="okr-montar" onClick={() => { mesclarOkrsDasMetas(); setFiltro('todos'); }} disabled={!temMeta} className="flex items-center px-4 py-2 text-sm font-semibold text-brand-orange bg-white border border-brand-orange rounded-xl hover:bg-orange-50 transition-colors disabled:text-gray-400 disabled:border-gray-300 disabled:bg-white">
                            Montar a partir das metas
                        </button>
                        {atualizaveis > 0 && (
                            <button type="button" data-guia="okr-atualizar-todos" onClick={() => atualizarResultadosDaMeta()} className="flex items-center px-4 py-2 text-sm font-semibold text-amber-900 bg-amber-50 border border-amber-300 rounded-xl hover:bg-amber-100 transition-colors">
                                Atualizar todos ({atualizaveis})
                            </button>
                        )}
                        <button data-guia="okr-ia" onClick={handleGenerate} disabled={isLoading} className="flex items-center px-4 py-2 text-sm font-semibold text-white bg-brand-orange rounded-xl hover:bg-orange-700 shadow-md shadow-orange-200 btn-glow transition-colors shadow-sm disabled:bg-gray-400">
                            {isLoading ? 'Gerando...' : 'Gerar sugestões com IA'}
                        </button>
                    </div>
                </div>
                {faltas.length > 0 && (
                    <ul className="mt-2 space-y-1 text-sm text-gray-600">
                        {faltas.map(f => (
                            <li key={f.falta}>
                                Não deu para montar: {f.itens.join(', ')} (falta preencher {f.falta}).{' '}
                                {onIrPara && <button type="button" onClick={() => onIrPara(f.view, f.aba)} className="text-brand-orange font-semibold hover:underline">Preencher</button>}
                            </li>
                        ))}
                    </ul>
                )}
                {!temMeta && (
                    <p className="mt-2 text-sm text-gray-600">
                        Para montar os objetivos pelas metas, defina a meta de faturamento primeiro.{' '}
                        {onIrPara && <button type="button" onClick={() => onIrPara('goal-setting')} className="text-brand-orange font-semibold hover:underline">Ir para Metas</button>}
                    </p>
                )}
                <div data-guia="okr-filtro" className="mt-3 flex items-center gap-2 text-sm">
                    <label htmlFor="filtro-setor-okr" className="text-gray-600">Filtrar por setor</label>
                    <select id="filtro-setor-okr" value={filtro} onChange={e => setFiltro(e.target.value as FiltroDeSetor)} className="p-1 border border-gray-300 rounded-md bg-white">
                        <option value="todos">Todos</option>
                        {SETORES_DO_OKR.map(s => <option key={s.id} value={s.id}>{s.nome}</option>)}
                        <option value="sem-setor">Sem setor</option>
                    </select>
                </div>
                <div className="mt-4 grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-6">
                    {okrsVisiveis.map(okr => (
                        <div key={okr.id} className="bg-gray-50 p-4 rounded-lg border border-gray-200 space-y-2">
                            <div data-guia="okr-objetivo" className="flex justify-between items-start">
                                <textarea value={okr.objective} onChange={e => updateOkr(okr.id, e.target.value)} rows={2} className="w-full font-bold text-brand-blue bg-transparent border-0 focus:ring-1 focus:ring-brand-orange rounded-md resize-none" />
                                <button onClick={() => removeOkr(okr.id)} className="text-red-400 hover:text-red-600 text-2xl font-bold">&times;</button>
                            </div>
                            <div data-guia="okr-setor-e-dono" className="grid grid-cols-2 gap-2 text-xs">
                                <label className="font-semibold text-gray-500">
                                    <span>Setor</span>
                                    <select aria-label="Setor do objetivo" value={okr.setor ?? ''} onChange={e => {
                                        updateOkrDetalhe(okr.id, 'setor', e.target.value);
                                        // Com filtro ligado, o cartão sumiria da tela ao mudar de setor.
                                        if (filtro !== 'todos') setFiltro('todos');
                                    }} className="mt-0.5 w-full p-1 border border-gray-300 rounded-md bg-white font-normal">
                                        <option value="">Sem setor</option>
                                        {SETORES_DO_OKR.map(s => <option key={s.id} value={s.id}>{s.nome}</option>)}
                                    </select>
                                </label>
                                <label className="font-semibold text-gray-500">
                                    <span>Quem cuida</span>
                                    <input type="text" aria-label="Responsável" maxLength={200} value={okr.responsavel ?? ''} placeholder="Nome"
                                        onChange={e => updateOkrDetalhe(okr.id, 'responsavel', e.target.value)}
                                        onBlur={e => { const limpo = e.target.value.trim(); if (limpo !== (okr.responsavel ?? '')) updateOkrDetalhe(okr.id, 'responsavel', limpo); }}
                                        className="mt-0.5 w-full p-1 border border-gray-300 rounded-md bg-white font-normal" />
                                </label>
                            </div>
                            {(() => {
                                const d = vendasEClientesDivergem(okr);
                                return d && (
                                    <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-md p-2">
                                        Vendas no ano ({valorPorExtenso('number', d.vendas)}) e clientes novos ({valorPorExtenso('number', d.clientes)}) não batem: cada venda deveria ser um cliente novo. Confira as metas comerciais × o funil.{' '}
                                        {onIrPara && <button type="button" onClick={() => onIrPara('goal-setting')} className="text-brand-orange font-semibold hover:underline">Ver metas × funil</button>}
                                    </p>
                                );
                            })()}
                            {okr.origem === 'metas' && okr.keyResults.length === 0 && (
                                <p className="text-xs text-gray-500">Acrescente um resultado para este setor.</p>
                            )}
                            {okr.keyResults.map(kr => <KeyResultRow key={kr.id} okrId={okr.id} kr={kr} onUpdate={updateKeyResult} onRemove={removeKeyResult} onIrPara={onIrPara}
                                onNovaAcao={(o, k) => { if (adicionarAcaoDoOkr(o, k)) onIrPara?.('action-plan'); }}
                                aviso={avisoDe(okr.id, kr.id)} onAtualizar={krId => atualizarResultadosDaMeta([krId])} realizado={realizadoDe(kr)}
                                acoes={acoesLigadas.filter(a => a.okrId === okr.id && a.keyResultId === kr.id)} anoPlano={anoPlano}/>)}
                            <button data-guia="okr-novo-resultado" onClick={() => addKeyResult(okr.id)} className="text-sm text-brand-orange font-semibold hover:text-orange-700">+ Adicionar resultado-chave</button>
                        </div>
                    ))}
                </div>
                 <button data-guia="okr-novo-objetivo" onClick={() => addOkr(filtro === 'todos' || filtro === 'sem-setor' ? undefined : filtro)} className="mt-4 text-brand-orange font-semibold hover:text-orange-700">+ Adicionar Objetivo</button>
            </div>

             <div>
                <h2 data-guia="okr-kpi-painel" className="text-lg font-bold text-gray-900 mb-4">Painel de KPIs {anoPlano}</h2>
                <KpiDashboard realizadoDoAno={realizadoDoAno} />
             </div>
        </div>
    );
};

export default OkrsAndKpis;
