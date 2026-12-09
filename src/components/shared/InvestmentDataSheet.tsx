
import React from 'react';
import type { InvestmentData2025 } from '../../types';
import { formatCurrency, formatNumber } from '../../utils/formatters';
import CurrencyInput from './CurrencyInput';
import { usePlan } from '../../hooks/usePlanData';
import type { IrPara } from './ComoSeConecta';
import { num } from '../../utils/calculos/impostos';
import { notaDoCiclo, situacaoDoCiclo } from '../../utils/calculos/cicloFinanceiro';

interface InvestmentDataSheetProps {
  data: InvestmentData2025;
  onUpdate: (section: keyof InvestmentData2025, metric: string, value: string) => void;
  onIrPara?: IrPara;
}

/**
 * Coleta › Caixa e dívidas: a foto de 31/12 do ano base.
 *
 * "Aporte de Capital" e o CAPEX do ano base saíram da tela porque nenhuma conta os usa; o valor gravado
 * continua no plano (nada é apagado). O que acontece no ano do plano fica em Planejamento Financeiro.
 */
const InvestmentDataSheet: React.FC<InvestmentDataSheetProps> = ({ data, onUpdate, onIrPara }) => {
    const { anoPlano, anoBase } = usePlan();

    const renderInput = <S extends keyof InvestmentData2025>(
        label: string,
        section: S,
        metric: keyof InvestmentData2025[S],
        paraQueServe: string,
        unit: 'R$' | 'dias' = 'R$',
    ) => {
        // Valor estragado no JSON gravado não derruba a tela: vira número ou vazio.
        const bruto = data?.[section]?.[metric] as unknown;
        const n = typeof bruto === 'number' ? bruto : typeof bruto === 'string' && bruto.trim() !== '' ? parseFloat(bruto) : NaN;
        const value = Number.isFinite(n) ? n : null;
        return (
            <div>
                <span className="block text-sm font-medium text-gray-700">{label}</span>
                <div className="mt-1 relative rounded-md shadow-sm">
                    {unit === 'R$' && <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 z-10"><span className="text-gray-500 sm:text-sm">R$</span></div>}
                    <CurrencyInput
                        value={value}
                        onChange={(v) => onUpdate(section, metric as string, v)}
                        aria-label={label}
                        soGravaSeEditou
                        className={`block w-full rounded-xl border border-gray-300 shadow-sm focus:border-brand-orange focus:ring-1 focus:ring-brand-orange sm:text-sm p-2.5 bg-white ${unit === 'R$' ? 'pl-8' : 'pr-12'}`}
                        placeholder="0"
                    />
                    {unit === 'dias' && <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3 z-10"><span className="text-gray-500 sm:text-sm">dias</span></div>}
                </div>
                <p className="mt-1 text-xs text-gray-500">{paraQueServe}</p>
            </div>
        );
    };

    const atalhoParaOAnoDoPlano = onIrPara && (
        <button type="button" onClick={() => onIrPara('financial-planning', 'investimentos')} className="text-brand-orange font-semibold hover:underline">
            Ir para Investimentos e financiamentos de {anoPlano}
        </button>
    );

    // Dívida é só dívida: aporte de sócio não é dinheiro que a empresa deve.
    const totalDividas = num(data?.financing?.financiamentoCurtoPrazo) + num(data?.financing?.financiamentoLongoPrazo);
    const situacao = situacaoDoCiclo(data?.workingCapital);
    const ciclo = situacao.dias;
    const nota = notaDoCiclo(situacao, 'aqui');

    return (
        <div className="space-y-6">
            <div>
                <h3 data-guia="col-cx-titulo" className="font-bold text-xl text-gray-900">Caixa e dívidas em 31/12/{anoBase}</h3>
                <p className="text-sm text-gray-600 mt-1">
                    A foto do fim do ano: quanto tinha em caixa, quanto devia e em quantos dias recebe e paga. O que vai acontecer
                    em {anoPlano} (compras, empréstimos novos, retiradas) fica em Planejamento Financeiro › Investimentos e
                    financiamentos.{' '}
                    {atalhoParaOAnoDoPlano}
                </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <section data-guia="col-cx-prazos" aria-label="Prazos" className="space-y-4 p-4 border rounded-lg bg-gray-50/50">
                    <h4 className="font-bold text-lg text-gray-800">Prazos</h4>
                    <p className="text-xs text-gray-500">É o mesmo número de Planejamento Financeiro › Investimentos e financiamentos: mudar aqui muda lá.</p>
                    {renderInput('Prazo médio de recebimento', 'workingCapital', 'prazoMedioRecebimento', 'Em quantos dias, em média, você recebe dos clientes. Vira Contas a receber no balanço.', 'dias')}
                    {renderInput('Prazo médio de estocagem', 'workingCapital', 'prazoMedioEstocagem', 'Quantos dias o produto fica parado no estoque. Vira Estoques no balanço.', 'dias')}
                    {renderInput('Prazo médio de pagamento', 'workingCapital', 'prazoMedioPagamento', 'Em quantos dias, em média, você paga os fornecedores. Vira Fornecedores no balanço.', 'dias')}
                    <div data-guia="col-cx-ciclo" className="pt-2 border-t mt-4">
                        <p className="text-sm font-medium text-gray-500">Ciclo financeiro</p>
                        <p data-ciclo className="text-2xl font-black text-brand-blue">{ciclo === null ? 'Não informado' : `${formatNumber(ciclo)} dias`}</p>
                        {nota && <p data-nota-ciclo className="text-xs text-amber-700 mt-1">{nota}</p>}
                        <p className="text-xs text-gray-500 mt-1">Cálculo: recebimento + estoque − pagamento. Quantos dias o dinheiro fica preso na operação.</p>
                    </div>
                </section>

                <section data-guia="col-cx-dividas" aria-label="Dívidas" className="space-y-4 p-4 border rounded-lg bg-gray-50/50">
                    <h4 className="font-bold text-lg text-gray-800">Dívidas</h4>
                    {renderInput('Dívidas de curto prazo', 'financing', 'financiamentoCurtoPrazo', 'Empréstimos e parcelas que vencem em até 12 meses. Entra na dívida atual do Planejamento Financeiro.')}
                    {renderInput('Dívidas de longo prazo', 'financing', 'financiamentoLongoPrazo', 'O que vence depois de 12 meses. Também entra na dívida atual do Planejamento Financeiro.')}
                    <div className="pt-2 border-t mt-2">
                        <p className="text-sm font-medium text-gray-500">Total das dívidas</p>
                        <p className="text-2xl font-black text-brand-dark">{formatCurrency(totalDividas)}</p>
                    </div>
                </section>

                <section data-guia="col-cx-caixa" aria-label="Caixa" className="space-y-4 p-4 border rounded-lg bg-gray-50/50">
                    <h4 className="font-bold text-lg text-gray-800">Caixa</h4>
                    {renderInput(`Saldo final de caixa em 31/12/${anoBase}`, 'financing', 'saldoCaixaFinal2025', `Dinheiro em conta no último dia do ano. É o caixa com que ${anoPlano} começa.`)}
                </section>
            </div>

            <p className="text-sm text-gray-600">
                Compras e aportes de {anoPlano} entram em Planejamento Financeiro.{' '}
                {atalhoParaOAnoDoPlano}
            </p>
        </div>
    );
};

export default InvestmentDataSheet;
