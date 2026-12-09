import React from 'react';
import clsx from 'clsx';
import { usePlan } from '../../hooks/usePlanData';
import { View } from '../../types';
import { formatCurrency, formatNumber } from '../../utils/formatters';
import { entradaDaPonte, metaEstaExplicada, ponteDaMeta, totalDoAno } from '../../utils/calculos/orcamentoPelaMeta';
import { pessoasDoAnoDoPlano, pessoasHojeEContratacoes, receitaPelaEquipe } from '../../utils/calculos/equipe';
import { ultimoLancado } from '../../utils/calculos/sugestoesDeMetas';
import { oQueFazNoOrcamento } from './oQueFazNoOrcamento';

interface Props { onIrPara?: (v: View) => void }

const comSinal = (v: number) => (v > 0 ? `+ ${formatCurrency(v)}` : formatCurrency(v));

/**
 * De onde vem a receita do ano do plano: o ano base, o que cada área acrescenta, o que sobra ou falta para a meta,
 * e dois números do plano para comparar. Só leitura: nada aqui grava, e nenhuma conta muda.
 */
const DeOndeVemAReceita: React.FC<Props> = ({ onIrPara }) => {
    const { planData, goals2026, scenarios2026, baseScenario, summary2025, anoPlano, anoBase } = usePlan();
    const ponte = ponteDaMeta(entradaDaPonte({ planData, goals2026 }));

    // O cenário base é o que o Planejamento Financeiro escolhe; a receita bruta é lida como PlanSummary a lê.
    const projecaoBase = scenarios2026?.[baseScenario]?.projection;
    const receitaDoCenario = projecaoBase?.receitaBruta ? totalDoAno(projecaoBase.receitaBruta) : 0;

    // Os mesmos números da aba Equipe de Comercial e RH (equipe.ts).
    const pessoasGoals = goals2026?.pessoas;
    const equipe = pessoasHojeEContratacoes(planData?.hiringProjection, ultimoLancado(planData?.people?.headcount?.totalColaboradores));
    const pessoasDoPlano = pessoasDoAnoDoPlano({ metaHeadcount: pessoasGoals?.metaHeadcount, pessoasHoje: equipe.hoje, contratacoes: equipe.contratacoes });
    const pelaEquipe = receitaPelaEquipe({
        pessoas: pessoasDoPlano,
        faturamentoPorPessoa: summary2025?.faturamentoPorPessoa ?? null,
        bonusPct: planData?.analysis?.peopleAnalytics?.productivityGainFactor,
    });

    const efeito = { crescimentoMercadoPct: planData?.marketAnalysis?.marketCompetition?.taxaCrescimentoMercado, bonusPct: planData?.analysis?.peopleAnalytics?.productivityGainFactor, anoBase };
    const aviso = (texto: string, guia?: string) => (
        <p data-guia={guia} className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">{texto}</p>
    );
    // Mesma tolerância da ponte e da trilha (metaEstaExplicada): diferença abaixo de 0,5% da meta está explicada.
    const falta: 'explicada' | 'falta' | 'passa' = metaEstaExplicada(ponte) ? 'explicada' : ponte.faltaExplicar > 0 ? 'falta' : 'passa';

    return (
        <section data-guia="fec-quadro" className="bg-white p-5 rounded-2xl border border-gray-200 space-y-4" aria-label={`De onde vem a receita de ${anoPlano}`}>
            <h3 className="text-lg font-bold text-gray-900">{`De onde vem a receita de ${anoPlano}`}</h3>
            <p className="text-sm text-gray-500">Este quadro explica a meta, parcela por parcela. Ele não muda o orçamento: o que muda está dito em cada linha.</p>

            {ponte.meta <= 0 ? (
                <div className="space-y-1">
                    {aviso('Falta a meta de receita, em Metas e Objetivos.')}
                    {onIrPara && <button type="button" onClick={() => onIrPara('goal-setting')} className="text-sm text-brand-orange font-semibold hover:underline no-print">Abrir Metas</button>}
                </div>)
                : ponte.semHistorico ? aviso(`Não há receita de ${anoBase} para comparar. A receita do orçamento é a própria meta.`)
                : (
                    <>
                        <div data-guia="fec-parcelas" className="overflow-x-auto">
                            <table className="min-w-full text-sm">
                                <tbody className="divide-y divide-gray-100">
                                    <tr>
                                        <td className="py-2 pr-3 font-medium text-gray-700">{`Receita de ${anoBase} (quem já é cliente)`}</td>
                                        <td className="py-2 pr-3 text-gray-500">o que a empresa faturou no ano base</td>
                                        <td className="py-2 text-right font-semibold text-gray-900">{formatCurrency(ponte.receitaBase)}</td>
                                    </tr>
                                    {ponte.linhas.map(l => (
                                        <tr key={l.id}>
                                            <td className="py-2 pr-3 text-gray-700">{l.rotulo}</td>
                                            <td className="py-2 pr-3 text-gray-500">
                                                {l.temDado ? l.explicacao : l.id === 'preco' ? (
                                                    <span className="text-amber-700">falta informar o reajuste médio de preço (campo que aparece no cenário em modo Partir da meta)</span>
                                                ) : (
                                                    <>
                                                        <span className="text-amber-700">falta informar</span>
                                                        {onIrPara && (
                                                            <button type="button" onClick={() => onIrPara(l.view)} className="ml-2 text-brand-orange font-semibold hover:underline no-print">
                                                                {`Informar: ${l.rotulo}`}
                                                            </button>
                                                        )}
                                                    </>
                                                )}
                                                <span className="block text-xs text-gray-400 mt-0.5">{oQueFazNoOrcamento(l.id, efeito)}</span>
                                            </td>
                                            <td className={clsx('py-2 text-right', l.temDado ? (l.valor < 0 ? 'text-red-600' : 'text-gray-900') : 'text-gray-400')}>
                                                {l.temDado ? comSinal(l.valor) : '—'}
                                            </td>
                                        </tr>
                                    ))}
                                    <tr className="bg-gray-50">
                                        <td className="py-2 pr-3 font-bold text-gray-900">Soma</td>
                                        <td className="py-2 pr-3 text-gray-500">o ano base mais tudo que as áreas acrescentam</td>
                                        <td className="py-2 text-right font-bold text-gray-900">{formatCurrency(ponte.entregue)}</td>
                                    </tr>
                                    <tr>
                                        <td className="py-2 pr-3 font-bold text-gray-900">Meta de receita</td>
                                        <td className="py-2 pr-3 text-gray-500">{`o que você quer faturar em ${anoPlano}`}</td>
                                        <td className="py-2 text-right font-bold text-gray-900">{formatCurrency(ponte.meta)}</td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                        {falta === 'explicada'
                            ? <p data-guia="fec-veredito" className="text-sm font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg p-3">A meta está explicada.</p>
                            : falta === 'falta'
                                ? aviso(`Faltam ${formatCurrency(ponte.faltaExplicar)} para a meta: ainda não está dito de onde vêm.`, 'fec-veredito')
                                : aviso(`A soma passa da meta em ${formatCurrency(-ponte.faltaExplicar)}. Ou a meta está baixa, ou a receita esperada dos canais inclui clientes que já são seus (o certo é só cliente novo).`, 'fec-veredito')}
                    </>
                )}

            <p data-guia="fec-o-que-muda-no-orcamento" className="text-xs text-gray-500">{`No cenário em modo Partir da meta, a receita do orçamento é a própria meta. No modo % Crescimento, é a receita de ${anoBase} crescida pela soma do percentual digitado, da nota estratégica e do bônus de produtividade.`}</p>

            <div data-guia="fec-comparar" className="space-y-1">
                <p className="text-sm font-semibold text-gray-900">Outros números do plano, para comparar</p>
                <ul className="text-sm text-gray-700 space-y-1">
                    <li>
                        {receitaDoCenario > 0
                            ? `O cenário base (${baseScenario}) projeta ${formatCurrency(receitaDoCenario)} de receita bruta. É o cenário escolhido como base em Planejamento Financeiro.`
                            : 'O cenário base: falta informar. Ele aparece quando o cenário escolhido como base em Planejamento Financeiro tem receita projetada.'}
                    </li>
                    <li>
                        {pelaEquipe
                            ? `A equipe sustenta ${formatCurrency(pelaEquipe.receita)}: ${formatNumber(pelaEquipe.pessoas)} pessoas × ${formatCurrency(pelaEquipe.faturamentoPorPessoaBase)} por pessoa × (1 + bônus de ${formatNumber(pelaEquipe.bonusPct)}%).`
                            : 'A equipe sustenta: falta informar quantas pessoas a empresa terá (Metas › Pessoas ou as contratações na aba 3) e a equipe de hoje em Coleta › Pessoas.'}
                    </li>
                </ul>
            </div>
        </section>
    );
};

export default DeOndeVemAReceita;
