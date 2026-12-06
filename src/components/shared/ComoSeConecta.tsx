import React from 'react';
import { View } from '../../types';
import { formatCurrency } from '../../utils/formatters';
import { pontosEscritos, type EfeitoNoCenario } from '../../utils/calculos/efeitosNoCenario';

/** Atalho entre telas; `aba` (opcional) abre a tela já numa aba. */
export type IrPara = (v: View, aba?: string) => void;
export interface Conexao { texto: string; view?: View; aba?: string; rotuloDoAtalho?: string }

interface Props {
    /** Título opcional da faixa (sem ele, a faixa sai como sempre). */
    titulo?: string;
    /** Uma frase: o que esta tela faz no plano. */
    paraQueServe: string;
    /** De onde saem os números desta tela. */
    vemDe?: Conexao[];
    /** O que os números desta tela mudam no resto do plano. */
    vaiPara?: Conexao[];
    onIrPara?: IrPara;
    /** Linha extra no fim (por exemplo, o efeito em reais). */
    children?: React.ReactNode;
}

const Itens: React.FC<{ titulo: string; itens: Conexao[]; onIrPara?: IrPara }> = ({ titulo, itens, onIrPara }) => (
    <p>
        <strong>{titulo}:</strong>{' '}
        {itens.map((c, i) => (
            <React.Fragment key={`${c.texto}-${i}`}>
                {i > 0 && '; '}
                <span>{c.texto}</span>
                {c.view && c.rotuloDoAtalho && onIrPara && (
                    <>
                        {' '}
                        <button type="button" onClick={() => (c.aba ? onIrPara(c.view as View, c.aba) : onIrPara(c.view as View))} className="text-brand-orange font-semibold hover:underline">{c.rotuloDoAtalho}</button>
                    </>
                )}
            </React.Fragment>
        ))}
    </p>
);

/** Faixa do topo de cada tela: para que ela serve, de onde vêm os números e o que eles mudam. Não pede preenchimento. */
const ComoSeConecta: React.FC<Props> = ({ titulo, paraQueServe, vemDe, vaiPara, onIrPara, children }) => (
    <section aria-label="Como esta tela se conecta ao plano" className="mb-4 rounded-2xl border border-blue-100 bg-blue-50/60 p-4 text-sm text-gray-700 space-y-1.5">
        {titulo && <h2 className="text-base font-bold text-blue-900">{titulo}</h2>}
        <p className="font-semibold text-blue-900">{paraQueServe}</p>
        {vemDe && vemDe.length > 0 && <Itens titulo="De onde vêm os números" itens={vemDe} onIrPara={onIrPara} />}
        {vaiPara && vaiPara.length > 0 && <Itens titulo="O que eles mudam" itens={vaiPara} onIrPara={onIrPara} />}
        {children}
    </section>
);

/** O efeito em reais de uma nota ou bônus no cenário base, no mesmo número que o cenário usa. */
export const LinhaDoEfeito: React.FC<{ oQue: string; efeito: EfeitoNoCenario }> = ({ oQue, efeito }) => {
    const minusculo = oQue.charAt(0).toLowerCase() + oQue.slice(1);
    if (!efeito.vale) {
        return <p>Neste cenário {minusculo} não muda a receita: {efeito.porQueNaoVale}.</p>;
    }
    // Menos de 0,05 ponto não aparece na tela: some como zero.
    if (Math.abs(efeito.pontosPct) < 0.05) return <p>{oQue} não muda o crescimento do cenário base.</p>;
    const abs = pontosEscritos(Math.abs(efeito.pontosPct));
    const verbo = efeito.pontosPct > 0 ? `soma ${abs} ao crescimento` : `tira ${abs} do crescimento`;
    if (efeito.reaisNoAno === null) {
        return <p>{oQue} {verbo} do cenário base. Para ver quanto isso vale em reais, preencha a receita do ano base na Coleta de Dados.</p>;
    }
    return (
        <p>
            {oQue} {verbo} do cenário base: <strong>{efeito.reaisNoAno > 0 ? '+' : ''}{formatCurrency(efeito.reaisNoAno)}</strong> de receita no ano.
        </p>
    );
};

export default ComoSeConecta;
