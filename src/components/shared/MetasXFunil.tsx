import React from 'react';
import clsx from 'clsx';
import { usePlan } from '../../hooks/usePlanData';
import { compararMetasComFunil, LinhaMetasXFunil } from '../../utils/calculos/metas';
import { formatCurrency, formatNumber, formatPercentage } from '../../utils/formatters';
import type { IrPara } from './ComoSeConecta';

interface Props {
    /** Em qual tela o quadro está: muda o atalho que leva à outra ponta. */
    onde: 'metas' | 'descida' | 'funil';
    onIrPara?: IrPara;
}

const ROTULO: Record<LinhaMetasXFunil['campo'], string> = {
    conversao: 'Taxa de conversão (de lead em venda)',
    ticket: 'Ticket médio',
    clientesNovos: 'Clientes novos no ano',
};

const SELO: Record<LinhaMetasXFunil['situacao'], { texto: string; cor: string } | null> = {
    igual: { texto: 'batem', cor: 'bg-emerald-50 text-emerald-700' },
    diferente: { texto: 'diferentes', cor: 'bg-amber-50 text-amber-800' },
    faltaNasMetas: { texto: 'falta nas metas', cor: 'bg-gray-100 text-gray-700' },
    faltaNoFunil: { texto: 'falta no funil', cor: 'bg-gray-100 text-gray-700' },
    faltaNosDois: { texto: 'falta preencher', cor: 'bg-gray-100 text-gray-700' },
    medidasDiferentes: null,
};

const valorNasMetas = (l: LinhaMetasXFunil): string | null => {
    if (l.nasMetas === null) return null;
    if (l.campo === 'conversao') return formatPercentage(l.nasMetas, 2);
    if (l.campo === 'ticket') return `${formatCurrency(l.nasMetas)} por cliente por mês`;
    return `${formatNumber(l.nasMetas)} (soma dos meses)`;
};

const valorNoFunil = (l: LinhaMetasXFunil): string | null => {
    if (l.noFunil === null) return null;
    if (l.campo === 'conversao') return `${formatPercentage(l.noFunil, 2)} (as três etapas multiplicadas)`;
    if (l.campo === 'ticket') return `${formatCurrency(l.noFunil)} por venda`;
    return `${formatNumber(l.noFunil)} vendas que a descida da meta pede`;
};

const O_QUE_FALTA_NO_FUNIL: Record<LinhaMetasXFunil['campo'], string> = {
    conversao: 'preencha as três taxas de conversão do funil',
    ticket: 'preencha a receita esperada e os leads dos canais, e as taxas do funil',
    clientesNovos: 'preencha a meta de faturamento, a receita esperada e os leads dos canais, e as taxas do funil',
};
const O_QUE_FALTA_NAS_METAS: Record<LinhaMetasXFunil['campo'], string> = {
    conversao: 'preencha a meta de taxa de conversão',
    ticket: 'preencha a meta de ticket médio',
    clientesNovos: 'preencha a meta de clientes novos por mês',
};

/** As metas comerciais lado a lado com os números do funil. Só compara: nenhum botão daqui grava no plano. */
const MetasXFunil: React.FC<Props> = ({ onde, onIrPara }) => {
    const { planData, goals2026 } = usePlan();
    const linhas = compararMetasComFunil({ planData, goals2026 });
    // No próprio funil, "Ajustar no funil" não leva a lugar nenhum: some.
    const atalho = (rotulo: string, ir: () => void) => onIrPara && !(onde === 'funil' && ir === irAoFunil) && (
        <button type="button" onClick={ir} className="text-brand-orange font-semibold hover:underline no-print">{rotulo}</button>
    );
    const irAoFunil = () => onIrPara?.('commercial-planning', 'funnel');
    const irAsMetas = () => onIrPara?.('goal-setting');
    const irADescida = () => onIrPara?.('scenario-planning');

    return (
        <section data-guia={onde === 'metas' ? 'met-funil' : undefined} className="bg-white border border-gray-200 rounded-xl p-4 space-y-3" aria-label="Suas metas comerciais × o funil que o plano usa">
            <h4 className="font-semibold text-gray-900">Suas metas comerciais × o funil que o plano usa</h4>
            <p className="text-xs text-gray-600">
                O orçamento, a descida da meta e o ritmo diário usam os números do funil. As metas comerciais servem para conferir se o funil chega aonde você quer.
            </p>
            <ul className="divide-y divide-gray-100 text-sm">
                {linhas.map(l => {
                    const selo = SELO[l.situacao];
                    const metas = valorNasMetas(l);
                    const funil = valorNoFunil(l);
                    const faltaNoFunil = l.noFunil === null;
                    const faltaNasMetas = l.nasMetas === null;
                    return (
                        <li key={l.campo} data-campo={l.campo} className="py-2 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="font-medium text-gray-800">{ROTULO[l.campo]}</span>
                                {selo && <span className={clsx('text-xs font-semibold px-2 py-0.5 rounded-full', selo.cor)}>{selo.texto}</span>}
                            </div>
                            <div className="text-gray-700">
                                Nas metas: {metas ?? <span className="text-gray-500">{O_QUE_FALTA_NAS_METAS[l.campo]}{onde === 'metas' ? ' aqui em cima' : ''}</span>}
                                {faltaNasMetas && onde !== 'metas' && <> {atalho('Ir para Metas', irAsMetas)}</>}
                            </div>
                            <div className="text-gray-700">
                                No funil: {funil ?? <span className="text-gray-500">{O_QUE_FALTA_NO_FUNIL[l.campo]}</span>}
                            </div>
                            {l.campo === 'ticket' && l.situacao === 'medidasDiferentes' && (
                                <p className="text-xs text-gray-500">São contas diferentes: um cliente pode comprar mais de uma vez por mês, ou uma venda pode valer por vários meses.</p>
                            )}
                            <div className="flex flex-wrap gap-3 text-xs">
                                {l.campo === 'conversao' && (l.situacao === 'diferente' || faltaNoFunil) && atalho('Ajustar no funil', irAoFunil)}
                                {l.campo === 'ticket' && faltaNoFunil && atalho('Ajustar no funil', irAoFunil)}
                                {l.campo === 'clientesNovos' && faltaNoFunil && atalho('Ajustar no funil', irAoFunil)}
                                {l.campo === 'clientesNovos' && l.situacao === 'diferente' && (onde === 'metas'
                                    ? atalho('Ver a descida da meta', irADescida)
                                    : atalho('Ver as metas', irAsMetas))}
                            </div>
                        </li>
                    );
                })}
            </ul>
        </section>
    );
};

export default MetasXFunil;
