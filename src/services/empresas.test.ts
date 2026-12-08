import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  chaveLocalDaEmpresa, criarEmpresa, criarPlanoDaEmpresaSeNaoExistir, EMPRESA_CRIADA_EM_OUTRA_ABA, empresaValida, LIMITE_DE_EMPRESAS_ATINGIDO,
  listarEmpresas, listarEmpresasLocais, listarPlanosDaEmpresa, listarPlanosLocaisDaEmpresa, carregarPlanoDaEmpresa,
  nomeDaEmpresa, proximoNumeroDeEmpresa, salvarPlanoDaEmpresa,
} from './empresas';
import { chaveLocalDoPlano, listarPlanosLocais, type DadosDoPlano } from './planos';

/** Supabase de mentira: cada tabela devolve as linhas (ou o erro) combinados; filtros e gravações ficam registrados. */
function bancoFalso(tabelas: Record<string, { data?: any[]; error?: any; unica?: any; aoInserir?: (linha: any) => any }>) {
  const chamadas: { tabela: string; select?: string; filtros: [string, unknown][]; upsert?: [any, any]; insert?: any }[] = [];
  const from = vi.fn((tabela: string) => {
    const chamada: (typeof chamadas)[number] = { tabela, filtros: [] };
    chamadas.push(chamada);
    const resposta = () => ({ data: tabelas[tabela]?.data ?? [], error: tabelas[tabela]?.error ?? null });
    const consulta: any = {
      select: (s: string) => { chamada.select = s; return consulta; },
      eq: (c: string, v: unknown) => { chamada.filtros.push([c, v]); return consulta; },
      maybeSingle: async () => ({ data: tabelas[tabela]?.unica ?? null, error: tabelas[tabela]?.error ?? null }),
      upsert: async (linha: any, opcoes: any) => { chamada.upsert = [linha, opcoes]; return { error: tabelas[tabela]?.error ?? null }; },
      insert: async (linha: any) => { chamada.insert = linha; return { error: tabelas[tabela]?.aoInserir?.(linha) ?? tabelas[tabela]?.error ?? null }; },
      then: (ok: any, falha: any) => Promise.resolve(resposta()).then(ok, falha),
    };
    return consulta;
  });
  return { cliente: { from } as any, chamadas };
}

const DADOS = { planData: { companyProfile: { name: '' } } } as unknown as DadosDoPlano;

beforeEach(() => localStorage.clear());

describe('empresaValida', () => {
  it('aceita só inteiro de 1 a 5, em número ou texto', () => {
    expect([1, 5, '2', '5'].map(empresaValida)).toEqual([1, 5, 2, 5]);
    for (const ruim of [0, 6, 1.5, -1, NaN, '', 'abc', '2x', ' 2', null, undefined, {}, [], true]) expect(empresaValida(ruim)).toBeNull();
  });
});

describe('nomeDaEmpresa', () => {
  it('o nome do cadastro, ou "Empresa N" enquanto ele está vazio', () => {
    expect(nomeDaEmpresa({ numero: 2, nome: ' Oficina ' })).toBe('Oficina');
    expect(nomeDaEmpresa({ numero: 3, nome: '  ' })).toBe('Empresa 3');
  });
});

describe('listarEmpresas', () => {
  it('conta sem nada salvo: só a empresa 1, sem nome', async () => {
    const { cliente } = bancoFalso({});
    expect(await listarEmpresas(cliente, 'u1')).toEqual({ empresas: [{ numero: 1, nome: '' }], disponivel: true });
  });

  it('junta a 1 com as outras, em ordem, com o nome do ano mais recente que tem nome', async () => {
    const { cliente, chamadas } = bancoFalso({
      planos: { data: [{ ano: 2026, nome: 'Antiga' }, { ano: 2027, nome: 'Matriz' }] },
      planos_das_empresas: { data: [
        { empresa: 3, ano: 2027, nome: '' }, { empresa: 2, ano: 2026, nome: 'Filial' }, { empresa: 2, ano: 2027, nome: '  ' },
      ] },
    });
    expect(await listarEmpresas(cliente, 'u1')).toEqual({
      empresas: [{ numero: 1, nome: 'Matriz' }, { numero: 2, nome: 'Filial' }, { numero: 3, nome: '' }], disponivel: true,
    });
    // Só da própria pessoa, e sem baixar o plano inteiro.
    for (const c of chamadas) {
      expect(c.filtros).toEqual([['user_id', 'u1']]);
      expect(c.select).toContain('nome:dados->planData->companyProfile->>name');
      expect(c.select).not.toMatch(/(^|,\s*)dados(,|$)/);
    }
  });

  it('linha com número de empresa fora de 2 a 5 é ignorada', async () => {
    const { cliente } = bancoFalso({ planos_das_empresas: { data: [{ empresa: 1, ano: 2027, nome: 'X' }, { empresa: 9, ano: 2027, nome: 'Y' }, { empresa: 'a', ano: 2027, nome: 'Z' }] } });
    expect((await listarEmpresas(cliente, 'u1')).empresas).toEqual([{ numero: 1, nome: '' }]);
  });

  it.each(['42P01', 'PGRST205'])('banco sem a tabela das empresas (%s): só a 1 e "não disponível"', async (code) => {
    const { cliente } = bancoFalso({ planos: { data: [{ ano: 2027, nome: 'Matriz' }] }, planos_das_empresas: { error: { code } } });
    expect(await listarEmpresas(cliente, 'u1')).toEqual({ empresas: [{ numero: 1, nome: 'Matriz' }], disponivel: false });
  });

  it('qualquer outro erro do banco é lançado, das duas tabelas', async () => {
    const negado = { code: '42501', message: 'rls' };
    await expect(listarEmpresas(bancoFalso({ planos_das_empresas: { error: negado } }).cliente, 'u1')).rejects.toBe(negado);
    await expect(listarEmpresas(bancoFalso({ planos: { error: negado } }).cliente, 'u1')).rejects.toBe(negado);
  });
});

describe('planos das empresas a mais', () => {
  it('listar, carregar e salvar vão à tabela das empresas, filtrando pessoa e empresa', async () => {
    const { cliente, chamadas } = bancoFalso({ planos_das_empresas: { data: [{ ano: 2027 }, { ano: 2026 }, { ano: 2027 }], unica: { dados: DADOS } } });
    expect(await listarPlanosDaEmpresa(cliente, 'u1', 2)).toEqual([2026, 2027]);
    expect(await carregarPlanoDaEmpresa(cliente, 'u1', 2, 2027)).toBe(DADOS);
    await salvarPlanoDaEmpresa(cliente, 'u1', 2, 2027, DADOS);
    expect(chamadas.map(c => c.tabela)).toEqual(['planos_das_empresas', 'planos_das_empresas', 'planos_das_empresas']);
    expect(chamadas[0].filtros).toEqual([['user_id', 'u1'], ['empresa', 2]]);
    expect(chamadas[1].filtros).toEqual([['user_id', 'u1'], ['empresa', 2], ['ano', 2027]]);
    expect(chamadas[2].upsert).toEqual([{ user_id: 'u1', empresa: 2, ano: 2027, dados: DADOS }, { onConflict: 'user_id,empresa,ano' }]);
  });

  it('ano sem plano: carregar devolve null', async () => {
    expect(await carregarPlanoDaEmpresa(bancoFalso({}).cliente, 'u1', 2, 2027)).toBeNull();
  });

  it('erro do banco é lançado em cada uma', async () => {
    const erro = { code: '42501' };
    const { cliente } = bancoFalso({ planos_das_empresas: { error: erro } });
    await expect(listarPlanosDaEmpresa(cliente, 'u1', 2)).rejects.toBe(erro);
    await expect(carregarPlanoDaEmpresa(cliente, 'u1', 2, 2027)).rejects.toBe(erro);
    await expect(salvarPlanoDaEmpresa(cliente, 'u1', 2, 2027, DADOS)).rejects.toBe(erro);
  });

  it('o ano seguinte de uma empresa só insere: não sobrescreve o que outra aba já criou', async () => {
    const { cliente, chamadas } = bancoFalso({ planos_das_empresas: { unica: null } });
    const iniciais = { planData: { companyProfile: { name: '' }, productPortfolio: [], marketAnalysis: {} }, goals2026: {}, scenarios2026: {}, tracking2026: {}, taxes: {}, pricingItems: [] } as unknown as DadosDoPlano;
    await criarPlanoDaEmpresaSeNaoExistir(cliente, 'u1', 3, 2028, 2027, iniciais);
    const gravacao = chamadas.find(c => c.upsert)!;
    expect(gravacao.upsert![0]).toMatchObject({ user_id: 'u1', empresa: 3, ano: 2028 });
    expect(gravacao.upsert![1]).toEqual({ onConflict: 'user_id,empresa,ano', ignoreDuplicates: true });
  });
});

describe('criarEmpresa', () => {
  it('proximoNumeroDeEmpresa: o seguinte ao maior, até o teto de 5', () => {
    expect(proximoNumeroDeEmpresa([1])).toBe(2);
    expect(proximoNumeroDeEmpresa([1, 2, 4])).toBe(5);
    expect(proximoNumeroDeEmpresa([])).toBe(2);
    expect(proximoNumeroDeEmpresa([1, 2, 3, 4, 5])).toBeNull();
  });

  it('grava a empresa seguinte com insert puro (nunca upsert), e devolve o número', async () => {
    const { cliente, chamadas } = bancoFalso({ planos_das_empresas: { data: [{ empresa: 2, ano: 2027, nome: 'Filial' }] } });
    expect(await criarEmpresa(cliente, 'u1', 2027, DADOS)).toBe(3);
    expect(chamadas[chamadas.length - 1].insert).toEqual({ user_id: 'u1', empresa: 3, ano: 2027, dados: DADOS });
    expect(chamadas.some(c => c.upsert)).toBe(false);
  });

  it('com 5 empresas não grava e explica', async () => {
    const { cliente, chamadas } = bancoFalso({ planos_das_empresas: { data: [2, 3, 4, 5].map(empresa => ({ empresa, ano: 2027, nome: '' })) } });
    await expect(criarEmpresa(cliente, 'u1', 2027, DADOS)).rejects.toThrow(LIMITE_DE_EMPRESAS_ATINGIDO);
    expect(chamadas.some(c => c.insert)).toBe(false);
  });

  it('banco sem a tabela: não grava e explica', async () => {
    const { cliente, chamadas } = bancoFalso({ planos_das_empresas: { error: { code: '42P01' } } });
    await expect(criarEmpresa(cliente, 'u1', 2027, DADOS)).rejects.toThrow(/ainda não está pronto/);
    expect(chamadas.some(c => c.insert)).toBe(false);
  });

  // Banco de mentira com chave única de verdade: a segunda linha com o mesmo número é recusada com 23505.
  function bancoComChaveUnica() {
    const linhas: { empresa: number; ano: number; nome: string }[] = [];
    const tabela = {
      get data() { return [...linhas]; },
      aoInserir: (linha: any) => {
        if (linhas.some(l => l.empresa === linha.empresa && l.ano === linha.ano)) return { code: '23505', message: 'duplicate key' };
        linhas.push({ empresa: linha.empresa, ano: linha.ano, nome: '' });
        return null;
      },
    };
    return { ...bancoFalso({ planos_das_empresas: tabela }), linhas };
  }

  it('duas abas criando ao mesmo tempo saem com empresas diferentes, e nenhuma sobrescreve a outra', async () => {
    const { cliente, linhas } = bancoComChaveUnica();
    const numeros = await Promise.all([criarEmpresa(cliente, 'u1', 2027, DADOS), criarEmpresa(cliente, 'u1', 2027, DADOS)]);
    expect([...numeros].sort()).toEqual([2, 3]);
    expect(linhas.map(l => l.empresa).sort()).toEqual([2, 3]);
  });

  it('cinco abas ao mesmo tempo com 4 vagas: quatro criam, uma ouve que não deu, e o teto não é passado', async () => {
    const { cliente, linhas } = bancoComChaveUnica();
    const resultados = await Promise.allSettled([1, 2, 3, 4, 5].map(() => criarEmpresa(cliente, 'u1', 2027, DADOS)));
    const criadas = resultados.filter(r => r.status === 'fulfilled').map(r => (r as PromiseFulfilledResult<number>).value);
    expect([...criadas].sort()).toEqual([2, 3, 4, 5]);
    expect(resultados.filter(r => r.status === 'rejected')).toHaveLength(1);
    expect(linhas.map(l => l.empresa).sort()).toEqual([2, 3, 4, 5]);
  });

  it('outro erro do banco no insert é lançado, sem tentar de novo', async () => {
    const negado = { code: '42501' };
    const { cliente, chamadas } = bancoFalso({ planos_das_empresas: { aoInserir: () => negado } });
    await expect(criarEmpresa(cliente, 'u1', 2027, DADOS)).rejects.toBe(negado);
    expect(chamadas.filter(c => c.insert)).toHaveLength(1);
  });

  it('se o número seguinte continua ocupado a cada tentativa, desiste e explica', async () => {
    const { cliente } = bancoFalso({ planos_das_empresas: { aoInserir: () => ({ code: '23505' }) } });
    await expect(criarEmpresa(cliente, 'u1', 2027, DADOS)).rejects.toThrow(EMPRESA_CRIADA_EM_OUTRA_ABA);
  });
});

describe('navegador (modo local)', () => {
  it('a empresa 1 usa as chaves de sempre; as outras ganham _e{n}', () => {
    expect(chaveLocalDaEmpresa('u1', 1, 2026)).toBe(chaveLocalDoPlano('u1', 2026));
    expect(chaveLocalDaEmpresa('u1', 1, 2027)).toBe(chaveLocalDoPlano('u1', 2027));
    expect(chaveLocalDaEmpresa('u1', 2, 2026)).toBe('plan_data_u1_e2');
    expect(chaveLocalDaEmpresa('u1', 2, 2027)).toBe('plan_data_u1_e2_2027');
  });

  it('os anos de uma empresa não se misturam com os da 1 nem com os de outra', () => {
    localStorage.setItem('plan_data_u1', '{}');
    localStorage.setItem('plan_data_u1_2027', '{}');
    localStorage.setItem('plan_data_u1_e2', '{}');
    localStorage.setItem('plan_data_u1_e2_2028', '{}');
    localStorage.setItem('plan_data_u1_e3_2027', '{}');
    localStorage.setItem('plan_data_u1_e2_abcd', '{}');
    expect(listarPlanosLocais(localStorage, 'u1')).toEqual([2026, 2027]);
    expect(listarPlanosLocaisDaEmpresa(localStorage, 'u1', 1)).toEqual([2026, 2027]);
    expect(listarPlanosLocaisDaEmpresa(localStorage, 'u1', 2)).toEqual([2026, 2028]);
    expect(listarPlanosLocaisDaEmpresa(localStorage, 'u1', 3)).toEqual([2027]);
    expect(listarPlanosLocaisDaEmpresa(localStorage, 'u1', 4)).toEqual([]);
  });

  it('listarEmpresasLocais: a 1 sempre, as outras só se têm plano; nome do ano mais recente; JSON estragado não derruba', () => {
    expect(listarEmpresasLocais(localStorage, 'u1')).toEqual([{ numero: 1, nome: '' }]);
    localStorage.setItem('plan_data_u1_2027', JSON.stringify({ planData: { companyProfile: { name: 'Matriz' } } }));
    localStorage.setItem('plan_data_u1_e2', JSON.stringify({ planData: { companyProfile: { name: 'Filial velha' } } }));
    localStorage.setItem('plan_data_u1_e2_2027', JSON.stringify({ planData: { companyProfile: { name: 'Filial' } } }));
    localStorage.setItem('plan_data_u1_e4_2027', '{estragado');
    expect(listarEmpresasLocais(localStorage, 'u1')).toEqual([
      { numero: 1, nome: 'Matriz' }, { numero: 2, nome: 'Filial' }, { numero: 4, nome: '' },
    ]);
  });
});
