import React from 'react';
import { formatCurrency, formatPercentage } from '../../utils/formatters';
import type { NumerosDeReferencia, ReferenciaDasMetas } from '../../utils/calculos/referenciaDasMetas';
import type { IrPara } from './ComoSeConecta';

interface Props { referencia: ReferenciaDasMetas; anoBase: number; anoPlano: number; onIrPara?: IrPara }

const Numeros: React.FC<{ n: NumerosDeReferencia }> = ({ n }) => (
    <dl className="mt-2 space-y-1 text-sm">
        {([['Faturamento', formatCurrency(n.faturamento)], ['EBITDA', formatCurrency(n.ebitda)],
            ['Margem EBITDA', n.margemPct === null ? '—' : formatPercentage(n.margemPct)]] as const).map(([rotulo, valor]) => (
            // Valor grande em coluna estreita desce para a linha de baixo, em vez de sair da caixa.
            <div key={rotulo} className="flex flex-wrap justify-between gap-x-3">
                <dt className="text-gray-600">{rotulo}</dt>
                <dd className="font-semibold text-gray-900 text-right break-words min-w-0">{valor}</dd>
            </div>
        ))}
    </dl>
);

const Atalho: React.FC<{ onClick: () => void; children: React.ReactNode }> = ({ onClick, children }) => (
    <button type="button" onClick={onClick} className="mt-2 text-sm text-brand-orange font-semibold hover:underline">{children}</button>
);

/** Só leitura: o que a pessoa já tem (ano que passou e orçamento) na hora de digitar a meta. */
const ReferenciaParaAsMetas: React.FC<Props> = ({ referencia, anoBase, anoPlano, onIrPara }) => {
    const { anoBase: base, orcamento, meta } = referencia;
    return (
        <section data-guia="met-referencia" aria-label="Números para se basear" className="p-4 border border-blue-200 bg-blue-50/60 rounded-xl">
            <h3 className="font-bold text-gray-900">Antes de digitar: os números que você já tem</h3>
            <p className="text-sm text-gray-700 mt-1">Use como régua para a meta. Nada aqui é preenchido sozinho.</p>
            <div className="mt-3 grid grid-cols-1 xl:grid-cols-2 gap-3">
                <div className="p-3 bg-white border border-gray-200 rounded-lg min-w-0">
                    <p className="text-sm font-bold text-brand-blue">O que aconteceu em {anoBase}</p>
                    {base
                        ? <Numeros n={base} />
                        : <p className="mt-2 text-sm text-gray-700">Ainda não há faturamento de {anoBase} na Coleta de Dados.</p>}
                    {onIrPara && <Atalho onClick={() => onIrPara('data-collection')}>Abrir a Coleta de Dados</Atalho>}
                </div>
                <div className="p-3 bg-white border border-gray-200 rounded-lg min-w-0">
                    <p className="text-sm font-bold text-brand-blue">
                        O que o orçamento de {anoPlano} projeta{orcamento ? ` (cenário ${orcamento.cenario})` : ''}
                    </p>
                    {orcamento
                        ? <Numeros n={orcamento} />
                        : <p className="mt-2 text-sm text-gray-700">O orçamento ainda não tem receita projetada. Ele nasce dos números de {anoBase}.</p>}
                    {orcamento?.segueAMeta && (
                        <p className="mt-2 text-sm text-gray-700">
                            Este cenário está em "Partir da meta": o faturamento dele é a meta que você digita aqui. Mude a meta e o EBITDA acima muda junto.
                        </p>
                    )}
                    {onIrPara && <Atalho onClick={() => onIrPara('scenario-planning')}>Abrir o Orçamento e Cenários</Atalho>}
                </div>
            </div>
            {meta && (
                <p className="mt-3 text-sm text-gray-800">
                    Sua meta de receita hoje: <strong>{formatCurrency(meta.faturamento)}</strong>
                    {meta.crescimentoPct !== null && <> — {meta.crescimentoPct >= 0 ? 'crescimento' : 'queda'} de <strong>{formatPercentage(Math.abs(meta.crescimentoPct))}</strong> sobre {anoBase}</>}
                    {meta.diferencaDoOrcamento !== null && Math.abs(meta.diferencaDoOrcamento) >= 1 && (
                        <>; {formatCurrency(Math.abs(meta.diferencaDoOrcamento))} {meta.diferencaDoOrcamento > 0 ? 'acima' : 'abaixo'} do que o orçamento projeta</>
                    )}.
                </p>
            )}
        </section>
    );
};

export default ReferenciaParaAsMetas;
