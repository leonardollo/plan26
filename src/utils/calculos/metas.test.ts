import { describe, expect, it } from 'vitest';
import { MONTHS, MonthlyData } from '../../types';
import { clientesAtivosNoFimDoAnoBase, compararMetasComFunil, conferirMetas, contaDasMetasComerciais, margemDasMetas } from './metas';

const todoMes = (v: number): MonthlyData => MONTHS.reduce((acc, m) => ({ ...acc, [m]: v }), {} as MonthlyData);

const metas = (o: { receita?: number; lucro?: number | null; clientes?: MonthlyData; ticket?: number | null } = {}) => ({
    inflacaoPrevista: null,
    financeiras: { metaReceita: todoMes((o.receita ?? 0) / 12), metaMargemEbitda: null, metaLucroLiquido: o.lucro ?? null },
    comerciais: { metaNumClientes: o.clientes ?? {}, metaTicketMedio: o.ticket ?? null, metaTaxaConversao: null },
    pessoas: { metaHeadcount: null, metaTurnover: null, metaInvestimentoTD: null, metaRoiTreinamento: null, metaAbsenteismo: null },
    objetivosEstrategicos: { objective1: '', objective2: '', objective3: '' },
});

describe('margemDasMetas', () => {
    const comDigitada = (m: ReturnType<typeof metas>, digitada: unknown) =>
        ({ ...m, financeiras: { ...m.financeiras, metaMargemEbitda: digitada } }) as any;

    it('receita 1.500.000 e lucro 225.000, digitada antiga 20: 15% calculada (a da tela de Metas)', () => {
        const g = comDigitada(metas({ receita: 1_500_000, lucro: 225_000 }), 20);
        expect(margemDasMetas(g)).toEqual({ pct: 15, origem: 'calculada' });
        expect(margemDasMetas(g).pct).toBe(conferirMetas(g, { receitaBrutaTotal: 0 }, null).margemPct);
    });

    it('sem meta de lucro ou sem meta de receita: a digitada, como informada', () => {
        expect(margemDasMetas(comDigitada(metas({ receita: 1_500_000 }), 20))).toEqual({ pct: 20, origem: 'informada' });
        expect(margemDasMetas(comDigitada(metas({ lucro: 225_000 }), '18'))).toEqual({ pct: 18, origem: 'informada' });
        expect(margemDasMetas(comDigitada(metas({ lucro: 225_000 }), '12.5'))).toEqual({ pct: 12.5, origem: 'informada' });
    });

    it('sem nada, ou digitada estragada: nenhuma, sem NaN', () => {
        for (const v of [null, undefined, '', 'abc', NaN, {}]) {
            expect(margemDasMetas(comDigitada(metas(), v))).toEqual({ pct: null, origem: 'nenhuma' });
        }
        expect(margemDasMetas(null)).toEqual({ pct: null, origem: 'nenhuma' });
    });

    it('digitada 0 (padrão do plano novo) ou negativa: nenhuma', () => {
        for (const v of [0, -5, '0', '-5']) {
            expect(margemDasMetas(comDigitada(metas(), v))).toEqual({ pct: null, origem: 'nenhuma' });
        }
    });

    it('digitada enorme: limitada a 1000, como a calculada', () => {
        expect(margemDasMetas(comDigitada(metas(), 1e300))).toEqual({ pct: 1000, origem: 'informada' });
    });
});

describe('conferirMetas', () => {
    it('1.000 ativos hoje + 12 novos por mês × ticket mensal de 1.100 = 14.229.600; contra a meta de 14.000.000 sobram 229.600', () => {
        const c = conferirMetas(metas({ receita: 14_000_000, clientes: todoMes(12), ticket: 1100 }), { receitaBrutaTotal: 0 }, 1000);
        expect(c.receitaPelasMetasComerciais).toBeCloseTo(14_229_600, 2);
        expect(c.diferenca).toBeCloseTo(-229_600, 2);
        expect(c.clientesAtivosBase).toBe(1000);
        expect(c.ticket).toBe(1100);
    });

    it('novos acumulam mês a mês: 10 em janeiro e 20 em dezembro', () => {
        const clientes = { ...todoMes(0), jan: 10, dez: 20 } as MonthlyData;
        const c = conferirMetas(metas({ receita: 100_000, clientes, ticket: 500 }), { receitaBrutaTotal: 0 }, 100);
        // (100 + 10) × 500 × 11 meses + (100 + 30) × 500 em dezembro
        expect(c.receitaPelasMetasComerciais).toBe(110 * 500 * 11 + 130 * 500);
    });

    it('sem clientes novos, a base de hoje ainda conta', () => {
        const c = conferirMetas(metas({ receita: 1_000, ticket: 100 }), { receitaBrutaTotal: 0 }, 10);
        expect(c.receitaPelasMetasComerciais).toBe(12_000);
    });

    it('sem ticket ou sem clientes ativos no ano base não há conferência', () => {
        expect(conferirMetas(metas({ receita: 1_000, clientes: todoMes(10) }), { receitaBrutaTotal: 0 }, 100).receitaPelasMetasComerciais).toBeNull();
        const semAtivos = conferirMetas(metas({ receita: 1_000, clientes: todoMes(10), ticket: 100 }), { receitaBrutaTotal: 0 }, null);
        expect(semAtivos.receitaPelasMetasComerciais).toBeNull();
        expect(semAtivos.diferenca).toBeNull();
        expect(semAtivos.clientesAtivosBase).toBeNull();
    });

    it('margem que a meta dá: lucro 150.000 sobre receita 1.500.000 = 10%', () => {
        const c = conferirMetas(metas({ receita: 1_500_000, lucro: 150_000 }), { receitaBrutaTotal: 1_000_000, lucroLiquido: 80_000 }, null);
        expect(c.margemPct).toBeCloseTo(10, 6);
        expect(c.margemBasePct).toBeCloseTo(8, 6);
    });

    it('sem lucro ou sem receita, a margem é null; ano base sem receita também', () => {
        expect(conferirMetas(metas({ receita: 1_500_000 }), { receitaBrutaTotal: 0 }, null).margemPct).toBeNull();
        expect(conferirMetas(metas({ lucro: 100 }), { receitaBrutaTotal: 0 }, null).margemPct).toBeNull();
        expect(conferirMetas(metas(), { receitaBrutaTotal: 0, lucroLiquido: 10 }, null).margemBasePct).toBeNull();
        expect(conferirMetas(metas(), { receitaBrutaTotal: 100 }, null).margemBasePct).toBeNull();
    });

    it('números absurdos não viram Infinity nem NaN', () => {
        const enorme = conferirMetas(metas({ receita: 12, lucro: 1e307, clientes: todoMes(1e307), ticket: 1e307 }),
            { receitaBrutaTotal: 1e-300, lucroLiquido: 1e307 }, 1e307);
        expect(enorme.margemPct).toBeNull();
        expect(enorme.margemBasePct).toBeNull();
        expect(enorme.receitaPelasMetasComerciais).toBeNull();
        expect(enorme.diferenca).toBeNull();
        const grande = conferirMetas(metas({ receita: 12, lucro: 1e200, clientes: todoMes(1), ticket: 1e200 }),
            { receitaBrutaTotal: 1, lucroLiquido: 1e200 }, 1);
        expect(grande.margemPct).toBe(1000);
        expect(grande.margemBasePct).toBe(1000);
        expect(Number.isFinite(grande.receitaPelasMetasComerciais)).toBe(true);
        expect(Number.isFinite(grande.diferenca)).toBe(true);
        const negativo = conferirMetas(metas({ receita: 12 }), { receitaBrutaTotal: 1, lucroLiquido: -1e200 }, null);
        expect(negativo.margemBasePct).toBe(-1000);
    });

    it('plano antigo com campos faltando não quebra', () => {
        const c = conferirMetas({} as any, {} as any, undefined as any);
        expect(c).toEqual({ receitaMeta: 0, receitaPelasMetasComerciais: null, diferenca: null, margemPct: null, margemBasePct: null, clientesAtivosBase: null, ticket: null });
    });
});

// Base 1.000.000; meta 1.600.000 → 600.000 de clientes novos. Canal: 1.000 leads, receita esperada 500.000;
// funil 50% × 40% × 50% = 10% → 100 vendas planejadas, ticket por venda 5.000. Descida: 600.000 ÷ 5.000 = 120 vendas.
const planoDoFunil = (o: { conversao?: number | null; clientes?: MonthlyData; ticket?: number | null; funil?: object } = {}) => ({
    planData: {
        financialSheet: { receitaBruta: { values2025: { jan: 1_000_000 } } },
        commercialPlanning: {
            demandPlanning: { channels: [{ id: 'c', name: 'Site', budget: 10_000, leads: 1000, expectedRevenue: 500_000 }], analysis: '' },
            salesFunnel: o.funil ?? { conversionRateLeadToMql: 50, conversionRateMqlToSql: 40, conversionRateSqlToSale: 50, activitiesPerRep: 4, workingDays: 250, avgTicket: null, rampUpTime: null },
        },
    } as any,
    goals2026: {
        inflacaoPrevista: null,
        financeiras: { metaReceita: { jan: 1_600_000 } as MonthlyData, metaMargemEbitda: null, metaLucroLiquido: null },
        comerciais: { metaNumClientes: o.clientes ?? todoMes(10), metaTicketMedio: o.ticket === undefined ? 900 : o.ticket, metaTaxaConversao: o.conversao === undefined ? 10 : o.conversao },
        pessoas: { metaHeadcount: null, metaTurnover: null, metaInvestimentoTD: null, metaRoiTreinamento: null, metaAbsenteismo: null },
        objetivosEstrategicos: { objective1: '', objective2: '', objective3: '' },
    } as any,
});
const linha = (p: ReturnType<typeof planoDoFunil>, campo: string) => compararMetasComFunil(p).find(l => l.campo === campo)!;

describe('contaDasMetasComerciais (a conta por extenso)', () => {
    it('mesmo número todo mês: 1.000 clientes de hoje + 12 novos por mês × ticket 1.100 = 14.229.600 no ano', () => {
        const c = conferirMetas(metas({ receita: 14_000_000, clientes: todoMes(12), ticket: 1100 }), { receitaBrutaTotal: 0 }, 1000);
        expect(contaDasMetasComerciais(c, metas({ clientes: todoMes(12) }))).toEqual({ ativos: 1000, novosPorMes: 12, emMedia: false, ticket: 1100, receitaNoAno: 14_229_600 });
    });

    it('meses diferentes: a média dos novos, marcada como média (10 em jan e 20 em dez = 2,5 por mês)', () => {
        const clientes = { ...todoMes(0), jan: 10, dez: 20 } as MonthlyData;
        const c = conferirMetas(metas({ receita: 100_000, clientes, ticket: 500 }), { receitaBrutaTotal: 0 }, 100);
        expect(contaDasMetasComerciais(c, metas({ clientes }))).toMatchObject({ novosPorMes: 2.5, emMedia: true });
    });

    it('sem ticket, sem ativos ou com dado estragado, não há conta', () => {
        const c = conferirMetas(metas({ receita: 1_000, clientes: todoMes(10) }), { receitaBrutaTotal: 0 }, 100);
        expect(contaDasMetasComerciais(c, metas({ clientes: todoMes(10) }))).toBeNull();
        const ok = conferirMetas(metas({ receita: 1_000, ticket: 100 }), { receitaBrutaTotal: 0 }, 10);
        expect(contaDasMetasComerciais(ok, { comerciais: { metaNumClientes: { jan: { toString: null } } } } as any)).toMatchObject({ novosPorMes: 0, emMedia: false });
    });
});

describe('dado estragado no banco (objeto sem toString usável)', () => {
    const estranho = { toString: null } as any;
    it('compararMetasComFunil e conferirMetas não lançam; o campo estragado vale vazio', () => {
        const g = { ...metas({ receita: 1_200_000, ticket: estranho, clientes: { ...todoMes(10), jan: estranho } }), comerciais: { metaNumClientes: { jan: estranho }, metaTicketMedio: estranho, metaTaxaConversao: estranho } };
        const plano = { goals2026: g, planData: { financialSheet: { receitaBruta: { values2025: { jan: estranho } } }, commercialPlanning: { salesFunnel: { conversionRateLeadToMql: estranho }, demandPlanning: { channels: [{ leads: estranho, expectedRevenue: estranho }] } } } } as any;
        expect(() => compararMetasComFunil(plano)).not.toThrow();
        expect(compararMetasComFunil(plano).find(l => l.campo === 'ticket')!.nasMetas).toBeNull();
        expect(() => conferirMetas(g as any, { receitaBrutaTotal: estranho }, 10)).not.toThrow();
    });
});

describe('compararMetasComFunil', () => {
    it('três linhas, na ordem: conversão, ticket, clientes novos', () => {
        expect(compararMetasComFunil(planoDoFunil()).map(l => l.campo)).toEqual(['conversao', 'ticket', 'clientesNovos']);
    });

    it('conversão: metas 10% e funil 50% × 40% × 50% = 10% → igual', () => {
        const l = linha(planoDoFunil(), 'conversao');
        expect(l.nasMetas).toBe(10);
        expect(l.noFunil).toBeCloseTo(10, 9);
        expect(l.situacao).toBe('igual');
    });

    it('conversão: metas 12% contra 10% → diferente; 10,04% → igual (folga de 0,5%)', () => {
        expect(linha(planoDoFunil({ conversao: 12 }), 'conversao').situacao).toBe('diferente');
        expect(linha(planoDoFunil({ conversao: 10.04 }), 'conversao').situacao).toBe('igual');
    });

    it('conversão: funil sem as três taxas → faltaNoFunil, sem NaN', () => {
        const l = linha(planoDoFunil({ funil: { conversionRateLeadToMql: 50, conversionRateMqlToSql: null, conversionRateSqlToSale: 50 } }), 'conversao');
        expect(l).toMatchObject({ nasMetas: 10, noFunil: null, situacao: 'faltaNoFunil' });
    });

    it('conversão: metas vazias → faltaNasMetas; os dois vazios → faltaNosDois', () => {
        expect(linha(planoDoFunil({ conversao: null }), 'conversao').situacao).toBe('faltaNasMetas');
        expect(linha(planoDoFunil({ conversao: null, funil: {} }), 'conversao')).toMatchObject({ nasMetas: null, noFunil: null, situacao: 'faltaNosDois' });
    });

    it('ticket: são medidas diferentes, mostra os dois sem classificar como igual ou diferente', () => {
        const l = linha(planoDoFunil(), 'ticket');
        expect(l.nasMetas).toBe(900);
        expect(l.noFunil).toBeCloseTo(5000, 6);
        expect(l.situacao).toBe('medidasDiferentes');
        expect(linha(planoDoFunil({ ticket: null }), 'ticket').situacao).toBe('faltaNasMetas');
    });

    it('clientes novos: 10 por mês (120 no ano) e a descida pede 120 vendas → igual; 200 vendas → diferente', () => {
        const l = linha(planoDoFunil(), 'clientesNovos');
        expect(l).toMatchObject({ nasMetas: 120, noFunil: 120, situacao: 'igual' });
        // Com a receita do canal em 300.000: ticket 3.000, a descida pede 600.000 ÷ 3.000 = 200 vendas.
        const p = planoDoFunil();
        p.planData.commercialPlanning.demandPlanning.channels[0].expectedRevenue = 300_000;
        expect(linha(p, 'clientesNovos')).toMatchObject({ nasMetas: 120, noFunil: 200, situacao: 'diferente' });
    });

    it('tudo vazio: cada linha pede preenchimento, sem NaN nem Infinity', () => {
        const linhas = compararMetasComFunil({});
        expect(linhas.map(l => l.situacao)).toEqual(['faltaNosDois', 'faltaNosDois', 'faltaNosDois']);
        for (const l of linhas) {
            expect(l.nasMetas).toBeNull();
            expect(l.noFunil).toBeNull();
        }
    });

    it('dado estragado do banco (texto, objeto) não lança e não vira número inventado', () => {
        const p = planoDoFunil({ conversao: '12' as any, ticket: { toString: null } as any, clientes: { jan: 'x', fev: Object.create(null) } as any });
        const linhas = compararMetasComFunil(p);
        expect(linhas.find(l => l.campo === 'conversao')!.nasMetas).toBe(12);
        expect(linhas.find(l => l.campo === 'ticket')!.nasMetas).toBeNull();
        expect(linhas.find(l => l.campo === 'clientesNovos')!.nasMetas).toBeNull();
    });
});

describe('clientesAtivosNoFimDoAnoBase', () => {
    it('é o último mês preenchido dos clientes ativos da Coleta', () => {
        const ativos = { jan: 900, fev: 950, mar: null, abr: 1000 } as any;
        expect(clientesAtivosNoFimDoAnoBase({ commercial: { clientes: { totalClientesAtivos: ativos } } } as any)).toBe(1000);
    });

    it('sem dado (ou só zeros e lixo) devolve null', () => {
        expect(clientesAtivosNoFimDoAnoBase(undefined)).toBeNull();
        expect(clientesAtivosNoFimDoAnoBase({ commercial: { clientes: { totalClientesAtivos: {} } } } as any)).toBeNull();
        expect(clientesAtivosNoFimDoAnoBase({ commercial: { clientes: { totalClientesAtivos: { jan: 0, fev: 'x' } } } } as any)).toBeNull();
    });
});
