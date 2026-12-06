import React, { useState, useEffect, useRef } from 'react';
import { descerUmaLinha } from './navegacaoDaPlanilha';
import { ValorDaPlanilha, valorExato } from './ValorDaPlanilha';

interface CurrencyInputProps {
    value: number | null | undefined;
    onChange: (value: string) => void;
    className?: string;
    placeholder?: string;
    disabled?: boolean;
    step?: string;
    /** Campo de porcentagem: um ponto seguido de 1 ou 2 dígitos no fim ("13.03") é decimal, não milhar. */
    percentual?: boolean;
    /**
     * Comportamento de planilha (opcional; sem ele nada muda): ao focar seleciona o conteúdo,
     * Enter desce para a linha de baixo e, fora do foco, valores a partir de mil aparecem sem centavos.
     */
    modoPlanilha?: boolean;
    /** Só a regra "passar pelo campo sem digitar não grava" do modo planilha, sem mudar a aparência. */
    soGravaSeEditou?: boolean;
    'data-mes'?: string;
    'aria-label'?: string;
}

/**
 * Input numérico com formatação brasileira automática.
 * Exibe valores formatados com separador de milhar (.) e decimal (,)
 * quando o campo não está em foco. Quando em foco, permite edição livre.
 */
const CurrencyInput: React.FC<CurrencyInputProps> = ({
    value,
    onChange,
    className = '',
    placeholder = '0',
    disabled = false,
    modoPlanilha = false,
    percentual = false,
    soGravaSeEditou = false,
    'data-mes': dataMes,
    'aria-label': ariaLabel,
}) => {
    const [displayValue, setDisplayValue] = useState('');
    const [isFocused, setIsFocused] = useState(false);
    const inputRef = useRef<HTMLInputElement>(null);
    // Em planilha, passar por uma célula sem digitar (Tab/Enter) não pode gravar nada.
    const editou = useRef(false);

    // Formata número para exibição brasileira
    const formatForDisplay = (num: number | null | undefined, semCentavos = false): string => {
        if (num === null || num === undefined || isNaN(num)) return '';
        if (num === 0) return '0';
        return new Intl.NumberFormat('pt-BR', {
            minimumFractionDigits: 0,
            maximumFractionDigits: semCentavos && Math.abs(num) >= 1000 ? 0 : 2,
        }).format(num);
    };
    // Só arredonda o que se vê; o valor guardado continua exato (o title mostra o exato).
    const temValor = value != null && !isNaN(value);
    const exato = modoPlanilha && temValor && (Math.abs(value) >= 1_000_000 || (Math.abs(value) >= 1000 && !Number.isInteger(value)));

    // Converte string brasileira para número
    const parseFromBrazilian = (str: string): string => {
        if (!str || str.trim() === '') return '';
        // Em porcentagem não existe milhar: "13.03" é 13,03 ("1.303" segue como milhar).
        if (percentual && /^-?\d+\.\d{1,2}$/.test(str.trim())) return parseFloat(str.trim()).toString();
        // Remove pontos de milhar e troca vírgula por ponto
        const cleaned = str.replace(/\./g, '').replace(',', '.');
        const num = parseFloat(cleaned);
        if (isNaN(num)) return '';
        return num.toString();
    };

    // Atualiza display quando valor externo muda e campo não está em foco
    useEffect(() => {
        if (!isFocused) {
            setDisplayValue(formatForDisplay(value, modoPlanilha));
        }
    }, [value, isFocused, modoPlanilha]);

    const handleFocus = () => {
        editou.current = false;
        setIsFocused(true);
        // Ao focar, mostra o valor numérico limpo para edição
        if (value !== null && value !== undefined && !isNaN(value) && value !== 0) {
            // Mostra no formato brasileiro para edição
            setDisplayValue(formatForDisplay(value));
        } else {
            setDisplayValue('');
        }
    };

    const handleBlur = () => {
        setIsFocused(false);
        // O foco limpa o 0 da tela: sem esta trava, sair com Tab gravaria vazio no lugar do 0.
        if ((modoPlanilha || soGravaSeEditou) && !editou.current) {
            setDisplayValue(formatForDisplay(value, modoPlanilha));
            return;
        }
        // Ao sair do foco, converte e envia o valor
        const numericValue = parseFromBrazilian(displayValue);
        onChange(numericValue);
        // Reformata para exibição
        const num = parseFloat(numericValue);
        setDisplayValue(formatForDisplay(isNaN(num) ? null : num, modoPlanilha));
    };

    // O texto é refeito ao focar; selecionar depois da renderização evita perder a seleção.
    useEffect(() => {
        if (modoPlanilha && isFocused) inputRef.current?.select();
    }, [modoPlanilha, isFocused]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const raw = e.target.value;
        // Permite apenas dígitos, vírgula, ponto e sinal negativo
        const filtered = raw.replace(/[^0-9.,\-]/g, '');
        editou.current = true;
        setDisplayValue(filtered);
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Enter') {
            if (modoPlanilha && inputRef.current && descerUmaLinha(inputRef.current)) {
                e.preventDefault();
                return;
            }
            inputRef.current?.blur();
        }
    };

    const campo = (
        <input
            ref={inputRef}
            type="text"
            inputMode="decimal"
            value={displayValue}
            onChange={handleChange}
            onFocus={handleFocus}
            onBlur={handleBlur}
            onKeyDown={handleKeyDown}
            // Em planilha o texto visível fora do foco é o da sobreposição (inteiro ou compacto, conforme a largura).
            className={modoPlanilha ? `${className} peer text-transparent placeholder:text-gray-400 focus:text-gray-900` : className}
            placeholder={placeholder}
            disabled={disabled}
            aria-label={ariaLabel}
            data-mes={dataMes}
            title={exato ? valorExato(value as number) : undefined}
        />
    );

    if (!modoPlanilha) return campo;
    return (
        <>
            {campo}
            {temValor && (
                <span aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-end px-0.5 text-[11px] tracking-tight text-gray-800 peer-focus:hidden @[1150px]:text-xs @[1150px]:tracking-normal">
                    <ValorDaPlanilha valor={value} />
                </span>
            )}
        </>
    );
};

export default CurrencyInput;
