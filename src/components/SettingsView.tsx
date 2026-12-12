import { apiFetch } from '../lib/apiFetch';
import React, { useState, useEffect } from 'react';
import {
  Printer as PrinterIcon,
  Layers,
  Plus,
  Trash2,
  Zap,
  ShieldCheck,
  RotateCcw,
  Crown,
  Sparkles,
  AlertTriangle,
  Lock,
  KeyRound,
  ChevronRight,
  Cpu,
  RefreshCw,
} from 'lucide-react';
import { Printer, Filament, FilamentType, FilamentCategory, UserAccount } from '../types';
import { DEFAULT_PRINTERS, DEFAULT_FILAMENTS } from '../data/defaults';
import { formatCurrency } from '../utils/calculations';
import { isFreeFilament } from './CostCalculator';

interface AiModelEntry {
  id: string;
  displayName: string;
  description: string;
  source: 'provider_api' | 'verified_catalog';
  isNeon: boolean;
}

interface ServiceConfigDiagnosticItem {
  id: 'gemini' | 'mercadopago' | 'mercadolivre' | 'encryption';
  label: string;
  status: 'confirmed' | 'configured' | 'pending' | 'warning';
  configured: boolean;
  summary: string;
  requiredEnvVars: string[];
}

interface AiModelsCatalogState {
  catalogSource: 'provider_api' | 'verified_catalog';
  connectionStatus?: 'confirmed_api' | 'unconfigured' | 'api_error';
  isReferenceOnly?: boolean;
  apiKeyConfigured: boolean;
  preferredCopyModel: string;
  neonAvailableInApi: boolean;
  selectedModelId: string | null;
  activeModelId: string;
  fallbackActive: boolean;
  fallbackReason?: string;
  diagnosticMessage?: string;
  models: AiModelEntry[];
  diagnostics?: ServiceConfigDiagnosticItem[];
}

interface SettingsViewProps {
  printers: Printer[];
  setPrinters: React.Dispatch<React.SetStateAction<Printer[]>>;
  filaments: Filament[];
  setFilaments: React.Dispatch<React.SetStateAction<Filament[]>>;
  currentUser?: UserAccount | null;
  onOpenSubscription?: () => void;
  onExpireTrial?: () => void;
  onExtendTrial?: () => void;
  onOpenAdmin?: () => void;
  onGoToProfile?: () => void;
  onGoToIntegrations?: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  printers,
  setPrinters,
  filaments,
  setFilaments,
  currentUser,
  onOpenSubscription,
  onExpireTrial,
  onExtendTrial,
  onOpenAdmin,
  onGoToProfile,
  onGoToIntegrations,
}) => {
  // New printer form
  const [newPrinterName, setNewPrinterName] = useState('');
  const [newPrinterWatts, setNewPrinterWatts] = useState('200');
  const [newPrinterPrice, setNewPrinterPrice] = useState('2000');
  const [newPrinterLifespan, setNewPrinterLifespan] = useState('4000');
  const [newPrinterMaintenance, setNewPrinterMaintenance] = useState('0.80');
  const [showAddPrinter, setShowAddPrinter] = useState(false);
  const [printerBrandFilter, setPrinterBrandFilter] = useState('Todas');
  const [printerSearch, setPrinterSearch] = useState('');

  // New filament form
  const [newFilName, setNewFilName] = useState('');
  const [newFilType, setNewFilType] = useState<FilamentType>('PLA');
  const [newFilCategory, setNewFilCategory] = useState<FilamentCategory>('Básicos');
  const [newFilWeight, setNewFilWeight] = useState('1000');
  const [newFilPrice, setNewFilPrice] = useState('95');
  const [showAddFilament, setShowAddFilament] = useState(false);
  const [filamentCatFilter, setFilamentCatFilter] = useState('Todas');
  const [filamentSearch, setFilamentSearch] = useState('');

  const [aiCatalog, setAiCatalog] = useState<AiModelsCatalogState | null>(null);
  const [aiCatalogLoading, setAiCatalogLoading] = useState(false);
  const [aiCatalogSaving, setAiCatalogSaving] = useState(false);
  const [aiCatalogError, setAiCatalogError] = useState<string | null>(null);

  const loadAiCatalog = async (forceRefresh = false) => {
    setAiCatalogLoading(true);
    setAiCatalogError(null);
    try {
      const res = await apiFetch(`/api/ai/models${forceRefresh ? '?refresh=1' : ''}`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Falha ao consultar modelos de IA.');
      }
      setAiCatalog(json);
    } catch (err: any) {
      setAiCatalogError(err?.message || 'Não foi possível carregar o catálogo de modelos.');
    } finally {
      setAiCatalogLoading(false);
    }
  };

  useEffect(() => {
    loadAiCatalog(false);
  }, []);

  const handleSelectAiModel = async (modelId: string) => {
    setAiCatalogSaving(true);
    setAiCatalogError(null);
    try {
      const res = await apiFetch('/api/ai/models/select', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ modelId: modelId === 'auto' ? null : modelId }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Falha ao selecionar modelo de IA.');
      }
      setAiCatalog(json);
    } catch (err: any) {
      setAiCatalogError(err?.message || 'Erro ao aplicar modelo selecionado.');
    } finally {
      setAiCatalogSaving(false);
    }
  };

  const isAdmin = currentUser?.role === 'admin';

  const hasActivePlan = currentUser?.role === 'admin' ||
    currentUser?.subscriptionStatus === 'active' ||
    (currentUser?.subscriptionStatus === 'trial' && new Date(currentUser?.trialEndsAt || 0) > new Date());

  const handleAddPrinter = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPrinterName.trim()) return;

    const newP: Printer = {
      id: `printer-${Date.now()}`,
      name: newPrinterName.trim(),
      powerWatts: parseInt(newPrinterWatts) || 200,
      purchasePriceR$: parseFloat(newPrinterPrice) || 2000,
      lifespanHours: parseInt(newPrinterLifespan) || 4000,
      maintenanceCostPerHourR$: parseFloat(newPrinterMaintenance) || 0.80,
    };

    setPrinters(prev => [...prev, newP]);
    setNewPrinterName('');
    setShowAddPrinter(false);
  };

  const handleAddFilament = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFilName.trim()) return;

    const newF: Filament = {
      id: `fil-${Date.now()}`,
      name: newFilName.trim(),
      type: newFilType,
      category: newFilCategory,
      spoolWeightG: parseInt(newFilWeight) || 1000,
      spoolPriceR$: parseFloat(newFilPrice) || 95,
      color: '#3b82f6',
    };

    setFilaments(prev => [...prev, newF]);
    setNewFilName('');
    setShowAddFilament(false);
  };

  const handleResetDefaults = () => {
    if (confirm('Deseja restaurar as impressoras e filamentos padrão de fábrica?')) {
      setPrinters(DEFAULT_PRINTERS);
      setFilaments(DEFAULT_FILAMENTS);
    }
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="bg-white/[0.04] backdrop-blur-xl rounded-3xl p-6 border border-white/10 shadow-2xl shadow-black/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
              Personalização
            </span>
          </div>
          <h2 className="text-2xl font-black text-white">
            Minhas Impressoras & Filamentos
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Cadastre suas máquinas e carretéis para que os cálculos reflitam com 100% de exatidão os custos da sua oficina.
          </p>
        </div>

        <button
          onClick={handleResetDefaults}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-300 hover:text-white bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl backdrop-blur-md transition"
        >
          <RotateCcw className="w-3.5 h-3.5 text-slate-400" />
          <span>Restaurar Padrões</span>
        </button>
      </div>

      {/* Subscription Status Card */}
      {currentUser && (
        <div className="bg-gradient-to-r from-indigo-900/20 via-purple-900/15 to-indigo-900/20 backdrop-blur-xl rounded-3xl p-6 border border-indigo-500/30 shadow-2xl shadow-black/30 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 flex items-center justify-center shrink-0">
              <Crown className="w-6 h-6 text-amber-400" />
            </div>
            <div>
              <div className="flex items-center gap-2 mb-1">
                <h3 className="text-base font-bold text-white">Sua Assinatura ImprimeCusto 3D</h3>
                {currentUser.subscriptionStatus === 'active' ? (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                    {currentUser.subscriptionPlan === 'annual' ? 'Plano Anual Ativo (R$ 166,80/ano)' : 'Plano Mensal Ativo (R$ 19,90/mês)'}
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                    Plano Básico
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-300">
                {currentUser.subscriptionStatus === 'active'
                  ? `Acesso irrestrito com suporte prioritário e simuladores de marketplaces inclusos.`
                  : `Escolha o plano Mensal (R$ 19,90) ou Anual (R$ 166,80) para desbloquear todos os recursos PRO.`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {currentUser.role === 'admin' && onOpenAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="px-3.5 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-bold rounded-xl text-xs shadow-lg shadow-purple-900/30 transition flex items-center gap-1.5"
                title="Abrir Gestão de Usuários, Transações e Mercado Pago"
              >
                <ShieldCheck className="w-4 h-4 text-amber-300" />
                <span>Painel Admin</span>
              </button>
            )}

            {onOpenSubscription && (
              <button
                type="button"
                onClick={onOpenSubscription}
                className="px-4 py-2 bg-gradient-to-r from-indigo-500 to-purple-500 hover:from-indigo-400 hover:to-purple-400 text-white font-bold rounded-xl text-xs shadow-lg shadow-indigo-500/25 transition"
              >
                {currentUser.subscriptionStatus === 'active' ? 'Gerenciar Assinatura' : 'Assinar Agora'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* User Account & Security Shortcut Card */}
      {currentUser && onGoToProfile && (
        <div className="bg-white/[0.03] backdrop-blur-xl rounded-3xl p-5 sm:p-6 border border-white/10 shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-indigo-600 to-purple-600 text-white font-bold flex items-center justify-center text-lg shadow-lg shadow-indigo-500/20 border border-white/20 shrink-0">
              {currentUser.name ? currentUser.name.charAt(0).toUpperCase() : 'U'}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-white">Dados Pessoais & Senha</h3>
                <span className="text-xs font-mono text-indigo-400">@{currentUser.username || currentUser.email.split('@')[0]}</span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Altere seu nome completo, username (@), telefone, dados da oficina 3D ou redefina sua senha de acesso.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onGoToProfile}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white/5 hover:bg-indigo-500/20 text-slate-200 hover:text-white rounded-xl text-xs font-bold border border-white/10 hover:border-indigo-500/40 transition shrink-0 shadow-sm"
          >
            <KeyRound className="w-4 h-4 text-indigo-400" />
            <span>Gerenciar Perfil & Senha</span>
            <ChevronRight className="w-4 h-4 text-slate-400" />
          </button>
        </div>
      )}

      {/* Integrations (Mercado Livre & Mercado Pago) Shortcut Card - EXCLUSIVO ADMIN MASTER */}
      {isAdmin && onGoToIntegrations && (
        <div className="bg-gradient-to-r from-yellow-500/10 via-cyan-500/10 to-indigo-500/10 backdrop-blur-xl rounded-3xl p-5 sm:p-6 border border-yellow-500/20 shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-yellow-500 to-cyan-500 text-slate-950 font-bold flex items-center justify-center text-lg shadow-lg shadow-yellow-500/20 shrink-0">
              <Zap className="w-6 h-6 text-slate-950" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-bold text-white">Integrações de Mercado & Pagamentos</h3>
                <span className="text-[10px] font-bold bg-yellow-500/20 text-yellow-300 px-2 py-0.5 rounded-full border border-yellow-500/30">
                  Mercado Livre & Mercado Pago
                </span>
                <span className="text-[10px] font-black bg-purple-500/20 text-purple-300 px-2 py-0.5 rounded-full border border-purple-500/30 uppercase tracking-wider">
                  Admin Master
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Conecte suas contas para sincronizar anúncios 3D, analisar concorrência e processar pagamentos via Pix e Checkout Pro.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onGoToIntegrations}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-yellow-500 hover:bg-yellow-400 text-slate-950 rounded-xl text-xs font-black transition shrink-0 shadow-lg shadow-yellow-500/20"
          >
            <span>Acessar Integrações</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Section 1: Impressoras 3D */}
      <div className="bg-white/[0.04] backdrop-blur-xl rounded-3xl p-6 border border-white/10 shadow-2xl shadow-black/30 space-y-4">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2 text-white font-bold">
            <PrinterIcon className="w-5 h-5 text-indigo-400" />
            <span>Impressoras 3D Cadastradas ({printers.length})</span>
          </div>
          <button
            onClick={() => setShowAddPrinter(!showAddPrinter)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-gradient-to-r from-indigo-500 to-purple-500 hover:from-indigo-400 hover:to-purple-400 text-white font-bold rounded-xl text-xs transition shadow-md shadow-indigo-500/20"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Nova Impressora</span>
          </button>
        </div>

        {/* Add Printer Form */}
        {showAddPrinter && (
          <form onSubmit={handleAddPrinter} className="bg-slate-900/80 p-5 rounded-2xl border border-indigo-500/40 backdrop-blur-md space-y-3">
            <h4 className="font-bold text-xs text-white">Cadastrar Nova Máquina</h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">Nome da Impressora</label>
                <input
                  type="text"
                  required
                  value={newPrinterName}
                  onChange={e => setNewPrinterName(e.target.value)}
                  placeholder="Ex: Bambu Lab X1-Carbon"
                  className="w-full text-xs font-medium rounded-xl border border-white/10 bg-white/[0.04] text-slate-100 placeholder-slate-500 p-2.5 focus:border-indigo-400 focus:bg-slate-900/90 focus:outline-none transition"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">Potência Média (Watts)</label>
                <input
                  type="number"
                  value={newPrinterWatts}
                  onChange={e => setNewPrinterWatts(e.target.value)}
                  placeholder="Ex: 250"
                  className="w-full text-xs font-medium rounded-xl border border-white/10 bg-white/[0.04] text-slate-100 placeholder-slate-500 p-2.5 focus:border-indigo-400 focus:bg-slate-900/90 focus:outline-none transition"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">Valor de Compra (R$)</label>
                <input
                  type="number"
                  value={newPrinterPrice}
                  onChange={e => setNewPrinterPrice(e.target.value)}
                  placeholder="Ex: 3500"
                  className="w-full text-xs font-medium rounded-xl border border-white/10 bg-white/[0.04] text-slate-100 placeholder-slate-500 p-2.5 focus:border-indigo-400 focus:bg-slate-900/90 focus:outline-none transition"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">Vida Útil Estimada (Horas)</label>
                <input
                  type="number"
                  value={newPrinterLifespan}
                  onChange={e => setNewPrinterLifespan(e.target.value)}
                  placeholder="Ex: 5000"
                  className="w-full text-xs font-medium rounded-xl border border-white/10 bg-white/[0.04] text-slate-100 placeholder-slate-500 p-2.5 focus:border-indigo-400 focus:bg-slate-900/90 focus:outline-none transition"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">Reserva Manutenção / Peças (R$/h)</label>
                <input
                  type="number"
                  step="0.10"
                  value={newPrinterMaintenance}
                  onChange={e => setNewPrinterMaintenance(e.target.value)}
                  placeholder="Ex: 0.80"
                  className="w-full text-xs font-medium rounded-xl border border-white/10 bg-white/[0.04] text-slate-100 placeholder-slate-500 p-2.5 focus:border-indigo-400 focus:bg-slate-900/90 focus:outline-none transition"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddPrinter(false)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-400 hover:text-white rounded-xl transition"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-indigo-500 to-purple-500 hover:from-indigo-400 hover:to-purple-400 rounded-xl shadow-md shadow-indigo-500/20 transition"
              >
                Salvar Impressora
              </button>
            </div>
          </form>
        )}

        {/* Filter and Search Bar for Printers */}
        <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between pt-1">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 max-w-full text-xs">
            {['Todas', 'Creality', 'Bambu', 'Anycubic', 'Elegoo', 'Flashforge', 'Prusa'].map(brand => (
              <button
                key={brand}
                type="button"
                onClick={() => setPrinterBrandFilter(brand)}
                className={`px-3 py-1 rounded-xl text-xs font-semibold whitespace-nowrap transition ${
                  printerBrandFilter === brand
                    ? 'bg-indigo-500 text-white shadow-md shadow-indigo-500/20'
                    : 'bg-white/5 hover:bg-white/10 text-slate-300'
                }`}
              >
                {brand === 'Bambu' ? 'Bambu Lab' : brand}
              </button>
            ))}
          </div>
          <input
            type="text"
            value={printerSearch}
            onChange={e => setPrinterSearch(e.target.value)}
            placeholder="Buscar modelo (ex: K1, A1, Neptune, Ender)..."
            className="w-full sm:w-64 text-xs rounded-xl border border-white/10 bg-white/[0.04] text-slate-100 placeholder-slate-500 p-2 focus:border-indigo-400 focus:outline-none transition"
          />
        </div>

        {/* Printers List */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {printers
            .filter(printer => {
              if (printerBrandFilter !== 'Todas') {
                if (!printer.name.toLowerCase().includes(printerBrandFilter.toLowerCase())) {
                  return false;
                }
              }
              if (printerSearch.trim()) {
                return printer.name.toLowerCase().includes(printerSearch.toLowerCase());
              }
              return true;
            })
            .map(printer => {
              const kwhPerHour = printer.powerWatts / 1000;
              const energyCostPerHourDefault = kwhPerHour * 0.85; // average BR tariff
              const machineHourlyCost = printer.maintenanceCostPerHourR$ + (printer.purchasePriceR$ / printer.lifespanHours);

              return (
                <div key={printer.id} className="p-4 bg-white/[0.03] rounded-2xl border border-white/10 backdrop-blur-md space-y-2.5 relative hover:border-indigo-500/30 transition-all">
                  {printers.length > 1 && (
                    <button
                      onClick={() => setPrinters(printers.filter(p => p.id !== printer.id))}
                      className="absolute right-3 top-3 text-slate-400 hover:text-rose-400 transition"
                      title="Remover Impressora"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                  <div className="pr-6">
                    <h4 className="font-bold text-sm text-white line-clamp-1">{printer.name}</h4>
                    <div className="flex items-center gap-1.5 mt-1">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                        <Zap className="w-3 h-3" />
                        {printer.powerWatts}W Potência
                      </span>
                      <span className="text-[10px] text-slate-400">
                        {kwhPerHour.toFixed(2)} kW
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1 text-xs text-slate-400 pt-1 border-t border-white/5">
                    <div className="flex justify-between">
                      <span className="text-amber-300/90 font-medium">Consumo Elétrico:</span>
                      <span className="font-bold text-amber-300">
                        {formatCurrency(energyCostPerHourDefault)}/h <span className="text-[10px] font-normal text-slate-400">(R$ 0,85/kWh)</span>
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Valor de Compra:</span>
                      <span className="font-semibold text-slate-200">{formatCurrency(printer.purchasePriceR$)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Vida Útil Estimada:</span>
                      <span className="font-semibold text-slate-200">{printer.lifespanHours}h</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Custo Desgaste + Bico:</span>
                      <span className="font-bold text-indigo-400">
                        {formatCurrency(machineHourlyCost)}/h
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
        </div>
      </div>

      {/* Section 2: Filamentos & Estoque */}
      <div className="bg-white/[0.04] backdrop-blur-xl rounded-3xl p-6 border border-white/10 shadow-2xl shadow-black/30 space-y-4">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2 text-white font-bold">
            <Layers className="w-5 h-5 text-indigo-400" />
            <span>Filamentos e Resinas ({filaments.length})</span>
          </div>
          <button
            onClick={() => setShowAddFilament(!showAddFilament)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-gradient-to-r from-indigo-500 to-purple-500 hover:from-indigo-400 hover:to-purple-400 text-white font-bold rounded-xl text-xs transition shadow-md shadow-indigo-500/20"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Novo Carretel</span>
          </button>
        </div>

        {/* Add Filament Form */}
        {showAddFilament && (
          <form onSubmit={handleAddFilament} className="bg-slate-900/80 p-5 rounded-2xl border border-indigo-500/40 backdrop-blur-md space-y-3">
            <h4 className="font-bold text-xs text-white">Cadastrar Novo Filamento / Resina</h4>
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">Nome / Descrição</label>
                <input
                  type="text"
                  required
                  value={newFilName}
                  onChange={e => setNewFilName(e.target.value)}
                  placeholder="Ex: PLA-CF Preto Bambu Lab"
                  className="w-full text-xs font-medium rounded-xl border border-white/10 bg-white/[0.04] text-slate-100 placeholder-slate-500 p-2.5 focus:border-indigo-400 focus:bg-slate-900/90 focus:outline-none transition"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">Categoria</label>
                <select
                  value={newFilCategory}
                  onChange={e => setNewFilCategory(e.target.value as FilamentCategory)}
                  className="w-full text-xs font-medium rounded-xl border border-white/10 bg-slate-900/90 text-slate-100 p-2.5 focus:border-indigo-400 focus:outline-none transition"
                >
                  <option value="Básicos">Básicos</option>
                  <option value="Intermediários">Intermediários</option>
                  <option value="Avançados">Avançados</option>
                  <option value="Compósitos com Fibra de Vidro (GF)">Compósitos Vidro (GF)</option>
                  <option value="Compósitos com Fibra de Carbono (CF)">Compósitos Carbono (CF)</option>
                  <option value="Outros Compósitos Estéticos">Compósitos Estéticos</option>
                  <option value="Engenharia de Alta Performance">Alta Performance</option>
                  <option value="Resinas (SLA/DLP)">Resinas (SLA/DLP)</option>
                  <option value="Outro">Outro</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">Peso (gramas)</label>
                <input
                  type="number"
                  step="50"
                  value={newFilWeight}
                  onChange={e => setNewFilWeight(e.target.value)}
                  placeholder="1000"
                  className="w-full text-xs font-medium rounded-xl border border-white/10 bg-white/[0.04] text-slate-100 placeholder-slate-500 p-2.5 focus:border-indigo-400 focus:bg-slate-900/90 focus:outline-none transition"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">Preço do Carretel (R$)</label>
                <input
                  type="number"
                  step="1"
                  value={newFilPrice}
                  onChange={e => setNewFilPrice(e.target.value)}
                  placeholder="Ex: 180"
                  className="w-full text-xs font-medium rounded-xl border border-white/10 bg-white/[0.04] text-slate-100 placeholder-slate-500 p-2.5 focus:border-indigo-400 focus:bg-slate-900/90 focus:outline-none transition"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddFilament(false)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-400 hover:text-white rounded-xl transition"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-indigo-500 to-purple-500 hover:from-indigo-400 hover:to-purple-400 rounded-xl shadow-md shadow-indigo-500/20 transition"
              >
                Salvar Carretel
              </button>
            </div>
          </form>
        )}

        {/* Filter and Search Bar for Filaments */}
        <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between pt-1">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 max-w-full text-xs">
            {[
              { id: 'Todas', label: 'Todos' },
              { id: 'Básicos', label: 'Básicos' },
              { id: 'Intermediários', label: 'Intermediários' },
              { id: 'Avançados', label: 'Avançados' },
              { id: 'Compósitos com Fibra de Vidro (GF)', label: 'Fibra de Vidro (GF)' },
              { id: 'Compósitos com Fibra de Carbono (CF)', label: 'Fibra de Carbono (CF)' },
              { id: 'Outros Compósitos Estéticos', label: 'Estéticos' },
              { id: 'Engenharia de Alta Performance', label: 'Alta Performance' },
            ].map(cat => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setFilamentCatFilter(cat.id)}
                className={`px-3 py-1 rounded-xl text-xs font-semibold whitespace-nowrap transition ${
                  filamentCatFilter === cat.id
                    ? 'bg-indigo-500 text-white shadow-md shadow-indigo-500/20'
                    : 'bg-white/5 hover:bg-white/10 text-slate-300'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
          <input
            type="text"
            value={filamentSearch}
            onChange={e => setFilamentSearch(e.target.value)}
            placeholder="Buscar material (ex: PEEK, Nylon-CF, Silk, TPU)..."
            className="w-full sm:w-64 text-xs rounded-xl border border-white/10 bg-white/[0.04] text-slate-100 placeholder-slate-500 p-2 focus:border-indigo-400 focus:outline-none transition"
          />
        </div>

        {/* Free plan notice for filaments */}
        {!hasActivePlan && (
          <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Lock className="w-5 h-5 text-amber-400 shrink-0" />
              <div>
                <p className="text-xs font-bold text-white">
                  Versão Gratuita limitada a 4 filamentos (PLA, PETG, ABS e ASA)
                </p>
                <p className="text-[11px] text-slate-300">
                  Desbloqueie o Plano PRO para gerenciar a biblioteca completa com +35 compósitos (CF/GF), resinas e polímeros de alta performance.
                </p>
              </div>
            </div>
            {onOpenSubscription && (
              <button
                type="button"
                onClick={onOpenSubscription}
                className="px-4 py-2 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-bold text-xs rounded-xl shadow-lg shadow-amber-900/30 shrink-0 transition"
              >
                Desbloquear no PRO
              </button>
            )}
          </div>
        )}

        {/* Filaments List */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {(hasActivePlan ? filaments : filaments.filter(isFreeFilament))
            .filter(fil => {
              if (filamentCatFilter !== 'Todas') {
                if (fil.category !== filamentCatFilter) {
                  return false;
                }
              }
              if (filamentSearch.trim()) {
                const q = filamentSearch.toLowerCase();
                return fil.name.toLowerCase().includes(q) || fil.type.toLowerCase().includes(q);
              }
              return true;
            })
            .map(fil => {
              const pricePerGram = fil.spoolPriceR$ / (fil.spoolWeightG || 1000);
              return (
                <div key={fil.id} className="p-4 bg-white/[0.03] rounded-2xl border border-white/10 backdrop-blur-md space-y-2.5 relative hover:border-indigo-500/30 transition-all">
                  {filaments.length > 1 && (
                    <button
                      onClick={() => setFilaments(filaments.filter(f => f.id !== fil.id))}
                      className="absolute right-3 top-3 text-slate-400 hover:text-rose-400 transition"
                      title="Remover Carretel"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                  <div className="pr-6">
                    <div className="flex items-center gap-1.5 flex-wrap mb-1">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                        {fil.type}
                      </span>
                      {fil.category && (
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-medium bg-white/5 text-slate-400 border border-white/10">
                          {fil.category}
                        </span>
                      )}
                    </div>
                    <h4 className="font-bold text-sm text-white line-clamp-1">{fil.name}</h4>
                  </div>

                  <div className="space-y-1 text-xs text-slate-400 pt-1 border-t border-white/5">
                    <div className="flex justify-between">
                      <span>Preço por Carretel:</span>
                      <span className="font-semibold text-slate-200">
                        {formatCurrency(fil.spoolPriceR$)} <span className="text-[10px] text-slate-400">({fil.spoolWeightG}g)</span>
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Custo por Grama:</span>
                      <span className="font-bold text-emerald-400">
                        {formatCurrency(pricePerGram)} / g
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
        </div>
      </div>

      {/* Section 3: Modelos de IA (Catálogo Real do Provedor + Diagnóstico Somente Leitura) */}
      <div className="bg-white/[0.04] backdrop-blur-xl rounded-3xl p-6 border border-white/10 shadow-2xl shadow-black/30 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-3">
          <div className="flex items-center gap-2 text-white font-bold flex-wrap">
            <Cpu className="w-5 h-5 text-cyan-400" />
            <span>Modelos de IA (Cópia Neon)</span>
            {aiCatalog && (
              <span
                className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider border ${
                  aiCatalog.catalogSource === 'provider_api'
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                    : 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                }`}
              >
                {aiCatalog.catalogSource === 'provider_api'
                  ? 'Conexão Confirmada (API)'
                  : 'Somente Referência (API não confirmada)'}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => loadAiCatalog(true)}
            disabled={aiCatalogLoading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:text-white bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl transition disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${aiCatalogLoading ? 'animate-spin' : ''}`} />
            <span>Verificar Catálogo (Somente Leitura)</span>
          </button>
        </div>

        <p className="text-xs text-slate-400 leading-relaxed">
          A verificação consulta apenas a listagem de modelos da API Gemini (modo somente leitura, sem geração de conteúdo). Se <strong>gemini-4-neon</strong> não estiver disponível na API, o sistema usa automaticamente uma alternativa oficial compatível.
        </p>

        {aiCatalogError && (
          <div className="p-3 rounded-2xl bg-rose-950/40 border border-rose-500/35 text-xs text-rose-200 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{aiCatalogError}</span>
          </div>
        )}

        {aiCatalog && (
          <div className="space-y-4">
            {aiCatalog.catalogSource !== 'provider_api' && (
              <div className="p-3.5 rounded-2xl bg-amber-950/35 border border-amber-500/35 text-xs text-amber-200 flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <strong className="block text-amber-100">
                    Catálogo em Modo de Referência (sem conexão confirmada na API Gemini)
                  </strong>
                  <p className="text-[11px] text-amber-200/90">
                    {aiCatalog.diagnosticMessage ||
                      'Configure GEMINI_API_KEY no ambiente do servidor para confirmar os modelos realmente disponíveis.'}
                  </p>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div className="p-3.5 rounded-2xl bg-slate-900/60 border border-white/10">
                <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold block">Modelo Selecionado</span>
                <span className="text-sm font-black text-cyan-300 font-mono mt-0.5 block">{aiCatalog.activeModelId}</span>
                <span className="text-[10px] text-slate-400">
                  {aiCatalog.selectedModelId ? 'Escolha manual' : 'Escolha automática (Neon / alternativa)'}
                </span>
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-900/60 border border-white/10">
                <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold block">Estado da Conexão</span>
                <span className={`text-sm font-bold mt-0.5 block ${aiCatalog.catalogSource === 'provider_api' ? 'text-emerald-300' : 'text-amber-300'}`}>
                  {aiCatalog.catalogSource === 'provider_api'
                    ? 'Conexão Confirmada (API ao vivo)'
                    : aiCatalog.connectionStatus === 'api_error'
                    ? 'Referência (Erro na API)'
                    : 'Referência (Chave pendente)'}
                </span>
                <span className="text-[10px] text-slate-400">
                  {aiCatalog.models.length} modelo(s) listado(s)
                </span>
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-900/60 border border-white/10">
                <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold block">Status Neon na API</span>
                <span className={`text-sm font-bold mt-0.5 block ${aiCatalog.neonAvailableInApi ? 'text-emerald-300' : 'text-amber-300'}`}>
                  {aiCatalog.neonAvailableInApi
                    ? 'gemini-4-neon confirmado na API'
                    : aiCatalog.catalogSource === 'provider_api'
                    ? 'Indisponível na API (fallback ativo)'
                    : 'Não verificado (modo referência)'}
                </span>
                <span className="text-[10px] text-slate-400 line-clamp-2">
                  {aiCatalog.fallbackReason || 'Preferencial ativo.'}
                </span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <label className="text-xs font-bold text-slate-200 shrink-0">
                Modelo Preferido:
              </label>
              <select
                value={aiCatalog.selectedModelId || 'auto'}
                disabled={aiCatalogSaving}
                onChange={(e) => handleSelectAiModel(e.target.value)}
                className="flex-1 text-xs font-mono rounded-xl border border-white/10 bg-slate-900/90 text-slate-100 p-2.5 focus:border-cyan-400 focus:outline-none transition disabled:opacity-50"
              >
                <option value="auto">
                  Automático ({aiCatalog.catalogSource === 'provider_api' ? 'API Confirmada' : 'Referência'}: {aiCatalog.activeModelId})
                </option>
                {aiCatalog.models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.id} — {m.displayName} [{m.source === 'provider_api' ? 'Confirmado na API' : 'Referência — não confirmado'}]
                  </option>
                ))}
              </select>
            </div>

            {/* Read-Only Pending Configuration Diagnostics (zero secrets exposed) */}
            {Array.isArray(aiCatalog.diagnostics) && aiCatalog.diagnostics.length > 0 && (
              <div className="pt-3 border-t border-white/10 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                    Diagnóstico de Configuração do Ambiente (Somente Leitura)
                  </span>
                  <span className="text-[10px] text-slate-400">
                    Nenhum segredo ou chave é exibido
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {aiCatalog.diagnostics.map((diag) => {
                    const badgeClasses =
                      diag.status === 'confirmed'
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                        : diag.status === 'configured'
                        ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/35'
                        : diag.status === 'warning'
                        ? 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                        : 'bg-rose-500/15 text-rose-300 border-rose-500/35';
                    const badgeLabel =
                      diag.status === 'confirmed'
                        ? 'Confirmado'
                        : diag.status === 'configured'
                        ? 'Configurado'
                        : diag.status === 'warning'
                        ? 'Atenção'
                        : 'Pendente';
                    return (
                      <div
                        key={diag.id}
                        className="p-3 rounded-xl bg-slate-950/70 border border-white/10 space-y-1 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-100">{diag.label}</span>
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${badgeClasses}`}>
                            {badgeLabel}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 leading-relaxed">{diag.summary}</p>
                        {!diag.configured && diag.requiredEnvVars.length > 0 && (
                          <div className="text-[10px] font-mono text-slate-500 pt-0.5">
                            Variáveis: {diag.requiredEnvVars.join(', ')}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
