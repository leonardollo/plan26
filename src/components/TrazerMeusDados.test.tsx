import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';

const { planoFalso } = vi.hoisted(() => ({ planoFalso: {} as any }));

vi.mock('../hooks/usePlanData', () => ({ usePlan: () => planoFalso }));

import TrazerMeusDados from './TrazerMeusDados';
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

const CARTOES = ['Planilha de levantamento (Excel)', 'Respostas do Diagnóstico', 'Colar números do Excel'];

describe('TrazerMeusDados — uma porta de entrada', () => {
  it('um título só e três cartões, cada um com o que é, quando usar, o que preenche e um botão', () => {
    render(<TrazerMeusDados onIrPara={vi.fn()} />);
    expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent)).toEqual(['Trazer meus dados']);
    for (const nome of CARTOES) {
      const cartao = screen.getByRole('region', { name: nome });
      expect(cartao.textContent).toMatch(/O que é/);
      expect(cartao.textContent).toMatch(/Quando usar/);
      expect(cartao.textContent).toMatch(/O que preenche/);
      expect(within(cartao).getAllByRole('button').length).toBe(1);
    }
    expect(screen.getByRole('region', { name: CARTOES[0] }).textContent).toMatch(/Recomendada/);
    expect(screen.getByRole('region', { name: CARTOES[2] }).textContent).toMatch(/só os Dados Financeiros/i);
  });

  it('no celular os cartões empilham: uma coluna, três só em tela larga', () => {
    render(<TrazerMeusDados onIrPara={vi.fn()} />);
    const grade = screen.getByRole('region', { name: CARTOES[0] }).parentElement!;
    expect(grade.className).toMatch(/grid-cols-1/);
    expect(grade.className).toMatch(/md:grid-cols-3/);
  });

  it('a tela de envio da planilha continua logo abaixo dos cartões', () => {
    render(<TrazerMeusDados onIrPara={vi.fn()} />);
    const envio = screen.getByRole('button', { name: 'Escolher arquivo' });
    expect(screen.getByRole('link', { name: /Baixe o levantamento/ })).toBeTruthy();
    const cartao = screen.getByRole('region', { name: CARTOES[2] });
    expect(cartao.compareDocumentPosition(envio) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('o cartão do Diagnóstico leva à tela do Diagnóstico', () => {
    const onIrPara = vi.fn();
    render(<TrazerMeusDados onIrPara={onIrPara} />);
    fireEvent.click(within(screen.getByRole('region', { name: CARTOES[1] })).getByRole('button'));
    expect(onIrPara).toHaveBeenCalledWith('import-dpe');
  });

  it('o cartão de colar abre a mesma janela de colar; importar grava pela mesma função e oferece ir à Coleta', () => {
    const onIrPara = vi.fn();
    render(<TrazerMeusDados onIrPara={onIrPara} />);
    expect(screen.queryByLabelText('Dados copiados da planilha')).toBeNull();
    fireEvent.click(within(screen.getByRole('region', { name: CARTOES[2] })).getByRole('button'));
    const linha = ['Faturamento Bruto', ...Array(12).fill('100')].join('\t');
    fireEvent.change(screen.getByLabelText('Dados copiados da planilha'), { target: { value: linha } });
    fireEvent.click(screen.getByRole('button', { name: 'Ver o que vai entrar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Importar 1 linha' }));
    expect(planoFalso.importarPlanilhaFinanceira).toHaveBeenCalledTimes(1);
    expect(planoFalso.importarPlanilhaFinanceira.mock.calls[0][0].map((l: { chave: string }) => l.chave)).toEqual(['receitaBruta']);
    expect(screen.getByRole('status').textContent).toMatch(/1 linha importada/);
    fireEvent.click(screen.getByRole('button', { name: 'Ir para a Coleta de Dados' }));
    expect(onIrPara).toHaveBeenCalledWith('data-collection');
  });
});
