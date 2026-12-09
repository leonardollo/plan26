import React, { useMemo, useState } from 'react';
import { usePlan } from '../hooks/usePlanData';
import { formatCurrency } from '../utils/formatters';
import { dividaLiquidaSugerida, ebitdasDoValuation, valuation, type ColunaDoValuation, type ResultadoDoValuation } from '../utils/calculos/valuation';
import CurrencyInput from './shared/CurrencyInput';

export const FRASE_DO_MULTIPLO = 'Empresas pequenas e médias costumam ser negociadas por um múltiplo do resultado anual. O número depende do setor, do tamanho e do crescimento: pergunte a quem compra e vende empresas do seu ramo. O sistema não sugere o múltiplo.';
export const NOTA_DO_VALUATION = 'É uma conta de referência, não uma avaliação formal.';

/** Múltiplo digitado: só algarismos, com uma vírgula ou um ponto decimal (vazio apaga). "1e9" e "5abc" não passam. */
export const multiploDigitadoValido = (texto: string): boolean => {
    const t = texto.trim();
    return t === '' || /^\d+(?:[.,]\d+)?$/.test(t);
};

const multiploEscrito = (m: number) => m.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
const pctEscrito = (p: number) => `${p >= 0 ? '+' : ''}${p.toFixed(1).replace('.', ',')}%`;
const reaisComSinal = (v: number) => `${v >= 0 ? '+' : ''}${formatCurrency(v)}`;

const valorOuMotivo = (c: ColunaDoValuation, campo: 'ebitda' | 'empresa' | 'socios', semDivida: string) => {
    const v = c[campo];
    if (v !== null) return formatCurrency(v);
    if (campo === 'socios' && c.empresa !== null) return semDivida;
    return c.motivo ?? '-';
};

/** A tabela "Hoje / Batendo o plano / Diferença" — a mesma na tela e no relatório do plano. */
export const TabelaDoValuation: React.FC<{ r: ResultadoDoValuation; anoPlano: number; dividaLiquida: number | null }> = ({ r, anoPlano, dividaLiquida }) => {
    const semDivida = 'informe a dívida líquida';
    const linhas: [string, React.ReactNode, React.ReactNode, React.ReactNode][] = [
        ['Resultado da operação (EBITDA)', valorOuMotivo(r.hoje, 'ebitda', semDivida), valorOuMotivo(r.plano, 'ebitda', semDivida), ''],
        ['Valor da empresa', valorOuMotivo(r.hoje, 'empresa', semDivida), valorOuMotivo(r.plano, 'empresa', semDivida),
            r.diferenca ? `${reaisComSinal(r.diferenca.reais)} (${pctEscrito(r.diferenca.pct)})` : '-'],
        ['Dívida líquida', dividaLiquida === null ? 'não informada' : formatCurrency(dividaLiquida), dividaLiquida === null ? 'não informada' : formatCurrency(dividaLiquida), ''],
        ['Valor para os sócios', valorOuMotivo(r.hoje, 'socios', semDivida), valorOuMotivo(r.plano, 'socios', semDivida),
            r.hoje.socios !== null && r.plano.socios !== null ? reaisComSinal(r.plano.socios - r.hoje.socios) : '-'],
    ];
    return (
        <table aria-label="Quanto a empresa vale" className="w-full text-sm border-collapse">
            <thead>
                <tr className="bg-gray-100 text-gray-700">
                    <th className="py-2 px-3 text-left font-semibold"><span className="sr-only">Linha</span></th>
                    <th className="py-2 px-3 text-right font-semibold">Hoje</th>
                    <th className="py-2 px-3 text-right font-semibold">Batendo o plano de {anoPlano}</th>
                    <th className="py-2 px-3 text-right font-semibold">Diferença</th>
                </tr>
            </thead>
            <tbody>
                {linhas.map(([rotulo, hoje, plano, dif]) => (
                    <tr key={rotulo} className="border-b border-gray-100">
                        <td className="py-2 px-3 text-left font-medium text-gray-800">{rotulo}</td>
                        <td className="py-2 px-3 text-right text-gray-700">{hoje}</td>
                        <td className="py-2 px-3 text-right text-gray-700">{plano}</td>
                        <td className="py-2 px-3 text-right text-gray-700">{dif}</td>
                    </tr>
                ))}
            </tbody>
        </table>
    );
};

/**
 * "Quanto a empresa vale (conta simples)": resultado da operação × múltiplo digitado, hoje e batendo o plano.
 * Os números saem de valuation() com os mesmos EBITDAs do Resumo do Plano. Nada aqui muda nota ou cenário.
 */
const ValorDaEmpresa: React.FC = () => {
    const { planData, summary2025, scenarios2026, baseScenario, anoPlano, updateValuation } = usePlan();
    const guardado = planData?.analysis?.valuation;
    const multiplo = typeof guardado?.multiplo === 'number' && Number.isFinite(guardado.multiplo) ? guardado.multiplo : null;
    const dividaLiquida = typeof guardado?.dividaLiquida === 'number' && Number.isFinite(guardado.dividaLiquida) ? guardado.dividaLiquida : null;
    const ebitdas = useMemo(() => ebitdasDoValuation(summary2025, scenarios2026?.[baseScenario]?.projection), [summary2025, scenarios2026, baseScenario]);
    const r = valuation({ ...ebitdas, multiplo, dividaLiquida });
    const sugestao = dividaLiquidaSugerida(planData?.investment?.financing);
    // Campo próprio, não o CurrencyInput: aquele tira as letras a cada tecla ("1e9" virava 19). Aqui o texto fica
    // como digitado (null = mostra o guardado) e só número válido é gravado, ao sair do campo.
    const [multiploTexto, setMultiploTexto] = useState<string | null>(null);
    const multiploInvalido = multiploTexto !== null && !multiploDigitadoValido(multiploTexto);
    const gravarMultiplo = () => {
        if (multiploTexto === null || multiploInvalido) return;
        updateValuation('multiplo', multiploTexto.trim().replace(',', '.'));
        setMultiploTexto(null);
    };

    return (
        <section aria-label="Quanto a empresa vale (conta simples)" className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 space-y-4 mt-6">
            <h2 className="text-xl font-bold text-gray-900 border-b pb-3">Quanto a empresa vale (conta simples)</h2>
            <div role="note" aria-label="O que você ganha com esta conta" className="rounded-xl border border-emerald-100 bg-emerald-50/60 p-3 text-sm text-gray-700 space-y-1">
                <p><strong>O que você ganha:</strong> ver quanto bater o plano pode somar ao valor da empresa.</p>
                <p><strong>O que o sistema faz com isso:</strong> mostra a conta aqui e no relatório do plano. Não muda a nota nem os cenários.</p>
            </div>
            <p className="text-sm text-gray-600">{FRASE_DO_MULTIPLO}</p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div data-guia="ana-valor-multiplo">
                    <label className="block text-sm font-medium text-gray-700">Múltiplo (quantas vezes o resultado anual)</label>
                    <input type="text" inputMode="decimal" aria-label="Múltiplo (quantas vezes o resultado anual)"
                        aria-invalid={multiploInvalido}
                        value={multiploTexto ?? (multiplo === null ? '' : String(multiplo).replace('.', ','))}
                        onChange={e => setMultiploTexto(e.target.value)}
                        onBlur={gravarMultiplo}
                        className="mt-1 block w-full rounded-xl border border-gray-300 p-2 sm:text-sm" />
                    {multiploInvalido && (
                        <p role="alert" className="mt-1 text-xs text-red-700">Número inválido: use só algarismos, com vírgula para os decimais (por exemplo, 5 ou 5,5).</p>
                    )}
                </div>
                <div data-guia="ana-valor-divida">
                    <label className="block text-sm font-medium text-gray-700">Dívida líquida (R$)</label>
                    <CurrencyInput aria-label="Dívida líquida (R$)" value={dividaLiquida} soGravaSeEditou placeholder=""
                        onChange={v => updateValuation('dividaLiquida', v)}
                        className="mt-1 block w-full rounded-xl border border-gray-300 p-2 sm:text-sm" />
                    <p className="mt-1 text-xs text-gray-500">Dívidas da empresa menos o dinheiro em caixa. Sobra para os sócios o valor da empresa menos essa dívida.</p>
                    {sugestao && (
                        <div role="note" aria-label="Dívida líquida sugerida" className="mt-2 rounded-lg border border-blue-100 bg-blue-50 p-2 text-xs text-gray-700 space-y-1">
                            <p>
                                <span className="font-semibold">Sugestão da Coleta de Dados:</span> {formatCurrency(sugestao.valor)}{' '}
                                (dívidas {formatCurrency(sugestao.dividas)} − caixa {formatCurrency(sugestao.caixa)})
                            </p>
                            <button type="button" onClick={() => updateValuation('dividaLiquida', String(sugestao.valor))}
                                className="font-semibold text-brand-orange hover:underline">Usar</button>
                        </div>
                    )}
                </div>
            </div>

            {multiploInvalido ? (
                <p className="text-sm text-gray-700 bg-gray-50 border border-gray-200 rounded-lg p-3">Corrija o múltiplo para ver a conta.</p>
            ) : r.motivoDoMultiplo ? (
                <p className="text-sm text-gray-700 bg-gray-50 border border-gray-200 rounded-lg p-3">{r.motivoDoMultiplo}</p>
            ) : (
                <>
                    <div data-guia="ana-valor-tabela" className="overflow-x-auto"><TabelaDoValuation r={r} anoPlano={anoPlano} dividaLiquida={dividaLiquida} /></div>
                    <div className="overflow-x-auto">
                        <h3 className="text-base font-semibold text-gray-800 mb-2">Se o múltiplo fosse outro</h3>
                        <table aria-label="Se o múltiplo fosse outro" className="w-full text-sm border-collapse">
                            <thead>
                                <tr className="bg-gray-100 text-gray-700">
                                    <th className="py-2 px-3 text-left font-semibold">Múltiplo</th>
                                    <th className="py-2 px-3 text-right font-semibold">Valor da empresa hoje</th>
                                    <th className="py-2 px-3 text-right font-semibold">Batendo o plano de {anoPlano}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {[multiplo! - 1, multiplo!, multiplo! + 1].map(m => {
                                    const s = valuation({ ...ebitdas, multiplo: m, dividaLiquida });
                                    const celula = (c: ColunaDoValuation) => (s.motivoDoMultiplo ? '-' : valorOuMotivo(c, 'empresa', ''));
                                    return (
                                        <tr key={m} className="border-b border-gray-100">
                                            <td className="py-2 px-3 text-left font-medium text-gray-800">{multiploEscrito(m)}</td>
                                            <td className="py-2 px-3 text-right text-gray-700">{celula(s.hoje)}</td>
                                            <td className="py-2 px-3 text-right text-gray-700">{celula(s.plano)}</td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </>
            )}
            <p className="text-xs text-gray-500">{NOTA_DO_VALUATION}</p>
        </section>
    );
};

export default ValorDaEmpresa;
