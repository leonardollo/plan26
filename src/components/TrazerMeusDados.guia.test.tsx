import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const { planoFalso } = vi.hoisted(() => ({ planoFalso: {} as any }));

vi.mock('../hooks/usePlanData', () => ({ usePlan: () => planoFalso }));
// O arquivo de exemplo não tem aviso de número: um a mais, para o bloco "Confira estes valores" aparecer.
vi.mock('../utils/levantamento/interpretar', async (importOriginal) => {
  const original = await importOriginal<typeof import('../utils/levantamento/interpretar')>();
  return {
    ...original,
    interpretar: (...args: Parameters<typeof original.interpretar>) => {
      const r = original.interpretar(...args);
      r.problemas.push({ gravidade: 'aviso', tipo: 'numero', aba: '2-financeiro', mensagem: 'Aba 2. Financeiro, Aluguel, março: estava como texto "1.000,00" e foi lido como 1.000,00. Confira.' });
      return r;
    },
  };
});

import TrazerMeusDados from './TrazerMeusDados';
import { roteiroDeTrazerDados } from '../guia/roteiros/importar-levantamento';
import { alvosQueFaltam } from '../guia/alvos';
import { planoVazio, metasVazias, impostosVazios } from '../utils/levantamento/planoVazio.test.apoio';

beforeEach(() => {
  Object.keys(planoFalso).forEach((k) => delete planoFalso[k]);
  Object.assign(planoFalso, {
    saveStatus: 'idle',
    motivoDoErroAoSalvar: null,
    anoPlano: 2027,
    anoBase: 2026,
    planData: planoVazio(),
    goals2026: metasVazias(),
    taxes: impostosVazios(),
    aplicarLevantamento: vi.fn(),
    importarPlanilhaFinanceira: vi.fn(),
    anosDisponiveis: [2027],
    trocarAno: vi.fn().mockResolvedValue(true),
  });
});
afterEach(cleanup);

describe('TrazerMeusDados — guia de preenchimento', () => {
  it('todo ponto do roteiro existe na tela em alguma das três etapas (enviar, prévia, gravado)', async () => {
    // A tela troca de etapa: a área de envio some na prévia, e a prévia some depois de gravar.
    const { container, rerender } = render(<TrazerMeusDados onIrPara={vi.fn()} />);
    const faltamAoEnviar = alvosQueFaltam(roteiroDeTrazerDados, container);

    const nome = 'levantamento-preenchido.xlsx';
    const arquivo = new File([readFileSync(join(__dirname, '..', 'utils', 'levantamento', '__fixtures__', nome))], nome);
    fireEvent.change(container.querySelector('input[type="file"]') as HTMLInputElement, { target: { files: [arquivo] } });
    const confirmar = await screen.findByRole('button', { name: 'Confirmar e gravar' }, { timeout: 3000 });
    const faltamNaPrevia = alvosQueFaltam(roteiroDeTrazerDados, container);

    fireEvent.click(confirmar);
    planoFalso.saveStatus = 'saving';
    rerender(<TrazerMeusDados onIrPara={vi.fn()} />);
    planoFalso.saveStatus = 'saved';
    rerender(<TrazerMeusDados onIrPara={vi.fn()} />);
    expect(screen.getByText('Levantamento importado')).toBeTruthy();
    const faltamDepoisDeGravar = alvosQueFaltam(roteiroDeTrazerDados, container);

    // Cada etapa mostra uma parte; nenhum passo pode faltar nas três.
    expect(faltamAoEnviar.filter((p) => faltamNaPrevia.includes(p) && faltamDepoisDeGravar.includes(p))).toEqual([]);
    // E cada etapa mostra mesmo a sua parte: os cartões sempre, o envio só no começo, a prévia só no meio.
    expect(faltamAoEnviar.some((p) => p.includes('trz-cartao') || p.includes('trz-enviar') || p.includes('trz-baixar'))).toBe(false);
    expect(faltamNaPrevia.some((p) => p.includes('trz-previa') || p.includes('trz-confirmar') || p.includes('trz-cancelar'))).toBe(false);
    expect(faltamDepoisDeGravar.some((p) => p.includes('trz-gravado'))).toBe(false);
  });

  it('o guia não tem o que abrir nesta tela: nenhum passo aponta para botão', () => {
    expect(roteiroDeTrazerDados.passos.filter((p) => p.abrir)).toEqual([]);
  });
});
