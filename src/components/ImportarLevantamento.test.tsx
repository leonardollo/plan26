import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const { planoFalso, avisoExtra } = vi.hoisted(() => ({ planoFalso: {} as any, avisoExtra: { ligado: false } }));

vi.mock('../hooks/usePlanData', () => ({ usePlan: () => planoFalso }));
// Um aviso de número a mais, quando o teste pede: o arquivo de exemplo não tem nenhum.
vi.mock('../utils/levantamento/interpretar', async (importOriginal) => {
  const original = await importOriginal<typeof import('../utils/levantamento/interpretar')>();
  return {
    ...original,
    interpretar: (...args: Parameters<typeof original.interpretar>) => {
      const r = original.interpretar(...args);
      if (avisoExtra.ligado) {
        r.problemas.push({
          gravidade: 'aviso', tipo: 'numero', aba: '2-financeiro', onde: 'Aluguel › Aluguel, março',
          mensagem: 'Aba 2. Financeiro, Aluguel › Aluguel, março: estava como texto "1.000,00" e foi lido como 1.000,00. Confira.',
        });
      }
      return r;
    },
  };
});

import ImportarLevantamento from './ImportarLevantamento';
import { planoVazio, metasVazias, impostosVazios } from '../utils/levantamento/planoVazio.test.apoio';
import { formatCurrency } from '../utils/formatters';

const FIX = join(__dirname, '..', 'utils', 'levantamento', '__fixtures__');
const ESPERADO = JSON.parse(readFileSync(join(FIX, 'levantamento-preenchido.esperado.json'), 'utf8'));
const COLS = 'BCDEFGHIJKLM'.split('');
const somaDe = (...prefixos: string[]) =>
  Object.entries(ESPERADO.abas['2-financeiro'] as Record<string, Record<string, number>>)
    .filter(([k]) => prefixos.some((p) => k.startsWith(p)))
    .reduce((s, [, c]) => s + COLS.reduce((t, col) => t + (c[col] ?? 0), 0), 0);
const dinheiro = (n: number) => formatCurrency(n).replace(/\s/g, ' ');

beforeEach(() => {
  avisoExtra.ligado = false;
  Object.assign(planoFalso, {
    anoPlano: 2027,
    anoBase: 2026,
    planData: planoVazio(),
    goals2026: metasVazias(),
    taxes: impostosVazios(),
    aplicarLevantamento: vi.fn(),
  });
});
afterEach(cleanup);

const enviar = (container: HTMLElement, arquivo: File) => {
  const entrada = container.querySelector('input[type="file"]') as HTMLInputElement;
  fireEvent.change(entrada, { target: { files: [arquivo] } });
};
const doFixture = (nome = 'levantamento-preenchido.xlsx') => new File([readFileSync(join(FIX, nome))], nome);

describe('ImportarLevantamento', () => {
  it('mostra onde baixar a planilha', () => {
    render(<ImportarLevantamento />);
    const link = screen.getByRole('link', { name: /Baixe o levantamento/ });
    expect(link.getAttribute('href')).toMatch(/^\/modelos\/PLAN-levantamento-\d{4}\.xlsx$/);
  });

  it('arquivo preenchido: a prévia mostra os totais do ano e o botão de confirmar', async () => {
    const { container } = render(<ImportarLevantamento />);
    enviar(container, doFixture());
    await screen.findByRole('button', { name: 'Confirmar e gravar' }, { timeout: 3000 });
    const receita = somaDe('mes/receita-bruta/');
    const impostos = somaDe('mes/impostos-sobre-a-venda/');
    const variaveis = somaDe('mes/custo-do-que-foi-vendido/', 'mes/comissoes-e-taxas/', 'mes/fretes/');
    const fixos = somaDe('mes/folha-de-pagamento/', 'mes/aluguel/', 'mes/despesas-operacionais/', 'mes/marketing/', 'mes/administrativo/', 'mes/outros-custos-fixos/');
    const resumo = screen.getByRole('region', { name: /Resumo do ano/ });
    for (const v of [receita, impostos, variaveis, fixos, receita - impostos - variaveis - fixos]) {
      expect(resumo.textContent!.replace(/\s/g, ' ')).toContain(dinheiro(v));
    }
    expect(screen.getByText(/Confira com a aba Conferência da sua planilha/)).toBeTruthy();
    expect(screen.getAllByText(/campos preenchidos/).length).toBe(9);
    expect(screen.getByText(/Fica só guardado/)).toBeTruthy();
    expect(screen.queryByText('Confira estes valores')).toBeNull();
  });

  it('o arquivo salvo pelo Excel também abre a prévia', async () => {
    const { container } = render(<ImportarLevantamento />);
    enviar(container, doFixture('levantamento-salvo-pelo-excel.xlsx'));
    expect(await screen.findByRole('button', { name: 'Confirmar e gravar' }, { timeout: 3000 })).toBeTruthy();
  });

  it('confirmar grava uma vez, com o resultado e o levantamento lido', async () => {
    const { container } = render(<ImportarLevantamento />);
    enviar(container, doFixture());
    fireEvent.click(await screen.findByRole('button', { name: 'Confirmar e gravar' }, { timeout: 3000 }));
    expect(planoFalso.aplicarLevantamento).toHaveBeenCalledTimes(1);
    const [resultado, bruto] = planoFalso.aplicarLevantamento.mock.calls[0];
    expect(resultado.previa.length).toBeGreaterThan(0);
    expect(bruto.anoBase).toBe(2026);
    expect(screen.getByText('Levantamento importado')).toBeTruthy();
  });

  it('cancelar não grava nada', async () => {
    const { container } = render(<ImportarLevantamento />);
    enviar(container, doFixture());
    fireEvent.click(await screen.findByRole('button', { name: 'Cancelar' }, { timeout: 3000 }));
    expect(planoFalso.aplicarLevantamento).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Confirmar e gravar' })).toBeNull();
  });

  it('arquivo que não é planilha: mensagem clara e nenhum botão de confirmar', async () => {
    const { container } = render(<ImportarLevantamento />);
    enviar(container, new File(['isto é um texto'], 'notas.xlsx'));
    expect(await screen.findByText(/não é uma planilha do Excel/, {}, { timeout: 3000 })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Confirmar e gravar' })).toBeNull();
  });

  it('arquivo maior que 5 MB é recusado antes de ler', async () => {
    const { container } = render(<ImportarLevantamento />);
    enviar(container, new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'grande.xlsx'));
    expect(await screen.findByText(/maior que 5 MB/)).toBeTruthy();
  });

  it('levantamento de outro ano: não deixa confirmar e diz o que fazer', async () => {
    planoFalso.anoBase = 2027;
    planoFalso.anoPlano = 2028;
    const { container } = render(<ImportarLevantamento />);
    enviar(container, doFixture());
    expect(await screen.findByText(/Este levantamento é de 2026 e o plano aberto usa 2027 como ano base/, {}, { timeout: 3000 })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Confirmar e gravar' })).toBeNull();
  });

  it('com avisos de número, uma faixa logo abaixo dos cartões leva ao bloco "Confira estes valores"', async () => {
    avisoExtra.ligado = true;
    const { container } = render(<ImportarLevantamento />);
    enviar(container, doFixture());
    await screen.findByRole('button', { name: 'Confirmar e gravar' }, { timeout: 3000 });
    const faixa = screen.getByRole('link', { name: '1 valor para conferir antes de confirmar' });
    const bloco = screen.getByRole('region', { name: 'Confira estes valores' });
    expect(faixa.getAttribute('href')).toBe(`#${bloco.id}`);
    const cartoes = screen.getAllByText(/campos preenchidos/);
    const ultimoCartao = cartoes[cartoes.length - 1];
    const resumo = screen.getByRole('region', { name: /Resumo do ano/ });
    expect(ultimoCartao.compareDocumentPosition(faixa) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(faixa.compareDocumentPosition(resumo) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('avisos de número ficam juntos em "Confira estes valores", antes do botão de confirmar', async () => {
    avisoExtra.ligado = true;
    const { container } = render(<ImportarLevantamento />);
    enviar(container, doFixture());
    const botao = await screen.findByRole('button', { name: 'Confirmar e gravar' }, { timeout: 3000 });
    const bloco = screen.getByRole('region', { name: 'Confira estes valores' });
    expect(bloco.textContent).toContain('Aluguel › Aluguel, março');
    expect(bloco.textContent).toContain('"1.000,00"');
    // o bloco vem antes do botão na página
    expect(bloco.compareDocumentPosition(botao) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
