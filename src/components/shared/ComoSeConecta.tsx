import React from 'react';
import { View } from '../../types';

export interface Conexao { texto: string; view?: View; rotuloDoAtalho?: string }

interface Props {
    /** Uma frase: o que esta tela faz no plano. */
    paraQueServe: string;
    /** De onde saem os números desta tela. */
    vemDe?: Conexao[];
    /** O que os números desta tela mudam no resto do plano. */
    vaiPara?: Conexao[];
    onIrPara?: (v: View) => void;
    /** Linha extra no fim (por exemplo, o efeito em reais). */
    children?: React.ReactNode;
}

const Itens: React.FC<{ titulo: string; itens: Conexao[]; onIrPara?: (v: View) => void }> = ({ titulo, itens, onIrPara }) => (
    <p>
        <strong>{titulo}:</strong>{' '}
        {itens.map((c, i) => (
            <React.Fragment key={`${c.texto}-${i}`}>
                {i > 0 && '; '}
                <span>{c.texto}</span>
                {c.view && c.rotuloDoAtalho && onIrPara && (
                    <>
                        {' '}
                        <button type="button" onClick={() => onIrPara(c.view as View)} className="text-brand-orange font-semibold hover:underline">{c.rotuloDoAtalho}</button>
                    </>
                )}
            </React.Fragment>
        ))}
    </p>
);

/** Faixa do topo de cada tela: para que ela serve, de onde vêm os números e o que eles mudam. Não pede preenchimento. */
const ComoSeConecta: React.FC<Props> = ({ paraQueServe, vemDe, vaiPara, onIrPara, children }) => (
    <section aria-label="Como esta tela se conecta ao plano" className="mb-4 rounded-2xl border border-blue-100 bg-blue-50/60 p-4 text-sm text-gray-700 space-y-1.5">
        <p className="font-semibold text-blue-900">{paraQueServe}</p>
        {vemDe && vemDe.length > 0 && <Itens titulo="De onde vêm os números" itens={vemDe} onIrPara={onIrPara} />}
        {vaiPara && vaiPara.length > 0 && <Itens titulo="O que eles mudam" itens={vaiPara} onIrPara={onIrPara} />}
        {children}
    </section>
);

export default ComoSeConecta;
