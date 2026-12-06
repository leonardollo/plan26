import type { InvestmentData2025, PrazoDoCiclo } from '../../types';

type Prazos = Partial<Pick<InvestmentData2025['workingCapital'], 'prazoMedioRecebimento' | 'prazoMedioEstocagem' | 'prazoMedioPagamento'>>;

export interface SituacaoDoCiclo {
  /** null = os três prazos ausentes ("não informado"). */
  dias: number | null;
  /** Prazos ausentes quando pelo menos um foi informado: na conta valem 0. */
  faltam: PrazoDoCiclo[];
  /** Os três informados e iguais a 0: recebe e paga à vista, sem estoque (ou ainda não preencheu). */
  tudoAVista: boolean;
}

/**
 * Prazo gravado: ausente (undefined, null, texto vazio ou que não é número, objeto, NaN, infinito) = null.
 * 0 digitado é resposta (à vista / sem estoque). Prazo negativo não existe e vale 0.
 */
function prazoLido(v: unknown): number | null {
  let n: number;
  if (typeof v === 'number') n = v;
  else if (typeof v === 'string' && v.trim() !== '') n = parseFloat(v);
  else return null;
  return Number.isFinite(n) ? Math.max(0, n) : null;
}

/**
 * Ciclo financeiro em dias: recebimento + estoque − pagamento, sempre calculado dos três prazos.
 * O `cicloFinanceiro` gravado no plano não é lido: em planos antigos ele não acompanhava os prazos digitados.
 */
export function situacaoDoCiclo(prazos: Prazos | null | undefined): SituacaoDoCiclo {
  const lidos: [PrazoDoCiclo, number | null][] = [
    ['recebimento', prazoLido(prazos?.prazoMedioRecebimento)],
    ['estocagem', prazoLido(prazos?.prazoMedioEstocagem)],
    ['pagamento', prazoLido(prazos?.prazoMedioPagamento)],
  ];
  const faltam = lidos.filter(([, v]) => v === null).map(([nome]) => nome);
  if (faltam.length === 3) return { dias: null, faltam: [], tudoAVista: false };
  const [r, e, p] = lidos.map(([, v]) => v ?? 0);
  return { dias: r + e - p, faltam, tudoAVista: faltam.length === 0 && r === 0 && e === 0 && p === 0 };
}

export function cicloFinanceiro(prazos: Prazos | null | undefined): number | null {
  return situacaoDoCiclo(prazos).dias;
}

/**
 * Frase que acompanha o número. O plano novo nasce com os três prazos em 0: "0 dias" é verdade para quem
 * vende à vista, mas pode ser só campo não preenchido, e a frase diz as duas coisas.
 */
export function notaDoCiclo(s: SituacaoDoCiclo, ondeInformar: string): string | null {
  if (s.tudoAVista) return `Recebe e paga à vista, sem estoque. Se você ainda não informou os prazos, informe ${ondeInformar}.`;
  if (s.dias !== null && s.faltam.length > 0) return `Falta informar o prazo de ${s.faltam.join(' e o de ')}.`;
  return null;
}
