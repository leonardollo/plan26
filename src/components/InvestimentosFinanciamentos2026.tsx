import React from 'react';
import { usePlan } from '../hooks/usePlanData';
import type { ListaInvestimento2026, Month } from '../types';
import { MONTHS, MONTH_LABELS } from '../types';
import { parcelaPrice } from '../utils/calculos/investimentos';
import { distribuicaoDoSaldo, giroInicialEstimado } from '../utils/calculos/planoFinanceiro';
import { formatCurrency } from '../utils/formatters';
import CurrencyInput from './shared/CurrencyInput';
import ComoSeConecta, { IrPara } from './shared/ComoSeConecta';
import { fotoDaEconomiaSegura, fraseDaSelicPrevista } from '../utils/economiaDoPlano';

const CAMPO = 'block w-full min-w-[7rem] rounded-xl border border-gray-300 bg-white p-2 text-sm focus:border-brand-orange focus:ring-1 focus:ring-brand-orange';
const TH = 'p-3 text-left font-semibold whitespace-nowrap';

const Secao: React.FC<{ titulo: string; guia?: string; children: React.ReactNode }> = ({ titulo, guia, children }) => (
    <section data-guia={guia} className="rounded-2xl border border-gray-100 bg-white">
        <h3 className="p-4 text-lg font-bold text-brand-blue">{titulo}</h3>
        {children}
    </section>
);

// Tabelas largas rolam na horizontal para caber em 390 px sem quebrar a página.
const Tabela: React.FC<{ cabecalho: string[]; children: React.ReactNode }> = ({ cabecalho, children }) => (
    <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
            <thead className="bg-gray-50 text-gray-500">
                <tr>
                    {cabecalho.map(c => <th key={c} className={TH}>{c}</th>)}
                    <th className="p-3"><span className="sr-only">Ações</span></th>
                </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">{children}</tbody>
        </table>
    </div>
);

const SeletorDeMes: React.FC<{ value: Month | null; onChange: (v: string) => void; rotulo: string }> = ({ value, onChange, rotulo }) => (
    <select aria-label={rotulo} value={value ?? 'jan'} onChange={e => onChange(e.target.value)} className={CAMPO}>
        {MONTHS.map(m => <option key={m} value={m}>{MONTH_LABELS[m].slice(0, 3)}</option>)}
    </select>
);

const BotaoRemover: React.FC<{ onClick: () => void }> = ({ onClick }) => (
    <td className="px-2 py-2 text-center">
        <button type="button" aria-label="Remover" onClick={onClick} className="text-red-400 hover:text-red-600 font-bold text-lg">&times;</button>
    </td>
);

const BotaoAdicionar: React.FC<{ rotulo: string; onClick: () => void }> = ({ rotulo, onClick }) => (
    <div className="p-4">
        <button type="button" onClick={onClick} className="text-brand-orange font-semibold hover:text-orange-700">{rotulo}</button>
    </div>
);

export default function InvestimentosFinanciamentos2026({ onIrPara }: { onIrPara?: IrPara } = {}): React.JSX.Element {
    const {
        planData, updateJurosDividaAtual, addItemInvestimento2026, updateItemInvestimento2026, removeItemInvestimento2026, anoPlano, anoBase,
        updateRetiradaMensal, updateInvestmentData, updateSaldoInicialDoGiro, updateImpostosNoMesSeguinte, updateSaldoInicialPorMes, scenarios2026, baseScenario,
    } = usePlan();
    // O que o sistema usa quando o saldo real não é informado: a mesma conta do fluxo de caixa.
    const estimado = giroInicialEstimado(scenarios2026?.[baseScenario]?.projection, planData.investment, planData.financialSheet);
    const bloco = planData.investment2026;
    const fraseDaSelic = fraseDaSelicPrevista(fotoDaEconomiaSegura(planData.economia), anoPlano);
    const financing = planData.investment?.financing;
    const workingCapital = planData.investment?.workingCapital;
    const editar = (lista: ListaInvestimento2026, id: string) => (campo: string) => (value: string) =>
        updateItemInvestimento2026(lista, id, campo, value);

    return (
        <div className="space-y-6">
            <h2 className="text-xl font-bold text-gray-900">Investimentos e financiamentos de {anoPlano}</h2>
            <p className="text-sm text-gray-600">
                Aqui entra o que vai acontecer em {anoPlano}. A situação de 31/12/{anoBase} (caixa e dívidas) vem da Coleta.{' '}
                {onIrPara && (
                    <button type="button" onClick={() => onIrPara('data-collection', 'investment')} className="text-brand-orange font-semibold hover:underline">
                        Ver caixa e dívidas na Coleta
                    </button>
                )}
            </p>
            <ComoSeConecta
                paraQueServe="É aqui que entra tudo o que você vai comprar ou financiar no ano."
                vemDe={[
                    { texto: 'as ações do Plano de Ação que têm custo e foram levadas para cá', view: 'action-plan', rotuloDoAtalho: 'Ver Plano de Ação' },
                    { texto: 'o levantamento, quando você o envia' },
                    { texto: `a situação de 31/12/${anoBase} (caixa e dívidas), da Coleta de Dados`, view: 'data-collection', aba: 'investment', rotuloDoAtalho: 'Ver Coleta de Dados' },
                ]}
                vaiPara={[
                    { texto: 'o resultado (cada investimento vira depreciação) e o caixa (compras, empréstimos e aportes) do Planejamento Financeiro' },
                ]}
                onIrPara={onIrPara}
            />
            <Secao guia="fin-inv-investimentos" titulo={`Investimentos ${anoPlano}`}>
                <Tabela cabecalho={['Descrição', 'Valor (R$)', 'Mês', 'Vida útil (anos)']}>
                    {bloco.investimentos.map(item => {
                        const campo = editar('investimentos', item.id);
                        return (
                            <tr key={item.id}>
                                <td className="px-2 py-2"><input aria-label="Descrição do investimento" value={item.descricao ?? ''} onChange={e => campo('descricao')(e.target.value)} className={CAMPO} /></td>
                                <td className="px-2 py-2"><CurrencyInput aria-label="Valor do investimento" value={item.valor} onChange={campo('valor')} className={CAMPO} /></td>
                                <td className="px-2 py-2"><SeletorDeMes rotulo="Mês do investimento" value={item.mes} onChange={campo('mes')} /></td>
                                <td className="px-2 py-2"><input type="number" aria-label="Vida útil (anos)" placeholder="5" value={item.vidaUtilAnos ?? ''} onChange={e => campo('vidaUtilAnos')(e.target.value)} className={CAMPO} /></td>
                                <BotaoRemover onClick={() => removeItemInvestimento2026('investimentos', item.id)} />
                            </tr>
                        );
                    })}
                </Tabela>
                <BotaoAdicionar rotulo="Adicionar investimento" onClick={() => addItemInvestimento2026('investimentos')} />
            </Secao>

            <Secao guia="fin-inv-emprestimos" titulo="Empréstimos novos">
                <Tabela cabecalho={['Descrição', 'Valor (R$)', 'Mês de entrada', 'Juros a.m. (%)', 'Nº de parcelas', 'Parcela (R$)']}>
                    {bloco.emprestimos.map(item => {
                        const campo = editar('emprestimos', item.id);
                        // Menos de 1 parcela invalida a linha no cálculo; o aviso explica por que ela não aparece.
                        const semParcelas = !(Math.floor(Number(item.parcelas) || 0) >= 1);
                        return (
                            <tr key={item.id}>
                                <td className="px-2 py-2"><input aria-label="Descrição do empréstimo" value={item.descricao ?? ''} onChange={e => campo('descricao')(e.target.value)} className={CAMPO} /></td>
                                <td className="px-2 py-2"><CurrencyInput aria-label="Valor do empréstimo" value={item.valor} onChange={campo('valor')} className={CAMPO} /></td>
                                <td className="px-2 py-2"><SeletorDeMes rotulo="Mês do empréstimo" value={item.mes} onChange={campo('mes')} /></td>
                                <td className="px-2 py-2"><input type="number" aria-label="Juros a.m. do empréstimo (%)" value={item.jurosMensalPct ?? ''} onChange={e => campo('jurosMensalPct')(e.target.value)} className={CAMPO} /></td>
                                <td className="px-2 py-2"><input type="number" aria-label="Nº de parcelas" value={item.parcelas ?? ''} onChange={e => campo('parcelas')(e.target.value)} className={CAMPO} /></td>
                                <td className="px-3 py-2 text-right whitespace-nowrap text-gray-700">
                                    {semParcelas
                                        ? <span className="text-xs text-amber-700">Informe o nº de parcelas</span>
                                        : formatCurrency(parcelaPrice(item.valor, item.jurosMensalPct, item.parcelas))}
                                </td>
                                <BotaoRemover onClick={() => removeItemInvestimento2026('emprestimos', item.id)} />
                            </tr>
                        );
                    })}
                </Tabela>
                {/* Só texto: a Selic prevista da foto do Banco Central não preenche o juro de ninguém. */}
                {fraseDaSelic && <p className="px-4 pt-3 text-sm text-gray-600">{fraseDaSelic}</p>}
                <BotaoAdicionar rotulo="Adicionar empréstimo" onClick={() => addItemInvestimento2026('emprestimos')} />
            </Secao>

            <Secao guia="fin-inv-aportes" titulo="Aportes de sócios">
                <Tabela cabecalho={['Descrição', 'Valor (R$)', 'Mês']}>
                    {bloco.aportes.map(item => {
                        const campo = editar('aportes', item.id);
                        return (
                            <tr key={item.id}>
                                <td className="px-2 py-2"><input aria-label="Descrição do aporte" value={item.descricao ?? ''} onChange={e => campo('descricao')(e.target.value)} className={CAMPO} /></td>
                                <td className="px-2 py-2"><CurrencyInput aria-label="Valor do aporte" value={item.valor} onChange={campo('valor')} className={CAMPO} /></td>
                                <td className="px-2 py-2"><SeletorDeMes rotulo="Mês do aporte" value={item.mes} onChange={campo('mes')} /></td>
                                <BotaoRemover onClick={() => removeItemInvestimento2026('aportes', item.id)} />
                            </tr>
                        );
                    })}
                </Tabela>
                <BotaoAdicionar rotulo="Adicionar aporte" onClick={() => addItemInvestimento2026('aportes')} />
            </Secao>

            <Secao guia="fin-inv-divida" titulo={`Dívida atual (31/12/${anoBase})`}>
                <div className="grid gap-4 p-4 pt-0 sm:grid-cols-3">
                    {/* Só leitura: a dívida de 31/12 do ano base vem da Coleta de Dados (digitada ou importada). */}
                    <div>
                        <p className="text-sm font-medium text-gray-700">Curto prazo</p>
                        <p className="mt-1 text-lg font-semibold text-gray-900">{formatCurrency(financing?.financiamentoCurtoPrazo)}</p>
                    </div>
                    <div>
                        <p className="text-sm font-medium text-gray-700">Longo prazo</p>
                        <p className="mt-1 text-lg font-semibold text-gray-900">{formatCurrency(financing?.financiamentoLongoPrazo)}</p>
                        {onIrPara && (
                            <button type="button" onClick={() => onIrPara('data-collection', 'investment')} className="mt-1 text-sm text-brand-orange font-semibold hover:underline">
                                Corrigir na Coleta
                            </button>
                        )}
                    </div>
                    <div>
                        <label htmlFor="juros-divida-atual" className="block text-sm font-medium text-gray-700">Juros médios a.m. da dívida atual (%)</label>
                        <input
                            id="juros-divida-atual"
                            type="number"
                            value={bloco.jurosDividaAtualPct ?? ''}
                            onChange={e => updateJurosDividaAtual(e.target.value)}
                            className={`mt-1 ${CAMPO}`}
                        />
                    </div>
                </div>
            </Secao>

            <Secao guia="fin-inv-retirada" titulo="Retirada de lucros dos sócios">
                <div className="p-4 pt-0 sm:max-w-sm">
                    <p className="text-sm font-medium text-gray-700" aria-hidden="true">Retirada de lucros dos sócios por mês (R$)</p>
                    <CurrencyInput
                        aria-label="Retirada de lucros dos sócios por mês (R$)"
                        value={bloco.retiradaMensal ?? null}
                        onChange={updateRetiradaMensal}
                        className={`mt-1 ${CAMPO}`}
                    />
                    <p className="mt-1 text-xs text-gray-500">Sai do caixa todo mês e não entra no resultado.</p>
                </div>
            </Secao>

            <Secao guia="fin-inv-saldos" titulo={`A receber e a pagar em 31/12/${anoBase}`}>
                <p className="px-4 text-xs text-gray-500">
                    Opcional. É o saldo real do fim de {anoBase}: o que os clientes ainda deviam e o que você ainda devia a fornecedores.
                    Muda o caixa dos primeiros meses; não muda o lucro. Deixe vazio para o sistema estimar pelos prazos.
                </p>
                <div className="grid gap-4 p-4 sm:grid-cols-2">
                    {SALDOS_INICIAIS.map(({ campo, rotulo, estimativa }) => (
                        <div key={campo}>
                            <p className="text-sm font-medium text-gray-700" aria-hidden="true">{rotulo}</p>
                            <CurrencyInput
                                aria-label={rotulo}
                                value={bloco[campo] ?? null}
                                onChange={(v: string) => updateSaldoInicialDoGiro(campo, v)}
                                soGravaSeEditou
                                className={`mt-1 ${CAMPO}`}
                            />
                            <p className="mt-1 text-xs text-gray-500">
                                {typeof bloco[campo] === 'number'
                                    ? `Você informou o saldo real. A estimativa pelos prazos seria ${formatCurrency(estimado[estimativa])}.`
                                    : `Sem preencher, o sistema usa a estimativa pelos prazos: ${formatCurrency(estimado[estimativa])}.`}
                            </p>
                        </div>
                    ))}
                </div>
                {SALDOS_INICIAIS.map(({ campo, porMes, tituloPorMes, verbo }) => {
                    const saldo = bloco[campo];
                    // Só há o que distribuir com saldo informado e maior que zero.
                    if (!(typeof saldo === 'number' && saldo > 0)) return null;
                    const d = distribuicaoDoSaldo(saldo, bloco[porMes]);
                    return (
                        <div key={porMes} data-guia="fin-inv-saldos-por-mes" role="group" aria-label={tituloPorMes} className="border-t border-gray-100 p-4">
                            <p className="text-sm font-medium text-gray-700">{tituloPorMes}</p>
                            <p className="text-xs text-gray-500">
                                Opcional. Sem preencher, os {formatCurrency(saldo)} {verbo} todos em janeiro. O que você não puser em mês nenhum também {verbo === 'entram' ? 'entra' : 'sai'} em janeiro.
                            </p>
                            <div className="mt-2 overflow-x-auto">
                                <div className="flex gap-2">
                                    {MONTHS.map(m => (
                                        <label key={m} className="block min-w-[7rem] text-xs text-gray-500">
                                            {MONTH_LABELS[m].slice(0, 3)}
                                            <CurrencyInput
                                                aria-label={`${tituloPorMes}: ${MONTH_LABELS[m]}`}
                                                value={bloco[porMes]?.[m] ?? null}
                                                onChange={(v: string) => updateSaldoInicialPorMes(porMes, m, v)}
                                                soGravaSeEditou
                                                className={CAMPO}
                                            />
                                        </label>
                                    ))}
                                </div>
                            </div>
                            {d.distribuido && d.aMais > 0 && (
                                <p role="alert" className="mt-2 text-sm font-medium text-red-700">
                                    Os meses somam {formatCurrency(d.aMais)} a mais que o saldo. O que passa do saldo não entra na conta.
                                </p>
                            )}
                            {d.distribuido && d.aMais === 0 && (
                                <p className="mt-2 text-sm text-gray-700">
                                    {d.semDistribuir > 0
                                        ? `Falta distribuir ${formatCurrency(d.semDistribuir)}: ${verbo === 'entram' ? 'entra' : 'sai'} em janeiro, junto com o que você pôs em janeiro.`
                                        : 'O saldo todo está distribuído pelos meses.'}
                                </p>
                            )}
                        </div>
                    );
                })}
            </Secao>

            <Secao guia="fin-inv-impostos" titulo="Quando os impostos saem do caixa">
                <div className="p-4 pt-0">
                    <label className="flex items-start gap-3 text-sm text-gray-800">
                        <input
                            type="checkbox"
                            className="mt-1 h-4 w-4 rounded border-gray-300 text-brand-orange focus:ring-brand-orange"
                            checked={bloco.impostosNoMesSeguinte === true}
                            onChange={e => updateImpostosNoMesSeguinte(e.target.checked)}
                        />
                        <span>Pago os impostos da venda no mês seguinte, e o imposto de renda no mês depois de cada trimestre</span>
                    </label>
                    <p className="mt-2 text-xs text-gray-500">
                        Sem marcar, o imposto sai do caixa no mesmo mês da venda. Marcar não muda o lucro: muda só o mês em que o dinheiro sai.
                        Em janeiro sai o imposto de dezembro de {anoBase}.
                    </p>
                </div>
            </Secao>

            <Secao guia="fin-inv-prazos" titulo="Prazos do capital de giro">
                {/* Mesmo dado e mesmo atualizador da Coleta de Dados › Caixa e dívidas: editável nos dois lugares. */}
                <p className="px-4 text-xs text-gray-500">Em dias. 0 = à vista / sem estoque. É o mesmo número da Coleta: mudar aqui muda lá.</p>
                <div className="grid gap-4 p-4 sm:grid-cols-3">
                    {PRAZOS.map(({ campo, rotulo }) => (
                        <div key={campo}>
                            <label htmlFor={`prazo-${campo}`} className="block text-sm font-medium text-gray-700">{rotulo}</label>
                            <input
                                id={`prazo-${campo}`}
                                type="number"
                                min={0}
                                value={workingCapital?.[campo] ?? ''}
                                onChange={e => updateInvestmentData('workingCapital', campo, e.target.value)}
                                className={`mt-1 ${CAMPO}`}
                            />
                        </div>
                    ))}
                </div>
            </Secao>
        </div>
    );
}

const SALDOS_INICIAIS = [
    { campo: 'contasAReceberInicial', rotulo: 'A receber de clientes (R$)', estimativa: 'contasAReceber', porMes: 'contasAReceberInicialPorMes', tituloPorMes: 'Em que mês os clientes pagam esse saldo', verbo: 'entram' },
    { campo: 'contasAPagarInicial', rotulo: 'A pagar a fornecedores (R$)', estimativa: 'fornecedores', porMes: 'contasAPagarInicialPorMes', tituloPorMes: 'Em que mês você paga esse saldo', verbo: 'saem' },
] as const;

const PRAZOS = [
    { campo: 'prazoMedioRecebimento', rotulo: 'Prazo médio de recebimento (dias)' },
    { campo: 'prazoMedioEstocagem', rotulo: 'Prazo médio de estoque (dias)' },
    { campo: 'prazoMedioPagamento', rotulo: 'Prazo médio de pagamento (dias)' },
] as const;
