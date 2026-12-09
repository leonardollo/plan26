import { View } from '../../types';
import { RoteiroDaTela } from '../tipos';
import { roteiroDoOrcamento } from './scenario-planning';

/** Um roteiro por tela. Tela sem roteiro não mostra o botão do guia. */
export const ROTEIROS: Partial<Record<View, RoteiroDaTela>> = {
    'scenario-planning': roteiroDoOrcamento,
};

export const roteiroDaTela = (tela: View): RoteiroDaTela | undefined => ROTEIROS[tela];
