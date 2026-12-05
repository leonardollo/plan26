import React from 'react';
import clsx from 'clsx';
import { usePlan } from '../../hooks/usePlanData';
import { ScenarioName } from '../../types';
import { formatCurrency } from '../../utils/formatters';
import { descidaDaMeta, entradaDaDescida, LinhaDaDescida, metaAtiva } from '../../utils/calculos/orcamentoPelaMeta';
import MetasXFunil from '../shared/MetasXFunil';
import type { IrPara } from '../shared/ComoSeConecta';

interface Props { cenario: ScenarioName; onIrPara?: IrPara }

const valor = (l: LinhaDaDescida, n: number | null) =>
    n === null ? '—' : l.unidade === 'dinheiro' ? formatCurrency(n) : n.toLocaleString('pt-BR', { maximumFractionDigits: 0 });

/** O que cada área precisa entregar para a meta: necessário, planejado em Comercial e RH, e o que falta. */
const DescidaDaMeta: React.FC<Props> = ({ cenario, onIrPara }) => {
    const { planData, goals2026, planoDeCliente } = usePlan();
    // Sem meta ativa o cenário projeta pelo %: não há meta para descer.
    if (!metaAtiva(planData.scenariosInputMode?.[cenario], goals2026?.financeiras?.metaReceita)) return null;
    const linhas = descidaDaMeta(entradaDaDescida({ planData, goals2026 }));
    const titulo = `O que cada área precisa entregar para ${planoDeCliente ? 'a meta do plano' : 'a sua meta'}`;

    return (
        <section className="bg-white p-5 rounded-2xl border border-gray-200 space-y-3" aria-label={`${titulo}, cenário ${cenario}`}>
            <h3 className="text-lg font-bold text-gray-900">{titulo}</h3>
            <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                    <thead>
                        <tr className="text-xs text-gray-500">
                            <th className="py-2 pr-3 text-left font-medium"></th>
                            <th className="py-2 pr-3 text-right font-medium">Necessário</th>
                            <th className="py-2 pr-3 text-right font-medium">Planejado</th>
                            <th className="py-2 text-right font-medium">Falta</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                        {linhas.map(l => (
                            <tr key={l.id}>
                                <td className="py-2 pr-3 text-gray-700">{l.rotulo}</td>
                                {l.necessario === null ? (
                                    // Sem o dado que a conta exige, a linha pede o dado em vez de chutar um número.
                                    <td colSpan={3} className="py-2 text-right text-gray-500">
                                        {onIrPara ? (
                                            <button type="button" onClick={() => onIrPara(l.view)} className="text-brand-orange font-semibold hover:underline no-print">
                                                preencher
                                            </button>
                                        ) : <span className="text-brand-orange font-semibold">preencher</span>}
                                        <span className="ml-1">{l.oQuePreencher}</span>
                                    </td>
                                ) : (
                                    <>
                                        <td className="py-2 pr-3 text-right text-gray-900">{valor(l, l.necessario)}</td>
                                        <td className="py-2 pr-3 text-right text-gray-600">{valor(l, l.planejado)}</td>
                                        <td className="py-2 text-right">
                                            {(l.falta ?? 0) > 0
                                                ? <span className="font-semibold text-red-600">{valor(l, l.falta)}</span>
                                                : <span className="font-semibold text-emerald-700">ok</span>}
                                        </td>
                                    </>
                                )}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            <p className="text-xs text-gray-500">Os números planejados vêm de Comercial e RH. Ajuste lá, ou reveja a meta.</p>
            <MetasXFunil onde="descida" onIrPara={onIrPara} />
        </section>
    );
};

export default DescidaDaMeta;
