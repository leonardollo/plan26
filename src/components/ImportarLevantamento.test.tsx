import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const { planoFalso, avisoExtra } = vi.hoisted(() => ({ planoFalso: {} as any, avisoExtra: { ligado: false, muitos: 0, inchar: false } }));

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
      for (let i = 0; i < avisoExtra.muitos; i++) {
        r.problemas.push({ gravidade: 'aviso', tipo: 'numero', aba: '2-financeiro', mensagem: `Aviso de número ${i + 1}` });
      }
      if (avisoExtra.inchar && r.levantamento) {
        // 600 linhas de 500 caracteres: ~300 KB para guardar
        r.levantamento.abas['8-mercado'].listas['lista/swot'] = Array.from({ length: 600 }, (_, i) => ({
          chave: 'lista/swot', nome: `${i}`, colunas: { A: `${i} ${'x'.repeat(495)}` },
        }));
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
  avisoExtra.muitos = 0;
  avisoExtra.inchar = false;
  Object.assign(planoFalso, {
    saveStatus: 'idle',
    motivoDoErroAoSalvar: null,
    anoPlano: 2027,
    anoBase: 2026,
    planData: planoVazio(),
    goals2026: metasVazias(),
    taxes: impostosVazios(),
    aplicarLevantamento: vi.fn(),
    anosDisponiveis: [2027],
    trocarAno: vi.fn().mockResolvedValue(true),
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
    // os únicos avisos do exemplo: juros ao mês sintéticos (13.776%), fora da faixa de percentual
    expect(screen.getByRole('region', { name: 'Confira estes valores' }).querySelectorAll('li')).toHaveLength(6);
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
  });

  it('depois de confirmar: "Gravando…" até o salvamento confirmar, e só então "Levantamento importado"', async () => {
    const { container, rerender } = render(<ImportarLevantamento />);
    enviar(container, doFixture());
    fireEvent.click(await screen.findByRole('button', { name: 'Confirmar e gravar' }, { timeout: 3000 }));
    expect(screen.getByText('Gravando…')).toBeTruthy();
    expect(screen.queryByText('Levantamento importado')).toBeNull();
    planoFalso.saveStatus = 'saving';
    rerender(<ImportarLevantamento />);
    expect(screen.queryByText('Levantamento importado')).toBeNull();
    planoFalso.saveStatus = 'saved';
    rerender(<ImportarLevantamento />);
    expect(screen.getByText('Levantamento importado')).toBeTruthy();
  });

  it('se a gravação falha, diz que não gravou e por quê', async () => {
    const { container, rerender } = render(<ImportarLevantamento />);
    enviar(container, doFixture());
    fireEvent.click(await screen.findByRole('button', { name: 'Confirmar e gravar' }, { timeout: 3000 }));
    planoFalso.saveStatus = 'saving';
    rerender(<ImportarLevantamento />);
    planoFalso.saveStatus = 'error';
    planoFalso.motivoDoErroAoSalvar = 'O plano ficou grande demais para gravar.';
    rerender(<ImportarLevantamento />);
    expect(screen.queryByText('Levantamento importado')).toBeNull();
    expect(screen.getByText(/O levantamento não foi gravado/)).toBeTruthy();
    expect(screen.getByText(/O plano ficou grande demais para gravar\./)).toBeTruthy();
  });

  it('levantamento grande demais para guardar (mais de 200 KB): não deixa confirmar', async () => {
    avisoExtra.inchar = true;
    const { container } = render(<ImportarLevantamento />);
    enviar(container, doFixture());
    expect(await screen.findByText('O arquivo tem conteúdo demais para um levantamento. Use a planilha original.', {}, { timeout: 3000 })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Confirmar e gravar' })).toBeNull();
  });

  it('mais de 100 avisos: mostra 100 e "e mais N"', async () => {
    avisoExtra.muitos = 130;
    const { container } = render(<ImportarLevantamento />);
    enviar(container, doFixture());
    await screen.findByRole('button', { name: 'Confirmar e gravar' }, { timeout: 3000 });
    const bloco = screen.getByRole('region', { name: 'Confira estes valores' });
    expect(bloco.querySelectorAll('li')).toHaveLength(100);
    expect(bloco.textContent).toContain('e mais 36'); // 130 + os 6 do exemplo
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
    planoFalso.anosDisponiveis = [2028];
    const { container } = render(<ImportarLevantamento />);
    enviar(container, doFixture());
    expect(await screen.findByText(/Este levantamento é de 2026 e o plano aberto usa 2027 como ano base/, {}, { timeout: 3000 })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Confirmar e gravar' })).toBeNull();
    // sem o plano daquele ano entre os disponíveis, não há para onde mandar
    expect(screen.queryByRole('button', { name: /Abrir o plano de/ })).toBeNull();
  });

  it('levantamento de outro ano, e o aluno tem o plano desse ano: oferece abrir o plano certo', async () => {
    planoFalso.anoBase = 2027;
    planoFalso.anoPlano = 2028;
    planoFalso.anosDisponiveis = [2027, 2028];
    planoFalso.trocarAno = vi.fn().mockResolvedValue(true);
    const { container } = render(<ImportarLevantamento />);
    enviar(container, doFixture());
    const botao = await screen.findByRole('button', { name: 'Abrir o plano de 2027' }, { timeout: 3000 });
    fireEvent.click(botao);
    expect(planoFalso.trocarAno).toHaveBeenCalledWith(2027);
  });

  it('com avisos de número, uma faixa logo abaixo dos cartões leva ao bloco "Confira estes valores"', async () => {
    avisoExtra.ligado = true;
    const { container } = render(<ImportarLevantamento />);
    enviar(container, doFixture());
    await screen.findByRole('button', { name: 'Confirmar e gravar' }, { timeout: 3000 });
    const faixa = screen.getByRole('link', { name: '7 valores para conferir antes de confirmar' }); // 1 + os 6 do exemplo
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
