import React, { useEffect, useRef } from 'react';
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
import ImportarLevantamento from './ImportarLevantamento';
import Administracao from './admin/Administracao';
import { PlanoDeCliente, User, View } from '../types';
import AvisoDeEstimativa from './shared/AvisoDeEstimativa';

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

  const renderView = () => {
    switch (currentView) {
      case 'dashboard': return <Dashboard onIrPara={setCurrentView} />;
      case 'settings': return <Settings />;
      case 'administracao':
        return onAbrirPlano
          ? <Administracao eu={{ uid: user.uid, email: user.email ?? '' }} onAbrirPlano={onAbrirPlano} />
          : <Dashboard onIrPara={setCurrentView} />;
      case 'importar-levantamento': return <ImportarLevantamento onIrPara={setCurrentView} />;
      case 'import-dpe': return <ImportFromDpe />;
      case 'data-collection': return <DataCollection onIrPara={setCurrentView} />;
      case 'strategic-analysis': return <StrategicAnalysis />;
      case 'goal-setting': return <GoalSetting />;
      case 'calendario-economia': return <CalendarioEEconomia onIrPara={setCurrentView} />;
      case 'ritmo-diario': return <RitmoDiario onIrPara={setCurrentView} />;
      case 'okrs-kpis': return <OkrsAndKpis onIrPara={setCurrentView} />;
      case 'commercial-planning': return <CommercialPlanning />;
      case 'marketing-funnel': return <MarketingFunnel />;
      case 'action-plan': return <ActionPlan onIrPara={setCurrentView} />;
      case 'scenario-planning': return <ScenarioPlanning onIrPara={setCurrentView} />;
      case 'financial-planning': return <FinancialPlanning2026 />;
      case 'plan-summary': return <PlanSummary />;
      case 'monthly-tracking': return <MonthlyTracking onIrPara={setCurrentView} />;
      case 'forecast': return <Forecast onIrPara={setCurrentView} />;
      case 'dre-comparison': return <DreComparison onIrPara={setCurrentView} />;
      case 'taxes': return <Taxes />;
      case 'pricing-calculator': return <PricingCalculator />;
      case 'report-generator': return <ReportGenerator />;
      case 'liquidity-dashboard': return <LiquidityDashboard />;
      case 'financial-ratios': return <FinancialRatiosDashboard />;
      case 'sensitivity-analysis': return <SensitivityAnalysis />;
      case 'help-guide': return <HelpGuide />;
      default: return <Dashboard onIrPara={setCurrentView} />;
    }
  };

  return (
    <div className="flex flex-col lg:flex-row flex-1 min-h-0 bg-[#f1f5f9] text-gray-800 relative">
      {children}
      <Sidebar currentView={currentView} setCurrentView={setCurrentView} user={user} onLogout={onLogout} />
      <main ref={principalRef} className="flex-1 min-h-0 min-w-0 p-4 sm:p-6 lg:p-8 xl:p-10 overflow-y-auto">
        <div className="max-w-7xl mx-auto animate-fadeIn">
          {currentView !== 'administracao' && (
            <AvisoDeEstimativa onPreencher={currentView === 'data-collection' ? undefined : () => setCurrentView('data-collection')} />
          )}
          {renderView()}
        </div>
      </main>
    </div>
  );
};

export default AreaDoPlano;
