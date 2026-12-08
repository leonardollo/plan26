import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./planos', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./planos')>()),
  listarPlanos: vi.fn(),
  carregarPlano: vi.fn(),
  salvarPlano: vi.fn(),
}));
vi.mock('./planoDoCliente', () => ({
  anosDoCliente: vi.fn(),
  planoDoCliente: vi.fn(),
  salvarPlanoDoCliente: vi.fn(),
}));

import { carregarPlano, listarPlanos, salvarPlano, type DadosDoPlano } from './planos';
import { anosDoCliente, planoDoCliente, salvarPlanoDoCliente } from './planoDoCliente';
import { repositorioDoCliente, repositorioProprio } from './repositorioDoPlano';

const CLIENTE = { nome: 'supabase falso' } as any;
const DADOS = { pricingItems: [] } as unknown as DadosDoPlano;

beforeEach(() => vi.clearAllMocks());

describe('repositorioProprio: o plano de quem entrou, pelas tabelas', () => {
  it('anos, carregar e salvar chamam planos.ts com o uid', async () => {
    vi.mocked(listarPlanos).mockResolvedValue([2026, 2027]);
    vi.mocked(carregarPlano).mockResolvedValue({ taxes: {} } as any);
    vi.mocked(salvarPlano).mockResolvedValue(undefined);
    const r = repositorioProprio(CLIENTE, 'u1');

    expect(await r.anos()).toEqual([2026, 2027]);
    expect(listarPlanos).toHaveBeenCalledWith(CLIENTE, 'u1');
    expect(await r.carregar(2027)).toEqual({ dados: { taxes: {} }, atualizadoEm: null });
    expect(carregarPlano).toHaveBeenCalledWith(CLIENTE, 'u1', 2027);
    expect(await r.salvar(2027, DADOS)).toBeNull();
    expect(salvarPlano).toHaveBeenCalledWith(CLIENTE, 'u1', 2027, DADOS);
    expect(anosDoCliente).not.toHaveBeenCalled();
    expect(salvarPlanoDoCliente).not.toHaveBeenCalled();
  });

  it('sem plano salvo, carregar devolve null', async () => {
    vi.mocked(carregarPlano).mockResolvedValue(null);
    expect(await repositorioProprio(CLIENTE, 'u1').carregar(2027)).toBeNull();
  });
});

describe('repositorioDoCliente: o plano de um cliente, pelas funções do admin', () => {
  it('anos, carregar e salvar chamam planoDoCliente.ts com o alvo', async () => {
    const quando = new Date('2026-11-13T12:00:00Z');
    const gravado = new Date('2026-11-13T12:05:00Z');
    vi.mocked(anosDoCliente).mockResolvedValue([2027]);
    vi.mocked(planoDoCliente).mockResolvedValue({ dados: { taxes: {} } as any, atualizadoEm: quando });
    vi.mocked(salvarPlanoDoCliente).mockResolvedValue(gravado);
    const r = repositorioDoCliente(CLIENTE, 'c1');

    expect(await r.anos()).toEqual([2027]);
    expect(anosDoCliente).toHaveBeenCalledWith(CLIENTE, 'c1');
    expect(await r.carregar(2027)).toEqual({ dados: { taxes: {} }, atualizadoEm: quando });
    expect(planoDoCliente).toHaveBeenCalledWith(CLIENTE, 'c1', 2027);
    expect(await r.salvar(2027, DADOS)).toEqual(gravado);
    expect(salvarPlanoDoCliente).toHaveBeenCalledWith(CLIENTE, 'c1', 2027, DADOS);
    expect(listarPlanos).not.toHaveBeenCalled();
    expect(salvarPlano).not.toHaveBeenCalled();
  });
});

describe('repositorioProprio com empresa: as empresas a mais vão para a tabela das empresas', () => {
  it('empresa 2: anos, carregar e salvar não tocam no plano da empresa 1', async () => {
    const upserts: any[] = [];
    const filtros: [string, unknown][][] = [];
    const cliente = {
      from: vi.fn(() => {
        const f: [string, unknown][] = [];
        filtros.push(f);
        const consulta: any = {
          select: () => consulta,
          eq: (c: string, v: unknown) => { f.push([c, v]); return consulta; },
          maybeSingle: async () => ({ data: { dados: DADOS }, error: null }),
          upsert: async (linha: any) => { upserts.push(linha); return { error: null }; },
          then: (ok: any) => Promise.resolve({ data: [{ ano: 2027 }], error: null }).then(ok),
        };
        return consulta;
      }),
    } as any;
    const r = repositorioProprio(cliente, 'u1', 2);

    expect(await r.anos()).toEqual([2027]);
    expect(await r.carregar(2027)).toEqual({ dados: DADOS, atualizadoEm: null });
    expect(await r.salvar(2027, DADOS)).toBeNull();
    expect(cliente.from.mock.calls.map((c: any[]) => c[0])).toEqual(['planos_das_empresas', 'planos_das_empresas', 'planos_das_empresas']);
    expect(filtros[0]).toEqual([['user_id', 'u1'], ['empresa', 2]]);
    expect(upserts).toEqual([{ user_id: 'u1', empresa: 2, ano: 2027, dados: DADOS }]);
    expect(listarPlanos).not.toHaveBeenCalled();
    expect(carregarPlano).not.toHaveBeenCalled();
    expect(salvarPlano).not.toHaveBeenCalled();
  });

  it('empresa 1 dita às claras é o plano de sempre', async () => {
    vi.mocked(listarPlanos).mockResolvedValue([2027]);
    expect(await repositorioProprio(CLIENTE, 'u1', 1).anos()).toEqual([2027]);
    expect(listarPlanos).toHaveBeenCalledWith(CLIENTE, 'u1');
  });
});
