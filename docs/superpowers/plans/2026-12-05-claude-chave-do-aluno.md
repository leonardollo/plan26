# Claude com a chave do aluno — plano de implementação

> **Para quem executa:** use `executing-plans`. Antes de escrever código que fala com a Anthropic, carregue a skill `claude-api` e confira nela o id do modelo, os cabeçalhos, a ferramenta de pesquisa na web e a saída estruturada. Não responda de memória.

**Objetivo:** o aluno escolhe em Configurações entre Gemini e Claude, cola a própria chave, e todas as análises de texto do PLAN passam a usar o provedor escolhido.

**Decisão do Leonardo (05/12/2026):** "claude cada um gera o seu". Nada de chave no servidor, nada de Edge Function, nada de `supabase/**`. Substitui a entrega 6 original ("IA pelo servidor").

**Nível:** Estrutural + Sensível (`src/services/**`, `src/hooks/usePlanData.tsx`, chave de API).

## Restrições globais

- **Acrescentar, nunca remover.** O Gemini continua funcionando exatamente como hoje para quem já tem chave. Quem nunca escolheu provedor continua no Gemini.
- Texto de tela em português simples, com acento. Sem jargão ("provedor" vira "Qual IA você quer usar?").
- A chave do Claude segue o mesmo caminho da do Gemini: `companyProfile.claudeApiKey` no plano + `localStorage` (`anthropic_claude_api_key`). Nunca em log, nunca em mensagem de erro, nunca em URL.
- Sem dependência nova se `fetch` resolver. Se a skill `claude-api` mostrar que o SDK oficial é claramente melhor no navegador, pare e pergunte.
- Chamada direta do navegador: usar o cabeçalho que a Anthropic exige para isso (confira na skill).
- Modelo: um só, em uma constante com comentário de por quê. Padrão: Sonnet mais recente (confira o id na skill).
- Um comando simples por chamada; editar com a ferramenta de edição; ler `geminiService.ts` e `usePlanData.tsx` por faixa de linhas.
- Node 22 não roda o Vitest: `npx -y -p node@24 node node_modules/vitest/vitest.mjs run …`, `…/typescript/bin/tsc --noEmit`.
- Teste de regressão só conta depois de visto falhando.

## Foco da revisão

1. Aluno com chave do Gemini salva e nenhuma escolha de IA: tudo como antes (provedor = Gemini).
2. Claude escolhido e chave vazia ou errada (401): mensagem clara em português mandando para Configurações; nada de tela travada.
3. Sem crédito na conta da Anthropic (erro de cobrança) e limite de uso (429) / sobrecarga (529): mensagem própria para cada um; 429/529 tentam de novo como o `withRetry` atual.
4. Resposta estruturada (metas, OKRs, análise completa, margem, precificação): JSON inválido ou campo faltando não quebra a tela; cai no mesmo tratamento de erro que o Gemini tem hoje.
5. Chave não vaza: nenhum `console.*` nem erro repassado contém a chave; `seguranca.test.ts` continua passando.

## Estrutura de arquivos

- Criar `src/services/ia/provedor.ts`: `type ProvedorDeIA = 'gemini' | 'claude'`; `provedorAtual(): ProvedorDeIA` (lê `localStorage` `plan:ia:provedor`, padrão `'gemini'`); `chaveDoClaude(): string`.
- Criar `src/services/ia/claude.ts`: cliente mínimo.
  - `pedirTextoAoClaude(prompt: string, opcoes?: { pesquisarNaWeb?: boolean }): Promise<string>`
  - `pedirJsonAoClaude<T>(prompt: string, esquema: object): Promise<T>` (esquema em JSON Schema; converter do formato `Type.*` do Gemini em uma função `esquemaDoGeminiParaJsonSchema`)
  - `erroDoClaudeEmPortugues(status: number, corpo: unknown): Error`
- Modificar `src/services/geminiService.ts`: um único ponto de entrada interno, `gerarTexto(prompt, { pesquisarNaWeb })` e `gerarJson(prompt, esquema)`, que escolhe o provedor. Cada função exportada troca a chamada direta `ai.models.generateContent` por um dos dois. Assinaturas exportadas não mudam.
  - `editImageWithText` continua só no Gemini; com Claude escolhido e sem chave do Gemini, erro claro: "A edição de imagem usa o Gemini. Cole também uma chave do Gemini em Configurações."
- Modificar `src/types.ts`: `CompanyProfile.claudeApiKey?: string`, `CompanyProfile.provedorDeIA?: 'gemini' | 'claude'`.
- Modificar `src/hooks/usePlanData.tsx` só onde a chave do Gemini é espelhada para o `localStorage`: espelhar também a do Claude e o provedor. Plano antigo sem os campos carrega sem erro.
- Modificar `src/components/Settings.tsx`: pergunta "Qual IA você quer usar?" (Gemini / Claude); com Claude, campo da chave (`sk-ant-…`), botão salvar/remover, e o passo a passo abaixo. O bloco do Gemini fica como está. A pesquisa de mercado por CNPJ passa a aceitar qualquer das duas chaves.
- Onde alguma tela checa `geminiApiKey` para liberar botão (ex.: `Settings.tsx`, `Taxes.tsx`): trocar por um helper `temChaveDeIA(companyProfile)`.

## Passo a passo que aparece na tela (texto fixo)

1. Entre em platform.claude.com e crie sua conta (pode usar o e-mail do Google).
2. No menu, abra **Billing** e coloque crédito. O mínimo é US$ 5, no cartão de crédito internacional.
3. Abra **API Keys** e clique em **Create Key**. Dê um nome, por exemplo "PLAN".
4. Copie a chave (começa com `sk-ant-`). Ela aparece uma vez só.
5. Cole aqui embaixo e clique em Salvar.

Aviso fixo: "A assinatura do Claude (Pro ou Max) não vale aqui. A chave usa crédito à parte, cobrado por uso."

## Tarefas

### 1. Cliente do Claude (`src/services/ia/`)
Testes (com `fetch` falso): monta a requisição certa (URL, cabeçalhos, modelo, sem a chave no corpo); devolve o texto juntando os blocos de texto; com `pesquisarNaWeb` inclui a ferramenta de pesquisa; `pedirJsonAoClaude` devolve o objeto; 401, sem crédito, 429 e 529 viram as mensagens em português; a chave não aparece em nenhuma mensagem de erro; `esquemaDoGeminiParaJsonSchema` converte OBJECT/ARRAY/STRING/NUMBER/BOOLEAN com `required`. Commit.

### 2. Escolha do provedor no serviço
Testes: sem escolha → Gemini (chamada do Gemini acontece, a do Claude não); `plan:ia:provedor = claude` → cada função exportada de texto chama o Claude; as estruturadas devolvem o mesmo formato; as três de pesquisa (CNPJ, mercado, impostos) pedem pesquisa na web; `editImageWithText` com Claude e sem chave do Gemini dá o erro combinado. Os testes atuais de `geminiService.test.ts` continuam passando sem alteração de expectativa. Commit.

### 3. Tipos, espelho no `localStorage` e Configurações
Testes: Settings mostra a pergunta e o passo a passo; salvar grava `claudeApiKey` e `provedorDeIA` e espelha; remover limpa; plano antigo sem os campos abre no Gemini; botões que dependiam de `geminiApiKey` liberam com a chave do Claude. Commit.

### 4. Ajuda
`HelpGuide`: uma entrada "Como usar o Claude no PLAN" com o mesmo passo a passo. Commit.

## Condições de parada

- A API da Anthropic não aceitar chamada direta do navegador, ou a pesquisa na web / saída estruturada não existir do jeito que o plano supõe: pare e relate o que a skill diz.
- Qualquer fluxo que hoje funciona com Gemini precisar mudar de comportamento: pare e relate.
- Precisar mexer em `supabase/**`: pare.

## Passos humanos

Nenhum. Publicação depois do merge é decisão do Leonardo.
