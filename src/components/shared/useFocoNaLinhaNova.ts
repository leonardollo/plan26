import { RefObject, useCallback, useEffect, useRef } from 'react';

/**
 * Ao clicar em "+ Adicionar ..." a linha nova nasce depois do clique; este gancho espera ela aparecer
 * e leva o foco para o campo de nome dela (input[data-nome-linha="<grupo>"]).
 * Uso: chame `pedirFoco(grupo)` junto com a ação de adicionar.
 */
export function useFocoNaLinhaNova(escopo: RefObject<HTMLElement | null>) {
    const pendente = useRef<{ grupo: string; antes: number } | null>(null);

    const campos = (grupo: string) => Array.from(escopo.current?.querySelectorAll<HTMLInputElement>(`input[data-nome-linha="${grupo}"]`) ?? []);

    const pedirFoco = useCallback((grupo: string) => {
        pendente.current = { grupo, antes: campos(grupo).length };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Sem lista de dependências de propósito: confere a cada renderização até a linha nova existir.
    useEffect(() => {
        const p = pendente.current;
        if (!p) return;
        const lista = campos(p.grupo);
        if (lista.length > p.antes) {
            pendente.current = null;
            lista[lista.length - 1].focus();
        }
    });

    return pedirFoco;
}
