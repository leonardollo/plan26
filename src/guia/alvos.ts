import { PassoDoGuia, RoteiroDaTela } from './tipos';

/** Só aba ou caixa que abre e fecha: o guia nunca aperta outro tipo de botão. */
const ABRIVEL = '[role="tab"], [aria-expanded], summary, [data-guia-abre]';
export const podeAbrir = (el: Element): boolean => el.matches(ABRIVEL);

// Fora da tela: dentro de painel escondido, ou dentro de caixa <details> fechada (o <summary> dela continua à vista).
const naTela = (el: Element | null): el is HTMLElement => {
    if (!el || el.closest('[hidden]')) return false;
    const caixaFechada = el.closest('details:not([open])');
    return !caixaFechada || caixaFechada === el || el.closest('summary')?.parentElement === caixaFechada;
};
const jaAberto = (el: Element) => el.getAttribute('aria-selected') === 'true' || el.getAttribute('aria-expanded') === 'true'
    || (el instanceof HTMLElement && el.tagName === 'SUMMARY' && (el.parentElement as HTMLDetailsElement | null)?.open === true);

/** O ponto do passo, se está na tela agora (painel escondido não conta). */
export const acharAlvo = (passo: PassoDoGuia, raiz: ParentNode = document): HTMLElement | null => {
    for (const el of Array.from(raiz.querySelectorAll(passo.alvo))) if (naTela(el)) return el;
    return null;
};

/**
 * Abre o que o passo pede e ainda está fechado, de fora para dentro. Devolve se clicou em algo. A caixa de
 * dentro pode só existir depois que a aba de fora desenhar: quem chama tenta de novo enquanto o ponto não aparece.
 */
export const abrirOQueOPassoPede = (passo: PassoDoGuia, raiz: ParentNode = document): boolean => {
    let clicou = false;
    for (const seletor of ([] as string[]).concat(passo.abrir ?? [])) {
        const el = raiz.querySelector(seletor);
        if (!(el instanceof HTMLElement) || !naTela(el) || !podeAbrir(el) || jaAberto(el)) continue;
        el.click();
        clicou = true;
    }
    return clicou;
};

/** Para os testes: os passos cujo ponto não existe na tela, mesmo abrindo o que o passo pede. */
export const alvosQueFaltam = (roteiro: RoteiroDaTela, raiz: ParentNode = document): string[] =>
    roteiro.passos.filter(p => {
        if (acharAlvo(p, raiz)) return false;
        abrirOQueOPassoPede(p, raiz);
        return !acharAlvo(p, raiz);
    }).map(p => `${p.titulo} (${p.alvo})`);
