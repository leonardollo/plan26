import { MONTHS, Month, CalendarioDoPlano, DataMarcada } from '../../types';

export type { CalendarioDoPlano, DataMarcada };

export const DIAS_POR_SEMANA_PADRAO = 5;
export const HORAS_POR_DIA_PADRAO = 8;
export const MAX_DATAS = 60;
export const MAX_NOME_DA_DATA = 80;

// Conta sempre em UTC: horário de verão e fuso não podem pular nem repetir um dia.
const utc = (ano: number, mes0: number, dia: number) => new Date(Date.UTC(ano, mes0, dia));
const somarDias = (d: Date, n: number) => utc(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + n);
const dois = (n: number) => String(n).padStart(2, '0');
const isoDe = (d: Date) => `${d.getUTCFullYear()}-${dois(d.getUTCMonth() + 1)}-${dois(d.getUTCDate())}`;

/** Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher, calendário gregoriano), à meia-noite UTC. */
export function pascoa(ano: number): Date {
    const a = ano % 19;
    const b = Math.floor(ano / 100);
    const c = ano % 100;
    const d = Math.floor(b / 4);
    const e = b % 4;
    const f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4);
    const k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const mes = Math.floor((h + l - 7 * m + 114) / 31);
    const dia = ((h + l - 7 * m + 114) % 31) + 1;
    return utc(ano, mes - 1, dia);
}

export interface Feriado { data: string; nome: string; facultativo: boolean }

export function feriadosNacionais(ano: number): Feriado[] {
    const fixo = (mes: number, dia: number, nome: string): Feriado => ({ data: `${ano}-${dois(mes)}-${dois(dia)}`, nome, facultativo: false });
    const p = pascoa(ano);
    const movel = (dias: number, nome: string, facultativo: boolean): Feriado => ({ data: isoDe(somarDias(p, dias)), nome, facultativo });
    return [
        fixo(1, 1, 'Confraternização Universal'),
        movel(-48, 'Carnaval (segunda)', true),
        movel(-47, 'Carnaval (terça)', true),
        movel(-2, 'Sexta-feira Santa', false),
        fixo(4, 21, 'Tiradentes'),
        fixo(5, 1, 'Dia do Trabalho'),
        movel(60, 'Corpus Christi', true),
        fixo(9, 7, 'Independência'),
        fixo(10, 12, 'Nossa Senhora Aparecida'),
        fixo(11, 2, 'Finados'),
        fixo(11, 15, 'Proclamação da República'),
        // Feriado nacional desde 2024 (Lei 14.759/2023).
        fixo(11, 20, 'Consciência Negra'),
        fixo(12, 25, 'Natal'),
    ];
}

/** n-ésimo dia da semana (0 = domingo) do mês; mes0 de 0 a 11. */
const enesimo = (ano: number, mes0: number, diaDaSemana: number, n: number) => {
    const primeiro = utc(ano, mes0, 1).getUTCDay();
    return utc(ano, mes0, 1 + ((diaDaSemana - primeiro + 7) % 7) + (n - 1) * 7);
};

export function datasDoComercio(ano: number): { data: string; nome: string }[] {
    return [
        { data: `${ano}-03-15`, nome: 'Dia do Consumidor' },
        { data: isoDe(enesimo(ano, 4, 0, 2)), nome: 'Dia das Mães' },
        { data: `${ano}-06-12`, nome: 'Dia dos Namorados' },
        { data: isoDe(enesimo(ano, 7, 0, 2)), nome: 'Dia dos Pais' },
        { data: `${ano}-10-12`, nome: 'Dia das Crianças' },
        // A sexta depois da 4ª quinta (Ação de Graças): quando 1/11 é sexta, é a 5ª sexta, não a 4ª.
        { data: isoDe(somarDias(enesimo(ano, 10, 4, 4), 1)), nome: 'Black Friday' },
        { data: `${ano}-12-25`, nome: 'Natal' },
    ];
}

const DATA_ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
/** AAAA-MM-DD de um dia que existe (30/2 não passa). */
export const dataValida = (v: unknown): v is string => {
    if (typeof v !== 'string') return false;
    const m = DATA_ISO.exec(v);
    if (!m) return false;
    const d = utc(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return isoDe(d) === v;
};

const inteiroEntre = (v: unknown, min: number, max: number): number | null =>
    typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? v : null;
const ehObjeto = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Uma data do aluno que vale: dia que existe, nome aparado (até 80), tipo desconhecido vira "data" (não desconta). */
export function dataMarcadaSegura(v: unknown): DataMarcada | null {
    if (!ehObjeto(v) || !dataValida(v.data) || typeof v.nome !== 'string') return null;
    const nome = v.nome.trim().slice(0, MAX_NOME_DA_DATA);
    if (nome === '') return null;
    const id = typeof v.id === 'string' && v.id !== '' ? v.id.slice(0, 64) : `${v.data}-${nome}`;
    return { id, data: v.data, nome, tipo: v.tipo === 'feriado' ? 'feriado' : 'data' };
}

/**
 * O calendário salvo só com o que vale. Número fora da faixa volta ao padrão; datas inválidas saem; até 60.
 * Nada que pareça um calendário: undefined, como num plano que nunca abriu a tela.
 * A economia guardada é validada à parte (services/bancoCentral), por quem a lê.
 */
export function calendarioSeguro(v: unknown): CalendarioDoPlano | undefined {
    if (!ehObjeto(v)) return undefined;
    const datas = (Array.isArray(v.datas) ? v.datas : [])
        .map(dataMarcadaSegura)
        .filter((d): d is DataMarcada => d !== null)
        .slice(0, MAX_DATAS);
    return {
        diasPorSemana: inteiroEntre(v.diasPorSemana, 1, 7) ?? DIAS_POR_SEMANA_PADRAO,
        horasPorDia: typeof v.horasPorDia === 'number' && Number.isFinite(v.horasPorDia) && v.horasPorDia >= 1 && v.horasPorDia <= 24
            ? v.horasPorDia : HORAS_POR_DIA_PADRAO,
        contarPontosFacultativos: v.contarPontosFacultativos === true,
        datas,
        ...(v.economia !== undefined ? { economia: v.economia as CalendarioDoPlano['economia'] } : {}),
    };
}

/** Dias da semana (0 = domingo) em que a empresa abre: os N primeiros a partir de segunda. */
const diasDeFuncionamento = (n: number): Set<number> => new Set([1, 2, 3, 4, 5, 6, 0].slice(0, n));

/** Datas (AAAA-MM-DD) que não contam como dia útil no ano: um Set, então data marcada duas vezes conta uma. */
function folgasDoAno(ano: number, cal: Partial<CalendarioDoPlano> | undefined): Set<string> {
    const folgas = new Set<string>();
    const contarFacultativos = cal?.contarPontosFacultativos === true;
    feriadosNacionais(ano).forEach(f => { if (!f.facultativo || contarFacultativos) folgas.add(f.data); });
    (Array.isArray(cal?.datas) ? cal.datas : []).forEach(d => {
        const ok = dataMarcadaSegura(d);
        if (ok && ok.tipo === 'feriado' && ok.data.startsWith(`${ano}-`)) folgas.add(ok.data);
    });
    return folgas;
}

const regras = (cal: Partial<CalendarioDoPlano> | undefined) =>
    diasDeFuncionamento(inteiroEntre(cal?.diasPorSemana, 1, 7) ?? DIAS_POR_SEMANA_PADRAO);

/** Dias úteis de um intervalo do mês (dia inicial e final inclusive). */
function contar(ano: number, mes0: number, de: number, ate: number, abre: Set<number>, folgas: Set<string>): number {
    let n = 0;
    for (let dia = de; dia <= ate; dia++) {
        const d = utc(ano, mes0, dia);
        if (abre.has(d.getUTCDay()) && !folgas.has(isoDe(d))) n++;
    }
    return n;
}
const ultimoDia = (ano: number, mes0: number) => utc(ano, mes0 + 1, 0).getUTCDate();

/** Dias úteis de cada mês do ano: dias de funcionamento menos feriados que caem neles. */
export function diasUteisPorMes(ano: number, cal: Partial<CalendarioDoPlano> | undefined): Record<Month, number> {
    const abre = regras(cal);
    const folgas = folgasDoAno(ano, cal);
    return MONTHS.reduce((acc, m, i) => ({ ...acc, [m]: contar(ano, i, 1, ultimoDia(ano, i), abre, folgas) }), {} as Record<Month, number>);
}

/** Dias úteis de hoje (inclusive) ao fim do mês de hoje, pela data local de quem usa. */
export function diasUteisRestantes(hoje: Date, cal: Partial<CalendarioDoPlano> | undefined): number {
    const ano = hoje.getFullYear();
    const mes0 = hoje.getMonth();
    return contar(ano, mes0, hoje.getDate(), ultimoDia(ano, mes0), regras(cal), folgasDoAno(ano, cal));
}
