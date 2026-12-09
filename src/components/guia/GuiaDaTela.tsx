import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { RoteiroDaTela } from '../../guia/tipos';
import { abrirOQueOPassoPede, acharAlvo } from '../../guia/alvos';

interface Caixa { top: number; left: number; width: number; height: number }

const FOLGA = 6;
const LARGURA_DO_BALAO = 380;
const medir = (el: HTMLElement): Caixa => {
    const r = el.getBoundingClientRect();
    return { top: r.top - FOLGA, left: r.left - FOLGA, width: r.width + FOLGA * 2, height: r.height + FOLGA * 2 };
};

/**
 * Passo a passo de uma tela: escurece o resto, ilumina um ponto por vez, leva o ponteiro até ele e explica
 * para que serve e como preencher. Só mostra: não digita, não grava e não aperta botão da tela (abre, no
 * máximo, a aba ou caixa onde o ponto mora). Enquanto está aberto, a tela por baixo não recebe clique nem teclado.
 */
const GuiaDaTela: React.FC<{ roteiro: RoteiroDaTela; onFechar: () => void }> = ({ roteiro, onFechar }) => {
    const [indice, setIndice] = useState(0);
    const [caixa, setCaixa] = useState<Caixa | null>(null);
    const alvoRef = useRef<HTMLElement | null>(null);
    const balaoRef = useRef<HTMLDivElement>(null);
    const passo = roteiro.passos[indice];
    const total = roteiro.passos.length;
    const ultimo = indice === total - 1;

    const remedir = useCallback(() => setCaixa(alvoRef.current && alvoRef.current.isConnected ? medir(alvoRef.current) : null), []);

    // A cada passo: abre a aba ou caixa que ele pede, acha o ponto, traz para o meio da tela e mede.
    useLayoutEffect(() => {
        if (!passo) return;
        const localizar = (rolar: boolean) => {
            // Caixa dentro de aba: a de dentro só dá para abrir depois que a de fora desenhou.
            if (!acharAlvo(passo)) abrirOQueOPassoPede(passo);
            alvoRef.current = acharAlvo(passo);
            if (rolar) alvoRef.current?.scrollIntoView?.({ block: 'center', inline: 'nearest' });
            remedir();
        };
        localizar(true);
        // A aba pode levar um instante para desenhar, e a rolagem para assentar.
        const depois = [80, 200, 400].map(ms => window.setTimeout(() => localizar(!alvoRef.current), ms));
        return () => depois.forEach(window.clearTimeout);
    }, [passo, remedir]);

    useEffect(() => {
        window.addEventListener('resize', remedir);
        window.addEventListener('scroll', remedir, true);
        return () => { window.removeEventListener('resize', remedir); window.removeEventListener('scroll', remedir, true); };
    }, [remedir]);

    // Quem tinha o foco antes de o guia abrir (o botão que o abriu): lido na primeira montagem, antes de o balão
    // pegar o foco, para devolver ao fechar.
    const [focoDeAntes] = useState(() => (document.activeElement instanceof HTMLElement ? document.activeElement : null));
    useEffect(() => { balaoRef.current?.focus(); }, [indice]);

    // Enquanto o guia está aberto, o resto da página fica inerte: nem o mouse nem o teclado (Tab, Enter) chegam nos
    // campos e botões por baixo. Ao fechar, tudo volta como estava, e o foco volta para onde estava.
    const raizRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const inertes = Array.from(document.body.children).filter(el => el !== raizRef.current && !el.hasAttribute('inert'));
        inertes.forEach(el => el.setAttribute('inert', ''));
        return () => { inertes.forEach(el => el.removeAttribute('inert')); focoDeAntes?.focus?.(); };
    }, [focoDeAntes]);

    const avancar = () => (ultimo ? onFechar() : setIndice(i => i + 1));
    const voltar = () => setIndice(i => Math.max(0, i - 1));
    const aoTeclar = (e: React.KeyboardEvent) => {
        if (e.key === 'Tab') {
            // O foco dá a volta dentro do balão, sem sair para a página.
            const focaveis = Array.from(balaoRef.current?.querySelectorAll<HTMLElement>('button:not([disabled])') ?? []);
            if (focaveis.length === 0) { e.preventDefault(); return; }
            const primeiro = focaveis[0]; const derradeiro = focaveis[focaveis.length - 1];
            const atual = document.activeElement;
            if (e.shiftKey && (atual === primeiro || atual === balaoRef.current)) { e.preventDefault(); derradeiro.focus(); }
            else if (!e.shiftKey && atual === derradeiro) { e.preventDefault(); primeiro.focus(); }
        }
        else if (e.key === 'Escape') { e.stopPropagation(); onFechar(); }
        else if (e.key === 'ArrowRight') avancar();
        else if (e.key === 'ArrowLeft') voltar();
    };

    if (!passo) return null;

    const larguraDaJanela = window.innerWidth || 1024;
    const alturaDaJanela = window.innerHeight || 768;
    const telaEstreita = larguraDaJanela < 640;
    // O balão nunca sai da janela: a altura máxima é o espaço que existe onde ele fica, e o texto rola dentro dele.
    // Tela estreita: preso embaixo, ou em cima quando o ponto está na metade de baixo.
    // Tela larga: abaixo do ponto se couber, senão acima; se o ponto toma a janela toda, preso embaixo dela.
    const MARGEM = 8;
    const alturaLivre = alturaDaJanela - MARGEM * 2;
    let posicao: React.CSSProperties;
    if (!caixa) posicao = { top: '50%', left: '50%', transform: 'translate(-50%, -50%)', width: `min(${LARGURA_DO_BALAO}px, calc(100vw - 16px))`, maxHeight: alturaLivre };
    else if (telaEstreita) {
        const pontoEmbaixo = caixa.top + caixa.height / 2 > alturaDaJanela / 2;
        posicao = { left: MARGEM, right: MARGEM, maxHeight: Math.min(alturaDaJanela * 0.55, alturaLivre), ...(pontoEmbaixo ? { top: MARGEM } : { bottom: MARGEM }) };
    } else {
        const left = Math.max(MARGEM, Math.min(caixa.left, larguraDaJanela - LARGURA_DO_BALAO - MARGEM));
        const espacoAbaixo = alturaDaJanela - (caixa.top + caixa.height) - 12 - MARGEM;
        const espacoAcima = caixa.top - 12 - MARGEM;
        const MINIMO = 180;
        if (espacoAbaixo >= 280 || (espacoAbaixo >= MINIMO && espacoAbaixo >= espacoAcima)) {
            posicao = { left, width: LARGURA_DO_BALAO, top: caixa.top + caixa.height + 12, maxHeight: espacoAbaixo };
        } else if (espacoAcima >= MINIMO) {
            posicao = { left, width: LARGURA_DO_BALAO, bottom: alturaDaJanela - caixa.top + 12, maxHeight: espacoAcima };
        } else {
            posicao = { left, width: LARGURA_DO_BALAO, bottom: MARGEM, maxHeight: Math.min(alturaDaJanela * 0.6, alturaLivre) };
        }
    }

    return createPortal(
        <div ref={raizRef} className="guia-da-tela no-print" onKeyDown={aoTeclar}>
            {/* Tampa: a tela por baixo não recebe clique enquanto o guia explica. */}
            <div data-testid="guia-tampa" className="fixed inset-0 z-[9990]" style={caixa ? undefined : { background: 'rgba(15, 23, 42, 0.65)' }} />
            {caixa && (
                <>
                    <div data-testid="guia-foco" aria-hidden="true" className="guia-foco fixed z-[9991] rounded-lg pointer-events-none"
                        style={{ ...caixa, boxShadow: '0 0 0 3px #f97316, 0 0 0 200vmax rgba(15, 23, 42, 0.65)' }} />
                    <svg data-testid="guia-ponteiro" aria-hidden="true" className="guia-ponteiro fixed z-[9993] pointer-events-none drop-shadow-md" width="26" height="26" viewBox="0 0 24 24"
                        style={{ top: caixa.top + Math.min(caixa.height / 2, 28), left: caixa.left + Math.min(caixa.width / 2, 48) }}>
                        <path d="M4 2l15 9-6.5 1.5L16 20l-3 1.5-3.5-7.5L4 18z" fill="#fff" stroke="#0f172a" strokeWidth="1.5" strokeLinejoin="round" />
                    </svg>
                </>
            )}
            <div ref={balaoRef} role="dialog" aria-modal="true" aria-labelledby="guia-titulo" tabIndex={-1}
                className="fixed z-[9992] bg-white rounded-2xl shadow-2xl border border-gray-200 p-5 text-left outline-none overflow-y-auto"
                style={posicao}>
                <div className="flex items-start justify-between gap-3">
                    <p className="text-xs font-semibold text-brand-orange">{roteiro.titulo} · Passo {indice + 1} de {total}</p>
                    <button type="button" onClick={onFechar} aria-label="Fechar o guia" className="-mt-1 -mr-1 p-1 text-gray-400 hover:text-gray-700 text-lg leading-none">×</button>
                </div>
                <h2 id="guia-titulo" className="text-lg font-bold text-gray-900 mt-1">{passo.titulo}</h2>
                <div aria-live="polite" className="space-y-3 mt-3 text-sm text-gray-700">
                    <div>
                        <p className="text-xs font-bold uppercase tracking-wide text-gray-500">Para que serve</p>
                        <p>{passo.paraQueServe}</p>
                    </div>
                    {passo.comoPreencher && (
                        <div>
                            <p className="text-xs font-bold uppercase tracking-wide text-gray-500">Como preencher</p>
                            <p>{passo.comoPreencher}</p>
                        </div>
                    )}
                    {passo.exemplo && <p className="p-2 rounded-lg bg-orange-50 border border-orange-100 text-gray-800"><strong>Exemplo:</strong> {passo.exemplo}</p>}
                    {!caixa && <p className="text-xs text-gray-500">Este ponto não está aparecendo na tela agora. Ele só aparece em certas situações, como depois de preencher a etapa anterior.</p>}
                </div>
                <div className="flex items-center justify-between gap-2 mt-4">
                    <button type="button" onClick={voltar} disabled={indice === 0}
                        className="px-4 py-2 text-sm font-semibold rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed">Voltar</button>
                    <button type="button" onClick={avancar}
                        className="px-4 py-2 text-sm font-bold rounded-lg bg-brand-orange text-white hover:opacity-90">{ultimo ? 'Terminar' : 'Próximo'}</button>
                </div>
                <p className="text-[11px] text-gray-400 mt-3">O guia só mostra. Nada é preenchido nem gravado.</p>
            </div>
        </div>,
        document.body,
    );
};

export default GuiaDaTela;
