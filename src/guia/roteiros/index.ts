import { View } from '../../types';
import { RoteiroDaTela } from '../tipos';
import { roteiroDeTrazerDados } from './importar-levantamento';
import { roteiroDaColeta } from './data-collection';
import { roteiroDosImpostos } from './taxes';
import { roteiroDaAnalise } from './strategic-analysis';
import { roteiroDasMetas } from './goal-setting';
import { roteiroDoCalendario } from './calendario-economia';
import { roteiroDosOkrs } from './okrs-kpis';
import { roteiroDoComercial } from './commercial-planning';
import { roteiroDeFecharAMeta } from './fechar-a-meta';
import { roteiroDoFunil } from './marketing-funnel';
import { roteiroDoPlanoDeAcao } from './action-plan';
import { roteiroDoOrcamento } from './scenario-planning';
import { roteiroDoFinanceiro } from './financial-planning';
import { roteiroDoResumo } from './plan-summary';

/** Um roteiro por tela. Tela sem roteiro não mostra o botão do guia. */
export const ROTEIROS: Partial<Record<View, RoteiroDaTela>> = {
    'importar-levantamento': roteiroDeTrazerDados,
    'data-collection': roteiroDaColeta,
    'taxes': roteiroDosImpostos,
    'strategic-analysis': roteiroDaAnalise,
    'goal-setting': roteiroDasMetas,
    'calendario-economia': roteiroDoCalendario,
    'okrs-kpis': roteiroDosOkrs,
    'commercial-planning': roteiroDoComercial,
    'fechar-a-meta': roteiroDeFecharAMeta,
    'marketing-funnel': roteiroDoFunil,
    'action-plan': roteiroDoPlanoDeAcao,
    'scenario-planning': roteiroDoOrcamento,
    'financial-planning': roteiroDoFinanceiro,
    'plan-summary': roteiroDoResumo,
};

export const roteiroDaTela = (tela: View): RoteiroDaTela | undefined => ROTEIROS[tela];
