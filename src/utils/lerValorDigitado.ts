/**
 * Valor digitado num campo, no jeito brasileiro ou no americano: "1.200.000,50", "1,200,000.50", "1500000.50".
 * O leitor da planilha (importarPlanilha) decide o formato pela coluna inteira; aqui há um número só, então:
 * - vírgula e ponto: o último separador é o decimal;
 * - só vírgulas: uma vírgula seguida de 1 ou 2 dígitos no fim é decimal; senão são milhares;
 * - só pontos: um ponto seguido de 1 ou 2 dígitos no fim é decimal; senão são milhares.
 * Vazio ou sem dígito → null.
 */
export function lerValorDigitado(texto: string): number | null {
    const s = texto.replace(/[^\d.,]/g, '');
    if (!/\d/.test(s)) return null;
    const ultimaVirgula = s.lastIndexOf(',');
    const ultimoPonto = s.lastIndexOf('.');
    let limpo: string;
    if (ultimaVirgula >= 0 && ultimoPonto >= 0) {
        const decimal = ultimaVirgula > ultimoPonto ? ',' : '.';
        const milhar = decimal === ',' ? '.' : ',';
        limpo = s.split(milhar).join('').replace(decimal, '.');
    } else if (ultimaVirgula >= 0 || ultimoPonto >= 0) {
        const sep = ultimaVirgula >= 0 ? ',' : '.';
        const partes = s.split(sep);
        const ehDecimal = partes.length === 2 && /^\d{1,2}$/.test(partes[1]);
        limpo = ehDecimal ? partes.join('.') : partes.join('');
    } else {
        limpo = s;
    }
    const n = parseFloat(limpo);
    return Number.isFinite(n) ? n : null;
}
