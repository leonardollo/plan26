import React, { useRef, useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useFocoNaLinhaNova } from './useFocoNaLinhaNova';

afterEach(cleanup);

const Exemplo: React.FC = () => {
    const [linhas, setLinhas] = useState(['a']);
    const escopo = useRef<HTMLDivElement>(null);
    const pedirFoco = useFocoNaLinhaNova(escopo);
    return (
        <div ref={escopo}>
            {linhas.map(l => <input key={l} data-nome-linha="fixos" aria-label={`nome ${l}`} />)}
            <input data-nome-linha="variaveis" aria-label="outro grupo" />
            <button type="button" onClick={() => { pedirFoco('fixos'); setLinhas(x => [...x, 'b']); }}>Adicionar</button>
        </div>
    );
};

describe('useFocoNaLinhaNova', () => {
    it('depois de adicionar, o foco vai para o nome da linha criada', () => {
        render(<Exemplo />);
        fireEvent.click(screen.getByText('Adicionar'));
        expect(document.activeElement).toBe(screen.getByLabelText('nome b'));
    });
});
