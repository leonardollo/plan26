import React, { useEffect, useState } from 'react';
import { usePlan } from '../hooks/usePlanData';
import { DecisaoDaMeta, MONTHS, MONTH_LABELS, View } from '../types';
import { formatCurrency } from '../utils/formatters';
import { entradaDaPonte, IdDaAlavanca, ponteDaMeta } from '../utils/calculos/orcamentoPelaMeta';
import {
    casoDaMeta, decisaoValida, fechamentoSeguro, LIMITE_DO_MOTIVO, motivoLimpo, propostaDaMeta, propostaDosCanais,
} from '../utils/calculos/fecharAMeta';
import DeOndeVemAReceita from './orcamento/DeOndeVemAReceita';
import type { IrPara } from './shared/ComoSeConecta';

const Opcao: React.FC<{ numero: number; titulo: string; guia: string; children: React.ReactNode }> = ({ numero, titulo, guia, children }) => (
    <li data-guia={guia} className="rounded-xl border border-gray-200 p-4 space-y-3" aria-label={titulo}>
        <p className="font-semibold text-gray-900"><span className="text-brand-orange">{numero}.</span> {titulo}</p>
        {children}
    </li>
);

const botao = 'px-3 py-2 bg-brand-orange text-white text-sm font-semibold rounded-lg hover:bg-orange-600 no-print';

interface Atalho { view: View; aba?: string; rotulo: string }
// Onde se informa cada alavanca que falta (a de preço se digita aqui mesmo).
const ONDE_INFORMAR: Record<Exclude<IdDaAlavanca, 'preco'>, { frase: (anoBase: number) => string; atalhos: Atalho[] }> = {
    mercado: { frase: () => 'Mercado: falta informar o crescimento do mercado ao ano, em Análise Estratégica.', atalhos: [{ view: 'strategic-analysis', rotulo: 'Abrir a Análise Estratégica' }] },
    clientesNovos: { frase: () => 'Clientes novos: falta informar a receita esperada de cada canal, em Comercial e RH › aba 1.', atalhos: [{ view: 'commercial-planning', aba: 'demand', rotulo: 'Abrir os canais' }] },
    clientesPerdidos: { frase: anoBase => `Clientes perdidos: falta informar os clientes ativos e os perdidos de ${anoBase}, em Coleta de Dados.`, atalhos: [{ view: 'data-collection', aba: 'commercial', rotulo: 'Abrir a Coleta de Dados' }] },
    // A aba Equipe só mostra o bônus: ele sai das metas de pessoas e dos dados de pessoas (bonusDeProdutividade).
    produtividade: {
        frase: () => 'O bônus de produtividade é calculado: depende das metas de pessoas (rotatividade e retorno do treinamento), em Metas e Objetivos, e dos dados de pessoas, na Coleta de Dados.',
        atalhos: [{ view: 'goal-setting', rotulo: 'Abrir Metas e Objetivos' }, { view: 'data-collection', aba: 'people', rotulo: 'Abrir os dados de pessoas' }],
    },
};

// Mesmos limites da ponte (pctSeguro): fora deles a ponte corta o número, então a tela recusa em vez de gravar.
const REAJUSTE_MIN = -100;
const REAJUSTE_MAX = 1000;
const paraTexto = (n: number | null | undefined) =>
    n === null || n === undefined || !Number.isFinite(n) ? '' : n.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
/** "5,5" → 5.5; vazio ou inválido → null. */
const lerNumero = (texto: string): number | null => {
    const limpo = texto.trim().replace(/\./g, '').replace(',', '.');
    if (limpo === '') return null;
    const n = parseFloat(limpo);
    return Number.isFinite(n) ? n : null;
};

/**
 * Reajuste médio digitável aqui: o efeito ao lado é a linha Preço da ponte calculada com o número digitado
 * (antes de gravar). Grava ao sair do campo, só se mudou e só dentro dos limites.
 */
const CampoDoReajuste: React.FC<{ valor: number | null; efeitoDe: (pct: number) => number; onGravar: (v: string) => void }> = ({ valor, efeitoDe, onGravar }) => {
    const [texto, setTexto] = useState(paraTexto(valor));
    const [focado, setFocado] = useState(false);
    useEffect(() => { if (!focado) setTexto(paraTexto(valor)); }, [valor, focado]);
    const lido = lerNumero(texto);
    const fora = lido !== null && (lido < REAJUSTE_MIN || lido > REAJUSTE_MAX);
    const efeito = lido !== null && !fora ? efeitoDe(lido) : null;
    return (
        <>
            <input
                type="text"
                inputMode="decimal"
                aria-label="Reajuste médio (%)"
                value={texto}
                placeholder="reajuste"
                onFocus={() => setFocado(true)}
                onChange={e => setTexto(e.target.value.replace(/[^0-9.,-]/g, ''))}
                onBlur={() => {
                    setFocado(false);
                    if (texto === paraTexto(valor) || fora) return;
                    onGravar(lido === null ? '' : String(lido));
                }}
                className="w-20 p-1 text-right border border-gray-300 rounded-lg bg-white text-gray-900"
            />
            <span>%</span>
            {fora
                ? <span className="font-semibold text-red-600">número fora do limite</span>
                : efeito !== null && <span className="font-semibold">{`${efeito >= 0 ? '+ ' : ''}${formatCurrency(efeito)} na receita`}</span>}
        </>
    );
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
        <Opcao guia="fec-opcao-meta" numero={++numero} titulo={`${caso === 'passa' ? 'Subir' : 'Baixar'} a meta para ${formatCurrency(daMeta.total)}`}>
            <p className="text-sm text-gray-700">
                {`Meta de hoje: ${formatCurrency(daMeta.totalAtual)}. Meta nova: ${formatCurrency(daMeta.total)}, repartida pelos meses como a receita de ${anoBase}.`}
            </p>
            <details data-guia="fec-mes-a-mes" className="text-sm">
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
        <Opcao guia="fec-opcao-canais" numero={++numero} titulo={`Baixar a receita esperada dos canais para ${formatCurrency(dosCanais.total)}`}>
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
    // O efeito é o que a ponte calcula com o reajuste digitado: a linha Preço, sem conta própria.
    const entrada = entradaDaPonte(plano);
    const efeitoDoReajuste = (pct: number) => ponteDaMeta({ ...entrada, reajusteMedioPct: pct }).linhas.find(l => l.id === 'preco')?.valor ?? 0;
    const semDado = ponte.linhas.filter(l => !l.temDado && l.id !== 'preco');
    const opcaoDeOndeVem = caso === 'falta' && (
        <Opcao guia="fec-opcao-de-onde-vem" numero={++numero} titulo="Dizer de onde vem o que falta">
            <ul className="text-sm text-gray-700 space-y-2">
                <li data-guia="fec-reajuste" className="flex flex-wrap items-center gap-2">
                    <span>Reajuste médio de preço:</span>
                    <CampoDoReajuste valor={typeof reajuste === 'number' ? reajuste : null} efeitoDe={efeitoDoReajuste} onGravar={updateReajusteMedio} />
                </li>
                {semDado.map(l => {
                    const onde = ONDE_INFORMAR[l.id as Exclude<IdDaAlavanca, 'preco'>];
                    return (
                        <li key={l.id} className="flex flex-wrap items-center gap-2">
                            <span>{onde.frase(anoBase)}</span>
                            {onIrPara && onde.atalhos.map(a => (
                                <button key={a.rotulo} type="button" onClick={() => onIrPara(a.view, a.aba)} className="text-brand-orange font-semibold hover:underline no-print">{a.rotulo}</button>
                            ))}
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
        <Opcao guia="fec-opcao-manter" numero={++numero} titulo="Deixar como está">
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
                <p data-guia="fec-decisao" className="text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg p-3" aria-label="Decisão gravada">
                    {`Decisão gravada em ${textoDaDecisao}`}
                </p>
            ) : (
                <div data-guia="fec-decisao" className="text-sm bg-gray-50 border border-gray-200 rounded-lg p-3 space-y-1" aria-label="Decisão anterior">
                    {(caso === 'passa' || caso === 'falta') && <p className="font-semibold text-amber-800">Os números mudaram desde a sua última decisão. Decida de novo.</p>}
                    <p className="text-gray-600">{`Decisão anterior, em ${textoDaDecisao}`}</p>
                </div>
            ))}

            {(caso === 'passa' || caso === 'falta') && (
                <section data-guia="fec-opcoes" className="bg-white p-5 rounded-2xl border border-gray-200 space-y-4" aria-label="Como você quer fechar?">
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
