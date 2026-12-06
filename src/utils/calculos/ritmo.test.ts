import { describe, it, expect } from 'vitest';
import { MONTHS, Month, MonthlyData } from '../../types';
import { alvoDoAnoEfetivo, dividir, equipePorMes, fechamentoNoRitmo, fracaoDeReceitaNova, ritmoDoAno, ritmoDoQueFalta } from './ritmo';

const todos = <T,>(v: T) => MONTHS.reduce((acc, m) => ({ ...acc, [m]: v }), {} as Record<Month, T>);
const entrada = (e: Partial<Parameters<typeof ritmoDoAno>[0]> = {}) => ({
    meta: undefined as MonthlyData | undefined, orcamento: undefined as MonthlyData | undefined, diasUteis: todos(21), horasPorDia: 8,
    ticketMedio: null as number | null, taxaConversaoPct: null as number | null, vendedores: null as number | null, ...e,
});

describe('ritmoDoAno', () => {
    it('exemplo da spec: meta de março 132.000, 21 dias, 8 h', () => {
        const r = ritmoDoAno(entrada({ meta: { mar: 132000 }, ticketMedio: 1000, taxaConversaoPct: 20, vendedores: 3 }));
        const mar = r.find(x => x.mes === 'mar')!;
        expect(mar).toMatchObject({ alvo: 132000, origem: 'meta', diasUteis: 21 });
        expect(mar.porDia).toBeCloseTo(6285.71, 2);
        expect(mar.porHora).toBeCloseTo(785.71, 2);
        expect(mar.vendasPorDia).toBeCloseTo(6.29, 2);
        expect(mar.leadsPorDia).toBeCloseTo(31.43, 2);
        expect(mar.porVendedorPorDia).toBeCloseTo(2095.24, 2);
    });

    it('12 meses, na ordem', () => {
        expect(ritmoDoAno(entrada()).map(x => x.mes)).toEqual(MONTHS);
    });

    it('mês sem meta usa o orçamento e diz isso; sem os dois, nenhuma e sem conta', () => {
        const r = ritmoDoAno(entrada({ meta: { jan: 100000 }, orcamento: { jan: 90000, fev: 84000 } }));
        expect(r[0]).toMatchObject({ alvo: 100000, origem: 'meta' });
        expect(r[1]).toMatchObject({ alvo: 84000, origem: 'orcamento', porDia: 4000 });
        expect(r[2]).toMatchObject({ alvo: 0, origem: 'nenhuma', porDia: null, porHora: null, vendasPorDia: null, leadsPorDia: null, porVendedorPorDia: null });
    });

    it('meta negativa, texto ou NaN não vale como meta', () => {
        const r = ritmoDoAno(entrada({ meta: { jan: -5, fev: 'abc' as unknown as number, mar: NaN }, orcamento: { jan: 2100 } }));
        expect(r[0]).toMatchObject({ origem: 'orcamento', alvo: 2100, porDia: 100 });
        expect(r[1].origem).toBe('nenhuma');
        expect(r[2].origem).toBe('nenhuma');
    });

    it('divisor ausente ou zero: null, nunca Infinity nem NaN', () => {
        const dias = { ...todos(21), jan: 0 };
        const r = ritmoDoAno(entrada({ meta: todos(21000), diasUteis: dias, horasPorDia: 0, ticketMedio: 0, taxaConversaoPct: 0, vendedores: 0 }));
        expect(r[0]).toMatchObject({ porDia: null, porHora: null, vendasPorDia: null, leadsPorDia: null, porVendedorPorDia: null });
        expect(r[1]).toMatchObject({ porDia: 1000, porHora: null, vendasPorDia: null, leadsPorDia: null, porVendedorPorDia: null });
        const r2 = ritmoDoAno(entrada({ meta: todos(21000), horasPorDia: NaN, ticketMedio: NaN, taxaConversaoPct: Infinity, vendedores: -1 }));
        expect(r2[0]).toMatchObject({ porDia: 1000, porHora: null, vendasPorDia: null, leadsPorDia: null, porVendedorPorDia: null });
    });

    it('resultado que não é finito (divisor minúsculo): null', () => {
        const r = ritmoDoAno(entrada({ meta: { jan: 1e12 }, diasUteis: { ...todos(21), jan: 5e-324 } }));
        expect(r[0].porDia).toBeNull();
        expect(dividir(1e300, 1e-300)).toBeNull();
        expect(dividir(10, 4)).toBe(2.5);
        expect(dividir(null, 4)).toBeNull();
        expect(dividir(10, 0)).toBeNull();
    });

    it('sem ticket não há vendas nem leads; sem conversão não há leads', () => {
        const r = ritmoDoAno(entrada({ meta: todos(21000), taxaConversaoPct: 20, vendedores: 2 }));
        expect(r[0]).toMatchObject({ vendasPorDia: null, leadsPorDia: null, porVendedorPorDia: 500 });
        const r2 = ritmoDoAno(entrada({ meta: todos(21000), ticketMedio: 500 }));
        expect(r2[0]).toMatchObject({ vendasPorDia: 2, leadsPorDia: null });
    });
});

describe('ritmoDoAno — atendimentos por vendedor por dia', () => {
    // 21 dias, meta 21.000 → 1.000 por dia; ticket 100 → 10 vendas; conversão 25% → 40 leads por dia.
    const base = { meta: todos(21000), ticketMedio: 100, taxaConversaoPct: 25 };

    it('40 leads por dia, 4 vendedores → 10', () => {
        const r = ritmoDoAno(entrada({ ...base, vendedores: 4 }));
        expect(r[0].leadsPorDia).toBe(40);
        expect(r[0].atendimentosPorVendedorPorDia).toBe(10);
        // A coluna de R$ por vendedor continua.
        expect(r[0].porVendedorPorDia).toBe(250);
    });

    it('0 vendedores ou sem vendedores: null, sem dividir por zero', () => {
        expect(ritmoDoAno(entrada({ ...base, vendedores: 0 }))[0].atendimentosPorVendedorPorDia).toBeNull();
        expect(ritmoDoAno(entrada({ ...base, vendedores: null }))[0].atendimentosPorVendedorPorDia).toBeNull();
        expect(ritmoDoAno(entrada({ ...base, vendedores: NaN }))[0].atendimentosPorVendedorPorDia).toBeNull();
    });

    it('sem leads (sem conversão, sem ticket ou mês sem alvo): null', () => {
        expect(ritmoDoAno(entrada({ ...base, taxaConversaoPct: null, vendedores: 4 }))[0].atendimentosPorVendedorPorDia).toBeNull();
        expect(ritmoDoAno(entrada({ ...base, ticketMedio: null, vendedores: 4 }))[0].atendimentosPorVendedorPorDia).toBeNull();
        expect(ritmoDoAno(entrada({ ticketMedio: 100, taxaConversaoPct: 25, vendedores: 4 }))[0].atendimentosPorVendedorPorDia).toBeNull();
    });
});

describe('ritmoDoQueFalta', () => {
    it('alvo 132.000, realizado 80.000, 6 dias: 52.000 e 8.666,67 por dia', () => {
        const r = ritmoDoQueFalta(132000, 80000, 6);
        expect(r.falta).toBe(52000);
        expect(r.porDia).toBeCloseTo(8666.67, 2);
    });

    it('0 dias: porDia null', () => {
        expect(ritmoDoQueFalta(132000, 80000, 0)).toEqual({ falta: 52000, porDia: null });
    });

    it('realizado acima do alvo: falta 0', () => {
        expect(ritmoDoQueFalta(132000, 150000, 6)).toEqual({ falta: 0, porDia: 0 });
    });

    it('número quebrado não vira NaN', () => {
        expect(ritmoDoQueFalta(NaN, NaN, NaN)).toEqual({ falta: 0, porDia: null });
    });
});

describe('ritmoDoAno — vendas só da receita nova', () => {
    it('exemplo do plano: alvo 1.000.000, 600.000 de clientes atuais, ticket 10.000, 20 dias → 2 vendas por dia (antes 5)', () => {
        const dias = { ...todos(20) };
        const r = ritmoDoAno(entrada({ meta: { mar: 1000000 }, diasUteis: dias, ticketMedio: 10000, taxaConversaoPct: 20, fracaoNova: 0.4 }));
        const mar = r.find(x => x.mes === 'mar')!;
        expect(mar.porDia).toBe(50000);
        expect(mar.vendasPorDia).toBeCloseTo(2, 10); // 40 vendas no mês ÷ 20 dias
        expect(mar.leadsPorDia).toBeCloseTo(10, 10);
        // Sem saber a parte de clientes atuais, a conta de antes: toda a receita como venda nova.
        const antes = ritmoDoAno(entrada({ meta: { mar: 1000000 }, diasUteis: dias, ticketMedio: 10000, fracaoNova: null }));
        expect(antes.find(x => x.mes === 'mar')!.vendasPorDia).toBe(5);
    });

    it('a base já entrega a meta (fração 0): 0 vendas e 0 leads por dia, não "—"', () => {
        const r = ritmoDoAno(entrada({ meta: todos(21000), ticketMedio: 100, taxaConversaoPct: 25, vendedores: 2, fracaoNova: 0 }));
        expect(r[0]).toMatchObject({ porDia: 1000, vendasPorDia: 0, leadsPorDia: 0, atendimentosPorVendedorPorDia: 0, porVendedorPorDia: 500 });
    });
});

describe('fracaoDeReceitaNova', () => {
    it('meta 12.000.000 e 7.200.000 vindos da base atual: 40% é receita nova', () => {
        expect(fracaoDeReceitaNova({ meta: 12000000, receitaDaBaseAtual: 7200000, temHistorico: true })).toBeCloseTo(0.4, 10);
    });

    it('base acima da meta: 0', () => {
        expect(fracaoDeReceitaNova({ meta: 1000, receitaDaBaseAtual: 2000, temHistorico: true })).toBe(0);
    });

    it('sem receita do ano base ou sem meta: null (não sei quanto vem de clientes atuais)', () => {
        expect(fracaoDeReceitaNova({ meta: 12000000, receitaDaBaseAtual: 0, temHistorico: false })).toBeNull();
        expect(fracaoDeReceitaNova({ meta: 0, receitaDaBaseAtual: 7200000, temHistorico: true })).toBeNull();
    });
});

describe('equipePorMes', () => {
    it('5 pessoas hoje e 3 novas entrando em fevereiro: 5 em janeiro, 8 de fevereiro a dezembro', () => {
        const e = equipePorMes([{ id: 'a', department: 'TI', currentHeadcount: 5, newHires: 3, avgAnnualCost: 0, mesEntrada: 'fev' }] as any)!;
        expect(e.jan).toBe(5);
        expect(e.fev).toBe(8);
        expect(e.dez).toBe(8);
    });

    it('soma os setores; mês de entrada vazio (plano antigo) vale janeiro', () => {
        const e = equipePorMes([
            { id: 'a', department: 'TI', currentHeadcount: 2, newHires: 1, avgAnnualCost: 0, mesEntrada: null },
            { id: 'b', department: 'Comercial', currentHeadcount: 3, newHires: 2, avgAnnualCost: 0, mesEntrada: 'jul' },
        ] as any)!;
        expect(e.jan).toBe(6);
        expect(e.jul).toBe(8);
    });

    it('sem equipe (lista vazia, nula ou tudo zero): null, para a tela pedir a equipe', () => {
        expect(equipePorMes([])).toBeNull();
        expect(equipePorMes(undefined)).toBeNull();
        expect(equipePorMes([{ id: 'a', department: 'TI', currentHeadcount: 0, newHires: 0 }] as any)).toBeNull();
    });
});

describe('ritmoDoAno — por pessoa', () => {
    it('alvo 210.000, 21 dias, equipe de 7: 30.000 por pessoa no mês e 1.428,57 por pessoa por dia', () => {
        const r = ritmoDoAno(entrada({ meta: { jan: 210000 }, equipe: { ...todos(0), jan: 7 } }));
        expect(r[0].porPessoaNoMes).toBe(30000);
        expect(r[0].porPessoaPorDia).toBeCloseTo(1428.57, 2);
    });

    it('sem equipe ou mês sem alvo: null', () => {
        expect(ritmoDoAno(entrada({ meta: { jan: 210000 } }))[0]).toMatchObject({ porPessoaNoMes: null, porPessoaPorDia: null });
        expect(ritmoDoAno(entrada({ equipe: todos(7) }))[0]).toMatchObject({ porPessoaNoMes: null, porPessoaPorDia: null });
    });
});

describe('fechamentoNoRitmo', () => {
    it('realizado 60.000 em 10 dias úteis passados, mês de 21: fecha em 126.000', () => {
        expect(fechamentoNoRitmo(60000, 10, 21)).toBe(126000);
    });

    it('nenhum dia útil passado ou nada realizado: null', () => {
        expect(fechamentoNoRitmo(60000, 0, 21)).toBeNull();
        expect(fechamentoNoRitmo(0, 10, 21)).toBeNull();
    });
});

describe('alvoDoAnoEfetivo', () => {
    it('meta só em janeiro (1.000.000) e orçamento de 1.000.000 por mês: 12.000.000, a mesma soma da tabela', () => {
        expect(alvoDoAnoEfetivo({ jan: 1000000 }, todos(1000000))).toBe(12000000);
    });

    it('sem meta nenhuma: o orçamento; sem os dois: 0', () => {
        expect(alvoDoAnoEfetivo(undefined, todos(500))).toBe(6000);
        expect(alvoDoAnoEfetivo(undefined, undefined)).toBe(0);
    });

    it('com a base de 7.200.000, 40% do alvo é receita nova', () => {
        expect(fracaoDeReceitaNova({ meta: alvoDoAnoEfetivo({ jan: 1000000 }, todos(1000000)), receitaDaBaseAtual: 7200000, temHistorico: true })).toBeCloseTo(0.4, 10);
    });
});
