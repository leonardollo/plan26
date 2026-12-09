
import React, { useEffect, useRef, useState } from 'react';
import type { View } from '../types';
import { User } from '../types';
import { usePlan } from '../hooks/usePlanData';
import { nomeDaEmpresa } from '../services/empresas';
import { rotulosDasEmpresas } from '../utils/rotulosDasEmpresas';
import clsx from 'clsx';
import { progressoDoPlano } from '../utils/trilha';
import type { EstadoDaEtapa } from '../utils/trilha';
import { PASSOS_DA_EXECUCAO } from './shared/PassosDaExecucao';

const ICONE_DO_PASSO = { 'dre-comparison': 'bars', 'monthly-tracking': 'calendar', forecast: 'trending', 'ritmo-diario': 'target' } as const;

interface SidebarProps {
  currentView: View;
  setCurrentView: (view: View) => void;
  user: User | null;
  onLogout: () => void;
}

const NavButton: React.FC<{
  id: View;
  label: string;
  icon: React.ReactNode;
  currentView: View;
  onClick: () => void;
  /** Só os itens da trilha recebem; em branco (ou sem estado) não mostra marca. */
  estado?: EstadoDaEtapa;
  /** Telas sem item próprio no menu que são um passo de dentro deste item. */
  ativoTambemEm?: View[];
}> = ({ id, label, icon, currentView, onClick, estado, ativoTambemEm }) => {
    const isActive = currentView === id || !!ativoTambemEm?.includes(currentView);
    return (
        <button
            onClick={onClick}
            aria-current={isActive ? 'page' : undefined}
            className={clsx(
                "w-full flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all duration-200 text-left group",
                isActive
                    ? 'bg-brand-orange text-white shadow-lg shadow-brand-orange/20'
                    : 'text-gray-400 hover:bg-white/5 hover:text-white'
            )}
        >
            <span className={clsx(
                "flex-shrink-0 w-8 h-8 flex items-center justify-center rounded-md transition-colors",
                isActive ? 'bg-white/20' : 'bg-white/5 group-hover:bg-white/10'
            )}>
                {icon}
            </span>
            <span className="text-sm font-medium truncate flex-1">{label}</span>
            {(estado === 'feita' || estado === 'comecada') && (
                <span className={clsx('flex-shrink-0 text-xs font-bold', estado === 'feita' ? 'text-emerald-400' : 'text-amber-400')}>
                    <span aria-hidden="true">{estado === 'feita' ? '✓' : '◐'}</span>
                    <span className="sr-only">{estado === 'feita' ? 'feita' : 'começada'}</span>
                </span>
            )}
        </button>
    );
};

const SectionTitle: React.FC<{ title: string; icon?: string }> = ({ title, icon }) => (
    <div className="flex items-center gap-2 px-3 mt-6 mb-2">
        {icon && <span className="text-xs">{icon}</span>}
        <h2 className="text-[10px] font-bold text-brand-orange uppercase tracking-widest">{title}</h2>
    </div>
);

const Sidebar: React.FC<SidebarProps> = ({ currentView, setCurrentView, user, onLogout }) => {
  const {
    saveStatus, saveDataNow, souAdmin, motivoDoErroAoSalvar,
    anoPlano, anosDisponiveis, trocarAno, proximoAnoDisponivel, comecarProximoAno, criandoAno,
    planData, goals2026, scenarios2026, taxes,
    empresas, empresaAberta, trocarEmpresa, criarEmpresa, criandoEmpresa, podeCriarEmpresa, updateCompanyProfile,
  } = usePlan();
  const empresasDoLogin = empresas ?? [];
  const rotulos = rotulosDasEmpresas(empresasDoLogin);
  // Mudar o nome da empresa aberta, aqui mesmo: é o mesmo "Nome da Empresa" das Configurações.
  const nomeAtual = (empresasDoLogin.find(e => e.numero === empresaAberta)?.nome ?? '').trim();
  const [nomeNovo, setNomeNovo] = useState<string | null>(null);
  const nomeLimpo = (nomeNovo ?? '').trim();
  const podeGuardarONome = nomeLimpo !== '' && nomeLimpo !== nomeAtual;
  const guardarONome = (e: React.FormEvent) => {
      e.preventDefault();
      if (!podeGuardarONome) return;
      updateCompanyProfile('name', nomeLimpo);
      setNomeNovo(null);
  };
  const anoBase = anoPlano - 1;
  const trilha = progressoDoPlano({ planData, goals2026, scenarios2026, taxes }, anoBase);
  const marca = (view: View) => trilha.etapas.find(e => e.view === view)?.estado;
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  // A falha de "Começar plano" não passa pelo status de gravação: o motivo aparece junto do botão.
  const [falhouAoComecar, setFalhouAoComecar] = useState(false);

  const comecar = async () => {
      setFalhouAoComecar(false);
      setFalhouAoComecar(!(await comecarProximoAno()));
  };
  // "Adicionar empresa" explica o que vai acontecer antes de criar; a falha mostra o motivo junto do botão.
  const [confirmandoEmpresa, setConfirmandoEmpresa] = useState(false);
  const [falhouAoCriarEmpresa, setFalhouAoCriarEmpresa] = useState(false);
  const criarAEmpresa = async () => {
      setFalhouAoCriarEmpresa(false);
      const criou = await criarEmpresa();
      setConfirmandoEmpresa(false);
      setFalhouAoCriarEmpresa(!criou);
      // Empresa nova abre em branco: o primeiro passo é dizer o nome e o CNPJ dela.
      if (criou) irPara('settings');
  };
  const [isCollapsed, setIsCollapsed] = useState(false);
  // No celular a barra lateral é uma gaveta: abre pelo botão do topo e fecha ao escolher uma tela.
  const [aberta, setAberta] = useState(false);
  const irPara = (view: View) => { setCurrentView(view); setAberta(false); };

  const gavetaRef = useRef<HTMLDivElement>(null);
  const botaoAbrirRef = useRef<HTMLButtonElement>(null);
  const botaoFecharRef = useRef<HTMLButtonElement>(null);
  const jaAbriu = useRef(false);

  // Aberta, a gaveta é modal: o foco fica nela e, ao fechar, volta ao botão do menu.
  useEffect(() => {
      if (!aberta) {
          if (jaAbriu.current) botaoAbrirRef.current?.focus();
          return;
      }
      jaAbriu.current = true;
      botaoFecharRef.current?.focus();
      const aoTeclar = (e: KeyboardEvent) => {
          if (e.key === 'Escape') { setAberta(false); return; }
          if (e.key !== 'Tab' || !gavetaRef.current) return;
          const focaveis = [...gavetaRef.current.querySelectorAll<HTMLElement>(
              'button:not([disabled]), select:not([disabled]), input:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
          )];
          if (focaveis.length === 0) return;
          const primeiro = focaveis[0];
          const ultimo = focaveis[focaveis.length - 1];
          const dentro = gavetaRef.current.contains(document.activeElement);
          if (e.shiftKey && (!dentro || document.activeElement === primeiro)) {
              e.preventDefault();
              ultimo.focus();
          } else if (!e.shiftKey && (!dentro || document.activeElement === ultimo)) {
              e.preventDefault();
              primeiro.focus();
          }
      };
      document.addEventListener('keydown', aoTeclar);
      return () => document.removeEventListener('keydown', aoTeclar);
  }, [aberta]);

  const handleLogout = async () => {
      setIsLoggingOut(true);
      if (saveStatus === 'unsaved' || saveStatus === 'saving') {
          await saveDataNow();
      }
      onLogout();
  };

  // Ícones SVG consistentes (h-5 w-5)
  const icons = {
    dashboard: <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" /></svg>,
    settings: <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>,
    clipboard: <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" /></svg>,
    scale: <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 6l3 1m0 0l-3 9a5.002 5.002 0 006.001 0M6 7l3 9M6 7l6-2m6 2l3-1m-3 1l-3 9a5.002 5.002 0 006.001 0M18 7l3 9m-3-9l-6-2m0-2v2m0 16V5m0 16H9m3 0h3" /></svg>,
    search: <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>,
    trending: <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" /></svg>,
    target: <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 21a9 9 0 100-18 9 9 0 000 18z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 15a3 3 0 100-6 3 3 0 000 6z" /></svg>,
    people: <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" /></svg>,
    funnel: <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" /></svg>,
    checklist: <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" /></svg>,
    grid: <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" /></svg>,
    chart: <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>,
    info: <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>,
    calendar: <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>,
    bars: <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" /></svg>,
    droplet: <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 21c-4.418 0-8-3.134-8-7 0-3.866 8-14 8-14s8 10.134 8 14c0 3.866-3.582 7-8 7z" /></svg>,
    pie: <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M11 3.055A9.001 9.001 0 1020.945 13H11V3.055z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M20.488 9H15V3.512A9.025 9.025 0 0120.488 9z" /></svg>,
    matrix: <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 5a1 1 0 011-1h14a1 1 0 011 1v2a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM4 13a1 1 0 011-1h6a1 1 0 011 1v6a1 1 0 01-1 1H5a1 1 0 01-1-1v-6zM16 13a1 1 0 011-1h2a1 1 0 011 1v6a1 1 0 01-1 1h-2a1 1 0 01-1-1v-6z" /></svg>,
    printer: <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" /></svg>,
    calculator: <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 7h6m0 10v-3m-3 3h.01M9 17h.01M9 14h.01M12 14h.01M15 11h.01M12 11h.01M9 11h.01M7 21h10a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v14a2 2 0 002 2z" /></svg>,
    image: <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>,
    helpGuide: <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" /></svg>,
  };

  return (
    <>
    {/* Topo só no celular: no desktop (lg) a barra lateral fica sempre à vista. */}
    <header className="lg:hidden no-print flex items-center gap-3 px-4 h-14 flex-shrink-0 bg-brand-dark text-white">
        <button
            ref={botaoAbrirRef}
            onClick={() => setAberta(true)}
            aria-label="Abrir menu"
            aria-expanded={aberta}
            aria-controls="menu-do-plano"
            className="p-2 -ml-2 rounded-md hover:bg-white/10 focus:outline-none focus:ring-2 focus:ring-brand-orange"
        >
            <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" /></svg>
        </button>
        <img src="/logo-gi.png" alt="Gestão de Impacto" className="h-7 w-auto object-contain" />
        <span className="ml-auto text-sm font-bold tracking-wide whitespace-nowrap">PLAN <span>{anoPlano}</span></span>
    </header>
    {aberta && (
        <div
            data-testid="fundo-da-gaveta"
            aria-hidden="true"
            onClick={() => setAberta(false)}
            className="lg:hidden no-print fixed inset-0 z-40 bg-black/50"
        />
    )}
    <div
      ref={gavetaRef}
      id="menu-do-plano"
      data-gaveta={aberta ? 'aberta' : 'fechada'}
      className={clsx(
        "bg-gradient-to-b from-brand-dark to-[#111827] text-brand-gray flex flex-col no-print transition-transform duration-300",
        "fixed inset-y-0 left-0 z-50 max-w-[85vw] lg:static lg:z-auto lg:h-full lg:max-w-none lg:translate-x-0 lg:visible",
        // Fechada fica invisível, não só fora da tela: senão o Tab ainda passa pelos botões escondidos.
        aberta ? "translate-x-0" : "-translate-x-full invisible",
        isCollapsed ? "w-20" : "w-72"
    )}>
      {/* Header com Logo */}
      <div className="relative flex flex-col items-center border-b border-white/10 flex-shrink-0 px-4 pt-12 pb-4 lg:pt-4">
         <button
            ref={botaoFecharRef}
            onClick={() => setAberta(false)}
            aria-label="Fechar menu"
            // O index.css anima "all" nos botões, inclusive visibility: no 1º quadro o X ainda estaria oculto e recusaria o foco.
            style={{ transitionProperty: 'color, background-color' }}
            className="lg:hidden absolute top-2 right-2 p-2 rounded-md text-gray-400 hover:text-white hover:bg-white/10"
         >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
         </button>
         {!isCollapsed && (
            <div className="flex flex-col items-center gap-1 w-full">
                <img src="/logo-gi.png" alt="Gestão de Impacto" className="h-10 w-auto object-contain" />
                <span className="text-[10px] font-semibold text-brand-orange uppercase tracking-[0.2em]">Planejamento Estratégico</span>
                <span className="text-sm font-bold text-white tracking-wide mt-1">PLAN {anoPlano}</span>
                <div className="flex items-center gap-2 w-full mt-2">
                    {/* Controlado pelo anoPlano: se a troca não acontece, o seletor volta sozinho. */}
                    <select
                        aria-label="Ano do plano"
                        value={anoPlano}
                        onChange={e => { void trocarAno(Number(e.target.value)); }}
                        // Trocar no meio da criação faria a criação reabrir o ano novo por cima da escolha.
                        disabled={criandoAno || !!criandoEmpresa}
                        className="flex-1 min-w-0 bg-white/10 text-white text-sm rounded-md px-2 py-2 border border-white/10 focus:outline-none focus:ring-2 focus:ring-brand-orange disabled:opacity-60 disabled:cursor-wait"
                    >
                        {anosDisponiveis.map(ano => (
                            <option key={ano} value={ano} className="text-gray-900">{ano}</option>
                        ))}
                    </select>
                    {proximoAnoDisponivel !== null && (
                        <button
                            onClick={comecar}
                            disabled={criandoAno}
                            className="px-3 py-2 text-xs font-semibold rounded-md bg-brand-orange text-white hover:bg-orange-600 disabled:opacity-60 disabled:cursor-wait whitespace-nowrap"
                        >
                            {criandoAno ? 'Criando...' : `Começar plano ${proximoAnoDisponivel}`}
                        </button>
                    )}
                </div>
                {falhouAoComecar && motivoDoErroAoSalvar && (
                    <p className="text-[11px] leading-snug text-red-300 mt-1.5 text-center">{motivoDoErroAoSalvar}</p>
                )}
                {/* Empresas do login: o seletor só aparece com 2 ou mais; o botão, quando dá para criar outra. */}
                {empresasDoLogin.length > 1 && (
                    <select
                        aria-label="Empresa"
                        // Controlado pela empresa aberta: se a troca não acontece, o seletor volta sozinho.
                        value={empresaAberta}
                        onChange={e => { void trocarEmpresa(Number(e.target.value)); }}
                        disabled={criandoAno || !!criandoEmpresa}
                        className="w-full mt-2 bg-white/10 text-white text-sm rounded-md px-2 py-2 border border-white/10 focus:outline-none focus:ring-2 focus:ring-brand-orange disabled:opacity-60 disabled:cursor-wait"
                    >
                        {empresasDoLogin.map(e => (
                            <option key={e.numero} value={e.numero} className="text-gray-900">{rotulos.get(e.numero) ?? nomeDaEmpresa(e)}</option>
                        ))}
                    </select>
                )}
                {empresasDoLogin.length > 1 && nomeNovo === null && (
                    <button type="button" onClick={() => setNomeNovo(nomeAtual)} disabled={criandoAno || !!criandoEmpresa}
                        className="w-full mt-1 text-[11px] text-gray-300 underline hover:text-white disabled:opacity-60 text-left">
                        Mudar o nome desta empresa
                    </button>
                )}
                {empresasDoLogin.length > 1 && nomeNovo !== null && (
                    <form onSubmit={guardarONome} className="w-full mt-2 p-3 rounded-md bg-white/10 border border-white/10 text-left">
                        <label htmlFor="nome-desta-empresa" className="block text-[11px] text-gray-200">Nome desta empresa</label>
                        <input id="nome-desta-empresa" type="text" value={nomeNovo} onChange={e => setNomeNovo(e.target.value)} autoFocus maxLength={120}
                            className="w-full mt-1 px-2 py-2 text-sm rounded-md bg-white text-gray-900 border border-white/10 focus:outline-none focus:ring-2 focus:ring-brand-orange" />
                        <p className="text-[11px] leading-snug text-gray-300 mt-1">Muda só o nome. Os números da empresa ficam como estão.</p>
                        <div className="flex gap-2 mt-2">
                            <button type="submit" disabled={!podeGuardarONome} aria-label="Guardar o nome"
                                className="flex-1 px-3 py-2 text-xs font-semibold rounded-md bg-brand-orange text-white hover:bg-orange-600 disabled:opacity-60 disabled:cursor-not-allowed">Guardar</button>
                            <button type="button" onClick={() => setNomeNovo(null)}
                                className="flex-1 px-3 py-2 text-xs font-semibold rounded-md border border-white/20 text-gray-200 hover:bg-white/10">Cancelar</button>
                        </div>
                    </form>
                )}
                {podeCriarEmpresa && !confirmandoEmpresa && (
                    <button
                        type="button"
                        onClick={() => { setFalhouAoCriarEmpresa(false); setConfirmandoEmpresa(true); }}
                        disabled={criandoAno || !!criandoEmpresa}
                        className="w-full mt-2 px-3 py-2 text-xs font-semibold rounded-md border border-white/20 text-gray-200 hover:bg-white/10 disabled:opacity-60 disabled:cursor-wait"
                    >
                        {criandoEmpresa ? 'Criando...' : 'Adicionar empresa'}
                    </button>
                )}
                {podeCriarEmpresa && confirmandoEmpresa && (
                    <div role="group" aria-label="Adicionar empresa" className="w-full mt-2 p-3 rounded-md bg-white/10 border border-white/10 text-left">
                        <p className="text-[11px] leading-snug text-gray-200">
                            Abre uma empresa nova, em branco, neste mesmo login. A empresa de agora fica guardada e você volta a ela por aqui. Só a chave e a escolha de IA são copiadas.
                        </p>
                        <div className="flex gap-2 mt-2">
                            <button type="button" onClick={criarAEmpresa} disabled={!!criandoEmpresa}
                                className="flex-1 px-3 py-2 text-xs font-semibold rounded-md bg-brand-orange text-white hover:bg-orange-600 disabled:opacity-60 disabled:cursor-wait">
                                {criandoEmpresa ? 'Criando...' : 'Criar empresa'}
                            </button>
                            <button type="button" onClick={() => setConfirmandoEmpresa(false)} disabled={!!criandoEmpresa}
                                className="px-3 py-2 text-xs font-semibold rounded-md border border-white/20 text-gray-200 hover:bg-white/10 disabled:opacity-60">
                                Cancelar
                            </button>
                        </div>
                    </div>
                )}
                {falhouAoCriarEmpresa && motivoDoErroAoSalvar && (
                    <p className="text-[11px] leading-snug text-red-300 mt-1.5 text-center">{motivoDoErroAoSalvar}</p>
                )}
            </div>
         )}
         {isCollapsed && (
            <div className="flex flex-col items-center gap-1">
                <img src="/logo-gi.png" alt="GI" className="h-8 w-auto object-contain" />
                <span className="text-xs font-bold text-white">{anoPlano}</span>
            </div>
         )}
      </div>

      {/* Navigation */}
      <nav aria-label="Menu do plano" className="flex-1 px-3 py-4 overflow-y-auto space-y-0.5 scrollbar-thin">
        <div className="px-3 pb-2">
            <p className="text-[11px] font-semibold text-gray-300">{trilha.feitas} de {trilha.total} etapas</p>
            <div
                role="progressbar" aria-label="Etapas feitas, no menu" aria-valuemin={0} aria-valuemax={trilha.total} aria-valuenow={trilha.feitas}
                className="mt-1 h-1.5 rounded-full bg-white/10 overflow-hidden"
            >
                <div className="h-full bg-brand-orange" style={{ width: `${(trilha.feitas / trilha.total) * 100}%` }} />
            </div>
        </div>
        <NavButton id="dashboard" label="Painel" icon={icons.dashboard} currentView={currentView} onClick={() => irPara('dashboard')} />
        <NavButton id="settings" label="Configurações" icon={icons.settings} currentView={currentView} onClick={() => irPara('settings')} estado={marca('settings')} />

        {souAdmin && (
          <NavButton id="administracao" label="Administração" icon={icons.people} currentView={currentView} onClick={() => irPara('administracao')} />
        )}

        <SectionTitle title="Diagnóstico" />
        {/* Uma porta só para as três importações; a do Diagnóstico abre por um cartão dentro dela. */}
        <NavButton id="importar-levantamento" label="Trazer meus dados" icon={icons.clipboard} currentView={currentView} onClick={() => irPara('importar-levantamento')} ativoTambemEm={['import-dpe']} />
        <NavButton id="data-collection" label={`Coleta de Dados ${anoBase}`} icon={icons.clipboard} currentView={currentView} onClick={() => irPara('data-collection')} estado={marca('data-collection')} />
        <NavButton id="taxes" label="Impostos" icon={icons.scale} currentView={currentView} onClick={() => irPara('taxes')} estado={marca('taxes')} />
        <NavButton id="strategic-analysis" label="Análise Estratégica" icon={icons.search} currentView={currentView} onClick={() => irPara('strategic-analysis')} estado={marca('strategic-analysis')} />
        
        <SectionTitle title={`Planejamento ${anoPlano}`} />
        <NavButton id="goal-setting" label="Metas e Objetivos" icon={icons.trending} currentView={currentView} onClick={() => irPara('goal-setting')} estado={marca('goal-setting')} />
        <NavButton id="calendario-economia" label="Calendário e economia" icon={icons.calendar} currentView={currentView} onClick={() => irPara('calendario-economia')} />
        <NavButton id="okrs-kpis" label="OKRs e KPIs" icon={icons.target} currentView={currentView} onClick={() => irPara('okrs-kpis')} estado={marca('okrs-kpis')} />
        <NavButton id="commercial-planning" label="Comercial e RH" icon={icons.people} currentView={currentView} onClick={() => irPara('commercial-planning')} estado={marca('commercial-planning')} />
        <NavButton id="fechar-a-meta" label="Fechar a meta" icon={icons.target} currentView={currentView} onClick={() => irPara('fechar-a-meta')} estado={marca('fechar-a-meta')} />
        <NavButton id="marketing-funnel" label="Funil de Marketing" icon={icons.funnel} currentView={currentView} onClick={() => irPara('marketing-funnel')} />
        <NavButton id="action-plan" label="Plano de Ação" icon={icons.checklist} currentView={currentView} onClick={() => irPara('action-plan')} />
        <NavButton id="scenario-planning" label="Orçamento e Cenários" icon={icons.grid} currentView={currentView} onClick={() => irPara('scenario-planning')} estado={marca('scenario-planning')} />
        <NavButton id="financial-planning" label="Planejamento Financeiro" icon={icons.chart} currentView={currentView} onClick={() => irPara('financial-planning')} />
        <NavButton id="plan-summary" label="Resumo do Plano" icon={icons.info} currentView={currentView} onClick={() => irPara('plan-summary')} />

        <SectionTitle title="Execução" />
        {/* Em ordem: o lugar de digitar primeiro. Os ids não mudam: trilha e atalhos dependem deles. Rótulos em PassosDaExecucao. */}
        {PASSOS_DA_EXECUCAO.map(p => (
          <NavButton key={p.view} id={p.view} label={`${p.numero}. ${p.rotulo}`} icon={icons[ICONE_DO_PASSO[p.view]]} currentView={currentView} onClick={() => irPara(p.view)} />
        ))}

        <SectionTitle title="Gestão Financeira" />
        <NavButton id="liquidity-dashboard" label="Caixa e Liquidez" icon={icons.droplet} currentView={currentView} onClick={() => irPara('liquidity-dashboard')} />
        <NavButton id="financial-ratios" label="KPIs Financeiros" icon={icons.pie} currentView={currentView} onClick={() => irPara('financial-ratios')} />
        <NavButton id="sensitivity-analysis" label="Matriz de Sensibilidade" icon={icons.matrix} currentView={currentView} onClick={() => irPara('sensitivity-analysis')} />

        <SectionTitle title="Ferramentas" />
        <NavButton id="report-generator" label="Relatórios" icon={icons.printer} currentView={currentView} onClick={() => irPara('report-generator')} />
        <NavButton id="pricing-calculator" label="Precificação Estratégica" icon={icons.calculator} currentView={currentView} onClick={() => irPara('pricing-calculator')} />
        <NavButton id="help-guide" label="Guia de Uso" icon={icons.helpGuide} currentView={currentView} onClick={() => irPara('help-guide')} />
      </nav>

      {/* Footer */}
      <div className="px-3 py-3 border-t border-white/10 mt-auto flex-shrink-0 space-y-2">
            {/* Save Status */}
            <div className="flex items-center justify-between bg-white/5 p-2.5 rounded-lg">
                <div className="flex items-center gap-2">
                    {saveStatus === 'saving' && <span className="w-2 h-2 rounded-full bg-yellow-400 animate-pulse"></span>}
                    {saveStatus === 'saved' && <span className="w-2 h-2 rounded-full bg-green-400"></span>}
                    {saveStatus === 'unsaved' && <span className="w-2 h-2 rounded-full bg-red-400"></span>}
                    {saveStatus === 'error' && <span className="w-2 h-2 rounded-full bg-red-600"></span>}
                    <span
                      className="text-xs text-gray-400"
                      title={saveStatus === 'error' ? motivoDoErroAoSalvar : undefined}
                    >
                        {saveStatus === 'saving' ? 'Salvando...' : saveStatus === 'saved' ? 'Salvo' : saveStatus === 'unsaved' ? 'Alterado' : saveStatus === 'error' ? 'Não salvou' : ''}
                    </span>
                </div>
                {saveStatus === 'error' && motivoDoErroAoSalvar && !isCollapsed && (
                    <p className="text-[11px] leading-snug text-red-300 mt-1.5">{motivoDoErroAoSalvar}</p>
                )}
                <button 
                    onClick={() => saveDataNow()}
                    disabled={saveStatus === 'saving'}
                    className={clsx(
                        "px-3 py-1 text-xs font-semibold rounded-md transition-all",
                        saveStatus === 'unsaved' 
                            ? 'bg-brand-orange text-white hover:bg-orange-600' 
                            : 'bg-white/10 text-gray-400 hover:bg-white/15'
                    )}
                >
                    Salvar
                </button>
            </div>

            {/* User Info */}
            <div className="flex items-center gap-3 p-2">
                <div className="w-9 h-9 rounded-full bg-brand-orange/20 flex items-center justify-center flex-shrink-0">
                    <span className="text-brand-orange font-bold text-sm">
                        {user?.name?.charAt(0)?.toUpperCase() || user?.email?.charAt(0)?.toUpperCase() || '?'}
                    </span>
                </div>
                <div className="flex-1 min-w-0">
                    <div className="font-semibold text-white text-sm truncate">{user?.name || 'Usuário'}</div>
                    <div className="text-[11px] text-gray-500 truncate">{user?.email}</div>
                </div>
                <button 
                    onClick={handleLogout}
                    disabled={isLoggingOut}
                    className="p-1.5 rounded-md text-gray-500 hover:text-white hover:bg-white/10 transition-colors"
                    title="Sair"
                >
                    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                    </svg>
                </button>
            </div>
      </div>
    </div>
    </>
  );
};

export default Sidebar;
