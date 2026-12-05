import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MODELO_DO_CLAUDE, erroDoClaudeEmPortugues, esquemaDoGeminiParaJsonSchema, pedirJsonAoClaude, pedirTextoAoClaude,
} from './claude';

const CHAVE = 'sk-ant-chave-secreta-do-teste';

const resposta = (status: number, corpo: unknown) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => corpo,
});

const mensagem = (content: unknown[], stop_reason = 'end_turn') => resposta(200, { content, stop_reason });
const erro = (status: number, type: string, message = 'detalhe da API') =>
  resposta(status, { type: 'error', error: { type, message } });

let fetchFalso: ReturnType<typeof vi.fn>;
const corpoEnviado = (i = 0) => JSON.parse(fetchFalso.mock.calls[i][1].body);

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('anthropic_claude_api_key', CHAVE);
  fetchFalso = vi.fn();
  vi.stubGlobal('fetch', fetchFalso);
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('pedirTextoAoClaude', () => {
  it('monta a requisição certa: URL, cabeçalhos, modelo, e a chave só no cabeçalho', async () => {
    fetchFalso.mockResolvedValue(mensagem([{ type: 'text', text: 'oi' }]));
    await pedirTextoAoClaude('Analise isto');

    const [url, init] = fetchFalso.mock.calls[0];
    expect(url).toBe('https://api.anthropic.com/v1/messages');
    expect(init.method).toBe('POST');
    expect(init.headers['x-api-key']).toBe(CHAVE);
    expect(init.headers['anthropic-version']).toBe('2026-10-21');
    expect(init.headers['anthropic-dangerous-direct-browser-access']).toBe('true');
    expect(init.headers['content-type']).toBe('application/json');
    expect(init.headers['anthropic-beta']).toBe('server-side-fallback-2026-07-01');
    expect(init.body).not.toContain(CHAVE);

    const corpo = corpoEnviado();
    expect(corpo.model).toBe(MODELO_DO_CLAUDE);
    expect(MODELO_DO_CLAUDE).toBe('claude-sonnet-5-5');
    expect(corpo.messages).toEqual([{ role: 'user', content: 'Analise isto' }]);
    expect(corpo.max_tokens).toBeGreaterThan(0);
    expect(corpo.tools).toBeUndefined();
    // Recusa de segurança: a própria API tenta de novo em outro modelo.
    expect(corpo.fallbacks).toBe('default');
    // A API 2026-10-21 recusa parâmetros de amostragem.
    expect(corpo.temperature).toBeUndefined();
  });

  it('junta os blocos de texto e ignora os outros', async () => {
    fetchFalso.mockResolvedValue(mensagem([
      { type: 'thinking', thinking: '' },
      { type: 'text', text: 'Primeira parte. ' },
      { type: 'server_tool_use', id: 'x', name: 'web_search', input: {} },
      { type: 'text', text: 'Segunda parte.' },
    ]));
    expect(await pedirTextoAoClaude('p')).toBe('Primeira parte. Segunda parte.');
  });

  it('com pesquisarNaWeb inclui a ferramenta de pesquisa na web', async () => {
    fetchFalso.mockResolvedValue(mensagem([{ type: 'text', text: 'ok' }]));
    await pedirTextoAoClaude('p', { pesquisarNaWeb: true });
    expect(corpoEnviado().tools).toEqual([{ type: 'web_search_20260209', name: 'web_search', max_uses: 5 }]);
  });

  it('pause_turn da pesquisa: reenvia a conversa e junta o texto das duas partes', async () => {
    const primeira = [{ type: 'text', text: 'Começo. ' }, { type: 'server_tool_use', id: 's1', name: 'web_search', input: {} }];
    fetchFalso
      .mockResolvedValueOnce(mensagem(primeira, 'pause_turn'))
      .mockResolvedValueOnce(mensagem([{ type: 'text', text: 'Fim.' }]));
    expect(await pedirTextoAoClaude('p', { pesquisarNaWeb: true })).toBe('Começo. Fim.');
    expect(corpoEnviado(1).messages).toEqual([
      { role: 'user', content: 'p' },
      { role: 'assistant', content: primeira },
    ]);
  });

  it('duas pausas seguidas: a terceira requisição leva a parte 1 e a parte 2', async () => {
    const parte1 = [{ type: 'text', text: 'Um. ' }, { type: 'server_tool_use', id: 's1', name: 'web_search', input: {} }];
    const parte2 = [{ type: 'text', text: 'Dois. ' }, { type: 'server_tool_use', id: 's2', name: 'web_search', input: {} }];
    fetchFalso
      .mockResolvedValueOnce(mensagem(parte1, 'pause_turn'))
      .mockResolvedValueOnce(mensagem(parte2, 'pause_turn'))
      .mockResolvedValueOnce(mensagem([{ type: 'text', text: 'Três.' }]));
    expect(await pedirTextoAoClaude('p', { pesquisarNaWeb: true })).toBe('Um. Dois. Três.');
    expect(corpoEnviado(2).messages).toEqual([
      { role: 'user', content: 'p' },
      { role: 'assistant', content: [...parte1, ...parte2] },
    ]);
  });

  it('sem chave: erro claro mandando para Configurações, sem chamar a API', async () => {
    localStorage.removeItem('anthropic_claude_api_key');
    await expect(pedirTextoAoClaude('p')).rejects.toThrow(/Configurações/);
    expect(fetchFalso).not.toHaveBeenCalled();
  });

  it('recusa do modelo vira mensagem em português', async () => {
    fetchFalso.mockResolvedValue(mensagem([], 'refusal'));
    await expect(pedirTextoAoClaude('p')).rejects.toThrow(/não quis responder/);
  });

  it('falha de rede vira mensagem em português', async () => {
    fetchFalso.mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(pedirTextoAoClaude('p')).rejects.toThrow(/Não foi possível falar com o Claude/);
  });
});

describe('erros da API', () => {
  it('401: chave não aceita, mandando para Configurações, sem tentar de novo', async () => {
    fetchFalso.mockResolvedValue(erro(401, 'authentication_error'));
    await expect(pedirTextoAoClaude('p')).rejects.toThrow(/chave do Claude não foi aceita.*Configurações/);
    expect(fetchFalso).toHaveBeenCalledTimes(1);
  });

  it('402 (sem crédito): mensagem própria, sem tentar de novo', async () => {
    fetchFalso.mockResolvedValue(erro(402, 'billing_error'));
    await expect(pedirTextoAoClaude('p')).rejects.toThrow(/sem crédito/);
    expect(fetchFalso).toHaveBeenCalledTimes(1);
  });

  it('400 de saldo baixo também é "sem crédito"', () => {
    const e = erroDoClaudeEmPortugues(400, { error: { type: 'invalid_request_error', message: 'Your credit balance is too low to access the Anthropic API.' } });
    expect(e.message).toMatch(/sem crédito/);
  });

  it('429 tenta de novo e, se continuar, dá a mensagem de limite', async () => {
    vi.useFakeTimers();
    fetchFalso.mockResolvedValue(erro(429, 'rate_limit_error'));
    const pedido = pedirTextoAoClaude('p');
    const verificacao = expect(pedido).rejects.toThrow(/limite de uso/);
    await vi.runAllTimersAsync();
    await verificacao;
    expect(fetchFalso).toHaveBeenCalledTimes(4);
  });

  it('529 tenta de novo e devolve a resposta quando o Claude volta', async () => {
    vi.useFakeTimers();
    fetchFalso
      .mockResolvedValueOnce(erro(529, 'overloaded_error'))
      .mockResolvedValueOnce(mensagem([{ type: 'text', text: 'voltou' }]));
    const pedido = pedirTextoAoClaude('p');
    await vi.runAllTimersAsync();
    expect(await pedido).toBe('voltou');
  });

  it('529 que persiste dá a mensagem de sobrecarga', () => {
    expect(erroDoClaudeEmPortugues(529, { error: { type: 'overloaded_error' } }).message).toMatch(/sobrecarregado/);
  });

  it('a chave não aparece em nenhuma mensagem de erro, mesmo se a API a devolver no corpo', () => {
    const corpo = { error: { type: 'x', message: `chave ${CHAVE} inválida` } };
    for (const status of [400, 401, 402, 403, 404, 429, 500, 529]) {
      expect(erroDoClaudeEmPortugues(status, corpo).message).not.toContain(CHAVE);
      expect(erroDoClaudeEmPortugues(status, corpo).message).not.toContain('sk-ant');
    }
  });

  it('a chave não aparece no erro que chega a quem chamou', async () => {
    fetchFalso.mockResolvedValue(erro(401, 'authentication_error', `invalid x-api-key ${CHAVE}`));
    const e = await pedirTextoAoClaude('p').catch((x) => x);
    expect(String(e.message)).not.toContain(CHAVE);
    expect(JSON.stringify(e)).not.toContain(CHAVE);
  });
});

describe('pedirJsonAoClaude', () => {
  const esquema = { type: 'object', properties: { margin: { type: 'number' } }, required: ['margin'], additionalProperties: false };

  it('pede saída estruturada com o esquema e devolve o objeto', async () => {
    fetchFalso.mockResolvedValue(mensagem([{ type: 'text', text: '{"margin": 12}' }]));
    expect(await pedirJsonAoClaude<{ margin: number }>('p', esquema)).toEqual({ margin: 12 });
    expect(corpoEnviado().output_config).toEqual({ format: { type: 'json_schema', schema: esquema } });
  });

  it('JSON inválido vira erro em português, não exceção crua', async () => {
    fetchFalso.mockResolvedValue(mensagem([{ type: 'text', text: '{"margin": ' }], 'max_tokens'));
    await expect(pedirJsonAoClaude('p', esquema)).rejects.toThrow(/resposta vazia ou inválida/);
  });

  const esquemaComLista = {
    type: 'object',
    properties: {
      analysisText: { type: 'string' },
      actionPlanItems: {
        type: 'array',
        items: { type: 'object', properties: { what: { type: 'string' }, howMuch: { type: 'number' } }, required: ['what', 'howMuch'], additionalProperties: false },
      },
      ativo: { type: 'boolean' },
    },
    required: ['analysisText', 'actionPlanItems'],
    additionalProperties: false,
  };
  const comTexto = (json: unknown) => fetchFalso.mockResolvedValue(mensagem([{ type: 'text', text: JSON.stringify(json) }]));

  it('campo obrigatório faltando vira o erro em português', async () => {
    comTexto({});
    await expect(pedirJsonAoClaude('p', esquemaComLista)).rejects.toThrow(/resposta vazia ou inválida/);
  });

  it('tipo errado (lista onde devia ser texto) vira o erro em português', async () => {
    comTexto({ analysisText: ['x'], actionPlanItems: [] });
    await expect(pedirJsonAoClaude('p', esquemaComLista)).rejects.toThrow(/resposta vazia ou inválida/);
  });

  it('item de lista inválido vira o erro em português', async () => {
    comTexto({ analysisText: 'ok', actionPlanItems: [{ what: 'a', howMuch: 1 }, { what: 'b', howMuch: 'caro' }] });
    await expect(pedirJsonAoClaude('p', esquemaComLista)).rejects.toThrow(/resposta vazia ou inválida/);
  });

  it('campo opcional com tipo errado também reprova', async () => {
    comTexto({ analysisText: 'ok', actionPlanItems: [], ativo: 'sim' });
    await expect(pedirJsonAoClaude('p', esquemaComLista)).rejects.toThrow(/resposta vazia ou inválida/);
  });

  it('resposta que bate com o esquema passa, opcional ausente incluído', async () => {
    const valido = { analysisText: 'ok', actionPlanItems: [{ what: 'a', howMuch: 1 }] };
    comTexto(valido);
    expect(await pedirJsonAoClaude('p', esquemaComLista)).toEqual(valido);
  });

  it('resposta vazia vira o mesmo erro', async () => {
    fetchFalso.mockResolvedValue(mensagem([]));
    await expect(pedirJsonAoClaude('p', esquema)).rejects.toThrow(/resposta vazia ou inválida/);
  });
});

describe('esquemaDoGeminiParaJsonSchema', () => {
  it('converte OBJECT/ARRAY/STRING/NUMBER/BOOLEAN, mantém required e enum, e fecha os objetos', () => {
    const gemini = {
      type: 'OBJECT',
      properties: {
        nome: { type: 'STRING', enum: ['a', 'b'] },
        valor: { type: 'NUMBER' },
        ativo: { type: 'BOOLEAN' },
        itens: { type: 'ARRAY', items: { type: 'OBJECT', properties: { n: { type: 'INTEGER' } }, required: ['n'] } },
      },
      required: ['nome', 'itens'],
    };
    expect(esquemaDoGeminiParaJsonSchema(gemini)).toEqual({
      type: 'object',
      properties: {
        nome: { type: 'string', enum: ['a', 'b'] },
        valor: { type: 'number' },
        ativo: { type: 'boolean' },
        itens: {
          type: 'array',
          items: { type: 'object', properties: { n: { type: 'integer' } }, required: ['n'], additionalProperties: false },
        },
      },
      required: ['nome', 'itens'],
      additionalProperties: false,
    });
  });

  it('objeto sem required continua sem required (campos opcionais)', () => {
    expect(esquemaDoGeminiParaJsonSchema({ type: 'OBJECT', properties: { a: { type: 'NUMBER' } } }))
      .toEqual({ type: 'object', properties: { a: { type: 'number' } }, additionalProperties: false });
  });
});
