import React, { useState } from 'react';
import { usePlan } from '../hooks/usePlanData';
import { DecisaoDaMeta, MONTHS, MONTH_LABELS } from '../types';
import { formatCurrency } from '../utils/formatters';
import { entradaDaPonte, IdDaAlavanca, ponteDaMeta } from '../utils/calculos/orcamentoPelaMeta';
import {
    casoDaMeta, decisaoValida, fechamentoSeguro, LIMITE_DO_MOTIVO, motivoLimpo, propostaDaMeta, propostaDosCanais,
} from '../utils/calculos/fecharAMeta';
import DeOndeVemAReceita from './orcamento/DeOndeVemAReceita';
import { CampoPercentual } from './orcamento/PonteDaMeta';
import type { IrPara } from './shared/ComoSeConecta';

const Opcao: React.FC<{ numero: number; titulo: string; children: React.ReactNode }> = ({ numero, titulo, children }) => (
    <li className="rounded-xl border border-gray-200 p-4 space-y-3" aria-label={titulo}>
        <p className="font-semibold text-gray-900"><span className="text-brand-orange">{numero}.</span> {titulo}</p>
        {children}
    </li>
);

const botao = 'px-3 py-2 bg-brand-orange text-white text-sm font-semibold rounded-lg hover:bg-orange-600 no-print';

// Onde se informa cada alavanca que falta (a de preço se digita aqui mesmo).
const ONDE_INFORMAR: Record<Exclude<IdDaAlavanca, 'preco'>, { texto: (anoBase: number) => string; aba?: string; atalho: string }> = {
    mercado: { texto: () => 'o crescimento do mercado ao ano, em Análise Estratégica', atalho: 'Abrir a Análise Estratégica' },
    clientesNovos: { texto: () => 'a receita esperada de cada canal, em Comercial e RH › aba 1', aba: 'demand', atalho: 'Abrir os canais' },
    clientesPerdidos: { texto: anoBase => `os clientes ativos e os perdidos de ${anoBase}, em Coleta de Dados`, atalho: 'Abrir a Coleta de Dados' },
    produtividade: { texto: () => 'o bônus de produtividade da equipe, em Comercial e RH › aba Equipe', aba: 'people-analytics', atalho: 'Abrir a aba Equipe' },
};

const NOME_DA_DECISAO: Record<DecisaoDaMeta, string> = {
    'subir-meta': 'subir a meta', 'baixar-meta': 'baixar a meta', 'baixar-canais': 'baixar a receita dos canais', manter: 'deixar como está',
};
const dataCurta = (iso: string) => new Date(iso).toLocaleDateString('pt-BR');

/**
 * Fechar a meta: o quadro "De onde vem a receita" e as formas de a soma bater com a meta. Cada opção mostra o antes
 * e o depois; nada grava sem clique, e o sistema não escolhe pela pessoa.
 */
const FecharAMeta: React.FC<{ onIrPara?: IrPara }> = ({ onIrPara }) => {
    const { planData, goals2026, anoPlano, anoBase, aplicarFechamentoDaMeta, manterAMeta, updateReajusteMedio } = usePlan();
    const [motivo, setMotivo] = useState('');
    const plano = { planData, goals2026 };
    const ponte = ponteDaMeta(entradaDaPonte(plano));
    const caso = casoDaMeta(ponte);
    // Recalculadas a cada mudança do plano: o que a tela anuncia é o que o clique grava.
    const daMeta = propostaDaMeta(plano);
    const dosCanais = propostaDosCanais(plano);
    // Decisão gravada: vale enquanto meta e soma forem as do momento dela; senão vira histórico e a tela pede de novo.
    const decisao = fechamentoSeguro(planData.fechamentoDaMeta);
    const valida = decisaoValida(decisao, ponte);
    let numero = 0;

    const opcaoDaMeta = daMeta && (
        <Opcao numero={++numero} titulo={`${caso === 'passa' ? 'Subir' : 'Baixar'} a meta para ${formatCurrency(daMeta.total)}`}>
            <p className="text-sm text-gray-700">
                {`Meta de hoje: ${formatCurrency(daMeta.totalAtual)}. Meta nova: ${formatCurrency(daMeta.total)}, repartida pelos meses como a receita de ${anoBase}.`}
            </p>
            <details className="text-sm">
                <summary className="cursor-pointer text-gray-600">Ver mês a mês</summary>
                <table className="mt-2 text-sm">
                    <thead><tr className="text-gray-500"><th className="pr-4 text-left font-medium">Mês</th><th className="pr-4 text-right font-medium">Hoje</th><th className="text-right font-medium">Nova</th></tr></thead>
                    <tbody>
                        {MONTHS.map(m => (
                            <tr key={m}>
                                <td className="pr-4">{MONTH_LABELS[m]}</td>
                                <td className="pr-4 text-right">{formatCurrency(daMeta.mesesAtuais[m])}</td>
                                <td className="text-right font-semibold">{formatCurrency(daMeta.meses[m])}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </details>
            <button type="button" className={botao} onClick={() => aplicarFechamentoDaMeta('meta')}>
                {`${caso === 'passa' ? 'Subir' : 'Baixar'} a meta para ${formatCurrency(daMeta.total)}`}
            </button>
        </Opcao>
    );

    const opcaoDosCanais = dosCanais && (
        <Opcao numero={++numero} titulo={`Baixar a receita esperada dos canais para ${formatCurrency(dosCanais.total)}`}>
            <p className="text-sm text-gray-700">
                {`Cada canal cai na mesma proporção: de ${formatCurrency(dosCanais.totalAntes)} para ${formatCurrency(dosCanais.total)} no total. Use se a receita dos canais inclui clientes que já são seus.`}
            </p>
            <table className="text-sm">
                <thead><tr className="text-gray-500"><th className="pr-4 text-left font-medium">Canal</th><th className="pr-4 text-right font-medium">Hoje</th><th className="text-right font-medium">Depois</th></tr></thead>
                <tbody>
                    {dosCanais.canais.map(c => (
                        <tr key={c.indice}>
                            <td className="pr-4">{c.nome}</td>
                            <td className="pr-4 text-right">{formatCurrency(c.antes)}</td>
                            <td className="text-right font-semibold">{formatCurrency(c.depois)}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
            <button type="button" className={botao} onClick={() => aplicarFechamentoDaMeta('canais')}>Baixar a receita dos canais</button>
        </Opcao>
    );

    const reajuste = planData.orcamentoPelaMeta?.reajusteMedioPct;
    const efeitoDoReajuste = typeof reajuste === 'number' && Number.isFinite(reajuste) ? ponte.receitaBase * reajuste / 100 : null;
    const semDado = ponte.linhas.filter(l => !l.temDado && l.id !== 'preco');
    const opcaoDeOndeVem = caso === 'falta' && (
        <Opcao numero={++numero} titulo="Dizer de onde vem o que falta">
            <ul className="text-sm text-gray-700 space-y-2">
                <li className="flex flex-wrap items-center gap-2">
                    <span>Reajuste médio de preço:</span>
                    <CampoPercentual rotulo="Reajuste médio (%)" valor={reajuste ?? null} onGravar={updateReajusteMedio} />
                    <span>%</span>
                    {efeitoDoReajuste !== null && <span className="font-semibold">{`${efeitoDoReajuste >= 0 ? '+ ' : ''}${formatCurrency(efeitoDoReajuste)} na receita`}</span>}
                </li>
                {semDado.map(l => {
                    const onde = ONDE_INFORMAR[l.id as Exclude<IdDaAlavanca, 'preco'>];
                    return (
                        <li key={l.id} className="flex flex-wrap items-center gap-2">
                            <span>{`${l.rotulo}: falta informar ${onde.texto(anoBase)}.`}</span>
                            {onIrPara && (
                                <button type="button" onClick={() => onIrPara(l.view, onde.aba)} className="text-brand-orange font-semibold hover:underline no-print">{onde.atalho}</button>
                            )}
                        </li>
                    );
                })}
                {semDado.length === 0 && (
                    <li>As outras alavancas já têm número. Para fechar, aumente uma delas na tela de onde vem, ou baixe a meta.</li>
                )}
            </ul>
        </Opcao>
    );

    const opcaoManter = (caso === 'passa' || caso === 'falta') && (
        <Opcao numero={++numero} titulo="Deixar como está">
            <p className="text-sm text-gray-700">A meta e os números ficam como estão. Escreva por quê: fica gravado no plano.</p>
            <label className="block text-sm">
                <span className="text-gray-600">{`Motivo (até ${LIMITE_DO_MOTIVO} caracteres)`}</span>
                <textarea
                    value={motivo}
                    maxLength={LIMITE_DO_MOTIVO}
                    onChange={e => setMotivo(e.target.value)}
                    rows={3}
                    className="mt-1 w-full p-2 border border-gray-300 rounded-lg bg-white text-gray-900"
                />
            </label>
            <button
                type="button"
                className={`${botao} disabled:opacity-50 disabled:cursor-not-allowed`}
                disabled={motivoLimpo(motivo) === ''}
                onClick={() => { if (manterAMeta(motivo)) setMotivo(''); }}
            >
                Gravar a decisão
            </button>
        </Opcao>
    );

    const textoDaDecisao = decisao && (
        `${dataCurta(decisao.em)}: você decidiu ${NOME_DA_DECISAO[decisao.decisao]}${decisao.motivo ? `. Motivo: ${decisao.motivo}` : ''}.`
    );

    return (
        <div className="space-y-8">
            <header className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 gradient-border">
                <h1 className="text-3xl font-extrabold text-gray-900 tracking-tight">Fechar a meta</h1>
                <p className="text-gray-500 mt-2">
                    {`A meta de receita de ${anoPlano} e a soma do que as áreas planejaram precisam bater. Aqui você decide como.`}
                </p>
            </header>

            <DeOndeVemAReceita onIrPara={onIrPara} />

            {decisao && (valida ? (
                <p className="text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg p-3" aria-label="Decisão gravada">
                    {`Decisão gravada em ${textoDaDecisao}`}
                </p>
            ) : (
                <div className="text-sm bg-gray-50 border border-gray-200 rounded-lg p-3 space-y-1" aria-label="Decisão anterior">
                    {(caso === 'passa' || caso === 'falta') && <p className="font-semibold text-amber-800">Os números mudaram desde a sua última decisão. Decida de novo.</p>}
                    <p className="text-gray-600">{`Decisão anterior, em ${textoDaDecisao}`}</p>
                </div>
            ))}

            {(caso === 'passa' || caso === 'falta') && (
                <section className="bg-white p-5 rounded-2xl border border-gray-200 space-y-4" aria-label="Como você quer fechar?">
                    <h2 className="text-lg font-bold text-gray-900">Como você quer fechar?</h2>
                    <p className="text-sm text-gray-600">Cada opção mostra o que muda antes de gravar. Nada muda sem o seu clique.</p>
                    <ol className="space-y-3">
                        {opcaoDaMeta}
                        {opcaoDosCanais}
                        {opcaoDeOndeVem}
                        {opcaoManter}
                    </ol>
                </section>
            )}
        </div>
    );
};

export default FecharAMeta;
