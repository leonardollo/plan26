
import React, { useState } from 'react';
import { usePlan } from '../hooks/usePlanData';
import { MONTHS, View } from '../types';
import { distribuirMeta, totalDoAno } from '../utils/calculos/orcamentoPelaMeta';
import { formatCurrency } from '../utils/formatters';
import { lerValorDigitado } from '../utils/lerValorDigitado';

// Acima disso é erro de digitação, não meta de empresa.
const TETO = 1e13;
const paraTexto = (n: number) => (n > 0 && Number.isFinite(n) ? n.toLocaleString('pt-BR', { maximumFractionDigits: 2 }) : '');
const mesmoValor = (a: number, b: number) => Math.abs(a - b) < 0.005;

const OnboardingWizard: React.FC<{ onIrPara?: (v: View) => void }> = ({ onIrPara }) => {
    const { planData, goals2026, updateCompanyProfile, updateGoal, updateScenarioInputMode, anoPlano, anoBase } = usePlan();

    // Logic to determine if wizard should show: Only if logged in AND company name is empty
    // We use local state to close it once finished in this session, even if data is still technically syncing
    const [isVisible, setIsVisible] = useState(true);
    // Com caminho para a importação, a primeira pergunta é se a pessoa já tem a planilha (passo 0).
    const [step, setStep] = useState(onIrPara ? 0 : 1);
    // Quem vai trazer a planilha não digita nada aqui: nome, ramo e números vêm dela. Nada é gravado neste clique.
    const trazerAPlanilha = () => {
        setIsVisible(false);
        onIrPara?.('importar-levantamento');
    };
    
    // Temporary state for inputs
    const [name, setName] = useState('');
    const [industry, setIndustry] = useState('');
    // Campos de texto próprios (não o CurrencyInput, que só entrega no blur): o "Próximo" libera ao digitar.
    // O assistente também abre em plano que já tem dados (basta o nome estar vazio): enquanto a pessoa não
    // digita (null), o campo mostra a meta e o lucro que já existem, e concluir não regrava nada.
    const [metaDigitada, setMetaTexto] = useState<string | null>(null);
    const [lucroDigitado, setLucroTexto] = useState<string | null>(null);
    const metaExistente = totalDoAno(goals2026?.financeiras?.metaReceita);
    const lucroExistente = Number(goals2026?.financeiras?.metaLucroLiquido) || 0;
    const metaTexto = metaDigitada ?? paraTexto(metaExistente);
    const lucroTexto = lucroDigitado ?? paraTexto(lucroExistente);
    const metaAnual = lerValorDigitado(metaTexto);
    const lucro = lerValorDigitado(lucroTexto);
    const metaAlta = metaAnual !== null && metaAnual > TETO;
    const lucroAlto = lucro !== null && lucro > TETO;
    const metaValida = metaAnual !== null && metaAnual > 0 && !metaAlta && !lucroAlto;

    // If company name already exists, we assume onboarding is done (or not needed)
    if (planData.companyProfile.name && isVisible) {
       // However, we render nothing to avoid flicker, effect will handle logic if needed, 
       // but typically we rely on the component simply returning null if data is present
       return null; 
    }
    
    if (!isVisible) return null;

    const handleNext = () => {
        setStep(prev => prev + 1);
    };

    const handleFinish = () => {
        // 1. Save Profile
        updateCompanyProfile('name', name);
        updateCompanyProfile('industry', industry);

        if (!metaValida || metaAnual === null) return;
        // 2. A meta do ano, em 12 partes iguais: ainda não há ano base para dar o desenho dos meses (o
        // "Distribuir pelos meses" do orçamento refaz isso depois). Nada vai para a Coleta: os números do ano
        // base são da pessoa, não uma estimativa nossa. Meta que já existe só é regravada se o número mudou.
        if (!mesmoValor(metaAnual, metaExistente)) {
            const meses = distribuirMeta(metaAnual, undefined);
            MONTHS.forEach(m => updateGoal('financeiras', 'metaReceita', String(meses[m] ?? 0), m));
        }
        if (lucro !== null && lucro > 0 && !mesmoValor(lucro, lucroExistente)) updateGoal('financeiras', 'metaLucroLiquido', String(lucro));

        // 3. O orçamento do cenário base parte da meta, salvo se a pessoa já digitou o cenário à mão.
        if (planData.scenariosInputMode?.Conservador !== 'manual') updateScenarioInputMode('Conservador', 'meta');

        // O assistente não navega (não recebe a troca de tela): o cartão da trilha no Dashboard aponta o próximo passo.
        setIsVisible(false);
    };

    return (
        <div className="fixed inset-0 bg-brand-dark/90 z-[9999] flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden flex flex-col relative">
                {/* Progress Bar */}
                <div className="h-2 bg-gray-100 w-full">
                    <div 
                        className="h-full bg-brand-orange transition-all duration-500 ease-out" 
                        style={{ width: `${(Math.max(step, 0.3) / 3) * 100}%` }}
                    />
                </div>

                <div className="p-8">
                    {step === 0 && (
                        <div className="space-y-6 animate-fadeIn">
                            <div className="text-center">
                                <span className="text-4xl">🚀</span>
                                <h2 className="text-2xl font-bold text-gray-900 mt-4">Bem-vindo ao PLAN {anoPlano}</h2>
                                <p className="text-gray-600 mt-2">Você já tem a planilha de levantamento preenchida?</p>
                            </div>
                            <div className="space-y-3">
                                <button onClick={trazerAPlanilha}
                                    className="w-full py-3 px-4 bg-brand-orange text-white font-bold rounded-lg hover:opacity-90 transition-all">
                                    Sim, vou trazer a planilha
                                </button>
                                <p className="text-xs text-gray-500 text-center">Não precisa digitar nada agora: o nome da empresa e os números vêm da planilha. Você confere tudo antes de entrar no plano.</p>
                                <button onClick={() => setStep(1)}
                                    className="w-full py-3 px-4 bg-white text-gray-800 font-bold rounded-lg border border-gray-300 hover:bg-gray-50 transition-all">
                                    Não, vou preencher aqui
                                </button>
                            </div>
                        </div>
                    )}

                    {step === 1 && (
                        <div className="space-y-6 animate-fadeIn">
                            <div className="text-center">
                                <span className="text-4xl">🚀</span>
                                <h2 className="text-2xl font-bold text-gray-900 mt-4">Bem-vindo ao PLAN {anoPlano}</h2>
                                <p className="text-gray-600 mt-2">Vamos configurar o sistema para o seu negócio em menos de 1 minuto.</p>
                            </div>
                            
                            <div className="space-y-4">
                                <div>
                                    <label className="block text-sm font-medium text-gray-700">Qual o nome da sua empresa?</label>
                                    <input 
                                        type="text" 
                                        className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-brand-orange focus:ring-brand-orange p-3 border"
                                        placeholder="Ex: Tech Solutions Ltda"
                                        value={name}
                                        onChange={e => setName(e.target.value)}
                                        autoFocus
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-700">Qual o seu ramo de atividade?</label>
                                    <input 
                                        type="text" 
                                        className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-brand-orange focus:ring-brand-orange p-3 border"
                                        placeholder="Ex: Varejo de Moda, Software SaaS, Consultoria..."
                                        value={industry}
                                        onChange={e => setIndustry(e.target.value)}
                                    />
                                    <p className="text-xs text-gray-500 mt-1">A Inteligência Artificial usará isso para dar dicas de mercado.</p>
                                </div>
                            </div>

                            <button 
                                onClick={handleNext}
                                disabled={!name || !industry}
                                className="w-full py-3 px-4 bg-brand-orange text-white font-bold rounded-lg hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                            >
                                Continuar
                            </button>
                        </div>
                    )}

                    {step === 2 && (
                        <div className="space-y-6 animate-fadeIn">
                            <div className="text-center">
                                <span className="text-4xl">🎯</span>
                                <h2 className="text-2xl font-bold text-gray-900 mt-4">Onde você quer chegar em {anoPlano}</h2>
                                <p className="text-gray-600 mt-2">É a sua meta. O orçamento vai partir dela e mostrar o que cada área precisa entregar.</p>
                            </div>

                            <div className="space-y-4">
                                <div>
                                    <label htmlFor="boas-vindas-meta" className="block text-sm font-medium text-gray-700">Quanto você quer faturar em {anoPlano}?</label>
                                    <div className="relative mt-1">
                                        <span className="absolute left-3 top-3 text-gray-500">R$</span>
                                        <input
                                            id="boas-vindas-meta"
                                            type="text"
                                            inputMode="decimal"
                                            value={metaTexto}
                                            onChange={e => setMetaTexto(e.target.value.replace(/[^0-9.,]/g, ''))}
                                            className="block w-full rounded-md border-gray-300 shadow-sm focus:border-brand-orange focus:ring-brand-orange p-3 pl-10 border text-right"
                                            placeholder="0,00"
                                        />
                                    </div>
                                    {metaAlta
                                        ? <p className="text-xs text-red-600 mt-1">Valor alto demais. Confira o número.</p>
                                        : metaAnual !== null && metaAnual > 0 && <p className="text-xs text-gray-500 mt-1">{`Entendemos: ${formatCurrency(metaAnual)}`}</p>}
                                </div>
                                <div>
                                    <label htmlFor="boas-vindas-lucro" className="block text-sm font-medium text-gray-700">Quanto você quer que sobre no ano? (lucro)</label>
                                    <div className="relative mt-1">
                                        <span className="absolute left-3 top-3 text-gray-500">R$</span>
                                        <input
                                            id="boas-vindas-lucro"
                                            type="text"
                                            inputMode="decimal"
                                            value={lucroTexto}
                                            onChange={e => setLucroTexto(e.target.value.replace(/[^0-9.,]/g, ''))}
                                            className="block w-full rounded-md border-gray-300 shadow-sm focus:border-brand-orange focus:ring-brand-orange p-3 pl-10 border text-right"
                                            placeholder="opcional"
                                        />
                                    </div>
                                    {lucroAlto
                                        ? <p className="text-xs text-red-600 mt-1">Valor alto demais. Confira o número.</p>
                                        : lucro !== null && lucro > 0 && <p className="text-xs text-gray-500 mt-1">{`Entendemos: ${formatCurrency(lucro)}`}</p>}
                                </div>
                            </div>

                            <button
                                onClick={handleNext}
                                disabled={!metaValida}
                                className="w-full py-3 px-4 bg-brand-blue text-white font-bold rounded-lg hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                            >
                                Próximo
                            </button>
                        </div>
                    )}

                    {step === 3 && (
                        <div className="space-y-6 animate-fadeIn">
                            <div className="text-center">
                                <span className="text-4xl">🧭</span>
                                <h2 className="text-2xl font-bold text-gray-900 mt-4">Como vamos fazer</h2>
                                {metaAnual !== null && <p className="text-gray-600 mt-2">{`Meta de ${anoPlano}: ${formatCurrency(metaAnual)}`}</p>}
                            </div>

                            <ol className="space-y-2 text-gray-700">
                                <li>1. Lançar os números de {anoBase}</li>
                                <li>2. Impostos e análise</li>
                                <li>3. Metas e times</li>
                                <li>4. Orçamento pela meta</li>
                            </ol>

                            <button
                                onClick={handleFinish}
                                className="w-full py-3 px-4 bg-brand-optimistic text-white font-bold rounded-lg hover:opacity-90 transition-all shadow-lg shadow-green-200"
                            >
                                Começar pelo primeiro passo
                            </button>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default OnboardingWizard;
