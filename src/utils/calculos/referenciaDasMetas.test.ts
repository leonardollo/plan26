import { describe, expect, it } from 'vitest';
import { MONTHS, MonthlyData } from '../../types';
import { metaDoAnoPorMes, referenciaDasMetas } from './referenciaDasMetas';

const todoMes = (v: number): MonthlyData => MONTHS.reduce((a, m) => ({ ...a, [m]: v }), {} as MonthlyData);
const projecao = {
    receitaBruta: todoMes(100), impostosSobreFaturamento: todoMes(10), cmv: todoMes(30), comissoes: todoMes(0), fretes: todoMes(0),
    folhaPagamento: todoMes(20), aluguel: todoMes(5), despesasOperacionais: todoMes(5), marketingFixo: todoMes(0), administrativo: todoMes(0),
};
const base = { receitaBrutaTotal: 1000, receitaTotal: 900, ebitda: 180 };
const entrada = (extra: object = {}) => ({
    resumoDoAnoBase: base, cenarioBase: 'Conservador' as const, projecaoDoCenarioBase: projecao,
    modoDoCenarioBase: 'percentage' as const, metaReceita: {}, ...extra,
});

describe('referenciaDasMetas', () => {
    it('ano base: faturamento bruto, EBITDA e margem sobre a receita líquida', () => {
        expect(referenciaDasMetas(entrada()).anoBase).toEqual({ faturamento: 1000, ebitda: 180, margemPct: 20 });
    });

    it('orçamento: soma do cenário base, com a mesma conta de EBITDA da tela de cenários', () => {
        // receita 1200; impostos 120; cmv 360; fixos 360 → EBITDA 360; líquida 1080 → 33,33%
        const o = referenciaDasMetas(entrada()).orcamento!;
        expect(o.cenario).toBe('Conservador');
        expect(o.faturamento).toBe(1200);
        expect(o.ebitda).toBe(360);
        expect(o.margemPct).toBeCloseTo(33.333, 2);
        expect(o.segueAMeta).toBe(false);
    });

    it('meta: crescimento sobre o ano base e diferença para o orçamento', () => {
        const m = referenciaDasMetas(entrada({ metaReceita: todoMes(125) })).meta!;
        expect(m.faturamento).toBe(1500);
        expect(m.crescimentoPct).toBeCloseTo(50, 6);
        expect(m.diferencaDoOrcamento).toBe(300);
    });

    it('cenário em "Partir da meta" com meta: avisa que segue a meta e não mostra diferença', () => {
        const r = referenciaDasMetas(entrada({ modoDoCenarioBase: 'meta', metaReceita: todoMes(125) }));
        expect(r.orcamento!.segueAMeta).toBe(true);
        expect(r.meta!.diferencaDoOrcamento).toBeNull();
    });

    it('cenário em "Partir da meta" sem meta digitada não conta como seguindo a meta', () => {
        expect(referenciaDasMetas(entrada({ modoDoCenarioBase: 'meta' })).orcamento!.segueAMeta).toBe(false);
    });

    it('sem Coleta, sem cenário e sem meta: tudo null, nunca zero fingindo ser dado', () => {
        expect(referenciaDasMetas({ resumoDoAnoBase: null, cenarioBase: undefined, projecaoDoCenarioBase: undefined, modoDoCenarioBase: undefined, metaReceita: undefined }))
            .toEqual({ anoBase: null, orcamento: null, meta: null });
        expect(referenciaDasMetas(entrada({ resumoDoAnoBase: { receitaBrutaTotal: 0 }, projecaoDoCenarioBase: {} })))
            .toEqual({ anoBase: null, orcamento: null, meta: null });
    });

    it('meta sem ano base: crescimento null; receita líquida zero: margem null', () => {
        const r = referenciaDasMetas(entrada({ resumoDoAnoBase: null, metaReceita: todoMes(10) }));
        expect(r.meta!.crescimentoPct).toBeNull();
        expect(referenciaDasMetas(entrada({ resumoDoAnoBase: { receitaBrutaTotal: 500, receitaTotal: 0, ebitda: 10 } })).anoBase!.margemPct).toBeNull();
    });

    it('número absurdo ou texto não vira NaN nem Infinity', () => {
        const r = referenciaDasMetas(entrada({
            resumoDoAnoBase: { receitaBrutaTotal: Infinity, receitaTotal: NaN, ebitda: 'x' as any },
            projecaoDoCenarioBase: { receitaBruta: { jan: 'abc' as any, fev: Infinity as any, mar: 100 } },
            metaReceita: { jan: -50, fev: 'x' as any },
        }));
        expect(r.anoBase).toBeNull();
        expect(r.orcamento!.faturamento).toBe(100);
        expect(Number.isFinite(r.orcamento!.ebitda)).toBe(true);
        expect(r.meta).toBeNull();
    });
});

describe('metaDoAnoPorMes', () => {
    const emCentavos = (r: MonthlyData) => MONTHS.map(m => Math.round(Number(r[m]) * 100));
    const soma = (r: MonthlyData) => emCentavos(r).reduce((a, b) => a + b, 0);

    it('sem ano base: partes iguais; 1.200 dá 100 por mês', () => {
        expect(metaDoAnoPorMes(1200, {})).toEqual(todoMes(100));
    });

    it('mês de peso mínimo no ano base nunca sai negativo, e a soma bate (660,07 com dezembro em R$ 0,01)', () => {
        const r = metaDoAnoPorMes(660.07, { ...todoMes(10000), dez: 0.01 });
        emCentavos(r).forEach(c => expect(c).toBeGreaterThanOrEqual(0));
        expect(soma(r)).toBe(66007);
    });

    it('a soma bate até o centavo em valores que não dividem por 12, e todo mês tem no máximo 2 casas', () => {
        [1000, 0.01, 0.05, 100.01, 999999.99, 1234567.89].forEach(meta => {
            const r = metaDoAnoPorMes(meta, { ...todoMes(1), jan: 2, fev: 3 });
            expect(soma(r)).toBe(Math.round(meta * 100));
            MONTHS.forEach(m => expect(Math.round(Number(r[m]) * 100) / 100).toBe(r[m]));
        });
    });

    it('valor acima do teto do sistema é cortado no teto, sem travar', () => {
        const r = metaDoAnoPorMes(1e30, todoMes(1));
        MONTHS.forEach(m => expect(r[m]).toBe(1e12));
    });

    it('zero, negativo, texto ou infinito: 12 zeros', () => {
        [0, -5, 'abc', Infinity, NaN, null].forEach(v => expect(metaDoAnoPorMes(v, todoMes(1))).toEqual(todoMes(0)));
    });
});
