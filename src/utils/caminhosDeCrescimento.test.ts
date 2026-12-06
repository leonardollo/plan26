import { describe, expect, it } from 'vitest';
import { caminhosGuardados, guardarCaminho, MAX_CAMINHOS_GUARDADOS, removerCaminho, validarCaminhosDeCrescimento } from './caminhosDeCrescimento';

const acao = (what: string) => ({ what, why: 'p', who: 'Sócio', when: 'Março', where: '', how: '', howMuch: 1000, category: 'Comercial', priority: 'Alta', expectedResult: '' });
const caminho = (x: Record<string, unknown> = {}) => ({
    nome: 'Vender mais para noivas', tipo: 'vender mais para quem já compra', porQue: 'Elas voltam', oQuePrecisa: 'Agenda', risco: 'Sazonal',
    acoes: [acao('Ligar para as noivas')], ...x,
});

describe('validarCaminhosDeCrescimento', () => {
    it('caminho válido passa com os campos da tela e as ações pela validação de sempre', () => {
        const [c] = validarCaminhosDeCrescimento({ caminhos: [caminho()] });
        expect(c).toMatchObject({ nome: 'Vender mais para noivas', tipo: 'vender mais para quem já compra', porQue: 'Elas voltam', oQuePrecisa: 'Agenda', risco: 'Sazonal' });
        expect(c.acoes).toHaveLength(1);
        expect(c.acoes[0]).toMatchObject({ what: 'Ligar para as noivas', category: 'Comercial' });
    });

    it('até 3 caminhos válidos (os inválidos saem antes de cortar) e até 4 ações por caminho', () => {
        const lista = [
            caminho({ nome: '' }), caminho({ tipo: 'outro tipo' }), null, 'x',
            caminho({ nome: 'A', acoes: [acao(''), ...['1', '2', '3', '4', '5'].map(acao)] }),
            caminho({ nome: 'B', tipo: 'novo mercado' }), caminho({ nome: 'C', tipo: 'novo produto ou serviço' }), caminho({ nome: 'D' }),
        ];
        const r = validarCaminhosDeCrescimento({ caminhos: lista });
        expect(r.map(c => c.nome)).toEqual(['A', 'B', 'C']);
        expect(r[0].acoes.map(a => a.what)).toEqual(['1', '2', '3', '4']);
    });

    it('texto longo cortado; resposta estragada vira lista vazia', () => {
        const [c] = validarCaminhosDeCrescimento({ caminhos: [caminho({ nome: 'n'.repeat(300), risco: 'r'.repeat(900), acoes: 'x' })] });
        expect(c.nome).toHaveLength(120);
        expect(c.risco).toHaveLength(500);
        expect(c.acoes).toEqual([]);
        for (const x of [null, 'x', [], { caminhos: 'x' }]) expect(validarCaminhosDeCrescimento(x)).toEqual([]);
    });
});

describe('caminhos guardados', () => {
    const base = { nome: 'A', tipo: 'novo mercado' as const, porQue: 'p', oQuePrecisa: 'o', risco: 'r' };

    it('guardar grava só o texto do caminho (sem as ações), com a data; o mesmo caminho não repete', () => {
        const uma = guardarCaminho(undefined, { ...base, acoes: [] } as any, '2026-12-06T10:00:00Z');
        expect(uma).toEqual([{ ...base, guardadoEm: '2026-12-06T10:00:00Z' }]);
        expect(guardarCaminho(uma, base, 'depois')).toBe(uma);
    });

    it(`para em ${MAX_CAMINHOS_GUARDADOS}: o sétimo não entra`, () => {
        let lista = undefined as ReturnType<typeof guardarCaminho> | undefined;
        for (let i = 0; i < 7; i++) lista = guardarCaminho(lista, { ...base, nome: `C${i}` }, 'x');
        expect(lista).toHaveLength(6);
        expect(lista!.map(c => c.nome)).not.toContain('C6');
    });

    it('remover tira só aquele; lista gravada estragada abre limpa', () => {
        const lista = guardarCaminho(guardarCaminho(undefined, base, 'x'), { ...base, nome: 'B' }, 'x');
        expect(removerCaminho(lista, base).map(c => c.nome)).toEqual(['B']);
        expect(caminhosGuardados('texto')).toEqual([]);
        expect(caminhosGuardados([{ nome: '' }, null, { ...base, tipo: 'x' }, { ...base, guardadoEm: 'y' }])).toEqual([{ ...base, guardadoEm: 'y' }]);
    });
});
