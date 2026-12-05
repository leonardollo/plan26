import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';

const { planoFalso } = vi.hoisted(() => ({ planoFalso: {} as Record<string, any> }));

vi.mock('../hooks/usePlanData', () => ({ usePlan: () => planoFalso }));

import Sidebar from './Sidebar';

const USUARIO = { uid: 'u1', email: 'c@x.com', name: 'C' } as any;

function plano(extra: Record<string, any> = {}) {
  Object.keys(planoFalso).forEach(k => delete planoFalso[k]);
  Object.assign(planoFalso, {
    saveStatus: 'idle', saveDataNow: vi.fn(), souAdmin: false, motivoDoErroAoSalvar: '',
    anoPlano: 2026, anosDisponiveis: [2026], proximoAnoDisponivel: 2027,
    trocarAno: vi.fn(async () => true), comecarProximoAno: vi.fn(async () => true), criandoAno: false,
    ...extra,
  });
}

const montar = () => render(<Sidebar currentView="dashboard" setCurrentView={vi.fn()} user={USUARIO} onLogout={vi.fn()} />);
const seletor = () => screen.getByLabelText('Ano do plano') as HTMLSelectElement;

beforeEach(() => {
  vi.clearAllMocks();
  plano();
});
afterEach(cleanup);

describe('Sidebar — ano do plano', () => {
  it('o cabeçalho mostra PLAN 2026 e o seletor tem 2026 escolhido', () => {
    montar();
    expect(screen.getByText('PLAN 2026')).toBeTruthy();
    expect(seletor().value).toBe('2026');
    expect([...seletor().options].map(o => o.value)).toEqual(['2026']);
  });

  it('"Começar plano 2027" chama comecarProximoAno uma vez', async () => {
    montar();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Começar plano 2027' })); });
    expect(planoFalso.comecarProximoAno).toHaveBeenCalledTimes(1);
  });

  it('com criandoAno o botão fica desabilitado', () => {
    plano({ criandoAno: true });
    montar();
    expect((screen.getByRole('button', { name: /Começar plano 2027|Criando/ }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('com criandoAno o seletor de ano fica desabilitado; sem criação, habilitado', () => {
    plano({ criandoAno: true });
    montar();
    expect((screen.getByLabelText('Ano do plano') as HTMLSelectElement).disabled).toBe(true);
    cleanup();
    plano({ criandoAno: false });
    montar();
    expect((screen.getByLabelText('Ano do plano') as HTMLSelectElement).disabled).toBe(false);
  });

  it('sem próximo ano disponível o botão não aparece', () => {
    plano({ proximoAnoDisponivel: null });
    montar();
    expect(screen.queryByRole('button', { name: /Começar plano/ })).toBeNull();
  });

  it('escolher 2027 chama trocarAno(2027)', async () => {
    plano({ anosDisponiveis: [2026, 2027] });
    montar();
    await act(async () => { fireEvent.change(seletor(), { target: { value: '2027' } }); });
    expect(planoFalso.trocarAno).toHaveBeenCalledWith(2027);
  });

  it('troca recusada: o seletor volta a 2026', async () => {
    plano({ anosDisponiveis: [2026, 2027], trocarAno: vi.fn(async () => false) });
    montar();
    await act(async () => { fireEvent.change(seletor(), { target: { value: '2027' } }); });
    expect(planoFalso.trocarAno).toHaveBeenCalledWith(2027);
    expect(seletor().value).toBe('2026');
  });

  it('começar recusado mostra o motivo', async () => {
    plano({ comecarProximoAno: vi.fn(async () => false), motivoDoErroAoSalvar: 'O banco recusou a gravação: seu acesso não está liberado.' });
    montar();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Começar plano 2027' })); });
    expect(screen.getByText('O banco recusou a gravação: seu acesso não está liberado.')).toBeTruthy();
  });

  it('rótulos do menu seguem o ano: 2026 → Coleta de Dados 2025 e Planejamento 2026', () => {
    montar();
    expect(screen.getByText('Coleta de Dados 2025')).toBeTruthy();
    expect(screen.getByText('Planejamento 2026')).toBeTruthy();
  });

  it('rótulos do menu seguem o ano: 2027 → Coleta de Dados 2026 e Planejamento 2027', () => {
    plano({ anoPlano: 2027, anosDisponiveis: [2026, 2027], proximoAnoDisponivel: null });
    montar();
    expect(screen.getByText('Coleta de Dados 2026')).toBeTruthy();
    expect(screen.getByText('Planejamento 2027')).toBeTruthy();
    expect(screen.queryByText('Coleta de Dados 2025')).toBeNull();
  });
});

describe('Sidebar — gaveta no celular', () => {
  const botaoMenu = () => screen.getByRole('button', { name: 'Abrir menu' });
  const gaveta = () => screen.getByRole('navigation', { name: 'Menu do plano' }).closest('[data-gaveta]') as HTMLElement;

  it('começa fechada e o botão de menu abre', () => {
    montar();
    expect(botaoMenu().getAttribute('aria-expanded')).toBe('false');
    expect(gaveta().dataset.gaveta).toBe('fechada');
    fireEvent.click(botaoMenu());
    expect(botaoMenu().getAttribute('aria-expanded')).toBe('true');
    expect(gaveta().dataset.gaveta).toBe('aberta');
  });

  it('escolher uma tela troca a tela e fecha a gaveta', () => {
    const setCurrentView = vi.fn();
    render(<Sidebar currentView="dashboard" setCurrentView={setCurrentView} user={USUARIO} onLogout={vi.fn()} />);
    fireEvent.click(botaoMenu());
    fireEvent.click(screen.getByText('Impostos'));
    expect(setCurrentView).toHaveBeenCalledWith('taxes');
    expect(gaveta().dataset.gaveta).toBe('fechada');
  });

  it('o fundo escuro e a tecla Esc fecham a gaveta', () => {
    montar();
    fireEvent.click(botaoMenu());
    fireEvent.click(screen.getByTestId('fundo-da-gaveta'));
    expect(gaveta().dataset.gaveta).toBe('fechada');
    fireEvent.click(botaoMenu());
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(gaveta().dataset.gaveta).toBe('fechada');
  });
});

describe('Sidebar — foco na gaveta', () => {
  const botaoMenu = () => screen.getByRole('button', { name: 'Abrir menu' });
  const fechar = () => screen.getByRole('button', { name: 'Fechar menu' });
  const sair = () => screen.getByTitle('Sair');

  it('abrir leva o foco ao X; Esc devolve ao botão do menu', () => {
    montar();
    botaoMenu().focus();
    fireEvent.click(botaoMenu());
    expect(document.activeElement).toBe(fechar());
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(document.activeElement).toBe(botaoMenu());
  });

  it('Tab no último controle volta ao primeiro, e Shift+Tab no primeiro vai ao último', () => {
    montar();
    fireEvent.click(botaoMenu());
    sair().focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(fechar());
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(sair());
  });

  it('fechada, o Tab não é interceptado e o foco não é mexido', () => {
    montar();
    sair().focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(sair());
  });
});

describe('Sidebar — trilha', () => {
  const doze = (v: number) => Object.fromEntries(['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'].map(m => [m, v]));
  const linhaVazia = { values2025: {} };
  const folha = (o: Record<string, any> = {}) => ({
    receitaBruta: linhaVazia, impostosSobreFaturamento: linhaVazia, folhaPagamento: linhaVazia, aluguel: linhaVazia,
    despesasOperacionais: linhaVazia, marketingFixo: linhaVazia, administrativo: linhaVazia, customCustosFixos: [],
    cmv: linhaVazia, comissoes: linhaVazia, fretes: linhaVazia, customCustosVariaveis: [], ...o,
  });
  // Empresa feita, números começados (só receita), análise começada (1 quadrante), impostos feita.
  const comProgresso = () => plano({
    planData: {
      companyProfile: { name: 'Padaria', industry: 'Alimentação' },
      financialSheet: folha({ receitaBruta: { values2025: doze(1000) } }), estimativaInicial: null,
      marketAnalysis: { swot: { strengths: 'a', weaknesses: '', opportunities: '', threats: '' } },
    },
    taxes: { iss: 5 },
  });
  // A marca entra no nome acessível ('Impostos feita'): casa pelo começo.
  const item = (nome: string | RegExp) => screen.getByRole('button', { name: typeof nome === 'string' ? new RegExp(`^${nome}`) : nome });

  it('mostra as marcas só nos itens da trilha, com o texto certo', () => {
    comProgresso();
    montar();
    const marcaDe = (el: HTMLElement) => el.querySelector('.sr-only')?.textContent ?? null;
    expect(marcaDe(item(/Configurações/))).toBe('feita');
    expect(marcaDe(item('Impostos'))).toBe('feita');
    expect(marcaDe(item(/Coleta de Dados 2025/))).toBe('começada');
    expect(marcaDe(item('Análise Estratégica'))).toBe('começada');
    // o glifo fica fora do leitor de tela; só o texto "feita"/"começada" é lido
    expect(item('Impostos').querySelector('[aria-hidden="true"]')?.textContent).toBe('✓');
    // em branco: sem marca
    expect(marcaDe(item('Metas e Objetivos'))).toBeNull();
    // fora da trilha: sem marca, mesmo com dado
    for (const nome of ['Dashboard', 'Plano de Ação', 'Planejamento Financeiro', 'Resumo do Plano', 'Relatórios', 'Guia de Uso']) {
      expect(item(nome).querySelector('.sr-only')).toBeNull();
    }
  });

  it('no alto do menu: contagem e barrinha', () => {
    comProgresso();
    montar();
    expect(screen.getByText('2 de 8 etapas')).toBeTruthy();
    const barra = screen.getByRole('progressbar', { name: 'Etapas feitas, no menu' });
    expect(barra.getAttribute('aria-valuenow')).toBe('2');
    expect(barra.getAttribute('aria-valuemax')).toBe('8');
  });

  it('Forecast fica logo depois de Acompanhamento Mensal e abre a tela', () => {
    const setCurrentView = vi.fn();
    render(<Sidebar currentView="dashboard" setCurrentView={setCurrentView} user={USUARIO} onLogout={vi.fn()} />);
    const nomes = [...screen.getByRole('navigation', { name: 'Menu do plano' }).querySelectorAll('button')].map(b => b.textContent?.trim());
    expect(nomes[nomes.indexOf('Acompanhamento Mensal') + 1]).toBe('Forecast');
    fireEvent.click(screen.getByText('Forecast'));
    expect(setCurrentView).toHaveBeenCalledWith('forecast');
  });

  it('o Comparativo DRE aparece como "Lançar o mês (DRE)" e abre a mesma tela', () => {
    const setCurrentView = vi.fn();
    render(<Sidebar currentView="dashboard" setCurrentView={setCurrentView} user={USUARIO} onLogout={vi.fn()} />);
    fireEvent.click(screen.getByText('Lançar o mês (DRE)'));
    expect(setCurrentView).toHaveBeenCalledWith('dre-comparison');
  });

  it('Calendário e economia e Ritmo vêm logo depois de Metas e abrem as telas', () => {
    const setCurrentView = vi.fn();
    render(<Sidebar currentView="dashboard" setCurrentView={setCurrentView} user={USUARIO} onLogout={vi.fn()} />);
    const nomes = [...screen.getByRole('navigation', { name: 'Menu do plano' }).querySelectorAll('button')].map(b => b.textContent?.trim());
    const i = nomes.indexOf('Metas e Objetivos');
    expect(nomes.slice(i + 1, i + 3)).toEqual(['Calendário e economia', 'Ritmo: quanto por dia']);
    fireEvent.click(screen.getByText('Calendário e economia'));
    expect(setCurrentView).toHaveBeenCalledWith('calendario-economia');
    fireEvent.click(screen.getByText('Ritmo: quanto por dia'));
    expect(setCurrentView).toHaveBeenCalledWith('ritmo-diario');
  });

  // Entrega 3 do orçamento pela meta acrescentou o Forecast: 22 → 23. O levantamento (.xlsx): 23 → 24.
  // Calendário e economia + Ritmo: 24 → 26.
  it('nenhum item some: o menu tem os mesmos 26 botões de navegação, com ou sem progresso', () => {
    const contar = () => screen.getByRole('navigation', { name: 'Menu do plano' }).querySelectorAll('button').length;
    plano();
    montar();
    const semProgresso = contar();
    cleanup();
    comProgresso();
    montar();
    expect(contar()).toBe(semProgresso);
    expect(semProgresso).toBe(26);
  });
});
