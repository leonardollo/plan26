import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import GuiaDaTela from './GuiaDaTela';
import { RoteiroDaTela } from '../../guia/tipos';

const ROTEIRO: RoteiroDaTela = {
    tela: 'goal-setting', titulo: 'Tela de teste',
    passos: [
        { alvo: '#campo', titulo: 'O campo', paraQueServe: 'Serve para guardar o valor do ano.', comoPreencher: 'Digite em reais.', exemplo: '1.000,00' },
        { alvo: '#dentro', abrir: '#aba', titulo: 'Dentro da aba', paraQueServe: 'Mora dentro de uma aba fechada.' },
        { alvo: '#la-dentro', abrir: ['#aba', '#caixa'], titulo: 'Caixa dentro da aba', paraQueServe: 'Mora numa caixa fechada, dentro de uma aba fechada.' },
        { alvo: '#nao-existe', titulo: 'Ponto que sumiu', paraQueServe: 'Não está na tela neste momento.' },
    ],
};

const Tela: React.FC<{ aoSalvar: () => void; aoDigitar: () => void }> = ({ aoSalvar, aoDigitar }) => {
    const [aberta, setAberta] = React.useState(false);
    const [caixaAberta, setCaixaAberta] = React.useState(false);
    return (
        <div>
            <input id="campo" onChange={aoDigitar} />
            <button onClick={aoSalvar}>Salvar</button>
            <button id="aba" role="tab" aria-selected={aberta} onClick={() => setAberta(true)}>Aba</button>
            {aberta && <button id="caixa" aria-expanded={caixaAberta} onClick={() => setCaixaAberta(true)}>Caixa</button>}
            {aberta && caixaAberta && <p id="la-dentro">lá dentro</p>}
            <div hidden={!aberta}><p id="dentro">conteúdo</p></div>
        </div>
    );
};

const montar = (onFechar = vi.fn()) => {
    const aoSalvar = vi.fn(); const aoDigitar = vi.fn();
    render(<><Tela aoSalvar={aoSalvar} aoDigitar={aoDigitar} /><GuiaDaTela roteiro={ROTEIRO} onFechar={onFechar} /></>);
    return { aoSalvar, aoDigitar, onFechar };
};

afterEach(cleanup);

describe('GuiaDaTela', () => {
    it('abre no primeiro passo, com para que serve, como preencher e exemplo, e ilumina o ponto', () => {
        montar();
        expect(screen.getByRole('dialog', { name: 'O campo' })).toBeTruthy();
        expect(screen.getByText('Tela de teste · Passo 1 de 4')).toBeTruthy();
        expect(screen.getByText('Serve para guardar o valor do ano.')).toBeTruthy();
        expect(screen.getByText('Digite em reais.')).toBeTruthy();
        expect(screen.getByText('1.000,00')).toBeTruthy();
        expect(screen.getByTestId('guia-foco')).toBeTruthy();
        expect(screen.getByTestId('guia-ponteiro')).toBeTruthy();
        expect((screen.getByRole('button', { name: 'Voltar' }) as HTMLButtonElement).disabled).toBe(true);
    });

    it('"Próximo" e "Voltar" andam pelos passos; no último o botão vira "Terminar" e fecha', () => {
        const { onFechar } = montar();
        fireEvent.click(screen.getByRole('button', { name: 'Próximo' }));
        expect(screen.getByRole('dialog', { name: 'Dentro da aba' })).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Voltar' }));
        expect(screen.getByRole('dialog', { name: 'O campo' })).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Próximo' }));
        fireEvent.click(screen.getByRole('button', { name: 'Próximo' }));
        fireEvent.click(screen.getByRole('button', { name: 'Próximo' }));
        expect(screen.queryByRole('button', { name: 'Próximo' })).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Terminar' }));
        expect(onFechar).toHaveBeenCalledTimes(1);
    });

    it('passo dentro de aba fechada: o guia abre a aba e, assim que ela desenha, ilumina o ponto', async () => {
        montar();
        expect((document.querySelector('#dentro')!.parentElement as HTMLElement).hidden).toBe(true);
        fireEvent.click(screen.getByRole('button', { name: 'Próximo' }));
        expect(await screen.findByTestId('guia-foco')).toBeTruthy();
        expect((document.querySelector('#dentro')!.parentElement as HTMLElement).hidden).toBe(false);
    });

    it('caixa fechada dentro de aba fechada: abre a aba, depois a caixa, e ilumina o ponto (também vindo de trás)', async () => {
        montar();
        // Direto do passo 1 para o 3, sem passar pela aba aberta: é o caso de "Voltar" vindo de outra aba.
        fireEvent.keyDown(screen.getByRole('dialog'), { key: 'ArrowRight' });
        fireEvent.keyDown(screen.getByRole('dialog'), { key: 'ArrowRight' });
        expect(screen.getByRole('dialog', { name: 'Caixa dentro da aba' })).toBeTruthy();
        expect(await screen.findByTestId('guia-foco')).toBeTruthy();
        expect(document.querySelector('#la-dentro')).toBeTruthy();
    });

    it('ponto que não está na tela: explica mesmo assim e avisa, sem foco nem ponteiro', () => {
        montar();
        for (let i = 0; i < 3; i++) fireEvent.click(screen.getByRole('button', { name: 'Próximo' }));
        expect(screen.getByText('Não está na tela neste momento.')).toBeTruthy();
        expect(screen.getByText(/Este ponto não está aparecendo na tela agora/)).toBeTruthy();
        expect(screen.queryByTestId('guia-foco')).toBeNull();
        expect(screen.queryByTestId('guia-ponteiro')).toBeNull();
    });

    it('o guia inteiro não grava nem digita nada: salvar e o campo nunca são acionados', () => {
        const { aoSalvar, aoDigitar } = montar();
        for (let i = 0; i < 3; i++) fireEvent.click(screen.getByRole('button', { name: 'Próximo' }));
        fireEvent.click(screen.getByRole('button', { name: 'Terminar' }));
        expect(aoSalvar).not.toHaveBeenCalled();
        expect(aoDigitar).not.toHaveBeenCalled();
        expect((document.querySelector('#campo') as HTMLInputElement).value).toBe('');
    });

    it('Esc e o X fecham; as setas andam', () => {
        const { onFechar } = montar();
        const balao = screen.getByRole('dialog');
        fireEvent.keyDown(balao, { key: 'ArrowRight' });
        expect(screen.getByRole('dialog', { name: 'Dentro da aba' })).toBeTruthy();
        fireEvent.keyDown(screen.getByRole('dialog'), { key: 'ArrowLeft' });
        expect(screen.getByRole('dialog', { name: 'O campo' })).toBeTruthy();
        fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
        fireEvent.click(screen.getByRole('button', { name: 'Fechar o guia' }));
        expect(onFechar).toHaveBeenCalledTimes(2);
    });

    it('a tampa cobre a tela inteira (a tela por baixo não recebe clique) e avisa que nada é gravado', () => {
        montar();
        expect(screen.getByTestId('guia-tampa').className).toContain('inset-0');
        expect(screen.getByText('O guia só mostra. Nada é preenchido nem gravado.')).toBeTruthy();
    });

    it('janela baixa com o ponto embaixo: o balão vai para cima do ponto e cabe inteiro no espaço que existe', () => {
        const alturaAntes = window.innerHeight;
        Object.defineProperty(window, 'innerHeight', { configurable: true, value: 500 });
        const medida = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ top: 300, left: 100, width: 200, height: 100, bottom: 400, right: 300, x: 100, y: 300, toJSON: () => ({}) } as DOMRect);
        try {
            montar();
            const balao = screen.getByRole('dialog');
            // Abaixo do ponto sobram menos de 100 px: o balão sobe, e a altura máxima é o espaço acima do ponto.
            expect(balao.style.top).toBe('');
            expect(parseFloat(balao.style.bottom)).toBeGreaterThan(500 - 300);
            expect(parseFloat(balao.style.maxHeight)).toBeLessThanOrEqual(300 - 6);
            expect(parseFloat(balao.style.maxHeight)).toBeGreaterThan(150);
        } finally {
            medida.mockRestore();
            Object.defineProperty(window, 'innerHeight', { configurable: true, value: alturaAntes });
        }
    });

    it('ponto que ocupa a janela inteira: o balão fica preso embaixo da janela, sem sair dela', () => {
        const alturaAntes = window.innerHeight;
        Object.defineProperty(window, 'innerHeight', { configurable: true, value: 500 });
        const medida = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ top: 10, left: 100, width: 600, height: 480, bottom: 490, right: 700, x: 100, y: 10, toJSON: () => ({}) } as DOMRect);
        try {
            montar();
            const balao = screen.getByRole('dialog');
            expect(balao.style.bottom).toBe('8px');
            expect(parseFloat(balao.style.maxHeight)).toBeLessThanOrEqual(500 - 16);
        } finally {
            medida.mockRestore();
            Object.defineProperty(window, 'innerHeight', { configurable: true, value: alturaAntes });
        }
    });

    it('enquanto o guia está aberto, a tela por baixo fica inerte (nem o teclado chega nela); ao fechar, volta', () => {
        const { unmount } = render(<><div data-testid="tela"><input /></div><GuiaDaTela roteiro={ROTEIRO} onFechar={vi.fn()} /></>);
        const raizDaTela = screen.getByTestId('tela').parentElement!;
        expect(raizDaTela.hasAttribute('inert')).toBe(true);
        expect(screen.getByRole('dialog').closest('[inert]')).toBeNull();
        unmount();
        expect(raizDaTela.hasAttribute('inert')).toBe(false);
    });

    it('Tab no último botão volta ao primeiro, e Shift+Tab no primeiro vai ao último: o foco não sai do guia', () => {
        montar();
        const fechar = screen.getByRole('button', { name: 'Fechar o guia' });
        const proximo = screen.getByRole('button', { name: 'Próximo' });
        proximo.focus();
        fireEvent.keyDown(proximo, { key: 'Tab' });
        expect(document.activeElement).toBe(fechar);
        fireEvent.keyDown(fechar, { key: 'Tab', shiftKey: true });
        expect(document.activeElement).toBe(proximo);
    });

    it('ao fechar, o foco volta para o botão que abriu o guia', () => {
        const Pagina = () => {
            const [aberto, setAberto] = React.useState(false);
            return <><button onClick={() => setAberto(true)}>Abrir o guia</button>{aberto && <GuiaDaTela roteiro={ROTEIRO} onFechar={() => setAberto(false)} />}</>;
        };
        render(<Pagina />);
        const abrir = screen.getByRole('button', { name: 'Abrir o guia' });
        abrir.focus();
        fireEvent.click(abrir);
        expect(document.activeElement).toBe(screen.getByRole('dialog'));
        fireEvent.click(screen.getByRole('button', { name: 'Fechar o guia' }));
        expect(document.activeElement).toBe(abrir);
    });
});
