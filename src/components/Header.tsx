import { configuredAdminEmail } from '../lib/firebase';
import React from 'react';
import { 
  Calculator, 
  Users, 
  Store, 
  FolderArchive, 
  Settings, 
  Sparkles, 
  PlusCircle, 
  LogOut, 
  User as UserIcon, 
  Crown, 
  Clock, 
  AlertTriangle, 
  ShieldCheck, 
  Lock, 
  Zap, 
  Cloud, 
  CheckCircle2, 
  TrendingUp,
  Package
} from 'lucide-react';
import { CostBreakdownResult, UserAccount } from '../types';
import { formatCurrency } from '../utils/calculations';

interface HeaderProps {
  activeTab: 'calculator' | 'mercadolivre-optimizations' | 'inventory' | 'competitors' | 'market-analysis' | 'marketplaces' | 'saved' | 'settings' | 'profile' | 'admin' | 'integrations';
  setActiveTab: (tab: 'calculator' | 'mercadolivre-optimizations' | 'inventory' | 'competitors' | 'market-analysis' | 'marketplaces' | 'saved' | 'settings' | 'profile' | 'admin' | 'integrations') => void;
  results: CostBreakdownResult;
  savedCount: number;
  competitorsCount: number;
  inventoryCount?: number;
  lowStockCount?: number;
  onOpenClientQuote?: () => void;
  onSaveCurrentQuote: () => void;
  currentUser?: UserAccount | null;
  onLogout?: () => void;
  onOpenSubscription?: (featureName?: string) => void;
  onOpenAdmin?: () => void;
  hasActivePlan?: boolean;
  onOpenRestrictedFeature?: (featureName: string) => void;
  cloudSyncStatus?: 'synced' | 'saving' | 'offline';
  theme?: 'dark';
  onToggleTheme?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  setActiveTab,
  results,
  savedCount,
  competitorsCount,
  inventoryCount = 0,
  lowStockCount = 0,
  onOpenClientQuote,
  onSaveCurrentQuote,
  currentUser,
  onLogout,
  onOpenSubscription,
  onOpenAdmin,
  hasActivePlan = false,
  onOpenRestrictedFeature,
  cloudSyncStatus = 'synced',
}) => {
  const isLight = false;
  const isAdmin = currentUser?.role === 'admin' || currentUser?.email === configuredAdminEmail;
  const avatarImage = currentUser?.avatarUrl?.startsWith('data:') || currentUser?.avatarUrl?.startsWith('http') || currentUser?.avatarUrl?.startsWith('/')
    ? currentUser.avatarUrl
    : (isAdmin ? '/logo.svg' : null);

  // Subscription status calculations
  const getSubscriptionBadge = () => {
    if (!currentUser) return null;
    
    if (hasActivePlan) {
      return (
        <button
          onClick={() => onOpenSubscription?.('Gerenciamento de Assinatura')}
          className="flex items-center gap-1.5 px-2.5 py-1 bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 rounded-lg text-[11px] font-bold transition shadow-sm"
          title="Assinatura Pro Ativa - Clique para gerenciar plano"
        >
          <Crown className="w-3.5 h-3.5 text-amber-400" />
          <span>PRO {currentUser.subscriptionPlan === 'annual' ? 'Anual' : 'Mensal'}</span>
        </button>
      );
    }

    return (
      <button
        onClick={() => {
          if (onOpenRestrictedFeature) {
            onOpenRestrictedFeature('Gerenciamento de Assinatura');
          } else {
            onOpenSubscription?.('Gerenciamento de Assinatura');
          }
        }}
        className="flex items-center gap-1.5 px-2.5 py-1 bg-gradient-to-r from-amber-500/20 to-orange-500/20 hover:from-amber-500/30 hover:to-orange-500/30 border border-amber-500/40 text-amber-300 rounded-lg text-[11px] font-black transition shadow-sm"
        title="Clique para assinar o Plano Mensal ou Anual"
      >
        <Sparkles className="w-3.5 h-3.5 text-amber-400" />
        <span>Ativar Plano PRO</span>
      </button>
    );
  };
  return (
    <header className="sticky top-0 z-40 bg-black/90 backdrop-blur-2xl border-b border-white/10 text-white shadow-2xl shadow-black/80">
      <div className="max-w-[1560px] mx-auto px-3 sm:px-5 lg:px-6">
        <div className="flex flex-col md:flex-row items-center justify-between py-3 gap-3">
          {/* Brand Logo & Name */}
          <div className="flex items-center gap-3 w-full md:w-auto justify-between md:justify-start">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-indigo-500 via-indigo-600 to-purple-500 flex items-center justify-center shadow-md shadow-indigo-500/20 text-white border border-white/20">
                <svg className="w-6 h-6 fill-current" viewBox="0 0 24 24">
                  <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-extrabold text-xl tracking-tight text-white">
                    Imprime<span className="text-indigo-400">Custo</span> <span className="text-xs font-semibold px-2 py-0.5 rounded-full border bg-indigo-500/20 text-indigo-300 border-indigo-500/30">3D</span>
                  </span>
                </div>
                <p className="text-xs text-zinc-400">Custos, Precificação & Análise de Concorrentes</p>
              </div>
            </div>

            {/* Quick Mobile Action */}
            <div className="flex md:hidden items-center gap-1.5">
              {getSubscriptionBadge()}
              {onOpenAdmin && (
                <button
                  onClick={onOpenAdmin}
                  title="Painel Administrativo"
                  className="p-2 bg-purple-500/20 hover:bg-purple-500/30 text-purple-200 rounded-xl text-xs font-bold border border-purple-500/40 transition"
                >
                  <ShieldCheck className="w-4 h-4 text-amber-300" />
                </button>
              )}
              {currentUser && (
                <button
                  onClick={() => setActiveTab('profile')}
                  title="Meu Perfil & Senha"
                  className={`p-1.5 rounded-xl text-xs font-medium border transition overflow-hidden ${
                    activeTab === 'profile'
                      ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40'
                      : isLight 
                        ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                        : 'bg-white/5 hover:bg-white/10 text-slate-300 border-white/10'
                  }`}
                >
                  {avatarImage ? (
                    <img 
                      src={avatarImage} 
                      alt={currentUser.name} 
                      className="w-5 h-5 rounded-md object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <UserIcon className="w-4 h-4" />
                  )}
                </button>
              )}
              <button
                onClick={() => {
                  if (!hasActivePlan) {
                    onOpenRestrictedFeature?.('Orçamentos Salvos');
                  } else {
                    onSaveCurrentQuote();
                  }
                }}
                title={!hasActivePlan ? 'Salvar orçamentos requer Plano Ativo' : 'Salvar Orçamento Atual'}
                className={`p-2 rounded-xl text-xs font-medium border transition relative ${
                  isLight
                    ? 'bg-slate-100 hover:bg-slate-200 text-indigo-600 border-slate-200'
                    : 'bg-white/5 hover:bg-white/10 text-indigo-300 border-white/10 backdrop-blur-md'
                }`}
              >
                <PlusCircle className="w-4 h-4" />
                {!hasActivePlan && (
                  <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-amber-400 rounded-full border border-white" />
                )}
              </button>
              {onLogout && (
                <button
                  onClick={onLogout}
                  title="Sair da Conta"
                  className="p-2 bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 rounded-xl text-xs font-medium border border-rose-500/20 transition"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Quick Metrics Bar */}
          <div className={`hidden lg:flex items-center gap-4 py-2 px-4 rounded-2xl border shadow-xs text-xs ${
            isLight
              ? 'bg-blue-50/85 border-blue-200 text-slate-800'
              : 'bg-white/[0.04] backdrop-blur-xl border-white/10 shadow-lg text-slate-200'
          }`}>
            <div className="flex flex-col">
              <span className={`${isLight ? 'text-slate-500' : 'text-slate-400'} text-[10px] uppercase font-semibold tracking-wider`}>Custo de Produção</span>
              <span className={`font-bold ${isLight ? 'text-slate-900' : 'text-slate-200'}`}>{formatCurrency(results.totalUnitCost)}</span>
            </div>
            <div className={`h-6 w-px ${isLight ? 'bg-blue-200' : 'bg-white/10'}`} />
            <div className="flex flex-col">
              <span className={`${isLight ? 'text-slate-500' : 'text-slate-400'} text-[10px] uppercase font-semibold tracking-wider`}>Sugerido (Pix)</span>
              {!hasActivePlan ? (
                <button
                  type="button"
                  onClick={() => onOpenRestrictedFeature?.('Preços Recomendados por Canal')}
                  className="font-bold text-emerald-500 filter blur-[3px] select-none hover:opacity-80 transition cursor-pointer text-left"
                  title="Bloqueado no teste - Desbloquear com PRO"
                >
                  R$ 99,99
                </button>
              ) : (
                <span className="font-bold text-emerald-600">{formatCurrency(results.suggestedDirectPixPrice)}</span>
              )}
            </div>
            <div className={`h-6 w-px ${isLight ? 'bg-blue-200' : 'bg-white/10'}`} />
            <div className="flex flex-col">
              <span className={`${isLight ? 'text-slate-500' : 'text-slate-400'} text-[10px] uppercase font-semibold tracking-wider`}>Sugerido (Shopee)</span>
              {!hasActivePlan ? (
                <button
                  type="button"
                  onClick={() => onOpenRestrictedFeature?.('Preços Recomendados por Canal')}
                  className="font-bold text-orange-500 filter blur-[3px] select-none hover:opacity-80 transition cursor-pointer text-left"
                  title="Bloqueado no teste - Desbloquear com PRO"
                >
                  R$ 99,99
                </button>
              ) : (
                <span className="font-bold text-orange-600">{formatCurrency(results.suggestedShopeePrice)}</span>
              )}
            </div>
            <div className={`h-6 w-px ${isLight ? 'bg-blue-200' : 'bg-white/10'}`} />
            <div className="flex flex-col">
              <span className={`${isLight ? 'text-slate-500' : 'text-slate-400'} text-[10px] uppercase font-semibold tracking-wider`}>Sugerido (M. Livre)</span>
              {!hasActivePlan ? (
                <button
                  type="button"
                  onClick={() => onOpenRestrictedFeature?.('Preços Recomendados por Canal')}
                  className="font-bold text-amber-500 filter blur-[3px] select-none hover:opacity-80 transition cursor-pointer text-left"
                  title="Bloqueado no teste - Desbloquear com PRO"
                >
                  R$ 99,99
                </button>
              ) : (
                <span className="font-bold text-amber-600">{formatCurrency(results.suggestedMercadoLivrePrice)}</span>
              )}
            </div>
          </div>

          {/* Action Buttons & User Area */}
          <div className="hidden md:flex items-center gap-2.5">
            <button
              onClick={() => {
                if (!hasActivePlan) {
                  onOpenRestrictedFeature?.('Orçamentos Salvos');
                } else {
                  onSaveCurrentQuote();
                }
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-all shadow-xs ${
                isLight
                  ? 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border-indigo-200'
                  : 'bg-white/[0.05] hover:bg-white/[0.1] text-slate-200 hover:text-white border-white/10 backdrop-blur-md'
              }`}
              title={!hasActivePlan ? 'Salvar orçamentos requer Plano Ativo' : 'Salvar Orçamento Atual'}
            >
              <PlusCircle className="w-3.5 h-3.5 text-indigo-500" />
              <span>Salvar Peça</span>
              {!hasActivePlan && (
                <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold border flex items-center gap-0.5 ${
                  isLight 
                    ? 'bg-amber-100 text-amber-800 border-amber-300' 
                    : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                }`}>
                  <Lock className="w-2.5 h-2.5" /> PRO
                </span>
              )}
            </button>

            {/* User Profile Badge, Subscription & Logout */}
            {currentUser && (
              <div className={`flex items-center gap-2 pl-2 border-l ${isLight ? 'border-slate-200' : 'border-white/10'}`}>
                {getSubscriptionBadge()}

                {onOpenAdmin && (
                  <button
                    onClick={() => {
                      setActiveTab('admin');
                      onOpenAdmin();
                    }}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition shadow-xs ${
                      activeTab === 'admin'
                        ? 'bg-purple-600 text-white border border-purple-400 ring-1 ring-purple-400'
                        : isLight
                          ? 'bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200'
                          : 'bg-gradient-to-r from-purple-600/30 to-indigo-600/30 hover:from-purple-600/50 hover:to-indigo-600/50 border border-purple-500/40 text-purple-200'
                    }`}
                    title="Abrir Painel Administrativo de Usuários e Pagamentos"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-amber-500" />
                    <span>Painel Admin</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setActiveTab('profile')}
                  className={`flex items-center gap-2 py-1.5 px-3 rounded-xl border text-xs text-left transition-all ${
                    activeTab === 'profile'
                      ? isLight
                        ? 'bg-indigo-50 border-indigo-300 text-indigo-900 ring-1 ring-indigo-200 shadow-xs'
                        : 'bg-indigo-500/20 border-indigo-500/50 text-white ring-1 ring-indigo-500/30 shadow-sm'
                      : isLight
                        ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                        : 'bg-white/[0.04] hover:bg-white/[0.08] border-white/10 hover:border-indigo-500/30 text-slate-200'
                  }`}
                  title="Minha Conta: Alterar Dados Pessoais, Foto & Senha"
                >
                  <div className={`w-7 h-7 rounded-lg font-bold flex items-center justify-center text-xs border overflow-hidden shrink-0 ${
                    isLight 
                      ? 'bg-indigo-100 text-indigo-700 border-indigo-200' 
                      : 'bg-indigo-500/30 text-indigo-300 border-indigo-500/40'
                  }`}>
                    {avatarImage ? (
                      <img 
                        src={avatarImage} 
                        alt={currentUser.name} 
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      currentUser.name.charAt(0).toUpperCase()
                    )}
                  </div>
                  <div className="flex flex-col text-left">
                    <span className={`font-semibold max-w-[100px] truncate leading-tight flex items-center gap-1 ${
                      isLight ? 'text-slate-800' : 'text-slate-200'
                    }`}>
                      {currentUser.name.split(' ')[0]}
                      {isAdmin && <span className="text-[9px] text-amber-600 font-bold">Admin</span>}
                    </span>
                    <span className={`text-[10px] max-w-[100px] truncate ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                      {currentUser.businessName || 'Oficina 3D'}
                    </span>
                  </div>
                </button>

                {onLogout && (
                  <button
                    onClick={onLogout}
                    title="Sair da Conta"
                    className={`p-2 rounded-xl border transition-all ${
                      isLight
                        ? 'bg-slate-50 hover:bg-rose-50 text-slate-500 hover:text-rose-600 border-slate-200 hover:border-rose-200'
                        : 'bg-white/[0.04] hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 border-white/10 hover:border-rose-500/30'
                    }`}
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav className={`flex flex-wrap items-center gap-1.5 py-2.5 border-t text-xs font-medium ${
          isLight ? 'border-slate-200' : 'border-white/10'
        }`}>
          <button
            onClick={() => setActiveTab('calculator')}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl whitespace-nowrap transition-all ${
              activeTab === 'calculator'
                ? isLight
                  ? 'bg-indigo-50 text-indigo-700 font-bold border border-indigo-200 shadow-xs'
                  : 'bg-indigo-500/20 text-indigo-300 font-semibold border border-indigo-500/40 shadow-sm shadow-indigo-500/10'
                : isLight
                  ? 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-transparent'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-white/5 border border-transparent'
            }`}
          >
            <Calculator className="w-4 h-4" />
            <span>Calculadora de Custos</span>
          </button>

          {/* Otimizador & Integração Mercado Livre (Ao lado da Calculadora) */}
          <button
            onClick={() => {
              if (!hasActivePlan) {
                onOpenRestrictedFeature?.('Otimização Mercado Livre');
              } else {
                setActiveTab('mercadolivre-optimizations');
              }
            }}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl whitespace-nowrap transition-all ${
              activeTab === 'mercadolivre-optimizations'
                ? isLight
                  ? 'bg-amber-50 text-amber-800 font-bold border border-amber-300 shadow-xs ring-1 ring-amber-200'
                  : 'bg-amber-500/20 text-amber-300 font-bold border border-amber-500/50 shadow-sm shadow-amber-500/15 ring-1 ring-amber-500/30'
                : isLight
                  ? 'text-slate-600 hover:text-amber-700 hover:bg-amber-50/70 border border-transparent'
                  : 'text-slate-400 hover:text-amber-300 hover:bg-amber-500/10 border border-transparent'
            }`}
            title="Otimização Automática de Anúncios e Painel Oficial do Mercado Livre"
          >
            <Store className="w-4 h-4 text-amber-500" />
            <span>Otimizador Mercado Livre</span>
            {!hasActivePlan ? (
              <span className={`px-1.5 py-0.5 rounded text-[10px] font-black border flex items-center gap-0.5 ${
                isLight ? 'bg-amber-100 text-amber-800 border-amber-300' : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
              }`}>
                <Lock className="w-2.5 h-2.5" /> PRO
              </span>
            ) : (
              <span className={`px-1.5 py-0.5 rounded text-[10px] font-black border flex items-center gap-1 ${
                isLight ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
              }`}>
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                OFICIAL
              </span>
            )}
          </button>

          {/* ERP & Estoque de Produtos do Mercado Livre */}
          <button
            onClick={() => setActiveTab('inventory')}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl whitespace-nowrap transition-all ${
              activeTab === 'inventory'
                ? isLight
                  ? 'bg-indigo-50 text-indigo-700 font-bold border border-indigo-200 shadow-xs ring-1 ring-indigo-200'
                  : 'bg-indigo-500/20 text-indigo-300 font-bold border border-indigo-500/40 shadow-sm shadow-indigo-500/10 ring-1 ring-indigo-500/30'
                : isLight
                  ? 'text-slate-600 hover:text-indigo-700 hover:bg-indigo-50/70 border border-transparent'
                  : 'text-slate-400 hover:text-indigo-300 hover:bg-indigo-500/10 border border-transparent'
            }`}
            title="ERP & Dashboard de Estoque de Produtos Prontos do Mercado Livre"
          >
            <Package className="w-4 h-4 text-indigo-500" />
            <span>Estoque & ERP (ML)</span>
            {lowStockCount > 0 ? (
              <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-black border flex items-center gap-0.5 ${
                isLight ? 'bg-amber-100 text-amber-800 border-amber-300 animate-pulse' : 'bg-amber-500/20 text-amber-300 border-amber-500/30 animate-pulse'
              }`} title={`${lowStockCount} produtos com estoque baixo ou esgotado`}>
                <AlertTriangle className="w-2.5 h-2.5 text-amber-500" /> {lowStockCount}
              </span>
            ) : inventoryCount > 0 ? (
              <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold border ${
                isLight ? 'bg-slate-100 text-slate-700 border-slate-200' : 'bg-white/10 text-slate-300 border-white/10'
              }`}>
                {inventoryCount}
              </span>
            ) : null}
          </button>

          <button
            onClick={() => setActiveTab('market-analysis')}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl whitespace-nowrap transition-all ${
              activeTab === 'market-analysis'
                ? isLight
                  ? 'bg-emerald-50 text-emerald-800 font-bold border border-emerald-300 shadow-xs ring-1 ring-emerald-200'
                  : 'bg-emerald-500/20 text-emerald-300 font-bold border border-emerald-500/40 shadow-sm shadow-emerald-500/10 ring-1 ring-emerald-500/30'
                : isLight
                  ? 'text-slate-600 hover:text-emerald-700 hover:bg-emerald-50/70 border border-transparent'
                  : 'text-slate-400 hover:text-emerald-300 hover:bg-emerald-500/10 border border-transparent'
            }`}
            title="Análise de Mercado no Mercado Livre & Busca de STLs no MakerWorld"
          >
            <TrendingUp className="w-4 h-4 text-emerald-500" />
            <span>Análise de Mercado</span>
            <span className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold border flex items-center gap-0.5 ${
              isLight ? 'bg-emerald-100 text-emerald-800 border-emerald-300' : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
            }`}>
              <Sparkles className="w-2.5 h-2.5 text-emerald-500" /> Oportunidades & STLs
            </span>
          </button>

          <button
            onClick={() => {
              if (!hasActivePlan) {
                onOpenRestrictedFeature?.('Análise de Concorrentes');
              } else {
                setActiveTab('competitors');
              }
            }}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl whitespace-nowrap transition-all ${
              activeTab === 'competitors'
                ? isLight
                  ? 'bg-indigo-50 text-indigo-700 font-bold border border-indigo-200 shadow-xs'
                  : 'bg-indigo-500/20 text-indigo-300 font-semibold border border-indigo-500/40 shadow-sm shadow-indigo-500/10'
                : isLight
                  ? 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-transparent'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-white/5 border border-transparent'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Análise de Concorrentes</span>
            {!hasActivePlan ? (
              <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border flex items-center gap-0.5 ${
                isLight ? 'bg-amber-100 text-amber-800 border-amber-300' : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
              }`}>
                <Lock className="w-2.5 h-2.5" /> PRO
              </span>
            ) : (
              <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold border ${
                isLight ? 'bg-slate-100 text-slate-700 border-slate-200' : 'bg-white/10 text-slate-300 border-white/10'
              }`}>
                {competitorsCount}
              </span>
            )}
          </button>

          <button
            onClick={() => {
              if (!hasActivePlan) {
                onOpenRestrictedFeature?.('Marketplaces e Taxas');
              } else {
                setActiveTab('marketplaces');
              }
            }}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl whitespace-nowrap transition-all ${
              activeTab === 'marketplaces'
                ? isLight
                  ? 'bg-indigo-50 text-indigo-700 font-bold border border-indigo-200 shadow-xs'
                  : 'bg-indigo-500/20 text-indigo-300 font-semibold border border-indigo-500/40 shadow-sm shadow-indigo-500/10'
                : isLight
                  ? 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-transparent'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-white/5 border border-transparent'
            }`}
          >
            <Store className="w-4 h-4" />
            <span>Marketplaces & Taxas</span>
            {!hasActivePlan && (
              <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border flex items-center gap-0.5 ${
                isLight ? 'bg-amber-100 text-amber-800 border-amber-300' : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
              }`}>
                <Lock className="w-2.5 h-2.5" /> PRO
              </span>
            )}
          </button>

          <button
            onClick={() => {
              if (!hasActivePlan) {
                onOpenRestrictedFeature?.('Orçamentos Salvos');
              } else {
                setActiveTab('saved');
              }
            }}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl whitespace-nowrap transition-all ${
              activeTab === 'saved'
                ? isLight
                  ? 'bg-indigo-50 text-indigo-700 font-bold border border-indigo-200 shadow-xs'
                  : 'bg-indigo-500/20 text-indigo-300 font-semibold border border-indigo-500/40 shadow-sm shadow-indigo-500/10'
                : isLight
                  ? 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-transparent'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-white/5 border border-transparent'
            }`}
          >
            <FolderArchive className="w-4 h-4" />
            <span>Orçamentos Salvos</span>
            {!hasActivePlan ? (
              <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border flex items-center gap-0.5 ${
                isLight ? 'bg-amber-100 text-amber-800 border-amber-300' : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
              }`}>
                <Lock className="w-2.5 h-2.5" /> PRO
              </span>
            ) : (
              <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold border ${
                isLight ? 'bg-slate-100 text-slate-700 border-slate-200' : 'bg-white/10 text-slate-300 border-white/10'
              }`}>
                {savedCount}
              </span>
            )}
          </button>

          <button
            onClick={() => {
              if (!hasActivePlan) {
                onOpenRestrictedFeature?.('Configuração de Impressoras e Filamentos');
              } else {
                setActiveTab('settings');
              }
            }}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl whitespace-nowrap transition-all ${
              activeTab === 'settings'
                ? isLight
                  ? 'bg-indigo-50 text-indigo-700 font-bold border border-indigo-200 shadow-xs'
                  : 'bg-indigo-500/20 text-indigo-300 font-semibold border border-indigo-500/40 shadow-sm shadow-indigo-500/10'
                : isLight
                  ? 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-transparent'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-white/5 border border-transparent'
            }`}
          >
            <Settings className="w-4 h-4" />
            <span>Impressoras & Filamentos</span>
            {!hasActivePlan && (
              <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border flex items-center gap-0.5 ${
                isLight ? 'bg-amber-100 text-amber-800 border-amber-300' : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
              }`}>
                <Lock className="w-2.5 h-2.5" /> PRO
              </span>
            )}
          </button>

          {/* Integrations Tab (Exclusivo para Admin Master) */}
          {(currentUser?.role === 'admin' || currentUser?.email === configuredAdminEmail) && (
            <button
              onClick={() => setActiveTab('integrations')}
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl whitespace-nowrap transition-all ${
                activeTab === 'integrations'
                  ? isLight
                    ? 'bg-amber-50 text-amber-800 font-bold border border-amber-300 shadow-xs ring-1 ring-amber-200'
                    : 'bg-yellow-500/20 text-yellow-300 font-semibold border border-yellow-500/40 shadow-sm shadow-yellow-500/10'
                  : isLight
                    ? 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-transparent'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-white/5 border border-transparent'
              }`}
            >
              <Zap className="w-4 h-4 text-amber-500" />
              <span>Integrações</span>
            </button>
          )}

          {currentUser && (
            <button
              onClick={() => setActiveTab('profile')}
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl whitespace-nowrap transition-all ${
                activeTab === 'profile'
                  ? isLight
                    ? 'bg-indigo-50 text-indigo-700 font-bold border border-indigo-200 shadow-xs'
                    : 'bg-indigo-500/20 text-indigo-300 font-semibold border border-indigo-500/40 shadow-sm shadow-indigo-500/10'
                  : isLight
                    ? 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-transparent'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-white/5 border border-transparent'
              }`}
            >
              {avatarImage ? (
                <img 
                  src={avatarImage} 
                  alt={currentUser.name} 
                  className="w-4 h-4 rounded-md object-cover"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <UserIcon className="w-4 h-4" />
              )}
              <span>Meu Perfil</span>
            </button>
          )}

          {/* Gerenciamento de Assinatura Tab for Active Subscribers */}
          {currentUser && hasActivePlan && (
            <button
              onClick={() => onOpenSubscription?.('Gerenciamento de Assinatura')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl whitespace-nowrap text-xs font-bold transition shadow-xs ${
                isLight
                  ? 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-200'
                  : 'text-emerald-300 hover:text-white hover:bg-emerald-500/15 border border-emerald-500/30'
              }`}
              title="Acessar Painel de Gerenciamento da sua Assinatura Pro"
            >
              <Crown className="w-3.5 h-3.5 text-amber-500" />
              <span>Gerenciar Assinatura</span>
            </button>
          )}

          {/* Admin Panel Tab (Visible to Admin Users) */}
          {(currentUser?.role === 'admin' || currentUser?.email === configuredAdminEmail) && (
            <button
              onClick={() => {
                setActiveTab('admin');
                onOpenAdmin?.();
              }}
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl whitespace-nowrap transition-all ${
                activeTab === 'admin'
                  ? 'bg-purple-600 text-white font-bold border border-purple-400 shadow-xs'
                  : isLight
                    ? 'text-purple-700 hover:bg-purple-50 border border-purple-200'
                    : 'text-purple-300 hover:text-white hover:bg-purple-500/10 border border-purple-500/20'
              }`}
            >
              <ShieldCheck className="w-4 h-4 text-amber-400" />
              <span>Painel Admin</span>
              <span className={`px-1.5 py-0.2 text-[10px] font-black rounded-full border ${
                isLight ? 'bg-amber-100 text-amber-800 border-amber-300' : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
              }`}>
                ADMIN
              </span>
            </button>
          )}
        </nav>
      </div>
    </header>
  );
};
