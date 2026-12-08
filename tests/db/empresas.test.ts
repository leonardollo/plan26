import { describe, expect, it } from 'vitest';
import { anoUtc, clienteServico, criarPessoa, emailUnico } from './ambiente';
import { carregarPlano, salvarPlano, type DadosDoPlano } from '../../src/services/planos';
import {
  carregarPlanoDaEmpresa, criarEmpresa, criarPlanoDaEmpresaSeNaoExistir, listarEmpresas, listarPlanosDaEmpresa,
  salvarPlanoDaEmpresa,
} from '../../src/services/empresas';

const iniciais = {
  planData: { companyProfile: { name: '', cnpj: '', industry: '', geminiApiKey: '' }, productPortfolio: [], marketAnalysis: {} },
  goals2026: {}, scenarios2026: {}, tracking2026: {}, taxes: {}, pricingItems: [],
} as unknown as DadosDoPlano;

const comEmpresa = (nome: string): DadosDoPlano => ({
  ...iniciais,
  planData: { ...iniciais.planData, companyProfile: { ...iniciais.planData.companyProfile, name: nome } },
});

describe('várias empresas no mesmo login', () => {
  it('cada empresa guarda o seu plano; a empresa 1 (planos) não é tocada', async () => {
    const { id, cliente } = await criarPessoa({ email: emailUnico('empresas'), status: 'liberado' });
    await salvarPlano(cliente, id, 2027, comEmpresa('Matriz'));
    expect(await criarEmpresa(cliente, id, 2027, comEmpresa('Filial'))).toBe(2);
    expect(await criarEmpresa(cliente, id, 2027, comEmpresa(''))).toBe(3);
    await salvarPlanoDaEmpresa(cliente, id, 2, 2026, comEmpresa('Filial 2026'));

    expect((await carregarPlano(cliente, id, 2027))?.planData?.companyProfile.name).toBe('Matriz');
    expect((await carregarPlanoDaEmpresa(cliente, id, 2, 2027))?.planData?.companyProfile.name).toBe('Filial');
    expect(await listarPlanosDaEmpresa(cliente, id, 2)).toEqual([2026, 2027]);
    expect(await listarPlanosDaEmpresa(cliente, id, 3)).toEqual([2027]);
    expect(await listarEmpresas(cliente, id)).toEqual({
      empresas: [{ numero: 1, nome: 'Matriz' }, { numero: 2, nome: 'Filial' }, { numero: 3, nome: '' }], disponivel: true,
    });
  });

  it('o teto é de 5 empresas: a sexta não é criada, nem pelo app nem direto na tabela', async () => {
    const { id, cliente } = await criarPessoa({ email: emailUnico('empresas'), status: 'liberado' });
    for (const n of [2, 3, 4, 5]) expect(await criarEmpresa(cliente, id, 2027, iniciais)).toBe(n);
    await expect(criarEmpresa(cliente, id, 2027, iniciais)).rejects.toBeTruthy();
    for (const empresa of [0, 1, 6, -1]) {
      const direto = await cliente.from('planos_das_empresas').insert({ user_id: id, empresa, ano: 2027, dados: iniciais });
      expect(direto.error, String(empresa)).not.toBeNull();
    }
  });

  it('uma pessoa não lê, não grava e não cria empresa no espaço de outra', async () => {
    const dona = await criarPessoa({ email: emailUnico('dona'), status: 'liberado' });
    const outra = await criarPessoa({ email: emailUnico('outra'), status: 'liberado' });
    await criarEmpresa(dona.cliente, dona.id, 2027, comEmpresa('Da dona'));

    expect(await carregarPlanoDaEmpresa(outra.cliente, dona.id, 2, 2027)).toBeNull();
    expect((await listarEmpresas(outra.cliente, dona.id)).empresas).toEqual([{ numero: 1, nome: '' }]);
    await expect(salvarPlanoDaEmpresa(outra.cliente, dona.id, 2, 2027, comEmpresa('Invadida'))).rejects.toBeTruthy();
    await expect(salvarPlanoDaEmpresa(outra.cliente, dona.id, 3, 2027, comEmpresa('Invadida'))).rejects.toBeTruthy();
    expect((await carregarPlanoDaEmpresa(dona.cliente, dona.id, 2, 2027))?.planData?.companyProfile.name).toBe('Da dona');
  });

  it('pendente, bloqueado e removido não leem nem gravam empresa', async () => {
    for (const status of ['pendente', 'bloqueado', 'removido'] as const) {
      const p = await criarPessoa({ email: emailUnico(status), status });
      await clienteServico().from('planos_das_empresas').insert({ user_id: p.id, empresa: 2, ano: 2027, dados: comEmpresa('Guardada') });
      expect(await carregarPlanoDaEmpresa(p.cliente, p.id, 2, 2027), status).toBeNull();
      await expect(salvarPlanoDaEmpresa(p.cliente, p.id, 2, 2027, comEmpresa('X')), status).rejects.toBeTruthy();
      await expect(criarEmpresa(p.cliente, p.id, 2027, iniciais), status).rejects.toBeTruthy();
    }
  });

  it('ninguém apaga empresa pelo cliente, e o ano fora da faixa é recusado', async () => {
    const { id, cliente } = await criarPessoa({ email: emailUnico('empresas'), status: 'liberado' });
    await criarEmpresa(cliente, id, 2027, comEmpresa('Fica'));
    await cliente.from('planos_das_empresas').delete().eq('user_id', id);
    expect((await carregarPlanoDaEmpresa(cliente, id, 2, 2027))?.planData?.companyProfile.name).toBe('Fica');
    await expect(salvarPlanoDaEmpresa(cliente, id, 2, 2025, iniciais)).rejects.toBeTruthy();
    await expect(salvarPlanoDaEmpresa(cliente, id, 2, anoUtc() + 2, iniciais)).rejects.toBeTruthy();
  });

  it('o ano seguinte de uma empresa copia o cadastro dela e não sobrescreve edição (duas abas)', async () => {
    const { id, cliente } = await criarPessoa({ email: emailUnico('empresas'), status: 'liberado' });
    await salvarPlano(cliente, id, 2026, comEmpresa('Matriz'));
    await salvarPlanoDaEmpresa(cliente, id, 2, 2026, comEmpresa('Filial'));
    await criarPlanoDaEmpresaSeNaoExistir(cliente, id, 2, 2027, 2026, iniciais);
    expect((await carregarPlanoDaEmpresa(cliente, id, 2, 2027))?.planData?.companyProfile.name).toBe('Filial');
    await salvarPlanoDaEmpresa(cliente, id, 2, 2027, comEmpresa('Editada'));
    await criarPlanoDaEmpresaSeNaoExistir(cliente, id, 2, 2027, 2026, iniciais);
    expect((await carregarPlanoDaEmpresa(cliente, id, 2, 2027))?.planData?.companyProfile.name).toBe('Editada');
  });

  it('plano com mais de 1 MiB é recusado', async () => {
    const { id, cliente } = await criarPessoa({ email: emailUnico('empresas'), status: 'liberado' });
    const gordo = { ...iniciais, pricingItems: [{ x: 'a'.repeat(1100000) }] } as unknown as DadosDoPlano;
    await expect(salvarPlanoDaEmpresa(cliente, id, 2, 2027, gordo)).rejects.toBeTruthy();
  });
});
