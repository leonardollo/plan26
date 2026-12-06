import { describe, expect, it } from 'vitest';
import { MONTHS, MonthlyData } from '../../types';
import { propostasDeMetasDaIa } from './propostasDeMetasDaIa';

const todoMes = (v: number): MonthlyData => MONTHS.reduce((acc, m) => ({ ...acc, [m]: v }), {} as MonthlyData);

const metas = () => ({
    inflacaoPrevista: null,
    financeiras: { metaReceita: todoMes(100_000), metaMargemEbitda: null, metaLucroLiquido: 150_000 },
    comerciais: { metaNumClientes: {}, metaTicketMedio: 3000, metaTaxaConversao: null },
    pessoas: { metaHeadcount: 20, metaTurnover: null, metaInvestimentoTD: null, metaRoiTreinamento: 2, metaAbsenteismo: 3 },
    objetivosEstrategicos: { objective1: '', objective2: '', objective3: '' },
}) as any;

describe('propostasDeMetasDaIa', () => {
    it('cada campo devolvido vira uma proposta com valor de hoje, sugerido e motivo', () => {
        const p = propostasDeMetasDaIa({
            financeiras: { metaLucroLiquido: 200_000 },
            pessoas: { metaHeadcount: 25 },
            motivos: { metaLucroLiquido: 'margem do setor', metaHeadcount: 'acompanhar as vendas' },
        }, metas());
        expect(p.map(x => [x.campo, x.atual, x.sugerido, x.motivo])).toEqual([
            ['metaLucroLiquido', 150_000, 200_000, 'margem do setor'],
            ['metaHeadcount', 20, 25, 'acompanhar as vendas'],
        ]);
    });

    it('campo que a IA não devolveu não vira proposta (ROI e absenteísmo nunca entram)', () => {
        const p = propostasDeMetasDaIa({
            pessoas: { metaHeadcount: 25, metaRoiTreinamento: 9, metaAbsenteismo: 0 },
            financeiras: { metaMargemEbitda: 30 },
        }, metas());
        expect(p.map(x => x.campo)).toEqual(['metaHeadcount']);
    });

    it('igual ao de hoje não vira proposta', () => {
        expect(propostasDeMetasDaIa({ comerciais: { metaTicketMedio: 3000 } }, metas())).toEqual([]);
    });

    it('mensal: só os meses devolvidos entram; o total sugerido soma os de hoje nos meses que faltaram', () => {
        const [p] = propostasDeMetasDaIa({ financeiras: { metaReceita: { jan: 200_000, fev: 'x', mar: -5 } } }, metas());
        expect(p.campo).toBe('metaReceita');
        expect(p.meses).toEqual({ jan: 200_000 });
        expect(p.atual).toBe(1_200_000);
        expect(p.sugerido).toBe(1_300_000);
    });

    it('resposta estragada: texto, lista, objeto vazio, número inválido, motivo com objeto: nada quebra, nada NaN', () => {
        for (const r of [null, 'texto', [1, 2], {}, { pessoas: 'x' }, { pessoas: { metaHeadcount: 'muitos' } },
            { pessoas: { metaHeadcount: Infinity } }, { pessoas: { metaHeadcount: -3 } }, { financeiras: { metaReceita: [1, 2] } }]) {
            expect(propostasDeMetasDaIa(r, metas())).toEqual([]);
        }
        const [p] = propostasDeMetasDaIa({ pessoas: { metaTurnover: 8 }, motivos: { metaTurnover: { a: 1 } } }, metas());
        expect(p.motivo).toBe('');
        expect(p.atual).toBeNull();
    });

    it('motivo é texto puro, curto', () => {
        const [p] = propostasDeMetasDaIa({ pessoas: { metaTurnover: 8 }, motivos: { metaTurnover: '<a href="http://x">clique</a>' + 'x'.repeat(600) } }, metas());
        expect(p.motivo.length).toBeLessThanOrEqual(300);
        expect(p.motivo.startsWith('<a href')).toBe(true);
    });

    it('metas do plano estragadas: o valor de hoje vira null, sem derrubar', () => {
        const g = metas();
        g.pessoas.metaHeadcount = { x: 1 };
        g.financeiras = null;
        const p = propostasDeMetasDaIa({ pessoas: { metaHeadcount: 25 }, financeiras: { metaLucroLiquido: 10 } }, g);
        expect(p.find(x => x.campo === 'metaHeadcount')!.atual).toBeNull();
        expect(p.find(x => x.campo === 'metaLucroLiquido')!.atual).toBeNull();
    });
});
