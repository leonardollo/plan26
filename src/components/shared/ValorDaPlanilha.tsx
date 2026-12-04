import React from 'react';

const fmt = (n: number, casas: number) =>
    new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: casas }).format(n);

/** Texto inteiro e texto curto de um valor da planilha (mês): inteiro com pontos; de 1 milhão em diante o curto é "1,23 mi". */
export function textosDoValor(n: number): { cheio: string; curto: string } {
    const cheio = fmt(n, Math.abs(n) >= 1000 ? 0 : 2);
    const curto = Math.abs(n) >= 1_000_000 ? `${new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n / 1_000_000)} mi` : cheio;
    return { cheio, curto };
}

/** Valor exato (com centavos) para o title quando o que se vê foi arredondado ou encurtado. */
export const valorExato = (n: number) => fmt(n, 2);

/**
 * Mostra o valor inteiro quando a tabela é larga e compacto quando é estreita. A escolha é do CSS
 * (container query do Tailwind no `@container` da caixa da tabela), sem medir nada por JavaScript.
 */
export const LARGURA_PARA_VALOR_INTEIRO = '1150px';

export const ValorDaPlanilha: React.FC<{ valor: number | null | undefined; className?: string }> = ({ valor, className = '' }) => {
    if (valor === null || valor === undefined || isNaN(valor)) return <span className={className}>-</span>;
    const { cheio, curto } = textosDoValor(valor);
    const arredondado = Math.abs(valor) >= 1000 && !Number.isInteger(valor);
    const title = arredondado || curto !== cheio ? valorExato(valor) : undefined;
    return (
        <span className={`tabular-nums whitespace-nowrap ${className}`} title={title}>
            {curto === cheio ? cheio : (
                <>
                    <span className="hidden @[1150px]:inline">{cheio}</span>
                    <span className="@[1150px]:hidden">{curto}</span>
                </>
            )}
        </span>
    );
};

/** Total da linha: sem "R$" e sem centavos, nunca compacto. */
export const TotalDaPlanilha: React.FC<{ valor: number }> = ({ valor }) => (
    <span className="tabular-nums whitespace-nowrap" title={Number.isInteger(valor) ? undefined : valorExato(valor)}>{fmt(valor, 0)}</span>
);

export const semRS = (texto: string) => texto.replace(/^R\$\s?/, '');
