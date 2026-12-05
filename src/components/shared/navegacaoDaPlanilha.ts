/**
 * Enter numa planilha desce para o mesmo mês (mesma coluna) da próxima linha que tenha campo editável.
 * Devolve false quando não há linha abaixo, para o chamador só tirar o foco.
 */
export function descerUmaLinha(input: HTMLInputElement): boolean {
    const celula = input.closest('td');
    const linha = input.closest('tr');
    const tabela = input.closest('table');
    if (!celula || !linha || !tabela) return false;
    const coluna = celula.cellIndex;
    const linhas = Array.from(tabela.rows);
    for (let i = linhas.indexOf(linha) + 1; i < linhas.length; i++) {
        const alvo = linhas[i].cells[coluna]?.querySelector<HTMLInputElement>('input:not([disabled])');
        if (alvo) {
            alvo.focus();
            return true;
        }
    }
    return false;
}
