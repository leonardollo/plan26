import { describe, it, expect } from 'vitest';
import { lerNumeroDeTexto } from './lerNumeroDeTexto';

describe('lerNumeroDeTexto: número que chegou como texto na planilha', () => {
  const casos: [string, number, boolean][] = [
    ['1000', 1000, false],
    ['1000,5', 1000.5, false],
    ['1.000,00', 1000, false],
    ['1.000.000,00', 1000000, false],
    ['R$ 1.234,56', 1234.56, false],
    [' 1 234,56 ', 1234.56, false],
    ['1 234,56', 1234.56, false],
    ['1,000.00', 1000, false],
    ['1,234,567.89', 1234567.89, false],
    ['1.000', 1000, true],
    ['1.5', 1.5, false],
    ['10.25', 10.25, false],
    ['1,000', 1, true],
    ['(1.000,00)', -1000, false],
    ['-1.000,00', -1000, false],
    ['12%', 12, false],
    ['1.000.000', 1000000, false],
    ['R$1.234', 1234, true],
  ];
  for (const [texto, valor, ambiguo] of casos) {
    it(`"${texto}" → ${valor}${ambiguo ? ' (ambíguo)' : ''}`, () => {
      expect(lerNumeroDeTexto(texto)).toEqual({ valor, ambiguo });
    });
  }

  for (const texto of ['abc', '', '   ', '1.2.3,4,5', '12abc', '1.00.0', ',5', '1,', '--1', '(1', 'R$', '%']) {
    it(`"${texto}" não lê`, () => expect(lerNumeroDeTexto(texto)).toBeNull());
  }
});
