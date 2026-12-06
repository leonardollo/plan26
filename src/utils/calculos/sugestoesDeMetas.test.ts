import { describe, expect, it } from 'vitest';
import { MONTHS, MonthlyData } from '../../types';
import { sugestoesDeMetas } from './sugestoesDeMetas';

const todoMes = (v: number): MonthlyData => MONTHS.reduce((acc, m) => ({ ...acc, [m]: v }), {} as MonthlyData);

const metas = (o: { receita?: number; ticket?: unknown; inflacao?: unknown } = {}) => ({
    inflacaoPrevista: o.inflacao ?? null,
    financeiras: { metaReceita: todoMes((o.receita ?? 0) / 12), metaMargemEbitda: null, metaLucroLiquido: null },
    comerciais: { metaNumClientes: {}, metaTicketMedio: o.ticket ?? null, metaTaxaConversao: null },
    pessoas: { metaHeadcount: null, metaTurnover: null, metaInvestimentoTD: null, metaRoiTreinamento: null, metaAbsenteismo: null },
    objetivosEstrategicos: { objective1: '', objective2: '', objective3: '' },
}) as any;

const resumo = (o: Record<string, unknown> = {}) => ({
    ticketMedio: 0, temBaseConversao: false, taxaConversaoLeadCliente: 0, turnoverPercent: 0, headcountMedio: 0, ...o,
}) as any;

// Receita base de 20.000.000 no ano, 200 clientes ativos todo mês.
const planoBase = (o: Record<string, any> = {}) => ({
    financialSheet: { receitaBruta: { values2025: todoMes(20_000_000 / 12) } },
    commercial: { clientes: { totalClientesAtivos: todoMes(200), clientesPerdidos: {} } },
    ...o,
}) as any;

describe('sugestoesDeMetas — ticket e conversão do ano base', () => {
    it('receita 20.000.000 e 200 clientes ativos: ticket 8.333,33 por mês, com a conta', () => {
        const s = sugestoesDeMetas(planoBase(), metas(), resumo({ ticketMedio: 20_000_000 / 12 / 200 }), 2026);
        expect(s.metaTicketMedio.valor).toBe(8333.33);
        expect(s.metaTicketMedio.falta).toBeNull();
        expect(s.metaTicketMedio.conta).toMatch(/receita de 2026 ÷ 12 meses ÷ clientes ativos/);
    });

    it('sem ticket no ano base (0, texto, objeto): falta informar, nunca NaN', () => {
        for (const ticketMedio of [0, 'abc', {}, NaN, Infinity, null]) {
            const s = sugestoesDeMetas(planoBase(), metas(), resumo({ ticketMedio }), 2026);
            expect(s.metaTicketMedio.valor).toBeNull();
            expect(s.metaTicketMedio.falta).toMatch(/receita e os clientes ativos de 2026/);
            expect(s.metaTicketMedio.view).toBe('data-collection');
        }
    });

    it('conversão: vendas ÷ leads do ano base, só com base de conversão', () => {
        const com = sugestoesDeMetas(planoBase(), metas(), resumo({ temBaseConversao: true, taxaConversaoLeadCliente: 2.5 }), 2026);
        expect(com.metaTaxaConversao.valor).toBe(2.5);
        expect(com.metaTaxaConversao.conta).toMatch(/vendas ÷ leads de 2026/);
        const sem = sugestoesDeMetas(planoBase(), metas(), resumo({ temBaseConversao: false, taxaConversaoLeadCliente: 0 }), 2026);
        expect(sem.metaTaxaConversao.valor).toBeNull();
        expect(sem.metaTaxaConversao.falta).toBe('leads e vendas em Coleta › Comercial');
    });
});

describe('sugestoesDeMetas — clientes novos por mês', () => {
    it('meta 27.800.000, clientes de hoje trazem 20.000.000, ticket 10.000: 7.800.000 ÷ (10.000 × 6,5) = 120 no ano = 10 por mês', () => {
        const s = sugestoesDeMetas(planoBase(), metas({ receita: 27_800_000, ticket: 10_000 }), resumo(), 2026);
        expect(s.metaNumClientes.valor).toBe(10);
        expect(s.metaNumClientes.falta).toBeNull();
        expect(s.metaNumClientes.conta).toMatch(/6,5 meses/);
        expect(s.metaNumClientes.conta).toMatch(/R\$\s20\.000\.000,00 que os clientes de hoje já trazem/);
    });

    it('clientes perdidos tiram da base: 20 perdidos sobre média de 200 = −2.000.000; 9.800.000 ÷ 65.000 ÷ 12 = 12,56 → 13', () => {
        const p = planoBase({ commercial: { clientes: { totalClientesAtivos: todoMes(200), clientesPerdidos: { jan: 20 } } } });
        const s = sugestoesDeMetas(p, metas({ receita: 27_800_000, ticket: 10_000 }), resumo(), 2026);
        expect(s.metaNumClientes.valor).toBe(13);
    });

    it('sem ticket nas metas, usa o do ano base', () => {
        const s = sugestoesDeMetas(planoBase(), metas({ receita: 27_800_000, ticket: 'abc' }), resumo({ ticketMedio: 10_000 }), 2026);
        expect(s.metaNumClientes.valor).toBe(10);
    });

    it('a base já entrega a meta: 0, dito por extenso', () => {
        const s = sugestoesDeMetas(planoBase(), metas({ receita: 18_000_000, ticket: 10_000 }), resumo(), 2026);
        expect(s.metaNumClientes.valor).toBe(0);
        expect(s.metaNumClientes.conta).toMatch(/já cobrem a meta/);
    });

    it('sem meta de receita, sem receita do ano base ou sem ticket: falta informar', () => {
        expect(sugestoesDeMetas(planoBase(), metas({ ticket: 10_000 }), resumo(), 2026).metaNumClientes.falta).toBe('a meta de receita, acima');
        const semBase = sugestoesDeMetas(planoBase({ financialSheet: {} }), metas({ receita: 1_000_000, ticket: 10_000 }), resumo(), 2026);
        expect(semBase.metaNumClientes.valor).toBeNull();
        expect(semBase.metaNumClientes.falta).toBe('a receita de 2026 em Coleta de Dados');
        const semTicket = sugestoesDeMetas(planoBase(), metas({ receita: 27_800_000 }), resumo(), 2026);
        expect(semTicket.metaNumClientes.falta).toBe('o ticket médio, acima');
    });
});

describe('sugestoesDeMetas — pessoas', () => {
    it('headcount: 12 pessoas no fim do ano base + 5 contratações = 17; contratação estragada vale 0', () => {
        const p = planoBase({
            people: { headcount: { totalColaboradores: { jan: 10, dez: 12 } }, treinamento: {} },
            hiringProjection: [{ newHires: 3 }, { newHires: '2' }, { newHires: {} }, null],
        });
        const s = sugestoesDeMetas(p, metas(), resumo(), 2026);
        expect(s.metaHeadcount.valor).toBe(17);
        expect(s.metaHeadcount.conta).toMatch(/12 pessoas no fim de 2026 \+ 5 contratações/);
    });

    it('headcount: zero lançado é zero, vazio é falta', () => {
        const zero = sugestoesDeMetas(planoBase({ people: { headcount: { totalColaboradores: { jan: 0 } } } }), metas(), resumo(), 2026);
        expect(zero.metaHeadcount.valor).toBe(0);
        const vazio = sugestoesDeMetas(planoBase({ people: { headcount: { totalColaboradores: {} } } }), metas(), resumo(), 2026);
        expect(vazio.metaHeadcount.valor).toBeNull();
        expect(vazio.metaHeadcount.falta).toMatch(/pessoas de 2026/);
    });

    it('turnover: o do ano base, "manter ou reduzir"; sem equipe, falta', () => {
        const s = sugestoesDeMetas(planoBase(), metas(), resumo({ turnoverPercent: 12.5, headcountMedio: 10 }), 2026);
        expect(s.metaTurnover.valor).toBe(12.5);
        expect(s.metaTurnover.conta).toMatch(/manter ou reduzir/);
        const sem = sugestoesDeMetas(planoBase(), metas(), resumo({ turnoverPercent: 0, headcountMedio: 0 }), 2026);
        expect(sem.metaTurnover.valor).toBeNull();
    });

    it('treinamento: 2.000 do ano base + inflação de 5% = 2.100; sem inflação, o mesmo valor; sem dado, falta', () => {
        const p = planoBase({ people: { treinamento: { investimentoTD: { jan: 1000, fev: 1000, mar: null } } } });
        expect(sugestoesDeMetas(p, metas({ inflacao: 5 }), resumo(), 2026).metaInvestimentoTD.valor).toBe(2100);
        const semInflacao = sugestoesDeMetas(p, metas(), resumo(), 2026).metaInvestimentoTD;
        expect(semInflacao.valor).toBe(2000);
        expect(semInflacao.conta).toMatch(/sem inflação prevista/);
        const semDado = sugestoesDeMetas(planoBase(), metas(), resumo(), 2026).metaInvestimentoTD;
        expect(semDado.valor).toBeNull();
        expect(semDado.falta).toMatch(/treinamento de 2026/);
    });

    it('plano vazio ou nulo: tudo vira falta, nada NaN', () => {
        const s = sugestoesDeMetas(null, null, null, 2026);
        for (const v of Object.values(s)) {
            expect(v.valor === null || Number.isFinite(v.valor)).toBe(true);
            expect(v.valor === null ? v.falta : 'ok').toBeTruthy();
        }
    });
});

describe('sugestoesDeMetas — série vazia ou inválida é dado que falta, nunca sugestão 0', () => {
    const pessoas = (o: Record<string, unknown>) => planoBase({ people: o });

    it('treinamento com meses vazios ou inválidos: falta', () => {
        for (const serie of [{ jan: '' }, { jan: '  ', fev: 'abc' }, { jan: null, fev: {} }, { jan: NaN }]) {
            const s = sugestoesDeMetas(pessoas({ treinamento: { investimentoTD: serie } }), metas(), resumo(), 2026).metaInvestimentoTD;
            expect(s.valor).toBeNull();
            expect(s.falta).toMatch(/investimento em treinamento/);
        }
    });

    it('treinamento com zero digitado é zero medido; mês inválido ao lado não entra na soma', () => {
        expect(sugestoesDeMetas(pessoas({ treinamento: { investimentoTD: { jan: 0 } } }), metas(), resumo(), 2026).metaInvestimentoTD.valor).toBe(0);
        expect(sugestoesDeMetas(pessoas({ treinamento: { investimentoTD: { jan: '1000', fev: 'x' } } }), metas(), resumo(), 2026).metaInvestimentoTD.valor).toBe(1000);
    });

    it('headcount inválido ou vazio: falta; o último mês válido manda', () => {
        for (const serie of [{ dez: 'abc' }, { jan: '', dez: '   ' }, { dez: {} }]) {
            const s = sugestoesDeMetas(pessoas({ headcount: { totalColaboradores: serie } }), metas(), resumo(), 2026).metaHeadcount;
            expect(s.valor).toBeNull();
            expect(s.falta).toMatch(/pessoas de 2026/);
        }
        expect(sugestoesDeMetas(pessoas({ headcount: { totalColaboradores: { nov: 12, dez: 'x' } } }), metas(), resumo(), 2026).metaHeadcount.valor).toBe(12);
    });
});
