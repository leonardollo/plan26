
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { usePlan } from '../hooks/usePlanData';
import { AcaoSugerida, ActionPlanItem, ActionPlanStatus, ActionPlanCategory, ActionPlanPriority, Investimento2026, MONTHS, MONTH_LABELS, Month, OKR } from '../types';
import { formatCurrency, formatNumber, formatPercentage } from '../utils/formatters';
import CurrencyInput from './shared/CurrencyInput';
import clsx from 'clsx';
import ComoSeConecta, { IrPara } from './shared/ComoSeConecta';
import { SETORES_DO_OKR } from '../utils/calculos/okrsDasMetas';
import { coberturaDasMetas, ResultadoNaCobertura } from '../utils/calculos/coberturaDasMetas';
import { CAMPOS_DA_ACAO_SUGERIDA, type AcaoParaResultado } from '../utils/acoesSugeridas';
import { iaConfigurada, sugerirAcoesParaResultados } from '../services/geminiService';

// Mesmo teto da validação: no máximo 15 ações por pedido, então no máximo 15 resultados vão à IA de uma vez.
const RESULTADOS_POR_PEDIDO = 15;

const escreverMeta = (r: ResultadoNaCobertura) => r.meta === null ? '' :
    ` (meta: ${r.unidade === 'currency' ? formatCurrency(r.meta) : r.unidade === 'percentage' ? formatPercentage(r.meta) : formatNumber(r.meta)})`;

/**
 * "As metas estão cobertas?": cada resultado-chave com quantas ações o atendem; os sem ação em destaque, com a IA
 * propondo ações (aceite uma a uma, já ligadas ao resultado).
 */
const CoberturaDasMetas: React.FC<{ onIrPara?: IrPara }> = ({ onIrPara }) => {
    const { planData, anoPlano, anoBase, adicionarAcaoSugeridaAoResultado } = usePlan();
    const cobertura = useMemo(() => coberturaDasMetas(planData.okrsAndKpis?.okrs, planData.actionPlan),
        [planData.okrsAndKpis?.okrs, planData.actionPlan]);
    const [propostas, setPropostas] = useState<(AcaoParaResultado & { chave: string })[]>([]);
    const [pedindo, setPedindo] = useState(false);
    const [erro, setErro] = useState('');
    const [semChave, setSemChave] = useState(false);
    const [adicionadas, setAdicionadas] = useState(0);
    const geracao = useRef(0);
    // Trocar de ano descarta as propostas e a resposta que ainda estava a caminho.
    useEffect(() => {
        geracao.current += 1;
        setPropostas([]); setPedindo(false); setErro(''); setAdicionadas(0);
    }, [anoPlano]);

    const resultadoDe = (okrId: string, krId: string) =>
        cobertura.objetivos.find(o => o.okrId === okrId)?.resultados.find(r => r.krId === krId);
    // Proposta para resultado que sumiu depois do pedido não aparece (e o hook recusaria o aceite).
    const visiveis = propostas.filter(p => resultadoDe(p.okrId, p.keyResultId));
    const temResultados = cobertura.objetivos.some(o => o.resultados.length > 0);

    const pedir = async () => {
        setErro('');
        if (!iaConfigurada(planData.companyProfile)) { setSemChave(true); return; }
        setSemChave(false);
        const minha = ++geracao.current;
        setPedindo(true);
        setPropostas([]);
        try {
            const pedidos = cobertura.semAcao.slice(0, RESULTADOS_POR_PEDIDO).map((r, i) => ({
                ref: `R${i + 1}`, okrId: r.okrId, keyResultId: r.krId, objetivo: r.objetivo, nome: r.nome, unidade: r.unidade, inicio: r.inicio, meta: r.meta,
            }));
            const resposta = await sugerirAcoesParaResultados(pedidos, { perfil: planData.companyProfile }, { anoPlano, anoBase });
            if (minha !== geracao.current) return;
            setPropostas(resposta.map((p, i) => ({ ...p, chave: `${minha}-${i}` })));
            if (resposta.length === 0) setErro('A IA não devolveu nenhuma ação válida. Tente de novo.');
        } catch (e) {
            if (minha !== geracao.current) return;
            setErro(e instanceof Error ? e.message : 'Não foi possível sugerir ações agora.');
        } finally {
            if (minha === geracao.current) setPedindo(false);
        }
    };
    const adicionar = (chave: string) => {
        const p = propostas.find(x => x.chave === chave);
        if (p && adicionarAcaoSugeridaAoResultado(p.acao, p.okrId, p.keyResultId)) setAdicionadas(n => n + 1);
        setPropostas(l => l.filter(x => x.chave !== chave));
    };
    const ignorar = (chave: string) => setPropostas(l => l.filter(x => x.chave !== chave));
    // Um clique para todas as propostas que estão na tela (as mesmas que a pessoa leu). Cada uma passa pela mesma
    // gravação da aceitação uma a uma; a que o plano recusar (resultado apagado) não conta.
    const adicionarTodas = () => {
        const aceitas = visiveis.filter(p => adicionarAcaoSugeridaAoResultado(p.acao, p.okrId, p.keyResultId)).length;
        if (aceitas > 0) setAdicionadas(n => n + aceitas);
        setPropostas([]);
    };

    const semOkr = !(Array.isArray(planData.okrsAndKpis?.okrs) && planData.okrsAndKpis.okrs.length > 0);

    return (
        <section data-guia="aca-cobertura" aria-label="As metas estão cobertas?" className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 space-y-3">
            <h2 className="text-lg font-bold text-gray-900">As metas estão cobertas?</h2>
            {/* O botão da IA vem antes da lista: com 21 resultados embaixo, ninguém o via. */}
            {cobertura.semAcao.length > 0 && (
                <div data-guia="aca-sugerir-ia" className="space-y-2">
                    <p className="text-sm text-gray-700">A IA propõe as ações; você aceita uma a uma ou todas de uma vez.</p>
                    <button type="button" onClick={pedir} disabled={pedindo}
                        className="px-4 py-2 text-sm font-semibold text-white bg-brand-orange rounded-xl hover:bg-orange-700 disabled:bg-gray-400">
                        {pedindo ? 'Pedindo à IA...' : 'Sugerir ações para o que está sem ação'}
                    </button>
                    {cobertura.semAcao.length > RESULTADOS_POR_PEDIDO && (
                        <p className="text-xs text-gray-500">A IA recebe os {RESULTADOS_POR_PEDIDO} primeiros resultados sem ação; peça de novo depois de cobrir estes.</p>
                    )}
                </div>
            )}
            {semChave && (
                <p className="text-sm text-gray-700 bg-gray-50 border border-gray-200 rounded-lg p-3">
                    Para a IA sugerir ações, cole a sua chave em Configurações.{' '}
                    {onIrPara && <button type="button" onClick={() => onIrPara('settings')} className="font-semibold underline">Ir para Configurações</button>}
                </p>
            )}
            {erro && <p role="alert" className="p-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg">{erro}</p>}
            {visiveis.length > 0 && (
                <div aria-label="Ações sugeridas pela IA" role="region" className="p-4 bg-orange-50 border border-orange-200 rounded-xl space-y-3">
                    <h3 className="text-base font-bold text-gray-900">Ações sugeridas pela IA</h3>
                    <p className="text-sm text-gray-600">Nada entra no plano de ação sem o seu clique. Cada ação já vai ligada ao resultado-chave que ela atende.</p>
                    {visiveis.length > 1 && (
                        <div className="flex flex-wrap items-center gap-2">
                            <button type="button" onClick={adicionarTodas}
                                className="px-4 py-2 text-sm font-semibold text-white bg-brand-orange rounded-xl hover:bg-orange-700">{`Adicionar todas (${visiveis.length})`}</button>
                            <span className="text-xs text-gray-600">Leia a lista abaixo antes: as {visiveis.length} ações entram como estão. Depois você edita ou apaga cada uma no plano de ação.</span>
                        </div>
                    )}
                    <ul className="space-y-3">
                        {visiveis.map(({ chave, acao, okrId, keyResultId }) => {
                            const r = resultadoDe(okrId, keyResultId)!;
                            return (
                                <li key={chave} className="p-3 bg-white border border-gray-200 rounded-lg space-y-1">
                                    <p className="text-xs text-gray-500 break-words">Para: {r.objetivo || '(objetivo sem nome)'} › {r.nome || '(resultado sem nome)'}</p>
                                    {/* Texto da IA sempre como texto puro: nunca HTML nem link. */}
                                    <p className="font-semibold text-gray-900 break-words">{acao.what}</p>
                                    {CAMPOS_DA_ACAO_SUGERIDA.filter(([campo]) => campo !== 'what').map(([campo, rotulo]) => {
                                        const valor = acao[campo as keyof AcaoSugerida];
                                        const escrito = campo === 'howMuch'
                                            ? (valor === null ? 'não informado' : formatCurrency(valor as number))
                                            : (valor ? String(valor) : 'não informado');
                                        return <p key={campo} className="text-sm text-gray-700 break-words"><span className="font-medium">{rotulo}:</span> {escrito}</p>;
                                    })}
                                    <div className="flex flex-wrap gap-2 pt-2">
                                        <button type="button" onClick={() => adicionar(chave)}
                                            className="px-3 py-2 text-sm font-semibold text-white bg-brand-blue rounded-lg hover:opacity-90">Adicionar ao plano de ação</button>
                                        <button type="button" onClick={() => ignorar(chave)}
                                            className="px-3 py-2 text-sm font-semibold text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200">Ignorar</button>
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                </div>
            )}
            {semOkr ? (
                <p className="text-sm text-gray-600">
                    Monte os OKRs a partir das metas: cada resultado-chave depois recebe as suas ações.{' '}
                    {onIrPara && <button type="button" onClick={() => onIrPara('okrs-kpis')} className="text-brand-orange font-semibold hover:underline">Ir para OKRs</button>}
                </p>
            ) : !temResultados ? (
                <p className="text-sm text-gray-600">
                    Ainda não há resultados-chave nos OKRs para cobrir com ações.{' '}
                    {onIrPara && <button type="button" onClick={() => onIrPara('okrs-kpis')} className="text-brand-orange font-semibold hover:underline">Ir para OKRs</button>}
                </p>
            ) : (
                <>
                    <p className="text-sm text-gray-600">
                        {cobertura.semAcao.length === 0
                            ? 'Todos os resultados-chave têm pelo menos uma ação.'
                            : `${cobertura.semAcao.length} ${cobertura.semAcao.length === 1 ? 'resultado-chave está' : 'resultados-chave estão'} sem nenhuma ação.`}
                    </p>
                    {/* Recolhida por objetivo: o resumo diz quantos estão sem ação; a lista abre no clique. */}
                    <ul className="space-y-2">
                        {cobertura.objetivos.filter(o => o.resultados.length > 0).map(o => {
                            const sem = o.resultados.filter(r => r.acoes === 0).length;
                            return (
                                <li key={o.okrId}>
                                    <details className="rounded-lg border border-gray-100">
                                        <summary className="cursor-pointer px-2 py-1 text-sm">
                                            <span className="font-semibold text-gray-800">{o.objetivo || '(objetivo sem nome)'}</span>
                                            {': '}
                                            <span className={sem > 0 ? 'text-amber-800 font-semibold' : 'text-gray-600'}>
                                                {sem === 0 ? 'todos com ação' : sem === 1 ? '1 resultado sem ação' : `${sem} resultados sem ação`}
                                            </span>
                                        </summary>
                                        <ul className="mt-1 space-y-1 px-2 pb-2">
                                            {o.resultados.map(r => (
                                                <li key={r.krId} className={clsx('flex justify-between gap-2 text-sm px-2 py-1 rounded-md',
                                                    r.acoes === 0 ? 'bg-amber-50 border border-amber-200 text-amber-900' : 'text-gray-700')}>
                                                    <span className="break-words">{r.nome || '(resultado sem nome)'}{escreverMeta(r)}</span>
                                                    <span className="flex-shrink-0 font-semibold">{r.acoes === 0 ? 'sem ação' : r.acoes === 1 ? '1 ação' : `${r.acoes} ações`}</span>
                                                </li>
                                            ))}
                                        </ul>
                                    </details>
                                </li>
                            );
                        })}
                    </ul>
                </>
            )}
            {cobertura.acoesSemMeta > 0 && (
                <p className="text-sm text-gray-600">
                    {cobertura.acoesSemMeta === 1 ? '1 ação não está ligada' : `${cobertura.acoesSemMeta} ações não estão ligadas`} a nenhuma meta.
                </p>
            )}
            {adicionadas > 0 && (
                <p className="text-sm text-green-800 bg-green-50 border border-green-200 rounded-lg p-3">
                    {adicionadas === 1 ? '1 ação adicionada' : `${adicionadas} ações adicionadas`} ao plano de ação, ligadas aos resultados-chave.
                </p>
            )}
        </section>
    );
};

// --- CONSTANTS ---
const CATEGORIES: ActionPlanCategory[] = ['Comercial', 'Financeiro', 'Pessoas', 'Operacional', 'Marketing', 'Estratégico'];
const PRIORITIES: ActionPlanPriority[] = ['Alta', 'Média', 'Baixa'];
const STATUSES: ActionPlanStatus[] = ['Não Iniciado', 'Em Andamento', 'Concluído', 'Atrasado'];

const categoryConfig: Record<ActionPlanCategory, { color: string; bg: string; border: string; icon: string }> = {
    'Comercial': { color: 'text-blue-700', bg: 'bg-blue-50', border: 'border-blue-200', icon: '📊' },
    'Financeiro': { color: 'text-emerald-700', bg: 'bg-emerald-50', border: 'border-emerald-200', icon: '💰' },
    'Pessoas': { color: 'text-purple-700', bg: 'bg-purple-50', border: 'border-purple-200', icon: '👥' },
    'Operacional': { color: 'text-amber-700', bg: 'bg-amber-50', border: 'border-amber-200', icon: '⚙️' },
    'Marketing': { color: 'text-pink-700', bg: 'bg-pink-50', border: 'border-pink-200', icon: '📢' },
    'Estratégico': { color: 'text-indigo-700', bg: 'bg-indigo-50', border: 'border-indigo-200', icon: '🎯' },
};

const priorityConfig: Record<ActionPlanPriority, { color: string; bg: string; border: string; label: string }> = {
    'Alta': { color: 'text-red-700', bg: 'bg-red-50', border: 'border-red-300', label: '🔴 Alta' },
    'Média': { color: 'text-amber-700', bg: 'bg-amber-50', border: 'border-amber-300', label: '🟡 Média' },
    'Baixa': { color: 'text-green-700', bg: 'bg-green-50', border: 'border-green-300', label: '🟢 Baixa' },
};

const statusConfig: Record<ActionPlanStatus, { color: string; bg: string; border: string }> = {
    'Não Iniciado': { color: 'text-gray-700', bg: 'bg-gray-100', border: 'border-gray-300' },
    'Em Andamento': { color: 'text-blue-700', bg: 'bg-blue-100', border: 'border-blue-300' },
    'Concluído': { color: 'text-green-700', bg: 'bg-green-100', border: 'border-green-300' },
    'Atrasado': { color: 'text-red-700', bg: 'bg-red-100', border: 'border-red-300' },
};

type ViewMode = 'board' | 'list';
type FilterCategory = ActionPlanCategory | 'Todas';
type FilterPriority = ActionPlanPriority | 'Todas';
type FilterSetor = 'Todos' | 'sem-setor' | NonNullable<OKR['setor']>;

/** O que a ação sabe de fora dela: o objetivo de origem e o investimento que ela criou. */
interface LigacoesDaAcao {
    okrs: OKR[];
    investimentos: Investimento2026[];
    anoPlano: number;
    onLevar: (id: string) => void;
    onLevarComoGasto: (id: string) => void;
    onTipo: (id: string, tipo: 'bem' | 'gasto') => void;
    onTirar: (id: string) => void;
    onLigar: (id: string, okrId: string | null, keyResultId: string | null) => void;
    onIrPara?: IrPara;
}

// --- ACTION CARD COMPONENT ---
const ActionCard: React.FC<{
    item: ActionPlanItem;
    updateItem: (id: string, field: keyof Omit<ActionPlanItem, 'id'>, value: string) => void;
    removeItem: (id: string) => void;
    isExpanded: boolean;
    toggleExpand: () => void;
    ligacoes: LigacoesDaAcao;
}> = ({ item, updateItem, removeItem, isExpanded, toggleExpand, ligacoes }) => {
    const okr = item.okrId ? ligacoes.okrs.find(o => o?.id === item.okrId) : undefined;
    // Resultado-chave apagado (ou do objetivo apagado): a ação continua, só perde o nome do resultado.
    const kr = item.keyResultId && Array.isArray(okr?.keyResults) ? okr.keyResults.find(k => k?.id === item.keyResultId) : undefined;
    const okrsComResultado = ligacoes.okrs.filter(o => o?.id && Array.isArray(o.keyResults) && o.keyResults.some(k => k?.id));
    const investimento = item.investimentoId ? ligacoes.investimentos.find(i => i?.id === item.investimentoId) : undefined;
    const custo = Number(item.howMuch);
    const temCusto = Number.isFinite(custo) && custo > 0;
    // Ação antiga não tem tipo: é bem, como era quando só havia Investimentos.
    const tipo = item.tipoDoCusto === 'gasto' ? 'gasto' : 'bem';
    const mesDoGasto: Month = MONTHS.includes(item.mesDoGasto as Month) ? item.mesDoGasto as Month : 'jan';
    const cat = categoryConfig[item.category] || categoryConfig['Estratégico'];
    const pri = priorityConfig[item.priority] || priorityConfig['Média'];
    const sta = statusConfig[item.status] || statusConfig['Não Iniciado'];

    return (
        <div className={clsx(
            "bg-white rounded-2xl shadow-sm border-l-4 transition-all duration-200 hover:shadow-md",
            item.priority === 'Alta' ? 'border-l-red-500' : item.priority === 'Média' ? 'border-l-amber-400' : 'border-l-green-400'
        )}>
            {/* Card Header - Always Visible */}
            <div data-guia="aca-cartao" data-guia-abre className="p-4 cursor-pointer" onClick={toggleExpand}>
                <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                        {/* Tags Row */}
                        <div className="flex flex-wrap items-center gap-2 mb-2">
                            <span className={clsx("text-xs font-bold px-2 py-0.5 rounded-full border", cat.bg, cat.color, cat.border)}>
                                {cat.icon} {item.category}
                            </span>
                            <span className={clsx("text-xs font-bold px-2 py-0.5 rounded-full border", pri.bg, pri.color, pri.border)}>
                                {pri.label}
                            </span>
                            <span className={clsx("text-xs font-bold px-2 py-0.5 rounded-full border", sta.bg, sta.color, sta.border)}>
                                {item.status}
                            </span>
                        </div>
                        {/* Title */}
                        <h4 className="text-sm font-bold text-gray-900 leading-snug">
                            {item.what || <span className="text-gray-400 italic">Clique para definir a ação...</span>}
                        </h4>
                        {item.okrId && (
                            <p className="mt-1 text-xs text-gray-500">
                                {okr ? `Objetivo: ${okr.objective || '(sem nome)'}` : 'objetivo removido'}
                            </p>
                        )}
                        {!item.okrId && !item.keyResultId && (
                            <p className="mt-1 text-xs text-amber-800">Não está ligada a nenhuma meta. Abra a ação para ligar a um resultado-chave.</p>
                        )}
                        {item.keyResultId && (
                            <p className="mt-0.5 text-xs text-gray-500 flex flex-wrap items-center gap-2">
                                <span>{kr ? `Resultado-chave: ${kr.name || '(sem nome)'}` : 'resultado-chave apagado'}</span>
                                {kr && ligacoes.onIrPara && (
                                    <button type="button" onClick={(e) => { e.stopPropagation(); ligacoes.onIrPara!('okrs-kpis'); }}
                                        className="text-brand-orange font-semibold hover:underline">Ver nos OKRs</button>
                                )}
                            </p>
                        )}
                        {/* Expected Result */}
                        {item.expectedResult && (
                            <div className="mt-1.5 flex items-start gap-1.5">
                                <svg className="h-4 w-4 text-green-500 flex-shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                                <p className="text-xs text-green-700 font-medium">{item.expectedResult}</p>
                            </div>
                        )}
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                        {item.who && (
                            <span className="text-xs bg-gray-100 text-gray-600 px-2 py-1 rounded-full hidden sm:inline">{item.who}</span>
                        )}
                        {item.when && (
                            <span className="text-xs bg-gray-100 text-gray-600 px-2 py-1 rounded-full hidden sm:inline">{item.when}</span>
                        )}
                        <svg className={clsx("h-5 w-5 text-gray-400 transition-transform", isExpanded && "rotate-180")} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                        </svg>
                    </div>
                </div>
            </div>

            {/* Expanded Details */}
            {isExpanded && (
                <div className="border-t border-gray-100 p-4 space-y-4 bg-gray-50/50 rounded-b-2xl">
                    {/* Row 1: Category + Priority + Status */}
                    <div data-guia="aca-classificacao" className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                            <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Categoria</label>
                            <select value={item.category} onChange={(e) => updateItem(item.id, 'category', e.target.value)}
                                className={clsx("w-full p-2 border rounded-xl text-sm font-semibold", cat.bg, cat.color, cat.border)}>
                                {CATEGORIES.map(c => <option key={c} value={c}>{categoryConfig[c].icon} {c}</option>)}
                            </select>
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Prioridade</label>
                            <select value={item.priority} onChange={(e) => updateItem(item.id, 'priority', e.target.value)}
                                className={clsx("w-full p-2 border rounded-xl text-sm font-semibold", pri.bg, pri.color, pri.border)}>
                                {PRIORITIES.map(p => <option key={p} value={p}>{priorityConfig[p].label}</option>)}
                            </select>
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Status</label>
                            <select value={item.status} onChange={(e) => updateItem(item.id, 'status', e.target.value)}
                                className={clsx("w-full p-2 border rounded-xl text-sm font-semibold", sta.bg, sta.color, sta.border)}>
                                {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
                            </select>
                        </div>
                    </div>

                    {/* Row 2: What + Why */}
                    <div data-guia="aca-o-que-por-que" className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div>
                            <label className="block text-xs font-bold text-gray-500 uppercase mb-1">O Que? (What)</label>
                            <textarea value={item.what} onChange={(e) => updateItem(item.id, 'what', e.target.value)}
                                className="w-full p-3 bg-white border border-gray-200 rounded-xl focus:ring-2 focus:ring-brand-orange focus:border-brand-orange text-sm resize-y min-h-[70px]"
                                placeholder="Descreva a ação a ser executada..." rows={2} />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Por Que? (Why)</label>
                            <textarea value={item.why} onChange={(e) => updateItem(item.id, 'why', e.target.value)}
                                className="w-full p-3 bg-white border border-gray-200 rounded-xl focus:ring-2 focus:ring-brand-orange focus:border-brand-orange text-sm resize-y min-h-[70px]"
                                placeholder="Qual o motivo e impacto desta ação?" rows={2} />
                        </div>
                    </div>

                    {/* Row 3: How + Expected Result */}
                    <div data-guia="aca-como-resultado" className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div>
                            <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Como? (How)</label>
                            <textarea value={item.how} onChange={(e) => updateItem(item.id, 'how', e.target.value)}
                                className="w-full p-3 bg-white border border-gray-200 rounded-xl focus:ring-2 focus:ring-brand-orange focus:border-brand-orange text-sm resize-y min-h-[70px]"
                                placeholder="Passo a passo de como executar..." rows={2} />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-green-600 uppercase mb-1">Resultado Esperado</label>
                            <textarea value={item.expectedResult} onChange={(e) => updateItem(item.id, 'expectedResult', e.target.value)}
                                className="w-full p-3 bg-green-50 border border-green-200 rounded-xl focus:ring-2 focus:ring-green-400 focus:border-green-400 text-sm resize-y min-h-[70px]"
                                placeholder="Ex: Aumentar conversão de 2% para 5% em 3 meses..." rows={2} />
                        </div>
                    </div>

                    {/* Row 4: Who + When + Where + How Much */}
                    <div data-guia="aca-quem-quando-onde" className="grid grid-cols-2 md:grid-cols-4 gap-3">
                        <div>
                            <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Quem? (Who)</label>
                            <input type="text" value={item.who} onChange={(e) => updateItem(item.id, 'who', e.target.value)}
                                className="w-full p-2 bg-white border border-gray-200 rounded-xl focus:ring-2 focus:ring-brand-orange text-sm"
                                placeholder="Responsável" />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Quando? (When)</label>
                            <input type="text" value={item.when} onChange={(e) => updateItem(item.id, 'when', e.target.value)}
                                className="w-full p-2 bg-white border border-gray-200 rounded-xl focus:ring-2 focus:ring-brand-orange text-sm"
                                placeholder="Prazo" />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Onde? (Where)</label>
                            <input type="text" value={item.where} onChange={(e) => updateItem(item.id, 'where', e.target.value)}
                                className="w-full p-2 bg-white border border-gray-200 rounded-xl focus:ring-2 focus:ring-brand-orange text-sm"
                                placeholder="Local/Área" />
                        </div>
                        <div data-guia="aca-quanto">
                            <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Quanto? (R$)</label>
                            <CurrencyInput
                                value={item.howMuch ?? null}
                                onChange={(v) => updateItem(item.id, 'howMuch', v)}
                                className="w-full p-2 bg-white border border-gray-200 rounded-xl focus:ring-2 focus:ring-brand-orange text-sm"
                                placeholder="0,00"
                            />
                        </div>
                    </div>

                    {/* Bem vai para Investimentos (depreciação); gasto entra nos custos fixos do mês e sai do lucro. */}
                    <fieldset data-guia="aca-tipo-do-custo" className="text-sm">
                        <legend className="block text-xs font-bold text-gray-500 uppercase mb-1">Este custo é:</legend>
                        <div className="flex flex-col sm:flex-row gap-2 sm:gap-4">
                            <label className="flex items-center gap-2 py-1">
                                <input type="radio" name={`tipo-do-custo-${item.id}`} checked={tipo === 'bem'} onChange={() => ligacoes.onTipo(item.id, 'bem')} />
                                Compra de um bem (máquina, equipamento, reforma)
                            </label>
                            <label className="flex items-center gap-2 py-1">
                                <input type="radio" name={`tipo-do-custo-${item.id}`} checked={tipo === 'gasto'} onChange={() => ligacoes.onTipo(item.id, 'gasto')} />
                                Gasto do ano (campanha, treinamento, consultoria)
                            </label>
                        </div>
                        <p className="mt-1 text-xs text-gray-500">Compra de um bem vai para Investimentos e não derruba o lucro de uma vez. Gasto do ano sai do lucro no mês escolhido.</p>
                    </fieldset>

                    {/* O mesmo campo de mês serve aos dois: no bem, vale ao levar (ou atualizar) o investimento. */}
                    <div data-guia="aca-mes" className="flex flex-wrap items-center gap-3 text-sm">
                        <label htmlFor={`mes-do-gasto-${item.id}`} className="text-xs font-bold text-gray-500 uppercase">{tipo === 'gasto' ? 'Mês do gasto' : 'Mês da compra'}</label>
                        <select id={`mes-do-gasto-${item.id}`} value={mesDoGasto} onChange={(e) => updateItem(item.id, 'mesDoGasto', e.target.value)}
                            className="p-2 bg-white border border-gray-200 rounded-xl text-sm">
                            {MONTHS.map(m => <option key={m} value={m}>{MONTH_LABELS[m]}</option>)}
                        </select>
                    </div>

                    <div data-guia="aca-ligar" className="flex flex-wrap items-center gap-3 text-sm">
                        <label htmlFor={`resultado-da-acao-${item.id}`} className="text-xs font-bold text-gray-500 uppercase">Ligar a um resultado-chave</label>
                        <select id={`resultado-da-acao-${item.id}`} value={item.okrId && kr ? `${item.okrId}::${kr.id}` : ''}
                            onChange={(e) => {
                                const [o, k] = e.target.value.split('::');
                                if (o && k) ligacoes.onLigar(item.id, o, k);
                            }}
                            className="p-2 bg-white border border-gray-200 rounded-xl text-sm max-w-full">
                            <option value="">{okrsComResultado.length > 0 ? 'Escolha um resultado-chave' : 'Nenhum resultado-chave nos OKRs'}</option>
                            {okrsComResultado.map(o => (
                                <optgroup key={o.id} label={o.objective || '(objetivo sem nome)'}>
                                    {o.keyResults.filter(k => k?.id).map(k => <option key={k.id} value={`${o.id}::${k.id}`}>{k.name || '(sem nome)'}</option>)}
                                </optgroup>
                            ))}
                        </select>
                        {(item.okrId || item.keyResultId) && (
                            <button type="button" onClick={() => ligacoes.onLigar(item.id, null, null)} className="text-brand-orange font-semibold hover:underline">Desligar</button>
                        )}
                    </div>

                    {tipo === 'gasto' ? (
                        item.levadaComoGasto && temCusto ? (
                            <div data-guia="aca-levar" className="flex flex-wrap items-center gap-3 text-sm bg-amber-50 border border-amber-200 rounded-xl p-3">
                                <span className="text-amber-900">Já está nos gastos de {ligacoes.anoPlano}: {formatCurrency(custo)} em {MONTH_LABELS[mesDoGasto]}.</span>
                                <button type="button" onClick={() => ligacoes.onTirar(item.id)} className="text-brand-orange font-semibold hover:underline">Tirar do orçamento</button>
                            </div>
                        ) : temCusto && (
                            <div data-guia="aca-levar">
                                <button type="button" onClick={() => ligacoes.onLevarComoGasto(item.id)}
                                    className="text-sm font-semibold text-amber-800 bg-white border border-amber-300 rounded-xl px-3 py-2 hover:bg-amber-50">
                                    Levar para os gastos de {ligacoes.anoPlano}
                                </button>
                            </div>
                        )
                    ) : investimento ? (
                        <div data-guia="aca-levar" className="flex flex-wrap items-center gap-3 text-sm bg-emerald-50 border border-emerald-200 rounded-xl p-3">
                            <span className="text-emerald-800">Já está nos investimentos de {ligacoes.anoPlano} ({formatCurrency(investimento.valor)}).</span>
                            {temCusto && (custo !== Number(investimento.valor) || (MONTHS.includes(item.mesDoGasto as Month) && item.mesDoGasto !== investimento.mes)) && (
                                <button type="button" onClick={() => ligacoes.onLevar(item.id)} className="text-brand-orange font-semibold hover:underline">Atualizar o investimento</button>
                            )}
                            {ligacoes.onIrPara && (
                                <button type="button" onClick={() => ligacoes.onIrPara!('financial-planning', 'investimentos')} className="text-brand-orange font-semibold hover:underline">ver investimentos</button>
                            )}
                            <button type="button" onClick={() => ligacoes.onTirar(item.id)} className="text-brand-orange font-semibold hover:underline">Tirar do orçamento</button>
                        </div>
                    ) : temCusto && (
                        <div data-guia="aca-levar">
                            <button type="button" onClick={() => ligacoes.onLevar(item.id)}
                                className="text-sm font-semibold text-emerald-700 bg-white border border-emerald-300 rounded-xl px-3 py-2 hover:bg-emerald-50">
                                Levar para os investimentos de {ligacoes.anoPlano}
                            </button>
                        </div>
                    )}

                    {/* Delete Button */}
                    <div data-guia="aca-remover" className="flex justify-end pt-2">
                        <button onClick={() => removeItem(item.id)}
                            className="text-xs text-red-500 hover:text-red-700 font-medium flex items-center gap-1">
                            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                            Remover Ação
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
};


// --- MAIN COMPONENT ---
const ActionPlan: React.FC<{ onIrPara?: IrPara }> = ({ onIrPara }) => {
    const { planData, addActionPlanItem, removeActionPlanItem, updateActionPlanItem, levarAcaoParaInvestimentos, levarAcaoComoGasto, escolherTipoDoCusto, tirarAcaoDoOrcamento, ligarAcaoAoResultado, removeItemInvestimento2026, anoPlano } = usePlan();
    const [expandedId, setExpandedId] = useState<string | null>(null);
    const [filterSetor, setFilterSetor] = useState<FilterSetor>('Todos');
    const okrs = Array.isArray(planData.okrsAndKpis?.okrs) ? planData.okrsAndKpis.okrs : [];
    const investimentos = Array.isArray(planData.investment2026?.investimentos) ? planData.investment2026.investimentos : [];
    const ligacoes: LigacoesDaAcao = {
        okrs, investimentos, anoPlano, onIrPara,
        onLevar: levarAcaoParaInvestimentos, onLevarComoGasto: levarAcaoComoGasto, onTipo: escolherTipoDoCusto, onTirar: tirarAcaoDoOrcamento,
        onLigar: ligarAcaoAoResultado,
    };
    // Sem okrId não há setor: OKR sem id não pode "casar" com ação sem objetivo (undefined === undefined).
    const setorDaAcao = (item: ActionPlanItem) => item.okrId ? okrs.find(o => o?.id === item.okrId)?.setor : undefined;

    // Ação que foi para os investimentos: primeiro confirma a remoção (cancelar desiste de tudo); depois pergunta
    // pelo item de lá, para não deixá-lo esquecido.
    const removerAcao = (id: string) => {
        const acao = planData.actionPlan.find(a => a?.id === id);
        const inv = acao?.investimentoId ? investimentos.find(i => i?.id === acao.investimentoId) : undefined;
        if (inv) {
            if (!window.confirm('Remover esta ação?')) return;
            if (window.confirm(`Ela está nos investimentos de ${anoPlano} (${formatCurrency(inv.valor)}). Apagar o investimento também?`)) {
                removeItemInvestimento2026('investimentos', inv.id);
            }
        }
        removeActionPlanItem(id);
    };
    const [filterCategory, setFilterCategory] = useState<FilterCategory>('Todas');
    const [filterPriority, setFilterPriority] = useState<FilterPriority>('Todas');
    const [filterStatus, setFilterStatus] = useState<ActionPlanStatus | 'Todas'>('Todas');
    const [viewMode, setViewMode] = useState<ViewMode>('board');

    // Ensure backward compatibility - items without new fields
    const items: ActionPlanItem[] = planData.actionPlan.map(item => ({
        ...item,
        category: item.category || 'Estratégico' as ActionPlanCategory,
        priority: item.priority || 'Média' as ActionPlanPriority,
        expectedResult: item.expectedResult || '',
    }));

    // Filtered items
    const filteredItems = useMemo(() => {
        return items.filter(item => {
            if (filterCategory !== 'Todas' && item.category !== filterCategory) return false;
            if (filterPriority !== 'Todas' && item.priority !== filterPriority) return false;
            if (filterStatus !== 'Todas' && item.status !== filterStatus) return false;
            if (filterSetor !== 'Todos') {
                const setor = setorDaAcao(item);
                if (filterSetor === 'sem-setor' ? !!setor : setor !== filterSetor) return false;
            }
            return true;
        });
    }, [items, filterCategory, filterPriority, filterStatus, filterSetor, okrs]);

    // Sorted by priority
    const sortedItems = useMemo(() => {
        const priorityOrder: Record<ActionPlanPriority, number> = { 'Alta': 0, 'Média': 1, 'Baixa': 2 };
        return [...filteredItems].sort((a, b) => priorityOrder[a.priority] - priorityOrder[b.priority]);
    }, [filteredItems]);

    // Stats
    const stats = useMemo(() => {
        const total = items.length;
        const concluidas = items.filter(i => i.status === 'Concluído').length;
        const emAndamento = items.filter(i => i.status === 'Em Andamento').length;
        const atrasadas = items.filter(i => i.status === 'Atrasado').length;
        const naoIniciadas = items.filter(i => i.status === 'Não Iniciado').length;
        const alta = items.filter(i => i.priority === 'Alta').length;
        const investimentoTotal = items.reduce((sum, i) => sum + (i.howMuch || 0), 0);
        const progressPercent = total > 0 ? (concluidas / total) * 100 : 0;
        return { total, concluidas, emAndamento, atrasadas, naoIniciadas, alta, investimentoTotal, progressPercent };
    }, [items]);

    // Group by category for board view
    const groupedByCategory = useMemo(() => {
        const groups: Record<string, ActionPlanItem[]> = {};
        CATEGORIES.forEach(cat => {
            const catItems = sortedItems.filter(i => i.category === cat);
            if (catItems.length > 0) groups[cat] = catItems;
        });
        return groups;
    }, [sortedItems]);

    // Group by priority for list view
    const groupedByPriority = useMemo(() => {
        const groups: Record<string, ActionPlanItem[]> = {};
        PRIORITIES.forEach(pri => {
            const priItems = sortedItems.filter(i => i.priority === pri);
            if (priItems.length > 0) groups[pri] = priItems;
        });
        return groups;
    }, [sortedItems]);

    return (
        <div className="space-y-6">
            {/* Header */}
            <header className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 gradient-border">
                <h1 className="text-3xl font-extrabold text-gray-900 tracking-tight">Plano de Ação</h1>
                <p className="text-gray-500 mt-2">
                    Transforme seus objetivos estratégicos em ações concretas, priorizadas e com resultados mensuráveis.
                </p>
                <p className="text-sm text-gray-700 mt-2">As ações nascem dos objetivos. Ação sem objetivo é permitida, mas pergunte para que ela serve.</p>
            </header>

            <ComoSeConecta
                paraQueServe={`É o que o time vai fazer para os objetivos acontecerem. Ação com custo pode ir para os investimentos de ${anoPlano} (compra de um bem) ou para os gastos do ano, no mês escolhido.`}
                vemDe={[{ texto: 'os resultados-chave dos OKRs', view: 'okrs-kpis', rotuloDoAtalho: 'Ver OKRs' }]}
                vaiPara={[{ texto: 'a ação que você levar vira investimento do ano e entra no caixa e no resultado do plano financeiro', view: 'financial-planning', aba: 'investimentos', rotuloDoAtalho: `Ver Investimentos de ${anoPlano}` }]}
                onIrPara={onIrPara}
            />

            <CoberturaDasMetas onIrPara={onIrPara} />

            {/* Progress Dashboard */}
            <div data-guia="aca-progresso" className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                <div className="flex items-center justify-between mb-4">
                    <h2 className="text-lg font-bold text-gray-900">Painel de Progresso</h2>
                    <span className="text-2xl font-extrabold text-brand-orange">{stats.progressPercent.toFixed(0).replace('.', ',')}%</span>
                </div>
                {/* Progress Bar */}
                <div className="w-full bg-gray-200 rounded-full h-3 mb-6 overflow-hidden">
                    <div className="flex h-full">
                        <div className="bg-green-500 transition-all duration-500" style={{ width: `${stats.total > 0 ? (stats.concluidas / stats.total) * 100 : 0}%` }} />
                        <div className="bg-blue-400 transition-all duration-500" style={{ width: `${stats.total > 0 ? (stats.emAndamento / stats.total) * 100 : 0}%` }} />
                        <div className="bg-red-400 transition-all duration-500" style={{ width: `${stats.total > 0 ? (stats.atrasadas / stats.total) * 100 : 0}%` }} />
                    </div>
                </div>
                {/* Stats Cards */}
                <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
                    <div className="bg-gray-50 p-3 rounded-xl border text-center">
                        <p className="text-2xl font-extrabold text-gray-900">{stats.total}</p>
                        <p className="text-xs text-gray-500 font-medium">Total</p>
                    </div>
                    <div className="bg-red-50 p-3 rounded-xl border border-red-200 text-center">
                        <p className="text-2xl font-extrabold text-red-600">{stats.alta}</p>
                        <p className="text-xs text-red-600 font-medium">Prioridade Alta</p>
                    </div>
                    <div className="bg-gray-50 p-3 rounded-xl border text-center">
                        <p className="text-2xl font-extrabold text-gray-500">{stats.naoIniciadas}</p>
                        <p className="text-xs text-gray-500 font-medium">Não Iniciadas</p>
                    </div>
                    <div className="bg-blue-50 p-3 rounded-xl border border-blue-200 text-center">
                        <p className="text-2xl font-extrabold text-blue-600">{stats.emAndamento}</p>
                        <p className="text-xs text-blue-600 font-medium">Em Andamento</p>
                    </div>
                    <div className="bg-green-50 p-3 rounded-xl border border-green-200 text-center">
                        <p className="text-2xl font-extrabold text-green-600">{stats.concluidas}</p>
                        <p className="text-xs text-green-600 font-medium">Concluídas</p>
                    </div>
                    <div className="bg-red-50 p-3 rounded-xl border border-red-200 text-center">
                        <p className="text-2xl font-extrabold text-red-500">{stats.atrasadas}</p>
                        <p className="text-xs text-red-500 font-medium">Atrasadas</p>
                    </div>
                    <div className="bg-emerald-50 p-3 rounded-xl border border-emerald-200 text-center">
                        <p className="text-lg font-extrabold text-emerald-700">{formatCurrency(stats.investimentoTotal, true)}</p>
                        <p className="text-xs text-emerald-600 font-medium">Investimento Total</p>
                    </div>
                </div>
            </div>

            {/* Filters & View Toggle */}
            <div data-guia="aca-filtros" className="bg-white p-4 rounded-2xl shadow-sm border border-gray-100">
                <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-2">
                        <label className="text-xs font-bold text-gray-500 uppercase">Categoria:</label>
                        <select value={filterCategory} onChange={(e) => setFilterCategory(e.target.value as FilterCategory)}
                            className="text-sm border border-gray-200 rounded-lg p-1.5 focus:ring-brand-orange focus:border-brand-orange">
                            <option value="Todas">Todas</option>
                            {CATEGORIES.map(c => <option key={c} value={c}>{categoryConfig[c].icon} {c}</option>)}
                        </select>
                    </div>
                    <div className="flex items-center gap-2">
                        <label className="text-xs font-bold text-gray-500 uppercase">Prioridade:</label>
                        <select value={filterPriority} onChange={(e) => setFilterPriority(e.target.value as FilterPriority)}
                            className="text-sm border border-gray-200 rounded-lg p-1.5 focus:ring-brand-orange focus:border-brand-orange">
                            <option value="Todas">Todas</option>
                            {PRIORITIES.map(p => <option key={p} value={p}>{priorityConfig[p].label}</option>)}
                        </select>
                    </div>
                    <div className="flex items-center gap-2">
                        <label className="text-xs font-bold text-gray-500 uppercase">Status:</label>
                        <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value as ActionPlanStatus | 'Todas')}
                            className="text-sm border border-gray-200 rounded-lg p-1.5 focus:ring-brand-orange focus:border-brand-orange">
                            <option value="Todas">Todos</option>
                            {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
                        </select>
                    </div>
                    <div className="flex items-center gap-2">
                        <label htmlFor="filtro-setor-acao" className="text-xs font-bold text-gray-500 uppercase">Setor:</label>
                        <select id="filtro-setor-acao" value={filterSetor} onChange={(e) => setFilterSetor(e.target.value as FilterSetor)}
                            className="text-sm border border-gray-200 rounded-lg p-1.5 focus:ring-brand-orange focus:border-brand-orange">
                            <option value="Todos">Todos</option>
                            {SETORES_DO_OKR.map(s => <option key={s.id} value={s.id}>{s.nome}</option>)}
                            <option value="sem-setor">Sem setor</option>
                        </select>
                    </div>
                    <div className="flex-1" />
                    <div data-guia="aca-visao" className="flex items-center bg-gray-100 rounded-lg p-0.5">
                        <button onClick={() => setViewMode('board')}
                            className={clsx("text-xs font-medium px-3 py-1.5 rounded-md transition-colors", viewMode === 'board' ? 'bg-white shadow text-gray-900' : 'text-gray-500')}>
                            Por Categoria
                        </button>
                        <button onClick={() => setViewMode('list')}
                            className={clsx("text-xs font-medium px-3 py-1.5 rounded-md transition-colors", viewMode === 'list' ? 'bg-white shadow text-gray-900' : 'text-gray-500')}>
                            Por Prioridade
                        </button>
                    </div>
                </div>
            </div>

            {/* Action Cards */}
            {viewMode === 'board' ? (
                // Board View - Grouped by Category
                <div className="space-y-6">
                    {Object.keys(groupedByCategory).length === 0 && (
                        <div className="bg-white p-12 rounded-2xl shadow-sm border border-gray-100 text-center">
                            <p className="text-gray-400 text-lg">Nenhuma ação encontrada com os filtros selecionados.</p>
                            <p className="text-gray-400 text-sm mt-1">Adicione ações ou ajuste os filtros.</p>
                        </div>
                    )}
                    {Object.entries(groupedByCategory).map(([category, catItems]) => {
                        const cat = categoryConfig[category as ActionPlanCategory];
                        const catConcluidas = catItems.filter(i => i.status === 'Concluído').length;
                        return (
                            <div key={category}>
                                <div className="flex items-center gap-3 mb-3">
                                    <span className={clsx("text-sm font-bold px-3 py-1 rounded-full border", cat.bg, cat.color, cat.border)}>
                                        {cat.icon} {category}
                                    </span>
                                    <span className="text-xs text-gray-400">{catItems.length} {catItems.length === 1 ? 'ação' : 'ações'}</span>
                                    <span className="text-xs text-green-500">{catConcluidas} concluída{catConcluidas !== 1 ? 's' : ''}</span>
                                    <div className="flex-1 h-px bg-gray-200" />
                                </div>
                                <div className="space-y-3">
                                    {catItems.map(item => (
                                        <ActionCard
                                            key={item.id}
                                            item={item}
                                            updateItem={updateActionPlanItem}
                                            removeItem={removerAcao}
                                            ligacoes={ligacoes}
                                            isExpanded={expandedId === item.id}
                                            toggleExpand={() => setExpandedId(expandedId === item.id ? null : item.id)}
                                        />
                                    ))}
                                </div>
                            </div>
                        );
                    })}
                </div>
            ) : (
                // List View - Grouped by Priority
                <div className="space-y-6">
                    {Object.keys(groupedByPriority).length === 0 && (
                        <div className="bg-white p-12 rounded-2xl shadow-sm border border-gray-100 text-center">
                            <p className="text-gray-400 text-lg">Nenhuma ação encontrada com os filtros selecionados.</p>
                        </div>
                    )}
                    {Object.entries(groupedByPriority).map(([priority, priItems]) => {
                        const pri = priorityConfig[priority as ActionPlanPriority];
                        return (
                            <div key={priority}>
                                <div className="flex items-center gap-3 mb-3">
                                    <span className={clsx("text-sm font-bold px-3 py-1 rounded-full border", pri.bg, pri.color, pri.border)}>
                                        {pri.label} — Fazer {priority === 'Alta' ? 'PRIMEIRO' : priority === 'Média' ? 'em seguida' : 'quando possível'}
                                    </span>
                                    <span className="text-xs text-gray-400">{priItems.length} {priItems.length === 1 ? 'ação' : 'ações'}</span>
                                    <div className="flex-1 h-px bg-gray-200" />
                                </div>
                                <div className="space-y-3">
                                    {priItems.map(item => (
                                        <ActionCard
                                            key={item.id}
                                            item={item}
                                            updateItem={updateActionPlanItem}
                                            removeItem={removerAcao}
                                            ligacoes={ligacoes}
                                            isExpanded={expandedId === item.id}
                                            toggleExpand={() => setExpandedId(expandedId === item.id ? null : item.id)}
                                        />
                                    ))}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* Add Action Button */}
            <div className="flex justify-center">
                <button data-guia="aca-adicionar" onClick={addActionPlanItem}
                    className="bg-brand-orange text-white font-bold px-6 py-3 rounded-2xl shadow-lg hover:bg-orange-600 transition-colors flex items-center gap-2">
                    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
                    Adicionar Nova Ação
                </button>
            </div>

            {/* Help Box */}
            <div className="bg-blue-50 p-5 rounded-2xl border border-blue-200">
                <h3 className="font-bold text-blue-800 mb-2">Como usar o Plano de Ação</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm text-blue-700">
                    <div>
                        <p className="font-bold mb-1">1. Priorize</p>
                        <p>Comece pelas ações de prioridade <strong>Alta</strong> (borda vermelha). São as que trazem mais resultado no menor tempo.</p>
                    </div>
                    <div>
                        <p className="font-bold mb-1">2. Execute</p>
                        <p>Defina responsável, prazo e resultado esperado. Mude o status conforme avança. Use a visão "Por Prioridade" para saber o que fazer primeiro.</p>
                    </div>
                    <div>
                        <p className="font-bold mb-1">3. Acompanhe</p>
                        <p>Use o painel de progresso para monitorar. Ações atrasadas aparecem em vermelho. O objetivo é chegar a 100% de conclusão.</p>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default ActionPlan;
