import type { GrupoDaPesquisa, ItemDaPesquisa, ItemDaPesquisaGuardado } from '../types';

// A pesquisa traz texto de páginas da web: é texto de terceiro. Só entra item com fonte http/https (origem + caminho), texto curto
// numa linha só, e o plano guarda no máximo MAX_GUARDADOS itens.

export const GRUPOS_DA_PESQUISA: readonly GrupoDaPesquisa[] = ['mercado', 'concorrentes', 'ferramentas'];
export const MAX_GUARDADOS = 30;
const MAX_TITULO = 200;
const MAX_RESUMO = 400;
const MAX_NOME_DA_FONTE = 100;
const MAX_URL = 2000;
const MAX_FONTE = 200;

/** Texto livre numa linha só e curto; o que não é texto vira vazio. \s cobre \r, \n e os separadores do Unicode. */
export const linhaCurta = (valor: unknown, max = 300): string =>
    typeof valor === 'string' ? valor.replace(/\s+/g, ' ').trim().slice(0, max) : '';

/**
 * A fonte como origem + caminho, se for http ou https e bem formada; senão null (javascript:, data:, texto solto...).
 * Query e fragmento saem: podem carregar dado do plano para fora. Com usuário ou senha, ou passando de
 * MAX_FONTE caracteres já sem a query, é descartada.
 */
export const fonteSegura = (valor: unknown): string | null => {
    if (typeof valor !== 'string' || valor.length > MAX_URL) return null;
    try {
        const url = new URL(valor.trim());
        if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
        if (url.username || url.password) return null;
        const limpa = `${url.origin}${url.pathname}`;
        return limpa.length <= MAX_FONTE ? limpa : null;
    } catch {
        return null;
    }
};

/** Um item da resposta da IA, limpo; null quando falta título ou a fonte não é http/https. */
export const itemDaPesquisa = (grupo: GrupoDaPesquisa, bruto: unknown): ItemDaPesquisa | null => {
    if (!bruto || typeof bruto !== 'object') return null;
    const b = bruto as Record<string, unknown>;
    const fonte = fonteSegura(b.fonte);
    const titulo = linhaCurta(b.titulo, MAX_TITULO);
    if (!fonte || !titulo) return null;
    return {
        grupo,
        titulo,
        resumo: linhaCurta(b.resumo, MAX_RESUMO),
        fonte,
        nomeDaFonte: linhaCurta(b.nomeDaFonte, MAX_NOME_DA_FONTE) || new URL(fonte).hostname,
    };
};

/** A lista guardada no plano, só com o que vale (plano antigo ou dado estragado: lista vazia). */
export const pesquisaGuardada = (lista: unknown): ItemDaPesquisaGuardado[] => {
    if (!Array.isArray(lista)) return [];
    const limpa: ItemDaPesquisaGuardado[] = [];
    for (const bruto of lista) {
        const grupo = bruto && typeof bruto === 'object' ? (bruto as { grupo?: unknown }).grupo : undefined;
        if (!GRUPOS_DA_PESQUISA.includes(grupo as GrupoDaPesquisa)) continue;
        const item = itemDaPesquisa(grupo as GrupoDaPesquisa, bruto);
        if (!item) continue;
        const guardadoEm = linhaCurta((bruto as { guardadoEm?: unknown }).guardadoEm, 40);
        limpa.push({ ...item, guardadoEm });
        if (limpa.length >= MAX_GUARDADOS) break;
    }
    return limpa;
};

export const mesmoItem = (a: Pick<ItemDaPesquisa, 'fonte' | 'titulo'>, b: Pick<ItemDaPesquisa, 'fonte' | 'titulo'>) =>
    a.fonte === b.fonte && a.titulo === b.titulo;

/** Guarda um item; repetido ou com a lista cheia, a lista fica como estava. */
export const guardarItem = (lista: unknown, item: ItemDaPesquisa, agora: string): ItemDaPesquisaGuardado[] => {
    const atual = pesquisaGuardada(lista);
    const limpo = itemDaPesquisa(item.grupo, item);
    if (!limpo || atual.length >= MAX_GUARDADOS || atual.some(g => mesmoItem(g, limpo))) return atual;
    return [...atual, { ...limpo, guardadoEm: agora }];
};

export const removerItem = (lista: unknown, item: Pick<ItemDaPesquisa, 'fonte' | 'titulo'>): ItemDaPesquisaGuardado[] =>
    pesquisaGuardada(lista).filter(g => !mesmoItem(g, item));
