// Cliente mínimo da API da Anthropic, chamado direto do navegador com a chave do próprio aluno.
// Sem SDK: o plano aprovado pede fetch (sem dependência nova), e só usamos POST /v1/messages.
// Formatos conferidos na skill claude-api e na documentação (05/12/2026).
import { chaveDoClaude } from './provedor';

// Um modelo só. Sonnet mais recente: bom em análise de negócio, bem mais barato que o Opus,
// e quem paga é o aluno, com crédito próprio.
export const MODELO_DO_CLAUDE = 'claude-sonnet-5-5';

const URL_DA_API = 'https://api.anthropic.com/v1/messages';
// Datas de versão da API, não anos do plano.
// ano-real:início
const VERSAO_DA_API = '2026-10-21';
// Recusa por engano dos filtros de segurança: a própria API tenta de novo em outro modelo.
const BETA_DE_FALLBACK = 'server-side-fallback-2026-07-01';
// ano-real:fim
// Sem streaming: 16 mil cabem com folga num relatório e não estouram o tempo de uma requisição comum.
const MAX_TOKENS = 16000;
const MAX_CONTINUACOES = 3;
const TENTATIVAS = 3;
const ESPERA_INICIAL_MS = 2000;

const PESQUISA_NA_WEB = { type: 'web_search_20260209', name: 'web_search', max_uses: 5 };

type Bloco = { type: string; text?: string; [k: string]: unknown };
interface RespostaDoClaude { content?: Bloco[]; stop_reason?: string }

class ErroDoClaude extends Error {
    constructor(message: string, readonly status?: number) {
        super(message);
        this.name = 'ErroDoClaude';
    }
}

const PARA_CONFIGURACOES = 'Vá em Configurações e confira sua chave do Claude.';

// Nunca repassa a mensagem da API: ela poderia trazer a chave de volta.
export const erroDoClaudeEmPortugues = (status: number, corpo: unknown): Error => {
    const detalhe = (corpo as { error?: { type?: string; message?: string } } | null)?.error;
    const tipo = detalhe?.type ?? '';
    const semSaldo = /credit balance/i.test(detalhe?.message ?? '');
    if (status === 402 || tipo === 'billing_error' || semSaldo) {
        return new ErroDoClaude('Sua conta da Anthropic está sem crédito. Entre em platform.claude.com, abra Billing e coloque crédito.', status);
    }
    if (status === 401 || tipo === 'authentication_error') {
        return new ErroDoClaude(`A chave do Claude não foi aceita. ${PARA_CONFIGURACOES}`, status);
    }
    if (status === 403 || tipo === 'permission_error') {
        return new ErroDoClaude(`Sua chave do Claude não tem permissão para este pedido. ${PARA_CONFIGURACOES}`, status);
    }
    if (status === 429 || tipo === 'rate_limit_error') {
        return new ErroDoClaude('Você atingiu o limite de uso do Claude. Espere alguns minutos e tente de novo.', status);
    }
    if (status === 529 || tipo === 'overloaded_error') {
        return new ErroDoClaude('O Claude está sobrecarregado agora. Tente de novo em alguns minutos.', status);
    }
    return new ErroDoClaude(`O Claude devolveu um erro (código ${status}). Tente de novo em alguns minutos.`, status);
};

const vaiTentarDeNovo = (status: number) => status === 429 || status === 529 || status >= 500;

const esperar = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function enviar(corpo: Record<string, unknown>, chave: string): Promise<RespostaDoClaude> {
    let espera = ESPERA_INICIAL_MS;
    for (let tentativa = 0; ; tentativa++) {
        let resposta: Response;
        try {
            resposta = await fetch(URL_DA_API, {
                method: 'POST',
                headers: {
                    'content-type': 'application/json',
                    'x-api-key': chave,
                    'anthropic-version': VERSAO_DA_API,
                    'anthropic-beta': BETA_DE_FALLBACK,
                    // A API só aceita chamada vinda do navegador com este cabeçalho. A chave é do próprio aluno.
                    'anthropic-dangerous-direct-browser-access': 'true',
                },
                body: JSON.stringify(corpo),
            });
        } catch {
            throw new ErroDoClaude('Não foi possível falar com o Claude. Confira sua internet e tente de novo.');
        }
        const json = await resposta.json().catch(() => null);
        if (resposta.ok) return (json ?? {}) as RespostaDoClaude;
        if (vaiTentarDeNovo(resposta.status) && tentativa < TENTATIVAS) {
            console.warn(`Claude ocupado (${resposta.status}). Nova tentativa em ${espera}ms.`);
            await esperar(espera);
            espera *= 2;
            continue;
        }
        throw erroDoClaudeEmPortugues(resposta.status, json);
    }
}

const textoDe = (blocos: Bloco[]) => blocos.filter((b) => b.type === 'text').map((b) => b.text ?? '').join('');

async function conversar(prompt: string, extras: Record<string, unknown>): Promise<string> {
    const chave = chaveDoClaude();
    if (!chave) {
        throw new ErroDoClaude('Chave do Claude não encontrada. Vá em Configurações e cole sua chave (começa com sk-ant-).');
    }
    const mensagens: { role: 'user' | 'assistant'; content: unknown }[] = [{ role: 'user', content: prompt }];
    const turnoDoAssistente: Bloco[] = [];
    let texto = '';
    for (let continuacao = 0; ; continuacao++) {
        const resposta = await enviar({
            model: MODELO_DO_CLAUDE,
            max_tokens: MAX_TOKENS,
            fallbacks: 'default',
            messages: mensagens,
            ...extras,
        }, chave);
        const blocos = resposta.content ?? [];
        if (resposta.stop_reason === 'refusal') {
            throw new ErroDoClaude('O Claude não quis responder a este pedido. Tente de novo ou escolha o Gemini em Configurações.');
        }
        texto += textoDe(blocos);
        // A pesquisa na web pausa depois de muitas buscas: reenviar a conversa faz o servidor continuar de onde parou.
        if (resposta.stop_reason !== 'pause_turn' || continuacao >= MAX_CONTINUACOES) return texto;
        // O turno do assistente acumula: cada pausa soma os blocos novos aos das pausas anteriores.
        turnoDoAssistente.push(...blocos);
        mensagens.splice(1, mensagens.length - 1, { role: 'assistant', content: [...turnoDoAssistente] });
    }
}

// A saída estruturada já segue o esquema, mas resposta cortada ou fora dele não pode chegar à tela.
// Confere campos obrigatórios e o tipo básico de cada campo, descendo em objetos e listas.
export const bateComOEsquema = (valor: unknown, esquema: any): boolean => {
    if (!esquema || typeof esquema !== 'object') return true;
    switch (esquema.type) {
        case 'object': {
            if (!valor || typeof valor !== 'object' || Array.isArray(valor)) return false;
            const objeto = valor as Record<string, unknown>;
            const obrigatorios: string[] = esquema.required ?? [];
            if (obrigatorios.some((campo) => !(campo in objeto))) return false;
            return Object.entries(esquema.properties ?? {}).every(
                ([campo, sub]) => !(campo in objeto) || bateComOEsquema(objeto[campo], sub),
            );
        }
        case 'array':
            return Array.isArray(valor) && valor.every((item) => bateComOEsquema(item, esquema.items));
        case 'string':
            return typeof valor === 'string';
        case 'number':
            return typeof valor === 'number' && Number.isFinite(valor);
        case 'integer':
            return Number.isInteger(valor);
        case 'boolean':
            return typeof valor === 'boolean';
        default:
            return true;
    }
};

export const pedirTextoAoClaude = (prompt: string, opcoes: { pesquisarNaWeb?: boolean } = {}): Promise<string> =>
    conversar(prompt, opcoes.pesquisarNaWeb ? { tools: [PESQUISA_NA_WEB] } : {});

export async function pedirJsonAoClaude<T>(prompt: string, esquema: object): Promise<T> {
    const texto = await conversar(prompt, { output_config: { format: { type: 'json_schema', schema: esquema } } });
    try {
        if (!texto.trim()) throw new Error('vazio');
        const objeto: unknown = JSON.parse(texto.trim());
        if (!bateComOEsquema(objeto, esquema)) throw new Error('fora do esquema');
        return objeto as T;
    } catch {
        // Mesma mensagem do caminho do Gemini: a tela trata os dois do mesmo jeito.
        throw new ErroDoClaude('A IA retornou uma resposta vazia ou inválida.');
    }
}

// O Gemini descreve o esquema com Type.OBJECT etc. ("OBJECT"); a Anthropic usa JSON Schema em minúsculas
// e exige additionalProperties: false em todo objeto.
export const esquemaDoGeminiParaJsonSchema = (esquema: any): any => {
    if (!esquema || typeof esquema !== 'object') return esquema;
    const saida: Record<string, unknown> = {};
    for (const [campo, valor] of Object.entries(esquema)) {
        if (campo === 'type' && typeof valor === 'string') saida.type = valor.toLowerCase();
        else if (campo === 'properties' && valor && typeof valor === 'object') {
            saida.properties = Object.fromEntries(
                Object.entries(valor).map(([nome, sub]) => [nome, esquemaDoGeminiParaJsonSchema(sub)]),
            );
        } else if (campo === 'items') saida.items = esquemaDoGeminiParaJsonSchema(valor);
        else saida[campo] = valor;
    }
    if (saida.type === 'object') saida.additionalProperties = false;
    return saida;
};
