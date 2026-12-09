import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';

const { planoFalso } = vi.hoisted(() => ({ planoFalso: {} as any }));

vi.mock('../hooks/usePlanData', () => ({ usePlan: () => planoFalso }));

import DataCollection from './DataCollection';
import { roteiroDaColeta } from '../guia/roteiros/data-collection';
import { abrirOQueOPassoPede, alvosQueFaltam } from '../guia/alvos';
import { planoVazio, impostosVazios } from '../utils/levantamento/planoVazio.test.apoio';

// As cinco abas de verdade (nenhuma ficha trocada por boneco): o guia aponta para dentro de todas.
Object.assign(planoFalso, {
    anoPlano: 2027,
    anoBase: 2026,
    planData: planoVazio(),
    summary2025: {
        monthlySummary: [], receitaTotal: 0, receitaBrutaTotal: 0, custosVariaveisTotal: 0, margemBruta: 0,
        despesasTotal: 0, ebitda: 0, margemEbitda: 0, ticketMedio: 0,
        investimentoMarketingTotal: 0, cac: 0, ltv: null, relacaoLtvCac: null, roiMarketing: null,
    },
    taxes: impostosVazios(),
});

afterEach(cleanup);

describe('DataCollection — guia de preenchimento', () => {
    it('todo ponto do roteiro existe na tela', () => {
        // onIrPara: o botão "Trazer meus dados" só aparece quando a tela sabe navegar.
        const { container } = render(<DataCollection onIrPara={vi.fn()} />);
        // Só a aba aberta é desenhada. O guia abre a aba do passo e procura de novo um instante depois;
        // aqui o act faz esse papel: abre a aba, espera o React desenhar e só então confere o passo.
        const faltam = roteiroDaColeta.passos.flatMap(passo => {
            act(() => { abrirOQueOPassoPede(passo, container); });
            return alvosQueFaltam({ ...roteiroDaColeta, passos: [passo] }, container);
        });
        expect(faltam).toEqual([]);
    });

    it('cada passo de dentro de uma aba diz qual aba abrir, e o guia só abre abas', () => {
        const { container } = render(<DataCollection onIrPara={vi.fn()} />);
        const abas = Array.from(container.querySelectorAll('[data-guia-abre]')).map(b => `[data-guia="${b.getAttribute('data-guia')}"]`);
        expect(abas).toHaveLength(5);
        const prefixoDaAba: Record<string, string> = { 'col-fin-': abas[0], 'col-com-': abas[1], 'col-pes-': abas[2], 'col-mkt-': abas[3], 'col-cx-': abas[4] };
        for (const passo of roteiroDaColeta.passos) {
            const prefixo = Object.keys(prefixoDaAba).find(p => passo.alvo.includes(`"${p}`));
            expect(passo.abrir, passo.titulo).toBe(prefixo ? prefixoDaAba[prefixo] : undefined);
        }
    });
});
