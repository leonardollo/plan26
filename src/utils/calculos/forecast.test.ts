import { describe, it, expect } from 'vitest';
import { MONTHS, Month, MonthlyData, MonthlyTrackingData } from '../../types';
import { calcularForecast, mesmaRevisao, origemDosTotais, realizadoDoMes, EntradaDoForecast, LinhaDoMes, PorMes } from './forecast';

const mesesIguais = (valor: number): MonthlyData => MONTHS.reduce((acc, m) => ({ ...acc, [m]: valor }), {} as MonthlyData);
const track = (campos: Record<string, number | string | null>): MonthlyTrackingData =>
    ({ receitaRealizada: null, custosRealizados: null, despesasRealizadas: null, analysisText: null, ...campos });
// Lucro líquido de teste: o resultado sem imposto, para os números ficarem fáceis de conferir.
const semImposto = (_r: MonthlyData, resultado: MonthlyData) => ({ ...resultado });
const orcamentoIgual = (receita: number, custos: number, despesas: number): PorMes<LinhaDoMes> =>
    MONTHS.reduce((acc, m) => ({ ...acc, [m]: { receita, custos, despesas } }), {} as PorMes<LinhaDoMes>);
const entrada = (e: Partial<EntradaDoForecast>): EntradaDoForecast => ({
    orcamento: orcamentoIgual(100, 40, 30), realizado: {}, lucroLiquido: semImposto, ...e,
});

// Exemplo da spec: meta de 1.500.000, 450.000 de jan a abr e 131.250 em cada mês de mai a dez.
const metaDaSpec: MonthlyData = { jan: 112500, fev: 112500, mar: 112500, abr: 112500 };
['mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'].forEach(m => { metaDaSpec[m] = 131250; });
const orcamentoDaSpec: PorMes<LinhaDoMes> = MONTHS.reduce(
    (acc, m) => ({ ...acc, [m]: { receita: metaDaSpec[m], custos: 0, despesas: 0 } }), {} as PorMes<LinhaDoMes>);
const realizadoDaSpec: PorMes<LinhaDoMes | null> = {
    jan: { receita: 100000, custos: 0, despesas: 0 }, fev: { receita: 100000, custos: 0, despesas: 0 },
    mar: { receita: 100000, custos: 0, despesas: 0 }, abr: { receita: 110000, custos: 0, despesas: 0 },
};

describe('realizadoDoMes', () => {
    it('sem mês ou sem receita lançada: null', () => {
        expect(realizadoDoMes(undefined, [], [])).toBeNull();
        expect(realizadoDoMes(track({ custosRealizados: 40 }), [], [])).toBeNull();
    });

    it('caminho simples: a receita informada é bruta e os custos já têm os impostos', () => {
        expect(realizadoDoMes(track({ receitaRealizada: 100, custosRealizados: 40, despesasRealizadas: 30 }), [], []))
            .toEqual({ receita: 100, custos: 40, despesas: 30 });
    });

    it('detalhe do DRE ganha do campo simples', () => {
        const t = track({
            receitaRealizada: 999, custosRealizados: 999, despesasRealizadas: 999,
            receitaBruta: 100, impostos: 10, cmv: 30, comissoes: 5, fretes: 1, custom_v1: 2,
            folha: 20, aluguel: 5, marketing: 1, administrativo: 1, operacional: 1, custom_f1: 2,
        });
        expect(realizadoDoMes(t, ['v1'], ['f1'])).toEqual({ receita: 100, custos: 48, despesas: 30 });
    });

    it('mesmo critério do Comparativo DRE: só impostos ou só personalizado não trocam o total simples', () => {
        expect(realizadoDoMes(track({ receitaRealizada: 100, custosRealizados: 40, despesasRealizadas: 30, impostos: 10 }), [], []))
            .toEqual({ receita: 100, custos: 40, despesas: 30 });
        expect(realizadoDoMes(track({ receitaRealizada: 100, custosRealizados: 40, despesasRealizadas: 30, custom_v1: 5, custom_f1: 7 }), ['v1'], ['f1']))
            .toEqual({ receita: 100, custos: 40, despesas: 30 });
    });

    it('lançamento misto (bruta + impostos + custos simples, sem CMV): os impostos contam uma vez só', () => {
        const t = track({ receitaBruta: 100000, impostos: 8000, custosRealizados: 40000, despesasRealizadas: 30000 });
        expect(realizadoDoMes(t, [], [])).toEqual({ receita: 100000, custos: 40000, despesas: 30000 });
    });

    it('linha por linha sem item principal e sem total simples: soma as linhas (impostos, personalizados)', () => {
        const servico = track({ receitaBruta: 100000, impostos: 8000, custom_v1: 500, custom_f1: 1200 });
        expect(realizadoDoMes(servico, ['v1'], ['f1'])).toEqual({ receita: 100000, custos: 8500, despesas: 1200 });
    });

    it('total simples lançado e sem item principal: vale o total simples, mesmo com impostos ou personalizados', () => {
        const t = track({ receitaBruta: 100000, impostos: 8000, custom_v1: 500, custosRealizados: 40000, custom_f1: 1200, despesasRealizadas: 30000 });
        expect(realizadoDoMes(t, ['v1'], ['f1'])).toEqual({ receita: 100000, custos: 40000, despesas: 30000 });
    });

    it('zero sozinho não é lançamento: cmv=0 e folha=0 gravados não trocam o resumo', () => {
        const t = track({ receitaBruta: 100000, custosRealizados: 40000, despesasRealizadas: 30000, cmv: 0, folha: 0 });
        expect(realizadoDoMes(t, [], [])).toEqual({ receita: 100000, custos: 40000, despesas: 30000 });
    });

    it('total simples 0 com linhas lançadas: vale a soma das linhas', () => {
        const t = track({ receitaBruta: 100000, impostos: 8000, custom_v1: 5000, custosRealizados: 0, despesasRealizadas: 0, custom_f1: 700 });
        expect(realizadoDoMes(t, ['v1'], ['f1'])).toEqual({ receita: 100000, custos: 13000, despesas: 700 });
    });

    it('receitaBruta 0 com a receita do Acompanhamento lançada: vale a do Acompanhamento', () => {
        expect(realizadoDoMes(track({ receitaBruta: 0, receitaRealizada: 100000 }), [], [])?.receita).toBe(100000);
        expect(realizadoDoMes(track({ receitaBruta: 0, despesasRealizadas: 10 }), [], [])?.receita).toBe(0);
    });

    it('origem dos totais por grupo: linhas, resumo ou nada', () => {
        expect(origemDosTotais(track({ custosRealizados: 40000, folha: 25000 }), [], []))
            .toEqual({ custos: 'resumo', despesas: 'linhas' });
        expect(origemDosTotais(track({ cmv: 0, custosRealizados: 0 }), [], [])).toEqual({ custos: 'resumo', despesas: 'nada' });
        expect(origemDosTotais(track({ impostos: 8000, custosRealizados: 0 }), [], [])).toEqual({ custos: 'linhas', despesas: 'nada' });
    });

    it('receita, custos e despesas todos zero ou ausentes: mês não lançado (o campo grava 0 ao sair)', () => {
        expect(realizadoDoMes(track({ receitaRealizada: 0 }), [], [])).toBeNull();
        expect(realizadoDoMes(track({ receitaRealizada: 0, custosRealizados: 0, despesasRealizadas: 0 }), [], [])).toBeNull();
        expect(realizadoDoMes(track({ receitaRealizada: 0, despesasRealizadas: 30 }), [], [])).toEqual({ receita: 0, custos: 0, despesas: 30 });
    });

    it('mês zerado entra como pulado no forecast', () => {
        const tracking: Record<string, MonthlyTrackingData> = {
            jan: track({ receitaRealizada: 100 }), fev: track({ receitaRealizada: 0 }), mar: track({ receitaRealizada: 100 }),
        };
        const realizado = MONTHS.reduce((acc, m) => ({ ...acc, [m]: realizadoDoMes(tracking[m], [], []) }), {} as PorMes<LinhaDoMes | null>);
        expect(calcularForecast(entrada({ realizado })).mesesPulados).toEqual(['fev']);
    });

    it('item personalizado de outra lista não entra', () => {
        const t = track({ receitaRealizada: 100, cmv: 30, custom_x: 50 });
        expect(realizadoDoMes(t, ['v1'], ['f1'])).toEqual({ receita: 100, custos: 30, despesas: 0 });
    });

    it('texto, vazio e NaN contam como não lançado', () => {
        expect(realizadoDoMes(track({ receitaRealizada: '' }), [], [])).toBeNull();
        expect(realizadoDoMes(track({ receitaRealizada: 'abc' }), [], [])).toBeNull();
        expect(realizadoDoMes(track({ receitaRealizada: '100', custosRealizados: 'x' }), [], []))
            .toEqual({ receita: 100, custos: 0, despesas: 0 });
    });

    it('valor absurdo fica no limite', () => {
        expect(realizadoDoMes(track({ receitaRealizada: 1e20 }), [], [])?.receita).toBe(1e12);
    });
});

describe('calcularForecast', () => {
    it('exemplo da spec: os quatro números do quadro', () => {
        const f = calcularForecast(entrada({ metaReceita: metaDaSpec, orcamento: orcamentoDaSpec, realizado: realizadoDaSpec }));
        expect(f.temMeta).toBe(true);
        expect(f.alvoDoAno).toBeCloseTo(1500000, 6);
        expect(f.ultimoMes).toBe('abr');
        expect(f.realizado.receita).toBe(410000);
        expect(f.alvoAteOMes).toBeCloseTo(450000, 6);
        expect(f.pctDoAlvoAteOMes).toBeCloseTo(91.11, 2);
        expect(f.peloRitmo?.receita).toBeCloseTo(410000 + 1050000 * 410 / 450, 4);
        expect(f.faltaPorMes).toBeCloseTo(136250, 6);
        expect(f.orcamentoPreviaPorMes).toBeCloseTo(131250, 6);
        expect(f.mesesRestantes).toEqual(['mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']);
        expect(f.mesesPulados).toEqual([]);
    });

    it('pelo orçamento: realizado nos meses lançados e orçamento original no resto', () => {
        const f = calcularForecast(entrada({ realizado: { jan: { receita: 80, custos: 30, despesas: 20 } } }));
        expect(f.peloOrcamento.receita).toBe(80 + 11 * 100);
        expect(f.peloOrcamento.custos).toBe(30 + 11 * 40);
        expect(f.peloOrcamento.despesas).toBe(20 + 11 * 30);
        expect(f.peloOrcamento.resultado).toBe(30 + 11 * 30);
        expect(f.peloOrcamento.lucroLiquido).toBe(30 + 11 * 30);
    });

    it('lucro líquido vem da função recebida, com os 12 meses da leitura', () => {
        const chamadas: [MonthlyData, MonthlyData][] = [];
        const metade = (r: MonthlyData, res: MonthlyData) => {
            chamadas.push([r, res]);
            return MONTHS.reduce((acc, m) => ({ ...acc, [m]: (res[m] ?? 0) / 2 }), {} as MonthlyData);
        };
        const f = calcularForecast(entrada({ lucroLiquido: metade, realizado: { jan: { receita: 80, custos: 30, despesas: 20 } } }));
        expect(f.peloOrcamento.lucroLiquido).toBe(f.peloOrcamento.resultado / 2);
        const chamadaDoOrcamento = chamadas.find(([r]) => r.jan === 80 && r.fev === 100);
        expect(chamadaDoOrcamento?.[1].jan).toBe(30);
        expect(chamadaDoOrcamento?.[1].dez).toBe(30);
        expect(Object.keys(chamadaDoOrcamento?.[0] ?? {})).toHaveLength(12);
    });

    it('ritmo da receita: orçamento do resto × realizado ÷ orçado nos meses lançados', () => {
        const f = calcularForecast(entrada({ realizado: { jan: { receita: 120, custos: 48, despesas: 30 } } }));
        expect(f.peloRitmo?.receita).toBeCloseTo(120 + 11 * 120, 6);
    });

    it('ritmo da receita com orçamento zerado nos meses lançados: média do realizado', () => {
        const orcamento = orcamentoIgual(100, 40, 30);
        orcamento.jan = { receita: 0, custos: 0, despesas: 30 };
        const f = calcularForecast(entrada({ orcamento, realizado: { jan: { receita: 50, custos: 0, despesas: 30 } } }));
        expect(f.peloRitmo?.receita).toBeCloseTo(12 * 50, 6);
    });

    it('ritmo dos custos: receita no ritmo × custos ÷ receita realizados', () => {
        const f = calcularForecast(entrada({ realizado: { jan: { receita: 120, custos: 60, despesas: 30 } } }));
        expect(f.peloRitmo?.custos).toBeCloseTo(60 + 11 * 120 * 0.5, 6);
    });

    it('ritmo dos custos com receita realizada zero: orçamento', () => {
        const f = calcularForecast(entrada({ realizado: { jan: { receita: 0, custos: 10, despesas: 30 } } }));
        // Receita no ritmo: orçamento × 0 = 0 no resto; custos pelo orçamento.
        expect(f.peloRitmo?.custos).toBeCloseTo(10 + 11 * 40, 6);
    });

    it('ritmo das despesas: orçamento × despesas realizadas ÷ orçadas; orçado zero vira média', () => {
        const f = calcularForecast(entrada({ realizado: { jan: { receita: 100, custos: 40, despesas: 45 } } }));
        expect(f.peloRitmo?.despesas).toBeCloseTo(45 + 11 * 45, 6);
        const orcamento = orcamentoIgual(100, 40, 30);
        orcamento.jan = { receita: 100, custos: 40, despesas: 0 };
        const g = calcularForecast(entrada({ orcamento, realizado: { jan: { receita: 100, custos: 40, despesas: 20 } } }));
        expect(g.peloRitmo?.despesas).toBeCloseTo(12 * 20, 6);
    });

    it('resultado = receita − custos − despesas em cada leitura', () => {
        const f = calcularForecast(entrada({ realizado: { jan: { receita: 120, custos: 60, despesas: 45 } } }));
        for (const l of [f.realizado, f.peloOrcamento, f.peloRitmo!]) {
            expect(l.resultado).toBeCloseTo(l.receita - l.custos - l.despesas, 6);
        }
    });

    it('meses pulados: fev entra pelo orçamento, não vira zero, e é avisado', () => {
        const f = calcularForecast(entrada({
            metaReceita: mesesIguais(100),
            realizado: { jan: { receita: 100, custos: 40, despesas: 30 }, fev: null, mar: { receita: 100, custos: 40, despesas: 30 } },
        }));
        expect(f.mesesLancados).toEqual(['jan', 'mar']);
        expect(f.mesesPulados).toEqual(['fev']);
        expect(f.mesesRestantes[0]).toBe('fev');
        expect(f.mesesRestantes).toHaveLength(10);
        expect(f.ultimoMes).toBe('mar');
        expect(f.peloOrcamento.receita).toBe(1200);
        // A meta comparada é só a dos meses lançados (jan e mar): 100% no ritmo da meta.
        expect(f.alvoAteOMes).toBe(200);
        expect(f.pctDoAlvoAteOMes).toBe(100);
        expect(f.faltaPorMes).toBeCloseTo(1000 / 10, 6);
    });

    it('nenhum mês lançado: sem ritmo e sem divisão por zero', () => {
        const f = calcularForecast(entrada({ metaReceita: mesesIguais(150) }));
        expect(f.mesesLancados).toEqual([]);
        expect(f.ultimoMes).toBeNull();
        expect(f.peloRitmo).toBeNull();
        expect(f.pctDoAlvoAteOMes).toBeNull();
        expect(f.realizado.receita).toBe(0);
        expect(f.alvoDoAno).toBe(1800);
        expect(f.faltaPorMes).toBe(150);
        expect(f.orcamentoPreviaPorMes).toBe(100);
        expect(Number.isFinite(f.peloOrcamento.lucroLiquido)).toBe(true);
    });

    it('os 12 meses lançados: sem "falta por mês" e o ritmo é o realizado', () => {
        const realizado = MONTHS.reduce((acc, m) => ({ ...acc, [m]: { receita: 90, custos: 40, despesas: 30 } }), {} as PorMes<LinhaDoMes | null>);
        const f = calcularForecast(entrada({ metaReceita: mesesIguais(100), realizado }));
        expect(f.mesesRestantes).toEqual([]);
        expect(f.faltaPorMes).toBeNull();
        expect(f.orcamentoPreviaPorMes).toBeNull();
        expect(f.ultimoMes).toBe('dez');
        expect(f.peloRitmo?.receita).toBe(1080);
        expect(f.peloOrcamento.receita).toBe(1080);
    });

    it('sem meta: compara com o orçamento e diz que não há meta', () => {
        const f = calcularForecast(entrada({ metaReceita: mesesIguais(0), realizado: { jan: { receita: 80, custos: 30, despesas: 20 } } }));
        expect(f.temMeta).toBe(false);
        expect(f.alvoDoAno).toBe(1200);
        expect(f.alvoAteOMes).toBe(100);
        expect(f.faltaPorMes).toBeCloseTo(1120 / 11, 6);
        expect(calcularForecast(entrada({})).temMeta).toBe(false);
    });

    it('meta com mês negativo ou absurdo é normalizada como no resto do plano', () => {
        const f = calcularForecast(entrada({ metaReceita: { ...mesesIguais(100), jan: -500, fev: 'abc' as unknown as number } }));
        expect(f.alvoDoAno).toBe(1000);
    });

    it('realizado acima do alvo: falta zero por mês', () => {
        const f = calcularForecast(entrada({ metaReceita: mesesIguais(10), realizado: { jan: { receita: 500, custos: 0, despesas: 0 } } }));
        expect(f.faltaPorMes).toBe(0);
    });

    it('meta de lucro: só positiva e finita', () => {
        expect(calcularForecast(entrada({ metaLucro: 300 })).metaLucro).toBe(300);
        expect(calcularForecast(entrada({ metaLucro: 0 })).metaLucro).toBeNull();
        expect(calcularForecast(entrada({ metaLucro: NaN })).metaLucro).toBeNull();
        expect(calcularForecast(entrada({})).metaLucro).toBeNull();
    });

    describe('orçamento revisado', () => {
        it('sem revisão: null', () => {
            expect(calcularForecast(entrada({})).peloRevisado).toBeNull();
            expect(calcularForecast(entrada({ revisado: {} })).peloRevisado).toBeNull();
        });

        it('mês revisado usa a revisão; mês sem revisão usa o original', () => {
            const f = calcularForecast(entrada({
                realizado: { jan: { receita: 80, custos: 30, despesas: 20 } },
                revisado: { receita: { fev: 200 }, despesas: { mar: 0 } },
            }));
            expect(f.peloRevisado?.receita).toBe(80 + 200 + 10 * 100);
            // Fev: receita dobrou, custos não revisados acompanham (40 → 80).
            expect(f.peloRevisado?.custos).toBe(30 + 10 * 40 + 80);
            expect(f.peloRevisado?.despesas).toBe(20 + 10 * 30);
            // O original não muda.
            expect(f.peloOrcamento.receita).toBe(80 + 11 * 100);
        });

        it('receita revisada sem custos revisados: os custos acompanham a receita; despesas não', () => {
            const orcamento = orcamentoIgual(131250, 52500, 30);
            const f = calcularForecast(entrada({ orcamento, revisado: { receita: { mai: 200000 } } }));
            expect(f.peloRevisado?.custos).toBeCloseTo(11 * 52500 + 80000, 6);
            expect(f.peloRevisado?.despesas).toBe(12 * 30);
            const zero = calcularForecast(entrada({ orcamento, revisado: { receita: { mai: 0 } } }));
            expect(zero.peloRevisado?.custos).toBe(11 * 52500);
            // Custos revisados à mão mandam.
            const mao = calcularForecast(entrada({ orcamento, revisado: { receita: { mai: 200000 }, custos: { mai: 1000 } } }));
            expect(mao.peloRevisado?.custos).toBe(11 * 52500 + 1000);
        });

        it('receita original zero: custos originais', () => {
            const orcamento = orcamentoIgual(100, 40, 30);
            orcamento.mai = { receita: 0, custos: 40, despesas: 30 };
            const f = calcularForecast(entrada({ orcamento, revisado: { receita: { mai: 500 } } }));
            expect(f.peloRevisado?.custos).toBe(12 * 40);
        });

        it('mesmaRevisao: compara valor a valor, sem ligar para a ordem', () => {
            expect(mesmaRevisao({ receita: { mai: 1, jan: 2 } }, { receita: { jan: 2, mai: 1 } })).toBe(true);
            expect(mesmaRevisao(undefined, {})).toBe(true);
            expect(mesmaRevisao({ receita: { mai: 1 } }, { receita: { mai: 2 } })).toBe(false);
        });

        it('revisão em mês já lançado é ignorada', () => {
            const f = calcularForecast(entrada({
                realizado: { jan: { receita: 80, custos: 30, despesas: 20 } },
                revisado: { receita: { jan: 999 } },
            }));
            expect(f.peloRevisado).toBeNull();
        });

        it('valor negativo, não finito ou texto é ignorado; absurdo fica no limite', () => {
            const f = calcularForecast(entrada({
                revisado: { receita: { jan: -5, fev: NaN, mar: Infinity, abr: 'x' as unknown as number, mai: 1e20 } },
            }));
            expect(f.peloRevisado?.receita).toBe(1e12 + 11 * 100);
            const g = calcularForecast(entrada({ revisado: { receita: { jan: -5, fev: NaN } } }));
            expect(g.peloRevisado).toBeNull();
        });

        it('revisado malformado (null, lista, texto) não quebra', () => {
            for (const revisado of [null, [], 'x', { receita: null }, { receita: [1, 2] }]) {
                const f = calcularForecast(entrada({ revisado: revisado as unknown as EntradaDoForecast['revisado'] }));
                expect(f.peloRevisado).toBeNull();
            }
        });
    });

    it('orçamento com valor absurdo não gera NaN nem Infinity', () => {
        const orcamento = orcamentoIgual(100, 40, 30);
        orcamento.fev = { receita: Infinity, custos: NaN, despesas: 1e30 };
        const f = calcularForecast(entrada({ orcamento, realizado: { jan: { receita: 100, custos: 40, despesas: 30 } } }));
        for (const l of [f.realizado, f.peloOrcamento, f.peloRitmo!]) {
            for (const v of Object.values(l)) expect(Number.isFinite(v)).toBe(true);
        }
    });

    it('mês fora da lista não entra', () => {
        const realizado = { jan: { receita: 100, custos: 0, despesas: 0 }, xyz: { receita: 9, custos: 0, despesas: 0 } } as unknown as PorMes<LinhaDoMes | null>;
        const f = calcularForecast(entrada({ realizado }));
        expect(f.mesesLancados).toEqual(['jan' as Month]);
    });
});
