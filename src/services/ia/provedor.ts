// Qual IA o aluno escolheu e onde as chaves dele ficam no navegador.
// As chaves seguem o mesmo caminho: gravadas no plano (companyProfile) e espelhadas aqui pelo usePlanData.

export type ProvedorDeIA = 'gemini' | 'claude';

export const CHAVE_DO_GEMINI_NO_NAVEGADOR = 'google_gemini_api_key';
export const CHAVE_DO_CLAUDE_NO_NAVEGADOR = 'anthropic_claude_api_key';
export const PROVEDOR_NO_NAVEGADOR = 'plan:ia:provedor';

interface PerfilComIA {
    geminiApiKey?: string;
    claudeApiKey?: string;
    provedorDeIA?: ProvedorDeIA;
}

// Quem nunca escolheu (ou tem valor estranho gravado) continua no Gemini, como sempre foi.
export const provedorAtual = (): ProvedorDeIA =>
    localStorage.getItem(PROVEDOR_NO_NAVEGADOR) === 'claude' ? 'claude' : 'gemini';

export const chaveDoClaude = (): string => (localStorage.getItem(CHAVE_DO_CLAUDE_NO_NAVEGADOR) || '').trim();

export const temChaveDeIA = (perfil: PerfilComIA): boolean =>
    Boolean(perfil.geminiApiKey?.trim() || perfil.claudeApiKey?.trim());

// O próximo usuário deste navegador não pode herdar chave nem escolha de quem saiu.
export const esquecerIaDoNavegador = (): void => {
    localStorage.removeItem(CHAVE_DO_GEMINI_NO_NAVEGADOR);
    localStorage.removeItem(CHAVE_DO_CLAUDE_NO_NAVEGADOR);
    localStorage.removeItem(PROVEDOR_NO_NAVEGADOR);
};

// Plano antigo sem os campos novos não grava nada: o provedor continua o padrão (Gemini).
export const espelharIaDoPlano = (perfil: PerfilComIA | undefined): void => {
    if (!perfil) return;
    if (perfil.geminiApiKey) localStorage.setItem(CHAVE_DO_GEMINI_NO_NAVEGADOR, perfil.geminiApiKey);
    if (perfil.claudeApiKey) localStorage.setItem(CHAVE_DO_CLAUDE_NO_NAVEGADOR, perfil.claudeApiKey);
    if (perfil.provedorDeIA === 'claude') localStorage.setItem(PROVEDOR_NO_NAVEGADOR, 'claude');
};
