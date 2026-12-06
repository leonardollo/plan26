import React, { useState } from 'react';
import { usePlan } from '../../hooks/usePlanData';
import { DIAS_POR_SEMANA_PADRAO, HORAS_POR_DIA_PADRAO, calendarioSeguro } from '../../utils/calculos/calendario';

const ROTULO_DOS_DIAS: Record<number, string> = {
    1: '1 (só segunda)', 2: '2 (segunda e terça)', 3: '3 (segunda a quarta)', 4: '4 (segunda a quinta)',
    5: '5 (segunda a sexta)', 6: '6 (segunda a sábado)', 7: '7 (todos os dias)',
};

export const horasValidas = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 1 && v <= 24 ? v : null);

/**
 * Dias por semana e horas por dia de funcionamento. Lê e grava o calendário do plano (updateCalendario):
 * o Calendário e as Configurações mostram este mesmo componente, então nunca há duas cópias do dado.
 */
const CamposDeFuncionamento: React.FC<{ campo: string }> = ({ campo }) => {
    const { planData, updateCalendario } = usePlan();
    const cal = calendarioSeguro(planData?.calendario);
    const diasPorSemana = cal?.diasPorSemana ?? DIAS_POR_SEMANA_PADRAO;
    const horasPorDia = cal?.horasPorDia ?? HORAS_POR_DIA_PADRAO;

    // Horas: o texto fica na tela enquanto a pessoa digita e só grava no Enter ou ao sair do campo.
    const [horasDigitadas, setHorasDigitadas] = useState<string | null>(null);
    const [avisoDasHoras, setAvisoDasHoras] = useState('');
    const confirmarHoras = () => {
        if (horasDigitadas === null) return;
        const h = horasValidas(Number(horasDigitadas.replace(',', '.')));
        setHorasDigitadas(null);
        if (h === null) { setAvisoDasHoras('Use um número de 1 a 24.'); return; }
        setAvisoDasHoras('');
        if (h !== horasPorDia) updateCalendario({ horasPorDia: h });
    };

    return (
        <>
            <label className="text-sm text-gray-700 flex flex-col gap-1">
                Dias de funcionamento por semana
                <select
                    aria-label="Dias de funcionamento por semana"
                    value={diasPorSemana}
                    onChange={e => updateCalendario({ diasPorSemana: Number(e.target.value) })}
                    className={campo}
                >
                    {[1, 2, 3, 4, 5, 6, 7].map(n => <option key={n} value={n}>{ROTULO_DOS_DIAS[n]}</option>)}
                </select>
            </label>
            <label className="text-sm text-gray-700 flex flex-col gap-1">
                Horas de funcionamento por dia
                <input
                    aria-label="Horas de funcionamento por dia"
                    type="number" min={1} max={24} step="0.5"
                    value={horasDigitadas ?? String(horasPorDia)}
                    onChange={e => setHorasDigitadas(e.target.value)}
                    onBlur={confirmarHoras}
                    onKeyDown={e => { if (e.key === 'Enter') confirmarHoras(); }}
                    className={`${campo} w-28`}
                />
                {avisoDasHoras && <span className="text-xs text-red-600">{avisoDasHoras}</span>}
            </label>
        </>
    );
};

export default CamposDeFuncionamento;
