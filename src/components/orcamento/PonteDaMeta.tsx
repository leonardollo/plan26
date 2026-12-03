import React, { useEffect, useState } from 'react';
import clsx from 'clsx';
import { usePlan } from '../../hooks/usePlanData';
import { MONTHS, ScenarioName, View } from '../../types';
import { formatCurrency } from '../../utils/formatters';
import {
    distribuirMeta, entradaDaPonte, metaEstaExplicada, ponteDaMeta, totalDoAno,
} from '../../utils/calculos/orcamentoPelaMeta';
import CurrencyInput from '../shared/CurrencyInput';

interface Props { cenario: ScenarioName; onIrPara?: (v: View) => void }

/** De onde vem a meta: o ano base, o que cada área acrescenta e o que ninguém assumiu ainda. */
const PonteDaMeta: React.FC<Props> = ({ cenario, onIrPara }) => {
    const { planData, goals2026, updateGoal, updateReajusteMedio, anoPlano, anoBase } = usePlan();
    const metaGravada = totalDoAno(goals2026?.financeiras?.metaReceita);
    const [metaDigitada, setMetaDigitada] = useState<number | null>(metaGravada > 0 ? metaGravada : null);
    // A meta também muda em Metas e Objetivos: o campo acompanha o que está gravado.
    useEffect(() => { setMetaDigitada(metaGravada > 0 ? metaGravada : null); }, [metaGravada]);

    const receitaBase = planData.financialSheet?.receitaBruta?.values2025;
    const distribuir = () => {
        const meses = distribuirMeta(metaDigitada ?? 0, receitaBase);
        MONTHS.forEach(m => updateGoal('financeiras', 'metaReceita', String(meses[m] ?? 0), m));
    };

    const ponte = ponteDaMeta(entradaDaPonte({ planData, goals2026 }));
    const explicada = metaEstaExplicada(ponte);
    const sobra = ponte.faltaExplicar < 0;

    return (
        <section className="bg-white p-5 rounded-2xl border border-gray-200 space-y-4" aria-label={`De onde vem a meta, cenário ${cenario}`}>
            <h3 className="text-lg font-bold text-gray-900">De onde vem a meta</h3>

            <div className="flex flex-wrap items-end gap-3">
                <div>
                    <span className="block text-xs font-medium text-gray-500">Meta de receita de {anoPlano}</span>
                    <div className="mt-1">
                        <CurrencyInput
                            aria-label={`Meta de receita de ${anoPlano}`}
                            value={metaDigitada}
                            onChange={v => { const n = parseFloat(v); setMetaDigitada(Number.isFinite(n) ? n : null); }}
                            className="w-44 p-2 text-right border border-gray-300 rounded-xl bg-white text-gray-900"
                        />
                    </div>
                </div>
                <button
                    type="button"
                    onClick={distribuir}
                    disabled={!metaDigitada || metaDigitada <= 0}
                    className="px-3 py-2 bg-gray-800 text-white text-sm rounded-xl hover:bg-gray-700 disabled:bg-gray-400 no-print"
                >
                    Distribuir pelos meses como em {anoBase}
                </button>
            </div>

            {ponte.meta <= 0 ? (
                <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">
                    Defina a meta para o orçamento partir dela. Enquanto isso, este cenário usa o crescimento em %.
                </p>
            ) : (
                <>
                    {ponte.semHistorico && (
                        <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">
                            Não há receita de {anoBase} para comparar; a meta foi repartida igualmente.
                        </p>
                    )}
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
                                                    <CurrencyInput
                                                        aria-label="Reajuste médio (%)"
                                                        value={planData.orcamentoPelaMeta?.reajusteMedioPct ?? null}
                                                        onChange={updateReajusteMedio}
                                                        placeholder="reajuste"
                                                        className="w-20 p-1 text-right border border-gray-300 rounded-lg bg-white text-gray-900"
                                                    />
                                                    <span>%</span>
                                                </span>
                                            )}
                                            {/* O preço se preenche aqui mesmo; as outras linhas, na tela de onde vêm. */}
                                            {l.temDado ? l.explicacao : !ponte.semHistorico && l.id !== 'preco' && (onIrPara ? (
                                                <button type="button" onClick={() => onIrPara(l.view)} className="text-brand-orange font-semibold hover:underline no-print">
                                                    preencher
                                                </button>
                                            ) : <span className="text-brand-orange font-semibold">preencher</span>)}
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
                </>
            )}
        </section>
    );
};

export default PonteDaMeta;
