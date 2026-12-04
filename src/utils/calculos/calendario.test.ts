import { describe, it, expect } from 'vitest';
import { MONTHS } from '../../types';
import {
    calendarioSeguro, datasDoComercio, diasUteisPorMes, diasUteisRestantes, feriadosNacionais, pascoa,
} from './calendario';

const iso = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
const total = (r: Record<string, number>) => MONTHS.reduce((s, m) => s + r[m], 0);
const dataDe = (lista: { data: string; nome: string }[], nome: RegExp) => lista.find(f => nome.test(f.nome))?.data;

// Contados à mão no calendário de 2027 (`cal 2027`), segunda a sexta, menos os feriados nacionais que caem
// em dia de semana. 1/5 (sábado), 20/11 (sábado) e 25/12 (sábado) não descontam.
const UTEIS_2027_5_DIAS = {
    jan: 20, // 21 − 1/1 (sexta)
    fev: 20, // 20; Carnaval (8 e 9) é ponto facultativo
    mar: 22, // 23 − Sexta-feira Santa 26/3
    abr: 21, // 22 − Tiradentes 21/4 (quarta)
    mai: 21, // 21; 1/5 é sábado; Corpus Christi (27/5) é ponto facultativo
    jun: 22,
    jul: 22,
    ago: 22,
    set: 21, // 22 − 7/9 (terça)
    out: 20, // 21 − 12/10 (terça)
    nov: 20, // 22 − 2/11 (terça) − 15/11 (segunda); 20/11 é sábado
    dez: 23, // 23; 25/12 é sábado
};

describe('pascoa', () => {
    it('datas conhecidas', () => {
        expect(iso(pascoa(2027))).toBe('2027-03-28');
        expect(iso(pascoa(2026))).toBe('2026-04-05');
        expect(iso(pascoa(2024))).toBe('2024-03-31');
    });
});

describe('feriadosNacionais', () => {
    it('2027: fixos, Sexta-feira Santa, e Carnaval e Corpus Christi como facultativos', () => {
        const f = feriadosNacionais(2027);
        const datas = f.filter(x => !x.facultativo).map(x => x.data);
        expect(datas).toEqual(expect.arrayContaining([
            '2027-01-01', '2027-03-26', '2027-04-21', '2027-05-01', '2027-09-07', '2027-10-12',
            '2027-11-02', '2027-11-15', '2027-11-20', '2027-12-25',
        ]));
        expect(datas).toHaveLength(10);
        expect(f.filter(x => x.facultativo).map(x => x.data).sort()).toEqual(['2027-02-08', '2027-02-09', '2027-05-27']);
    });

    it('2024 (bissexto, Páscoa em março): Carnaval 12 e 13/2, Sexta-feira Santa 29/3, Corpus Christi 30/5', () => {
        const f = feriadosNacionais(2024);
        expect(f.filter(x => /Carnaval/.test(x.nome)).map(x => x.data).sort()).toEqual(['2024-02-12', '2024-02-13']);
        expect(dataDe(f, /Sexta-feira Santa/)).toBe('2024-03-29');
        expect(dataDe(f, /Corpus Christi/)).toBe('2024-05-30');
    });
});

describe('datasDoComercio', () => {
    it('2027', () => {
        const d = datasDoComercio(2027);
        expect(dataDe(d, /Consumidor/)).toBe('2027-03-15');
        expect(dataDe(d, /Mães/)).toBe('2027-05-09');
        expect(dataDe(d, /Namorados/)).toBe('2027-06-12');
        expect(dataDe(d, /Pais/)).toBe('2027-08-08');
        expect(dataDe(d, /Crianças/)).toBe('2027-10-12');
        expect(dataDe(d, /Black Friday/)).toBe('2027-11-26');
        expect(dataDe(d, /Natal/)).toBe('2027-12-25');
    });

    it('Black Friday é a sexta depois da 4ª quinta: em 2024 (1/11 numa sexta), 29/11', () => {
        expect(dataDe(datasDoComercio(2024), /Black Friday/)).toBe('2024-11-29');
    });
});

describe('diasUteisPorMes', () => {
    it('2027, segunda a sexta: mês a mês e 254 no ano', () => {
        const r = diasUteisPorMes(2027, { diasPorSemana: 5 });
        expect(r).toEqual(UTEIS_2027_5_DIAS);
        expect(total(r)).toBe(254);
    });

    it('sem calendário: o padrão (5 dias, sem pontos facultativos)', () => {
        expect(diasUteisPorMes(2027, undefined)).toEqual(UTEIS_2027_5_DIAS);
        expect(diasUteisPorMes(2027, {})).toEqual(UTEIS_2027_5_DIAS);
    });

    it('contando Carnaval e Corpus Christi como folga: fevereiro 18, maio 20, ano 251', () => {
        const r = diasUteisPorMes(2027, { contarPontosFacultativos: true });
        expect(r.fev).toBe(18);
        expect(r.mai).toBe(20);
        expect(total(r)).toBe(251);
    });

    it('6 dias (segunda a sábado): feriado no sábado passa a descontar', () => {
        const r = diasUteisPorMes(2027, { diasPorSemana: 6 });
        expect(r.jan).toBe(25); // 20 + 5 sábados
        expect(r.mai).toBe(25); // 21 + 5 sábados − 1/5
        expect(r.nov).toBe(23); // 20 + 4 sábados − 20/11
        expect(r.dez).toBe(26); // 23 + 4 sábados − 25/12
    });

    it('7 dias: todos os dias do mês menos os feriados', () => {
        const r = diasUteisPorMes(2027, { diasPorSemana: 7 });
        expect(r.jan).toBe(30);
        expect(r.fev).toBe(28);
        expect(r.set).toBe(29);
        expect(r.nov).toBe(27); // 30 − 2/11, 15/11, 20/11
    });

    it('menos de 5 dias: os primeiros N a partir de segunda', () => {
        // Janeiro de 2027 tem 4 segundas (4, 11, 18, 25), nenhuma feriado.
        expect(diasUteisPorMes(2027, { diasPorSemana: 1 }).jan).toBe(4);
        // Segunda a quarta de janeiro: 4 + 4 + 4 = 12.
        expect(diasUteisPorMes(2027, { diasPorSemana: 3 }).jan).toBe(12);
    });

    it('feriado do aluno num sábado: com 5 dias não desconta; com 6 desconta', () => {
        const datas = [{ id: 'a', data: '2027-01-16', nome: 'Aniversário da cidade', tipo: 'feriado' as const }];
        expect(diasUteisPorMes(2027, { diasPorSemana: 5, datas }).jan).toBe(20);
        expect(diasUteisPorMes(2027, { diasPorSemana: 6, datas }).jan).toBe(24);
    });

    it('feriado do aluno em dia de semana desconta; data importante não', () => {
        const datas = [
            { id: 'a', data: '2027-06-24', nome: 'São João', tipo: 'feriado' as const },
            { id: 'b', data: '2027-07-07', nome: 'Feira do setor', tipo: 'data' as const },
        ];
        const r = diasUteisPorMes(2027, { datas });
        expect(r.jun).toBe(21);
        expect(r.jul).toBe(22);
    });

    it('data marcada duas vezes (nacional + do aluno, ou o aluno duas vezes) desconta uma vez', () => {
        const datas = [
            { id: 'a', data: '2027-04-21', nome: 'Tiradentes', tipo: 'feriado' as const },
            { id: 'b', data: '2027-06-24', nome: 'São João', tipo: 'feriado' as const },
            { id: 'c', data: '2027-06-24', nome: 'São João de novo', tipo: 'feriado' as const },
        ];
        const r = diasUteisPorMes(2027, { datas });
        expect(r.abr).toBe(21);
        expect(r.jun).toBe(21);
    });

    it('feriado do aluno de outro ano não conta', () => {
        const datas = [{ id: 'a', data: '2026-06-24', nome: 'São João', tipo: 'feriado' as const }];
        expect(diasUteisPorMes(2027, { datas }).jun).toBe(22);
    });

    it('dias por semana fora de 1..7 ou quebrado volta ao padrão de 5', () => {
        expect(diasUteisPorMes(2027, { diasPorSemana: 0 }).jan).toBe(20);
        expect(diasUteisPorMes(2027, { diasPorSemana: 9 }).jan).toBe(20);
        expect(diasUteisPorMes(2027, { diasPorSemana: NaN }).jan).toBe(20);
    });
});

describe('diasUteisRestantes', () => {
    it('de hoje (inclusive) ao fim do mês', () => {
        // Quarta 27/1/2027: 27, 28, 29.
        expect(diasUteisRestantes(new Date(2027, 0, 27, 15, 0), undefined)).toBe(3);
        // Sexta 29/1: só ela.
        expect(diasUteisRestantes(new Date(2027, 0, 29), undefined)).toBe(1);
        // 1/1 é feriado: 2 a 31 = 20.
        expect(diasUteisRestantes(new Date(2027, 0, 1), undefined)).toBe(20);
    });

    it('depois do último dia útil do mês: 0', () => {
        expect(diasUteisRestantes(new Date(2027, 0, 30), undefined)).toBe(0);
        expect(diasUteisRestantes(new Date(2027, 0, 31, 23, 59), undefined)).toBe(0);
    });

    it('segue os dias de funcionamento', () => {
        // Sábado 30/1 com 6 dias: só ele.
        expect(diasUteisRestantes(new Date(2027, 0, 30), { diasPorSemana: 6 })).toBe(1);
    });
});

describe('calendarioSeguro', () => {
    it('nada que valha: undefined', () => {
        expect(calendarioSeguro(undefined)).toBeUndefined();
        expect(calendarioSeguro('x')).toBeUndefined();
        expect(calendarioSeguro([])).toBeUndefined();
    });

    it('limpa números, apara nomes (até 80), descarta datas inválidas e fica com até 60', () => {
        const longo = 'x'.repeat(100);
        const datas = [
            { id: 'a', data: '2027-02-30', nome: 'não existe', tipo: 'feriado' },
            { id: 'b', data: '27/06/2027', nome: 'formato errado', tipo: 'feriado' },
            { id: 'c', data: '2027-06-24', nome: `  ${longo}  `, tipo: 'feriado' },
            { id: 'd', data: '2027-06-25', nome: '   ', tipo: 'feriado' },
            { id: 'e', data: '2027-06-26', nome: 'Tipo estranho', tipo: 'outro' },
            null,
            ...Array.from({ length: 70 }, (_, i) => ({ id: `n${i}`, data: '2027-07-01', nome: `Data ${i}`, tipo: 'data' })),
        ];
        const c = calendarioSeguro({ diasPorSemana: 12, horasPorDia: -3, contarPontosFacultativos: 'sim', datas });
        expect(c?.diasPorSemana).toBe(5);
        expect(c?.horasPorDia).toBe(8);
        expect(c?.contarPontosFacultativos).toBe(false);
        expect(c?.datas[0]).toEqual({ id: 'c', data: '2027-06-24', nome: 'x'.repeat(80), tipo: 'feriado' });
        expect(c?.datas[1]).toMatchObject({ id: 'e', tipo: 'data' });
        expect(c?.datas).toHaveLength(60);
    });

    it('sem id: o de reserva (data + nome) fica com até 64 caracteres', () => {
        const c = calendarioSeguro({ datas: [{ data: '2027-06-24', nome: 'y'.repeat(80), tipo: 'feriado' }] });
        expect(c?.datas[0].id.length).toBeLessThanOrEqual(64);
    });

    it('mantém o que vale', () => {
        const c = calendarioSeguro({ diasPorSemana: 6, horasPorDia: 10, contarPontosFacultativos: true, datas: [] });
        expect(c).toEqual({ diasPorSemana: 6, horasPorDia: 10, contarPontosFacultativos: true, datas: [] });
    });
});
