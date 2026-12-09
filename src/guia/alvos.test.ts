import { afterEach, describe, expect, it, vi } from 'vitest';
import { abrirOQueOPassoPede, acharAlvo, alvosQueFaltam, podeAbrir } from './alvos';
import { ROTEIROS } from './roteiros';

const montar = (html: string) => { document.body.innerHTML = html; return document.body; };
const passo = (alvo: string, abrir?: string) => ({ alvo, abrir, titulo: 't', paraQueServe: 'p' });
afterEach(() => { document.body.innerHTML = ''; });

describe('guia — achar o ponto', () => {
    it('acha o ponto que está na tela e ignora o que está em painel escondido', () => {
        const raiz = montar('<div hidden><p data-guia="x" id="a"></p></div><div><p data-guia="x" id="b"></p></div>');
        expect(acharAlvo(passo('[data-guia="x"]'), raiz)?.id).toBe('b');
        expect(acharAlvo(passo('[data-guia="nao-existe"]'), raiz)).toBeNull();
    });
});

describe('guia — caixa <details>', () => {
    it('ponto dentro de caixa fechada não conta como na tela; o summary e a própria caixa contam', () => {
        const raiz = montar('<details id="d"><summary id="s">Detalhes</summary><p id="p"></p></details>');
        expect(acharAlvo(passo('#p'), raiz)).toBeNull();
        expect(acharAlvo(passo('#s'), raiz)?.id).toBe('s');
        expect(acharAlvo(passo('#d'), raiz)?.id).toBe('d');
        (raiz.querySelector('#d') as HTMLDetailsElement).open = true;
        expect(acharAlvo(passo('#p'), raiz)?.id).toBe('p');
    });
});

describe('guia — abrir aba ou caixa', () => {
    it('clica em aba fechada; não clica em aba que já está aberta', () => {
        const raiz = montar('<button role="tab" id="t1" aria-selected="false"></button><button role="tab" id="t2" aria-selected="true"></button>');
        const c1 = vi.fn(); const c2 = vi.fn();
        raiz.querySelector('#t1')!.addEventListener('click', c1);
        raiz.querySelector('#t2')!.addEventListener('click', c2);
        expect(abrirOQueOPassoPede(passo('#x', '#t1'), raiz)).toBe(true);
        expect(abrirOQueOPassoPede(passo('#x', '#t2'), raiz)).toBe(false);
        expect(c1).toHaveBeenCalledTimes(1);
        expect(c2).not.toHaveBeenCalled();
    });

    it('nunca clica em botão comum (salvar, apagar, IA), mesmo que o roteiro aponte para ele', () => {
        const raiz = montar('<button id="salvar">Salvar</button><button id="apagar" class="tab">Apagar</button>');
        const clique = vi.fn();
        raiz.querySelectorAll('button').forEach(b => b.addEventListener('click', clique));
        expect(abrirOQueOPassoPede(passo('#x', '#salvar'), raiz)).toBe(false);
        expect(abrirOQueOPassoPede(passo('#x', '#apagar'), raiz)).toBe(false);
        expect(clique).not.toHaveBeenCalled();
        expect(podeAbrir(raiz.querySelector('#salvar')!)).toBe(false);
    });

    it('caixa com aria-expanded e botão marcado com data-guia-abre podem ser abertos', () => {
        const raiz = montar('<button id="c" aria-expanded="false"></button><button id="d" data-guia-abre></button><details><summary id="s"></summary></details>');
        for (const id of ['#c', '#d', '#s']) expect(podeAbrir(raiz.querySelector(id)!)).toBe(true);
        raiz.querySelector('#c')!.setAttribute('aria-expanded', 'true');
        expect(abrirOQueOPassoPede(passo('#x', '#c'), raiz)).toBe(false);
    });

    it('alvosQueFaltam abre a aba antes de dizer que o ponto falta', () => {
        const raiz = montar('<button role="tab" id="t" aria-selected="false"></button><div id="painel" hidden><p data-guia="dentro"></p></div>');
        raiz.querySelector('#t')!.addEventListener('click', () => raiz.querySelector('#painel')!.removeAttribute('hidden'));
        const roteiro = { tela: 'dashboard' as const, titulo: 'T', passos: [passo('[data-guia="dentro"]', '#t'), passo('[data-guia="sumiu"]')] };
        expect(alvosQueFaltam(roteiro, raiz)).toEqual(['t ([data-guia="sumiu"])']);
    });
});

describe('guia — roteiros', () => {
    it('todo roteiro é da tela em que está cadastrado, tem passos e cada passo explica para que serve', () => {
        for (const [tela, roteiro] of Object.entries(ROTEIROS)) {
            expect(roteiro!.tela).toBe(tela);
            expect(roteiro!.passos.length).toBeGreaterThan(0);
            for (const p of roteiro!.passos) {
                expect(p.titulo.trim().length, `${tela}: título`).toBeGreaterThan(0);
                expect(p.paraQueServe.trim().length, `${tela}: ${p.titulo}`).toBeGreaterThan(20);
                expect(p.alvo.trim().length, `${tela}: ${p.titulo}`).toBeGreaterThan(0);
            }
        }
    });
});
