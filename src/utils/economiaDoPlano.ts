/**
 * A foto da economia que fica no plano (Banco Central) e as frases que a usam nas telas.
 * Os números não são gerados pela IA: vêm da consulta ao Banco Central, no clique em "Atualizar".
 */
import type { EconomiaGuardada, FotoDaEconomia } from '../types';

type Faixa = [number, number];
// As mesmas faixas que a consulta ao Banco Central aceita (services/bancoCentral.ts).
const PERCENTUAL: Faixa = [-50, 200];
const CAMBIO: Faixa = [0.1, 100];
const DIAS_PARA_FICAR_VELHA = 30;
const UM_DIA_MS = 24 * 60 * 60 * 1000;

const ehObjeto = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const numero = (v: unknown, [min, max]: Faixa): number | null =>
    typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : null;
const dataIso = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v) && Number.isFinite(Date.parse(v));

/** A foto gravada, só com o que vale. Sem data válida ou sem nenhum número: ausente (= "não buscado"). */
export function fotoDaEconomiaSegura(v: unknown): FotoDaEconomia | undefined {
    if (!ehObjeto(v) || !dataIso(v.buscadoEm)) return undefined;
    const f = ehObjeto(v.focus) ? v.focus : {};
    // Previsão sem ano conhecido não vale para ano nenhum.
    const ano = typeof f.ano === 'number' && Number.isInteger(f.ano) ? f.ano : null;
    const doFocus = (x: unknown, faixa: Faixa) => (ano === null ? null : numero(x, faixa));
    const foto: FotoDaEconomia = {
        buscadoEm: v.buscadoEm,
        selicHoje: numero(v.selicHoje, PERCENTUAL),
        ipca12m: numero(v.ipca12m, PERCENTUAL),
        dolar: numero(v.dolar, CAMBIO),
        focus: {
            ano,
            ipca: doFocus(f.ipca, PERCENTUAL),
            selic: doFocus(f.selic, PERCENTUAL),
            pib: doFocus(f.pib, PERCENTUAL),
            cambio: doFocus(f.cambio, CAMBIO),
        },
    };
    const algum = [foto.selicHoje, foto.ipca12m, foto.dolar, foto.focus.ipca, foto.focus.selic, foto.focus.pib, foto.focus.cambio]
        .some(x => x !== null);
    return algum ? foto : undefined;
}

/** A foto a gravar no plano a partir da consulta mostrada na tela. */
export function fotoDaConsulta(e: EconomiaGuardada, agora: Date): FotoDaEconomia {
    return {
        buscadoEm: agora.toISOString(),
        selicHoje: e.selic?.valor ?? null,
        ipca12m: e.ipca12m?.valor ?? null,
        dolar: e.dolar?.valor ?? null,
        focus: {
            ano: e.focus?.ano ?? null,
            ipca: e.focus?.ipca?.valor ?? null,
            selic: e.focus?.selic?.valor ?? null,
            pib: e.focus?.pib?.valor ?? null,
            cambio: e.focus?.cambio?.valor ?? null,
        },
    };
}

/** Taxa anual em % → mensal equivalente em % (juro composto: (1 + a)^(1/12) − 1). */
export const selicAoMes = (anualPct: number): number => (Math.pow(1 + anualPct / 100, 1 / 12) - 1) * 100;

/** Foto com mais de 30 dias pede atualização. */
export const fotoVelha = (foto: FotoDaEconomia | undefined, hoje: Date): boolean =>
    !!foto && hoje.getTime() - Date.parse(foto.buscadoEm) > DIAS_PARA_FICAR_VELHA * UM_DIA_MS;

const pct = (v: number, casas: number) => `${v.toLocaleString('pt-BR', { maximumFractionDigits: casas })}%`;

/** Data da foto em DD/MM/AAAA, no fuso de quem olha. */
export const dataDaFoto = (foto: FotoDaEconomia): string => {
    const d = new Date(foto.buscadoEm);
    const dois = (n: number) => String(n).padStart(2, '0');
    return `${dois(d.getDate())}/${dois(d.getMonth() + 1)}/${d.getFullYear()}`;
};

/** O Focus da foto, se for do ano do plano aberto. */
const focusDoAno = (foto: FotoDaEconomia | undefined, anoPlano: number) =>
    foto && foto.focus.ano === anoPlano ? foto.focus : undefined;

/** Ao lado da meta de receita: quanto ela cresce e o que se espera da economia. Sem foto do ano: null. */
export function fraseDaMetaComEconomia(
    metaReceita: number, receitaBase: number, foto: FotoDaEconomia | undefined, anos: { anoPlano: number; anoBase: number },
): string | null {
    const focus = focusDoAno(foto, anos.anoPlano);
    if (!focus || (focus.pib === null && focus.ipca === null)) return null;
    if (!(receitaBase > 0) || !(metaReceita > 0)) return null;
    const crescimento = (metaReceita / receitaBase - 1) * 100;
    const inicio = `Sua meta cresce ${pct(crescimento, 1)} sobre ${anos.anoBase}`;
    if (focus.pib !== null && focus.ipca !== null) {
        return `${inicio}; a economia deve crescer ${pct(focus.pib, 1)} (PIB) com inflação de ${pct(focus.ipca, 1)}.`;
    }
    if (focus.pib !== null) return `${inicio}; a economia deve crescer ${pct(focus.pib, 1)} (PIB).`;
    return `${inicio}; a inflação prevista é de ${pct(focus.ipca!, 1)}.`;
}

/** No juro do empréstimo novo: a Selic prevista como referência. Só texto; não preenche nada. */
export function fraseDaSelicPrevista(foto: FotoDaEconomia | undefined, anoPlano: number): string | null {
    const selic = focusDoAno(foto, anoPlano)?.selic ?? null;
    if (selic === null) return null;
    return `Referência: a Selic prevista para ${anoPlano} é ${pct(selic, 2)} ao ano (${pct(selicAoMes(selic), 2)} ao mês). Bancos cobram acima disso.`;
}

const reais = (v: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);

/** A linha que diz quais números a IA usa: os da foto do plano, não os da tela. */
export function textoDaFotoParaIa(foto: FotoDaEconomia, anoPlano: number): string {
    const f = focusDoAno(foto, anoPlano);
    const partes = [
        foto.selicHoje !== null ? `Selic ${pct(foto.selicHoje, 2)} ao ano` : '',
        foto.ipca12m !== null ? `IPCA dos últimos 12 meses ${pct(foto.ipca12m, 2)}` : '',
        foto.dolar !== null ? `dólar ${reais(foto.dolar)}` : '',
        f?.ipca != null ? `IPCA previsto para ${anoPlano} ${pct(f.ipca, 2)}` : '',
        f?.selic != null ? `Selic prevista para ${anoPlano} ${pct(f.selic, 2)} ao ano` : '',
        f?.pib != null ? `PIB previsto para ${anoPlano} ${pct(f.pib, 2)}` : '',
        f?.cambio != null ? `dólar previsto para ${anoPlano} ${reais(f.cambio)}` : '',
    ].filter(Boolean);
    const data = dataDaFoto(foto).slice(0, 5);
    return partes.length
        ? `A IA do plano usa os números guardados em ${data}: ${partes.join('; ')}.`
        : `A IA do plano usa os números guardados em ${data}, sem nenhum do ano de ${anoPlano}.`;
}

/**
 * A tela mostra algum número que a IA não usa: valor diferente do da foto, ou valor que a foto não tem
 * (atualização parcial deixa o indicador antigo na tela e null na foto). Sem foto: false (a tela diz outra coisa).
 */
export function telaDifereDaFoto(foto: FotoDaEconomia | undefined, tela: EconomiaGuardada | undefined, anoPlano: number): boolean {
    if (!foto || !tela) return false;
    const focusDaTela = tela.focus?.ano === anoPlano ? tela.focus : undefined;
    const focusDaFoto = focusDoAno(foto, anoPlano);
    const pares: [number | undefined, number | null | undefined][] = [
        [tela.selic?.valor, foto.selicHoje], [tela.ipca12m?.valor, foto.ipca12m], [tela.dolar?.valor, foto.dolar],
        [focusDaTela?.ipca?.valor, focusDaFoto?.ipca], [focusDaTela?.selic?.valor, focusDaFoto?.selic],
        [focusDaTela?.pib?.valor, focusDaFoto?.pib], [focusDaTela?.cambio?.valor, focusDaFoto?.cambio],
    ];
    return pares.some(([naTela, naFoto]) => naTela !== undefined && naTela !== naFoto);
}
