import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import ComoSeConecta, { LinhaDoEfeito } from './ComoSeConecta';

afterEach(cleanup);

describe('ComoSeConecta', () => {
    it('mostra para que serve a tela, de onde vem e para onde vai', () => {
        render(<ComoSeConecta paraQueServe="Dá uma nota ao mercado." vemDe={[{ texto: 'portfólio' }]} vaiPara={[{ texto: 'crescimento dos cenários' }]} />);
        expect(screen.getByText('Dá uma nota ao mercado.')).toBeTruthy();
        expect(screen.getByText(/De onde vêm os números/)).toBeTruthy();
        expect(screen.getByText('portfólio')).toBeTruthy();
        expect(screen.getByText(/O que eles mudam/)).toBeTruthy();
        expect(screen.getByText('crescimento dos cenários')).toBeTruthy();
    });

    it('item com tela vira atalho que leva à tela certa', () => {
        const ir = vi.fn();
        render(<ComoSeConecta paraQueServe="x" vaiPara={[{ texto: 'cenários', view: 'scenario-planning', rotuloDoAtalho: 'Ir para Cenários' }]} onIrPara={ir} />);
        fireEvent.click(screen.getByRole('button', { name: 'Ir para Cenários' }));
        expect(ir).toHaveBeenCalledWith('scenario-planning');
    });

    it('atalho com aba leva também a aba', () => {
        const ir = vi.fn();
        render(<ComoSeConecta paraQueServe="x" vaiPara={[{ texto: 'caixa', view: 'financial-planning', aba: 'investimentos', rotuloDoAtalho: 'Ir para Investimentos' }]} onIrPara={ir} />);
        fireEvent.click(screen.getByRole('button', { name: 'Ir para Investimentos' }));
        expect(ir).toHaveBeenCalledWith('financial-planning', 'investimentos');
    });

    it('sem onIrPara não há botão, só o texto', () => {
        render(<ComoSeConecta paraQueServe="x" vaiPara={[{ texto: 'cenários', view: 'scenario-planning', rotuloDoAtalho: 'Ir para Cenários' }]} />);
        expect(screen.queryByRole('button')).toBeNull();
        expect(screen.getByText('cenários')).toBeTruthy();
    });

    it('sem vemDe nem vaiPara mostra só a frase; filhos entram no fim', () => {
        render(<ComoSeConecta paraQueServe="Só isto."><span>+R$ 60.000</span></ComoSeConecta>);
        expect(screen.getByText('Só isto.')).toBeTruthy();
        expect(screen.queryByText(/De onde vêm/)).toBeNull();
        expect(screen.getByText('+R$ 60.000')).toBeTruthy();
    });
});

describe('LinhaDoEfeito', () => {
    it('com efeito: diz pontos e reais, no sentido certo', () => {
        const { container, rerender } = render(<LinhaDoEfeito oQue="A nota" efeito={{ pontosPct: 5, reaisNoAno: 60000, vale: true }} />);
        expect(container.textContent).toMatch(/A nota soma 5 pontos ao crescimento/);
        expect(container.textContent).toMatch(/60\.000/);
        rerender(<LinhaDoEfeito oQue="A nota" efeito={{ pontosPct: -2, reaisNoAno: -24000, vale: true }} />);
        expect(container.textContent).toMatch(/A nota tira 2 pontos do crescimento/);
        expect(container.textContent).toMatch(/24\.000/);
    });

    it('sem receita no ano base: não inventa valor', () => {
        const { container } = render(<LinhaDoEfeito oQue="A nota" efeito={{ pontosPct: 5, reaisNoAno: null, vale: true }} />);
        expect(container.textContent).toMatch(/preencha a receita/i);
        expect(container.textContent).not.toMatch(/R\$/);
    });

    it('não vale: mostra o motivo, sem reais', () => {
        const { container } = render(<LinhaDoEfeito oQue="A nota" efeito={{ pontosPct: 5, reaisNoAno: null, vale: false, porQueNaoVale: 'o cenário está em modo manual: a receita é a que você digitou' }} />);
        expect(container.textContent).toMatch(/Neste cenário a nota não muda a receita: o cenário está em modo manual/);
    });

    it('nota zero: diz que não muda nada', () => {
        const { container } = render(<LinhaDoEfeito oQue="O bônus" efeito={{ pontosPct: 0, reaisNoAno: 0, vale: true }} />);
        expect(container.textContent).toMatch(/O bônus não muda o crescimento/);
    });
});

describe('LinhaDoEfeito — arredondamento', () => {
    it('menos de 0,05 ponto é zero: não muda; duas casas quando uma esconderia a diferença', () => {
        const { container, rerender } = render(<LinhaDoEfeito oQue="A nota" efeito={{ pontosPct: 0.04, reaisNoAno: 48, vale: true }} />);
        expect(container.textContent).toMatch(/A nota não muda o crescimento/);
        rerender(<LinhaDoEfeito oQue="A nota" efeito={{ pontosPct: 1.25, reaisNoAno: 15000, vale: true }} />);
        expect(container.textContent).toMatch(/soma 1,25 pontos/);
    });
});
