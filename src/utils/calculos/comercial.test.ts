import { describe, expect, it } from 'vitest';
import { divergeMaisDe5Pct, driversDoFunilEDemanda, faltaDosVendedores, paraGravar, receitaDoMesAMes, receitaDosClientesDeHojeProposta, vendedoresPelaConta } from './comercial';
import { ponteDaMeta } from './orcamentoPelaMeta';
import { MONTHS, MonthlyData } from '../../types';

describe('paraGravar: o número vai com ponto decimal, que o parseFloat da gravação entende', () => {
    it.each([
        [0.75, 2, '0.75'],
        [1234.56, 2, '1234.56'],
        [2.5, 2, '2.5'],
        [100, 0, '100'],
    ])('%s com %s casas → "%s" (e volta ao mesmo número)', (n, casas, texto) => {
        expect(paraGravar(n, casas)).toBe(texto);
        expect(parseFloat(paraGravar(n, casas))).toBe(n);
    });
});

describe('driversDoFunilEDemanda: sem dado não inventa número', () => {
    const base = { leadsDoAno: 1200, taxas: [50, 30, 5] as unknown[], conversaoDoAnoBase: null, ticketDoFunil: 1234.56, ticketDoAnoBase: 900, receitaDoAnoBase: 1080000 };

    it('com tudo: leads ÷ 12, conversão das três taxas (0,75%), ticket do funil, clientes ativos do ano base', () => {
        const d = driversDoFunilEDemanda(base);
        expect(d.leadsQualificados).toBe(100);
        expect(d.taxaConversao).toBeCloseTo(0.75, 10);
        expect(d.ticketMedio).toBe(1234.56);
        // 1.080.000 ÷ 12 ÷ 900 = 100 clientes ativos por mês.
        expect(d.clientesRecorrentes).toBe(100);
        expect(d.faltas).toEqual([]);
    });

    it('sem taxas no funil e sem conversão medida no ano base: a conversão fica sem número (antes virava 1%)', () => {
        const d = driversDoFunilEDemanda({ ...base, taxas: [0, 30, 5] });
        expect(d.taxaConversao).toBeNull();
        expect(d.faltas.join(' ')).toMatch(/taxas de conversão do funil/);
    });

    it('sem taxas no funil, com conversão medida no ano base: usa a do ano base', () => {
        expect(driversDoFunilEDemanda({ ...base, taxas: [], conversaoDoAnoBase: 2.5 }).taxaConversao).toBe(2.5);
    });

    it('sem ticket do ano base: clientes recorrentes ficam sem número (antes dividia por 1)', () => {
        const d = driversDoFunilEDemanda({ ...base, ticketDoAnoBase: 0 });
        expect(d.clientesRecorrentes).toBeNull();
        // O ticket do funil continua valendo.
        expect(d.ticketMedio).toBe(1234.56);
    });

    it('sem ticket nenhum e sem leads: tudo sem número, e a lista diz o que falta', () => {
        const d = driversDoFunilEDemanda({ leadsDoAno: 0, taxas: [], conversaoDoAnoBase: null, ticketDoFunil: null, ticketDoAnoBase: null, receitaDoAnoBase: null });
        expect(d).toMatchObject({ leadsQualificados: null, taxaConversao: null, ticketMedio: null, clientesRecorrentes: null });
        expect(d.faltas).toHaveLength(4);
    });

    it('texto, NaN ou negativo gravados: tratados como sem dado, nunca NaN', () => {
        const d = driversDoFunilEDemanda({ leadsDoAno: NaN, taxas: ['abc', 30, 5], conversaoDoAnoBase: NaN, ticketDoFunil: -5, ticketDoAnoBase: NaN, receitaDoAnoBase: 100 });
        expect([d.leadsQualificados, d.taxaConversao, d.ticketMedio, d.clientesRecorrentes]).toEqual([null, null, null, null]);
    });
});

describe('divergeMaisDe5Pct: o aviso "qual vale?" de Metas contra o Comercial', () => {
    it.each([
        [2, 0.75, true],
        [0.78, 0.75, false],
        [0.79, 0.75, true],
        [25, 10, true],
        [10.4, 10, false],
        [null, 10, false],
        [0, 10, false],
        ['abc', 10, false],
        [5, 0, false],
    ])('aqui %s, no Comercial %s → %s', (aqui, la, esperado) => {
        expect(divergeMaisDe5Pct(aqui, la)).toBe(esperado);
    });
});

describe('driversDoFunilEDemanda: diz de onde veio cada número', () => {
    it('Funil e Demanda preenchidos: origem funil e demanda', () => {
        const d = driversDoFunilEDemanda({ leadsDoAno: 1200, taxas: [50, 30, 5], conversaoDoAnoBase: 2, ticketDoFunil: 1000, ticketDoAnoBase: 900, receitaDoAnoBase: 0 });
        expect([d.origemConversao, d.origemTicket]).toEqual(['funil', 'demanda']);
    });
    it('Funil sem taxas e Demanda sem receita, ano base preenchido: os dois vieram do ano base', () => {
        const d = driversDoFunilEDemanda({ leadsDoAno: 0, taxas: [0, 0, 0], conversaoDoAnoBase: 2, ticketDoFunil: 0, ticketDoAnoBase: 900, receitaDoAnoBase: 0 });
        expect(d).toMatchObject({ taxaConversao: 2, origemConversao: 'anoBase', ticketMedio: 900, origemTicket: 'anoBase' });
    });
    it('sem nada: origem null', () => {
        const d = driversDoFunilEDemanda({ leadsDoAno: 0, taxas: [], conversaoDoAnoBase: null, ticketDoFunil: null, ticketDoAnoBase: null, receitaDoAnoBase: null });
        expect([d.origemConversao, d.origemTicket]).toEqual([null, null]);
    });
});

describe('vendedoresPelaConta: cada lead é uma prospecção e cada SQL é um atendimento', () => {
    const base = { leadsDoAno: 10000, sqlsDoAno: 2000, atividadesPorDia: 20, diasUteis: 252, vendedoresHoje: 2, rampaMeses: 0 };

    it('10.000 leads + 2.000 SQL = 12.000 atividades ÷ (20 × 252 = 5.040) = 2,38 → 3 vendedores, contratar 1', () => {
        const c = vendedoresPelaConta(base)!;
        expect(c.atividadesNoAno).toBe(12000);
        expect(c.vendedores).toBe(3);
        expect(c.contratar).toBe(1);
    });

    it('taxa do funil em branco ou zerada (nenhum SQL): falta a conversão, sem número', () => {
        // Plano novo nasce com as taxas em 0: zero não distingue "digitado" de "nunca preenchido".
        for (const sqlsDoAno of [null, undefined, '', NaN, 0]) {
            expect(vendedoresPelaConta({ ...base, sqlsDoAno })).toBeNull();
            expect(faltaDosVendedores({ ...base, sqlsDoAno })).toBe('a conversão do funil (leads → atendimentos)');
        }
    });

    it.each([
        ['sem leads', { leadsDoAno: null }],
        ['leads vazios', { leadsDoAno: '' }],
        ['leads zero', { leadsDoAno: 0 }],
        ['sem atividades por dia', { atividadesPorDia: null }],
        ['atividades vazias', { atividadesPorDia: '' }],
        ['zero atividades digitadas', { atividadesPorDia: 0 }],
        ['0 dias úteis', { diasUteis: 0 }],
        ['dias vazios', { diasUteis: undefined }],
    ])('%s: falta informar (null), nunca 0', (_, troca) => {
        expect(vendedoresPelaConta({ ...base, ...troca })).toBeNull();
        expect(faltaDosVendedores({ ...base, ...troca })).toBe('os leads dos canais, as atividades por dia de um vendedor e os dias úteis');
    });

    it('rampa: o novo rende menos no ano (6 meses → 75%), então pede mais gente', () => {
        // 12.000 − 2 × 5.040 = 1.920 a cobrir; um novo faz 5.040 × 0,75 = 3.780 → 0,51 → 3 no total.
        // Com 1 hoje: 12.000 − 5.040 = 6.960 ÷ 3.780 = 1,84 → 1 + 2 = 3; sem rampa seriam 1 + 1,38 → 3. Com 0 hoje: 12.000 ÷ 3.780 = 3,17 → 4.
        expect(vendedoresPelaConta({ ...base, rampaMeses: 6 })!.vendedores).toBe(3);
        expect(vendedoresPelaConta({ ...base, rampaMeses: 6, vendedoresHoje: 0 })!.vendedores).toBe(4);
        expect(vendedoresPelaConta({ ...base, rampaMeses: 0, vendedoresHoje: 0 })!.vendedores).toBe(3);
    });

    it('time maior que o necessário: a conta pede o que precisa e não contrata ninguém', () => {
        const c = vendedoresPelaConta({ ...base, vendedoresHoje: 5 })!;
        expect(c.vendedores).toBe(3);
        expect(c.contratar).toBe(0);
    });

    it('vendedores de hoje em branco contam como zero', () => {
        expect(vendedoresPelaConta({ ...base, vendedoresHoje: null })!.contratar).toBe(3);
    });
});

const todoMes = (v: number): MonthlyData => MONTHS.reduce((acc, m) => ({ ...acc, [m]: v }), {} as MonthlyData);

describe('receitaDoMesAMes — a receita da aba Mês a mês', () => {
    it('plano antigo (sem receita dos clientes de hoje): a conta de sempre, (recorrentes + novos) × ticket', () => {
        const { meses, totais } = receitaDoMesAMes({
            leadsQualificados: todoMes(100), taxaConversao: todoMes(10), clientesRecorrentes: todoMes(50), ticketMedio: todoMes(1000),
        });
        expect(meses[0]).toMatchObject({ novosClientes: 10, totalClientes: 60, receitaTotal: 60000, pelaReceita: false });
        expect(totais.receitaTotal).toBe(720000);
        expect(totais.ticketMedio).toBe(1000);
        expect(totais.pelaReceita).toBe(false);
    });

    it('conta nova: receita dos clientes de hoje + clientes novos × ticket; os recorrentes não entram', () => {
        const { meses, totais } = receitaDoMesAMes({
            leadsQualificados: todoMes(100), taxaConversao: todoMes(10), clientesRecorrentes: todoMes(50), ticketMedio: todoMes(1000),
            receitaDaBase: todoMes(200000),
        });
        expect(meses[0]).toMatchObject({ receitaDosClientesDeHoje: 200000, receitaDeNovos: 10000, receitaTotal: 210000, pelaReceita: true });
        expect(totais.receitaTotal).toBe(2520000);
        expect(totais.receitaDaBase).toBe(2400000);
        // O ticket médio é o do cliente novo, não receita ÷ clientes.
        expect(totais.ticketMedio).toBe(1000);
    });

    it('mês a mês: só o mês com a receita informada usa a conta nova; R$ 0 informado vale; vazio, texto e negativo não', () => {
        const { meses } = receitaDoMesAMes({
            leadsQualificados: todoMes(100), taxaConversao: todoMes(10), clientesRecorrentes: todoMes(50), ticketMedio: todoMes(1000),
            receitaDaBase: { jan: 0, fev: null, mar: -5, abr: 'x' as any, mai: 300 },
        });
        expect(meses[0]).toMatchObject({ receitaTotal: 10000, pelaReceita: true });
        expect(meses[1]).toMatchObject({ receitaTotal: 60000, pelaReceita: false });
        expect(meses[2].pelaReceita).toBe(false);
        expect(meses[3].pelaReceita).toBe(false);
        expect(meses[4]).toMatchObject({ receitaTotal: 10300, pelaReceita: true });
    });

    it('plano vazio ou estragado: tudo zero, sem NaN', () => {
        for (const d of [undefined, null, {}, { leadsQualificados: 'x' } as any]) {
            const { meses, totais } = receitaDoMesAMes(d);
            expect(meses).toHaveLength(12);
            expect(totais.receitaTotal).toBe(0);
            expect(Number.isNaN(totais.ticketMedio)).toBe(false);
        }
    });
});

describe('receitaDosClientesDeHojeProposta — a ponte da meta sem os clientes novos', () => {
    // O plano do dono: base 20 milhões, mercado 8%, preço 7%, canais 15 milhões, retenção 72,7%, produtividade 1,9%.
    const ponte = ponteDaMeta({
        receitaBase: 20000000, meta: 26000000, crescimentoMercadoPct: 8, reajusteMedioPct: 7,
        receitaDeClientesNovos: 15000000, origemClientesNovos: 'canais',
        clientesPerdidosNoAno: 136, mediaDeClientesAtivos: 499, ganhoDeProdutividadePct: 1.9,
    });

    it('soma 17.929.098,20: os 32.929.098,20 da ponte menos os 15 milhões de clientes novos', () => {
        expect(ponte.entregue).toBeCloseTo(32929098.2, 1);
        const porMes = receitaDosClientesDeHojeProposta(ponte, todoMes(20000000 / 12))!;
        const total = MONTHS.reduce((s, m) => s + porMes[m]!, 0);
        expect(total).toBeCloseTo(17929098.2, 1);
        // Em centavos inteiros, como é gravado.
        MONTHS.forEach(m => expect(Number(porMes[m]!.toFixed(2))).toBe(porMes[m]));
    });

    it('segue o desenho do ano base: mês com o dobro de receita recebe o dobro', () => {
        const porMes = receitaDosClientesDeHojeProposta(ponte, { ...todoMes(1000000), dez: 2000000 })!;
        expect(porMes.dez! / porMes.jan!).toBeCloseTo(2, 4);
    });

    it('sem ano base: não propõe nada', () => {
        const semBase = ponteDaMeta({ receitaBase: 0, meta: 100, crescimentoMercadoPct: null, reajusteMedioPct: null, receitaDeClientesNovos: 50, clientesPerdidosNoAno: null, mediaDeClientesAtivos: null, ganhoDeProdutividadePct: null });
        expect(receitaDosClientesDeHojeProposta(semBase, todoMes(0))).toBeNull();
    });

    it('com ano base e a conta dando zero (perdeu todos os clientes): propõe R$ 0 nos 12 meses, para a reimportação não deixar receita velha', () => {
        const tudoPerdido = ponteDaMeta({ receitaBase: 100, meta: 100, crescimentoMercadoPct: null, reajusteMedioPct: null, receitaDeClientesNovos: 50, clientesPerdidosNoAno: 10, mediaDeClientesAtivos: 10, ganhoDeProdutividadePct: null });
        expect(receitaDosClientesDeHojeProposta(tudoPerdido, todoMes(100 / 12))).toEqual(todoMes(0));
    });
});
