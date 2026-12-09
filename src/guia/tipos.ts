import { View } from '../types';

/** Um ponto da tela que o guia ilumina e explica. O guia só mostra: nunca preenche nem grava. */
export interface PassoDoGuia {
    /** Seletor CSS do ponto na tela, de preferência `[data-guia="..."]`. */
    alvo: string;
    /**
     * Seletor de uma aba ou caixa que precisa estar aberta para o ponto aparecer. O guia só clica nela se for
     * mesmo uma aba ou caixa (ver `podeAbrir`): nunca num botão que grava, apaga ou chama a IA.
     * Caixa dentro de aba: uma lista, de fora para dentro (primeiro a aba, depois a caixa).
     */
    abrir?: string | string[];
    titulo: string;
    paraQueServe: string;
    comoPreencher?: string;
    exemplo?: string;
}

export interface RoteiroDaTela {
    tela: View;
    /** Nome da tela como aparece no menu. */
    titulo: string;
    passos: PassoDoGuia[];
}
