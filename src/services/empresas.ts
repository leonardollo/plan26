/**
 * Várias empresas no mesmo login.
 *
 * A empresa 1 é o plano de sempre (tabela `planos`, por `planos.ts`, sem mudança). As empresas 2 a 5 moram na
 * tabela `planos_das_empresas`, com as mesmas regras de acesso. Aqui ficam só as leituras e gravações das
 * empresas a mais e a lista de empresas de uma pessoa.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import {
    ANO_DO_PLANO_LEGADO, chaveLocalDoPlano, listarPlanosLocais, montarPlanoDoAnoSeguinte, type DadosDoPlano,
} from './planos';

export const EMPRESA_PRINCIPAL = 1;
export const MAXIMO_DE_EMPRESAS = 5;

const TABELA = 'planos_das_empresas';
/** Só o nome da empresa, tirado de dentro do JSON: a lista não baixa os planos inteiros. */
const NOME_NO_JSON = 'nome:dados->planData->companyProfile->>name';

export type Empresa = { numero: number; nome: string };

/** Número de empresa aceito (inteiro de 1 a 5); qualquer outra coisa é null. */
export function empresaValida(valor: unknown): number | null {
    const n = typeof valor === 'string' && /^\d+$/.test(valor) ? Number(valor) : valor;
    return typeof n === 'number' && Number.isInteger(n) && n >= EMPRESA_PRINCIPAL && n <= MAXIMO_DE_EMPRESAS ? n : null;
}

/** O nome na tela: o do cadastro, ou "Empresa N" enquanto ele está vazio. */
export function nomeDaEmpresa(empresa: Empresa): string {
    return empresa.nome.trim() || `Empresa ${empresa.numero}`;
}

/** A tabela das empresas ainda não existe neste banco (migração não aplicada). */
function tabelaAusente(erro: unknown): boolean {
    const codigo = (erro as { code?: unknown } | null)?.code;
    return codigo === '42P01' || codigo === 'PGRST205';
}

const texto = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

/** O nome do ano mais recente que tem nome. */
function nomeMaisRecente(linhas: { ano: unknown; nome: unknown }[]): string {
    const comNome = linhas.filter(l => texto(l.nome) !== '').sort((a, b) => Number(b.ano) - Number(a.ano));
    return comNome.length ? texto(comNome[0].nome) : '';
}

/**
 * As empresas da pessoa, em ordem. A 1 sempre vem, mesmo sem plano salvo.
 * `disponivel: false` quando o banco ainda não tem a tabela das empresas: aí só existe a 1 e não dá para criar outra.
 * Qualquer outro erro do banco é lançado.
 */
export async function listarEmpresas(cliente: SupabaseClient, uid: string): Promise<{ empresas: Empresa[]; disponivel: boolean }> {
    const principal = await cliente.from('planos').select(`ano, ${NOME_NO_JSON}`).eq('user_id', uid);
    if (principal.error) throw principal.error;
    const primeira: Empresa = { numero: EMPRESA_PRINCIPAL, nome: nomeMaisRecente((principal.data ?? []) as any[]) };

    const outras = await cliente.from(TABELA).select(`empresa, ano, ${NOME_NO_JSON}`).eq('user_id', uid);
    if (outras.error) {
        if (tabelaAusente(outras.error)) return { empresas: [primeira], disponivel: false };
        throw outras.error;
    }
    const linhas = ((outras.data ?? []) as any[]).filter(l => (empresaValida(l.empresa) ?? 0) > EMPRESA_PRINCIPAL);
    const numeros = [...new Set(linhas.map(l => Number(l.empresa)))].sort((a, b) => a - b);
    return {
        empresas: [primeira, ...numeros.map(numero => ({ numero, nome: nomeMaisRecente(linhas.filter(l => Number(l.empresa) === numero)) }))],
        disponivel: true,
    };
}

export async function listarPlanosDaEmpresa(cliente: SupabaseClient, uid: string, empresa: number): Promise<number[]> {
    const { data, error } = await cliente.from(TABELA).select('ano').eq('user_id', uid).eq('empresa', empresa);
    if (error) throw error;
    return [...new Set((data ?? []).map(l => Number(l.ano)))].sort((a, b) => a - b);
}

export async function carregarPlanoDaEmpresa(
    cliente: SupabaseClient, uid: string, empresa: number, ano: number,
): Promise<Partial<DadosDoPlano> | null> {
    const { data, error } = await cliente.from(TABELA).select('dados').eq('user_id', uid).eq('empresa', empresa).eq('ano', ano).maybeSingle();
    if (error) throw error;
    return (data?.dados as Partial<DadosDoPlano> | undefined) ?? null;
}

export async function salvarPlanoDaEmpresa(
    cliente: SupabaseClient, uid: string, empresa: number, ano: number, dados: DadosDoPlano,
): Promise<void> {
    const { error } = await cliente.from(TABELA).upsert({ user_id: uid, empresa, ano, dados }, { onConflict: 'user_id,empresa,ano' });
    if (error) throw error;
}

/** O ano seguinte de uma empresa, copiando o cadastro do ano de origem dela; se já existe, nada é sobrescrito. */
export async function criarPlanoDaEmpresaSeNaoExistir(
    cliente: SupabaseClient, uid: string, empresa: number, ano: number, anoOrigem: number, iniciais: DadosDoPlano,
): Promise<void> {
    const origem = (await carregarPlanoDaEmpresa(cliente, uid, empresa, anoOrigem)) ?? {};
    const dados = montarPlanoDoAnoSeguinte(origem, iniciais, ano - anoOrigem);
    const { error } = await cliente
        .from(TABELA)
        .upsert({ user_id: uid, empresa, ano, dados }, { onConflict: 'user_id,empresa,ano', ignoreDuplicates: true });
    if (error) throw error;
}

export const LIMITE_DE_EMPRESAS_ATINGIDO = `Este login já tem ${MAXIMO_DE_EMPRESAS} empresas, que é o máximo.`;

/** O próximo número livre depois dos que já existem, ou null quando o teto foi atingido. */
export function proximoNumeroDeEmpresa(numeros: number[]): number | null {
    const proximo = Math.max(EMPRESA_PRINCIPAL, ...numeros) + 1;
    return proximo <= MAXIMO_DE_EMPRESAS ? proximo : null;
}

export const EMPRESA_CRIADA_EM_OUTRA_ABA = 'Outra aba criou uma empresa ao mesmo tempo. Tente de novo.';

/** O banco recusou a linha porque ela já existe (chave repetida). */
const jaExiste = (erro: unknown): boolean => (erro as { code?: unknown } | null)?.code === '23505';

/**
 * Cria a próxima empresa da pessoa gravando o plano de `ano` com `dados` (em branco, montado por quem chama).
 * É um insert puro: se outra aba criou o mesmo número no meio do caminho, o banco recusa e a lista é lida de novo
 * para tentar o número seguinte. Assim duas abas nunca saem daqui com a mesma empresa "nova".
 */
export async function criarEmpresa(cliente: SupabaseClient, uid: string, ano: number, dados: DadosDoPlano): Promise<number> {
    for (let tentativa = 0; tentativa < MAXIMO_DE_EMPRESAS; tentativa++) {
        const { empresas, disponivel } = await listarEmpresas(cliente, uid);
        if (!disponivel) throw new Error('Este sistema ainda não está pronto para mais de uma empresa.');
        const numero = proximoNumeroDeEmpresa(empresas.map(e => e.numero));
        if (numero === null) throw new Error(LIMITE_DE_EMPRESAS_ATINGIDO);
        const { error } = await cliente.from(TABELA).insert({ user_id: uid, empresa: numero, ano, dados });
        if (!error) return numero;
        if (!jaExiste(error)) throw error;
    }
    throw new Error(EMPRESA_CRIADA_EM_OUTRA_ABA);
}

// ---------- navegador (modo local, sem servidor) ----------

/** A empresa 1 usa as chaves de sempre; as outras ganham `_e{n}` depois do uid. */
export function chaveLocalDaEmpresa(uid: string, empresa: number, ano: number): string {
    if (empresa === EMPRESA_PRINCIPAL) return chaveLocalDoPlano(uid, ano);
    const base = `${chaveLocalDoPlano(uid, ANO_DO_PLANO_LEGADO)}_e${empresa}`;
    return ano === ANO_DO_PLANO_LEGADO ? base : `${base}_${ano}`;
}

export function listarPlanosLocaisDaEmpresa(storage: Storage, uid: string, empresa: number): number[] {
    if (empresa === EMPRESA_PRINCIPAL) return listarPlanosLocais(storage, uid);
    const base = chaveLocalDaEmpresa(uid, empresa, ANO_DO_PLANO_LEGADO);
    const anos: number[] = [];
    for (let i = 0; i < storage.length; i++) {
        const chave = storage.key(i);
        if (!chave) continue;
        if (chave === base) anos.push(ANO_DO_PLANO_LEGADO);
        else if (chave.startsWith(`${base}_`) && /^\d{4}$/.test(chave.slice(base.length + 1))) anos.push(Number(chave.slice(base.length + 1)));
    }
    return [...new Set(anos)].sort((a, b) => a - b);
}

const nomeGravado = (storage: Storage, chave: string): string => {
    try {
        return texto(JSON.parse(storage.getItem(chave) ?? 'null')?.planData?.companyProfile?.name);
    } catch {
        return '';
    }
};

/** As empresas guardadas neste navegador. A 1 sempre vem. */
export function listarEmpresasLocais(storage: Storage, uid: string): Empresa[] {
    const lista: Empresa[] = [];
    for (let numero = EMPRESA_PRINCIPAL; numero <= MAXIMO_DE_EMPRESAS; numero++) {
        const anos = listarPlanosLocaisDaEmpresa(storage, uid, numero);
        if (numero !== EMPRESA_PRINCIPAL && anos.length === 0) continue;
        const nome = [...anos].reverse().map(ano => nomeGravado(storage, chaveLocalDaEmpresa(uid, numero, ano))).find(n => n !== '') ?? '';
        lista.push({ numero, nome });
    }
    return lista;
}
