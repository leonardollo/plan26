import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';

const { planoFalso } = vi.hoisted(() => ({
  planoFalso: {
    planData: { companyProfile: { name: '', cnpj: '', industry: '', geminiApiKey: '' } as Record<string, string> },
    updateCompanyProfile: vi.fn(),
    updateMarketCompetitionData: vi.fn(),
    saveDataNow: vi.fn(),
    resetAllData: vi.fn(),
    updateCalendario: vi.fn(),
  },
}));

vi.mock('../hooks/usePlanData', () => ({ usePlan: () => planoFalso }));
vi.mock('../services/geminiService', () => ({
  getIndustryFromCnpj: vi.fn(),
  getMarketResearchFromCnpj: vi.fn(),
}));

import Settings from './Settings';

beforeEach(() => {
  cleanup();
  vi.clearAllMocks();
  localStorage.clear();
  planoFalso.planData.companyProfile = { name: '', cnpj: '', industry: '', geminiApiKey: '' };
  planoFalso.saveDataNow.mockResolvedValue(undefined);
});

const perfil = (campos: Record<string, string>) => {
  planoFalso.planData.companyProfile = { ...planoFalso.planData.companyProfile, ...campos };
};

describe('Settings — qual IA usar', () => {
  it('mostra a pergunta com as duas opções e mantém o bloco do Gemini', () => {
    render(<Settings />);
    expect(screen.getByText('Qual IA você quer usar?')).toBeTruthy();
    expect(screen.getByRole('radio', { name: /Gemini/ })).toBeTruthy();
    expect(screen.getByRole('radio', { name: /Claude/ })).toBeTruthy();
    expect(screen.getByText('Configuração de IA (Google Gemini)')).toBeTruthy();
    expect(screen.getByLabelText('Sua Chave de API (Gemini API Key)')).toBeTruthy();
  });

  it('plano antigo, sem os campos, abre no Gemini e sem o passo a passo do Claude', () => {
    render(<Settings />);
    expect((screen.getByRole('radio', { name: /Gemini/ }) as HTMLInputElement).checked).toBe(true);
    expect(screen.queryByText(/platform\.claude\.com/)).toBeNull();
  });

  it('escolher o Claude grava a escolha no plano e no navegador', () => {
    render(<Settings />);
    fireEvent.click(screen.getByRole('radio', { name: /Claude/ }));
    expect(planoFalso.updateCompanyProfile).toHaveBeenCalledWith('provedorDeIA', 'claude');
    expect(localStorage.getItem('plan:ia:provedor')).toBe('claude');
  });

  it('voltar ao Gemini grava a escolha e limpa a do navegador', () => {
    perfil({ provedorDeIA: 'claude' });
    localStorage.setItem('plan:ia:provedor', 'claude');
    render(<Settings />);
    fireEvent.click(screen.getByRole('radio', { name: /Gemini/ }));
    expect(planoFalso.updateCompanyProfile).toHaveBeenCalledWith('provedorDeIA', 'gemini');
    expect(localStorage.getItem('plan:ia:provedor')).toBeNull();
  });

  it('com o Claude escolhido mostra o campo da chave, o passo a passo e o aviso da assinatura', () => {
    perfil({ provedorDeIA: 'claude' });
    const { container } = render(<Settings />);
    expect(screen.getByLabelText('Sua chave do Claude')).toBeTruthy();
    expect(container.textContent).toMatch(/Entre em platform\.claude\.com e crie sua conta/);
    expect(container.textContent).toMatch(/O mínimo é US\$ 5, no cartão de crédito internacional/);
    expect(container.textContent).toMatch(/Ela aparece uma vez só/);
    expect(container.textContent).toMatch(/A assinatura do Claude \(Pro ou Max\) não vale aqui\. A chave usa crédito à parte, cobrado por uso\./);
  });

  it('salvar grava a chave do Claude e a escolha, e espelha no navegador', async () => {
    perfil({ provedorDeIA: 'claude', claudeApiKey: '  sk-ant-novo  ' });
    render(<Settings />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Salvar chave do Claude' })); });
    expect(planoFalso.updateCompanyProfile).toHaveBeenCalledWith('claudeApiKey', 'sk-ant-novo');
    expect(planoFalso.updateCompanyProfile).toHaveBeenCalledWith('provedorDeIA', 'claude');
    expect(localStorage.getItem('anthropic_claude_api_key')).toBe('sk-ant-novo');
    expect(localStorage.getItem('plan:ia:provedor')).toBe('claude');
    expect(planoFalso.saveDataNow).toHaveBeenCalled();
  });

  it('remover limpa a chave do Claude e volta para o Gemini', async () => {
    perfil({ provedorDeIA: 'claude', claudeApiKey: 'sk-ant-velho' });
    localStorage.setItem('anthropic_claude_api_key', 'sk-ant-velho');
    localStorage.setItem('plan:ia:provedor', 'claude');
    render(<Settings />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Remover chave do Claude' })); });
    expect(planoFalso.updateCompanyProfile).toHaveBeenCalledWith('claudeApiKey', '');
    expect(planoFalso.updateCompanyProfile).toHaveBeenCalledWith('provedorDeIA', 'gemini');
    expect(localStorage.getItem('anthropic_claude_api_key')).toBeNull();
    expect(localStorage.getItem('plan:ia:provedor')).toBeNull();
  });

  it('a pesquisa de mercado libera com a chave do Claude', () => {
    perfil({ cnpj: '00.000.000/0001-91', provedorDeIA: 'claude', claudeApiKey: 'sk-ant-x' });
    render(<Settings />);
    const botao = screen.getByRole('button', { name: /Pesquisar Mercado/ }) as HTMLButtonElement;
    expect(botao.disabled).toBe(false);
    expect(screen.queryByText(/Configure sua chave/)).toBeNull();
  });

  it('a pesquisa de mercado continua liberada com a chave do Gemini e travada sem nenhuma', () => {
    perfil({ cnpj: '00.000.000/0001-91', geminiApiKey: 'kG' });
    render(<Settings />);
    expect((screen.getByRole('button', { name: /Pesquisar Mercado/ }) as HTMLButtonElement).disabled).toBe(false);
    cleanup();
    perfil({ geminiApiKey: '' });
    render(<Settings />);
    expect((screen.getByRole('button', { name: /Pesquisar Mercado/ }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('Settings — funcionamento da empresa (o mesmo dado do Calendário)', () => {
  const comCalendario = (calendario: unknown) => { (planoFalso.planData as any).calendario = calendario; };

  it('mostra os dias e as horas do calendário do plano; sem calendário, o padrão (5 e 8)', () => {
    comCalendario({ diasPorSemana: 6, horasPorDia: 10, contarPontosFacultativos: false, datas: [] });
    render(<Settings />);
    expect(screen.getByRole('region', { name: 'Funcionamento da empresa' })).toBeTruthy();
    expect((screen.getByLabelText('Dias de funcionamento por semana') as HTMLSelectElement).value).toBe('6');
    expect((screen.getByLabelText('Horas de funcionamento por dia') as HTMLInputElement).value).toBe('10');
    cleanup();
    comCalendario(undefined);
    render(<Settings />);
    expect((screen.getByLabelText('Dias de funcionamento por semana') as HTMLSelectElement).value).toBe('5');
    expect((screen.getByLabelText('Horas de funcionamento por dia') as HTMLInputElement).value).toBe('8');
  });

  it('grava pelo mesmo atualizador do Calendário (updateCalendario)', () => {
    comCalendario(undefined);
    render(<Settings />);
    fireEvent.change(screen.getByLabelText('Dias de funcionamento por semana'), { target: { value: '6' } });
    expect(planoFalso.updateCalendario).toHaveBeenCalledWith({ diasPorSemana: 6 });
    const horas = screen.getByLabelText('Horas de funcionamento por dia');
    fireEvent.change(horas, { target: { value: '9.5' } });
    fireEvent.blur(horas);
    expect(planoFalso.updateCalendario).toHaveBeenCalledWith({ horasPorDia: 9.5 });
    fireEvent.change(horas, { target: { value: '30' } });
    fireEvent.blur(horas);
    expect(screen.getByText('Use um número de 1 a 24.')).toBeTruthy();
    expect(planoFalso.updateCalendario).toHaveBeenCalledTimes(2);
  });

  it('diz onde é usado, com atalho para o Calendário', () => {
    const irPara = vi.fn();
    render(<Settings onIrPara={irPara} />);
    expect(screen.getByText(/Usado no Calendário e no Ritmo por dia/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Abrir o Calendário' }));
    expect(irPara).toHaveBeenCalledWith('calendario-economia');
  });

  it('abrir as Configurações não grava o calendário', () => {
    render(<Settings />);
    expect(planoFalso.updateCalendario).not.toHaveBeenCalled();
  });
});

describe('Settings — chave do Gemini', () => {
  it('abrir as Configurações não copia a chave do navegador para o plano', () => {
    localStorage.setItem('google_gemini_api_key', 'kA');
    render(<Settings />);
    expect(planoFalso.updateCompanyProfile).not.toHaveBeenCalledWith('geminiApiKey', expect.anything());
    expect(localStorage.getItem('google_gemini_api_key')).toBe('kA');
  });
});

describe('Settings — sobre a empresa', () => {
  const ROTULOS = ['Tipo de negócio', 'Cidade', 'Para quem vende', 'Como o cliente compra', 'Capacidade', 'Sazonalidade'];

  it('plano antigo: o bloco aparece com os seis campos vazios e a frase de que tudo é opcional', () => {
    render(<Settings />);
    expect(screen.getByRole('heading', { name: 'Sobre a empresa' })).toBeTruthy();
    expect(screen.getByText('Quanto mais você contar, melhores as sugestões da IA. Tudo opcional.')).toBeTruthy();
    for (const r of ROTULOS) expect((screen.getByLabelText(r) as HTMLInputElement).value).toBe('');
  });

  it('cada campo tem uma frase de exemplo', () => {
    render(<Settings />);
    for (const r of ROTULOS) expect((screen.getByLabelText(r) as HTMLInputElement).placeholder).toMatch(/^Ex\.: /);
  });

  it('digitar grava no perfil, campo a campo', () => {
    perfil({ cidade: 'Gramado' });
    render(<Settings />);
    expect((screen.getByLabelText('Cidade') as HTMLInputElement).value).toBe('Gramado');
    fireEvent.change(screen.getByLabelText('Cidade'), { target: { value: 'Canela' } });
    fireEvent.change(screen.getByLabelText('Sazonalidade'), { target: { value: 'Dezembro forte' } });
    expect(planoFalso.updateCompanyProfile).toHaveBeenCalledWith('cidade', 'Canela');
    expect(planoFalso.updateCompanyProfile).toHaveBeenCalledWith('sazonalidade', 'Dezembro forte');
  });
});
