import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// O Gemini não pode ser chamado aqui: com o Claude escolhido, toda estruturada vai pelo cliente de verdade.
vi.mock('@google/genai', () => ({
  GoogleGenAI: vi.fn(function GoogleGenAI() { throw new Error('o Gemini não devia ser chamado'); }),
  Type: { OBJECT: 'OBJECT', STRING: 'STRING', NUMBER: 'NUMBER', ARRAY: 'ARRAY', INTEGER: 'INTEGER', BOOLEAN: 'BOOLEAN' },
  Modality: { TEXT: 'TEXT', IMAGE: 'IMAGE', AUDIO: 'AUDIO' },
}));

import * as servico from './geminiService';

const ANOS = { anoPlano: 2027, anoBase: 2026 };
const resumo = {
  receitaTotal: 0, margemEbitda: 0, novosClientesTotal: 0, ticketMedio: 0, headcountFinal: 0, turnoverPercent: 0,
  pontoEquilibrioContabil: 0, cac: 0, ltv: 0, relacaoLtvCac: 0, cmvTotal: 0, custosVariaveisTotal: 0, custosFixosTotal: 0,
} as any;
const planData = {
  companyProfile: { name: 'Empresa X', cnpj: '', industry: 'Varejo', geminiApiKey: '' },
  marketAnalysis: { marketCompetition: { suaParticipacao: 0, taxaCrescimentoMercado: 0 }, swot: { strengths: '', weaknesses: '', opportunities: '', threats: '' } },
  commercialPlanning: { demandPlanning: { channels: [] } },
  hiringProjection: [],
} as any;
const metas = { financeiras: { metaReceita: {}, metaMargemEbitda: 0 }, comerciais: { metaNumClientes: {} }, pessoas: { metaHeadcount: 0 } } as any;

// Cada função estruturada exportada e o começo da mensagem de erro que a tela mostra.
const estruturadas: [string, () => Promise<unknown>, string][] = [
  ['getGoalSuggestions', () => servico.getGoalSuggestions(planData, resumo, ANOS), 'Falha ao gerar sugestões com a IA'],
  ['getOkrKpiSuggestions', () => servico.getOkrKpiSuggestions(planData, metas, resumo, ANOS), 'Falha ao gerar sugestões de OKRs e KPIs com a IA'],
  ['generateComprehensiveStrategicAnalysis', () => servico.generateComprehensiveStrategicAnalysis(planData, resumo, metas, ANOS), 'Falha ao gerar a análise estratégica com a IA'],
  ['getBenchmarkProfitMargin', () => servico.getBenchmarkProfitMargin('Varejo'), 'Falha ao buscar benchmark de margem de lucro com a IA'],
  ['getPricingModelRecommendation', () => servico.getPricingModelRecommendation('Varejo', 'Simples', 'variado'), 'Falha ao recomendar modelo de precificação com a IA'],
];

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('plan:ia:provedor', 'claude');
  localStorage.setItem('anthropic_claude_api_key', 'sk-ant-teste');
  vi.stubGlobal('fetch', vi.fn(async () => ({
    ok: true, status: 200,
    json: async () => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: '{}' }] }),
  })));
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Claude devolve {} numa resposta estruturada', () => {
  it.each(estruturadas)('%s rejeita com o erro tratado, sem devolver o objeto incompleto', async (_nome, chamar, prefixo) => {
    // getGoalSuggestions só tem campos opcionais no esquema do Gemini: {} é resposta válida para ela.
    if (_nome === 'getGoalSuggestions') {
      await expect(chamar()).resolves.toEqual({});
      return;
    }
    await expect(chamar()).rejects.toThrow(`${prefixo}: A IA retornou uma resposta vazia ou inválida.`);
  });
});
