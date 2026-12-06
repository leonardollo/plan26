import type { AcaoSugerida, CaminhoDeCrescimentoGuardado, TipoDeCaminho } from '../types';
import { validarAcoesSugeridas } from './acoesSugeridas';

// A resposta da IA é texto de terceiro: só passa o que a tela mostra, com limite. Nada entra no plano sem clique.
export const TIPOS_DE_CAMINHO: readonly TipoDeCaminho[] = [
    'vender mais para quem já compra', 'novos clientes no mercado atual', 'novo produto ou serviço', 'novo mercado',
];
export const MAX_CAMINHOS = 3;
export const MAX_ACOES_POR_CAMINHO = 4;
export const MAX_CAMINHOS_GUARDADOS = 6;
const LIMITE_DO_NOME = 120;
const LIMITE_DO_TEXTO = 500;

export interface CaminhoDeCrescimento {
    nome: string;
    tipo: TipoDeCaminho;
    porQue: string;
    oQuePrecisa: string;
    risco: string;
    acoes: AcaoSugerida[];
}

const texto = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/** O texto do caminho (sem as ações), limpo; null sem nome ou com tipo fora da lista. */
const textoDoCaminho = (v: unknown): Omit<CaminhoDeCrescimento, 'acoes'> | null => {
    if (!v || typeof v !== 'object') return null;
    const c = v as Record<string, unknown>;
    const nome = texto(c.nome, LIMITE_DO_NOME);
    if (!nome || !TIPOS_DE_CAMINHO.includes(c.tipo as TipoDeCaminho)) return null;
    return {
        nome, tipo: c.tipo as TipoDeCaminho,
        porQue: texto(c.porQue, LIMITE_DO_TEXTO), oQuePrecisa: texto(c.oQuePrecisa, LIMITE_DO_TEXTO), risco: texto(c.risco, LIMITE_DO_TEXTO),
    };
};

/** Até 3 caminhos válidos (os inválidos saem antes do corte), cada um com até 4 ações já validadas. */
export function validarCaminhosDeCrescimento(resposta: unknown): CaminhoDeCrescimento[] {
    const lista = resposta && typeof resposta === 'object' ? (resposta as { caminhos?: unknown }).caminhos : null;
    if (!Array.isArray(lista)) return [];
    const saida: CaminhoDeCrescimento[] = [];
    for (const item of lista) {
        if (saida.length >= MAX_CAMINHOS) break;
        const base = textoDoCaminho(item);
        if (!base) continue;
        const acoes = validarAcoesSugeridas((item as { acoes?: unknown }).acoes).slice(0, MAX_ACOES_POR_CAMINHO);
        saida.push({ ...base, acoes });
    }
    return saida;
}

const mesmoCaminho = (a: Pick<CaminhoDeCrescimento, 'nome' | 'tipo'>, b: Pick<CaminhoDeCrescimento, 'nome' | 'tipo'>) =>
    a.nome === b.nome && a.tipo === b.tipo;

/** A lista gravada, limpa: só caminhos com nome e tipo válidos, até 6 (o que veio estragado fica de fora). */
export function caminhosGuardados(v: unknown): CaminhoDeCrescimentoGuardado[] {
    if (!Array.isArray(v)) return [];
    const saida: CaminhoDeCrescimentoGuardado[] = [];
    for (const item of v) {
        if (saida.length >= MAX_CAMINHOS_GUARDADOS) break;
        const base = textoDoCaminho(item);
        if (!base) continue;
        saida.push({ ...base, guardadoEm: texto((item as { guardadoEm?: unknown }).guardadoEm, 40) });
    }
    return saida;
}

/**
 * Guarda o texto do caminho (nunca as ações: elas entram uma a uma no Plano de Ação). Repetido ou com a lista
 * cheia, devolve a mesma lista: nada muda e nada é gravado.
 */
export function guardarCaminho(
    lista: CaminhoDeCrescimentoGuardado[] | undefined,
    caminho: Omit<CaminhoDeCrescimento, 'acoes'> & { acoes?: unknown },
    agora: string,
): CaminhoDeCrescimentoGuardado[] {
    const atual = lista ?? [];
    const base = textoDoCaminho(caminho);
    if (!base || atual.length >= MAX_CAMINHOS_GUARDADOS || atual.some(c => mesmoCaminho(c, base))) return atual;
    return [...atual, { ...base, guardadoEm: agora }];
}

export function removerCaminho(lista: CaminhoDeCrescimentoGuardado[] | undefined, caminho: Pick<CaminhoDeCrescimento, 'nome' | 'tipo'>): CaminhoDeCrescimentoGuardado[] {
    return (lista ?? []).filter(c => !mesmoCaminho(c, caminho));
}
