import React, { useEffect, useState } from 'react';
import clsx from 'clsx';
import { usePlan } from '../../hooks/usePlanData';
import { MONTHS, MonthlyData, ScenarioName, View } from '../../types';
import { formatCurrency } from '../../utils/formatters';
import {
    distribuirMeta, entradaDaPonte, metaEstaExplicada, ponteDaMeta, totalDoAno, verbaDeMarketingDosCanais,
} from '../../utils/calculos/orcamentoPelaMeta';
import { oQueFazNoOrcamento } from './oQueFazNoOrcamento';

interface Props { cenario: ScenarioName; onIrPara?: (v: View) => void }

const paraTexto = (n: number | null | undefined) =>
    n === null || n === undefined || !Number.isFinite(n) ? '' : n.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
/** "1.500.000,50" → 1500000.5; vazio ou inválido → null. */
const lerNumero = (texto: string): number | null => {
    const limpo = texto.trim().replace(/\./g, '').replace(',', '.');
    if (limpo === '') return null;
    const n = parseFloat(limpo);
    return Number.isFinite(n) ? n : null;
};

// Diferença de centavos não conta como "digitada à mão": é a própria distribuição arredondada.
const mesmaDistribuicao = (a: MonthlyData | undefined, b: MonthlyData) =>
    MONTHS.every(m => Math.abs((Number(a?.[m]) || 0) - (b[m] || 0)) < 0.01);

/** Campo de % que só grava quando o texto muda: entrar e sair não apaga um 0 gravado. */
export const CampoPercentual: React.FC<{ valor: number | null; onGravar: (v: string) => void; rotulo: string }> = ({ valor, onGravar, rotulo }) => {
    const [texto, setTexto] = useState(paraTexto(valor));
    const [focado, setFocado] = useState(false);
    useEffect(() => { if (!focado) setTexto(paraTexto(valor)); }, [valor, focado]);
    return (
        <input
            type="text"
            inputMode="decimal"
            aria-label={rotulo}
            value={texto}
            placeholder="reajuste"
            onFocus={() => setFocado(true)}
            onChange={e => setTexto(e.target.value.replace(/[^0-9.,-]/g, ''))}
            onBlur={() => {
                setFocado(false);
                if (texto === paraTexto(valor)) return;
                const n = lerNumero(texto);
                onGravar(n === null ? '' : String(n));
            }}
            className="w-20 p-1 text-right border border-gray-300 rounded-lg bg-white text-gray-900"
        />
    );
};

/** De onde vem a meta: o ano base, o que cada área acrescenta e o que ninguém assumiu ainda. */
const PonteDaMeta: React.FC<Props> = ({ cenario, onIrPara }) => {
    const { planData, goals2026, updateGoal, updateReajusteMedio, anoPlano, anoBase } = usePlan();
    const metaGravada = goals2026?.financeiras?.metaReceita;
    const totalGravado = totalDoAno(metaGravada);
    // O campo é lido no clique (não no blur): o primeiro clique em "Distribuir" já vale.
    const [textoDaMeta, setTextoDaMeta] = useState(paraTexto(totalGravado > 0 ? totalGravado : null));
    const [confirmando, setConfirmando] = useState(false);
    // A meta também muda em Metas e Objetivos: o campo acompanha o que está gravado.
    useEffect(() => { setTextoDaMeta(paraTexto(totalGravado > 0 ? totalGravado : null)); }, [totalGravado]);

    const receitaBase = planData.financialSheet?.receitaBruta?.values2025;
    const novaDistribuicao = (): MonthlyData | null => {
        const meta = lerNumero(textoDaMeta);
        return meta !== null && meta > 0 ? distribuirMeta(meta, receitaBase) : null;
    };
    const gravar = (meses: MonthlyData) => {
        setConfirmando(false);
        MONTHS.forEach(m => updateGoal('financeiras', 'metaReceita', String(meses[m] ?? 0), m));
    };
    const distribuir = () => {
        const meses = novaDistribuicao();
        if (!meses) return;
        // Meta digitada mês a mês (fora do desenho do ano base) só é trocada com confirmação.
        // 12 partes iguais do mesmo total (o que as boas-vindas gravam) também é distribuição do sistema.
        const digitadaAMao = totalGravado > 0 && !mesmaDistribuicao(metaGravada, distribuirMeta(totalGravado, receitaBase))
            && !mesmaDistribuicao(metaGravada, distribuirMeta(totalGravado, undefined));
        if (digitadaAMao) { setConfirmando(true); return; }
        gravar(meses);
    };

    const ponte = ponteDaMeta(entradaDaPonte({ planData, goals2026 }));
    // O que cada linha faz no orçamento: mesmo texto do quadro "De onde vem a receita".
    const efeito = { crescimentoMercadoPct: planData.marketAnalysis?.marketCompetition?.taxaCrescimentoMercado, bonusPct: planData.analysis?.peopleAnalytics?.productivityGainFactor, anoBase };
    const explicada = metaEstaExplicada(ponte);
    const sobra = ponte.faltaExplicar < 0;
    const verbaDeMarketing = verbaDeMarketingDosCanais(planData);
    // O mesmo marketing que a projeção usaria sem a verba: ano base corrigido pela inflação.
    const marketingBaseCorrigido = totalDoAno(planData.financialSheet?.marketingFixo?.values2025) * (1 + (Number(goals2026?.inflacaoPrevista) || 0) / 100);
    const verbaAbaixoDoBase = verbaDeMarketing > 0 && verbaDeMarketing < marketingBaseCorrigido;

    return (
        <section className="bg-white p-5 rounded-2xl border border-gray-200 space-y-4" aria-label={`De onde vem a meta, cenário ${cenario}`}>
            <h3 className="text-lg font-bold text-gray-900">De onde vem a meta</h3>

            <div className="flex flex-wrap items-end gap-3">
                <div>
                    <span className="block text-xs font-medium text-gray-500">Meta de receita de {anoPlano}</span>
                    <input
                        type="text"
                        inputMode="decimal"
                        aria-label={`Meta de receita de ${anoPlano}`}
                        value={textoDaMeta}
                        onChange={e => { setTextoDaMeta(e.target.value.replace(/[^0-9.,]/g, '')); setConfirmando(false); }}
                        placeholder="0"
                        className="mt-1 w-44 p-2 text-right border border-gray-300 rounded-xl bg-white text-gray-900"
                    />
                </div>
                <button
                    type="button"
                    onClick={distribuir}
                    className="px-3 py-2 bg-gray-800 text-white text-sm rounded-xl hover:bg-gray-700 no-print"
                >
                    Distribuir pelos meses como em {anoBase}
                </button>
            </div>

            {confirmando && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg space-y-2 no-print" role="alert">
                    <p className="text-sm text-amber-800">Isso troca as metas que você digitou mês a mês.</p>
                    <div className="flex gap-2">
                        <button type="button" onClick={() => { const meses = novaDistribuicao(); if (meses) gravar(meses); }}
                            className="px-3 py-1.5 bg-brand-orange text-white text-sm rounded-lg">Distribuir mesmo assim</button>
                        <button type="button" onClick={() => setConfirmando(false)}
                            className="px-3 py-1.5 bg-gray-200 text-gray-800 text-sm rounded-lg">Cancelar</button>
                    </div>
                </div>
            )}

            {ponte.meta <= 0 ? (
                <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">
                    Defina a meta para o orçamento partir dela. Enquanto isso, este cenário usa o crescimento em %.
                </p>
            ) : ponte.semHistorico ? (
                // Sem ano base não há ponte: nenhuma alavanca tem sobre o que agir.
                <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">
                    Não há receita de {anoBase} para comparar. A receita do orçamento é a própria meta.
                </p>
            ) : (
                <div className="overflow-x-auto">
                    <table className="min-w-full text-sm">
                        <tbody className="divide-y divide-gray-100">
                            <tr>
                                <td className="py-2 pr-3 font-medium text-gray-700">Receita de {anoBase} (o que aconteceu)</td>
                                <td className="py-2 pr-3 text-gray-500"></td>
                                <td className="py-2 text-right font-semibold text-gray-900">{formatCurrency(ponte.receitaBase)}</td>
                            </tr>
                            {ponte.linhas.map(l => (
                                <tr key={l.id}>
                                    <td className="py-2 pr-3 text-gray-700">{l.rotulo}</td>
                                    <td className="py-2 pr-3 text-gray-500">
                                        {l.id === 'preco' && (
                                            <span className="inline-flex items-center gap-1 mr-2 no-print">
                                                <CampoPercentual
                                                    rotulo="Reajuste médio (%)"
                                                    valor={planData.orcamentoPelaMeta?.reajusteMedioPct ?? null}
                                                    onGravar={updateReajusteMedio}
                                                />
                                                <span>%</span>
                                            </span>
                                        )}
                                        {/* O preço se preenche aqui mesmo; as outras linhas, na tela de onde vêm. */}
                                        {l.temDado ? l.explicacao : l.id !== 'preco' && (onIrPara ? (
                                            <button type="button" onClick={() => onIrPara(l.view)} className="text-brand-orange font-semibold hover:underline no-print">
                                                preencher
                                            </button>
                                        ) : <span className="text-brand-orange font-semibold">preencher</span>)}
                                        <span className="block text-xs text-gray-400 mt-0.5">{oQueFazNoOrcamento(l.id, efeito)}</span>
                                    </td>
                                    <td className={clsx('py-2 text-right', l.valor < 0 ? 'text-red-600' : 'text-gray-900')}>{formatCurrency(l.valor)}</td>
                                </tr>
                            ))}
                            <tr className="bg-gray-50">
                                <td className="py-2 pr-3 font-bold text-gray-900">O que as áreas entregam</td>
                                <td></td>
                                <td className="py-2 text-right font-bold text-gray-900">{formatCurrency(ponte.entregue)}</td>
                            </tr>
                            <tr>
                                <td className="py-2 pr-3 font-bold text-gray-900">Meta</td>
                                <td></td>
                                <td className="py-2 text-right font-bold text-gray-900">{formatCurrency(ponte.meta)}</td>
                            </tr>
                            {explicada ? (
                                <tr>
                                    <td colSpan={3} className="py-2 font-bold text-emerald-700">A meta está explicada</td>
                                </tr>
                            ) : (
                                <tr>
                                    <td className={clsx('py-2 pr-3 font-bold', sobra ? 'text-emerald-700' : 'text-red-600')}>{sobra ? 'Sobra' : 'Falta explicar'}</td>
                                    <td className="py-2 pr-3 text-xs text-gray-500">
                                        {sobra ? 'as áreas entregam mais que a meta' : 'aumente uma alavanca ou baixe a meta'}
                                    </td>
                                    <td className={clsx('py-2 text-right font-bold', sobra ? 'text-emerald-700' : 'text-red-600')}>{formatCurrency(Math.abs(ponte.faltaExplicar))}</td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            )}

            {/* Só com meta: sem ela o cenário projeta pelo percentual, e a verba dos canais não entra. */}
            {ponte.meta > 0 && verbaAbaixoDoBase && (
                <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">
                    {`A verba dos canais (${formatCurrency(verbaDeMarketing)}) é menor que o marketing de ${anoBase} corrigido (${formatCurrency(marketingBaseCorrigido)}). O orçamento está usando a verba dos canais. Se há gasto de marketing fora dos canais (agência, ferramentas), cadastre-o como canal.`}
                </p>
            )}
            {ponte.meta > 0 && !verbaAbaixoDoBase && (
                <p className="text-sm text-gray-600">
                    {verbaDeMarketing > 0
                        ? `Marketing no orçamento: ${formatCurrency(verbaDeMarketing)} no ano, a verba dos seus canais (Comercial e RH).`
                        : `Marketing no orçamento: o de ${anoBase} corrigido pela inflação. Cadastre a verba dos canais para o orçamento usar o seu plano.`}
                </p>
            )}
        </section>
    );
};

export default PonteDaMeta;
