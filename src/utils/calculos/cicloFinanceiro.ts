import type { InvestmentData2025 } from '../../types';
import { num } from './impostos';

type Prazos = Partial<Pick<InvestmentData2025['workingCapital'], 'prazoMedioRecebimento' | 'prazoMedioEstocagem' | 'prazoMedioPagamento'>>;

/** Prazo gravado: texto ou objeto estragado vale vazio (0); prazo negativo não existe e também vale 0. */
const prazo = (v: unknown) => Math.max(0, num(v));

/**
 * Ciclo financeiro em dias: recebimento + estoque − pagamento, sempre calculado dos três prazos.
 *
 * O `cicloFinanceiro` gravado no plano não é lido: em planos antigos ele não acompanhava os prazos digitados.
 * Nenhum prazo acima de zero = "não informado" (null): o plano nasce com os três em 0, e mostrar
 * "0 dias" diria que a empresa recebe e paga à vista sem ninguém ter dito isso.
 */
export function cicloFinanceiro(prazos: Prazos | null | undefined): number | null {
  const r = prazo(prazos?.prazoMedioRecebimento);
  const e = prazo(prazos?.prazoMedioEstocagem);
  const p = prazo(prazos?.prazoMedioPagamento);
  if (r === 0 && e === 0 && p === 0) return null;
  return r + e - p;
}
