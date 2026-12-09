
import React, { useMemo, useState } from 'react';
import { usePlan } from '../hooks/usePlanData';
import type { FinancialPlanSheetRow, ScenarioName } from '../types';
import { MONTHS, MONTH_LABELS } from '../types';
import { formatCurrency } from '../utils/formatters';
import clsx from 'clsx';
import InvestimentosFinanciamentos2026 from './InvestimentosFinanciamentos2026';
import ComoSeConecta, { IrPara } from './shared/ComoSeConecta';
import { calcularPlanoFinanceiro2026, giroInicialEstimado } from '../utils/calculos/planoFinanceiro';
import {
    LINHAS_BP, LINHAS_DFC, LINHAS_DRE, LinhaDoPlano, VisaoDaTabela, colunasDaVisao, diferencaDoBalanco, resumoDoAno,
    mesesEmQueOCaixaDiminui, totalDoAno, totalDoPeriodo,
} from '../utils/linhasDoPlanoFinanceiro';
import { verbaDeMarketingDosCanais } from '../utils/calculos/orcamentoPelaMeta';
import { num } from '../utils/calculos/impostos';
import FaixaFecharAMeta from './orcamento/FaixaFecharAMeta';

type FinancialStatement = 'dre' | 'dfc' | 'bp' | 'investimentos';

// Diferença até R$ 1 é arredondamento; acima disso o balanço não fecha (não deve acontecer).
const TOLERANCIA_DO_BALANCO = 1;

/** Negativo em vermelho; o sinal já vem do formato de moeda ("-R$ 50,00"). */
const corDoValor = (valor: number) => (valor < 0 ? 'text-red-600' : undefined);

const FinancialStatementTable = <T extends Record<string, FinancialPlanSheetRow>>({
    title,
    data,
    rows,
    visao,
    isBalanceSheet = false,
    guia,
}: {
    title: string;
    data: T;
    rows: (LinhaDoPlano<string> & { isHeader?: boolean })[];
    visao: VisaoDaTabela;
    isBalanceSheet?: boolean;
    /** Nome do ponto no guia de preenchimento (data-guia). */
    guia?: string;
}) => {

    const { anoPlano } = usePlan();
    // Balanço é saldo: a coluna do ano (e a do trimestre) é o último mês. Fluxo soma, salvo os saldos de caixa
    // (ver linhasDoPlanoFinanceiro).
    const regra = (row: LinhaDoPlano<string>) => (isBalanceSheet ? 'dezembro' : row.total);
    const calculateTotal = (row: LinhaDoPlano<string>) => totalDoAno(data?.[row.key], regra(row));
    // "Só o ano" mostra apenas a coluna do ano.
    const colunas = visao === 'ano' ? [] : colunasDaVisao(visao);

    return (
        <div data-guia={guia} className="overflow-x-auto rounded-2xl border border-gray-100 bg-white">
            <h3 className="p-4 text-lg font-bold text-brand-blue">{title}</h3>
            <table className="min-w-full text-sm">
                <thead className="bg-gray-50 text-gray-500">
                    <tr>
                        <th className="sticky left-0 bg-gray-50 z-10 p-3 text-left font-semibold" style={{ width: '250px' }}>Indicador</th>
                        <th className="p-3 text-right font-semibold bg-gray-200 text-gray-900 border-l border-white">
                            {isBalanceSheet ? `Saldo Dez/${String(anoPlano).slice(-2)}` : `Total ${anoPlano}`}
                        </th>
                        {colunas.map(c => <th key={c.chave} className="p-2 text-center font-medium whitespace-nowrap">{c.rotulo}</th>)}
                    </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                    {rows.filter(row => !row.opcional || !!data?.[row.key]).map((row) => {
                        const { key, label, isHeader, isBold, deOndeVem } = row;
                        if (isHeader) {
                            return <tr key={key} className="bg-orange-50"><td colSpan={2 + colunas.length} className="p-2 font-bold text-orange-800">{label}</td></tr>
                        }
                        const total = calculateTotal(row);
                        const rowData = data?.[key];
                        // Subtotal (=) destacado; a 1ª coluna tem fundo próprio para ficar fixa ao rolar de lado.
                        const fundo = isBold ? 'bg-blue-50' : 'bg-white';
                        return (
                             <tr key={key} className={clsx(isBold && 'font-bold', fundo)}>
                                <td className={clsx('sticky left-0 z-10 p-3 text-gray-800', fundo)} title={deOndeVem}>
                                    <span>{label}</span>
                                    {deOndeVem && <span className="block text-xs font-normal text-gray-500">{deOndeVem}</span>}
                                </td>
                                <td className={clsx('p-3 text-right font-semibold text-gray-900 bg-gray-50 border-l border-gray-200 whitespace-nowrap', corDoValor(total))}>{formatCurrency(total)}</td>
                                {colunas.map(c => {
                                    const valor = c.meses.length === 1 ? num(rowData?.[c.meses[0]]) : totalDoPeriodo(rowData, c.meses, regra(row));
                                    return <td key={c.chave} className={clsx('p-2 text-right text-gray-700 whitespace-nowrap', corDoValor(valor))}>{formatCurrency(valor)}</td>;
                                })}
                            </tr>
                        )
                    })}
                </tbody>
            </table>
        </div>
    );
};

const ExplanationBox: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
    <div className="mt-4 p-4 bg-gray-50 border border-gray-200 rounded-lg">
        <h4 className="font-bold text-brand-blue">{title}</h4>
        <div className="text-sm text-gray-700 mt-2 space-y-2">
            {children}
        </div>
    </div>
);

const Cartao: React.FC<{ titulo: string; valor: number | null; detalhe?: string }> = ({ titulo, valor, detalhe }) => (
    <div data-cartao className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
        <p className="text-sm font-medium text-gray-500">{titulo}</p>
        <p className={clsx('mt-1 text-2xl font-extrabold text-gray-900', valor !== null && corDoValor(valor))}>
            {valor === null ? '—' : formatCurrency(valor)}
        </p>
        {detalhe && <p className="text-xs text-gray-500">{detalhe}</p>}
    </div>
);

const FinancialPlanning2026: React.FC<{ abaInicial?: string; onIrPara?: IrPara }> = ({ abaInicial, onIrPara }) => {
    const { planData, calculateFinancialPlan2026, baseScenario, setBaseScenario, anoPlano, anoBase, scenarios2026, taxes } = usePlan();
    // Atalho de outra tela pode pedir a aba dos investimentos; qualquer outro valor abre na DRE.
    const [activeTab, setActiveTab] = useState<FinancialStatement>(abaInicial === 'investimentos' ? 'investimentos' : 'dre');
    const [visao, setVisao] = useState<VisaoDaTabela>('mes');

    // Ordem de uso: primeiro o que se digita, depois o que se lê.
    const TABS: { id: FinancialStatement, label: string }[] = [
        { id: 'investimentos', label: `1. O que vai acontecer em ${anoPlano}` },
        { id: 'dre', label: '2. Resultado (DRE)' },
        { id: 'dfc', label: '3. Fluxo de caixa' },
        { id: 'bp', label: '4. Balanço' },
    ];

    // A tela refaz a conta em memória e compara com a gravada: se diferem, os números mostrados estão velhos.
    const desatualizado = useMemo(() => {
        const refeito = calcularPlanoFinanceiro2026(
            scenarios2026?.[baseScenario]?.projection, taxes ?? {}, planData.investment, planData.investment2026, planData.financialSheet,
        );
        return JSON.stringify(refeito) !== JSON.stringify(planData.financialPlan2026);
    }, [scenarios2026, baseScenario, taxes, planData.investment, planData.investment2026, planData.financialSheet, planData.financialPlan2026]);

    const diferencaNoBalanco = diferencaDoBalanco(planData.financialPlan2026?.bp);
    // Os cartões leem o plano gravado, o mesmo que as tabelas mostram.
    const resumo = resumoDoAno(planData.financialPlan2026);

    // Pontos em que o caixa mostrado pode estar diferente do real. Só avisam: nada é mudado sem a pessoa.
    const bloco = planData.investment2026;
    const naoInformado = (v: unknown) => !(typeof v === 'number' && Number.isFinite(v));
    const estimado = giroInicialEstimado(scenarios2026?.[baseScenario]?.projection, planData.investment, planData.financialSheet);
    const longoPrazo = Math.max(0, num(planData.investment?.financing?.financiamentoLongoPrazo));
    const marketingDoResultado = totalDoAno(planData.financialPlan2026?.dre?.despesasMarketing);
    const verbaDosCanais = verbaDeMarketingDosCanais(planData);
    const caixaDiminui = mesesEmQueOCaixaDiminui(planData.financialPlan2026?.dfc);
    const avisos: { chave: string; texto: string; atalho?: { rotulo: string; ir: () => void } }[] = [];
    const irParaAba1 = { rotulo: 'Informar na aba 1', ir: () => setActiveTab('investimentos') };
    if (naoInformado(bloco?.contasAReceberInicial) || naoInformado(bloco?.contasAPagarInicial)) {
        avisos.push({
            chave: 'saldos',
            texto: `O caixa de janeiro parte de uma estimativa do que havia a receber (${formatCurrency(estimado.contasAReceber)}) e a pagar (${formatCurrency(estimado.fornecedores)}) em 31/12/${anoBase}, feita pelos prazos. Se você tem o saldo real, informe.`,
            atalho: irParaAba1,
        });
    }
    if (bloco?.impostosNoMesSeguinte !== true) {
        avisos.push({ chave: 'impostos', texto: 'Os impostos saem do caixa no mesmo mês da venda. Se você paga no mês seguinte, marque a opção.', atalho: irParaAba1 });
    }
    if (!(num(bloco?.retiradaMensal) > 0)) {
        avisos.push({ chave: 'retirada', texto: 'A retirada de lucros dos sócios está em R$ 0. Se você tira lucro, informe: o caixa real fica menor que o mostrado.', atalho: irParaAba1 });
    }
    if (longoPrazo > 0) {
        avisos.push({
            chave: 'divida',
            texto: `A dívida de longo prazo (${formatCurrency(longoPrazo)}) fica parada o ano todo: o plano só conta os juros dela. Se você paga parcelas em ${anoPlano}, passe para o curto prazo o valor que vence no ano.`,
            atalho: onIrPara ? { rotulo: 'Corrigir na Coleta', ir: () => onIrPara('data-collection', 'investment') } : undefined,
        });
    }
    if (verbaDosCanais > 0 && Math.abs(marketingDoResultado - verbaDosCanais) > 1) {
        avisos.push({
            chave: 'marketing',
            texto: `O marketing do resultado (${formatCurrency(marketingDoResultado)}) é diferente da verba dos canais (${formatCurrency(verbaDosCanais)}). O resultado usa o marketing do cenário escolhido.`,
            atalho: onIrPara ? { rotulo: 'Ver Cenários', ir: () => onIrPara('scenario-planning') } : undefined,
        });
    }

    return (
        <div className="space-y-8">
            <FaixaFecharAMeta onIrPara={onIrPara} />
            <header className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 gradient-border">
                <h1 className="text-3xl font-extrabold text-gray-900 tracking-tight">Planejamento Financeiro {anoPlano}</h1>
                <p className="text-gray-500 mt-2">
                    O resultado (DRE), o fluxo de caixa (DFC) e o balanço (BP) do cenário selecionado, com os dados que você informou.
                </p>
            </header>

            <ComoSeConecta
                paraQueServe="Aqui o orçamento do cenário escolhido vira DRE (resultado), fluxo de caixa e balanço."
                vemDe={[
                    { texto: 'a projeção do cenário escolhido, os impostos e os investimentos e financiamentos', view: 'scenario-planning', rotuloDoAtalho: 'Ver Cenários' },
                ]}
                vaiPara={[{ texto: 'os relatórios do plano' }]}
                onIrPara={onIrPara}
            />

            <div className="bg-white p-4 rounded-2xl shadow-sm border border-gray-100 flex flex-wrap gap-4 items-end">
                <div data-guia="fin-cenario">
                    <label htmlFor="scenario-select" className="block text-sm font-medium text-gray-700">Cenário usado na conta</label>
                    <select
                        id="scenario-select"
                        value={baseScenario}
                        onChange={(e) => setBaseScenario(e.target.value as ScenarioName)}
                        className="mt-1 block pl-3 pr-10 py-2 text-base border-gray-300 focus:outline-none focus:ring-brand-orange focus:border-brand-orange sm:text-sm rounded-md"
                    >
                        <option>Conservador</option>
                        <option>Otimista</option>
                        <option>Disruptivo</option>
                    </select>
                </div>
                <button
                    data-guia="fin-atualizar"
                    onClick={calculateFinancialPlan2026}
                    className="px-6 py-3 text-sm font-semibold text-white bg-brand-orange rounded-xl hover:bg-orange-700 transition-colors shadow-sm"
                >
                    Atualizar o planejamento financeiro
                </button>
                {desatualizado && (
                    <p className="flex-1 min-w-[14rem] rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm font-medium text-amber-900">
                        Estes números são de antes da sua última mudança. Clique em Atualizar.
                    </p>
                )}
            </div>

            <div data-guia="fin-cartoes" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Cartao titulo="Sobra no ano (lucro líquido)" valor={resumo.lucroLiquido} />
                <Cartao titulo="Caixa no fim do ano" valor={resumo.caixaNoFim} />
                <Cartao titulo="Menor caixa do ano (mês)" valor={resumo.menorCaixa?.valor ?? null} detalhe={resumo.menorCaixa ? MONTH_LABELS[resumo.menorCaixa.mes] : undefined} />
                <Cartao titulo="Dívida no fim do ano" valor={resumo.dividaNoFim} />
            </div>

            {resumo.primeiroMesNegativo && (
                <div role="status" className="rounded-2xl border border-red-300 bg-red-50 p-4 text-sm font-semibold text-red-800">
                    Em {MONTH_LABELS[resumo.primeiroMesNegativo.mes]} o caixa fica negativo em {formatCurrency(Math.abs(resumo.primeiroMesNegativo.valor))}: reveja prazos, retirada ou empréstimo.
                </div>
            )}

            {avisos.length > 0 && (
                <section data-guia="fin-avisos" aria-label="O que pode deixar o caixa diferente do real" className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                    <h2 className="font-bold">O que pode deixar o caixa diferente do real</h2>
                    <ul className="mt-2 list-disc space-y-2 pl-5">
                        {avisos.map(a => (
                            <li key={a.chave}>
                                {a.texto}{' '}
                                {a.atalho && (
                                    <button type="button" onClick={a.atalho.ir} className="font-semibold text-brand-orange hover:underline">{a.atalho.rotulo}</button>
                                )}
                            </li>
                        ))}
                    </ul>
                </section>
            )}

            <div data-guia="fin-como-ler" className="rounded-2xl border border-blue-100 bg-blue-50 p-4 text-sm text-gray-700">
                <h2 className="font-bold text-brand-blue">Como ler</h2>
                <p className="mt-1">O resultado mostra se sobra dinheiro depois de todos os custos e despesas.</p>
                <p>O fluxo de caixa mostra quando o dinheiro entra e sai da conta.</p>
                <p>O balanço mostra o que a empresa tem e deve no fim de cada mês.</p>
            </div>

            <div className="bg-white p-4 rounded-2xl shadow-sm border border-gray-100">
                {/* Com 4 abas, a barra rola na horizontal no celular em vez de alargar a página. */}
                <div className="border-b border-gray-200 overflow-x-auto">
                    <nav data-guia="fin-abas" className="-mb-px flex space-x-8" aria-label="Abas">
                        {TABS.map((tab) => (
                            <button
                                key={tab.id}
                                data-guia={`fin-aba-${tab.id}`}
                                data-guia-abre
                                onClick={() => setActiveTab(tab.id)}
                                className={clsx(
                                    activeTab === tab.id
                                    ? 'border-brand-orange text-brand-orange'
                                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300',
                                    'whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm'
                                )}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </nav>
                </div>

                {activeTab !== 'investimentos' && (
                    <div data-guia="fin-ver" className="mt-4 flex items-center gap-2">
                        <label htmlFor="visao-da-tabela" className="text-sm font-medium text-gray-700">Ver:</label>
                        <select
                            id="visao-da-tabela"
                            value={visao}
                            onChange={(e) => setVisao(e.target.value as VisaoDaTabela)}
                            className="rounded-md border-gray-300 py-1 pl-2 pr-8 text-sm focus:border-brand-orange focus:ring-brand-orange"
                        >
                            <option value="mes">mês a mês</option>
                            <option value="trimestre">por trimestre</option>
                            <option value="ano">só o ano</option>
                        </select>
                    </div>
                )}

                <div className="mt-6">
                    {activeTab === 'dre' && (
                        <>
                            <FinancialStatementTable title="Resultado (DRE): o que sobra das vendas" data={planData.financialPlan2026.dre} rows={LINHAS_DRE} visao={visao} guia="fin-dre" />
                            <ExplanationBox title="O que é o DRE?">
                                <p>O DRE (Demonstrativo do Resultado do Exercício) é um relatório que evidencia se as operações da empresa estão gerando lucro ou prejuízo, confrontando receitas, custos e despesas.</p>
                                <p><strong>Principais Indicadores:</strong> Lucro Bruto, EBITDA e Lucro Líquido.</p>
                            </ExplanationBox>
                        </>
                    )}
                    {activeTab === 'dfc' && (
                        <>
                            <FinancialStatementTable title="Fluxo de caixa (DFC): quando o dinheiro entra e sai" data={planData.financialPlan2026.dfc} rows={LINHAS_DFC} visao={visao} guia="fin-dfc" />
                            {caixaDiminui.length > 0 && (
                                <div data-testid="meses-de-caixa-menor" className="mt-4 rounded-2xl border border-gray-200 bg-white p-4 text-sm text-gray-700">
                                    <h4 className="font-bold text-brand-blue">Meses em que o caixa diminui</h4>
                                    <p className="mt-1">Caixa que diminui no mês não é prejuízo: pode ser compra, cliente que ainda não pagou ou dívida paga.</p>
                                    <ul className="mt-2 list-disc space-y-1 pl-5">
                                        {caixaDiminui.map(c => (
                                            <li key={c.mes}>
                                                {MONTH_LABELS[c.mes]}: {formatCurrency(c.variacao)}
                                                {c.maiorPeso && `. O que mais pesa: ${c.maiorPeso.rotulo} (${formatCurrency(c.maiorPeso.valor)}).`}
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                             <ExplanationBox title="O que é o DFC?">
                                <p>O DFC (Demonstrativo de Fluxo de Caixa) mostra as entradas e saídas de dinheiro do caixa da empresa, classificadas em atividades operacionais, de investimento e de financiamento.</p>
                                <p><strong>Principal Indicador:</strong> Saldo Final de Caixa, que indica a saúde financeira e a liquidez da empresa.</p>
                            </ExplanationBox>
                        </>
                    )}
                    {activeTab === 'bp' && (
                        <>
                             {diferencaNoBalanco > TOLERANCIA_DO_BALANCO && (
                                <div role="alert" className="mb-4 rounded-2xl border border-red-300 bg-red-50 p-4 text-sm font-semibold text-red-800">
                                    O balanço não fecha: diferença de {formatCurrency(diferencaNoBalanco)}. Avise o suporte.
                                </div>
                             )}
                             <FinancialStatementTable title="Balanço (BP): o que a empresa tem e deve" data={planData.financialPlan2026.bp} rows={LINHAS_BP} visao={visao} isBalanceSheet={true} guia="fin-bp" />
                             <ExplanationBox title="O que é o BP?">
                                <p>O Balanço Patrimonial é uma "fotografia" da situação patrimonial e financeira da empresa em uma data específica, listando seus Bens e Direitos (Ativos) e suas Obrigações (Passivo + Patrimônio Líquido).</p>
                                <p><strong>Dica de Visualização:</strong> A coluna "Saldo Dez/{String(anoPlano).slice(-2)}" mostra como você terminará o ano. Diferente do DRE, o BP não se soma mês a mês, pois representa o saldo acumulado.</p>
                            </ExplanationBox>
                        </>
                    )}
                    {activeTab === 'investimentos' && <InvestimentosFinanciamentos2026 onIrPara={onIrPara} />}
                </div>
            </div>
        </div>
    );
};

export default FinancialPlanning2026;
