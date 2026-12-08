import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';

const { authFalso, banco, outras } = vi.hoisted(() => ({
  authFalso: { signOut: vi.fn(), refreshSession: vi.fn(), onAuthStateChange: vi.fn(), resend: vi.fn() },
  // Empresa 1: planos.ts. Empresas a mais: empresas.ts.
  banco: { listarPlanos: vi.fn(), carregarPlano: vi.fn(), salvarPlano: vi.fn(), criarPlanoSeNaoExistir: vi.fn() },
  outras: {
    listarEmpresas: vi.fn(), criarEmpresa: vi.fn(), listarPlanosDaEmpresa: vi.fn(), carregarPlanoDaEmpresa: vi.fn(),
    salvarPlanoDaEmpresa: vi.fn(), criarPlanoDaEmpresaSeNaoExistir: vi.fn(),
  },
}));

vi.mock('@supabase/supabase-js', () => ({ createClient: vi.fn(() => ({ auth: authFalso })) }));
vi.mock('../services/planos', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/planos')>()),
  ...banco,
}));
vi.mock('../services/empresas', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/empresas')>()),
  ...outras,
}));
vi.mock('../services/acesso', () => ({ ehAdministrador: vi.fn(), obterAcesso: vi.fn(), listarAcessos: vi.fn(), definirStatus: vi.fn() }));
vi.mock('../services/planoDoCliente', () => ({ anosDoCliente: vi.fn(), planoDoCliente: vi.fn(), salvarPlanoDoCliente: vi.fn() }));
vi.mock('../services/geminiService');

import { ehAdministrador, obterAcesso } from '../services/acesso';
import { anosDoCliente, planoDoCliente } from '../services/planoDoCliente';
import * as api from '../services/geminiService';
import { PlanProvider, usePlan } from './usePlanData';

const USUARIO = { uid: 'u1', email: 'c@x.com', name: 'C', emailVerified: true } as any;
const wrapper = ({ children }: { children: React.ReactNode }) => <PlanProvider user={USUARIO}>{children}</PlanProvider>;
const documento = (nome: string, perfil: Record<string, unknown> = {}) =>
  ({ planData: { companyProfile: { name: nome, cnpj: '', industry: '', geminiApiKey: '', ...perfil } } }) as any;
const negado = () => ({ code: '42501', message: 'new row violates row-level security policy' });

async function montar() {
  const r = renderHook(() => usePlan(), { wrapper });
  await act(async () => {});
  return r;
}
const avancar = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const DUAS = { empresas: [{ numero: 1, nome: 'Matriz' }, { numero: 2, nome: 'Filial' }], disponivel: true };

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 10, 10));
  vi.clearAllMocks();
  localStorage.clear();
  banco.listarPlanos.mockResolvedValue([2027]);
  banco.carregarPlano.mockResolvedValue(documento('Matriz'));
  banco.salvarPlano.mockResolvedValue(undefined);
  banco.criarPlanoSeNaoExistir.mockResolvedValue(undefined);
  outras.listarEmpresas.mockResolvedValue(DUAS);
  outras.listarPlanosDaEmpresa.mockResolvedValue([2027]);
  outras.carregarPlanoDaEmpresa.mockResolvedValue(documento('Filial'));
  outras.salvarPlanoDaEmpresa.mockResolvedValue(undefined);
  outras.criarPlanoDaEmpresaSeNaoExistir.mockResolvedValue(undefined);
  outras.criarEmpresa.mockResolvedValue(3);
  vi.mocked(ehAdministrador).mockResolvedValue(false);
  vi.mocked(obterAcesso).mockResolvedValue({ status: 'liberado' } as any);
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => vi.useRealTimers());

describe('usePlanData — várias empresas: abrir', () => {
  it('abre a empresa 1 pelo caminho de sempre e lista as empresas do login', async () => {
    const { result } = await montar();
    expect(result.current.estadoDaCarga).toBe('carregado');
    expect(result.current.empresaAberta).toBe(1);
    expect(result.current.empresas).toEqual([{ numero: 1, nome: 'Matriz' }, { numero: 2, nome: 'Filial' }]);
    expect(result.current.podeCriarEmpresa).toBe(true);
    expect(banco.carregarPlano).toHaveBeenCalledWith(expect.anything(), 'u1', 2027);
    expect(outras.carregarPlanoDaEmpresa).not.toHaveBeenCalled();
    expect(banco.salvarPlano).not.toHaveBeenCalled();
  });

  it('a empresa aberta mostra na lista o nome que está na tela', async () => {
    const { result } = await montar();
    act(() => result.current.updateCompanyProfile('name', 'Matriz Nova'));
    expect(result.current.empresas[0]).toEqual({ numero: 1, nome: 'Matriz Nova' });
    expect(result.current.empresas[1]).toEqual({ numero: 2, nome: 'Filial' });
  });

  it('banco sem a tabela das empresas: só a 1 e não oferece criar', async () => {
    outras.listarEmpresas.mockResolvedValue({ empresas: [{ numero: 1, nome: 'Matriz' }], disponivel: false });
    const { result } = await montar();
    expect(result.current.estadoDaCarga).toBe('carregado');
    expect(result.current.empresas).toHaveLength(1);
    expect(result.current.podeCriarEmpresa).toBe(false);
    // O botão nem aparece; chamado assim mesmo, não cria nem muda de empresa.
    let criou = true;
    await act(async () => { criou = await result.current.criarEmpresa(); });
    expect(criou).toBe(false);
    expect(outras.criarEmpresa).not.toHaveBeenCalled();
    expect(result.current.empresaAberta).toBe(1);
  });

  it('a lista de empresas falhou: o plano abre do mesmo jeito, só com a empresa 1', async () => {
    outras.listarEmpresas.mockRejectedValue(negado());
    const { result } = await montar();
    expect(result.current.estadoDaCarga).toBe('carregado');
    expect(result.current.planData.companyProfile.name).toBe('Matriz');
    expect(result.current.empresas).toEqual([{ numero: 1, nome: 'Matriz' }]);
    expect(result.current.podeCriarEmpresa).toBe(false);
  });

  it('com 5 empresas não oferece criar', async () => {
    outras.listarEmpresas.mockResolvedValue({ empresas: [1, 2, 3, 4, 5].map(numero => ({ numero, nome: '' })), disponivel: true });
    const { result } = await montar();
    expect(result.current.podeCriarEmpresa).toBe(false);
  });

  it('reabre na empresa lembrada neste navegador', async () => {
    localStorage.setItem('plan:empresa:u1', '2');
    const { result } = await montar();
    expect(result.current.estadoDaCarga).toBe('carregado');
    expect(result.current.empresaAberta).toBe(2);
    expect(result.current.planData.companyProfile.name).toBe('Filial');
    expect(outras.carregarPlanoDaEmpresa).toHaveBeenCalledWith(expect.anything(), 'u1', 2, 2027);
    expect(banco.carregarPlano).not.toHaveBeenCalled();
  });

  it.each(['4', '9', '0', 'abc', '2.5', '{"a":1}', ''])('lembrança estragada ou de empresa que não existe (%j): abre a 1 e não cria nada', async (valor) => {
    localStorage.setItem('plan:empresa:u1', valor);
    const { result } = await montar();
    expect(result.current.estadoDaCarga).toBe('carregado');
    expect(result.current.empresaAberta).toBe(1);
    expect(result.current.planData.companyProfile.name).toBe('Matriz');
    expect(outras.carregarPlanoDaEmpresa).not.toHaveBeenCalled();
    expect(outras.salvarPlanoDaEmpresa).not.toHaveBeenCalled();
    expect(outras.criarEmpresa).not.toHaveBeenCalled();
    expect(outras.criarPlanoDaEmpresaSeNaoExistir).not.toHaveBeenCalled();
  });

  it('a lembrança de outro login não vale para este', async () => {
    localStorage.setItem('plan:empresa:u2', '2');
    const { result } = await montar();
    expect(result.current.empresaAberta).toBe(1);
  });
});

describe('usePlanData — várias empresas: trocar', () => {
  it('troca para a empresa 2, lê o plano dela e lembra a escolha', async () => {
    const { result } = await montar();
    let trocou = false;
    await act(async () => { trocou = await result.current.trocarEmpresa(2); });
    expect(trocou).toBe(true);
    expect(result.current.empresaAberta).toBe(2);
    expect(result.current.planData.companyProfile.name).toBe('Filial');
    expect(localStorage.getItem('plan:empresa:u1')).toBe('2');
    // Abrir não grava.
    await avancar(3500);
    expect(outras.salvarPlanoDaEmpresa).not.toHaveBeenCalled();
    expect(banco.salvarPlano).not.toHaveBeenCalled();
  });

  it('depois da troca, a edição grava na empresa 2 e nunca na 1', async () => {
    const { result } = await montar();
    await act(async () => { await result.current.trocarEmpresa(2); });
    act(() => result.current.updateCompanyProfile('name', 'Filial Nova'));
    await avancar(3500);
    expect(outras.salvarPlanoDaEmpresa).toHaveBeenCalledTimes(1);
    const [, uid, empresa, ano, dados] = outras.salvarPlanoDaEmpresa.mock.calls[0];
    expect([uid, empresa, ano]).toEqual(['u1', 2, 2027]);
    expect(dados.planData.companyProfile.name).toBe('Filial Nova');
    expect(banco.salvarPlano).not.toHaveBeenCalled();
  });

  it('edição pendente vai para a empresa de origem antes da troca', async () => {
    const { result } = await montar();
    act(() => result.current.updateCompanyProfile('name', 'Matriz Editada'));
    await act(async () => { await result.current.trocarEmpresa(2); });
    expect(banco.salvarPlano).toHaveBeenCalledTimes(1);
    expect(banco.salvarPlano.mock.calls[0][3].planData.companyProfile.name).toBe('Matriz Editada');
    expect(outras.salvarPlanoDaEmpresa).not.toHaveBeenCalled();
    expect(result.current.planData.companyProfile.name).toBe('Filial');
    // O autosave que estava agendado para a edição antiga não grava a Matriz por cima da Filial.
    await avancar(3500);
    expect(outras.salvarPlanoDaEmpresa).not.toHaveBeenCalled();
    expect(banco.salvarPlano).toHaveBeenCalledTimes(1);
  });

  it('se a gravação da origem falha, a troca não acontece', async () => {
    const { result } = await montar();
    banco.salvarPlano.mockRejectedValue(negado());
    act(() => result.current.updateCompanyProfile('name', 'Matriz Editada'));
    let trocou = true;
    await act(async () => { trocou = await result.current.trocarEmpresa(2); });
    expect(trocou).toBe(false);
    expect(result.current.empresaAberta).toBe(1);
    expect(result.current.planData.companyProfile.name).toBe('Matriz Editada');
    expect(outras.carregarPlanoDaEmpresa).not.toHaveBeenCalled();
    expect(localStorage.getItem('plan:empresa:u1')).toBeNull();
  });

  it('durante a carga da outra empresa nada é gravado, em nenhuma das duas', async () => {
    const { result } = await montar();
    let soltar!: (v: any) => void;
    outras.carregarPlanoDaEmpresa.mockReturnValue(new Promise(r => { soltar = r; }));
    let troca!: Promise<boolean>;
    act(() => { troca = result.current.trocarEmpresa(2); });
    await act(async () => {});
    expect(result.current.estadoDaCarga).toBe('carregando');
    await act(async () => { await result.current.saveDataNow().catch(() => {}); });
    await avancar(3500);
    expect(banco.salvarPlano).not.toHaveBeenCalled();
    expect(outras.salvarPlanoDaEmpresa).not.toHaveBeenCalled();
    await act(async () => { soltar(documento('Filial')); await troca; });
    expect(result.current.empresaAberta).toBe(2);
  });

  it.each([3, 0, 6, 2.5, NaN])('empresa que não existe (%s): não troca nem lê nada', async (numero) => {
    const { result } = await montar();
    let trocou = true;
    await act(async () => { trocou = await result.current.trocarEmpresa(numero); });
    expect(trocou).toBe(false);
    expect(result.current.empresaAberta).toBe(1);
    expect(outras.carregarPlanoDaEmpresa).not.toHaveBeenCalled();
    expect(outras.listarPlanosDaEmpresa).not.toHaveBeenCalled();
  });

  it('voltar para a 1 lê de novo o plano de sempre', async () => {
    const { result } = await montar();
    await act(async () => { await result.current.trocarEmpresa(2); });
    await act(async () => { await result.current.trocarEmpresa(1); });
    expect(result.current.empresaAberta).toBe(1);
    expect(result.current.planData.companyProfile.name).toBe('Matriz');
    expect(localStorage.getItem('plan:empresa:u1')).toBe('1');
  });

  it('a carga da outra empresa falhou: nada é gravado e "tentar de novo" tenta a mesma empresa', async () => {
    const { result } = await montar();
    outras.listarPlanosDaEmpresa.mockRejectedValueOnce(negado());
    await act(async () => { await result.current.trocarEmpresa(2); });
    expect(result.current.estadoDaCarga).toBe('falhou');
    await avancar(3500);
    expect(banco.salvarPlano).not.toHaveBeenCalled();
    expect(outras.salvarPlanoDaEmpresa).not.toHaveBeenCalled();
    await act(() => result.current.tentarCarregarDeNovo());
    expect(result.current.estadoDaCarga).toBe('carregado');
    expect(result.current.empresaAberta).toBe(2);
  });

  it('empresa só com o ano passado: o ano novo é criado na própria empresa, não na 1', async () => {
    outras.listarPlanosDaEmpresa.mockResolvedValue([2026]);
    const { result } = await montar();
    await act(async () => { await result.current.trocarEmpresa(2); });
    expect(outras.criarPlanoDaEmpresaSeNaoExistir).toHaveBeenCalledWith(expect.anything(), 'u1', 2, 2027, 2026, expect.anything());
    expect(banco.criarPlanoSeNaoExistir).not.toHaveBeenCalled();
    expect(result.current.anoPlano).toBe(2027);
  });
});

describe('usePlanData — resposta da IA que chega depois de abrir outro plano', () => {
  const sugestao = { okrs: [{ objective: 'Objetivo da Matriz', keyResults: [{ name: 'KR da Matriz' }] }], kpis: {} };

  it('pedida na empresa 1 e respondida com a 2 aberta: não entra na 2 nem é gravada', async () => {
    const { result } = await montar();
    let responder!: (v: any) => void;
    vi.mocked(api.getOkrKpiSuggestions).mockReturnValue(new Promise(r => { responder = r; }) as any);
    let pedido!: Promise<void>;
    act(() => { pedido = result.current.generateOkrKpiSuggestions(); });
    await act(async () => { await result.current.trocarEmpresa(2); });
    await act(async () => { responder(sugestao); await pedido; });
    expect(result.current.empresaAberta).toBe(2);
    expect(result.current.planData.okrsAndKpis.okrs).toEqual([]);
    await avancar(3500);
    expect(outras.salvarPlanoDaEmpresa).not.toHaveBeenCalled();
    expect(banco.salvarPlano).not.toHaveBeenCalled();
  });

  it('respondida com a mesma empresa aberta: entra, como sempre', async () => {
    const { result } = await montar();
    vi.mocked(api.getOkrKpiSuggestions).mockResolvedValue(sugestao as any);
    await act(async () => { await result.current.generateOkrKpiSuggestions(); });
    expect(result.current.planData.okrsAndKpis.okrs.map(o => o.objective)).toEqual(['Objetivo da Matriz']);
  });

  it('o mesmo vale para a troca de ano', async () => {
    banco.listarPlanos.mockResolvedValue([2026, 2027]);
    const { result } = await montar();
    let responder!: (v: any) => void;
    vi.mocked(api.getBenchmarkAnalysis).mockReturnValue(new Promise(r => { responder = r; }) as any);
    let pedido!: Promise<void>;
    act(() => { pedido = result.current.generateBenchmarkAnalysis(); });
    await act(async () => { await result.current.trocarAno(2026); });
    await act(async () => { responder('análise do plano de 2027'); await pedido; });
    expect(result.current.anoPlano).toBe(2026);
    expect(result.current.planData.analysis.benchmarkAnalysis ?? '').not.toContain('2027');
  });
});

describe('usePlanData — várias empresas: a lista falhou depois de já ter sido lida', () => {
  it('quem está na empresa 2 continua com o seletor e o caminho de volta', async () => {
    const { result } = await montar();
    outras.listarEmpresas.mockRejectedValue(negado());
    await act(async () => { await result.current.trocarEmpresa(2); });
    expect(result.current.empresaAberta).toBe(2);
    expect(result.current.empresas.map(e => e.numero)).toEqual([1, 2]);
    let voltou = false;
    await act(async () => { voltou = await result.current.trocarEmpresa(1); });
    expect(voltou).toBe(true);
    expect(result.current.empresaAberta).toBe(1);
  });
});

describe('usePlanData — várias empresas: criar', () => {
  it('cria em branco, copia só as escolhas de IA, e abre a empresa nova', async () => {
    banco.carregarPlano.mockResolvedValue(documento('Matriz', { geminiApiKey: 'kG', claudeApiKey: 'sk-ant-x', provedorDeIA: 'claude', cnpj: '123', industry: 'Varejo', cidade: 'Canela' }));
    outras.carregarPlanoDaEmpresa.mockResolvedValue(null);
    const { result } = await montar();
    outras.listarEmpresas.mockResolvedValue({ empresas: [...DUAS.empresas, { numero: 3, nome: '' }], disponivel: true });
    let criou = false;
    await act(async () => { criou = await result.current.criarEmpresa(); });
    expect(criou).toBe(true);
    const [, uid, ano, dados] = outras.criarEmpresa.mock.calls[0];
    expect([uid, ano]).toEqual(['u1', 2027]);
    expect(dados.planData.companyProfile).toEqual({ name: '', cnpj: '', industry: '', geminiApiKey: 'kG', claudeApiKey: 'sk-ant-x', provedorDeIA: 'claude' });
    expect(Object.keys(dados).sort()).toEqual(['goals2026', 'planData', 'pricingItems', 'scenarios2026', 'taxes', 'tracking2026']);
    expect(result.current.empresaAberta).toBe(3);
    expect(result.current.empresas.map(e => e.numero)).toEqual([1, 2, 3]);
    expect(localStorage.getItem('plan:empresa:u1')).toBe('3');
    expect(result.current.criandoEmpresa).toBe(false);
  });

  it('edição pendente é gravada na empresa aberta antes de criar', async () => {
    const { result } = await montar();
    act(() => result.current.updateCompanyProfile('name', 'Matriz Editada'));
    await act(async () => { await result.current.criarEmpresa(); });
    expect(banco.salvarPlano).toHaveBeenCalledTimes(1);
    expect(banco.salvarPlano.mock.calls[0][3].planData.companyProfile.name).toBe('Matriz Editada');
    // O nome da empresa de origem não vaza para a nova.
    expect(outras.criarEmpresa.mock.calls[0][3].planData.companyProfile.name).toBe('');
  });

  it('o banco recusou: continua na empresa de antes, com o motivo', async () => {
    const { result } = await montar();
    outras.criarEmpresa.mockRejectedValue(negado());
    let criou = true;
    await act(async () => { criou = await result.current.criarEmpresa(); });
    expect(criou).toBe(false);
    expect(result.current.empresaAberta).toBe(1);
    expect(result.current.motivoDoErroAoSalvar).not.toBe('');
    expect(result.current.criandoEmpresa).toBe(false);
    expect(localStorage.getItem('plan:empresa:u1')).toBeNull();
  });

  it('no teto, o motivo é dito como veio', async () => {
    const { result } = await montar();
    outras.criarEmpresa.mockRejectedValue(new Error('Este login já tem 5 empresas, que é o máximo.'));
    await act(async () => { await result.current.criarEmpresa(); });
    expect(result.current.motivoDoErroAoSalvar).toBe('Este login já tem 5 empresas, que é o máximo.');
  });

  it('dois cliques seguidos criam uma empresa só', async () => {
    const { result } = await montar();
    await act(async () => { await Promise.all([result.current.criarEmpresa(), result.current.criarEmpresa()]); });
    expect(outras.criarEmpresa).toHaveBeenCalledTimes(1);
  });

  it('com a carga falhada não cria', async () => {
    banco.carregarPlano.mockRejectedValue(negado());
    const { result } = await montar();
    let criou = true;
    await act(async () => { criou = await result.current.criarEmpresa(); });
    expect(criou).toBe(false);
    expect(outras.criarEmpresa).not.toHaveBeenCalled();
  });
});

describe('usePlanData — várias empresas: plano de um cliente aberto pelo admin', () => {
  it('só a empresa 1: não lista, não troca, não cria, e ignora a lembrança do admin', async () => {
    localStorage.setItem('plan:empresa:u1', '2');
    vi.mocked(anosDoCliente).mockResolvedValue([2027]);
    vi.mocked(planoDoCliente).mockResolvedValue({ dados: documento('Do cliente'), atualizadoEm: null } as any);
    const envolver = ({ children }: { children: React.ReactNode }) => (
      <PlanProvider user={USUARIO} planoDeCliente={{ uid: 'c9', email: 'cli@x.com', nome: 'Cli' } as any}>{children}</PlanProvider>
    );
    const { result } = renderHook(() => usePlan(), { wrapper: envolver });
    await act(async () => {});
    expect(result.current.planData.companyProfile.name).toBe('Do cliente');
    expect(result.current.empresas).toHaveLength(1);
    expect(result.current.podeCriarEmpresa).toBe(false);
    expect(outras.listarEmpresas).not.toHaveBeenCalled();
    let feito = true;
    await act(async () => { feito = await result.current.trocarEmpresa(2); });
    expect(feito).toBe(false);
    await act(async () => { feito = await result.current.criarEmpresa(); });
    expect(feito).toBe(false);
    expect(outras.criarEmpresa).not.toHaveBeenCalled();
    expect(outras.carregarPlanoDaEmpresa).not.toHaveBeenCalled();
    expect(localStorage.getItem('plan:empresa:u1')).toBe('2');
  });
});

// Sem servidor configurado, as empresas moram no navegador.
async function importarSemServidor() {
  vi.doMock('../services/supabase', async (importOriginal) => ({
    ...(await importOriginal<typeof import('../services/supabase')>()),
    semServidor: true,
  }));
  vi.doUnmock('../services/empresas');
  vi.resetModules();
  return import('./usePlanData');
}

describe('usePlanData — várias empresas no modo local', () => {
  afterEach(() => {
    vi.doUnmock('../services/supabase');
    vi.resetModules();
  });

  it('cria a empresa 2 numa chave própria, grava nela e deixa as chaves da 1 como estavam', async () => {
    const offline = await importarSemServidor();
    localStorage.setItem('plan_data_u1_2027', JSON.stringify(documento('Matriz')));
    const envolver = ({ children }: { children: React.ReactNode }) => <offline.PlanProvider user={USUARIO}>{children}</offline.PlanProvider>;
    const { result } = renderHook(() => offline.usePlan(), { wrapper: envolver });
    await act(async () => {});
    expect(result.current.empresas).toEqual([{ numero: 1, nome: 'Matriz' }]);
    expect(result.current.podeCriarEmpresa).toBe(true);

    await act(async () => { await result.current.criarEmpresa(); });
    expect(result.current.empresaAberta).toBe(2);
    expect(result.current.planData.companyProfile.name).toBe('');
    act(() => result.current.updateCompanyProfile('name', 'Filial'));
    await avancar(3500);
    expect(JSON.parse(localStorage.getItem('plan_data_u1_e2_2027')!).planData.companyProfile.name).toBe('Filial');
    // A chave da empresa 1 continua sendo a dela (o modo local regrava o plano aberto, como já fazia): nada da Filial entra ali.
    expect(JSON.parse(localStorage.getItem('plan_data_u1_2027')!).planData.companyProfile.name).toBe('Matriz');
    expect(localStorage.getItem('plan_data_u1_2027')).not.toContain('Filial');
    expect(Object.keys(localStorage).filter(k => k.startsWith('plan_data_')).sort()).toEqual(['plan_data_u1_2027', 'plan_data_u1_e2_2027']);

    await act(async () => { await result.current.trocarEmpresa(1); });
    expect(result.current.planData.companyProfile.name).toBe('Matriz');
    expect(result.current.empresas).toEqual([{ numero: 1, nome: 'Matriz' }, { numero: 2, nome: 'Filial' }]);
  });
});
