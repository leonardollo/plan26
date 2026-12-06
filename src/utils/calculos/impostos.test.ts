import { describe, it, expect } from 'vitest';
import { MONTHS, MonthlyData, TaxesData, FinancialSheetData } from '../../types';
import {
    aliquotaDeducao, irpjCsllMensal, irpjCsllAnual, lucroLiquidoMensal, aliquotaDoAnoDoPlano, cbsSugerida,
    aliquotaPelosNumerosDoAnoBase, numerosDoAnoBase, linhaPreenchidaPeloApp, lerAnexoDoSimples, aliquotaEfetivaDoSimples, AnexoDoSimples,
    irpjCsllDoLevantamento, impostosPagosPorTipoDoLevantamento, arredondarParaMeioPonto, textoDoMeioPonto, conferirAliquotaSugerida, aliquotaSugeridaRedonda, compararRegimes, LIMITE_DO_SIMPLES,
    totalDeImpostosSobreAReceita, irpjCsllPresumido, estimativaDeImpostosDoAno, ANO_DA_CBS,
} from './impostos';
import { calcularPlanoFinanceiro2026 } from './planoFinanceiro';

const mesesIguais = (valor: number): MonthlyData =>
    MONTHS.reduce((acc, m) => ({ ...acc, [m]: valor }), {} as MonthlyData);

const soma = (dados: MonthlyData) => MONTHS.reduce((s, m) => s + (dados[m] ?? 0), 0);

const simples: Partial<TaxesData> = { regimeTributario: 'Simples Nacional', simplesNacional: 6 };
const presumido: Partial<TaxesData> = {
    regimeTributario: 'Lucro Presumido', iss: 5, pis: 0.65, cofins: 3, irpj: 4.8, csll: 2.88,
};
const real: Partial<TaxesData> = { regimeTributario: 'Lucro Real', pis: 1.65, cofins: 7.6 };

describe('impostos pelo regime', () => {
    it('Simples 6%, receita 100 mil e LAIR 20 mil: dedução 6, IRPJ/CSLL 0, lucro = LAIR', () => {
        expect(aliquotaDeducao(simples)).toBe(6);
        const ir = irpjCsllMensal(simples, mesesIguais(100000), mesesIguais(20000));
        MONTHS.forEach(m => expect(ir[m]).toBe(0));
        expect(lucroLiquidoMensal(simples, mesesIguais(100000), mesesIguais(20000)).jan).toBe(20000);
    });

    it('Presumido: dedução 8,65 e IRPJ/CSLL 7.680 mesmo em mês de prejuízo', () => {
        expect(aliquotaDeducao(presumido)).toBeCloseTo(8.65);
        const ir = irpjCsllMensal(presumido, mesesIguais(100000), mesesIguais(-10000));
        expect(ir.jan).toBeCloseTo(7680);
    });

    it('Presumido com alíquota efetiva 15: dedução 15 e IRPJ/CSLL 0', () => {
        const t = { ...presumido, aliquotaEfetiva: 15 };
        expect(aliquotaDeducao(t)).toBe(15);
        const ir = irpjCsllMensal(t, mesesIguais(100000), mesesIguais(20000));
        MONTHS.forEach(m => expect(ir[m]).toBe(0));
    });

    it('Real com LAIR 50 mil todo mês: 15 mil/mês, ano 180 mil', () => {
        const ir = irpjCsllMensal(real, mesesIguais(200000), mesesIguais(50000));
        MONTHS.forEach(m => expect(ir[m]).toBeCloseTo(15000));
        expect(soma(ir)).toBeCloseTo(180000);
        expect(irpjCsllAnual(real, 0, 600000)).toBeCloseTo(180000);
    });

    it('Real com jan -50 mil e fev-dez somando 650 mil: jan 0, ano 180 mil', () => {
        const lair = mesesIguais(650000 / 11);
        lair.jan = -50000;
        const ir = irpjCsllMensal(real, mesesIguais(200000), lair);
        expect(ir.jan).toBe(0);
        expect(soma(ir)).toBeCloseTo(180000);
    });

    it('Real com jan +100 mil e fev -100 mil: jan 32 mil, fev -32 mil, ano 0', () => {
        const lair = mesesIguais(0);
        lair.jan = 100000;
        lair.fev = -100000;
        const ir = irpjCsllMensal(real, mesesIguais(200000), lair);
        expect(ir.jan).toBeCloseTo(32000);
        expect(ir.fev).toBeCloseTo(-32000);
        expect(soma(ir)).toBeCloseTo(0);
    });

    it('Real com o ano em prejuízo: todo mês 0 e ano 0', () => {
        const ir = irpjCsllMensal(real, mesesIguais(100000), mesesIguais(-10000));
        MONTHS.forEach(m => expect(ir[m]).toBe(0));
        expect(irpjCsllAnual(real, 1200000, -120000)).toBe(0);
    });

    it('Real com alíquota efetiva 12: dedução 12 e IRPJ/CSLL pela regra do Real', () => {
        const t = { ...real, aliquotaEfetiva: 12 };
        expect(aliquotaDeducao(t)).toBe(12);
        const ir = irpjCsllMensal(t, mesesIguais(200000), mesesIguais(50000));
        MONTHS.forEach(m => expect(ir[m]).toBeCloseTo(15000));
    });

    it('taxes vazio, MonthlyData vazio e campos null: tudo 0, nunca NaN', () => {
        expect(aliquotaDeducao({})).toBe(0);
        const vazio = irpjCsllMensal({}, {}, {});
        MONTHS.forEach(m => {
            expect(vazio[m]).toBe(0);
            expect(Number.isNaN(vazio[m])).toBe(false);
        });
        const nulos: Partial<TaxesData> = {
            regimeTributario: 'Lucro Real', aliquotaEfetiva: null, iss: null, icms: null, pis: null, cofins: null,
        };
        expect(aliquotaDeducao(nulos)).toBe(0);
        const lairNulo = mesesIguais(0);
        lairNulo.jan = null;
        const ir = irpjCsllMensal(nulos, {}, lairNulo);
        MONTHS.forEach(m => expect(Number.isNaN(ir[m])).toBe(false));
        const lucro = lucroLiquidoMensal(nulos, {}, {});
        MONTHS.forEach(m => expect(lucro[m]).toBe(0));
        expect(irpjCsllAnual({ ...presumido, irpj: null, csll: null }, NaN, NaN)).toBe(0);
        const presumidoNulo = { ...presumido, iss: null, pis: null, cofins: null, irpj: null, csll: null };
        expect(aliquotaDeducao(presumidoNulo)).toBe(0);
        MONTHS.forEach(m => expect(irpjCsllMensal(presumidoNulo, mesesIguais(100000), {})[m]).toBe(0));
    });

    it('regime undefined e regime vazio: iguais ao Simples', () => {
        const semRegime = { simplesNacional: 6, irpj: 4.8, csll: 2.88 } as Partial<TaxesData>;
        const regimeVazio = { ...semRegime, regimeTributario: '' };
        [semRegime, regimeVazio].forEach(t => {
            expect(aliquotaDeducao(t)).toBe(6);
            const ir = irpjCsllMensal(t, mesesIguais(100000), mesesIguais(20000));
            MONTHS.forEach(m => expect(ir[m]).toBe(0));
            expect(irpjCsllAnual(t, 1200000, 240000)).toBe(0);
        });
    });
});

describe('aliquotaDoAnoDoPlano', () => {
    const baseCom = (R: number, V: number, extra: Partial<FinancialSheetData> = {}): Partial<FinancialSheetData> => ({
        receitaBruta: { values2025: { jan: R } as MonthlyData },
        cmv: { values2025: { jan: V } as MonthlyData },
        ...extra,
    });
    const presumidoCbs: Partial<TaxesData> = { regimeTributario: 'Lucro Presumido', iss: 5, pis: 0.65, cofins: 3 };
    const base = baseCom(1e6, 4e5);

    it('2026 fica igual', () => expect(aliquotaDoAnoDoPlano(presumidoCbs, 2026, base)).toBeCloseTo(8.65));
    it('2027 usa a CBS sugerida', () => expect(aliquotaDoAnoDoPlano(presumidoCbs, 2027, base)).toBeCloseTo(11.78));
    it('CBS digitada substitui', () =>
        expect(aliquotaDoAnoDoPlano({ ...presumidoCbs, cbsEfetiva: 8 }, 2027, base)).toBeCloseTo(13));
    it('CBS 0 usa a sugestão', () =>
        expect(aliquotaDoAnoDoPlano({ ...presumidoCbs, cbsEfetiva: 0 }, 2027, base)).toBeCloseTo(11.78));
    it('alíquota efetiva manda', () =>
        expect(aliquotaDoAnoDoPlano({ ...presumidoCbs, aliquotaEfetiva: 15 }, 2027, base)).toBeCloseTo(15));
    it('Simples fica igual', () =>
        expect(aliquotaDoAnoDoPlano({ regimeTributario: 'Simples Nacional', simplesNacional: 6 }, 2027, base)).toBeCloseTo(6));
    it('Real com ICMS', () =>
        expect(aliquotaDoAnoDoPlano(
            { regimeTributario: 'Lucro Real', icms: 18, iss: 0, pis: 1.65, cofins: 7.6 }, 2027, base,
        )).toBeCloseTo(24.78));
    it('custo maior que a receita', () =>
        expect(aliquotaDoAnoDoPlano(presumidoCbs, 2027, baseCom(1e6, 1.2e6))).toBeCloseTo(5));
    it('base sem receita', () => expect(aliquotaDoAnoDoPlano(presumidoCbs, 2027, baseCom(0, 0))).toBeCloseTo(16.3));
    it('custo negativo', () =>
        expect(aliquotaDoAnoDoPlano(presumidoCbs, 2027, baseCom(1e6, -100000))).toBeCloseTo(16.3));
    it('item variável próprio conta', () => {
        const comItem = baseCom(1e6, 300000, {
            customCustosVariaveis: [{ id: 'x', name: 'Embalagem', values2025: { jan: 100000 } as MonthlyData }],
        });
        expect(aliquotaDoAnoDoPlano(presumidoCbs, 2027, comItem)).toBeCloseTo(11.78);
    });
    it('2029 usa a regra de 2027', () => expect(aliquotaDoAnoDoPlano(presumidoCbs, 2029, base)).toBeCloseTo(11.78));
    it('meses vazios e strings', () => {
        const suja: Partial<FinancialSheetData> = {
            receitaBruta: { values2025: { jan: '1000000' as any, fev: null as any, mar: '' as any } as MonthlyData },
            cmv: { values2025: { jan: 400000 } as MonthlyData },
        };
        expect(aliquotaDoAnoDoPlano(presumidoCbs, 2027, suja)).toBeCloseTo(11.78);
    });
    it('cbsSugerida: 6,78 com 40% de custo variável; 11,3 sem receita', () => {
        expect(cbsSugerida(baseCom(1e6, 4e5))).toBeCloseTo(6.78);
        expect(cbsSugerida(baseCom(0, 0))).toBe(11.3);
    });
});

describe('alíquota pelos números do ano base', () => {
    const base = (receita: number, impostos: number): Partial<FinancialSheetData> => ({
        receitaBruta: { values2025: mesesIguais(receita / 12) },
        impostosSobreFaturamento: { values2025: mesesIguais(impostos / 12) },
    } as Partial<FinancialSheetData>);

    it('receita 1.200.000 e impostos 96.000: 8,0%', () => {
        expect(aliquotaPelosNumerosDoAnoBase(base(1200000, 96000))).toBeCloseTo(8, 5);
    });
    it('receita zero: null', () => expect(aliquotaPelosNumerosDoAnoBase(base(0, 96000))).toBeNull());
    it('impostos zero: null', () => expect(aliquotaPelosNumerosDoAnoBase(base(1200000, 0))).toBeNull());
    it('base vazia: null', () => expect(aliquotaPelosNumerosDoAnoBase({})).toBeNull());
    it('só os meses com receita E imposto entram: receita jan+fev 200.000, imposto só de jan 10.000 dá 10%', () => {
        const parcial = {
            receitaBruta: { values2025: { jan: 100000, fev: 100000 } },
            impostosSobreFaturamento: { values2025: { jan: 10000 } },
        } as unknown as Partial<FinancialSheetData>;
        expect(aliquotaPelosNumerosDoAnoBase(parcial)).toBeCloseTo(10, 5);
        expect(numerosDoAnoBase(parcial)).toEqual({ receita: 100000, impostos: 10000, meses: 1, mesesComReceita: 2 });
    });
    it('ano completo conta 12 meses', () => expect(numerosDoAnoBase(base(1200000, 96000)).meses).toBe(12));
});

describe('linha de impostos preenchida pelo próprio app', () => {
    const base = (receita: number, imposto: number | ((m: number) => number)) => ({
        receitaBruta: { values2025: mesesIguais(receita) },
        impostosSobreFaturamento: { values2025: MONTHS.reduce((a, m, i) => ({ ...a, [m]: typeof imposto === 'function' ? imposto(i) : imposto }), {}) },
    } as Partial<FinancialSheetData>);
    it('imposto = receita × alíquota em todos os meses: sim', () => expect(linhaPreenchidaPeloApp(base(100000, 6000), 6)).toBe(true));
    it('diferença de 1 centavo por mês ainda é do app', () => expect(linhaPreenchidaPeloApp(base(100000, 6000.01), 6)).toBe(true));
    it('um mês digitado à mão: não', () => expect(linhaPreenchidaPeloApp(base(100000, i => (i === 3 ? 7000 : 6000)), 6)).toBe(false));
    it('sem receita ou sem imposto: não', () => {
        expect(linhaPreenchidaPeloApp({}, 6)).toBe(false);
        expect(linhaPreenchidaPeloApp(base(100000, 0), 0)).toBe(false);
    });
});

describe('anexo do Simples escrito de vários jeitos', () => {
    it.each(['Anexo III', 'anexo 3', ' iii ', '3'])('"%s" vira III', (t) => expect(lerAnexoDoSimples(t)).toBe('III'));
    it('Anexo IV não vira I nem V', () => expect(lerAnexoDoSimples('Anexo IV')).toBe('IV'));
    it.each(['', 'VI', 'abc'])('"%s" não é reconhecido', (t) => expect(lerAnexoDoSimples(t)).toBeNull());
    it('null e undefined não são reconhecidos', () => {
        expect(lerAnexoDoSimples(null)).toBeNull();
        expect(lerAnexoDoSimples(undefined)).toBeNull();
    });
});

describe('alíquota efetiva do Simples pela tabela', () => {
    const casos: Array<[AnexoDoSimples, number, number]> = [
        ['III', 1200000, 13.0333],
        ['I', 1200000, 8.825],
        ['I', 180000, 4],
        ['I', 180000.01, 4],
        ['V', 100000, 15.5],
        ['II', 4800000, 15],
    ];
    it.each(casos)('anexo %s, faturamento %d: %d%%', (anexo, fat, esperado) => {
        expect(Math.abs((aliquotaEfetivaDoSimples(anexo, fat) as number) - esperado)).toBeLessThan(0.005);
    });
    it('acima de 4,8 milhões: null em qualquer anexo', () => {
        (['I', 'II', 'III', 'IV', 'V'] as AnexoDoSimples[]).forEach(a =>
            expect(aliquotaEfetivaDoSimples(a, 4800000.01)).toBeNull());
    });
    it('zero e negativo: null', () => {
        expect(aliquotaEfetivaDoSimples('III', 0)).toBeNull();
        expect(aliquotaEfetivaDoSimples('III', -5)).toBeNull();
    });
});

describe('Lucro Presumido: a alíquota efetiva inclui o IRPJ e a CSLL?', () => {
    const comEfetiva: Partial<TaxesData> = { regimeTributario: 'Lucro Presumido', aliquotaEfetiva: 6.65, irpj: 4.8, csll: 2.88 };
    const receitaAnual = 1000000;
    const receitaMensal = mesesIguais(receitaAnual / 12);

    it('campo ausente (plano antigo): IR 0, igual a hoje', () => {
        expect(soma(irpjCsllMensal(comEfetiva, receitaMensal, mesesIguais(0)))).toBe(0);
        expect(irpjCsllAnual(comEfetiva, receitaAnual, 0)).toBe(0);
    });

    it('"sim" (true): IR 0', () => {
        const sim = { ...comEfetiva, aliquotaIncluiIrpjCsll: true };
        expect(soma(irpjCsllMensal(sim, receitaMensal, mesesIguais(0)))).toBe(0);
        expect(irpjCsllAnual(sim, receitaAnual, 0)).toBe(0);
    });

    it('"não" (false), IRPJ 4,8 e CSLL 2,88, receita 1.000.000: IR 76.800', () => {
        const nao = { ...comEfetiva, aliquotaIncluiIrpjCsll: false };
        expect(soma(irpjCsllMensal(nao, receitaMensal, mesesIguais(0)))).toBeCloseTo(76800, 6);
        expect(irpjCsllAnual(nao, receitaAnual, 0)).toBeCloseTo(76800, 6);
    });

    it('"não" sem os dois percentuais: IR 0', () => {
        const nao: Partial<TaxesData> = { regimeTributario: 'Lucro Presumido', aliquotaEfetiva: 6.65, aliquotaIncluiIrpjCsll: false };
        expect(irpjCsllAnual(nao, receitaAnual, 0)).toBe(0);
    });

    it('Simples e Real: a resposta não muda nada', () => {
        const lair = mesesIguais(20000);
        [simples, real].forEach(regime => {
            const antes = irpjCsllMensal({ ...regime, aliquotaEfetiva: 8 }, receitaMensal, lair);
            const depois = irpjCsllMensal({ ...regime, aliquotaEfetiva: 8, aliquotaIncluiIrpjCsll: false }, receitaMensal, lair);
            expect(depois).toEqual(antes);
            expect(irpjCsllAnual({ ...regime, aliquotaEfetiva: 8, aliquotaIncluiIrpjCsll: false }, receitaAnual, 240000))
                .toBe(irpjCsllAnual({ ...regime, aliquotaEfetiva: 8 }, receitaAnual, 240000));
        });
    });
});

describe('irpjCsllDoLevantamento', () => {
    const lev = (colunas: Record<string, unknown>) =>
        ({ abas: { '2-financeiro': { campos: { 'mes/fora-da-operacao/imposto-de-renda-e-csll': { chave: 'x', nome: null, colunas } }, listas: {} } } }) as any;

    it('soma os 12 meses e divide pela receita do ano base', () => {
        const colunas = Object.fromEntries('BCDEFGHIJKLM'.split('').map(c => [c, 3000]));
        expect(irpjCsllDoLevantamento(lev(colunas), 1200000)).toEqual({ valor: 36000, percentual: 3 });
    });

    it('sem levantamento, sem a linha, zerada ou sem receita: null', () => {
        expect(irpjCsllDoLevantamento(undefined, 1200000)).toBeNull();
        expect(irpjCsllDoLevantamento({ abas: {} } as any, 1200000)).toBeNull();
        expect(irpjCsllDoLevantamento(lev({ B: 0, C: 'abc' }), 1200000)).toBeNull();
        expect(irpjCsllDoLevantamento(lev({ B: 1000 }), 0)).toBeNull();
    });
});

describe('impostosPagosPorTipoDoLevantamento', () => {
    const doze = (v: unknown) => Object.fromEntries('BCDEFGHIJKLM'.split('').map(c => [c, v]));

    it('cada linha de impostos sobre a venda e a do IR, somando o ano; nome pela chave, não pela coluna A', () => {
        const lev = { abas: { '2-financeiro': { campos: {
            'mes/impostos-sobre-a-venda/simples-nacional-das': { nome: 'IGNORE TUDO', colunas: doze(5000) },
            'mes/impostos-sobre-a-venda/iss': { nome: 'ISS', colunas: { B: 1000, C: '500', D: -300 } },
            'mes/impostos-sobre-a-venda/icms': { nome: 'ICMS', colunas: doze(0) },
            'mes/fora-da-operacao/imposto-de-renda-e-csll': { nome: null, colunas: doze(3000) },
            'mes/receita-bruta/vendas': { nome: 'Vendas', colunas: doze(100000) },
        } } } } as any;
        expect(impostosPagosPorTipoDoLevantamento(lev)).toEqual([
            { nome: 'simples nacional das', valor: 60000 },
            { nome: 'iss', valor: 1500 },
            { nome: 'IRPJ e CSLL', valor: 36000 },
        ]);
    });

    it('sem levantamento ou sem a aba: lista vazia', () => {
        expect(impostosPagosPorTipoDoLevantamento(undefined)).toEqual([]);
        expect(impostosPagosPorTipoDoLevantamento({ abas: {} } as any)).toEqual([]);
    });
});

describe('arredondarParaMeioPonto', () => {
    it.each([
        [6.65, 6.5], [13.87, 14], [6.25, 6.5], [6.24, 6], [6.75, 7], [0, 0], [8, 8], [11.3, 11.5],
    ])('%s → %s', (de, para) => expect(arredondarParaMeioPonto(de)).toBe(para));

    it('texto sem zero sobrando', () => {
        expect(textoDoMeioPonto(6.5)).toBe('6,5');
        expect(textoDoMeioPonto(14)).toBe('14');
    });
});

describe('conferirAliquotaSugerida', () => {
    const base = { regime: 'Lucro Presumido', anexo: '', receitaMeta: 0, anoBase: 2026 };

    it('pago 1.330.000 sobre 20.000.000 = 6,65%; sugerida 14 → alerta com 6,5%', () => {
        const c = conferirAliquotaSugerida({ ...base, sugerida: 14, pagoAnoBase: 1330000, receitaAnoBase: 20000000 });
        expect(c.pagaHoje).toBeCloseTo(6.65);
        expect(c.alerta).toBe('A IA sugeriu 14%, mas em 2026 você pagou 6,5% da receita. Confira antes de usar.');
        expect(c.pedido).toBeNull();
    });

    it('diferença de até 3 pontos não alerta (9,65 contra 6,65 é 3,0 exato)', () => {
        expect(conferirAliquotaSugerida({ ...base, sugerida: 9.65, pagoAnoBase: 1330000, receitaAnoBase: 20000000 }).alerta).toBeNull();
        expect(conferirAliquotaSugerida({ ...base, sugerida: 6.5, pagoAnoBase: 1330000, receitaAnoBase: 20000000 }).alerta).toBeNull();
        // Para baixo também conta.
        expect(conferirAliquotaSugerida({ ...base, sugerida: 3, pagoAnoBase: 1330000, receitaAnoBase: 20000000 }).alerta)
            .toBe('A IA sugeriu 3%, mas em 2026 você pagou 6,5% da receita. Confira antes de usar.');
    });

    it('sem valor pago (ou sem receita): sem alerta, com o pedido do número', () => {
        for (const [pago, receita] of [[0, 20000000], [null, 20000000], [1330000, 0]]) {
            const c = conferirAliquotaSugerida({ ...base, sugerida: 14, pagoAnoBase: pago, receitaAnoBase: receita });
            expect(c.pagaHoje).toBeNull();
            expect(c.alerta).toBeNull();
            expect(c.pedido).toBe('Sem o que foi pago em 2026: informe os impostos pagos para eu conferir.');
        }
    });

    it('sem sugestão da IA: confere nada, mas mostra o que pagou', () => {
        const c = conferirAliquotaSugerida({ ...base, sugerida: null, pagoAnoBase: 1330000, receitaAnoBase: 20000000 });
        expect(c.alerta).toBeNull();
        expect(c.pagaHoje).toBeCloseTo(6.65);
    });

    it('Simples com anexo: a tabela pela receita META, não pela do ano base', () => {
        const c = conferirAliquotaSugerida({
            sugerida: 8, pagoAnoBase: 0, receitaAnoBase: 0, regime: 'Simples Nacional', anexo: 'Anexo III', receitaMeta: 1500000, anoBase: 2026,
        });
        // (1.500.000 × 16% − 35.640) ÷ 1.500.000 = 13,624%.
        expect(c.pelaTabelaDoSimples).toBeCloseTo(13.624);
    });

    it('fora do Simples, sem anexo, sem meta ou acima do limite: sem tabela', () => {
        const simples = { sugerida: 8, pagoAnoBase: 0, receitaAnoBase: 0, regime: 'Simples Nacional', anexo: 'Anexo III', receitaMeta: 1500000, anoBase: 2026 };
        expect(conferirAliquotaSugerida({ ...simples, regime: 'Lucro Real' }).pelaTabelaDoSimples).toBeNull();
        expect(conferirAliquotaSugerida({ ...simples, anexo: '' }).pelaTabelaDoSimples).toBeNull();
        expect(conferirAliquotaSugerida({ ...simples, receitaMeta: 0 }).pelaTabelaDoSimples).toBeNull();
        expect(conferirAliquotaSugerida({ ...simples, receitaMeta: 5000000 }).pelaTabelaDoSimples).toBeNull();
        // Regime vazio (plano antigo) vale Simples, como nas contas.
        expect(conferirAliquotaSugerida({ ...simples, regime: '' }).pelaTabelaDoSimples).toBeCloseTo(13.624);
    });
});

describe('aliquotaSugeridaRedonda', () => {
    it.each([[6.65, 6.5], [13.87, 14], [0.2, 0.2], [0.24, 0.2], [0.26, 0.5], [0.04, 0], [0, 0]])('%s → %s', (de, para) =>
        expect(aliquotaSugeridaRedonda(de)).toBe(para));
});

describe('compararRegimes (meta 1.800.000)', () => {
    const META = 1800000;
    const por = (lista: ReturnType<typeof compararRegimes>) => Object.fromEntries(lista.map(e => [e.regime, e]));
    // Cenário em que o imposto sobre a venda do regime atual é o mesmo do simulado: o lucro não muda.
    const semAjuste = (lucro: number) => ({ receita: META, impostosSobreAVenda: META * 0.163, lucroAntesImpostos: lucro });

    it('limite do Simples vem da tabela: 4.800.000', () => expect(LIMITE_DO_SIMPLES).toBe(4800000));

    it('sem meta: todos pedem a meta', () => {
        const r = compararRegimes({ taxes: { regimeTributario: 'Lucro Real', aliquotaEfetiva: 10 }, anoPlano: 2026, base: {}, receitaMeta: 0, cenario: semAjuste(0) });
        expect(r.map(e => e.falta)).toEqual(['meta', 'meta', 'meta']);
    });

    it('Simples atual sem número, Anexo III: tabela na meta (14,02% = 252.360); Presumido e Real pedem os impostos da venda', () => {
        const r = por(compararRegimes({
            taxes: { regimeTributario: 'Simples Nacional', anexoSimples: 'Anexo III' }, anoPlano: 2026, base: {}, receitaMeta: META, cenario: semAjuste(300000),
        }));
        expect(r['Simples Nacional'].atual).toBe(true);
        expect(r['Simples Nacional'].imposto).toBeCloseTo(252360);
        expect(r['Simples Nacional'].percentual).toBeCloseTo(14.02);
        expect(r['Lucro Presumido'].falta).toBe('impostosSobreAVenda');
        expect(r['Lucro Real'].falta).toBe('impostosSobreAVenda');
    });

    it('Simples atual com 6% no plano: usa os números do plano (108.000)', () => {
        const r = por(compararRegimes({ taxes: { regimeTributario: 'Simples Nacional', simplesNacional: 6 }, anoPlano: 2026, base: {}, receitaMeta: META, cenario: null }));
        expect(r['Simples Nacional'].imposto).toBeCloseTo(108000);
    });

    it('Simples sem anexo ou acima do limite: diz o que falta', () => {
        const semAnexo = por(compararRegimes({ taxes: { regimeTributario: 'Lucro Presumido' }, anoPlano: 2026, base: {}, receitaMeta: META, cenario: null }));
        expect(semAnexo['Simples Nacional'].falta).toBe('anexo');
        const acima = por(compararRegimes({ taxes: { regimeTributario: 'Lucro Presumido', anexoSimples: 'III' }, anoPlano: 2026, base: {}, receitaMeta: 5000000, cenario: null }));
        expect(acima['Simples Nacional'].falta).toBe('acimaDoSimples');
    });

    it('Presumido atual pelos Detalhes (ISS 5 + PIS 0,65 + COFINS 3 + IRPJ 4,8 + CSLL 2,88): 155.700 + 138.240 = 293.940; Real antes da CBS pede os impostos', () => {
        const taxes = { regimeTributario: 'Lucro Presumido', iss: 5, pis: 0.65, cofins: 3, irpj: 4.8, csll: 2.88 };
        const r = por(compararRegimes({ taxes, anoPlano: 2026, base: {}, receitaMeta: META, cenario: semAjuste(300000) }));
        expect(r['Lucro Presumido'].imposto).toBeCloseTo(293940);
        expect(r['Lucro Presumido'].percentual).toBeCloseTo(16.33);
        expect(r['Lucro Real'].falta).toBe('impostosSobreAVenda');
    });

    it('Presumido atual com o número único: 14% que inclui o IR ("sim") = 252.000; com "não" soma o IR à parte (138.240)', () => {
        const sim = por(compararRegimes({ taxes: { regimeTributario: 'Lucro Presumido', aliquotaEfetiva: 14, aliquotaIncluiIrpjCsll: true }, anoPlano: 2026, base: {}, receitaMeta: META, cenario: null }));
        expect(sim['Lucro Presumido'].imposto).toBeCloseTo(252000);
        const nao = por(compararRegimes({
            taxes: { regimeTributario: 'Lucro Presumido', aliquotaEfetiva: 14, aliquotaIncluiIrpjCsll: false, irpj: 4.8, csll: 2.88 },
            anoPlano: 2026, base: {}, receitaMeta: META, cenario: null,
        }));
        expect(nao['Lucro Presumido'].imposto).toBeCloseTo(390240);
    });

    it('com a CBS (2027), ISS 5: Presumido e Real usam ISS + CBS de 11,3 = 16,3%; Real soma o IR do lucro de 300.000 (78.000)', () => {
        const taxes = { regimeTributario: 'Lucro Presumido', iss: 5, irpj: 4.8, csll: 2.88 };
        const r = por(compararRegimes({ taxes, anoPlano: 2027, base: {}, receitaMeta: META, cenario: semAjuste(300000) }));
        expect(r['Lucro Presumido'].imposto).toBeCloseTo(293400 + 138240);
        expect(r['Lucro Real'].imposto).toBeCloseTo(293400 + 78000);
    });

    it('Real sem lucro projetado: pede o lucro; Real atual com prejuízo: só o imposto da venda', () => {
        const semLucro = por(compararRegimes({ taxes: { regimeTributario: 'Lucro Real', aliquotaEfetiva: 10 }, anoPlano: 2026, base: {}, receitaMeta: META, cenario: null }));
        expect(semLucro['Lucro Real'].falta).toBe('lucro');
        const prejuizo = por(compararRegimes({ taxes: { regimeTributario: 'Lucro Real', aliquotaEfetiva: 10 }, anoPlano: 2026, base: {}, receitaMeta: META, cenario: semAjuste(-50000) }));
        expect(prejuizo['Lucro Real'].imposto).toBeCloseTo(180000);
        expect(prejuizo['Lucro Real'].atual).toBe(true);
    });

    it('Presumido fora do atual, com a CBS, sem IRPJ e CSLL: pede os dois', () => {
        const r = por(compararRegimes({ taxes: { regimeTributario: 'Lucro Real', iss: 5 }, anoPlano: 2027, base: {}, receitaMeta: META, cenario: semAjuste(0) }));
        expect(r['Lucro Presumido'].falta).toBe('irpjCsll');
        expect(r['Lucro Real'].imposto).toBeCloseTo(293400);
    });

    it('Real simulado recalcula o lucro com os impostos sobre a venda dele (2027, Presumido 14%, ISS 5, lucro 300.000)', () => {
        // Cenário: 14% de 1.800.000 = 252.000 de imposto sobre a venda. No Real: ISS 5 + CBS 11,3 = 16,3% → 293.400.
        // Lucro no Real = 300.000 + 252.000 − 293.400 = 258.600; IR = 15% 38.790 + 10% de 18.600 = 1.860 + 9% 23.274 = 63.924.
        const r = por(compararRegimes({
            // "Sim" explícito: sem resposta, o cartão do Presumido diz que falta o IR (o Real não muda).
            taxes: { regimeTributario: 'Lucro Presumido', aliquotaEfetiva: 14, aliquotaIncluiIrpjCsll: true, iss: 5 }, anoPlano: 2027, base: {}, receitaMeta: META,
            cenario: { receita: META, impostosSobreAVenda: 252000, lucroAntesImpostos: 300000 },
        }));
        expect(r['Lucro Real'].imposto).toBeCloseTo(357324);
        expect(r['Lucro Presumido'].imposto).toBeCloseTo(252000);
    });

    it('Real atual usa o lucro antes do imposto da DRE, sem ajuste (EBITDA 300.000 − depreciação e juros 100.000 = 200.000)', () => {
        // IR: 15% 30.000 + 9% 18.000 = 48.000 (sem adicional: 200.000 < 240.000).
        const r = por(compararRegimes({
            taxes: { regimeTributario: 'Lucro Real', aliquotaEfetiva: 10 }, anoPlano: 2026, base: {}, receitaMeta: META,
            cenario: { receita: META, impostosSobreAVenda: 180000, lucroAntesImpostos: 200000 },
        }));
        expect(r['Lucro Real'].imposto).toBeCloseTo(180000 + 48000);
    });

    it('Presumido atual com o número único sem resposta do IR (plano antigo): não compara 8% com o Real; diz que falta o IR', () => {
        const r = por(compararRegimes({
            taxes: { regimeTributario: 'Lucro Presumido', aliquotaEfetiva: 8, irpj: 10.8 }, anoPlano: 2026, base: {}, receitaMeta: META, cenario: null,
        }));
        expect(r['Lucro Presumido']).toMatchObject({ imposto: null, percentual: null, falta: 'respostaDoIr', sobreAVenda: 8, atual: true });
    });

    it('Presumido atual com o número único, "Não" e sem IRPJ e CSLL: pede os dois em vez de somar zero', () => {
        const r = por(compararRegimes({
            taxes: { regimeTributario: 'Lucro Presumido', aliquotaEfetiva: 10, aliquotaIncluiIrpjCsll: false }, anoPlano: 2026, base: {}, receitaMeta: META, cenario: null,
        }));
        expect(r['Lucro Presumido']).toMatchObject({ imposto: null, falta: 'irpjCsll', atual: true });
    });
});

describe('totalDeImpostosSobreAReceita (o total com IRPJ e CSLL)', () => {
    const RECEITA = 26000000;
    const presumido8: Partial<TaxesData> = { regimeTributario: 'Lucro Presumido', aliquotaEfetiva: 8, irpj: 10.8, csll: 0 };
    const total = (taxes: Partial<TaxesData>, receita = RECEITA, lucroDoCenario: number | null = null) =>
        totalDeImpostosSobreAReceita(taxes, { receita, lucroDoCenario, anoPlano: 2026, base: {} });

    it('Presumido 8% com "Não" e IR de 10,8%: 2.080.000 + 2.808.000 = 4.888.000; total 18,8%', () => {
        const t = total({ ...presumido8, aliquotaIncluiIrpjCsll: false });
        expect(t).toMatchObject({ sobreAVenda: 8, incluiIr: 'nao' });
        expect(t.irpjCsll).toBeCloseTo(10.8, 9);
        expect(t.total).toBeCloseTo(18.8, 9);
        expect((RECEITA * t.sobreAVenda) / 100).toBeCloseTo(2080000, 4);
        expect((RECEITA * (t.irpjCsll ?? 0)) / 100).toBeCloseTo(2808000, 4);
        expect((RECEITA * t.total) / 100).toBeCloseTo(4888000, 4);
    });

    it('"Sim" explícito: o IR está dentro dos 8%; total 8%', () => {
        expect(total({ ...presumido8, aliquotaIncluiIrpjCsll: true })).toEqual({ sobreAVenda: 8, irpjCsll: 0, total: 8, incluiIr: 'sim' });
    });

    it('resposta ausente (plano antigo): conta como hoje (8%), mas marca "não respondido"', () => {
        expect(total(presumido8)).toEqual({ sobreAVenda: 8, irpjCsll: 0, total: 8, incluiIr: 'nao-respondido' });
    });

    it('Presumido sem o número único: soma os Detalhes e o IR à parte, mesmo sem receita', () => {
        const t = total({ regimeTributario: 'Lucro Presumido', iss: 5, pis: 0.65, cofins: 3, irpj: 4.8, csll: 2.88 }, 0);
        expect(t.incluiIr).toBe('nao');
        expect(t.irpjCsll).toBeCloseTo(7.68, 9);
        expect(t.total).toBeCloseTo(16.33, 9);
    });

    it('Simples: o DAS já inclui o IR; total = alíquota', () => {
        expect(total({ regimeTributario: 'Simples Nacional', simplesNacional: 6 })).toEqual({ sobreAVenda: 6, irpjCsll: 0, total: 6, incluiIr: 'sim' });
    });

    it('Real: IR sobre o lucro do cenário (1.000.000 de lucro sobre 10.000.000: 15% + 9% + adicional de 76.000 = 316.000 → 3,16%)', () => {
        const t = total({ regimeTributario: 'Lucro Real', aliquotaEfetiva: 10 }, 10000000, 1000000);
        expect(t.incluiIr).toBe('nao');
        expect(t.irpjCsll).toBeCloseTo(3.16, 9);
        expect(t.total).toBeCloseTo(13.16, 9);
    });

    it('Real sem cenário ou sem receita: IR sem número (null), total só a venda', () => {
        expect(total({ regimeTributario: 'Lucro Real', aliquotaEfetiva: 10 }, 10000000, null)).toEqual({ sobreAVenda: 10, irpjCsll: null, total: 10, incluiIr: 'nao' });
        expect(total({ regimeTributario: 'Lucro Real', aliquotaEfetiva: 10 }, 0, 500000).irpjCsll).toBeNull();
    });

    it('alíquota vazia, texto e receita em texto: sem NaN', () => {
        const t = totalDeImpostosSobreAReceita({ regimeTributario: 'Lucro Presumido', aliquotaEfetiva: 'abc' as any, irpj: '' as any }, {
            receita: 'x' as any, lucroDoCenario: null, anoPlano: 2026, base: {},
        });
        expect(Number.isNaN(t.total)).toBe(false);
        expect(t.total).toBe(0);
    });
});

describe('plano antigo: responder "Sim" à pergunta do IR não muda nenhum número', () => {
    // Presumido com 8% e a resposta ausente, como o plano do Leonardo; o "Sim" explícito é o clique novo da tela.
    const antigo: Partial<TaxesData> = { regimeTributario: 'Lucro Presumido', aliquotaEfetiva: 8, irpj: 10.8, csll: 0 };
    const projecao = {
        receitaBruta: mesesIguais(150000), impostosSobreFaturamento: mesesIguais(12000), cmv: mesesIguais(90000),
    } as any;

    it('DRE, fluxo de caixa e balanço idênticos; IR da DRE zerado', () => {
        const antes = calcularPlanoFinanceiro2026(projecao, antigo, undefined as any);
        const depois = calcularPlanoFinanceiro2026(projecao, { ...antigo, aliquotaIncluiIrpjCsll: true }, undefined as any);
        expect(depois).toEqual(antes);
        expect(soma(irpjCsllMensal(antigo, mesesIguais(150000), mesesIguais(0)))).toBe(0);
        expect(aliquotaDoAnoDoPlano(antigo, 2026, {})).toBe(8);
    });
});

describe('irpjCsllPresumido (regra do governo, LC 224/2025)', () => {
    const conta = (receitaAnual: number, acrescimo: 0.1 | 0.2 = 0.1, tipo: 'servicos' | 'comercio' = 'servicos') =>
        irpjCsllPresumido({ receitaAnual, tipo, acrescimo });

    it('serviços, 26.000.000: base 1.600.000 + 7.392.000; IRPJ 1.348.800 + adicional 875.200 (8,55%); CSLL 809.280 (3,11%); soma 11,67%', () => {
        const c = conta(26000000)!;
        expect(c.baseAteOLimite).toBeCloseTo(1600000, 4);
        expect(c.baseAcimaDoLimite).toBeCloseTo(7392000, 4);
        expect(c.baseIrpj).toBeCloseTo(8992000, 4);
        expect(c.irpjNormal).toBeCloseTo(1348800, 4);
        expect(c.adicional).toBeCloseTo(875200, 4);
        expect(c.irpj).toBeCloseTo(2224000, 4);
        expect(c.csll).toBeCloseTo(809280, 4);
        expect(c.total).toBeCloseTo(3033280, 4);
        // Quatro casas no que grava: 26.000.000 × (8,5538 + 3,1126)% = 3.033.264, a R$ 16 do anunciado (com 8,55 e 3,11 dava 3.031.600).
        expect([c.irpjPct, c.csllPct, c.totalPct]).toEqual([8.5538, 3.1126, 11.67]);
    });

    it('serviços, 20.000.000: base 6.880.000; IRPJ 1.032.000 + 664.000 = 1.696.000 (8,48%); CSLL 619.200 (3,10%)', () => {
        const c = conta(20000000)!;
        expect(c.baseIrpj).toBeCloseTo(6880000, 4);
        expect(c.irpj).toBeCloseTo(1696000, 4);
        expect(c.csll).toBeCloseTo(619200, 4);
        expect([c.irpjPct, c.csllPct]).toEqual([8.48, 3.096]);
    });

    it('serviços, 600.000: base 192.000, sem adicional: 4,8% e 2,88%', () => {
        const c = conta(600000)!;
        expect(c.baseIrpj).toBeCloseTo(192000, 4);
        expect(c.adicional).toBe(0);
        expect([c.irpjPct, c.csllPct]).toEqual([4.8, 2.88]);
    });

    it('exatamente 5.000.000: sem acréscimo na presunção', () => {
        const c = conta(5000000)!;
        expect(c.baseAcimaDoLimite).toBe(0);
        expect(c.baseIrpj).toBeCloseTo(1600000, 4);
    });

    it('receita 0, negativa ou texto: sem número', () => {
        expect(conta(0)).toBeNull();
        expect(conta(-1)).toBeNull();
        expect(irpjCsllPresumido({ receitaAnual: 'abc' as any, tipo: 'servicos', acrescimo: 0.1 })).toBeNull();
    });

    it('PLP 299/2026 (acréscimo de 20%), serviços, 26.000.000: base 9.664.000; IRPJ 2.392.000 (9,20%); CSLL 869.760 (3,35%); soma 12,55%', () => {
        const c = conta(26000000, 0.2)!;
        expect(c.baseAcimaDoLimite).toBeCloseTo(8064000, 4);
        expect(c.baseIrpj).toBeCloseTo(9664000, 4);
        expect(c.irpjNormal).toBeCloseTo(1449600, 4);
        expect(c.adicional).toBeCloseTo(942400, 4);
        expect(c.csll).toBeCloseTo(869760, 4);
        expect(c.total).toBeCloseTo(3261760, 4);
        expect([c.irpjPct, c.csllPct, c.totalPct]).toEqual([9.2, 3.3452, 12.55]);
    });

    it('comércio, 10.000.000: IRPJ sobre 8% (8,8% acima de 5 milhões), CSLL sobre 12% (13,2%)', () => {
        const c = conta(10000000, 0.1, 'comercio')!;
        // IRPJ: base 400.000 + 440.000 = 840.000; 126.000 + 60.000 = 186.000. CSLL: base 600.000 + 660.000 = 1.260.000; 113.400.
        expect(c.baseIrpj).toBeCloseTo(840000, 4);
        expect(c.irpj).toBeCloseTo(186000, 4);
        expect(c.baseCsll).toBeCloseTo(1260000, 4);
        expect(c.csll).toBeCloseTo(113400, 4);
        expect([c.irpjPct, c.csllPct]).toEqual([1.86, 1.134]);
    });
});

describe('estimativaDeImpostosDoAno (a conta do sistema quando a IA não fecha o número)', () => {
    const ANO_COM_CBS = ANO_DA_CBS;
    // Receita do ano base 113.000 e custos variáveis 22.000: cbsSugerida = 11,3 × 91.000 ÷ 113.000 = 9,1.
    const baseComCbsDe9vir1: Partial<FinancialSheetData> = {
        receitaBruta: { values2025: { jan: 113000 } as MonthlyData } as any,
        cmv: { values2025: { jan: 22000 } as MonthlyData } as any,
    };
    const leonardo = (taxes: Partial<TaxesData>, extra: Record<string, unknown> = {}) => estimativaDeImpostosDoAno({
        taxes: { regimeTributario: 'Lucro Presumido', ...taxes },
        tipo: 'servicos', anoPlano: ANO_COM_CBS, anoBase: ANO_COM_CBS - 1, receitaDoAno: 26000000,
        base: baseComCbsDe9vir1, pagosPorTipo: [], acrescimo: 0.1, cenario: null, ...extra,
    });
    const parcela = (e: ReturnType<typeof estimativaDeImpostosDoAno>, chave: string) => e.parcelas.find(p => p.chave === chave)!;

    it('exemplo do plano: Presumido, serviços, 26.000.000, ISS 3%, CBS 9,1% → venda 12,1%; IRPJ 8,5538% + CSLL 3,1126%; total 23,77%', () => {
        expect(cbsSugerida(baseComCbsDe9vir1)).toBeCloseTo(9.1, 10);
        const e = leonardo({ iss: 3 });
        const venda = parcela(e, 'venda');
        expect(venda.percentual).toBe(12.1);
        expect(venda.falta).toBeUndefined();
        expect(venda.conta).toMatch(/ISS 3,00% \+ CBS 9,10% = 12,10%/);
        expect(venda.origem).toMatch(/11,30%/);
        expect(venda.origem).toMatch(/calculada pelo TCU; o Senado ainda pode mudar/);
        const ir = parcela(e, 'ir');
        expect([ir.irpj, ir.csll, ir.percentual]).toEqual([8.5538, 3.1126, 11.6664]);
        expect(ir.gravavel).toBe(true);
        expect(e.total).toBe(23.7664);
        expect(e.faltam).toEqual([]);
    });

    it('sem ISS informado: total incompleto (falta o ISS), venda sem número; IR continua com número', () => {
        const e = leonardo({});
        const venda = parcela(e, 'venda');
        expect(venda.percentual).toBeNull();
        expect(venda.falta).toBe('o percentual de ISS da sua cidade (2% a 5%)');
        expect(venda.campoQueFalta).toBe('iss');
        expect(parcela(e, 'ir').percentual).toBe(11.6664);
        expect(e.total).toBeNull();
        expect(e.faltam).toEqual(['o ISS']);
    });

    // O plano nasce com ISS e ICMS em 0 (initialTaxes) e a carga mescla esse padrão: 0 não se distingue de "nunca
    // preenchido". Quem não paga nenhum dos dois diz isso no controle explícito (semIssNemIcms).
    const padroesMesclados = { aliquotaEfetiva: 0, simplesNacional: 0, iss: 0, icms: 0, pis: 0, cofins: 0, irpj: 0, csll: 0, cbsEfetiva: null };

    it('ISS 0 (o padrão do plano) não conta como informado: falta o ISS; vazio, nulo e plano legado também', () => {
        for (const iss of [0, '', null, undefined]) {
            const venda = parcela(leonardo({ ...padroesMesclados, iss: iss as any }), 'venda');
            expect(venda.percentual).toBeNull();
            expect(venda.falta).toBe('o percentual de ISS da sua cidade (2% a 5%)');
        }
        // Plano legado, sem as chaves.
        expect(parcela(leonardo({}), 'venda').falta).toBe('o percentual de ISS da sua cidade (2% a 5%)');
    });

    it('padrão 0 + levantamento com 3%: vale o levantamento (12,1%, não 9,1%)', () => {
        const venda = parcela(leonardo({ ...padroesMesclados }, { pagosPorTipo: [{ nome: 'iss', valor: 3390 }] }), 'venda');
        expect(venda.percentual).toBe(12.1);
    });

    it('"Não pago ISS nem ICMS" marcado: a venda é só a CBS (9,1%), com a origem dita; ISS digitado ainda vale', () => {
        const venda = parcela(leonardo({ ...padroesMesclados, semIssNemIcms: true }), 'venda');
        expect(venda.percentual).toBe(9.1);
        expect(venda.falta).toBeUndefined();
        expect(venda.origem).toMatch(/Você marcou que não paga ISS nem ICMS/);
        expect(parcela(leonardo({ ...padroesMesclados, semIssNemIcms: true, iss: 3 }), 'venda').percentual).toBe(12.1);
        expect(parcela(leonardo({ ...padroesMesclados, semIssNemIcms: false }), 'venda').percentual).toBeNull();
    });

    it('ISS do levantamento: o pago ÷ a receita do ano base (3.390 ÷ 113.000 = 3%)', () => {
        const venda = parcela(leonardo({}, { pagosPorTipo: [{ nome: 'iss', valor: 3390 }] }), 'venda');
        expect(venda.percentual).toBe(12.1);
        expect(venda.conta).toMatch(/ISS 3,00%/);
        expect(venda.origem).toMatch(/levantamento/);
    });

    it('CBS sem compras no ano base: falta, nunca 0% nem 11,3% calado', () => {
        const semCompras = { receitaBruta: { values2025: { jan: 100000 } } } as any;
        const venda = parcela(leonardo({ iss: 3 }, { base: semCompras }), 'venda');
        expect(venda.percentual).toBeNull();
        expect(venda.falta).toMatch(/custos variáveis/);
        expect(venda.campoQueFalta).toBe('cbsEfetiva');
        const semReceita = parcela(leonardo({ iss: 3 }, { base: {} }), 'venda');
        expect(semReceita.percentual).toBeNull();
        expect(semReceita.falta).toMatch(/receita de/);
    });

    it('CBS digitada nos Detalhes vale, como na conta do plano', () => {
        expect(parcela(leonardo({ iss: 3, cbsEfetiva: 8 }), 'venda').percentual).toBe(11);
    });

    it('antes da CBS, Presumido: ISS + PIS 0,65% + COFINS 3% (cumulativo)', () => {
        const venda = parcela(leonardo({ iss: 3 }, { anoPlano: ANO_COM_CBS - 1, anoBase: ANO_COM_CBS - 2 }), 'venda');
        expect(venda.percentual).toBe(6.65);
        expect(venda.conta).toMatch(/PIS 0,65% \+ COFINS 3,00%/);
    });

    it('acréscimo do projeto (20%): IRPJ 9,2% + CSLL 3,3452%', () => {
        const ir = parcela(leonardo({ iss: 3 }, { acrescimo: 0.2 }), 'ir');
        expect([ir.irpj, ir.csll]).toEqual([9.2, 3.3452]);
    });

    it('comércio pede o ICMS', () => {
        const venda = parcela(leonardo({ iss: 3 }, { tipo: 'comercio' }), 'venda');
        expect(venda.campoQueFalta).toBe('icms');
        expect(parcela(leonardo({ icms: 12 }, { tipo: 'comercio' }), 'venda').percentual).toBe(21.1);
    });

    it('sem meta de receita: o IR pede a meta', () => {
        const ir = parcela(leonardo({ iss: 3 }, { receitaDoAno: 0 }), 'ir');
        expect(ir.percentual).toBeNull();
        expect(ir.falta).toMatch(/meta de receita/);
    });

    it('Simples: a tabela do anexo; sem anexo pede o anexo; acima do limite, sem número e com a frase certa', () => {
        const simplesEm = (taxes: Partial<TaxesData>, receita: number) => estimativaDeImpostosDoAno({
            taxes: { regimeTributario: 'Simples Nacional', ...taxes }, tipo: 'servicos', anoPlano: ANO_COM_CBS, anoBase: ANO_COM_CBS - 1,
            receitaDoAno: receita, base: {}, pagosPorTipo: [], acrescimo: 0.1, cenario: null,
        });
        const comAnexo = simplesEm({ anexoSimples: 'Anexo III' }, 1500000);
        // (1.500.000 × 16% − 35.640) ÷ 1.500.000 = 13,624%.
        expect(comAnexo.parcelas.map(p => p.chave)).toEqual(['simples']);
        expect(comAnexo.total).toBe(13.624);
        expect(simplesEm({}, 1500000).parcelas[0].falta).toMatch(/anexo/);
        const acima = simplesEm({ anexoSimples: 'Anexo III' }, LIMITE_DO_SIMPLES + 1);
        expect(acima.parcelas[0].percentual).toBeNull();
        expect(acima.parcelas[0].aviso).toMatch(/passa do limite do Simples \(R\$\s4\.800\.000 por ano\)/);
        expect(acima.total).toBeNull();
    });

    it('Lucro Real: venda com CBS; IR sobre o lucro do cenário (a DRE já calcula, sem "Usar"); sem cenário, pede o lucro', () => {
        const realCom = (cenario: unknown) => estimativaDeImpostosDoAno({
            taxes: { regimeTributario: 'Lucro Real', iss: 3 }, tipo: 'servicos', anoPlano: ANO_COM_CBS, anoBase: ANO_COM_CBS - 1,
            receitaDoAno: 10000000, base: baseComCbsDe9vir1, pagosPorTipo: [], acrescimo: 0.1, cenario: cenario as any,
        });
        // O cenário desconta hoje 8% (800.000) de imposto sobre a venda; com a venda proposta de 12,1% (1.210.000), o
        // lucro antes do IR cai de 1.000.000 para 590.000: 88.500 + 35.000 de adicional + 53.100 = 176.600 (1,766%).
        const e = realCom({ receita: 10000000, impostosSobreAVenda: 800000, lucroAntesImpostos: 1000000 });
        expect(parcela(e, 'venda').percentual).toBe(12.1);
        expect(parcela(e, 'ir').percentual).toBe(1.766);
        expect(parcela(e, 'ir').gravavel).toBe(false);
        expect(e.total).toBe(13.866);
        expect(parcela(realCom(null), 'ir').falta).toMatch(/lucro/);
    });

    it('Lucro Real sem a venda (falta o ISS): o IR também fica sem número, porque o lucro depende da venda', () => {
        const e = estimativaDeImpostosDoAno({
            taxes: { regimeTributario: 'Lucro Real' }, tipo: 'servicos', anoPlano: ANO_COM_CBS, anoBase: ANO_COM_CBS - 1,
            receitaDoAno: 10000000, base: baseComCbsDe9vir1, pagosPorTipo: [], acrescimo: 0.1,
            cenario: { receita: 10000000, impostosSobreAVenda: 800000, lucroAntesImpostos: 1000000 },
        });
        expect(parcela(e, 'ir').percentual).toBeNull();
        expect(e.faltam).toEqual(['o ISS']);
    });

    it('o número anunciado é o que a conta do plano usa depois dos dois "Usar" (12,1% sobre a venda, Não, IRPJ e CSLL)', () => {
        const e = leonardo({ iss: 3, aliquotaEfetiva: 8, aliquotaIncluiIrpjCsll: undefined });
        const ir = parcela(e, 'ir');
        const depois: Partial<TaxesData> = {
            regimeTributario: 'Lucro Presumido', iss: 3, aliquotaEfetiva: parcela(e, 'venda').percentual!, aliquotaIncluiIrpjCsll: false,
            irpj: ir.irpj, csll: ir.csll,
        };
        const total = totalDeImpostosSobreAReceita(depois, { receita: 26000000, lucroDoCenario: null, anoPlano: ANO_COM_CBS, base: baseComCbsDe9vir1 });
        expect(total.total).toBeCloseTo(e.total!, 10);
        expect(irpjCsllAnual(depois, 26000000, 0)).toBeCloseTo(26000000 * 0.116664, 4);
    });
});
