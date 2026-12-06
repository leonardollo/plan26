/**
 * Posição de um produto no Relógio de Bowman a partir do preço e do valor percebido (notas de 1 a 5). É a mesma
 * regra da tela (StrategicAnalysis) e do relatório; posicao 0 quando falta preço ou valor.
 */
export interface PosicaoNoBowman { posicao: number; nome: string; descricao: string }

export const posicaoNoBowman = (preco: number, valor: number): PosicaoNoBowman => {
    if (!(preco > 0) || !(valor > 0)) return { posicao: 0, nome: '-', descricao: '' };
    const razao = valor / preco;
    if (valor >= 4 && preco <= 2) return { posicao: 1, nome: 'Baixo Preço / Alto Valor', descricao: 'Posição ideal. Entrega muito valor por um preço acessível. Difícil de sustentar sem escala.' };
    if (valor >= 3.5 && preco <= 3) return { posicao: 2, nome: 'Diferenciação', descricao: 'Boa posição. Alto valor percebido com preço justo. Foco em qualidade e experiência.' };
    if (valor >= 3.5 && preco >= 3.5) return { posicao: 3, nome: 'Diferenciação Focada', descricao: 'Premium. Alto valor e alto preço. Funciona em nichos e marcas fortes.' };
    if (valor <= 2 && preco <= 2) return { posicao: 4, nome: 'Baixo Preço', descricao: 'Competição por custo. Margens apertadas. Precisa de volume alto para lucrar.' };
    if (valor <= 2.5 && preco >= 3) return { posicao: 5, nome: 'Destinado ao Fracasso', descricao: 'Perigo! Preço alto sem entregar valor. Clientes vão migrar para concorrentes.' };
    if (razao >= 1.2) return { posicao: 6, nome: 'Híbrido Positivo', descricao: 'Bom equilíbrio. Valor ligeiramente acima do preço. Posição sustentável.' };
    if (razao <= 0.8) return { posicao: 7, nome: 'Híbrido Negativo', descricao: 'Atenção. Preço acima do valor percebido. Risco de perder clientes.' };
    return { posicao: 8, nome: 'Posição Neutra', descricao: 'Preço e valor equilibrados. Sem diferenciação clara. Vulnerável a concorrentes.' };
};
