
import React, { useMemo, useState } from 'react';
import { usePlan } from '../hooks/usePlanData';
import type { FinancialPlanSheetRow, ScenarioName } from '../types';
import { MONTHS, MONTH_LABELS } from '../types';
import { formatCurrency } from '../utils/formatters';
import clsx from 'clsx';
import InvestimentosFinanciamentos2026 from './InvestimentosFinanciamentos2026';
import ComoSeConecta, { IrPara } from './shared/ComoSeConecta';
import { calcularPlanoFinanceiro2026 } from '../utils/calculos/planoFinanceiro';
import {
    LINHAS_BP, LINHAS_DFC, LINHAS_DRE, LinhaDoPlano, diferencaDoBalanco, totalDoAno,
} from '../utils/linhasDoPlanoFinanceiro';

type FinancialStatement = 'dre' | 'dfc' | 'bp' | 'investimentos';

// Diferença até R$ 1 é arredondamento; acima disso o balanço não fecha (não deve acontecer).
const TOLERANCIA_DO_BALANCO = 1;

const FinancialStatementTable = <T extends Record<string, FinancialPlanSheetRow>>({
    title,
    data,
    rows,
    isBalanceSheet = false,
}: {
    title: string;
    data: T;
    rows: (LinhaDoPlano<string> & { isHeader?: boolean })[];
    isBalanceSheet?: boolean;
}) => {

    const { anoPlano } = usePlan();
    // Balanço é saldo: a coluna do ano é dezembro. Fluxo soma, salvo os saldos de caixa (ver linhasDoPlanoFinanceiro).
    const calculateTotal = (row: LinhaDoPlano<string>) =>
        totalDoAno(data?.[row.key], isBalanceSheet ? 'dezembro' : row.total);

    return (
        <div className="overflow-x-auto rounded-2xl border border-gray-100 bg-white">
            <h3 className="p-4 text-lg font-bold text-brand-blue">{title}</h3>
            <table className="min-w-full text-sm">
                <thead className="bg-gray-50 text-gray-500">
                    <tr>
                        <th className="sticky left-0 bg-gray-50 z-10 p-3 text-left font-semibold" style={{ width: '250px' }}>Indicador</th>
                        <th className="p-3 text-right font-semibold bg-gray-200 text-gray-900 border-l border-white">
                            {isBalanceSheet ? `Saldo Dez/${String(anoPlano).slice(-2)}` : `Total ${anoPlano}`}
                        </th>
                        {MONTHS.map(m => <th key={m} className="p-2 text-center font-medium">{MONTH_LABELS[m]}</th>)}
                    </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                    {rows.map((row) => {
                        const { key, label, isHeader, isBold, deOndeVem } = row;
                        if (isHeader) {
                            return <tr key={key} className="bg-orange-50"><td colSpan={14} className="p-2 font-bold text-orange-800">{label}</td></tr>
                        }
                        const total = calculateTotal(row);
                        const rowData = data?.[key];
                        return (
                             <tr key={key} className={clsx(isBold && 'font-bold bg-gray-50')}>
                                <td className="sticky left-0 bg-inherit z-10 p-3 text-gray-800" title={deOndeVem}>
                                    <span>{label}</span>
                                    {deOndeVem && <span className="block text-xs font-normal text-gray-500">{deOndeVem}</span>}
                                </td>
                                <td className="p-3 text-right font-semibold text-gray-900 bg-gray-50 border-l border-gray-200">{formatCurrency(total)}</td>
                                {MONTHS.map(month => (
                                    <td key={month} className="p-2 text-right text-gray-700">{formatCurrency(rowData?.[month])}</td>
                                ))}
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


const FinancialPlanning2026: React.FC<{ abaInicial?: string; onIrPara?: IrPara }> = ({ abaInicial, onIrPara }) => {
    const { planData, calculateFinancialPlan2026, baseScenario, setBaseScenario, anoPlano, scenarios2026, taxes } = usePlan();
    // Atalho de outra tela pode pedir a aba dos investimentos; qualquer outro valor abre na DRE.
    const [activeTab, setActiveTab] = useState<FinancialStatement>(abaInicial === 'investimentos' ? 'investimentos' : 'dre');

    const TABS: { id: FinancialStatement, label: string }[] = [
        { id: 'dre', label: 'Resultado (DRE)' },
        { id: 'dfc', label: 'Fluxo de caixa' },
        { id: 'bp', label: 'Balanço' },
        { id: 'investimentos', label: `Investimentos e financiamentos de ${anoPlano}` },
    ];

    // A tela refaz a conta em memória e compara com a gravada: se diferem, os números mostrados estão velhos.
    const desatualizado = useMemo(() => {
        const refeito = calcularPlanoFinanceiro2026(
            scenarios2026?.[baseScenario]?.projection, taxes ?? {}, planData.investment, planData.investment2026, planData.financialSheet,
        );
        return JSON.stringify(refeito) !== JSON.stringify(planData.financialPlan2026);
    }, [scenarios2026, baseScenario, taxes, planData.investment, planData.investment2026, planData.financialSheet, planData.financialPlan2026]);

    const diferencaNoBalanco = diferencaDoBalanco(planData.financialPlan2026?.bp);

    return (
        <div className="space-y-8">
            <header className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 gradient-border">
                <h1 className="text-3xl font-extrabold text-gray-900 tracking-tight">10. Planejamento Financeiro {anoPlano}</h1>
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

            <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 flex flex-wrap gap-4 justify-between items-center">
                <div>
                    <label htmlFor="scenario-select" className="block text-sm font-medium text-gray-700">Selecione o Cenário para Geração:</label>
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
                    onClick={calculateFinancialPlan2026}
                    className="px-6 py-3 text-sm font-semibold text-white bg-brand-orange rounded-xl hover:bg-orange-700 transition-colors shadow-sm"
                >
                    Atualizar o planejamento financeiro
                </button>
            </div>

            {desatualizado && (
                <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm font-medium text-amber-900">
                    Estes números são de antes da sua última mudança. Clique em Atualizar.
                </div>
            )}

            <div className="rounded-2xl border border-blue-100 bg-blue-50 p-4 text-sm text-gray-700">
                <h2 className="font-bold text-brand-blue">Como ler</h2>
                <p className="mt-1">O resultado mostra se sobra dinheiro depois de todos os custos e despesas.</p>
                <p>O fluxo de caixa mostra quando o dinheiro entra e sai da conta.</p>
                <p>O balanço mostra o que a empresa tem e deve no fim de cada mês.</p>
            </div>

            <div className="bg-white p-4 rounded-2xl shadow-sm border border-gray-100">
                {/* Com a 4ª aba, a barra rola na horizontal no celular em vez de alargar a página. */}
                <div className="border-b border-gray-200 overflow-x-auto">
                    <nav className="-mb-px flex space-x-8" aria-label="Tabs">
                        {TABS.map((tab) => (
                            <button
                                key={tab.id}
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

                <div className="mt-6">
                    {activeTab === 'dre' && (
                        <>
                            <FinancialStatementTable title="Resultado (DRE): o que sobra das vendas" data={planData.financialPlan2026.dre} rows={LINHAS_DRE} />
                            <ExplanationBox title="O que é o DRE?">
                                <p>O DRE (Demonstrativo do Resultado do Exercício) é um relatório que evidencia se as operações da empresa estão gerando lucro ou prejuízo, confrontando receitas, custos e despesas.</p>
                                <p><strong>Principais Indicadores:</strong> Lucro Bruto, EBITDA e Lucro Líquido.</p>
                            </ExplanationBox>
                        </>
                    )}
                    {activeTab === 'dfc' && (
                        <>
                            <FinancialStatementTable title="Fluxo de caixa (DFC): quando o dinheiro entra e sai" data={planData.financialPlan2026.dfc} rows={LINHAS_DFC} />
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
                             <FinancialStatementTable title="Balanço (BP): o que a empresa tem e deve" data={planData.financialPlan2026.bp} rows={LINHAS_BP} isBalanceSheet={true} />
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
