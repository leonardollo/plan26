import { describe, it, expect } from 'vitest';
import { MONTHS, MonthlyData, FinancialSheetData, ScenarioName, ScenarioInputMode } from '../../types';
import { projetarCenario } from './cenario';
import { totalDoAno } from './orcamentoPelaMeta';
import { efeitoDaNotaEstrategica, efeitoDaProdutividade, linhasDaContaDoBonus, pontosEscritos } from './efeitosNoCenario';
import type { DetalheDoBonus } from './analise';

const meses = (v: number): MonthlyData => MONTHS.reduce((a, m) => ({ ...a, [m]: v }), {} as MonthlyData);
const folha = (receitaMensal: number) => ({
    financialSheet: { receitaBruta: { values2025: meses(receitaMensal) } } as unknown as FinancialSheetData,
});
const plano = (receitaMensal: number, nota: number, bonus: number) => ({
    ...folha(receitaMensal),
    analysis: { strategicScore: { total: nota }, peopleAnalytics: { productivityGainFactor: bonus } },
}) as never;
const modos = (modo: ScenarioInputMode): Record<ScenarioName, ScenarioInputMode> =>
    ({ Otimista: modo, Conservador: modo, Disruptivo: modo });
const goals = (meta?: number) => ({ financeiras: { metaReceita: meta === undefined ? undefined : meses(meta) } }) as never;

describe('efeitoDaNotaEstrategica', () => {
    it('receita base 1.200.000 e nota 5: +5 pontos, +R$ 60.000 no ano', () => {
        const e = efeitoDaNotaEstrategica(plano(100000, 5, 0), 'Conservador', modos('percentage'), goals());
        expect(e).toMatchObject({ pontosPct: 5, reaisNoAno: 60000, vale: true });
    });

    it('é exatamente o que o cenário soma: tirar a nota baixa a receita projetada nesse valor', () => {
        const p = plano(100000, 5, 2.5);
        const sheet = (p as { financialSheet: FinancialSheetData }).financialSheet;
        const com = projetarCenario(sheet, 10 + 5 + 2.5, 0, {}, 2027);
        const sem = projetarCenario(sheet, 10 + 0 + 2.5, 0, {}, 2027);
        const dif = totalDoAno(com.receitaBruta) - totalDoAno(sem.receitaBruta);
        expect(efeitoDaNotaEstrategica(p, 'Conservador', modos('percentage'), goals()).reaisNoAno).toBeCloseTo(dif, 2);
    });

    it('nota negativa vira queda em reais', () => {
        const e = efeitoDaNotaEstrategica(plano(100000, -2, 0), 'Conservador', modos('percentage'), goals());
        expect(e).toMatchObject({ pontosPct: -2, reaisNoAno: -24000, vale: true });
    });

    it('cenário base manual: não vale, e diz por quê', () => {
        const e = efeitoDaNotaEstrategica(plano(100000, 5, 0), 'Conservador', modos('manual'), goals());
        expect(e.vale).toBe(false);
        expect(e.reaisNoAno).toBeNull();
        expect(e.porQueNaoVale).toBe('o cenário está em modo manual: a receita é a que você digitou');
    });

    it('modo meta com meta definida: não vale, e diz por quê', () => {
        const e = efeitoDaNotaEstrategica(plano(100000, 5, 0), 'Conservador', modos('meta'), goals(120000));
        expect(e.vale).toBe(false);
        expect(e.porQueNaoVale).toBe('a receita vem da sua meta; a nota não entra nessa conta');
    });

    it('modo meta sem meta cai no percentual: vale', () => {
        expect(efeitoDaNotaEstrategica(plano(100000, 5, 0), 'Conservador', modos('meta'), goals()).vale).toBe(true);
    });

    it('sem receita no ano base: sem reais, sem quebrar', () => {
        const e = efeitoDaNotaEstrategica(plano(0, 5, 0), 'Conservador', modos('percentage'), goals());
        expect(e).toMatchObject({ pontosPct: 5, reaisNoAno: null, vale: true });
    });

    it('plano vazio não quebra', () => {
        const e = efeitoDaNotaEstrategica({} as never, 'Conservador', undefined, undefined);
        expect(e).toMatchObject({ pontosPct: 0, reaisNoAno: null });
    });
});

describe('efeitoDaProdutividade', () => {
    it('bônus 2,5 sobre 1.200.000: +R$ 30.000', () => {
        const e = efeitoDaProdutividade(plano(100000, 5, 2.5), 'Conservador', modos('percentage'), goals());
        expect(e).toMatchObject({ pontosPct: 2.5, reaisNoAno: 30000, vale: true });
    });

    it('cenário manual e modo meta: mesmo aviso da nota', () => {
        expect(efeitoDaProdutividade(plano(100000, 0, 2.5), 'Otimista', modos('manual'), goals()).vale).toBe(false);
        const meta = efeitoDaProdutividade(plano(100000, 0, 2.5), 'Otimista', modos('meta'), goals(1));
        expect(meta.vale).toBe(false);
        // O bônus aparece na ponte da meta como Produtividade (orcamentoPelaMeta); a nota não.
        expect(meta.porQueNaoVale).toBe('a receita vem da sua meta; o bônus aparece na ponte da meta como Produtividade');
    });

    it('modo meta com bônus zero: a ponte não tem a linha, então diz só que não entra', () => {
        const e = efeitoDaProdutividade(plano(100000, 0, 0), 'Otimista', modos('meta'), goals(1));
        expect(e.porQueNaoVale).toBe('a receita vem da sua meta; o bônus não entra nessa conta');
    });

    it('sem receita: sem reais', () => {
        expect(efeitoDaProdutividade(plano(0, 0, 2.5), 'Conservador', modos('percentage'), goals()).reaisNoAno).toBeNull();
    });
});

describe('linhasDaContaDoBonus', () => {
    const d = (x: Partial<DetalheDoBonus> = {}): DetalheDoBonus => ({
        turnoverAtual: 24, metaTurnover: 15, turnoverBonus: 3, roiAtual: 1, metaRoi: 2, treinamentoBonus: 1.5,
        tdPercentFolha: 2, investTDBonus: 0.5, ...x,
    });

    it('exemplo: com os números do plano, uma linha por parcela e o total', () => {
        expect(linhasDaContaDoBonus(d(), 5)).toEqual([
            'Turnover: de 24% para a meta de 15%: soma 3 pontos (cada ponto a menos vale 0,5, até 3).',
            'ROI de treinamento: de 1x para a meta de 2x: soma 1,5 pontos (cada 1x a mais vale 1,5, até 3; nunca menos que metade do ROI de hoje, até 2).',
            'Investimento em treinamento: 2% da folha: soma 0,5 ponto (1% soma 0,5; 3% soma 1,5; 5% ou mais soma 2).',
            'Total: 5 pontos no crescimento dos cenários em modo % de crescimento.',
        ]);
    });

    it('parcela sem dado diz por que não soma, sem inventar número', () => {
        const linhas = linhasDaContaDoBonus(d({ turnoverAtual: 0, turnoverBonus: 0, roiAtual: 0, metaRoi: 0, treinamentoBonus: 0, tdPercentFolha: null, investTDBonus: 0 }), 0);
        expect(linhas[0]).toBe('Turnover: não soma (não há desligamentos lançados na Coleta de Dados).');
        expect(linhas[1]).toBe('ROI de treinamento: não soma (não há dados de treinamento lançados).');
        expect(linhas[2]).toBe('Investimento em treinamento: não soma (falta a folha ou o valor investido em treinamento).');
        expect(linhas[3]).toBe('Total: 0 ponto no crescimento dos cenários em modo % de crescimento.');
    });

    it('meta de turnover que não é menor que a de hoje não soma; ROI já acima da meta mantém', () => {
        const linhas = linhasDaContaDoBonus(d({ turnoverAtual: 10, metaTurnover: 12, turnoverBonus: 0, roiAtual: 3, metaRoi: 2, treinamentoBonus: 1.5 }), 2);
        expect(linhas[0]).toBe('Turnover: não soma (a meta de 12% não é menor que os 10% de hoje).');
        expect(linhas[1]).toBe('ROI de treinamento: 3x já está na meta; mantê-lo soma 1,5 pontos (metade do ROI, até 2).');
    });
});

describe('pontosEscritos (item 10: duas casas quando uma esconderia a diferença)', () => {
    it('uma casa basta: sem casa extra; senão duas; plural pelo valor escrito', () => {
        expect(pontosEscritos(5)).toBe('5 pontos');
        expect(pontosEscritos(1.5)).toBe('1,5 pontos');
        expect(pontosEscritos(0.5)).toBe('0,5 ponto');
        expect(pontosEscritos(1)).toBe('1 ponto');
        expect(pontosEscritos(1.25)).toBe('1,25 pontos');
        expect(pontosEscritos(-0.25)).toBe('-0,25 ponto');
        // 1,004 aparece como "1" e é singular: o plural segue o que está escrito, não o valor cru.
        expect(pontosEscritos(1.004)).toBe('1 ponto');
    });

    it('as parcelas mostradas somam o total mostrado', () => {
        const d: DetalheDoBonus = { turnoverAtual: 5, metaTurnover: 0.5, turnoverBonus: 2.25, roiAtual: 0, metaRoi: 0, treinamentoBonus: 0, tdPercentFolha: 1, investTDBonus: 0.5 };
        const linhas = linhasDaContaDoBonus(d, 2.8);
        expect(linhas[0]).toContain('2,25 pontos');
        expect(linhas[2]).toContain('0,5 ponto');
    });

    it('efeito menor que 0,05 ponto vale zero na tela', () => {
        const e = efeitoDaNotaEstrategica(plano(100000, 0.04, 0), 'Conservador', modos('percentage'), goals());
        expect(e.pontosPct).toBeCloseTo(0.04);
        expect(pontosEscritos(0.04)).toBe('0 ponto');
    });
});

describe('meta não definida (item 8): a frase diz a verdade, a conta não muda', () => {
    const d = (x: Partial<DetalheDoBonus> = {}): DetalheDoBonus => ({
        turnoverAtual: 10, metaTurnover: 0, turnoverBonus: 3, roiAtual: 0, metaRoi: 0, treinamentoBonus: 0, tdPercentFolha: null, investTDBonus: 0, ...x,
    });
    it('turnover sem meta (ou meta 0): não soma, e diz como somar', () => {
        expect(linhasDaContaDoBonus(d({ turnoverBonus: 0 }), 0)[0]).toBe('Você ainda não definiu a meta de turnover (ou ela está em 0%): não soma pontos. Para somar, digite a meta de verdade, por exemplo 10%.');
    });
    it('ROI sem meta, com ROI de hoje', () => {
        expect(linhasDaContaDoBonus(d({ roiAtual: 3, treinamentoBonus: 1.5 }), 4.5)[1])
            .toBe('Você ainda não definiu a meta de ROI. A conta trata como meta 0x: o ROI de hoje (3x) soma 1,5 pontos (metade do ROI, até 2).');
    });
});
