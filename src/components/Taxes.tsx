import React, { useEffect, useRef, useState } from 'react';
import ImpostoPorProdutoCard from './impostos/ImpostoPorProdutoCard';
import { usePlan } from '../hooks/usePlanData';
import { MONTHS } from '../types';
import type { MonthlyData, TaxesData, View } from '../types';
import { formatCurrency, formatPercentage, formatNumber } from '../utils/formatters';
import {
    aliquotaDeducao, aliquotaDoAnoDoPlano, aliquotaSugeridaRedonda, textoDoMeioPonto, aliquotaEfetivaDoSimples, aliquotaPelosNumerosDoAnoBase, ANO_DA_CBS,
    cbsSugerida, compararRegimes, conferirAliquotaSugerida, faixaDoSimplesDoAnexo, LIMITE_DO_SIMPLES, REGIMES, impostosPagosPorTipoDoLevantamento, totalDeImpostosSobreAReceita,
    irpjCsllDoLevantamento, lerAnexoDoSimples, linhaPreenchidaPeloApp, num, numerosDoAnoBase,
    ACRESCIMO_DA_PRESUNCAO, ACRESCIMO_DO_PROJETO, IRPJ_ADICIONAL_LIMITE_ANUAL, irpjCsllPresumido, LIMITE_DA_PRESUNCAO_MAIOR,
    estimativaDeImpostosDoAno,
} from '../utils/calculos/impostos';
import type {
    AtividadeDoPresumido, ConferenciaDaAliquota, ContaDoPresumido, EstimativaDoRegime, FaltaNoComparativo, ParcelaDaEstimativa, Regime,
} from '../utils/calculos/impostos';
import { calcularPlanoFinanceiro2026 } from '../utils/calculos/planoFinanceiro';
import CurrencyInput from './shared/CurrencyInput';
import {
    getTaxRecommendation, iaConfigurada, motivoDoErroDaIa, pesquisarRegrasDeImpostoDoAno, ROTULOS_DOS_IMPOSTOS, sugerirImpostos,
} from '../services/geminiService';
import type { CampoDeImposto, IssDoMunicipioDaIa, RegraDoAno, RespostaDoIrDaIa, SugestaoDeImposto } from '../services/geminiService';
import ReactMarkdown from 'react-markdown';

// ===== TAB TYPES =====
type TaxTab = 'config' | 'reforma' | 'sugestao';

// ===== TIMELINE DATA =====
// ano-real:início
const timelineData = [
    { year: '2026', inicio: 2026, fim: 2026, title: 'Fase de Testes', color: 'bg-yellow-500', items: ['Alíquota-teste: 0,9% CBS + 0,1% IBS = 1%', 'PIS e COFINS continuam normalmente', 'Valor pago no teste é compensado com PIS/COFINS', 'Notas fiscais com novos campos CBS/IBS', 'Sem aumento real de carga tributária'] },
    { year: '2027', inicio: 2027, fim: 2028, title: 'Virada Federal', color: 'bg-red-500', items: ['PIS e COFINS são EXTINTOS definitivamente', 'CBS de 11,2% + 0,1% de IBS em 2027-28 (referência de 11,3% do TCU, a confirmar pelo Senado)', 'IPI reduzido a zero (exceto Zona Franca)', 'Split Payment obrigatório (imposto retido na hora)', 'Imposto Seletivo entra em vigor'] },
    { year: '2029-32', inicio: 2029, fim: 2032, title: 'Transição Estadual', color: 'bg-blue-500', items: ['Redução progressiva do ICMS e ISS', '2029: 90% ICMS/ISS + 10% IBS', '2030: 80% ICMS/ISS + 20% IBS', '2031: 70% ICMS/ISS + 30% IBS', '2032: 60% ICMS/ISS + 40% IBS'] },
    { year: '2033', inicio: 2033, fim: Infinity, title: 'Sistema Definitivo', color: 'bg-green-500', items: ['ICMS e ISS extintos totalmente', 'IBS em 100% da alíquota plena', 'IVA Dual completo (CBS + IBS)', 'Alíquota total estimada: 26,5% a 28,6%', 'Brasil entre maiores IVAs do mundo'] },
];
// ano-real:fim

// A fase da transição em que cai o ano do plano; ano anterior a todas não marca nenhuma.
const faseDoAno = (ano: number) => timelineData.find(fase => ano >= fase.inicio && ano <= fase.fim);

// ano-real:início
// Cita a alíquota de referência da lei (CBS_DE_REFERENCIA).
const DICA_CBS = 'Estimativa de 11,3% (referência calculada pelo TCU; o Senado ainda pode mudar) sobre a parte da receita que não é custo variável, porque a CBS desconta o crédito das compras. Deixe em branco para usar a sugestão.';
// A conta do Presumido mostra os dois resultados: a lei em vigor e o projeto que aguarda sanção (pesquisa de 06/12).
const ROTULO_DA_LEI = 'Lei em vigor (LC 224/2025, acréscimo de 10%)';
const ROTULO_DO_PROJETO = 'Projeto aprovado no Congresso, aguardando sanção (PLP 299/2026, acréscimo de 20%)';
// ano-real:fim

// O que a resposta da IA pode virar na tela: texto, títulos, listas, tabelas. Sem a, img, html.
const ELEMENTOS_DA_RESPOSTA = [
    'p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'strong', 'em', 'del', 'ul', 'ol', 'li', 'blockquote',
    'code', 'pre', 'hr', 'br', 'table', 'thead', 'tbody', 'tr', 'th', 'td',
];

// Na tela de Impostos, reais sem centavos: o número inteiro é mais fácil de ler. O compacto (R$ 1,2M) continua.
const reais = (valor: number | null | undefined, compacto = false): string => {
    const v = num(valor);
    if (compacto && Math.abs(v) >= 1000) return formatCurrency(v, true);
    return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 0, maximumFractionDigits: 0 });
};

// O percentual sugerido (tabela, números do ano base, IA) aparece e grava no meio ponto; o digitado fica como está.
const meioPonto = (valor: number) => textoDoMeioPonto(aliquotaSugeridaRedonda(valor));
const gravarMeioPonto = (valor: number) => String(aliquotaSugeridaRedonda(valor));

const pct = (valor: number) => valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
// Recebem número de "Usar" com mais casas do que a tela mostra.
const CAMPOS_QUE_RECEBEM_USAR: Array<keyof TaxesData> = ['aliquotaEfetiva', 'irpj', 'csll', 'iss'];
// A conta do sistema grava quatro casas, mas a tela (texto e botão) mostra duas: pedido do dono em 06/12.
// O total do item 3 sem zero sobrando: 8%, 10,8%, 7,68%.
const pctCurto = (valor: number) => num(valor).toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 2 });

// Valor de hoje e valor sugerido, como a linha da sugestão mostra.
const textoDoImposto = (campo: CampoDeImposto, valor: unknown): string => {
    if (valor === null || valor === undefined || valor === '') return 'vazio';
    if (campo === 'regimeTributario' || campo === 'anexoSimples') return String(valor);
    return formatPercentage(num(valor));
};
// A alíquota sugerida pela IA já chega no meio ponto: aparece sem casa sobrando (8%, 6,5%).
const textoDaSugestao = (campo: CampoDeImposto, valor: unknown): string =>
    campo === 'aliquotaEfetiva' && typeof valor === 'number' ? `${textoDoMeioPonto(valor)}%` : textoDoImposto(campo, valor);

interface LinhaDaSugestao extends SugestaoDeImposto { usada: boolean }
interface SugestaoNaTela {
    linhas: LinhaDaSugestao[];
    avisos: string[];
    vazia: boolean;
    irDaIa: RespostaDoIrDaIa | null;
    oQueMudaNoAno: string[];
    perguntasParaOContador: string[];
    naoSabe: CampoDeImposto[];
    regrasDoAno: RegraDoAno[];
    pesquisaFalhou: boolean;
    /** O que a IA não fechou na resposta (antes de qualquer "Ignorar"): a alíquota, ou o IRPJ e a CSLL do Presumido
     *  que ficam à parte. A tela completa com a conta do sistema; null quando ela fechou tudo. */
    faltaNaIa: 'aliquota' | 'ir' | null;
    oQueFaltou: string;
    issDaIa: IssDoMunicipioDaIa | null;
    /** A alíquota da IA aceita e a resposta do IR que ficou no plano naquele clique: para saber, ao aceitar o regime
     *  depois, se o aluno mexeu à mão desde então. */
    aliquotaAceita?: { valor: number; respostaNaHora: boolean | undefined };
}

// O que é cada regime, em português simples. O limite do Simples vem da tabela (LIMITE_DO_SIMPLES); o do Presumido
// não está no código, então a tela não inventa número.
const SOBRE_OS_REGIMES = (limiteDoSimples: string): Record<Regime, { oQueE: string; quemPode: string; incide: string; valeAPena: string }> => ({
    'Simples Nacional': {
        oQueE: 'Um jeito simplificado de pagar: quase todos os impostos numa guia só, todo mês.',
        quemPode: `Empresas que faturam até ${limiteDoSimples} por ano, em atividades permitidas.`,
        incide: 'Uma guia só, calculada sobre o faturamento. O percentual sobe conforme a empresa fatura mais.',
        valeAPena: 'Costuma valer para empresas menores e, em serviços, para quem tem folha de pagamento alta. Confirme com o contador.',
    },
    'Lucro Presumido': {
        oQueE: 'O governo supõe que o lucro é uma parte fixa do faturamento e cobra o imposto de renda sobre essa suposição.',
        quemPode: 'Há um limite de faturamento; confirme com o contador.',
        incide: 'Impostos sobre o faturamento + imposto de renda e contribuição social sobre um lucro presumido (uma parte do faturamento), mesmo que o lucro de verdade seja outro.',
        valeAPena: 'Costuma valer quando a margem de lucro de verdade é alta e a folha de pagamento é baixa. Confirme com o contador.',
    },
    'Lucro Real': {
        oQueE: 'O imposto de renda é calculado sobre o lucro de verdade, apurado na contabilidade.',
        quemPode: 'Qualquer empresa pode escolher; algumas são obrigadas. Confirme com o contador.',
        incide: 'Impostos sobre o faturamento + imposto de renda e contribuição social sobre o lucro de verdade; com prejuízo, não há imposto de renda.',
        valeAPena: 'Costuma valer quando a margem é baixa ou há prejuízo, e quando há muitas compras que geram crédito. Confirme com o contador.',
    },
});

// Espera da IA: o pedido de produção levou de 1 a 2,5 minutos (06/12). Passou de 4, a tela desiste e diz isso; a
// resposta que chegar depois é ignorada (o pedido em si não é cancelado).
const LIMITE_DA_ESPERA_MS = 4 * 60 * 1000;
const DEMOROU_DEMAIS = 'A IA demorou demais. Tente de novo.';
const TEXTO_DA_ESPERA = 'Costuma levar de 1 a 3 minutos; pode continuar usando a tela.';
class EsperaEsgotada extends Error {}
const comLimiteDeTempo = <T,>(promessa: Promise<T>): Promise<T> => new Promise<T>((resolve, reject) => {
    const relogio = setTimeout(() => reject(new EsperaEsgotada(DEMOROU_DEMAIS)), LIMITE_DA_ESPERA_MS);
    promessa.then(
        valor => { clearTimeout(relogio); resolve(valor); },
        erro => { clearTimeout(relogio); reject(erro); },
    );
});
const mensagemDoErro = (erro: unknown) => (erro instanceof EsperaEsgotada ? DEMOROU_DEMAIS : motivoDoErroDaIa(erro));
// Segundos desde que `ativo` virou true; volta a 0 quando para.
const useSegundosDesde = (ativo: boolean): number => {
    const [segundos, setSegundos] = useState(0);
    useEffect(() => {
        setSegundos(0);
        if (!ativo) return;
        const inicio = Date.now();
        const id = setInterval(() => setSegundos(Math.floor((Date.now() - inicio) / 1000)), 1000);
        return () => clearInterval(id);
    }, [ativo]);
    return segundos;
};
const tempoDecorrido = (segundos: number) => `${Math.floor(segundos / 60)}:${String(segundos % 60).padStart(2, '0')}`;

// Lucro Presumido: alíquota da IA sem a resposta do IR deixaria a DRE descontar o IR duas vezes (ou nenhuma).
const SEM_RESPOSTA_DO_IR = 'A IA não disse se o imposto de renda está dentro desse percentual; não usei.';

const Taxes: React.FC<{ onIrPara?: (v: View) => void }> = ({ onIrPara }) => {
    const { taxes, updateTaxes, updateImpostoPorProduto, applyTaxesTo2025, summary2025, planData, goals2026, scenarios2026, baseScenario, anoPlano, anoBase } = usePlan();
    // Sugestão da IA para os campos: fica só na tela até o aluno clicar em "Usar".
    const [sugestaoDaIa, setSugestaoDaIa] = useState<SugestaoNaTela | null>(null);
    const [carregandoSugestao, setCarregandoSugestao] = useState(false);
    const [erroDaSugestao, setErroDaSugestao] = useState('');
    // A demora não é problema de chave: sem o atalho para Configurações.
    const [erroDaSugestaoFoiDemora, setErroDaSugestaoFoiDemora] = useState(false);
    const [semChaveDeIa, setSemChaveDeIa] = useState(false);
    // A conta do IRPJ e da CSLL pela regra do governo: só na tela até o aluno clicar em "Usar".
    const [regraDoGovernoAberta, setRegraDoGovernoAberta] = useState(false);
    const [atividadeDoPresumido, setAtividadeDoPresumido] = useState<AtividadeDoPresumido>('servicos');

    const pedirSugestaoDaIa = async () => {
        setErroDaSugestao('');
        setSugestaoDaIa(null);
        if (!iaConfigurada(planData.companyProfile)) {
            setSemChaveDeIa(true);
            return;
        }
        setSemChaveDeIa(false);
        setCarregandoSugestao(true);
        const anos = { anoPlano, anoBase };
        const pedido = async () => {
            // A pesquisa das regras do ano é um extra: falhou ou veio vazia, a sugestão segue só com os números.
            let regrasDoAno: RegraDoAno[] = [];
            try {
                regrasDoAno = (await pesquisarRegrasDeImpostoDoAno(planData.companyProfile, taxes.regimeTributario, anos)) ?? [];
            } catch {
                regrasDoAno = [];
            }
            const resposta = await sugerirImpostos({
                cnpj: planData.companyProfile?.cnpj,
                perfil: planData.companyProfile,
                regimeAtual: taxes.regimeTributario,
                receitaAnoBase: receitaBruta2025,
                pagos: { anoBase: taxes.totalImpostos2025, anoAnterior: taxes.totalImpostos2024 },
                anos,
                receitaMeta: somaDoAno(goals2026?.financeiras?.metaReceita),
                folhaAnoBase: somaDoAno(baseDoPlano?.folhaPagamento?.values2025),
                anexo: taxes.anexoSimples ?? undefined,
                pagosPorTipo: impostosPagosPorTipoDoLevantamento(planData.levantamento),
                regrasDoAno,
            });
            return { resposta, regrasDoAno };
        };
        try {
            const { resposta, regrasDoAno } = await comLimiteDeTempo(pedido());
            const sugestoes = resposta?.sugestoes ?? [];
            const tem = (campo: CampoDeImposto) => sugestoes.some(s => s.campo === campo);
            const irDaIa = resposta?.aliquotaIncluiIrpjCsll ?? null;
            const regimeDaResposta = sugestoes.find(s => s.campo === 'regimeTributario')?.valor ?? taxes.regimeTributario;
            // Sem alíquota, ou no Presumido sem o IR à parte (a IA não disse que ele está dentro): a tela completa.
            const faltaNaIa: SugestaoNaTela['faltaNaIa'] = !tem('aliquotaEfetiva') ? 'aliquota'
                : regimeDaResposta === 'Lucro Presumido' && irDaIa?.valor !== true && !(tem('irpj') && tem('csll')) ? 'ir'
                : null;
            setSugestaoDaIa({
                linhas: sugestoes.map(s => ({ ...s, usada: false })),
                avisos: resposta?.avisos ?? [],
                vazia: sugestoes.length === 0,
                irDaIa,
                oQueMudaNoAno: resposta?.oQueMudaNoAno ?? [],
                perguntasParaOContador: resposta?.perguntasParaOContador ?? [],
                naoSabe: resposta?.naoSabe ?? [],
                regrasDoAno,
                pesquisaFalhou: regrasDoAno.length === 0,
                faltaNaIa,
                oQueFaltou: resposta?.oQueFaltou ?? '',
                issDaIa: resposta?.issDoMunicipio ?? null,
            });
        } catch (error) {
            setErroDaSugestao(mensagemDoErro(error));
            setErroDaSugestaoFoiDemora(error instanceof EsperaEsgotada);
        } finally {
            setCarregandoSugestao(false);
        }
    };
    const segundosDaSugestao = useSegundosDesde(carregandoSugestao);

    // Só o clique grava, pelo mesmo atualizador dos campos da tela.
    const usarSugestoes = (campos: CampoDeImposto[]) => {
        if (!sugestaoDaIa) return;
        let aUsar = sugestaoDaIa.linhas.filter(l => !l.usada && campos.includes(l.campo));
        const avisos = [...sugestaoDaIa.avisos];
        const regimeDepois = aUsar.find(l => l.campo === 'regimeTributario')?.valor ?? taxes.regimeTributario;
        const { irDaIa } = sugestaoDaIa;
        // No Lucro Presumido a alíquota só entra com a resposta da IA sobre o IR, gravada junto. Só no clique que aceita
        // a própria alíquota: aceitar outra linha depois não pode desfazer o que o aluno mudou à mão.
        const aliquotaNoPresumido = regimeDepois === 'Lucro Presumido' && aUsar.some(l => l.campo === 'aliquotaEfetiva');
        if (aliquotaNoPresumido && !irDaIa) {
            aUsar = aUsar.filter(l => l.campo !== 'aliquotaEfetiva');
            if (!avisos.includes(SEM_RESPOSTA_DO_IR)) avisos.push(SEM_RESPOSTA_DO_IR);
        }
        aUsar.forEach(l => updateTaxes(l.campo, String(l.valor)));
        if (aliquotaNoPresumido && irDaIa) updateTaxes('aliquotaIncluiIrpjCsll', irDaIa.valor ? 'sim' : 'nao');
        const linhaDaAliquota = aUsar.find(l => l.campo === 'aliquotaEfetiva');
        let { aliquotaAceita } = sugestaoDaIa;
        if (linhaDaAliquota) {
            aliquotaAceita = {
                valor: Number(linhaDaAliquota.valor),
                respostaNaHora: aliquotaNoPresumido && irDaIa ? irDaIa.valor : taxes.aliquotaIncluiIrpjCsll,
            };
        } else if (regimeDepois === 'Lucro Presumido' && aUsar.some(l => l.campo === 'regimeTributario') && irDaIa && aliquotaAceita
            // Alíquota aceita antes (fora do Presumido) e regime agora: a resposta da IA vale só se o aluno não mudou,
            // à mão, nem a alíquota nem a resposta desde aquele clique.
            && num(taxes.aliquotaEfetiva) === aliquotaAceita.valor && taxes.aliquotaIncluiIrpjCsll === aliquotaAceita.respostaNaHora) {
            updateTaxes('aliquotaIncluiIrpjCsll', irDaIa.valor ? 'sim' : 'nao');
            aliquotaAceita = { ...aliquotaAceita, respostaNaHora: irDaIa.valor };
        }
        setSugestaoDaIa({
            ...sugestaoDaIa,
            aliquotaAceita,
            avisos,
            linhas: sugestaoDaIa.linhas.map(l => (aUsar.includes(l) ? { ...l, usada: true } : l)),
        });
    };
    const ignorarSugestao = (campo: CampoDeImposto) => {
        if (!sugestaoDaIa) return;
        setSugestaoDaIa({ ...sugestaoDaIa, linhas: sugestaoDaIa.linhas.filter(l => l.campo !== campo) });
    };
    const prevTaxesRef = useRef<string>('');
    const [activeTab, setActiveTab] = useState<TaxTab>('config');
    const [taxRecommendation, setTaxRecommendation] = useState<string>('');
    const [isLoadingRecommendation, setIsLoadingRecommendation] = useState(false);
    const [recommendationError, setRecommendationError] = useState<string>('');
    const [recomendacaoFoiDemora, setRecomendacaoFoiDemora] = useState(false);
    const segundosDaRecomendacao = useSegundosDesde(isLoadingRecommendation);
    // Faturamento digitado só para a conta da tabela do Simples; não é gravado no plano.
    // Começa vazio (undefined) e mostra a receita da Coleta; ao editar passa a valer o que o aluno digitou.
    const [faturamentoDigitado, setFaturamentoDigitado] = useState<number | null | undefined>(undefined);

    const handleGetTaxRecommendation = async () => {
        const cnpj = planData.companyProfile?.cnpj;
        if (!cnpj || cnpj.replace(/[^\d]/g, '').length !== 14) {
            setRecommendationError('CNPJ não configurado. Vá em Configurações e preencha o CNPJ da empresa.');
            return;
        }
        setIsLoadingRecommendation(true);
        setRecommendationError('');
        setTaxRecommendation('');
        try {
            const result = await comLimiteDeTempo(getTaxRecommendation(
                cnpj,
                taxes.regimeTributario || 'Não informado',
                calculatedRate,
                receitaBruta2025,
                { anoPlano, anoBase },
                // Os "valores pagos" dos Detalhes: a tela diz que servem para a análise da IA.
                { anoBase: taxes.totalImpostos2025, anoAnterior: taxes.totalImpostos2024 },
            ));
            setTaxRecommendation(result);
        } catch (error) {
            setRecommendationError(mensagemDoErro(error));
            setRecomendacaoFoiDemora(error instanceof EsperaEsgotada);
        } finally {
            setIsLoadingRecommendation(false);
        }
    };

    // Alíquota sobre a receita, sem IRPJ/CSLL fora do Simples: eles entram na DRE, sobre o lucro.
    // Por isso a simulação da reforma (aba Simulador) compara só os tributos sobre consumo, que a reforma substitui.
    const calculatedRate = aliquotaDeducao(taxes);

    const totalEncargos = (taxes.inssPatronal || 0) + (taxes.fgts || 0) + (taxes.ratTerceiros || 0);

    // A partir da CBS, o imposto sobre a receita do ano do plano difere do ano base: PIS e COFINS valem só para a base.
    const temCbs = anoPlano >= ANO_DA_CBS;
    const faseDoPlano = faseDoAno(anoPlano);
    const baseDoPlano = planData.financialSheet;
    // Regime vazio vale Simples, como nas contas (regimeDe).
    const ehSimples = !taxes.regimeTributario || taxes.regimeTributario === 'Simples Nacional';
    const foraDoSimples = !ehSimples;
    const efetivaPreenchida = num(taxes.aliquotaEfetiva) > 0;

    const somaDoAno = (valores: MonthlyData | undefined) => MONTHS.reduce((s, m) => s + num(valores?.[m]), 0);
    const receitaDaColeta = somaDoAno(baseDoPlano?.receitaBruta?.values2025);
        const aliquotaPelaColeta = aliquotaPelosNumerosDoAnoBase(baseDoPlano ?? {});
    const numerosDaColeta = numerosDoAnoBase(baseDoPlano ?? {});
    // O que o próprio app gravou na linha de impostos não confirma nada: sugerir isso seria um círculo.
    const linhaDoApp = aliquotaPelaColeta !== null && linhaPreenchidaPeloApp(baseDoPlano ?? {}, aliquotaDeducao(taxes));
    const irpjMaisCsll = num(taxes.irpj) + num(taxes.csll);
    const podeUsarPelaColeta = aliquotaPelaColeta !== null && !linhaDoApp;

    const anexoLido = lerAnexoDoSimples(taxes.anexoSimples);
    const faturamentoMostrado = faturamentoDigitado !== undefined ? faturamentoDigitado : (receitaDaColeta > 0 ? receitaDaColeta : null);
    const faturamentoSimples = num(faturamentoMostrado);
    const aliquotaSimples = anexoLido ? aliquotaEfetivaDoSimples(anexoLido, faturamentoSimples) : null;
    const faixaSimples = anexoLido ? faixaDoSimplesDoAnexo(anexoLido, faturamentoSimples) : null;

    // Os detalhes abrem sozinhos quando há número lá dentro que as contas usam (sem o número único) ou quando o
    // Lucro Presumido precisa de IRPJ e CSLL; o que o aluno digitou nunca fica escondido sem aviso.
    const camposDeDetalhe: Array<keyof TaxesData> = [
        'simplesNacional', 'iss', 'icms', 'cbsEfetiva', 'pis', 'cofins', 'irpj', 'csll',
        'inssPatronal', 'fgts', 'ratTerceiros', 'totalImpostos2024', 'totalImpostos2025',
    ];
    const presumidoSemAliquotaUnica = taxes.regimeTributario === 'Lucro Presumido' && !efetivaPreenchida;
    const [detalhesAbertos, setDetalhesAbertos] = useState<boolean>(
        () => presumidoSemAliquotaUnica || (!efetivaPreenchida && camposDeDetalhe.some(c => num(taxes[c]) > 0)),
    );
    useEffect(() => {
        if (presumidoSemAliquotaUnica) setDetalhesAbertos(true);
    }, [presumidoSemAliquotaUnica]);

    useEffect(() => {
        if (taxes.totalEncargosFolha !== totalEncargos) {
            updateTaxes('totalEncargosFolha', totalEncargos.toString());
        }
    }, [taxes.inssPatronal, taxes.fgts, taxes.ratTerceiros]);

    useEffect(() => {
        const taxKey = JSON.stringify({
            regimeTributario: taxes.regimeTributario,
            aliquotaEfetiva: taxes.aliquotaEfetiva,
            simplesNacional: taxes.simplesNacional,
            iss: taxes.iss, icms: taxes.icms, pis: taxes.pis,
            cofins: taxes.cofins, irpj: taxes.irpj, csll: taxes.csll
        });
        // Só preenche linha vazia: o imposto do ano base digitado à mão na Coleta fica (decisão do usuário).
        // Para sobrescrever, o cliente usa o botão "Calcular" da Coleta, que pede confirmação.
        const impostos2025 = planData.financialSheet?.impostosSobreFaturamento?.values2025 || {};
        const linhaVazia = Object.values(impostos2025).every(v => num(v) === 0);
        if (prevTaxesRef.current && prevTaxesRef.current !== taxKey && calculatedRate > 0 && linhaVazia) {
            applyTaxesTo2025();
        }
        prevTaxesRef.current = taxKey;
    }, [taxes.regimeTributario, taxes.aliquotaEfetiva, taxes.simplesNacional,
        taxes.iss, taxes.icms, taxes.pis, taxes.cofins, taxes.irpj, taxes.csll]);

    const receitaBruta2025 = summary2025?.receitaBrutaTotal || 0;
    const impostoCalculado = receitaBruta2025 * (calculatedRate / 100);

    // Simulação de impacto da reforma
    // CBS + IBS do sistema completo, que só vale quando ICMS e ISS acabam (LC 214/2025); estimativas oficiais vão de 26,5% a ~28%.
    const ivaEstimado = 27.5;
    const impostoNovoSistema = receitaBruta2025 * (ivaEstimado / 100);
    const diferencaImposto = impostoNovoSistema - impostoCalculado;
    const isServicos = taxes.regimeTributario !== 'Simples Nacional' && (taxes.iss || 0) > 0;

    const handleCurrencyChange = (name: keyof TaxesData, value: string) => {
        updateTaxes(name, value);
    };

    const renderPercentInput = (
        name: keyof TaxesData,
        label: string,
        hint?: string,
        disabled: boolean = false,
        opcoes?: { placeholder?: string; vazioQuandoZero?: boolean; grande?: boolean },
    ) => {
        const lido = taxes[name] as number ?? null;
        // Campo apagado grava 0; quando 0 significa "usar a sugestão", o campo fica vazio para o placeholder aparecer.
        const value = opcoes?.vazioQuandoZero && num(lido) === 0 ? null : lido;
        return (
            <div>
                <label htmlFor={name} className="block text-sm font-medium text-gray-700">{label}</label>
                <div className="mt-1 relative rounded-md shadow-sm">
                    <CurrencyInput
                        value={value}
                        onChange={(v) => handleCurrencyChange(name, v)}
                        className={`block w-full rounded-xl border border-gray-300 shadow-sm focus:border-brand-orange focus:ring-brand-orange ${opcoes?.grande ? 'text-2xl font-bold p-3 pr-10' : 'sm:text-sm p-2 pr-8'} ${disabled ? 'bg-gray-100' : ''}`}
                        placeholder={opcoes?.placeholder ?? '0'}
                        disabled={disabled}
                        percentual
                        // Campos que recebem número de "Usar" (quatro casas) e a tela mostra com duas: passar pelo campo
                        // sem digitar regravaria o número arredondado.
                        soGravaSeEditou={CAMPOS_QUE_RECEBEM_USAR.includes(name)}
                        aria-label={label}
                    />
                    <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3">
                        <span className="text-gray-500 sm:text-sm">%</span>
                    </div>
                </div>
                {hint && <p className="mt-1 text-xs text-gray-500">{hint}</p>}
            </div>
        );
    };

    const renderCurrencyField = (name: keyof TaxesData, label: string, hint?: string) => {
        const value = taxes[name] as number ?? null;
        return (
            <div>
                <label htmlFor={name} className="block text-sm font-medium text-gray-700">{label}</label>
                <div className="mt-1 relative rounded-md shadow-sm">
                    <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 z-10">
                        <span className="text-gray-500 sm:text-sm">R$</span>
                    </div>
                    <CurrencyInput
                        value={value}
                        onChange={(v) => handleCurrencyChange(name, v)}
                        className="block w-full rounded-xl border border-gray-300 shadow-sm focus:border-brand-orange focus:ring-brand-orange sm:text-sm p-2 pl-8"
                        placeholder="0"
                        aria-label={label}
                    />
                </div>
                {hint && <p className="mt-1 text-xs text-gray-500">{hint}</p>}
            </div>
        );
    };

    // Lucro Presumido com o percentual único: ele inclui IRPJ e CSLL? Sem o percentual a pergunta não muda nada.
    const perguntaDoIrNoPresumido = taxes.regimeTributario === 'Lucro Presumido' && efetivaPreenchida;
    // Ausente (plano antigo) vale sim: os números de hoje não mudam.
    const respostaDoIr: 'sim' | 'nao' = taxes.aliquotaIncluiIrpjCsll === false ? 'nao' : 'sim';
    const irDoLevantamento = irpjCsllDoLevantamento(planData.levantamento, receitaDaColeta);
    const preencherIr = (irpj: string, csll: string) => {
        updateTaxes('irpj', irpj);
        updateTaxes('csll', csll);
    };
    const usarIrDoLevantamento = (percentual: number) => {
        updateTaxes('aliquotaIncluiIrpjCsll', 'nao');
        preencherIr(percentual.toFixed(2), '0');
    };
    // Resposta ausente é o padrão de plano antigo: a conta segue "sim", mas o aluno nunca respondeu. Um clique em
    // "Sim" grava o true explícito, e isso já conta como resposta (nenhum número muda: ausente e true contam igual).
    const irNaoRespondido = perguntaDoIrNoPresumido && taxes.aliquotaIncluiIrpjCsll === undefined;
    // Abaixo de 11% é difícil caber o IR do Presumido (só ele passa de 7% em serviços) junto com o imposto da venda.
    const ALIQUOTA_QUE_PARECE_SEM_IR = 11;
    const avisoDoIr = irNaoRespondido && (irDoLevantamento !== null || num(taxes.aliquotaEfetiva) < ALIQUOTA_QUE_PARECE_SEM_IR);
    // "Sim" explícito é resposta (só nasce de clique), mas com IR pago à parte no levantamento vale uma conferência.
    const notaDoIrNoLevantamento = perguntaDoIrNoPresumido && taxes.aliquotaIncluiIrpjCsll === true && irDoLevantamento
        ? `No levantamento há ${reais(irDoLevantamento.valor)} de IRPJ e CSLL pagos à parte (${pct(irDoLevantamento.percentual)}% da receita). Confira se os ${pctCurto(num(taxes.aliquotaEfetiva))}% já incluem esse valor.`
        : null;
    const renderAvisoDoIr = (testId: string) => (
        <div data-testid={testId} className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
            <p>
                {'Parece que falta o imposto de renda. No Lucro Presumido de serviços, só IRPJ e CSLL costumam passar de 7% da receita. '}
                {irDoLevantamento
                    ? `Com o que você informou no levantamento (${pctCurto(irDoLevantamento.percentual)}%), o total seria ${pctCurto(num(taxes.aliquotaEfetiva) + irDoLevantamento.percentual)}%, e não ${pctCurto(num(taxes.aliquotaEfetiva))}%.`
                    : 'Responda a pergunta logo abaixo do percentual: se ele não inclui o imposto de renda, marque "Não" e calcule pela regra do governo.'}
            </p>
            {irDoLevantamento && (
                <button type="button" onClick={() => usarIrDoLevantamento(irDoLevantamento.percentual)} className={BOTAO_SECUNDARIO}>
                    {`Usar ${pct(irDoLevantamento.percentual)}%`}
                </button>
            )}
        </div>
    );
    const RADIO = 'flex items-center gap-2 rounded-xl border border-gray-300 px-4 py-2 text-sm font-medium cursor-pointer has-[:checked]:border-brand-orange has-[:checked]:bg-orange-50';
    const BOTAO_SECUNDARIO = 'rounded-xl border border-brand-orange px-4 py-2 text-sm font-semibold text-brand-orange hover:bg-orange-50';

    // A conta do governo sobre a meta de receita, linha a linha, pela lei em vigor e pelo projeto; só o "Usar" grava.
    // Qual opção o IRPJ e a CSLL gravados já são (duas casas): só mostra, nunca grava.
    const arred2 = (v: number) => Math.round(v * 100) / 100;
    const opcaoDoIrEmUso = () => {
        const i = arred2(num(taxes.irpj)), c = arred2(num(taxes.csll));
        const preenchido = i + c > 0;
        // Com "Sim" (ou sem resposta) o IRPJ e a CSLL gravados não são descontados à parte: nenhuma opção está em uso.
        const foraDaVenda = taxes.aliquotaIncluiIrpjCsll === false;
        const bate = (irpj: number, csll: number) => preenchido && foraDaVenda && i === arred2(irpj) && c === arred2(csll);
        const lei = irpjCsllPresumido({ receitaAnual: receitaMeta, tipo: atividadeDoPresumido, acrescimo: ACRESCIMO_DA_PRESUNCAO });
        const projeto = irpjCsllPresumido({ receitaAnual: receitaMeta, tipo: atividadeDoPresumido, acrescimo: ACRESCIMO_DO_PROJETO });
        const emUso = {
            lei: !!lei && bate(lei.irpjPct, lei.csllPct),
            projeto: !!projeto && bate(projeto.irpjPct, projeto.csllPct),
            levantamento: !!irDoLevantamento && bate(irDoLevantamento.percentual, 0),
        };
        return { ...emUso, aMao: preenchido && foraDaVenda && !emUso.lei && !emUso.projeto && !emUso.levantamento, irpj: num(taxes.irpj), csll: num(taxes.csll) };
    };
    const ETIQUETA_EM_USO = 'Em uso no seu plano';
    const TITULO_DAS_OPCOES_DO_IR = 'Escolha uma opção para o IRPJ e a CSLL. Só uma vale.';
    const renderContaDoPresumido = (testId: string, rotulo: string, conta: ContaDoPresumido, emUso: boolean) => (
        <div data-testid={testId} className="space-y-1 rounded-xl border border-gray-200 bg-white p-3 text-sm text-gray-700">
            <p className="font-semibold text-gray-900">{rotulo}</p>
            {emUso && <p data-testid={`${testId}-em-uso`} className="text-xs font-semibold text-green-700">{ETIQUETA_EM_USO}</p>}
            <p>{`Base até ${reais(LIMITE_DA_PRESUNCAO_MAIOR)}: ${pctCurto(conta.presuncaoIrpj * 100)}% de ${reais(conta.receitaAteOLimite)} = ${reais(conta.baseAteOLimite)}`}</p>
            {conta.receitaAcimaDoLimite > 0 && (
                <p>{`Base acima de ${reais(LIMITE_DA_PRESUNCAO_MAIOR)}: ${pctCurto(conta.presuncaoIrpjAcima * 100)}% de ${reais(conta.receitaAcimaDoLimite)} = ${reais(conta.baseAcimaDoLimite)}`}</p>
            )}
            <p>{`IRPJ (15% da base de ${reais(conta.baseIrpj)}): ${reais(conta.irpjNormal)}`}</p>
            <p>{`Adicional de 10% sobre o que passa de ${reais(IRPJ_ADICIONAL_LIMITE_ANUAL)}: ${reais(conta.adicional)}`}</p>
            <p>{`CSLL (9% da base de ${reais(conta.baseCsll)}): ${reais(conta.csll)}`}</p>
            <p className="font-bold text-gray-900">{`Total: ${reais(conta.total)} (${pctCurto(conta.totalPct)}% da receita)`}</p>
            <button
                type="button"
                onClick={() => preencherIr(String(conta.irpjPct), String(conta.csllPct))}
                disabled={emUso}
                className={`${BOTAO_SECUNDARIO} disabled:cursor-not-allowed disabled:opacity-50`}
            >
                {emUso ? 'Já está em uso' : `Usar IRPJ ${pctCurto(conta.irpjPct)}% e CSLL ${pctCurto(conta.csllPct)}%`}
            </button>
        </div>
    );
    const renderRegraDoGoverno = () => {
        const pelaLei = irpjCsllPresumido({ receitaAnual: receitaMeta, tipo: atividadeDoPresumido, acrescimo: ACRESCIMO_DA_PRESUNCAO });
        const peloProjeto = irpjCsllPresumido({ receitaAnual: receitaMeta, tipo: atividadeDoPresumido, acrescimo: ACRESCIMO_DO_PROJETO });
        const emUso = opcaoDoIrEmUso();
        return (
            <div data-testid="regra-do-governo" data-guia="imp-regra-do-governo" className="space-y-3 rounded-xl border border-gray-200 bg-white p-3">
                <div role="radiogroup" aria-label="Atividade da empresa" className="flex flex-wrap gap-3">
                    {([['servicos', 'Serviços'], ['comercio', 'Comércio e indústria']] as const).map(([valor, rotulo]) => (
                        <label key={valor} className={RADIO}>
                            <input
                                type="radio"
                                name="atividade-do-presumido"
                                value={valor}
                                checked={atividadeDoPresumido === valor}
                                onChange={() => setAtividadeDoPresumido(valor)}
                            />
                            {rotulo}
                        </label>
                    ))}
                </div>
                <p className="text-sm font-semibold text-gray-900">{TITULO_DAS_OPCOES_DO_IR}</p>
                {pelaLei && peloProjeto ? (
                    <>
                        <p className="text-sm text-gray-700">{`Sobre a meta de receita de ${anoPlano} (${reais(receitaMeta)}).`}</p>
                        <div className="grid gap-3 md:grid-cols-2">
                            {renderContaDoPresumido('conta-lei', ROTULO_DA_LEI, pelaLei, emUso.lei)}
                            {renderContaDoPresumido('conta-projeto', ROTULO_DO_PROJETO, peloProjeto, emUso.projeto)}
                        </div>
                    </>
                ) : (
                    <p className="text-sm text-gray-600">{`Defina a meta de receita de ${anoPlano} em Metas para calcular.`}</p>
                )}
                <p className="text-xs text-gray-500">{`Conta pela lei: presunção do lucro, IRPJ de 15% com o adicional de 10% e CSLL de 9%. Confirme com o contador qual vale para ${anoPlano}.`}</p>
            </div>
        );
    };

    const renderPerguntaDoIr = () => (
        <div data-guia="imp-pergunta-ir" className="space-y-3 rounded-xl border border-gray-200 bg-gray-50 p-4">
            <div role="radiogroup" aria-labelledby="pergunta-ir-presumido" className="space-y-2">
                <p id="pergunta-ir-presumido" className="text-sm font-semibold text-gray-900">Esse percentual já inclui o imposto de renda e a contribuição social (IRPJ e CSLL)?</p>
                <div className="flex flex-wrap gap-3">
                    {([['sim', 'Sim'], ['nao', 'Não']] as const).map(([valor, rotulo]) => (
                        <label key={valor} className={RADIO}>
                            <input
                                type="radio"
                                name="aliquota-inclui-ir"
                                value={valor}
                                checked={respostaDoIr === valor}
                                onChange={() => updateTaxes('aliquotaIncluiIrpjCsll', valor)}
                                // O "Sim" de plano antigo já vem marcado e não dispara onChange: o clique grava a resposta.
                                onClick={() => { if (irNaoRespondido && valor === 'sim') updateTaxes('aliquotaIncluiIrpjCsll', 'sim'); }}
                            />
                            {rotulo}
                        </label>
                    ))}
                </div>
            </div>
            {respostaDoIr === 'sim' && irpjMaisCsll > 0 && (
                <p data-testid="ir-ja-dentro" className="text-sm text-gray-700">O seu plano diz que o IRPJ e a CSLL já estão dentro do imposto sobre a venda.</p>
            )}
            {respostaDoIr === 'nao' && (
                <div className="space-y-3">
                    <div data-guia="imp-irpj-csll" className="grid gap-4 sm:grid-cols-2">
                        {renderPercentInput('irpj', 'IRPJ (% sobre a receita)')}
                        {renderPercentInput('csll', 'CSLL (% sobre a receita)')}
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <button type="button" data-guia="imp-regra-abrir" onClick={() => setRegraDoGovernoAberta(aberta => !aberta)} aria-expanded={regraDoGovernoAberta} className={BOTAO_SECUNDARIO}>Calcular pela regra do governo</button>
                    </div>
                    {regraDoGovernoAberta && renderRegraDoGoverno()}
                    {(() => {
                        const uso = opcaoDoIrEmUso();
                        return uso.aMao ? (
                            <p data-testid="ir-digitado-a-mao" className="text-sm text-gray-700">{`O seu plano está com IRPJ ${pctCurto(uso.irpj)}% e CSLL ${pctCurto(uso.csll)}%, digitados à mão.`}</p>
                        ) : null;
                    })()}
                    {irpjMaisCsll <= 0 && (
                        <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">Sem esses dois percentuais o imposto de renda fica zerado no resultado.</p>
                    )}
                </div>
            )}
            {irDoLevantamento && (
                <div className="space-y-2 rounded-xl border border-blue-100 bg-blue-50 p-3 text-sm text-gray-700">
                    {!(respostaDoIr === 'nao' && regraDoGovernoAberta) && <p className="font-semibold text-gray-900">{TITULO_DAS_OPCOES_DO_IR}</p>}
                    {opcaoDoIrEmUso().levantamento && <p data-testid="levantamento-em-uso" className="text-xs font-semibold text-green-700">{ETIQUETA_EM_USO}</p>}
                    <p>{`No levantamento você informou ${reais(irDoLevantamento.valor)} de IRPJ e CSLL pagos à parte (${pct(irDoLevantamento.percentual)}% da receita).`}</p>
                    <p className="text-xs text-gray-500">O botão marca "Não" e põe tudo no IRPJ, com a CSLL em 0: para a conta, o que importa é o total.</p>
                    <button
                        type="button"
                        onClick={() => usarIrDoLevantamento(irDoLevantamento.percentual)}
                        disabled={opcaoDoIrEmUso().levantamento}
                        className={`${BOTAO_SECUNDARIO} disabled:cursor-not-allowed disabled:opacity-50`}
                    >
                        {opcaoDoIrEmUso().levantamento ? 'Já está em uso' : `Usar ${pct(irDoLevantamento.percentual)}%`}
                    </button>
                </div>
            )}
        </div>
    );

    // ===== TAB: CONFIGURAÇÃO =====
    const origemDaAliquota = efetivaPreenchida
        ? 'do número acima'
        : ehSimples ? 'do Simples em Detalhes' : 'da soma dos impostos em Detalhes';

    // Item 3: a meta de receita do ano do plano × o imposto do ano do plano. O IR à parte só no Presumido que não o
    // inclui; no Real ele depende do lucro, que esta tela não tem.
    const receitaMeta = somaDoAno(goals2026?.financeiras?.metaReceita);

    // Item 1: o que é cada regime e quanto daria em cada um. O lucro do Real é o lucro antes do imposto da DRE do
    // cenário base (depois de depreciação e juros), para o cartão bater com a DRE; sem projeção, pede o lucro.
    const projecaoBase = scenarios2026?.[baseScenario]?.projection;
    const dreDoCenario = projecaoBase
        ? calcularPlanoFinanceiro2026(projecaoBase, taxes, planData.investment, planData.investment2026, baseDoPlano).dre
        : null;
    const cenarioDoComparativo = dreDoCenario && somaDoAno(dreDoCenario.receitaBruta) > 0
        ? {
            receita: somaDoAno(dreDoCenario.receitaBruta),
            impostosSobreAVenda: somaDoAno(dreDoCenario.impostosVendas),
            lucroAntesImpostos: somaDoAno(dreDoCenario.lucroAntesImpostos),
        }
        : null;

    // Item 3 e Resumo: a venda + o IRPJ e a CSLL à parte. Com cenário, é o que a DRE do cenário base desconta (o
    // imposto digitado à mão no cenário inclusive), sobre a receita dele; sem cenário, a alíquota × a meta, e o IR do
    // Real fica sem número. Receita e lucro vêm sempre da mesma fonte. Só mostra; a DRE não muda.
    const doOrcamento = cenarioDoComparativo !== null && dreDoCenario !== null;
    const receitaDoTotal = doOrcamento ? cenarioDoComparativo.receita : receitaMeta;
    const totalDoPlano = totalDeImpostosSobreAReceita(taxes, {
        receita: receitaDoTotal, lucroDoCenario: doOrcamento ? cenarioDoComparativo.lucroAntesImpostos : null, anoPlano, base: baseDoPlano ?? {},
    });
    const pelaAliquota = (receitaDoTotal * totalDoPlano.total) / 100;
    const vendaDoTotal = doOrcamento ? cenarioDoComparativo.impostosSobreAVenda : (receitaDoTotal * totalDoPlano.sobreAVenda) / 100;
    const irDoTotal: number | null = doOrcamento
        ? somaDoAno(dreDoCenario.irpjCsll)
        : totalDoPlano.irpjCsll === null ? null : (receitaDoTotal * totalDoPlano.irpjCsll) / 100;
    const impostoDaMeta = vendaDoTotal + (irDoTotal ?? 0);
    const emPct = (valor: number) => (receitaDoTotal > 0 ? (valor / receitaDoTotal) * 100 : 0);
    const aliquotaDoPlano = doOrcamento ? emPct(vendaDoTotal) : totalDoPlano.sobreAVenda;
    const totalPct = doOrcamento ? emPct(impostoDaMeta) : totalDoPlano.total;
    // Sem orçamento, o % do IR vem dos percentuais cadastrados: sem meta, os reais dão 0 e o Resumo mostraria "+ 0%".
    const irPctDoTotal = doOrcamento && irDoTotal !== null ? emPct(irDoTotal) : totalDoPlano.irpjCsll;
    // Mais de R$ 1 entre a alíquota cadastrada e a DRE: o cenário tem imposto digitado à mão.
    const diferencaDoOrcamento = doOrcamento && Math.abs(pelaAliquota - impostoDaMeta) > 1;
    // O campo diz que o IR fica de fora quando fica: no Real sempre; no Presumido, depois do "Não".
    const rotuloSemIr = taxes.regimeTributario === 'Lucro Real' || (perguntaDoIrNoPresumido && respostaDoIr === 'nao');
    const estimativas: EstimativaDoRegime[] = compararRegimes({ taxes, anoPlano, base: baseDoPlano ?? {}, receitaMeta, cenario: cenarioDoComparativo });

    // A conta do sistema pelas regras do governo: refeita a cada render com o plano de agora (o "Usar" nunca grava um
    // número calculado contra um plano que já mudou). Só o clique grava.
    const entradaDaEstimativa = {
        taxes, tipo: atividadeDoPresumido, anoPlano, anoBase, receitaDoAno: receitaMeta, base: baseDoPlano ?? {},
        pagosPorTipo: impostosPagosPorTipoDoLevantamento(planData.levantamento), cenario: cenarioDoComparativo,
    };
    const estimativaDoSistema = estimativaDeImpostosDoAno({ ...entradaDaEstimativa, acrescimo: ACRESCIMO_DA_PRESUNCAO });
    const irDoProjeto = estimativaDeImpostosDoAno({ ...entradaDaEstimativa, acrescimo: ACRESCIMO_DO_PROJETO })
        .parcelas.find(p => p.chave === 'ir' && p.irpj !== undefined) ?? null;
    const usarParcela = (p: ParcelaDaEstimativa) => {
        if (p.percentual === null || !p.gravavel) return;
        if (p.chave !== 'ir' && orcamentoComImpostoAMao) return;
        if (p.chave === 'ir') {
            if (p.irpj === undefined || p.csll === undefined) return;
            preencherIr(String(p.irpj), String(p.csll));
            return;
        }
        updateTaxes('aliquotaEfetiva', String(p.percentual));
        // A venda sem o IR: o "Não" faz a DRE descontar o IRPJ e a CSLL à parte, sem contar duas vezes.
        if (p.chave === 'venda') updateTaxes('aliquotaIncluiIrpjCsll', 'nao');
    };
    // Cenário base em modo manual: o orçamento lê a projeção digitada, e um "Usar" que mexe só nos impostos não mudaria
    // o que ele cobra. Pelo modo do cenário, não pela diferença dos totais: imposto digitado igual à alíquota de hoje não mostra
    // diferença, e mesmo assim o "Usar" não chegaria ao orçamento (usePlanData não recalcula projeção manual).
    const orcamentoComImpostoAMao = planData.scenariosInputMode?.[baseScenario] === 'manual';
    const ROTULO_DO_CAMPO_QUE_FALTA: Record<NonNullable<ParcelaDaEstimativa['campoQueFalta']>, string> = {
        iss: 'ISS da sua cidade (%)', icms: 'ICMS sobre a venda (%)', cbsEfetiva: 'CBS desta conta (%)',
    };
    // O IR gravado só entra na conta com o "Não": com o "Sim" (ou sem resposta), o número único já o inclui.
    const irSoEntraComAVenda = taxes.regimeTributario === 'Lucro Presumido' && efetivaPreenchida && taxes.aliquotaIncluiIrpjCsll !== false;
    // O "Usar" de uma parcela, com as travas: o mesmo no cartão do bloco 4 e na linha do bloco 2.
    const renderUsarParcela = (p: ParcelaDaEstimativa, rotuloDoBotao?: string) => (
        <>
            {p.percentual !== null && p.gravavel && p.chave !== 'ir' && orcamentoComImpostoAMao && (
                <div className="space-y-1">
                    <p className="text-xs text-amber-800">O seu orçamento tem o imposto digitado à mão no cenário base: mude lá, ou volte o cenário para o cálculo automático.</p>
                    {onIrPara && (
                        <button type="button" onClick={() => onIrPara('scenario-planning')} className="text-sm font-semibold text-brand-orange underline">
                            Ir para Orçamento e Cenários
                        </button>
                    )}
                </div>
            )}
            {p.percentual !== null && p.gravavel && (
                <button
                    type="button"
                    onClick={() => usarParcela(p)}
                    disabled={p.chave !== 'ir' && orcamentoComImpostoAMao}
                    className={`${BOTAO_SECUNDARIO} disabled:cursor-not-allowed disabled:opacity-50`}
                >
                    {p.chave === 'ir' ? `Usar IRPJ ${pct(p.irpj ?? 0)}% e CSLL ${pct(p.csll ?? 0)}%` : (rotuloDoBotao ?? `Usar ${pct(p.percentual)}%`)}
                </button>
            )}
        </>
    );
    // Bloco 2: a conta do sistema ao lado do número único, para o aluno ver se o campo bate com a regra do ano.
    const parcelaDoCampo = estimativaDoSistema.parcelas.find(x => x.chave === 'venda' || x.chave === 'simples');
    // Com a conta fechada, a frase de comparação já diz o que o PIS/COFINS → CBS diria: o aviso genérico sai.
    const comparacaoNaTela = !!parcelaDoCampo && parcelaDoCampo.percentual !== null;
    const renderContaDoSistemaNoCampo = () => {
        const p = parcelaDoCampo;
        if (!p) return null;
        if (p.percentual === null) {
            return (
                <div data-testid="conta-do-sistema-no-campo" data-guia="imp-conta-no-campo" className="space-y-1 text-sm text-gray-700">
                    <p>{`Pela regra de ${anoPlano}, a conta do sistema ainda não fecha.`}</p>
                    {p.falta && <p className="text-amber-800">{`Falta informar ${p.falta}.`}</p>}
                    {p.aviso && <p className="text-amber-800">{p.aviso}</p>}
                </div>
            );
        }
        // Mais de meio ponto entre o campo e a conta: vale conferir qual está certo.
        const noPlano = aliquotaDoAnoDoPlano(taxes, anoPlano, baseDoPlano);
        const difere = Math.abs(noPlano - p.percentual) > 0.5;
        const origem = efetivaPreenchida ? 'que é o número digitado' : `que vem ${origemDaAliquota}`;
        // Presumido com "Sim": o número do plano inclui IRPJ e CSLL e a conta do sistema é só a venda; igual não é o mesmo.
        const irDentro = perguntaDoIrNoPresumido && respostaDoIr === 'sim';
        const complemento = irDentro ? ' O seu número inclui IRPJ e CSLL; a conta do sistema é só o imposto sobre a venda.' : '';
        if (!difere && !irDentro) {
            return (
                <div data-testid="conta-do-sistema-no-campo" data-guia="imp-conta-no-campo" className="rounded-xl border border-green-200 bg-green-50 p-3 text-sm text-green-800">
                    <p>{`O seu plano está com ${pct(noPlano)}%, igual à conta do sistema para ${anoPlano}.`}</p>
                </div>
            );
        }
        return (
            <div data-testid="conta-do-sistema-no-campo" data-guia="imp-conta-no-campo" className="space-y-1 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                <p>{`O seu plano está com ${pct(noPlano)}%, ${origem}. Para ${anoPlano} a conta do sistema dá ${pct(p.percentual)}%${p.composicao ? ` (${p.composicao})` : ''}.${complemento}`}</p>
                {renderUsarParcela(p, `Trocar para ${pct(p.percentual)}%`)}
            </div>
        );
    };
    const renderParcela = (p: ParcelaDaEstimativa) => (
        <li key={p.chave} data-testid={`parcela-${p.chave}`} className="py-2 space-y-1">
            <p className="text-sm font-semibold text-gray-900">{p.percentual !== null ? `${p.nome}: ${pct(p.percentual)}%` : p.nome}</p>
            {p.conta && <p className="text-xs text-gray-600">{`Conta: ${p.conta}`}</p>}
            {p.origem && <p className="text-xs text-gray-500">{`De onde vem: ${p.origem}.`}</p>}
            {p.falta && <p className="text-sm text-amber-800">{`Falta informar ${p.falta}.`}</p>}
            {p.aviso && <p className="rounded-xl border border-amber-200 bg-amber-50 p-2 text-sm text-amber-800">{p.aviso}</p>}
            {p.falta && p.campoQueFalta && (
                <div className="max-w-xs">{renderPercentInput(p.campoQueFalta, ROTULO_DO_CAMPO_QUE_FALTA[p.campoQueFalta])}</div>
            )}
            {/* O ISS que a IA achou é texto de terceiro: aparece com o município e a fonte, e só grava no clique. */}
            {p.campoQueFalta === 'iss' && sugestaoDaIa?.issDaIa && (
                <div data-testid="iss-da-ia" className="space-y-1">
                    <p className="text-xs text-gray-600">{`A IA achou ISS de ${pct(sugestaoDaIa.issDaIa.valor)}% em ${sugestaoDaIa.issDaIa.explicacao} (fonte: ${sugestaoDaIa.issDaIa.fonte}). Confira antes de usar.`}</p>
                    <button type="button" onClick={() => sugestaoDaIa.issDaIa && updateTaxes('iss', String(sugestaoDaIa.issDaIa.valor))} className={BOTAO_SECUNDARIO}>
                        {`Usar ISS de ${pct(sugestaoDaIa.issDaIa.valor)}%`}
                    </button>
                </div>
            )}
            {p.percentual !== null && !p.gravavel && <p className="text-xs text-gray-500">O plano já faz esta conta sozinho; não há o que gravar.</p>}
            {p.chave === 'venda' && (p.campoQueFalta === 'iss' || p.campoQueFalta === 'icms' || taxes.semIssNemIcms === true) && (
                <label className="flex items-center gap-2 text-sm text-gray-700">
                    <input
                        type="checkbox"
                        checked={taxes.semIssNemIcms === true}
                        onChange={(e) => updateTaxes('semIssNemIcms', e.target.checked ? 'sim' : 'nao')}
                    />
                    Não pago ISS nem ICMS
                </label>
            )}
            {renderUsarParcela(p)}
            {p.chave === 'ir' && p.percentual !== null && p.gravavel && irSoEntraComAVenda && (
                <p className="text-xs text-amber-800">{`O item 2 (${pctCurto(num(taxes.aliquotaEfetiva))}%) está marcado como já incluindo o imposto de renda: este IR só entra na conta se você usar também o imposto sobre a venda, que marca "Não".`}</p>
            )}
            {p.chave === 'ir' && irDoProjeto && irDoProjeto.irpj !== undefined && irDoProjeto.csll !== undefined && (
                <div data-testid="parcela-ir-projeto" className="space-y-1 pt-1">
                    <p className="text-xs text-gray-600">{`${ROTULO_DO_PROJETO}: IRPJ ${pct(irDoProjeto.irpj)}% + CSLL ${pct(irDoProjeto.csll)}% = ${pct(irDoProjeto.percentual ?? 0)}%`}</p>
                    <button type="button" onClick={() => usarParcela(irDoProjeto)} className={BOTAO_SECUNDARIO}>
                        {`Usar IRPJ ${pct(irDoProjeto.irpj)}% e CSLL ${pct(irDoProjeto.csll)}%`}
                    </button>
                </div>
            )}
        </li>
    );
    const renderEstimativaDoSistema = (testId: string) => (
        <div data-testid={testId} className="space-y-2">
            {!ehSimples && (
                <div role="radiogroup" aria-label="Atividade da empresa" className="flex flex-wrap gap-2">
                    {([['servicos', 'Serviços'], ['comercio', 'Comércio e indústria']] as const).map(([valor, rotulo]) => (
                        <label key={valor} className={RADIO}>
                            <input
                                type="radio"
                                name={`atividade-${testId}`}
                                value={valor}
                                checked={atividadeDoPresumido === valor}
                                onChange={() => setAtividadeDoPresumido(valor)}
                            />
                            {rotulo}
                        </label>
                    ))}
                </div>
            )}
            <ul className="divide-y divide-gray-100">{estimativaDoSistema.parcelas.map(renderParcela)}</ul>
            <p data-testid={`${testId}-total`} className="text-sm font-bold text-gray-900">
                {estimativaDoSistema.total !== null
                    ? `Total: ${pct(estimativaDoSistema.total)}% da receita${receitaMeta > 0 ? ` → ${reais((receitaMeta * estimativaDoSistema.total) / 100)} por ano` : ''}`
                    : `Total incompleto: falta ${estimativaDoSistema.faltam.join(' e ')}.`}
            </p>
            <p className="text-xs text-gray-500">{`Conta pela lei, sobre a meta de receita de ${anoPlano}. Confirme com o contador.`}</p>
        </div>
    );
    const abrirDetalhes = () => setDetalhesAbertos(true);
    const textoDaFalta = (falta: FaltaNoComparativo): string => ({
        meta: `Falta informar a meta de receita de ${anoPlano}.`,
        anexo: 'Falta informar o anexo do Simples (logo acima).',
        acimaDoSimples: `A meta passa do limite do Simples (${reais(LIMITE_DO_SIMPLES)} por ano).`,
        impostosSobreAVenda: 'Falta informar os impostos sobre a venda neste regime (ISS ou ICMS e, enquanto existirem, PIS e COFINS). Pergunte ao contador.',
        irpjCsll: 'Falta informar o IRPJ e a CSLL do Lucro Presumido nos Detalhes.',
        lucro: `Falta o lucro projetado de ${anoPlano}: monte os cenários.`,
        respostaDoIr: 'Falta o IRPJ e CSLL: responda se o percentual já inclui o imposto de renda.',
    })[falta];
    const atalhoDaFalta = (falta: FaltaNoComparativo): { rotulo: string; acao: () => void } | null => {
        if (falta === 'meta' && onIrPara) return { rotulo: 'Ir para Metas', acao: () => onIrPara('goal-setting') };
        if (falta === 'lucro' && onIrPara) return { rotulo: 'Ir para Cenários', acao: () => onIrPara('scenario-planning') };
        if (falta === 'anexo') return { rotulo: 'Escolher o anexo', acao: () => document.getElementById('anexoSimples')?.focus() };
        if (falta === 'respostaDoIr') return {
            rotulo: 'Responder a pergunta do imposto de renda',
            acao: () => document.querySelector<HTMLInputElement>('input[name="aliquota-inclui-ir"]')?.focus(),
        };
        // Os campos de imposto por imposto só aparecem nos Detalhes fora do Simples.
        if ((falta === 'impostosSobreAVenda' || falta === 'irpjCsll') && !ehSimples) return { rotulo: 'Abrir os Detalhes', acao: abrirDetalhes };
        return null;
    };

    const renderOQueECadaRegime = () => {
        const sobre = SOBRE_OS_REGIMES(reais(LIMITE_DO_SIMPLES));
        return (
            <div data-testid="o-que-e-cada-regime" data-guia="imp-o-que-e-cada-regime" className="space-y-3">
                <h3 className="text-base font-bold text-gray-900">O que é cada regime</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {REGIMES.map(regime => (
                        <div key={regime} data-testid={`regime-${regime}`} className="rounded-xl border border-gray-200 bg-gray-50 p-4 space-y-2 text-sm text-gray-700">
                            <p className="font-bold text-gray-900">{regime}</p>
                            <p><span className="font-semibold">O que é: </span>{sobre[regime].oQueE}</p>
                            <p><span className="font-semibold">Quem pode: </span>{sobre[regime].quemPode}</p>
                            <p><span className="font-semibold">Sobre o que paga: </span>{sobre[regime].incide}</p>
                            <p><span className="font-semibold">Quando costuma valer a pena: </span>{sobre[regime].valeAPena}</p>
                        </div>
                    ))}
                </div>
            </div>
        );
    };

    const renderQuantoDariaEmCadaUm = () => (
        <div data-testid="quanto-daria" data-guia="imp-quanto-daria" className="space-y-3">
            <h3 className="text-base font-bold text-gray-900">Quanto daria em cada um, com os seus números</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {estimativas.map(e => {
                    const atalho = e.falta ? atalhoDaFalta(e.falta) : null;
                    return (
                        <div key={e.regime} data-testid={`quanto-${e.regime}`} className={`rounded-xl border p-4 space-y-1 ${e.atual ? 'border-brand-orange bg-orange-50' : 'border-gray-200 bg-white'}`}>
                            <p className="text-sm font-bold text-gray-900">{e.regime}{e.atual && <span className="ml-2 text-xs font-semibold text-brand-orange">(regime atual)</span>}</p>
                            {e.imposto !== null && e.percentual !== null ? (
                                <>
                                    <p className="text-xl font-bold text-gray-900">{`${reais(e.imposto)} por ano`}</p>
                                    <p className="text-xs text-gray-500">{`${formatPercentage(e.percentual)} da receita`}</p>
                                </>
                            ) : (
                                <>
                                    {e.falta === 'respostaDoIr' && e.sobreAVenda !== undefined && (
                                        <p className="text-xl font-bold text-gray-900">{`${formatPercentage(e.sobreAVenda)} sobre a venda; falta o IRPJ e CSLL`}</p>
                                    )}
                                    <p className="text-sm text-gray-600">{e.falta ? textoDaFalta(e.falta) : ''}</p>
                                    {atalho && <button type="button" onClick={atalho.acao} className="text-sm font-semibold text-brand-orange underline">{atalho.rotulo}</button>}
                                </>
                            )}
                        </div>
                    );
                })}
            </div>
            <p className="text-xs text-gray-500">{`Estimativa sobre a meta de receita de ${anoPlano}. O regime atual usa os números do plano; os outros, a tabela do Simples e os percentuais dos Detalhes. No Lucro Real, o imposto de renda usa o resultado do cenário base. Confirme com o contador antes de mudar de regime.`}</p>
        </div>
    );

    // Conferência da alíquota da IA: o valor pago dos Detalhes; sem ele, a linha de impostos da Coleta, se não foi o
    // próprio app que a preencheu. Regime e anexo são os que a IA sugeriu, quando sugeriu.
    const pagoParaConferir = num(taxes.totalImpostos2025) > 0
        ? { pago: num(taxes.totalImpostos2025), receita: receitaBruta2025 }
        : podeUsarPelaColeta ? { pago: numerosDaColeta.impostos, receita: numerosDaColeta.receita } : { pago: 0, receita: 0 };
    const sugeridoPelaIa = (campo: CampoDeImposto) => sugestaoDaIa?.linhas.find(l => l.campo === campo)?.valor;
    const conferenciaDa = (sugerida: unknown) => conferirAliquotaSugerida({
        sugerida: typeof sugerida === 'number' ? sugerida : null,
        pagoAnoBase: pagoParaConferir.pago,
        receitaAnoBase: pagoParaConferir.receita,
        regime: sugeridoPelaIa('regimeTributario') ?? taxes.regimeTributario,
        anexo: sugeridoPelaIa('anexoSimples') ?? taxes.anexoSimples,
        receitaMeta,
        anoBase,
    });
    const renderConferencia = (c: ConferenciaDaAliquota) => (
        <div data-testid="conferencia" className="mt-1 space-y-1">
            {c.pagaHoje !== null && (
                <p className="text-xs text-gray-500">{`Em ${anoBase} você pagou ${meioPonto(c.pagaHoje)}% da receita.`}</p>
            )}
            {c.pelaTabelaDoSimples !== null && (
                <p className="text-xs text-gray-500">{`Pela tabela do Simples, com a meta de ${anoPlano}: ${meioPonto(c.pelaTabelaDoSimples)}%.`}</p>
            )}
            {c.alerta && <p className="rounded-xl border border-amber-200 bg-amber-50 p-2 text-sm text-amber-800">{c.alerta}</p>}
            {c.pedido && <p className="text-xs text-gray-500">{c.pedido}</p>}
        </div>
    );

    const renderConfigTab = () => (
        <div className="space-y-8">
            {/* 1. O regime vem primeiro: ele decide o que o número único inclui. */}
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 space-y-4">
                <h2 className="text-lg font-bold text-gray-900 border-b pb-2">1. Qual é o regime da empresa?</h2>
                <div data-guia="imp-regime" className="max-w-sm">
                    <label htmlFor="regimeTributario" className="block text-sm font-medium text-gray-700">Regime Tributário Atual</label>
                    <select
                        name="regimeTributario"
                        id="regimeTributario"
                        value={taxes.regimeTributario || 'Simples Nacional'}
                        onChange={(e) => updateTaxes('regimeTributario', e.target.value)}
                        className="mt-1 block w-full pl-3 pr-10 py-2 text-base border-gray-300 focus:outline-none focus:ring-brand-orange focus:border-brand-orange sm:text-sm rounded-xl"
                    >
                        <option>Simples Nacional</option>
                        <option>Lucro Presumido</option>
                        <option>Lucro Real</option>
                    </select>
                    <p className="mt-1 text-xs text-gray-500">Define como o imposto sobre o lucro (IRPJ e CSLL) entra no plano.</p>
                </div>
                {/* O anexo aparece em todo regime: fora do Simples ele serve para comparar os regimes. */}
                <div data-guia="imp-anexo" className="max-w-sm">
                    <label htmlFor="anexoSimples" className="block text-sm font-medium text-gray-700">Anexo do Simples</label>
                    <select
                        id="anexoSimples"
                        name="anexoSimples"
                        value={anexoLido ? `Anexo ${anexoLido}` : (taxes.anexoSimples || '')}
                        onChange={(e) => updateTaxes('anexoSimples', e.target.value)}
                        className="mt-1 block w-full rounded-xl border border-gray-300 shadow-sm focus:border-brand-orange focus:ring-brand-orange sm:text-sm p-2"
                    >
                        <option value="">Escolha o anexo</option>
                        {taxes.anexoSimples && !anexoLido && <option value={taxes.anexoSimples}>{taxes.anexoSimples}</option>}
                        {(['I', 'II', 'III', 'IV', 'V'] as const).map(a => <option key={a} value={`Anexo ${a}`}>{`Anexo ${a}`}</option>)}
                    </select>
                    {!ehSimples && <p className="mt-1 text-xs text-gray-500">Só vale no Simples. Aqui serve para comparar os regimes.</p>}
                </div>
                {renderOQueECadaRegime()}
                {renderQuantoDariaEmCadaUm()}
            </div>

            {/* 2. O número único: é o que o plano usa; o item 3 mostra o efeito dele. */}
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 space-y-4">
                <h2 className="text-lg font-bold text-gray-900 border-b pb-2">2. Quanto de imposto você paga sobre cada R$ 100 que vende?</h2>
                {avisoDoIr && renderAvisoDoIr('aviso-ir')}
                <div data-guia="imp-aliquota" className="max-w-sm">
                    {renderPercentInput('aliquotaEfetiva', rotuloSemIr ?'Imposto sobre a venda (%), sem IRPJ e CSLL' : 'Imposto sobre a venda (%)','Se souber o número, preencha aqui. No Lucro Real, não inclua IRPJ e CSLL: eles são calculados sobre o lucro.', false, { grande: true })}
                </div>
                {!comparacaoNaTela && <p className="text-sm text-gray-700">{`O plano está usando ${pct(aliquotaDoAnoDoPlano(taxes, anoPlano, baseDoPlano))}% (${origemDaAliquota}).`}</p>}
                {renderContaDoSistemaNoCampo()}
                {num(taxes.aliquotaEfetiva) > 40 && (
                    <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">Acima de 40% é raro. Confira com o contador.</p>
                )}
                {temCbs && foraDoSimples && efetivaPreenchida && !comparacaoNaTela && (
                    <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                        {`Em ${anoPlano} o PIS e a COFINS deixam de existir e entra a CBS. Se a alíquota efetiva inclui PIS e COFINS, revise-a ou deixe-a em branco para o app calcular.`}
                    </p>
                )}
                {perguntaDoIrNoPresumido && renderPerguntaDoIr()}
            </div>

            {/* 3. Quanto isso dá no ano do plano, pela meta de receita */}
            <div data-guia="imp-quanto-da-no-ano" className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 space-y-4">
                <h2 className="text-lg font-bold text-gray-900 border-b pb-2">{`3. Quanto isso dá em ${anoPlano}`}</h2>
                {receitaDoTotal > 0 ? (
                    <div className="space-y-3">
                        <p className="text-sm text-gray-700">{doOrcamento
                            ? `Receita do orçamento de ${anoPlano} (cenário base): ${reais(receitaDoTotal)}`
                            : `Meta de receita de ${anoPlano}: ${reais(receitaMeta)}`}</p>
                        <div data-testid="total-de-impostos" className="space-y-1 text-sm text-gray-700">
                            <p data-testid="total-venda">{`Imposto sobre a venda: ${pctCurto(aliquotaDoPlano)}% → ${reais(vendaDoTotal)}`}</p>
                            <p data-testid="total-ir">{irDoTotal === null
                                ? 'Imposto de renda e contribuição social (IRPJ e CSLL): depende do lucro; monte os cenários para ver o número.'
                                : totalDoPlano.incluiIr === 'nao'
                                    ? `Imposto de renda e contribuição social (IRPJ e CSLL): ${pctCurto(emPct(irDoTotal))}% → ${reais(irDoTotal)}`
                                    : `Imposto de renda e contribuição social (IRPJ e CSLL): já está dentro dos ${pctCurto(aliquotaDoPlano)}%`}</p>
                            <p data-testid="total-geral" className="font-bold text-gray-900">{`Total: ${pctCurto(totalPct)}% → ${reais(impostoDaMeta)} por ano, ${reais(impostoDaMeta / 12)} por mês`}</p>
                            {doOrcamento && <p>{`É o que o seu orçamento de ${anoPlano} está descontando.`}</p>}
                            {diferencaDoOrcamento && (
                                <p data-testid="total-diferenca">{`Pela alíquota cadastrada daria ${reais(pelaAliquota)}; o orçamento usa ${reais(impostoDaMeta)} porque há imposto digitado à mão no cenário.`}</p>
                            )}
                            {notaDoIrNoLevantamento && (
                                <p data-testid="nota-ir-levantamento" className="text-xs text-gray-500">{notaDoIrNoLevantamento}</p>
                            )}
                        </div>
                        {avisoDoIr && renderAvisoDoIr('aviso-ir-total')}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="bg-red-50 p-4 rounded-lg text-center">
                                <p className="text-xs font-semibold text-gray-500 uppercase">Total por ano</p>
                                <p data-testid="imposto-do-ano" className="text-2xl font-bold text-red-600 mt-1">{reais(impostoDaMeta)}</p>
                            </div>
                            <div className="bg-red-50 p-4 rounded-lg text-center">
                                <p className="text-xs font-semibold text-gray-500 uppercase">Total por mês</p>
                                <p data-testid="imposto-do-mes" className="text-2xl font-bold text-red-600 mt-1">{reais(impostoDaMeta / 12)}</p>
                            </div>
                        </div>
                        {taxes.regimeTributario === 'Lucro Real' && (
                            <p className="text-sm text-gray-700">No Lucro Real, o IRPJ e a CSLL saem do lucro, no resultado do plano.</p>
                        )}
                    </div>
                ) : (
                    <div className="space-y-2">
                        <p className="text-sm text-gray-600">{`Defina a meta de receita de ${anoPlano} em Metas para ver quanto dá.`}</p>
                        {onIrPara && (
                            <button type="button" onClick={() => onIrPara('goal-setting')} className={BOTAO_SECUNDARIO}>Ir para Metas</button>
                        )}
                    </div>
                )}
            </div>

            {/* Resumo Visual */}
            <div data-guia="imp-resumo" className="bg-white p-6 rounded-2xl shadow-sm border-2 border-brand-orange space-y-4">
                <h2 className="text-xl font-bold text-brand-orange">Resumo do Impacto Tributário</h2>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                    <div className="bg-orange-50 p-4 rounded-lg text-center">
                        <p className="text-xs font-semibold text-gray-500 uppercase">Total de impostos sobre a receita</p>
                        <p data-testid="resumo-total" className="text-3xl font-extrabold text-brand-orange mt-1">{formatPercentage(totalPct)}</p>
                        <p className="text-xs text-gray-500 mt-1">{totalDoPlano.incluiIr === 'nao'
                            ? `${pctCurto(aliquotaDoPlano)}% sobre a venda + ${irPctDoTotal === null ? 'IRPJ e CSLL sobre o lucro' : `${pctCurto(irPctDoTotal)}% de IRPJ e CSLL = ${pctCurto(totalPct)}%`}, em ${anoPlano}`
                            : `Em ${anoPlano}, com IRPJ e CSLL dentro`}</p>
                    </div>
                    <div className="bg-blue-50 p-4 rounded-lg text-center">
                        <p className="text-xs font-semibold text-gray-500 uppercase">Receita Bruta {anoBase}</p>
                        <p className="text-xl font-bold text-gray-900 mt-1">{reais(receitaBruta2025, true)}</p>
                    </div>
                    <div className="bg-red-50 p-4 rounded-lg text-center">
                        <p className="text-xs font-semibold text-gray-500 uppercase">Total Impostos Estimado</p>
                        <p className="text-2xl font-bold text-red-600 mt-1">{reais(impostoCalculado, true)}</p>
                    </div>
                    <div className="bg-green-50 p-4 rounded-lg text-center">
                        <p className="text-xs font-semibold text-gray-500 uppercase">Receita Líquida Estimada</p>
                        <p className="text-2xl font-bold text-green-600 mt-1">{reais(receitaBruta2025 - impostoCalculado, true)}</p>
                    </div>
                </div>
                <div className="flex items-center p-3 bg-green-50 border border-green-200 rounded-lg">
                    <span className="text-green-600 mr-2 text-lg">&#10003;</span>
                    <p className="text-sm text-green-800">
                        <strong>Aplicação automática:</strong> Ao alterar as alíquotas, os valores de impostos na aba "Coleta de Dados {anoBase}" são recalculados automaticamente.
                    </p>
                </div>
            </div>

            {/* 4. Três jeitos de chegar ao número, a IA primeiro */}
            <div className="space-y-3">
                <h2 className="text-lg font-bold text-gray-900">4. Não sabe o número? Quatro jeitos de chegar nele</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
                    <div data-guia="imp-ia" className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 space-y-3 flex flex-col">
                        <h3 className="font-bold text-gray-900">Com ajuda da IA</h3>
                        <p className="text-sm text-gray-600">{`A IA pesquisa as regras de ${anoPlano}, sugere o regime e o percentual com a conta feita, e o sistema confere com o que você pagou. Nada entra sem o seu clique. Confirme com o contador.`}</p>
                        <p className="text-sm text-gray-600">Se quiser um ponto de partida, a IA sugere os campos: cada um aparece ao lado do valor de hoje e só muda o que você aceitar. Confira com o contador.</p>
                        <div className="mt-auto space-y-2">
                            <button
                                type="button"
                                onClick={pedirSugestaoDaIa}
                                disabled={carregandoSugestao}
                                className="w-full rounded-xl bg-brand-orange px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:bg-gray-300"
                            >
                                {carregandoSugestao ? `A IA está pensando... ${tempoDecorrido(segundosDaSugestao)}` : 'Preencher com a ajuda da IA'}
                            </button>
                            {carregandoSugestao && <p className="text-xs text-gray-500">{TEXTO_DA_ESPERA}</p>}
                            <button
                                type="button"
                                onClick={() => setActiveTab('sugestao')}
                                className="w-full rounded-xl border border-brand-orange px-4 py-2 text-sm font-semibold text-brand-orange hover:bg-orange-50"
                            >
                                Pedir ajuda à IA
                            </button>
                        </div>
                    </div>

                    <div data-guia="imp-pelos-numeros" className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 space-y-3 flex flex-col">
                        <h3 className="font-bold text-gray-900">{`Pelos números de ${anoBase}`}</h3>
                        {aliquotaPelaColeta === null ? (
                            <p className="text-sm text-gray-600">{`Lance a receita e os impostos de ${anoBase} na Coleta de Dados primeiro.`}</p>
                        ) : linhaDoApp ? (
                            <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">A linha de impostos da Coleta foi preenchida pelo próprio PLAN com a alíquota configurada. Ela não serve para conferir: use a guia de impostos paga ou pergunte ao contador.</p>
                        ) : (
                            <>
                                <p className="text-sm text-gray-700">{`${reais(numerosDaColeta.impostos)} ÷ ${reais(numerosDaColeta.receita)} = ${pct(aliquotaPelaColeta)}%`}</p>
                                {numerosDaColeta.meses < 12 && (
                                    <p className="text-xs text-gray-500">{`Só ${numerosDaColeta.meses} ${numerosDaColeta.meses === 1 ? 'mês entrou' : 'meses entraram'} na conta (os que têm receita e imposto lançados).`}</p>
                                )}
                                {taxes.regimeTributario === 'Lucro Real' && (
                                    <p className="text-xs text-gray-500">Se a linha de impostos da Coleta inclui IRPJ e CSLL, desconte-os.</p>
                                )}
                                {taxes.regimeTributario === 'Lucro Presumido' && (
                                    <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm font-semibold text-amber-800">No Lucro Presumido, este número precisa incluir IRPJ e CSLL. Se a linha de impostos da Coleta não os inclui, o plano deixa de descontá-los.</p>
                                )}
                                {temCbs && foraDoSimples && (
                                    <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">{`O número de ${anoBase} ainda carrega PIS e COFINS. Usá-lo substitui a conta da CBS de ${anoPlano}.`}</p>
                                )}
                            </>
                        )}
                        <div className="mt-auto space-y-2">
                            <button
                                type="button"
                                disabled={!podeUsarPelaColeta}
                                onClick={() => podeUsarPelaColeta && aliquotaPelaColeta !== null && updateTaxes('aliquotaEfetiva', gravarMeioPonto(aliquotaPelaColeta))}
                                className="w-full rounded-xl bg-brand-orange px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:bg-gray-300"
                            >
                                {podeUsarPelaColeta && aliquotaPelaColeta !== null ? `Usar ${meioPonto(aliquotaPelaColeta)}%` : 'Usar pelos números'}
                            </button>
                            {podeUsarPelaColeta && aliquotaPelaColeta !== null && taxes.regimeTributario === 'Lucro Presumido' && irpjMaisCsll > 0 && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        updateTaxes('aliquotaEfetiva', gravarMeioPonto(aliquotaPelaColeta + irpjMaisCsll));
                                        // O percentual já embute IRPJ e CSLL: a resposta volta a "sim" para não descontar o IR duas vezes.
                                        updateTaxes('aliquotaIncluiIrpjCsll', 'sim');
                                    }}
                                    className="w-full rounded-xl border border-brand-orange px-4 py-2 text-sm font-semibold text-brand-orange hover:bg-orange-50"
                                >
                                    {`Usar ${meioPonto(aliquotaPelaColeta)}% + IRPJ e CSLL = ${meioPonto(aliquotaPelaColeta + irpjMaisCsll)}%`}
                                </button>
                            )}
                        </div>
                    </div>

                    <div data-guia="imp-tabela-do-simples" className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 space-y-3 flex flex-col">
                        <h3 className="font-bold text-gray-900">Pela tabela do Simples</h3>
                        {!ehSimples ? (
                            <p className="text-sm text-gray-600">A tabela vale só para o Simples Nacional.</p>
                        ) : (
                            <>
                                <p className="text-sm text-gray-700">{anexoLido ? `Anexo ${anexoLido} (escolhido no item 1).` : 'Escolha o anexo no item 1.'}</p>
                                <div>
                                    <label htmlFor="faturamento12Meses" className="block text-sm font-medium text-gray-700">Faturamento dos últimos 12 meses</label>
                                    <div className="mt-1 relative rounded-md shadow-sm">
                                        <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 z-10">
                                            <span className="text-gray-500 sm:text-sm">R$</span>
                                        </div>
                                        <CurrencyInput
                                            value={faturamentoMostrado}
                                            onChange={(v) => setFaturamentoDigitado(parseFloat(v) || null)}
                                            className="block w-full rounded-xl border border-gray-300 shadow-sm focus:border-brand-orange focus:ring-brand-orange sm:text-sm p-2 pl-8"
                                            placeholder="0"
                                            aria-label="Faturamento dos últimos 12 meses"
                                        />
                                    </div>
                                    {faturamentoDigitado === undefined && receitaDaColeta > 0 && (
                                        <p className="mt-1 text-xs text-gray-500">{`Vem da receita de ${anoBase} da Coleta. Pode corrigir.`}</p>
                                    )}
                                    {faturamentoDigitado === undefined && numerosDaColeta.mesesComReceita > 0 && numerosDaColeta.mesesComReceita < 12 && (
                                        <p className="mt-1 text-xs text-amber-800">{`Só ${numerosDaColeta.mesesComReceita} meses lançados: confira se este é o faturamento de 12 meses.`}</p>
                                    )}
                                </div>
                                {!anexoLido ? (
                                    <p className="text-sm text-gray-600">
                                        {taxes.anexoSimples ? `Não reconheci o anexo "${taxes.anexoSimples}". Escolha um da lista.` : 'Escolha o anexo para calcular.'}
                                    </p>
                                ) : faturamentoSimples <= 0 ? (
                                    <p className="text-sm text-gray-600">Informe o faturamento dos últimos 12 meses para calcular.</p>
                                ) : aliquotaSimples === null || faixaSimples === null ? (
                                    <p className="text-sm text-amber-800">Acima do limite do Simples. Fale com o contador.</p>
                                ) : (
                                    <div className="space-y-2">
                                    <p className="text-sm text-gray-700">
                                        {`Faixa ${faixaSimples.faixa}: (${reais(faturamentoSimples)} × ${pct(faixaSimples.nominal)}% − ${reais(faixaSimples.parcela)}) ÷ ${reais(faturamentoSimples)} = ${pct(aliquotaSimples)}%`}
                                    </p>
                                    {faixaSimples.faixa === 6 && (
                                        <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">Acima de R$ 3,6 milhões o ISS e o ICMS são pagos fora do Simples. Some-os a este número ou fale com o contador.</p>
                                    )}
                                    </div>
                                )}
                            </>
                        )}
                        {ehSimples && (
                            <button
                                type="button"
                                disabled={aliquotaSimples === null}
                                onClick={() => aliquotaSimples !== null && updateTaxes('aliquotaEfetiva', gravarMeioPonto(aliquotaSimples))}
                                className="mt-auto rounded-xl bg-brand-orange px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:bg-gray-300"
                            >
                                {aliquotaSimples === null ? 'Usar pela tabela' : `Usar ${meioPonto(aliquotaSimples)}%`}
                            </button>
                        )}
                    </div>

                    <div data-testid="cartao-regra-do-governo" data-guia="imp-conta-do-sistema" className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 space-y-3 flex flex-col">
                        <h3 className="font-bold text-gray-900">Pela regra do governo (conta do sistema)</h3>
                        <p className="text-sm text-gray-600">{`O sistema faz a conta pelas regras de ${anoPlano}, parcela por parcela, e diz o que falta. Nada entra sem o seu clique.`}</p>
                        {renderEstimativaDoSistema('estimativa-cartao')}
                    </div>
                </div>

                <ImpostoPorProdutoCard
                    linhas={taxes.porProduto ?? []}
                    ehSimples={ehSimples}
                    faturamento12Meses={faturamentoSimples > 0 ? faturamentoSimples : null}
                    produtosDaColeta={planData.productPortfolio ?? []}
                    aliquotaAtual={num(taxes.aliquotaEfetiva)}
                    onChange={updateImpostoPorProduto}
                    onUsar={(percentual) => updateTaxes('aliquotaEfetiva', String(percentual))}
                />

                {semChaveDeIa && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 space-y-2">
                        <p>Para usar a IA, cole a sua chave em Configurações.</p>
                        {onIrPara && (
                            <button type="button" onClick={() => onIrPara('settings')} className="font-semibold underline">
                                Ir para Configurações
                            </button>
                        )}
                    </div>
                )}
                {erroDaSugestao && (
                    <div data-testid="erro-da-ia" className="space-y-3 rounded-xl border border-red-200 bg-red-50 p-4">
                        <p className="text-sm text-red-700">{erroDaSugestao}</p>
                        {!erroDaSugestaoFoiDemora && onIrPara && (
                            <button type="button" onClick={() => onIrPara('settings')} className="text-sm font-semibold text-red-700 underline">
                                Ir para Configurações
                            </button>
                        )}
                        {/* Sem a IA, a conta do sistema continua à mão. */}
                        <div className="rounded-xl bg-white p-3">
                            <p className="text-sm font-semibold text-gray-900">{`Enquanto isso, a conta do sistema pelas regras de ${anoPlano}:`}</p>
                            {renderEstimativaDoSistema('estimativa-erro')}
                        </div>
                    </div>
                )}
                {sugestaoDaIa && (
                    <div data-guia="imp-sugestao-da-ia" className="bg-white p-5 rounded-2xl shadow-sm border-2 border-brand-orange space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <h3 className="font-bold text-gray-900">Sugestão da IA</h3>
                            {sugestaoDaIa.linhas.some(l => !l.usada) && (
                                <button
                                    type="button"
                                    onClick={() => usarSugestoes(sugestaoDaIa.linhas.map(l => l.campo))}
                                    className="rounded-xl bg-brand-orange px-4 py-2 text-sm font-semibold text-white"
                                >
                                    Usar todos
                                </button>
                            )}
                        </div>
                        {sugestaoDaIa.pesquisaFalhou && (
                            <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">{`Não consegui pesquisar as regras de ${anoPlano}; a sugestão usa só os seus números.`}</p>
                        )}
                        {sugestaoDaIa.avisos.map(aviso => (
                            <p key={aviso} className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">{aviso}</p>
                        ))}
                        {sugestaoDaIa.vazia && (
                            <p className="text-sm text-gray-700">A IA não conseguiu sugerir os campos. Tente de novo ou preencha à mão.</p>
                        )}
                        {(sugestaoDaIa.oQueMudaNoAno.length > 0 || sugestaoDaIa.regrasDoAno.length > 0) && (
                            <div data-testid="o-que-muda" className="space-y-2 rounded-xl border border-blue-100 bg-blue-50 p-4">
                                <h4 className="text-sm font-bold text-gray-900">{`O que muda em ${anoPlano}`}</h4>
                                {sugestaoDaIa.oQueMudaNoAno.length > 0 && (
                                    <ul className="list-disc pl-5 space-y-1 text-sm text-gray-700">
                                        {sugestaoDaIa.oQueMudaNoAno.map(frase => <li key={frase}>{frase}</li>)}
                                    </ul>
                                )}
                                {/* Texto de página da web: só texto, e a fonte pelo nome, sem link. */}
                                {sugestaoDaIa.regrasDoAno.length > 0 && (
                                    <ul className="space-y-1 text-xs text-gray-600">
                                        {sugestaoDaIa.regrasDoAno.map(r => (
                                            <li key={`${r.titulo}|${r.nomeDaFonte}`}>{`${r.titulo}: ${r.resumo} (fonte: ${r.nomeDaFonte})`}</li>
                                        ))}
                                    </ul>
                                )}
                            </div>
                        )}
                        <ul className="divide-y divide-gray-100">
                            {sugestaoDaIa.linhas.map(linha => (
                                <li key={linha.campo} data-testid={`sugestao-${linha.campo}`} className="py-3 flex flex-col sm:flex-row sm:items-center gap-2">
                                    <div className="flex-1 min-w-0">
                                        <p className="text-sm font-semibold text-gray-900">{ROTULOS_DOS_IMPOSTOS[linha.campo]}</p>
                                        <p className="text-sm text-gray-700">{`${textoDoImposto(linha.campo, taxes[linha.campo])} → ${textoDaSugestao(linha.campo, linha.valor)}`}</p>
                                        {linha.explicacao && <p className="text-xs text-gray-500">{linha.explicacao}</p>}
                                        {linha.contaFeita && <p className="text-xs text-gray-500">{`Conta: ${linha.contaFeita}`}</p>}
                                        {linha.campo === 'aliquotaEfetiva' && sugestaoDaIa.irDaIa && (
                                            <p className="text-xs text-gray-500">{`Já inclui IRPJ e CSLL? ${sugestaoDaIa.irDaIa.valor ? 'Sim' : 'Não'}. ${sugestaoDaIa.irDaIa.explicacao}`}</p>
                                        )}
                                        {linha.campo === 'aliquotaEfetiva' && renderConferencia(conferenciaDa(linha.valor))}
                                    </div>
                                    {linha.usada ? (
                                        <span className="text-sm font-semibold text-green-700">Usado</span>
                                    ) : (
                                        <div className="flex gap-2">
                                            <button
                                                type="button"
                                                onClick={() => usarSugestoes([linha.campo])}
                                                className="rounded-xl bg-brand-orange px-4 py-2 text-sm font-semibold text-white"
                                            >
                                                Usar
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => ignorarSugestao(linha.campo)}
                                                className="rounded-xl border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
                                            >
                                                Ignorar
                                            </button>
                                        </div>
                                    )}
                                </li>
                            ))}
                        </ul>
                        {/* Sem a alíquota, a IA não deu o número: no lugar do "não soube", a conta do sistema. */}
                        {sugestaoDaIa.faltaNaIa && (
                            <div data-testid="ia-sem-numero" className="space-y-2 rounded-xl border border-blue-100 bg-blue-50 p-4">
                                <p className="text-sm font-semibold text-gray-900">{sugestaoDaIa.faltaNaIa === 'aliquota'
                                    ? `A IA não fechou o número. Conta do sistema pelas regras de ${anoPlano}:`
                                    : `A IA não fechou o IRPJ e a CSLL. Conta do sistema pelas regras de ${anoPlano}:`}</p>
                                {sugestaoDaIa.faltaNaIa === 'aliquota' && sugestaoDaIa.oQueFaltou && (
                                    <p className="text-xs text-gray-600">{`Segundo a IA, faltou: ${sugestaoDaIa.oQueFaltou}`}</p>
                                )}
                                {renderEstimativaDoSistema('estimativa-ia')}
                            </div>
                        )}
                        {sugestaoDaIa.naoSabe.filter(c => c !== 'aliquotaEfetiva').length > 0 && (
                            <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                                {`A IA não soube dizer: ${sugestaoDaIa.naoSabe.filter(c => c !== 'aliquotaEfetiva').map(c => ROTULOS_DOS_IMPOSTOS[c]).join(' e ')}. Pergunte ao contador.`}
                            </p>
                        )}
                        {sugestaoDaIa.perguntasParaOContador.length > 0 && (
                            <div data-testid="perguntas-contador" className="space-y-1">
                                <h4 className="text-sm font-bold text-gray-900">Perguntas para o contador</h4>
                                <ul className="list-disc pl-5 space-y-1 text-sm text-gray-700">
                                    {sugestaoDaIa.perguntasParaOContador.map(p => <li key={p}>{p}</li>)}
                                </ul>
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* 5. Detalhes: tudo o que existia, recolhido */}
            <details
                data-testid="detalhes-impostos"
                data-guia="imp-detalhes"
                open={detalhesAbertos}
                onToggle={(e) => setDetalhesAbertos(e.currentTarget.open)}
                className="bg-white rounded-2xl shadow-sm border border-gray-100"
            >
                <summary data-guia="imp-detalhes-abrir" className="cursor-pointer p-6 text-lg font-bold text-gray-900">
                    5. Detalhes (opcional): impostos separados, encargos da folha e valores pagos
                </summary>
                {/* Conferido em aliquotaDeducao, aliquotaDoAnoDoPlano e irpjCsllMensal: com o item 2 preenchido, só IRPJ e
                    CSLL do Presumido com "Não" entram; encargos e valores pagos não entram em conta nenhuma. */}
                <p data-testid="quando-os-detalhes-valem" className="px-6 pb-4 text-sm text-gray-700">
                    Se o percentual do item 2 está preenchido, é ele que vale e estes campos não mudam a conta. Eles só entram quando o item 2 está vazio. Exceção: no Lucro Presumido, se você respondeu que o percentual não inclui o imposto de renda, o IRPJ e a CSLL daqui entram na conta. Os encargos da folha e os valores pagos nunca entram na conta: os valores pagos servem para a IA conferir a sugestão.
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6 p-6 pt-0">
                    {/* Impostos sobre Faturamento */}
                    <div data-guia="imp-det-impostos" className="space-y-4">
                        <h3 className="text-lg font-bold text-gray-900 border-b pb-2">Impostos sobre Faturamento</h3>
                        <p className="text-sm text-gray-600">
                            Só use se preferir informar imposto por imposto. Com o número de cima preenchido, estes são ignorados.
                            {taxes.regimeTributario === 'Lucro Presumido' && ' Exceção: sem o número de cima, o IRPJ e a CSLL daqui valem no Lucro Presumido.'}
                            {taxes.regimeTributario === 'Lucro Real' && ' No Lucro Real, o IRPJ e a CSLL são calculados pelo app sobre o lucro; esses dois campos não entram na conta.'}
                        </p>
                        <div className="space-y-4">
                            {ehSimples &&
                                renderPercentInput('simplesNacional', 'Simples Nacional (%)', 'Alíquota única do Simples')
                            }
                            {!ehSimples && (
                                <>
                                    {renderPercentInput('iss', 'ISS (%)', 'Imposto Sobre Serviço')}
                                    {renderPercentInput('icms', 'ICMS (%)', 'Se vende produto')}
                                    {temCbs && renderPercentInput('cbsEfetiva', 'CBS efetiva (%)', DICA_CBS, false, {
                                        placeholder: `Sugestão: ${pct(cbsSugerida(baseDoPlano))}%`,
                                        vazioQuandoZero: true,
                                    })}
                                    {/* ano-real:início */}
                                    {renderPercentInput('pis', 'PIS (%)', temCbs ? `Vale para ${anoBase}; em ${anoPlano} a CBS substitui` : 'Será extinto em 2027')}
                                    {renderPercentInput('cofins', 'COFINS (%)', temCbs ? `Vale para ${anoBase}; em ${anoPlano} a CBS substitui` : 'Será extinta em 2027')}
                                    {/* ano-real:fim */}
                                    {renderPercentInput('irpj', 'IRPJ (%)', 'Imposto de Renda Pessoa Jurídica')}
                                    {renderPercentInput('csll', 'CSLL (%)', 'Contribuição Social sobre o Lucro Líquido')}
                                </>
                            )}
                            {temCbs && (
                                <div className="flex items-center justify-between gap-3 rounded-xl bg-gray-50 p-3">
                                    <span className="text-sm font-medium text-gray-700">{`Imposto sobre a receita em ${anoPlano}`}</span>
                                    <span className="text-sm font-bold text-gray-900">{`${pct(aliquotaDoAnoDoPlano(taxes, anoPlano, baseDoPlano))}%`}</span>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Encargos e Valores */}
                    <div className="space-y-6">
                        <div data-guia="imp-det-encargos" className="space-y-4">
                            <h3 className="text-lg font-bold text-gray-900 border-b pb-2">Encargos sobre Folha</h3>
                            <p className="text-sm text-gray-600">Para sua referência. Ainda não entram em nenhuma conta do plano: a folha da Coleta já deve vir com encargos.</p>
                            <div className="space-y-4">
                                {renderPercentInput('inssPatronal', 'INSS Patronal (%)', 'Padrão: 20%')}
                                {renderPercentInput('fgts', 'FGTS (%)', 'Padrão: 8%')}
                                {renderPercentInput('ratTerceiros', 'RAT + Terceiros (%)', 'Geralmente 3-6%')}
                                {renderPercentInput('totalEncargosFolha', 'Total Encargos Folha (%)', '', true)}
                            </div>
                        </div>
                        <div data-guia="imp-det-pagos" className="space-y-4">
                            <h3 className="text-lg font-bold text-gray-900 border-b pb-2">Valores Pagos</h3>
                            <p className="text-sm text-gray-600">Para sua referência e para a análise da IA. Não entram no orçamento.</p>
                            <div className="space-y-4">
                                {renderCurrencyField('totalImpostos2024', `Total Impostos ${anoPlano - 2} (R$)`, `Valor total pago em impostos em ${anoPlano - 2}`)}
                                {renderCurrencyField('totalImpostos2025', `Total Impostos ${anoBase} (R$)`, `Valor total pago em impostos em ${anoBase}`)}
                            </div>
                        </div>
                    </div>
                </div>
            </details>
        </div>
    );

    // ===== TAB: CENÁRIO TRIBUTÁRIO =====
    const renderCenarioTab = () => (
        <div className="space-y-8">
            {/* A fase de testes sai quando o ano dela já passou em relação ao ano do plano. */}
            {anoPlano <= timelineData[0].fim && (
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                {/* ano-real:início */}
                <div className="flex items-center gap-3 mb-6">
                    <div className="w-10 h-10 bg-yellow-100 rounded-xl flex items-center justify-center">
                        <span className="text-xl font-bold text-yellow-700">26</span>
                    </div>
                    <div>
                        <h2 className="text-xl font-bold text-gray-900">2026: Fase de Testes</h2>
                        <p className="text-sm text-gray-500">O ano que antecede a virada: testes operacionais com movimentação financeira real</p>
                    </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-4">
                        <div className="p-4 bg-yellow-50 rounded-xl border border-yellow-200">
                            <h4 className="font-bold text-yellow-800 text-sm uppercase tracking-wider mb-2">Alíquota-Teste do IVA Dual</h4>
                            <div className="flex items-center gap-3">
                                <div className="text-center">
                                    <p className="text-2xl font-extrabold text-yellow-700">0,9%</p>
                                    <p className="text-xs text-yellow-600 font-medium">CBS (Federal)</p>
                                </div>
                                <span className="text-xl text-yellow-400">+</span>
                                <div className="text-center">
                                    <p className="text-2xl font-extrabold text-yellow-700">0,1%</p>
                                    <p className="text-xs text-yellow-600 font-medium">IBS (Est/Mun)</p>
                                </div>
                                <span className="text-xl text-yellow-400">=</span>
                                <div className="text-center">
                                    <p className="text-3xl font-extrabold text-yellow-800">1%</p>
                                    <p className="text-xs text-yellow-600 font-medium">Total Teste</p>
                                </div>
                            </div>
                        </div>
                        <div className="p-4 bg-green-50 rounded-xl border border-green-200">
                            <h4 className="font-bold text-green-800 text-sm mb-2">Sem aumento de carga</h4>
                            <p className="text-sm text-green-700 leading-relaxed">O 1% pago de CBS/IBS é <strong>compensado integralmente</strong> com o PIS/COFINS que você já paga. Na prática, o desembolso total não muda em 2026. É um teste da "encanação" por onde o dinheiro vai passar.</p>
                        </div>
                    </div>
                    <div className="space-y-4">
                        <div className="p-4 bg-blue-50 rounded-xl border border-blue-200">
                            <h4 className="font-bold text-blue-800 text-sm mb-2">O que sua empresa precisa ter pronto</h4>
                            <ul className="space-y-2 text-sm text-blue-700">
                                <li className="flex items-start gap-2"><span className="text-blue-500 mt-0.5">&#9679;</span> Atualizar sistema de emissão de notas fiscais (novos campos CBS/IBS)</li>
                                <li className="flex items-start gap-2"><span className="text-blue-500 mt-0.5">&#9679;</span> Revisar cadastro de produtos (NCMs e classificação fiscal)</li>
                                <li className="flex items-start gap-2"><span className="text-blue-500 mt-0.5">&#9679;</span> Integrar ERP com a "Calculadora do Fisco" da Receita Federal</li>
                                <li className="flex items-start gap-2"><span className="text-blue-500 mt-0.5">&#9679;</span> Simular o impacto da CBS cheia (2027) e do IBS, que cresce de 2029 a 2033</li>
                                <li className="flex items-start gap-2"><span className="text-blue-500 mt-0.5">&#9679;</span> Reavaliar regime tributário (Simples vs Presumido vs Real)</li>
                            </ul>
                        </div>
                        <div className="p-4 bg-purple-50 rounded-xl border border-purple-200">
                            <h4 className="font-bold text-purple-800 text-sm mb-2">Simples Nacional: Regime Híbrido</h4>
                            <p className="text-sm text-purple-700 leading-relaxed">Empresas do Simples podem optar pelo regime híbrido: recolher CBS e IBS fora do DAS, gerando créditos integrais para seus clientes. Ideal para quem vende para outras empresas (B2B). A opção é <strong>semestral</strong>: a janela de setembro de 2026 valeu para o 1º semestre de 2027, e a próxima vale para o 2º semestre (confira a data no Portal do Simples Nacional).</p>
                        </div>
                    </div>
                </div>
                {/* ano-real:fim */}
            </div>
            )}

            {/* O que muda em 2027 - A Grande Virada */}
            <div className="bg-white p-6 rounded-2xl shadow-sm border-2 border-red-200">
                {/* ano-real:início */}
                <div className="flex items-center gap-3 mb-6">
                    <div className="w-10 h-10 bg-red-100 rounded-xl flex items-center justify-center">
                        <span className="text-xl font-bold text-red-700">27</span>
                    </div>
                    <div>
                        <h2 className="text-xl font-bold text-gray-900">2027: A Grande Virada</h2>
                        <p className="text-sm text-red-500 font-medium">Mudanças irreversíveis que impactam TODAS as empresas</p>
                    </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                    <div className="p-4 bg-red-50 rounded-xl border border-red-200 text-center">
                        <p className="text-xs font-bold text-red-500 uppercase tracking-wider">Extintos</p>
                        <p className="text-lg font-extrabold text-red-700 mt-2">PIS + COFINS</p>
                        <p className="text-xs text-red-500 mt-1">Deixam de existir definitivamente</p>
                    </div>
                    <div className="p-4 bg-orange-50 rounded-xl border border-orange-200 text-center">
                        <p className="text-xs font-bold text-orange-500 uppercase tracking-wider">Novo Tributo Federal</p>
                        <p className="text-lg font-extrabold text-orange-700 mt-2">CBS ~11,2%</p>
                        <p className="text-xs text-orange-500 mt-1">+ 0,1% de IBS em 2027-28; referência do TCU, a confirmar pelo Senado</p>
                    </div>
                    <div className="p-4 bg-purple-50 rounded-xl border border-purple-200 text-center">
                        <p className="text-xs font-bold text-purple-500 uppercase tracking-wider">IVA Total Estimado</p>
                        <p className="text-lg font-extrabold text-purple-700 mt-2">26,5% a 28,6%</p>
                        <p className="text-xs text-purple-500 mt-1">CBS + IBS (entre os maiores do mundo)</p>
                    </div>
                </div>

                {/* Split Payment */}
                <div className="p-5 bg-gradient-to-r from-red-50 to-orange-50 rounded-xl border border-red-200">
                    <h3 className="font-bold text-red-800 text-base mb-3">Split Payment: O Fim do Float Financeiro</h3>
                    <p className="text-sm text-red-700 leading-relaxed mb-4">
                        A partir de 2027, o <strong>Split Payment</strong> será obrigatório. Quando o cliente pagar com cartão, Pix ou qualquer meio eletrônico, o sistema bancário <strong>separará automaticamente o imposto</strong> e enviará direto para o governo. Na conta da sua empresa cairá apenas o valor líquido.
                    </p>
                    {/* ano-real:fim */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <div className="p-3 bg-white rounded-lg border border-red-100 text-center">
                            <p className="text-xs font-bold text-gray-500 uppercase">Cliente Paga</p>
                            <p className="text-lg font-bold text-gray-900">R$ 100,00</p>
                        </div>
                        <div className="p-3 bg-white rounded-lg border border-red-100 text-center">
                            <p className="text-xs font-bold text-red-500 uppercase">Governo Recebe</p>
                            <p className="text-lg font-bold text-red-600">~R$ 28,00</p>
                            <p className="text-xs text-red-400">Automaticamente</p>
                        </div>
                        <div className="p-3 bg-white rounded-lg border border-green-100 text-center">
                            <p className="text-xs font-bold text-green-500 uppercase">Empresa Recebe</p>
                            <p className="text-lg font-bold text-green-600">~R$ 72,00</p>
                            <p className="text-xs text-green-400">Valor líquido</p>
                        </div>
                    </div>
                    <div className="mt-4 p-3 bg-yellow-50 rounded-lg border border-yellow-200">
                        <p className="text-sm text-yellow-800"><strong>Impacto no caixa:</strong> Empresas que usavam o prazo entre a venda e o vencimento do imposto para girar capital de giro precisarão se replanejar. O dinheiro do imposto não ficará mais disponível no caixa.</p>
                    </div>
                </div>

                {/* Imposto Seletivo */}
                <div className="mt-4 p-5 bg-gray-50 rounded-xl border border-gray-200">
                    <h3 className="font-bold text-gray-800 text-base mb-3">Imposto Seletivo (IS) - "Imposto do Pecado"</h3>
                    <p className="text-sm text-gray-600 leading-relaxed mb-3">Novo tributo com função extrafiscal: desestimular consumo de produtos prejudiciais à saúde e ao meio ambiente.</p>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                        {[
                            { item: 'Cigarros e Fumo', detail: 'Alíquota corrigida pelo IPCA' },
                            { item: 'Bebidas Alcoólicas', detail: 'Progressiva por teor alcoólico' },
                            { item: 'Bebidas Açucaradas', detail: 'Refrigerantes e sucos com açúcar' },
                            { item: 'Veículos Poluentes', detail: 'Por potência e eficiência' },
                        ].map(s => (
                            <div key={s.item} className="p-3 bg-white rounded-lg border border-gray-200 text-center">
                                <p className="text-sm font-bold text-gray-800">{s.item}</p>
                                <p className="text-xs text-gray-500 mt-1">{s.detail}</p>
                            </div>
                        ))}
                    </div>
                </div>
            </div>

            {/* Timeline da Transição */}
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                {/* ano-real:início */}
                <h2 className="text-xl font-bold text-gray-900 mb-6">Cronograma Completo da Transição (2026-2033)</h2>
                <div className="space-y-6">
                    {timelineData.map((phase, idx) => (
                        <div key={phase.year} data-fase={phase.year} className={`flex gap-4 ${phase === faseDoPlano ? 'bg-brand-orange/5 ring-2 ring-brand-orange/40 rounded-xl p-3 -mx-3' : ''}`}>
                            <div className="flex flex-col items-center">
                                <div className={`w-12 h-12 ${phase.color} rounded-xl flex items-center justify-center text-white font-bold text-sm shadow-md`}>
                                    {phase.year.substring(0, 4)}
                                </div>
                                {idx < timelineData.length - 1 && <div className="w-0.5 h-full bg-gray-200 mt-2" />}
                            </div>
                            <div className="flex-1 pb-6">
                                <h3 className="text-base font-bold text-gray-900 flex flex-wrap items-center gap-2">
                                    {phase.title}
                                    {phase === faseDoPlano && (
                                        <span className="text-xs font-semibold text-brand-orange bg-brand-orange/10 px-2 py-0.5 rounded-full">{`Ano do seu plano (${anoPlano})`}</span>
                                    )}
                                </h3>
                                <ul className="mt-2 space-y-1">
                                    {phase.items.map((item, i) => (
                                        <li key={i} className="text-sm text-gray-600 flex items-start gap-2">
                                            <span className="text-gray-400 mt-0.5 text-xs">&#9679;</span>
                                            {item}
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            {/* Tabela Comparativa dos 5 Tributos */}
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                <h2 className="text-xl font-bold text-gray-900 mb-4">De 5 Tributos para 3: O que muda</h2>
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="bg-gray-50">
                                <th className="text-left p-3 font-bold text-gray-700">Tributo Atual</th>
                                <th className="text-left p-3 font-bold text-gray-700">Competência</th>
                                <th className="text-center p-3 font-bold text-gray-700">Extinto em</th>
                                <th className="text-left p-3 font-bold text-gray-700">Substituído por</th>
                                <th className="text-left p-3 font-bold text-gray-700">O que muda</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {[
                                { tributo: 'PIS', comp: 'Federal', extinto: '2027', sub: 'CBS', muda: 'Não-cumulatividade plena. Créditos amplos.' },
                                { tributo: 'COFINS', comp: 'Federal', extinto: '2027', sub: 'CBS', muda: 'Fusão com PIS em tributo único federal.' },
                                { tributo: 'IPI', comp: 'Federal', extinto: '2027*', sub: 'Imposto Seletivo', muda: '*Zerado exceto Zona Franca. IS para produtos nocivos.' },
                                { tributo: 'ICMS', comp: 'Estadual', extinto: '2033', sub: 'IBS', muda: 'Transição gradual 2029-2033. Cobrança no destino.' },
                                { tributo: 'ISS', comp: 'Municipal', extinto: '2033', sub: 'IBS', muda: 'Fim da distinção mercadoria vs serviço.' },
                                // ano-real:fim
                            ].map(t => (
                                <tr key={t.tributo} className="hover:bg-gray-50">
                                    <td className="p-3 font-bold text-gray-900">{t.tributo}</td>
                                    <td className="p-3 text-gray-600">{t.comp}</td>
                                    <td className="p-3 text-center"><span className="px-2 py-1 bg-red-100 text-red-700 rounded-full text-xs font-bold">{t.extinto}</span></td>
                                    <td className="p-3 font-medium text-brand-orange">{t.sub}</td>
                                    <td className="p-3 text-gray-600">{t.muda}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );

    // ===== TAB: SIMULADOR DE IMPACTO =====
    const renderSimuladorTab = () => {
        const regimeAtual = taxes.regimeTributario || 'Simples Nacional';
        
        // Estimativas por regime
        let ivaEstimadoRegime = ivaEstimado;
        let creditoEstimado = 0;
        let cargaEfetivaEstimada = ivaEstimado;
        let observacao = '';

        if (regimeAtual === 'Simples Nacional') {
            ivaEstimadoRegime = 27.5;
            creditoEstimado = 0;
            cargaEfetivaEstimada = calculatedRate; // Simples mantém regime próprio
            observacao = 'Empresas do Simples Nacional mantêm regime próprio durante a transição. A carga não muda diretamente, mas seus clientes B2B podem preferir fornecedores do regime geral (que geram créditos). Avalie o regime híbrido.';
        } else if (regimeAtual === 'Lucro Presumido') {
            ivaEstimadoRegime = 27.5;
            creditoEstimado = isServicos ? 5 : 15;
            cargaEfetivaEstimada = ivaEstimadoRegime - creditoEstimado;
            // ano-real:início
            observacao = 'No Lucro Presumido, a presunção de lucro subiu de 32% para 35,2% (LC 224/2025). Com a CBS cheia em 2027, avalie migrar para Lucro Real se tiver muitos insumos para creditar.';
            // ano-real:fim
        } else {
            ivaEstimadoRegime = 27.5;
            creditoEstimado = isServicos ? 5 : 20;
            cargaEfetivaEstimada = ivaEstimadoRegime - creditoEstimado;
            observacao = 'No Lucro Real, a não-cumulatividade plena permite créditos sobre TODOS os insumos. Quanto mais insumos tributados você comprar, menor a carga efetiva. Mapeie toda sua cadeia de fornecedores.';
        }

        const impostoAtual = receitaBruta2025 * (calculatedRate / 100);
        const impostoFuturo = receitaBruta2025 * (cargaEfetivaEstimada / 100);
        const diferenca = impostoFuturo - impostoAtual;

        return (
            <div className="space-y-8">
                <div className="bg-gradient-to-r from-blue-50 to-indigo-50 p-6 rounded-2xl border border-blue-200">
                    <h2 className="text-xl font-bold text-blue-900 mb-2">Simulador de Impacto da Reforma Tributária</h2>
                    <p className="text-sm text-blue-700">Estimativa baseada no seu regime tributário ({regimeAtual}) e receita bruta de {anoBase}. Valores são aproximações para planejamento.</p>
                    {/* ano-real:início */}
                    <p className="text-sm text-blue-700 mt-2">Compara com o sistema completo, de 2033 em diante, quando CBS e IBS substituem PIS, COFINS, ICMS e ISS. Até lá a troca é gradual: a CBS entra em 2027 e o IBS cresce de 2029 a 2032. O imposto de cada ano do plano está na aba Seus impostos.</p>
                    {/* ano-real:fim */}
                </div>

                {/* Comparativo Visual */}
                <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                    <h3 className="text-lg font-bold text-gray-900 mb-6">Comparativo: Modelo Atual vs Novo Sistema</h3>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        <div className="p-5 bg-blue-50 rounded-xl border border-blue-200 text-center">
                            <p className="text-xs font-bold text-blue-500 uppercase tracking-wider">{`Modelo atual (${anoBase})`}</p>
                            <p className="text-4xl font-extrabold text-blue-700 mt-3">{formatPercentage(calculatedRate)}</p>
                            <p className="text-sm text-blue-600 mt-1">Alíquota efetiva</p>
                            <div className="mt-3 pt-3 border-t border-blue-200">
                                <p className="text-xs text-blue-500">Imposto estimado/ano</p>
                                <p className="text-lg font-bold text-blue-800">{reais(impostoAtual)}</p>
                            </div>
                        </div>
                        <div className="flex items-center justify-center">
                            <div className="text-center">
                                <div className={`text-3xl font-extrabold ${diferenca > 0 ? 'text-red-600' : 'text-green-600'}`}>
                                    {diferenca > 0 ? '+' : ''}{reais(diferenca)}
                                </div>
                                <p className="text-sm text-gray-500 mt-1">Diferença estimada/ano</p>
                                <div className="mt-2">
                                    <span className={`px-3 py-1 rounded-full text-xs font-bold ${diferenca > 0 ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'}`}>
                                        {diferenca > 0 ? 'Aumento' : 'Redução'} de {formatPercentage(Math.abs(diferenca / (impostoAtual || 1)) * 100)}
                                    </span>
                                </div>
                            </div>
                        </div>
                        <div className="p-5 bg-orange-50 rounded-xl border border-orange-200 text-center">
                            {/* ano-real:início */}
                            <p className="text-xs font-bold text-orange-500 uppercase tracking-wider">Sistema completo (2033)</p>
                            {/* ano-real:fim */}
                            <p className="text-4xl font-extrabold text-orange-700 mt-3">{formatPercentage(cargaEfetivaEstimada)}</p>
                            <p className="text-sm text-orange-600 mt-1">Carga efetiva estimada</p>
                            <div className="mt-3 pt-3 border-t border-orange-200">
                                <p className="text-xs text-orange-500">Imposto estimado/ano</p>
                                <p className="text-lg font-bold text-orange-800">{reais(impostoFuturo)}</p>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Detalhamento */}
                <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                    <h3 className="text-lg font-bold text-gray-900 mb-4">Detalhamento da Estimativa</h3>
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="bg-gray-50">
                                    <th className="text-left p-3 font-bold text-gray-700">Item</th>
                                    <th className="text-right p-3 font-bold text-gray-700">Valor</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                <tr><td className="p-3 text-gray-700">Receita Bruta Anual (base {anoBase})</td><td className="p-3 text-right font-bold">{reais(receitaBruta2025)}</td></tr>
                                <tr><td className="p-3 text-gray-700">Alíquota IVA Bruta Estimada (CBS + IBS)</td><td className="p-3 text-right font-bold text-orange-600">{formatPercentage(ivaEstimadoRegime)}</td></tr>
                                <tr><td className="p-3 text-gray-700">Créditos Tributários Estimados</td><td className="p-3 text-right font-bold text-green-600">-{formatPercentage(creditoEstimado)}</td></tr>
                                <tr className="bg-orange-50"><td className="p-3 font-bold text-gray-900">Carga Efetiva Estimada</td><td className="p-3 text-right font-extrabold text-orange-700">{formatPercentage(cargaEfetivaEstimada)}</td></tr>
                                <tr><td className="p-3 text-gray-700">Imposto Anual Estimado (novo sistema)</td><td className="p-3 text-right font-bold text-red-600">{reais(impostoFuturo)}</td></tr>
                                <tr><td className="p-3 text-gray-700">Imposto Anual Atual</td><td className="p-3 text-right font-bold text-blue-600">{reais(impostoAtual)}</td></tr>
                                <tr className={diferenca > 0 ? 'bg-red-50' : 'bg-green-50'}>
                                    <td className="p-3 font-bold text-gray-900">Diferença Anual</td>
                                    <td className={`p-3 text-right font-extrabold ${diferenca > 0 ? 'text-red-700' : 'text-green-700'}`}>{diferenca > 0 ? '+' : ''}{reais(diferenca)}</td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </div>

                {/* Observação do Regime */}
                <div className="p-5 bg-yellow-50 rounded-2xl border border-yellow-200">
                    <h3 className="font-bold text-yellow-800 text-base mb-2">Análise para o seu regime: {regimeAtual}</h3>
                    <p className="text-sm text-yellow-700 leading-relaxed">{observacao}</p>
                </div>

                {/* Impacto no Fluxo de Caixa */}
                <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                    <h3 className="text-lg font-bold text-gray-900 mb-4">Impacto no Fluxo de Caixa (Split Payment)</h3>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="p-4 bg-red-50 rounded-xl border border-red-200 text-center">
                            <p className="text-xs font-bold text-red-500 uppercase">Capital de Giro Retido/Mês</p>
                            <p className="text-2xl font-extrabold text-red-700 mt-2">{reais(impostoFuturo / 12)}</p>
                            <p className="text-xs text-red-500 mt-1">Que antes ficava no seu caixa</p>
                        </div>
                        <div className="p-4 bg-orange-50 rounded-xl border border-orange-200 text-center">
                            <p className="text-xs font-bold text-orange-500 uppercase">Impacto Diário</p>
                            <p className="text-2xl font-extrabold text-orange-700 mt-2">{reais(impostoFuturo / 365)}</p>
                            <p className="text-xs text-orange-500 mt-1">Retido automaticamente por dia</p>
                        </div>
                        <div className="p-4 bg-yellow-50 rounded-xl border border-yellow-200 text-center">
                            <p className="text-xs font-bold text-yellow-600 uppercase">Necessidade Extra de Capital</p>
                            <p className="text-2xl font-extrabold text-yellow-700 mt-2">{reais(impostoFuturo / 12 * 1.5)}</p>
                            <p className="text-xs text-yellow-600 mt-1">Reserva recomendada (1,5x mensal)</p>
                        </div>
                    </div>
                </div>
            </div>
        );
    };

    // ===== TAB: ENGENHARIA CONTÁBIL =====
    const renderEngenhariaTab = () => (
        <div className="space-y-8">
            <div className="bg-gradient-to-r from-indigo-50 to-purple-50 p-6 rounded-2xl border border-indigo-200">
                <h2 className="text-xl font-bold text-indigo-900 mb-2">O que dá para fazer, dentro da lei</h2>
                <p className="text-sm text-indigo-700">Estratégias legítimas de planejamento tributário para minimizar o impacto da Reforma Tributária no seu negócio.</p>
            </div>

            {/* Estratégia 1: Revisão do Regime */}
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                <div className="flex items-center gap-3 mb-4">
                    <div className="w-8 h-8 bg-indigo-100 rounded-lg flex items-center justify-center text-indigo-700 font-bold text-sm">1</div>
                    <h3 className="text-lg font-bold text-gray-900">Revisão do Regime Tributário</h3>
                </div>
                <p className="text-sm text-gray-600 mb-4 leading-relaxed">
                    Com a Reforma, a escolha do regime tributário ganha uma nova dimensão. Não basta mais olhar apenas o faturamento - é preciso analisar a <strong>cadeia de fornecedores</strong>, o <strong>tipo de cliente</strong> (B2B ou B2C) e a <strong>estrutura de custos</strong>.
                </p>
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="bg-gray-50">
                                <th className="text-left p-3 font-bold text-gray-700">Regime</th>
                                <th className="text-left p-3 font-bold text-gray-700">Quando é melhor</th>
                                <th className="text-left p-3 font-bold text-gray-700">Risco com a Reforma</th>
                                <th className="text-left p-3 font-bold text-gray-700">Ação recomendada</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            <tr>
                                <td className="p-3 font-bold text-gray-900">Simples Nacional</td>
                                <td className="p-3 text-gray-600">Faturamento até R$ 4,8M. Venda para consumidor final (B2C).</td>
                                <td className="p-3 text-red-600">Clientes B2B preferirão fornecedores que geram crédito integral de IBS/CBS.</td>
                                {/* ano-real:início */}
                                <td className="p-3 text-indigo-600 font-medium">Avaliar o regime híbrido antes de cada semestre (a opção é semestral). Se vende para empresas, pode ser hora de sair do Simples.</td>
                            </tr>
                            <tr>
                                <td className="p-3 font-bold text-gray-900">Lucro Presumido</td>
                                <td className="p-3 text-gray-600">Margens altas e estáveis. Poucos insumos para creditar.</td>
                                <td className="p-3 text-red-600">Presunção subiu para 35,2%. CBS cheia em 2027 pode tornar mais caro que Lucro Real.</td>
                                {/* ano-real:fim */}
                                <td className="p-3 text-indigo-600 font-medium">Simular comparativo com Lucro Real. Se tem muitos insumos, migre.</td>
                            </tr>
                            <tr>
                                <td className="p-3 font-bold text-gray-900">Lucro Real</td>
                                <td className="p-3 text-gray-600">Margens baixas, muitos insumos, operação complexa.</td>
                                <td className="p-3 text-green-600">Maior beneficiado: créditos plenos sobre todos os insumos.</td>
                                <td className="p-3 text-indigo-600 font-medium">Mapear TODOS os fornecedores. Exigir notas com CBS/IBS destacados.</td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Estratégia 2: Maximização de Créditos */}
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                <div className="flex items-center gap-3 mb-4">
                    <div className="w-8 h-8 bg-indigo-100 rounded-lg flex items-center justify-center text-indigo-700 font-bold text-sm">2</div>
                    <h3 className="text-lg font-bold text-gray-900">Maximização de Créditos Tributários</h3>
                </div>
                <p className="text-sm text-gray-600 mb-4 leading-relaxed">
                    A <strong>não-cumulatividade plena</strong> é a maior mudança da Reforma. Diferente do sistema atual (onde poucos itens geram crédito), no novo sistema <strong>TODOS os insumos</strong> utilizados na atividade econômica geram crédito de CBS e IBS.
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="p-4 bg-green-50 rounded-xl border border-green-200">
                        <h4 className="font-bold text-green-800 text-sm mb-3">O que GERA crédito (novo sistema)</h4>
                        <ul className="space-y-2 text-sm text-green-700">
                            <li className="flex items-start gap-2"><span className="text-green-500">&#10003;</span> Matéria-prima e insumos de produção</li>
                            <li className="flex items-start gap-2"><span className="text-green-500">&#10003;</span> Aluguel do imóvel comercial</li>
                            <li className="flex items-start gap-2"><span className="text-green-500">&#10003;</span> Energia elétrica e água</li>
                            <li className="flex items-start gap-2"><span className="text-green-500">&#10003;</span> Serviços de TI e software</li>
                            <li className="flex items-start gap-2"><span className="text-green-500">&#10003;</span> Frete e logística</li>
                            <li className="flex items-start gap-2"><span className="text-green-500">&#10003;</span> Material de escritório e limpeza</li>
                            <li className="flex items-start gap-2"><span className="text-green-500">&#10003;</span> Máquinas e equipamentos (imobilizado)</li>
                            <li className="flex items-start gap-2"><span className="text-green-500">&#10003;</span> Serviços contábeis e jurídicos</li>
                        </ul>
                    </div>
                    <div className="p-4 bg-red-50 rounded-xl border border-red-200">
                        <h4 className="font-bold text-red-800 text-sm mb-3">O que NÃO gera crédito</h4>
                        <ul className="space-y-2 text-sm text-red-700">
                            <li className="flex items-start gap-2"><span className="text-red-500">&#10007;</span> Folha de pagamento (salários)</li>
                            <li className="flex items-start gap-2"><span className="text-red-500">&#10007;</span> Compras de fornecedores do Simples (crédito parcial)</li>
                            <li className="flex items-start gap-2"><span className="text-red-500">&#10007;</span> Despesas pessoais do sócio</li>
                            <li className="flex items-start gap-2"><span className="text-red-500">&#10007;</span> Bens de uso pessoal</li>
                        </ul>
                        <div className="mt-4 p-3 bg-yellow-50 rounded-lg border border-yellow-200">
                            <p className="text-xs text-yellow-800"><strong>Atenção empresas de serviços:</strong> Como a maior despesa é folha (que não gera crédito), o impacto será maior. Busque terceirizar serviços quando possível para gerar créditos.</p>
                        </div>
                    </div>
                </div>
            </div>

            {/* Estratégia 3: Planejamento de Caixa */}
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                <div className="flex items-center gap-3 mb-4">
                    <div className="w-8 h-8 bg-indigo-100 rounded-lg flex items-center justify-center text-indigo-700 font-bold text-sm">3</div>
                    <h3 className="text-lg font-bold text-gray-900">Planejamento de Fluxo de Caixa para o Split Payment</h3>
                </div>
                <p className="text-sm text-gray-600 mb-4 leading-relaxed">
                    O Split Payment vai mudar radicalmente a gestão de caixa. Prepare-se agora:
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {[
                        { titulo: 'Revise o Capital de Giro', desc: 'Calcule quanto do seu caixa atual depende do "float" dos impostos (prazo entre venda e pagamento da guia). Esse dinheiro não estará mais disponível.' },
                        { titulo: 'Negocie Prazos com Fornecedores', desc: 'Se o imposto sai na hora da venda, você precisa de mais prazo para pagar fornecedores ou reduzir prazos de recebimento de clientes.' },
                        { titulo: 'Crie Reserva de Emergência', desc: 'Recomendação: tenha pelo menos 1,5x o valor mensal de impostos como reserva de caixa para absorver o impacto da transição.' },
                        // ano-real:início
                        { titulo: 'Avalie Linhas de Crédito', desc: 'Empresas que dependiam do float podem precisar de capital de giro bancário. Negocie agora, antes da demanda aumentar em 2027.' },
                        // ano-real:fim
                    ].map((item, i) => (
                        <div key={i} className="p-4 bg-indigo-50 rounded-xl border border-indigo-200">
                            <h4 className="font-bold text-indigo-800 text-sm mb-2">{item.titulo}</h4>
                            <p className="text-sm text-indigo-700">{item.desc}</p>
                        </div>
                    ))}
                </div>
            </div>

            {/* Checklist */}
            <div className="bg-gradient-to-r from-green-50 to-emerald-50 p-6 rounded-2xl border border-green-200">
                <h3 className="text-lg font-bold text-green-900 mb-4">Checklist de Preparação para a Reforma</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {[
                        'Simular carga tributária nos 3 regimes (Simples, Presumido, Real)',
                        'Mapear todos os fornecedores e verificar regime tributário de cada um',
                        'Atualizar sistema de emissão de notas fiscais',
                        'Revisar cadastro de produtos (NCMs e classificação fiscal)',
                        'Calcular necessidade de capital de giro sem o float dos impostos',
                        'Negociar linhas de crédito preventivas com bancos',
                        'Revisar precificação considerando imposto transparente',
                        'Avaliar cisão de atividades se empresa é mista',
                        'Revisar planejamento sucessório (ITCMD progressivo)',
                        'Treinar equipe contábil e financeira nas novas regras',
                        'Avaliar o regime híbrido do Simples antes de cada semestre (opção semestral)',
                        'Criar reserva de caixa equivalente a 1,5x impostos mensais',
                    ].map((item, i) => (
                        <div key={i} className="flex items-start gap-3 p-3 bg-white rounded-lg border border-green-100">
                            <div className="w-6 h-6 bg-green-100 rounded flex items-center justify-center flex-shrink-0 mt-0.5">
                                <span className="text-xs font-bold text-green-700">{i + 1}</span>
                            </div>
                            <p className="text-sm text-gray-700">{item}</p>
                        </div>
                    ))}
                </div>
            </div>

            {/* Disclaimer */}
            <div className="p-4 bg-gray-100 rounded-xl border border-gray-200">
                <p className="text-xs text-gray-500 leading-relaxed">
                    {/* ano-real:início */}
                    <strong>Aviso importante:</strong> As informações acima são de caráter educativo e baseadas na legislação vigente (EC 132/2023, LC 214/2025, LC 224/2025, PLP 108/24). As alíquotas definitivas do IBS ainda serão definidas por resolução do Senado. Consulte sempre um contador ou advogado tributarista para decisões específicas do seu negócio. Fontes: Receita Federal, TaxGroup, ContaAzul, Jota, FecomercioSP.
                    {/* ano-real:fim */}
                </p>
            </div>
        </div>
    );

    const renderSugestaoTab = () => (
        <div className="space-y-6">
            {/* Header */}
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                <div className="flex items-center gap-3 mb-4">
                    <div className="w-10 h-10 bg-brand-orange/10 rounded-xl flex items-center justify-center">
                        <span className="text-xl" dangerouslySetInnerHTML={{ __html: '&#129302;' }} />
                    </div>
                    <div>
                        <h2 className="text-xl font-bold text-gray-900">Sugestão Tributária Personalizada</h2>
                        <p className="text-sm text-gray-500">Análise com IA baseada nos dados do seu CNPJ</p>
                    </div>
                </div>
                <p className="text-sm text-gray-600 leading-relaxed mb-4">
                    Com base nos dados do seu <strong>CNPJ</strong> (CNAE, porte, localização), no <strong>regime tributário</strong> configurado e na <strong>receita bruta</strong> de {anoBase}, a IA vai analisar:
                </p>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mb-6">
                    <div className="bg-gray-50 p-3 rounded-lg border border-gray-200">
                        <p className="text-xs font-bold text-gray-700">Diagnóstico do Regime</p>
                        <p className="text-xs text-gray-500">O regime atual é o melhor para você?</p>
                    </div>
                    <div className="bg-gray-50 p-3 rounded-lg border border-gray-200">
                        <p className="text-xs font-bold text-gray-700">Impacto da Reforma</p>
                        <p className="text-xs text-gray-500">Como a reforma afeta seu CNAE</p>
                    </div>
                    <div className="bg-gray-50 p-3 rounded-lg border border-gray-200">
                        <p className="text-xs font-bold text-gray-700">Simples Híbrido</p>
                        <p className="text-xs text-gray-500">Vale a pena aderir?</p>
                    </div>
                    <div className="bg-gray-50 p-3 rounded-lg border border-gray-200">
                        <p className="text-xs font-bold text-gray-700">Oportunidades</p>
                        <p className="text-xs text-gray-500">Créditos e benefícios disponíveis</p>
                    </div>
                    <div className="bg-gray-50 p-3 rounded-lg border border-gray-200">
                        <p className="text-xs font-bold text-gray-700">Plano de Ação</p>
                        <p className="text-xs text-gray-500">{`Cronograma de ${anoPlano}`}</p>
                    </div>
                    <div className="bg-gray-50 p-3 rounded-lg border border-gray-200">
                        <p className="text-xs font-bold text-gray-700">Alertas</p>
                        <p className="text-xs text-gray-500">Riscos específicos do seu setor</p>
                    </div>
                </div>

                {/* Dados usados na análise */}
                <div data-guia="imp-analise-dados" className="bg-gray-50 p-4 rounded-xl border border-gray-200 mb-4">
                    <p className="text-xs font-bold text-gray-600 uppercase mb-2">Dados que serão usados na análise:</p>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <div>
                            <p className="text-xs text-gray-500">CNPJ</p>
                            <p className="text-sm font-semibold text-gray-800">{planData.companyProfile?.cnpj || 'Não configurado'}</p>
                        </div>
                        <div>
                            <p className="text-xs text-gray-500">Regime Tributário</p>
                            <p className="text-sm font-semibold text-gray-800">{taxes.regimeTributario || 'Não informado'}</p>
                        </div>
                        <div>
                            <p className="text-xs text-gray-500">Receita Bruta {anoBase}</p>
                            <p className="text-sm font-semibold text-gray-800">{reais(receitaBruta2025)}</p>
                        </div>
                    </div>
                </div>

                <button
                    data-guia="imp-analise-gerar"
                    onClick={handleGetTaxRecommendation}
                    disabled={isLoadingRecommendation || !planData.companyProfile?.cnpj}
                    className="w-full py-3 bg-brand-orange text-white font-bold rounded-xl hover:bg-orange-600 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                >
                    {isLoadingRecommendation ? (
                        <><span className="animate-spin inline-block w-5 h-5 border-2 border-white border-t-transparent rounded-full"></span> {`Analisando com IA... ${tempoDecorrido(segundosDaRecomendacao)}`}</>
                    ) : (
                        <><span dangerouslySetInnerHTML={{ __html: '&#129302;' }} /> Gerar Sugestão Tributária Personalizada</>
                    )}
                </button>

                {isLoadingRecommendation && <p className="text-xs text-gray-500 mt-2 text-center">{TEXTO_DA_ESPERA}</p>}
                {!planData.companyProfile?.cnpj && (
                    <p className="text-xs text-red-500 mt-2 text-center">Configure o CNPJ da empresa em Configurações antes de gerar a sugestão.</p>
                )}
            </div>

            {/* Erro: o motivo, o atalho e a conta do sistema, que não depende da IA. */}
            {recommendationError && (
                <div data-testid="erro-da-recomendacao" className="bg-red-50 p-4 rounded-xl border border-red-200 space-y-3">
                    <p className="text-sm text-red-700 font-medium">{recommendationError}</p>
                    {!recomendacaoFoiDemora && onIrPara && (
                        <button type="button" onClick={() => onIrPara('settings')} className="text-sm font-semibold text-red-700 underline">
                            Ir para Configurações
                        </button>
                    )}
                    <div className="rounded-xl bg-white p-3">
                        <p className="text-sm font-semibold text-gray-900">{`Enquanto isso, a conta do sistema pelas regras de ${anoPlano}:`}</p>
                        {renderEstimativaDoSistema('estimativa-recomendacao')}
                    </div>
                </div>
            )}

            {/* Resultado */}
            {taxRecommendation && (
                <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                    <div className="flex items-center justify-between mb-4">
                        <h3 className="text-lg font-bold text-gray-900">Análise Tributária Personalizada</h3>
                        <button
                            onClick={() => {
                                const blob = new Blob([taxRecommendation], { type: 'text/markdown' });
                                const url = URL.createObjectURL(blob);
                                const a = document.createElement('a');
                                a.href = url;
                                a.download = 'analise-tributaria.md';
                                a.click();
                                URL.revokeObjectURL(url);
                            }}
                            className="text-sm text-brand-orange font-semibold hover:text-orange-700"
                        >
                            Baixar Relatório
                        </button>
                    </div>
                    <div className="prose prose-sm max-w-none prose-headings:text-gray-900 prose-p:text-gray-700 prose-strong:text-gray-900 prose-li:text-gray-700 prose-a:text-brand-orange">
                        {/* Lista de permitidos, sem <img> nem <a>: imagem ou link de outro site na resposta da IA
                            levaria os números do plano na URL. O texto do link continua legível (unwrapDisallowed). */}
                        <ReactMarkdown allowedElements={ELEMENTOS_DA_RESPOSTA} unwrapDisallowed>{taxRecommendation}</ReactMarkdown>
                    </div>
                </div>
            )}

            {/* Disclaimer */}
            <div className="p-4 bg-gray-100 rounded-xl border border-gray-200">
                <p className="text-xs text-gray-500 leading-relaxed">
                    <strong>Aviso importante:</strong> Esta análise é gerada por inteligência artificial com base em dados públicos e legislação vigente. Não substitui a consultoria de um contador ou advogado tributarista. Sempre valide as recomendações com seu profissional de confiança antes de tomar decisões.
                </p>
            </div>
        </div>
    );

    // A reforma num lugar só, em três partes; nada daqui lê ou grava dado do plano, salvo o simulador, que só lê.
    const renderReformaTab = () => (
        <div className="space-y-10">
            <section data-guia="imp-reforma-o-que-muda" className="space-y-6">
                <h2 className="text-2xl font-extrabold text-gray-900">1. O que muda e quando</h2>
                {renderCenarioTab()}
            </section>
            <section data-guia="imp-reforma-simulador" className="space-y-6">
                <h2 className="text-2xl font-extrabold text-gray-900">2. Quanto pode mudar para você</h2>
                {renderSimuladorTab()}
            </section>
            <section data-guia="imp-reforma-o-que-fazer" className="space-y-6">
                <h2 className="text-2xl font-extrabold text-gray-900">3. O que fazer</h2>
                {renderEngenhariaTab()}
            </section>
        </div>
    );

    const tabs: { id: TaxTab; label: string; icon: string }[] = [
        { id: 'config', label: 'Seus impostos', icon: '&#9881;' },
        { id: 'reforma', label: 'Reforma tributária', icon: '&#128200;' },
        { id: 'sugestao', label: 'Análise da IA', icon: '&#129302;' },
    ];

    return (
        <div className="space-y-8">
            <header className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 gradient-border">
                <h1 className="text-4xl font-bold text-gray-900">2. Configuração de Impostos</h1>
                <p className="text-lg text-gray-600 mt-2">
                    {`Configure seus impostos, entenda o cenário da Reforma Tributária e prepare sua empresa para a reforma em ${anoPlano}.`}
                </p>
            </header>

            {/* Abas: a principal, a reforma (referência) e a análise da IA. Rolam de lado no celular. */}
            <div data-testid="abas-dos-impostos" data-guia="imp-abas" className="flex items-center gap-2 overflow-x-auto bg-white p-2 rounded-2xl shadow-sm border border-gray-100">
                {tabs.map(tab => (
                    <button
                        key={tab.id}
                        data-guia={`imp-aba-${tab.id}`}
                        data-guia-abre
                        onClick={() => setActiveTab(tab.id)}
                        className={`flex items-center gap-2 whitespace-nowrap px-4 py-2.5 rounded-xl text-sm font-medium transition-all ${
                            activeTab === tab.id
                                ? 'bg-brand-orange text-white shadow-md'
                                : 'text-gray-600 hover:bg-gray-100'
                        }`}
                    >
                        <span aria-hidden="true" dangerouslySetInnerHTML={{ __html: tab.icon }} />
                        {tab.label}
                    </button>
                ))}
            </div>

            {/* A reforma é referência: as regras do ano do plano vêm do quadro da IA, com a fonte. */}
            {activeTab === 'reforma' && (
                <div data-testid="nota-da-reforma" className="bg-white p-4 rounded-2xl shadow-sm border border-gray-100">
                    <p className="text-sm text-gray-600">{`Texto de referência sobre a reforma. As regras de ${anoPlano} para a sua empresa estão em Seus impostos, no quadro da IA, com a fonte.`}</p>
                </div>
            )}

            {/* Tab Content */}
            {activeTab === 'config' && renderConfigTab()}
            {activeTab === 'reforma' && renderReformaTab()}
            {activeTab === 'sugestao' && renderSugestaoTab()}
        </div>
    );
};

export default Taxes;
