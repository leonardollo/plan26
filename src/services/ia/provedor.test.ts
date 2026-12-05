import { beforeEach, describe, expect, it } from 'vitest';
import { CHAVE_DO_CLAUDE_NO_NAVEGADOR, CHAVE_DO_GEMINI_NO_NAVEGADOR, PROVEDOR_NO_NAVEGADOR, chaveDoClaude, esquecerIaDoNavegador, espelharIaDoPlano, provedorAtual, temChaveDeIA } from './provedor';

beforeEach(() => localStorage.clear());

describe('provedorAtual', () => {
  it('sem escolha é Gemini', () => {
    expect(provedorAtual()).toBe('gemini');
  });

  it('claude escolhido é Claude', () => {
    localStorage.setItem(PROVEDOR_NO_NAVEGADOR, 'claude');
    expect(provedorAtual()).toBe('claude');
  });

  it('valor estranho volta ao Gemini', () => {
    localStorage.setItem(PROVEDOR_NO_NAVEGADOR, 'openai');
    expect(provedorAtual()).toBe('gemini');
  });
});

describe('chaveDoClaude', () => {
  it('lê a chave do navegador, sem espaços', () => {
    localStorage.setItem(CHAVE_DO_CLAUDE_NO_NAVEGADOR, '  sk-ant-x  ');
    expect(chaveDoClaude()).toBe('sk-ant-x');
  });

  it('sem chave devolve vazio', () => {
    expect(chaveDoClaude()).toBe('');
  });
});

describe('espelharIaDoPlano e esquecerIaDoNavegador', () => {
  it('plano com Claude grava chave e provedor', () => {
    espelharIaDoPlano({ claudeApiKey: 'sk-ant-b', provedorDeIA: 'claude', geminiApiKey: 'kB' });
    expect(localStorage.getItem(CHAVE_DO_CLAUDE_NO_NAVEGADOR)).toBe('sk-ant-b');
    expect(localStorage.getItem(PROVEDOR_NO_NAVEGADOR)).toBe('claude');
    expect(localStorage.getItem(CHAVE_DO_GEMINI_NO_NAVEGADOR)).toBe('kB');
  });

  it('plano antigo, sem os campos, não grava nada e o provedor fica Gemini', () => {
    espelharIaDoPlano({ geminiApiKey: '' });
    expect(localStorage.length).toBe(0);
    expect(provedorAtual()).toBe('gemini');
  });

  it('esquecer apaga as três', () => {
    localStorage.setItem(CHAVE_DO_GEMINI_NO_NAVEGADOR, 'k');
    localStorage.setItem(CHAVE_DO_CLAUDE_NO_NAVEGADOR, 'k');
    localStorage.setItem(PROVEDOR_NO_NAVEGADOR, 'claude');
    esquecerIaDoNavegador();
    expect(localStorage.length).toBe(0);
  });
});

describe('temChaveDeIA', () => {
  it('aceita qualquer das duas chaves', () => {
    expect(temChaveDeIA({ geminiApiKey: 'k' })).toBe(true);
    expect(temChaveDeIA({ geminiApiKey: '', claudeApiKey: 'sk-ant-x' })).toBe(true);
    expect(temChaveDeIA({ geminiApiKey: '  ', claudeApiKey: '' })).toBe(false);
    expect(temChaveDeIA({})).toBe(false);
  });
});
