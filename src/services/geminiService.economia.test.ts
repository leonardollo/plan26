import { beforeEach, describe, expect, it, vi } from 'vitest';

const { generateContent } = vi.hoisted(() => ({ generateContent: vi.fn() }));

vi.mock('@google/genai', () => ({
  GoogleGenAI: vi.fn(function GoogleGenAI(this: any) {
    this.models = { generateContent };
  }),
  Type: { OBJECT: 'OBJECT', STRING: 'STRING', NUMBER: 'NUMBER', ARRAY: 'ARRAY', INTEGER: 'INTEGER', BOOLEAN: 'BOOLEAN' },
  Modality: { TEXT: 'TEXT', IMAGE: 'IMAGE', AUDIO: 'AUDIO' },
}));

import { contextoDaEconomia, getDecisionTriggers, getGoalSuggestions } from './geminiService';

const ANOS = { anoPlano: 2027, anoBase: 2026 };
const planoSemEconomia = {
  companyProfile: { name: 'Empresa X', cnpj: '', industry: 'Varejo', cidade: 'Canela' },
  marketAnalysis: { marketCompetition: { suaParticipacao: 5, taxaCrescimentoMercado: 3 }, swot: { strengths: 'Marca forte' } },
} as any;
const resumo = { receitaTotal: 20000000, margemEbitda: 12, novosClientesTotal: 300, ticketMedio: 5000, headcountFinal: 40, turnoverPercent: 10 } as any;

const promptDaChamada = () => String(generateContent.mock.calls[0][0].contents);

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  localStorage.setItem('google_gemini_api_key', 'chave-do-teste');
  generateContent.mockResolvedValue({ text: '{}' });
});

describe('plano sem a foto de economia: prompts iguais aos de antes', () => {
  it('sugestão de metas', async () => {
    await getGoalSuggestions(planoSemEconomia, resumo, ANOS);
    expect(promptDaChamada()).toMatchSnapshot();
  });

  it('gatilhos de decisão dos cenários', async () => {
    await getDecisionTriggers(planoSemEconomia, resumo, 'Conservador', ANOS);
    expect(promptDaChamada()).toMatchSnapshot();
  });

  it('foto estragada (texto, objeto, NaN) conta como ausente: prompt igual ao de antes', async () => {
    await getGoalSuggestions({ ...planoSemEconomia, economia: 'abc' }, resumo, ANOS);
    await getGoalSuggestions({ ...planoSemEconomia, economia: { buscadoEm: 'ontem', selicHoje: 15 } }, resumo, ANOS);
    await getGoalSuggestions({ ...planoSemEconomia, economia: { buscadoEm: FOTO.buscadoEm, selicHoje: NaN, focus: {} } }, resumo, ANOS);
    await getGoalSuggestions(planoSemEconomia, resumo, ANOS);
    const prompts = generateContent.mock.calls.map(c => String(c[0].contents));
    expect(new Set(prompts).size).toBe(1);
  });
});

const FOTO = {
  buscadoEm: '2026-12-06T15:00:00.000Z',
  selicHoje: 15, ipca12m: 4.5, dolar: 5.4,
  focus: { ano: 2027, ipca: 4.2, selic: 12, pib: 1.8, cambio: 5.5 },
};

describe('contextoDaEconomia', () => {
  it('bloco curto com a fonte, a data e só os números que existem', () => {
    const texto = contextoDaEconomia(FOTO, ANOS);
    expect(texto).toContain('Cenário econômico (Banco Central, buscado em 06/12/2026; números públicos, não gerados por IA):');
    expect(texto).toContain('- Selic hoje: 15% ao ano');
    expect(texto).toContain('- Inflação dos últimos 12 meses (IPCA): 4,5%');
    expect(texto).toMatch(/- Dólar hoje: R\$\s5,40/);
    expect(texto).toMatch(/- Previsão do mercado \(Focus\) para 2027: inflação 4,2%, Selic 12% ao ano, crescimento do PIB 1,8%, dólar R\$\s5,50/);
    const parcial = contextoDaEconomia({ ...FOTO, dolar: null, focus: { ...FOTO.focus, pib: null, cambio: null } }, ANOS);
    expect(parcial).not.toContain('Dólar');
    expect(parcial).not.toContain('PIB');
    expect(parcial).toContain('Focus) para 2027: inflação 4,2%, Selic 12% ao ano');
  });

  it('Focus de outro ano não entra; sem foto, texto vazio', () => {
    expect(contextoDaEconomia(FOTO, { anoPlano: 2028, anoBase: 2027 })).not.toContain('Focus');
    expect(contextoDaEconomia(undefined, ANOS)).toBe('');
    expect(contextoDaEconomia('abc', ANOS)).toBe('');
  });

  it('entra no prompt das metas e dos gatilhos de decisão', async () => {
    const comFoto = { ...planoSemEconomia, economia: FOTO };
    await getGoalSuggestions(comFoto, resumo, ANOS);
    await getDecisionTriggers(comFoto, resumo, 'Conservador', ANOS);
    generateContent.mock.calls.forEach(c => {
      expect(String(c[0].contents)).toContain('Cenário econômico (Banco Central, buscado em 06/12/2026');
      expect(String(c[0].contents)).toContain('crescimento do PIB 1,8%');
    });
  });
});
