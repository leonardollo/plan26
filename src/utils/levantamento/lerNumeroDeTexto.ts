/**
 * Número que chegou como TEXTO numa célula numérica do levantamento (colado de outro sistema, Excel em
 * outro idioma). Mais estrito que `lerValorDigitado`: aqui texto com letra não vira número, e "1,000"
 * (só vírgula, três casas) é decimal brasileiro (1), não milhar. Os casos que dá para ler dos dois jeitos
 * voltam com `ambiguo`, para a prévia pedir conferência.
 *
 * - vírgula e ponto juntos: o último é o decimal ("1.000,00" e "1,000.00" → 1000);
 * - só pontos: um ponto com 3 dígitos depois é milhar brasileiro ("1.000" → 1000, ambíguo); com 1, 2 ou
 *   4+ dígitos é decimal ("1.5"); vários pontos em grupos de 3 são milhar ("1.000.000");
 * - só vírgula: uma vírgula é decimal ("1000,5"; "1,000" → 1, ambíguo); várias em grupos de 3 são milhar;
 * - "R$", espaços e "%" saem; "-1.000,00" e "(1.000,00)" são negativos.
 */
export interface NumeroLido {
  valor: number;
  ambiguo: boolean;
}

/** Inteiro com separador de milhar: 1 a 3 dígitos e depois grupos de exatamente 3. */
const milharValido = (partes: string[]) => /^\d{1,3}$/.test(partes[0]) && partes.slice(1).every((p) => /^\d{3}$/.test(p));

function semSinal(s: string): NumeroLido | null {
  if (!/^\d[\d.,]*$/.test(s) || !/\d$/.test(s)) return null;
  const temVirgula = s.includes(',');
  const temPonto = s.includes('.');
  if (temVirgula && temPonto) {
    const decimal = s.lastIndexOf(',') > s.lastIndexOf('.') ? ',' : '.';
    const milhar = decimal === ',' ? '.' : ',';
    const [inteiro, fracao, ...resto] = s.split(decimal);
    if (resto.length || inteiro.includes(decimal) || fracao.includes(milhar) || !milharValido(inteiro.split(milhar))) return null;
    return { valor: Number(`${inteiro.split(milhar).join('')}.${fracao}`), ambiguo: false };
  }
  if (temVirgula || temPonto) {
    const sep = temVirgula ? ',' : '.';
    const partes = s.split(sep);
    if (partes.length > 2) return milharValido(partes) ? { valor: Number(partes.join('')), ambiguo: false } : null;
    const [inteiro, fracao] = partes;
    if (fracao.length === 3 && /^\d{1,3}$/.test(inteiro)) {
      // "1.000" e "1,000": o jeito brasileiro decide (ponto é milhar, vírgula é decimal), com aviso
      return { valor: sep === '.' ? Number(inteiro + fracao) : Number(`${inteiro}.${fracao}`), ambiguo: true };
    }
    return { valor: Number(`${inteiro}.${fracao}`), ambiguo: false };
  }
  return { valor: Number(s), ambiguo: false };
}

export function lerNumeroDeTexto(texto: string): NumeroLido | null {
  let s = String(texto ?? '').replace(/[\s  ]/g, '').replace(/^R\$/i, '').replace(/%$/, '');
  let negativo = false;
  if (/^\(.*\)$/.test(s)) {
    negativo = true;
    s = s.slice(1, -1);
  } else if (s.startsWith('-')) {
    negativo = true;
    s = s.slice(1);
  }
  s = s.replace(/^R\$/i, '');
  const lido = semSinal(s);
  if (!lido || !Number.isFinite(lido.valor)) return null;
  return { valor: negativo ? -lido.valor || 0 : lido.valor, ambiguo: lido.ambiguo };
}
