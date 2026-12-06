import type { AcaoSugerida } from '../types';

const LIMITE_DA_LINHA = 500;
// Teto de segurança para texto colado enorme; o lote mostrado na tela é outro (LOTE_DE_LINHAS), aplicado depois
// de tirar as já aceitas e as ignoradas, senão a 16ª linha nunca apareceria.
const MAXIMO_DE_LINHAS = 200;
/** Quantas linhas pendentes a tela mostra de cada vez. */
export const LOTE_DE_LINHAS = 15;

// "- ", "• ", "* ", "1. ", "2) " no começo da linha são marcadores de lista, não parte da ação.
const semMarcador = (linha: string) => linha.replace(/^\s*(?:[-•*]+|\d+[.)])\s*/, '').trim();
const comparavel = (v: unknown) => (typeof v === 'string' ? v.trim().toLowerCase() : '');

/** As linhas não vazias do texto "Ações Estratégicas" do cenário, sem marcador de lista e sem repetir (até 200). */
export function linhasDasAcoesDoCenario(texto: unknown): string[] {
    if (typeof texto !== 'string') return [];
    const linhas: string[] = [];
    for (const bruta of texto.split(/\r?\n/)) {
        const linha = semMarcador(bruta).slice(0, LIMITE_DA_LINHA);
        if (!linha || linhas.some(l => comparavel(l) === comparavel(linha))) continue;
        linhas.push(linha);
        if (linhas.length >= MAXIMO_DE_LINHAS) break;
    }
    return linhas;
}

/** A linha já virou ação: existe ação no plano com o mesmo "o quê" (sem diferença de espaços e maiúsculas). */
export const linhaJaEstaNoPlano = (linha: string, acoes: unknown): boolean =>
    (Array.isArray(acoes) ? acoes : []).some(a => a && typeof a === 'object' && comparavel((a as { what?: unknown }).what) === comparavel(linha));

/** A proposta que a linha vira: o quê = a linha; categoria Estratégico, prioridade Média; o resto em branco. */
export const acaoDaLinha = (linha: string): AcaoSugerida => ({
    what: linha, why: '', who: '', when: '', where: '', how: '', howMuch: null,
    category: 'Estratégico', priority: 'Média', expectedResult: '',
});
