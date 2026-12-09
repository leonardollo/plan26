import React, { useEffect, useRef, useState } from 'react';
import Sidebar from './Sidebar';
import Dashboard from './Dashboard';
import DataCollection from './DataCollection';
import GoalSetting from './GoalSetting';
import ScenarioPlanning from './ScenarioPlanning';
import MonthlyTracking from './MonthlyTracking';
import Forecast from './Forecast';
import CalendarioEEconomia from './CalendarioEEconomia';
import RitmoDiario from './RitmoDiario';
import Taxes from './Taxes';
import { StrategicAnalysis } from './StrategicAnalysis';
import ActionPlan from './ActionPlan';
import Settings from './Settings';
import FinancialPlanning2026 from './FinancialPlanning2026';
import CommercialPlanning from './CommercialPlanning';
import FecharAMeta from './FecharAMeta';
import OkrsAndKpis from './OkrsAndKpis';
import PlanSummary from './PlanSummary';
import PricingCalculator from './PricingCalculator';
import ReportGenerator from './ReportGenerator';
import MarketingFunnel from './MarketingFunnel';
import DreComparison from './DreComparison';
import LiquidityDashboard from './LiquidityDashboard';
import FinancialRatiosDashboard from './FinancialRatiosDashboard';
import SensitivityAnalysis from './SensitivityAnalysis';
import HelpGuide from './HelpGuide';
import ImportFromDpe from './ImportFromDpe';
import TrazerMeusDados from './TrazerMeusDados';
import Administracao from './admin/Administracao';
import { PlanoDeCliente, User, View } from '../types';
import AvisoDeEstimativa from './shared/AvisoDeEstimativa';
import GuiaDaTela from './guia/GuiaDaTela';
import { roteiroDaTela } from '../guia/roteiros';

interface Props {
  user: User;
  onLogout: () => void;
  currentView: View;
  setCurrentView: (v: View) => void;
  /** Só no plano do próprio admin: dentro do plano de um cliente não há Administração. */
  onAbrirPlano?: (c: PlanoDeCliente) => void;
  children?: React.ReactNode;
}

/** Menu + conteúdo do plano, o mesmo para o plano próprio e para o plano de um cliente aberto pelo admin. */
const AreaDoPlano: React.FC<Props> = ({ user, onLogout, currentView, setCurrentView, onAbrirPlano, children }) => {
  // O <main> é quem rola: sem isto, ir do cartão da trilha (embaixo) a outra tela a abriria no meio.
  const principalRef = useRef<HTMLElement>(null);
  useEffect(() => { if (principalRef.current) principalRef.current.scrollTop = 0; }, [currentView]);

  // Atalho entre telas pode pedir uma aba. Qualquer outra troca (menu, trilha) zera o pedido, para a tela não abrir
  // numa aba herdada de um atalho antigo.
  const [abaPedida, setAbaPedida] = useState<string | undefined>(undefined);
  const trocarDeTela = (v: View) => { setAbaPedida(undefined); setCurrentView(v); };
  const irPara = (v: View, aba?: string) => { setAbaPedida(aba); setCurrentView(v); };

  // Passo a passo da tela aberta. Trocar de tela fecha o guia: o roteiro é de uma tela só.
  const [guiaAberto, setGuiaAberto] = useState(false);
  useEffect(() => { setGuiaAberto(false); }, [currentView]);
  const roteiro = roteiroDaTela(currentView);

  const renderView = () => {
    switch (currentView) {
      case 'dashboard': return <Dashboard onIrPara={irPara} />;
      case 'settings': return <Settings onIrPara={irPara} />;
      case 'administracao':
        return onAbrirPlano
          ? <Administracao eu={{ uid: user.uid, email: user.email ?? '' }} onAbrirPlano={onAbrirPlano} />
          : <Dashboard onIrPara={irPara} />;
      // O id continua 'importar-levantamento' (trilha e atalhos dependem dele); a tela é a porta única "Trazer meus dados".
      case 'importar-levantamento': return <TrazerMeusDados onIrPara={irPara} />;
      case 'import-dpe': return <ImportFromDpe onIrPara={irPara} />;
      case 'data-collection': return <DataCollection abaInicial={abaPedida} onIrPara={irPara} />;
      case 'strategic-analysis': return <StrategicAnalysis onIrPara={irPara} />;
      case 'goal-setting': return <GoalSetting onIrPara={irPara} />;
      case 'calendario-economia': return <CalendarioEEconomia onIrPara={irPara} />;
      case 'ritmo-diario': return <RitmoDiario onIrPara={irPara} />;
      case 'okrs-kpis': return <OkrsAndKpis onIrPara={irPara} />;
      case 'commercial-planning': return <CommercialPlanning abaInicial={abaPedida} onIrPara={irPara} />;
      case 'fechar-a-meta': return <FecharAMeta onIrPara={irPara} />;
      case 'marketing-funnel': return <MarketingFunnel />;
      case 'action-plan': return <ActionPlan onIrPara={irPara} />;
      case 'scenario-planning': return <ScenarioPlanning onIrPara={irPara} />;
      case 'financial-planning': return <FinancialPlanning2026 abaInicial={abaPedida} onIrPara={irPara} />;
      case 'plan-summary': return <PlanSummary onIrPara={irPara} />;
      case 'monthly-tracking': return <MonthlyTracking onIrPara={irPara} />;
      case 'forecast': return <Forecast onIrPara={irPara} />;
      case 'dre-comparison': return <DreComparison onIrPara={irPara} />;
      case 'taxes': return <Taxes onIrPara={irPara} />;
      case 'pricing-calculator': return <PricingCalculator />;
      case 'report-generator': return <ReportGenerator />;
      case 'liquidity-dashboard': return <LiquidityDashboard onIrPara={irPara} />;
      case 'financial-ratios': return <FinancialRatiosDashboard />;
      case 'sensitivity-analysis': return <SensitivityAnalysis />;
      case 'help-guide': return <HelpGuide />;
      default: return <Dashboard onIrPara={irPara} />;
    }
  };

  return (
    <div className="flex flex-col lg:flex-row flex-1 min-h-0 bg-[#f1f5f9] text-gray-800 relative">
      {children}
      <Sidebar currentView={currentView} setCurrentView={trocarDeTela} user={user} onLogout={onLogout} />
      <main ref={principalRef} className="flex-1 min-h-0 min-w-0 p-4 sm:p-6 lg:p-8 xl:p-10 overflow-y-auto">
        <div className="max-w-7xl mx-auto animate-fadeIn">
          {currentView !== 'administracao' && (
            <AvisoDeEstimativa onPreencher={currentView === 'data-collection' ? undefined : () => irPara('data-collection')} />
          )}
          {roteiro && (
            <div className="no-print flex justify-end mb-3">
              <button type="button" onClick={() => setGuiaAberto(true)}
                className="px-4 py-2 text-sm font-semibold rounded-xl border border-brand-orange text-brand-orange bg-white hover:bg-orange-50">
                Me mostre como preencher esta tela
              </button>
            </div>
          )}
          {renderView()}
          {roteiro && guiaAberto && <GuiaDaTela roteiro={roteiro} onFechar={() => setGuiaAberto(false)} />}
        </div>
      </main>
    </div>
  );
};

export default AreaDoPlano;
