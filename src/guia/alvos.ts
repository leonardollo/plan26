import { PassoDoGuia, RoteiroDaTela } from './tipos';

/** Só aba ou caixa que abre e fecha: o guia nunca aperta outro tipo de botão. */
const ABRIVEL = '[role="tab"], [aria-expanded], summary, [data-guia-abre]';
export const podeAbrir = (el: Element): boolean => el.matches(ABRIVEL);

const naTela = (el: Element | null): el is HTMLElement => !!el && !el.closest('[hidden]');
const jaAberto = (el: Element) => el.getAttribute('aria-selected') === 'true' || el.getAttribute('aria-expanded') === 'true'
    || (el instanceof HTMLElement && el.tagName === 'SUMMARY' && (el.parentElement as HTMLDetailsElement | null)?.open === true);

/** O ponto do passo, se está na tela agora (painel escondido não conta). */
export const acharAlvo = (passo: PassoDoGuia, raiz: ParentNode = document): HTMLElement | null => {
    for (const el of Array.from(raiz.querySelectorAll(passo.alvo))) if (naTela(el)) return el;
    return null;
};

/** Abre a aba ou caixa do passo, se ele pede uma e ela ainda está fechada. Devolve se clicou. */
export const abrirOQueOPassoPede = (passo: PassoDoGuia, raiz: ParentNode = document): boolean => {
    if (!passo.abrir) return false;
    const el = raiz.querySelector(passo.abrir);
    if (!(el instanceof HTMLElement) || !naTela(el) || !podeAbrir(el) || jaAberto(el)) return false;
    el.click();
    return true;
};

/** Para os testes: os passos cujo ponto não existe na tela, mesmo abrindo o que o passo pede. */
export const alvosQueFaltam = (roteiro: RoteiroDaTela, raiz: ParentNode = document): string[] =>
    roteiro.passos.filter(p => {
        if (acharAlvo(p, raiz)) return false;
        abrirOQueOPassoPede(p, raiz);
        return !acharAlvo(p, raiz);
    }).map(p => `${p.titulo} (${p.alvo})`);
