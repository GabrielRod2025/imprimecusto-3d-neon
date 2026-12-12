import React, { useState, useMemo, useEffect, useRef } from 'react';
import { 
  Printer, 
  Layers, 
  Zap, 
  Clock, 
  Wrench, 
  Package, 
  Percent, 
  TrendingUp, 
  Info, 
  Plus, 
  Minus,
  Trash2, 
  AlertCircle,
  HelpCircle,
  CheckCircle2,
  DollarSign,
  ArrowRight,
  Calculator,
  Lock,
  Crown,
  Sparkles,
  RotateCcw,
  Store
} from 'lucide-react';
import { ProjectInput, Printer as PrinterType, Filament, FilamentCategory, CostBreakdownResult } from '../types';
import { formatCurrency, formatPercent, formatHoursMinutes } from '../utils/calculations';
import { BRAZILIAN_STATES_ENERGY, INITIAL_PROJECT } from '../data/defaults';

interface CostCalculatorProps {
  project: ProjectInput;
  setProject: React.Dispatch<React.SetStateAction<ProjectInput>>;
  printers: PrinterType[];
  filaments: Filament[];
  results: CostBreakdownResult;
  onSaveQuote: () => void;
  onGoToCompetitors: () => void;
  onGoToMarketplaces: () => void;
  onGoToSettings?: () => void;
  onOpenMarketAnalysis?: () => void;
  onGoToMercadoLivreOptimizations?: () => void;
  hasActivePlan?: boolean;
  onOpenRestrictedFeature?: (featureName: string) => void;
}

// Check if a filament is part of the free basic tier (PLA, PETG, ABS, ASA)
export const isFreeFilament = (fil: Filament): boolean => {
  if (['fil-pla-standard', 'fil-petg', 'fil-abs', 'fil-asa'].includes(fil.id)) return true;
  const n = fil.name.trim().toUpperCase();
  const t = (fil.type || '').trim().toUpperCase();

  // Exclude composites, plus, blends, wood, metal, carbon, resin
  if (
    n.includes('CF') || n.includes('GF') || n.includes('+') || n.includes('SILK') ||
    n.includes('WOOD') || n.includes('METAL') || n.includes('RESINA') || n.includes('CARBON') ||
    n.includes('VIDRO') || t.includes('CF') || t.includes('GF') || t.includes('+') ||
    t.includes('SILK') || t.includes('WOOD') || t.includes('RESINA')
  ) {
    return false;
  }

  const allowed = ['PLA', 'PETG', 'ABS', 'ASA'];
  return allowed.includes(n) || allowed.includes(t);
};

export const CostCalculator: React.FC<CostCalculatorProps> = ({
  project,
  setProject,
  printers,
  filaments,
  results,
  onSaveQuote,
  onGoToCompetitors,
  onGoToMarketplaces,
  onGoToSettings,
  onOpenMarketAnalysis,
  onGoToMercadoLivreOptimizations,
  hasActivePlan = false,
  onOpenRestrictedFeature,
}) => {
  const [newExtraName, setNewExtraName] = useState('');
  const [newExtraCost, setNewExtraCost] = useState('');
  const [showTooltip, setShowTooltip] = useState<string | null>(null);
  const [showDepreciationBalloon, setShowDepreciationBalloon] = useState(true);
  const [resetToast, setResetToast] = useState(false);
  const [previousProjectBackup, setPreviousProjectBackup] = useState<ProjectInput | null>(null);
  const pieceInputRef = useRef<HTMLInputElement>(null);

  const handleResetProject = () => {
    // Save backup in case the user wants to undo
    setPreviousProjectBackup({ ...project });

    const cleanProject: ProjectInput = {
      ...INITIAL_PROJECT,
      pieceName: '',
      category: '',
      printTimeHours: 0,
      printTimeMinutes: 0,
      filamentUsedGrams: 0,
      failureRatePercent: 0,
      selectedPrinterId: 'printer-bambu-a1',
      selectedFilamentId: 'fil-pla-standard',
      customFilamentPriceR$: 0,
      customSpoolWeightG: 1000,
      customDepreciationCostR$: 0,
      energyState: 'SP',
      energyCostKwh: 0.86,
      prepTimeMinutes: 0,
      postProcessTimeMinutes: 0,
      hourlyLaborRateR$: 0,
      extraCosts: [],
      pricingModel: 'markup',
      markupPercent: 100,
      mlListingType: 'classico',
      desiredProfitMarginPercent: 35,
      taxPercent: 0,
      batchQuantity: 1,
      piecesPerBed: 1,
    };

    setProject(cleanProject);
    setNewExtraName('');
    setNewExtraCost('');

    try {
      localStorage.setItem('imprimecusto_project', JSON.stringify(cleanProject));
    } catch (e) {
      console.error(e);
    }

    setResetToast(true);
    setTimeout(() => {
      setResetToast(false);
    }, 4500);

    setTimeout(() => {
      pieceInputRef.current?.focus();
    }, 100);
  };

  const handleUndoReset = () => {
    if (previousProjectBackup) {
      setProject(previousProjectBackup);
      try {
        localStorage.setItem('imprimecusto_project', JSON.stringify(previousProjectBackup));
      } catch (e) {
        console.error(e);
      }
      setPreviousProjectBackup(null);
      setResetToast(false);
    }
  };

  const currentPrinter = printers.find(p => p.id === project.selectedPrinterId) || printers[0];
  const currentFilament = filaments.find(f => f.id === project.selectedFilamentId) || filaments[0];

  // Cálculos de sugestão medida de desgaste/depreciação com base na impressora selecionada e tempo de uso
  const printerLifespanHours = Math.max(1, currentPrinter?.lifespanHours || 3000);
  const printerPurchasePrice = currentPrinter?.purchasePriceR$ || 0;
  const hourlyAmortization = printerPurchasePrice / printerLifespanHours;
  const hourlyMaintenanceRef = currentPrinter?.maintenanceCostPerHourR$ || 0;
  const totalHourlyDepreciationWearRate = hourlyAmortization + hourlyMaintenanceRef;
  const suggestedPieceDepreciation = parseFloat((totalHourlyDepreciationWearRate * results.totalPrintTimeHours).toFixed(2));

  const activeFilamentPrice = (project.customFilamentPriceR$ !== undefined && project.customFilamentPriceR$ !== null && project.customFilamentPriceR$ > 0)
    ? Number(project.customFilamentPriceR$)
    : (currentFilament ? currentFilament.spoolPriceR$ : 95);

  const activeSpoolWeight = (project.customSpoolWeightG !== undefined && project.customSpoolWeightG !== null && project.customSpoolWeightG > 0)
    ? Number(project.customSpoolWeightG)
    : (currentFilament ? currentFilament.spoolWeightG : 1000);

  const costPerGram = activeSpoolWeight > 0 ? activeFilamentPrice / activeSpoolWeight : 0;

  // Group printers cleanly by brand for intuitive selection
  const printerGroups = useMemo(() => {
    const groups: { [brand: string]: PrinterType[] } = {
      'Bambu Lab': [],
      'Creality': [],
      'Anycubic': [],
      'Elegoo': [],
      'Flashforge': [],
      'Prusa Research': [],
      'Outras Marcas FDM': [],
    };
    printers.forEach(p => {
      const nameLower = p.name.toLowerCase();
      if (nameLower.includes('bambu')) {
        groups['Bambu Lab'].push(p);
      } else if (nameLower.includes('creality') || nameLower.includes('ender') || nameLower.includes('cr-') || nameLower.includes('sermoon') || nameLower.includes('k1') || nameLower.includes('k2')) {
        groups['Creality'].push(p);
      } else if (nameLower.includes('anycubic') || nameLower.includes('kobra') || nameLower.includes('vyper') || nameLower.includes('mega') || nameLower.includes('chiron')) {
        groups['Anycubic'].push(p);
      } else if (nameLower.includes('elegoo') || nameLower.includes('neptune') || nameLower.includes('saturn') || nameLower.includes('centauri')) {
        groups['Elegoo'].push(p);
      } else if (nameLower.includes('flashforge') || nameLower.includes('adventurer') || nameLower.includes('guider') || nameLower.includes('creator')) {
        groups['Flashforge'].push(p);
      } else if (nameLower.includes('prusa')) {
        groups['Prusa Research'].push(p);
      } else {
        groups['Outras Marcas FDM'].push(p);
      }
    });
    return groups;
  }, [printers]);

  // Visible filaments based on active plan (free tier: only PLA, PETG, ABS, ASA)
  const visibleFilaments = useMemo(() => {
    if (hasActivePlan) {
      return filaments;
    }
    return filaments.filter(isFreeFilament);
  }, [filaments, hasActivePlan]);

  // If user is on free tier and currently has a non-free filament selected, revert to the first free filament
  useEffect(() => {
    if (!hasActivePlan && visibleFilaments.length > 0) {
      const isSelectedAllowed = visibleFilaments.some(f => f.id === project.selectedFilamentId);
      if (!isSelectedAllowed) {
        const fallback = visibleFilaments[0];
        setProject(prev => ({
          ...prev,
          selectedFilamentId: fallback.id,
          customFilamentPriceR$: fallback.spoolPriceR$,
          customSpoolWeightG: fallback.spoolWeightG,
        }));
      }
    }
  }, [hasActivePlan, visibleFilaments, project.selectedFilamentId, setProject]);

  // Group filaments by category
  const filamentGroups = useMemo(() => {
    const order: FilamentCategory[] = [
      'Básicos',
      'Intermediários',
      'Avançados',
      'Compósitos com Fibra de Vidro (GF)',
      'Compósitos com Fibra de Carbono (CF)',
      'Outros Compósitos Estéticos',
      'Engenharia de Alta Performance',
      'Resinas (SLA/DLP)',
      'Outro',
    ];
    const groups: Record<string, Filament[]> = {};
    order.forEach(cat => { groups[cat] = []; });
    visibleFilaments.forEach(fil => {
      const cat = fil.category || 'Outro';
      if (!groups[cat]) groups[cat] = [];
      groups[cat].push(fil);
    });
    return groups;
  }, [visibleFilaments]);

  const handleSaveQuoteClick = () => {
    if (!hasActivePlan) {
      onOpenRestrictedFeature?.('Orçamentos Salvos');
    } else {
      onSaveQuote();
    }
  };

  const handleGoToCompetitorsClick = () => {
    if (!hasActivePlan) {
      onOpenRestrictedFeature?.('Análise de Concorrentes');
    } else {
      onGoToCompetitors();
    }
  };

  const handleGoToMarketplacesClick = () => {
    if (!hasActivePlan) {
      onOpenRestrictedFeature?.('Marketplaces e Taxas');
    } else {
      onGoToMarketplaces();
    }
  };

  const handleGoToSettingsPrintersFilaments = () => {
    if (!hasActivePlan) {
      onOpenRestrictedFeature?.('Configuração de Impressoras e Filamentos');
    } else if (onGoToSettings) {
      onGoToSettings();
    }
  };

  const handleAddExtraCost = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newExtraName.trim() || !newExtraCost) return;
    const cost = parseFloat(newExtraCost.replace(',', '.'));
    if (isNaN(cost) || cost <= 0) return;

    setProject(prev => ({
      ...prev,
      extraCosts: [
        ...prev.extraCosts,
        { id: `extra-${Date.now()}`, name: newExtraName.trim(), costR$: cost }
      ]
    }));
    setNewExtraName('');
    setNewExtraCost('');
  };

  const handleRemoveExtraCost = (id: string) => {
    setProject(prev => ({
      ...prev,
      extraCosts: prev.extraCosts.filter(item => item.id !== id)
    }));
  };

  // Cost percentage distribution
  const totalCost = results.totalUnitCost || 1;
  const pctFilament = (results.filamentCost / totalCost) * 100;
  const pctEnergy = (results.energyCost / totalCost) * 100;
  const pctMachine = (results.machineTotalCost / totalCost) * 100;
  const pctLabor = (results.totalLaborCost / totalCost) * 100;
  const pctExtras = (results.extraCostsTotal / totalCost) * 100;
  const isMLPremium = (project.mlListingType || 'classico') === 'premium';

  return (
    <div className="space-y-6">
      {/* Top Title & Presets Bar */}
      <div className="bg-white/[0.04] backdrop-blur-xl rounded-3xl p-6 border border-white/10 shadow-2xl shadow-black/30 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-1.5 flex-wrap">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
              Projeto Ativo
            </span>
            <span className="text-[11px] text-emerald-400 font-medium bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-full">
              Atual: {currentPrinter?.name || 'Bambu Lab A1'} • {project.energyState || 'SP'}
              {(currentPrinter?.name && currentPrinter.name !== 'Bambu Lab A1') || (project.energyState && project.energyState !== 'SP')
                ? ' (Padrão: Bambu Lab A1 • SP)'
                : ' (Padrão)'}
            </span>
            <input
              type="text"
              value={project.category || ''}
              onChange={e => setProject({ ...project, category: e.target.value })}
              placeholder="Categoria (ex: Setup, Decoração)"
              className="text-xs text-slate-400 font-medium bg-transparent border-b border-transparent hover:border-white/20 focus:border-indigo-400 focus:outline-none px-1 transition"
            />
          </div>
          <input
            ref={pieceInputRef}
            id="project-piece-name-input"
            type="text"
            value={project.pieceName || ''}
            onChange={e => setProject({ ...project, pieceName: e.target.value })}
            placeholder="Nome da peça (iniciar novo cálculo)"
            className="text-xl sm:text-2xl font-bold text-white w-full bg-transparent border-b border-white/10 focus:border-indigo-400 focus:outline-none pb-1 transition placeholder-slate-500"
          />
        </div>

        {/* Quick Batch Quantity & Reset Button */}
        <div className="flex items-center gap-3 flex-wrap">
          {onGoToMercadoLivreOptimizations && (
            <button
              id="btn-otimizador-mercadolivre"
              type="button"
              onClick={onGoToMercadoLivreOptimizations}
              className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl bg-gradient-to-r from-amber-500/20 to-yellow-500/20 hover:from-amber-500/30 hover:to-yellow-500/30 border border-amber-500/40 hover:border-amber-400 text-xs font-bold text-amber-300 hover:text-amber-200 transition cursor-pointer shadow-sm active:scale-95"
              title="Otimizar Anúncios no Mercado Livre com Ações Automatizadas"
            >
              <Store className="w-3.5 h-3.5 text-amber-400" />
              <span>Otimizar Mercado Livre</span>
              {!hasActivePlan && (
                <span className="bg-amber-500/30 text-amber-200 px-1.5 py-0.2 rounded text-[10px] font-black border border-amber-500/40 flex items-center gap-0.5">
                  <Lock className="w-2.5 h-2.5" /> PRO
                </span>
              )}
            </button>
          )}

          {onOpenMarketAnalysis && (
            <button
              id="btn-analisar-mercado"
              type="button"
              onClick={onOpenMarketAnalysis}
              className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl bg-gradient-to-r from-emerald-600/20 to-teal-600/20 hover:from-emerald-600/30 hover:to-teal-600/30 border border-emerald-500/40 hover:border-emerald-400 text-xs font-bold text-emerald-300 hover:text-emerald-200 transition cursor-pointer shadow-sm active:scale-95"
              title="Analisar Mercado Livre & Buscar Modelos STL no MakerWorld"
            >
              <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
              <span>Análise de Mercado & STLs</span>
            </button>
          )}

          <button
            id="btn-novo-zerar"
            type="button"
            onClick={handleResetProject}
            className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 hover:border-rose-500/50 text-xs font-bold text-rose-300 hover:text-rose-200 transition cursor-pointer shadow-sm active:scale-95"
            title="Zerar todas as informações digitadas e iniciar um novo projeto do zero"
          >
            <RotateCcw className="w-3.5 h-3.5 text-rose-400" />
            <span>Novo / Zerar</span>
          </button>

          <div className="flex items-center gap-3 bg-white/[0.03] p-3 rounded-2xl border border-white/10 backdrop-blur-md">
            <div className="text-right">
              <p className="text-xs font-semibold text-slate-200">Lote do Pedido</p>
              <p className="text-[11px] text-slate-400">Total a orçar</p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setProject({ ...project, batchQuantity: Math.max(1, project.batchQuantity - 1) })}
                className="w-8 h-8 rounded-xl bg-white/10 border border-white/10 hover:bg-white/20 font-bold text-white flex items-center justify-center transition"
                title="Diminuir quantidade do pedido"
              >
                -
              </button>
              <span className="w-10 text-center font-bold text-white">{project.batchQuantity}x</span>
              <button
                onClick={() => setProject({ ...project, batchQuantity: project.batchQuantity + 1 })}
                className="w-8 h-8 rounded-xl bg-white/10 border border-white/10 hover:bg-white/20 font-bold text-white flex items-center justify-center transition"
                title="Aumentar quantidade do pedido"
              >
                +
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Trial / Test Mode Info Banner */}
      {!hasActivePlan && (
        <div className="bg-gradient-to-r from-indigo-950/70 via-purple-950/40 to-slate-900 border border-indigo-500/30 rounded-3xl p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xl">
          <div className="flex items-start sm:items-center gap-3">
            <div className="p-2.5 bg-indigo-500/20 rounded-2xl text-indigo-300 border border-indigo-500/30 shrink-0 mt-0.5 sm:mt-0">
              <Sparkles className="w-5 h-5 text-amber-400" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-bold text-white">Acesso de Teste: Calculadora Liberada</span>
                <span className="text-[10px] bg-amber-500/20 text-amber-300 font-bold px-2 py-0.5 rounded-full border border-amber-500/30">
                  Modo Gratuito
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                Você pode calcular custos, energia e preços livremente. As funções de <strong>Análise de Concorrentes</strong>, <strong>Marketplaces & Taxas</strong>, <strong>Orçamentos Salvos</strong> e <strong>Configuração de Impressoras/Filamentos</strong> são exclusivas para assinantes ativos.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onOpenRestrictedFeature?.('Gerenciamento de Assinatura')}
            className="shrink-0 w-full sm:w-auto px-4 py-2.5 bg-gradient-to-r from-amber-500 via-amber-400 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black rounded-xl text-xs transition shadow-lg shadow-amber-500/20 flex items-center justify-center gap-2"
          >
            <Crown className="w-4 h-4 fill-current" />
            <span>Gerenciar Assinatura</span>
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Form Inputs (7 cols on lg) */}
        <div className="lg:col-span-7 space-y-5">
          
          {/* Section 1: Material & Fatiamento */}
          <div className="bg-white/[0.04] backdrop-blur-xl rounded-3xl p-6 border border-white/10 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2 text-slate-100 font-bold">
                <Layers className="w-5 h-5 text-indigo-400" />
                <span>1. Material & Dados do Fatiador (Slicer)</span>
              </div>
              <span className="text-xs text-slate-400 font-mono">
                Custo: <strong className="text-indigo-300">{formatCurrency(results.filamentCost)}</strong>
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5 flex items-center justify-between">
                  <span>Filamento Selecionado</span>
                  <span className="text-[10px] text-indigo-400 font-medium">Tipo: {currentFilament?.type || 'FDM'}</span>
                </label>
                <select
                  value={project.selectedFilamentId}
                  onChange={e => {
                    const selId = e.target.value;
                    const found = filaments.find(f => f.id === selId);
                    setProject({
                      ...project,
                      selectedFilamentId: selId,
                      customFilamentPriceR$: found ? found.spoolPriceR$ : project.customFilamentPriceR$,
                      customSpoolWeightG: found ? found.spoolWeightG : (project.customSpoolWeightG || 1000)
                    });
                  }}
                  className="w-full text-xs font-medium rounded-xl border border-white/10 bg-slate-900/80 p-2.5 text-slate-100 focus:border-indigo-400 focus:outline-none transition backdrop-blur-md"
                >
                  {!hasActivePlan ? (
                    <>
                      {visibleFilaments.map(fil => (
                        <option key={fil.id} value={fil.id} className="bg-slate-900 text-slate-100 font-normal">
                          {fil.name}
                        </option>
                      ))}
                      <option disabled value="" className="bg-slate-950 text-amber-400 font-semibold">
                        🔒 +35 Filamentos Técnicos no Plano PRO
                      </option>
                    </>
                  ) : (
                    (Object.entries(filamentGroups) as [string, Filament[]][]).map(([cat, list]) => list.length > 0 && (
                      <optgroup key={cat} label={`─── ${cat} (${list.length}) ───`} className="bg-slate-950 text-indigo-300 font-bold">
                        {list.map(fil => (
                          <option key={fil.id} value={fil.id} className="bg-slate-900 text-slate-100 font-normal">
                            {fil.name}
                          </option>
                        ))}
                      </optgroup>
                    ))
                  )}
                </select>

                {!hasActivePlan && (
                  <div className="mt-2 px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span className="text-[11px] text-amber-300 truncate">
                        Versão Gratuita: <strong>PLA, PETG, ABS e ASA</strong>
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenRestrictedFeature?.('Catálogo de Filamentos Técnicos')}
                      className="text-[11px] font-bold text-amber-300 hover:text-amber-200 underline decoration-amber-400/50 shrink-0 transition"
                    >
                      Ver lista completa no PRO
                    </button>
                  </div>
                )}

                <div className="flex items-center justify-between mt-1.5 flex-wrap gap-1">
                  <p className="text-[11px] text-slate-400">
                    Custo por grama: <span className="font-semibold text-emerald-400">{formatCurrency(costPerGram)}/g</span>
                  </p>
                  <button
                    type="button"
                    onClick={handleGoToSettingsPrintersFilaments}
                    className="text-[11px] text-indigo-400 hover:text-indigo-300 font-semibold flex items-center gap-1 transition"
                    title="Configurar ou cadastrar novos filamentos"
                  >
                    <span>+ Cadastrar Filamento</span>
                    {!hasActivePlan && <Lock className="w-2.5 h-2.5 text-amber-400" />}
                  </button>
                </div>
              </div>

              {/* Inserção Manual do Valor do Filamento */}
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5 flex items-center justify-between">
                  <span>Preço Pago no Carretel (R$)</span>
                  <span className="text-[10px] text-indigo-300 font-normal">Valor ajustável manual</span>
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <div className="relative col-span-2">
                    <span className="absolute left-3 top-2.5 text-xs text-slate-400 font-bold">R$</span>
                    <input
                      type="number"
                      step="0.50"
                      min="0"
                      value={project.customFilamentPriceR$ && project.customFilamentPriceR$ > 0 ? project.customFilamentPriceR$ : ''}
                      onChange={e => setProject({ ...project, customFilamentPriceR$: parseFloat(e.target.value) || 0 })}
                      placeholder={currentFilament ? currentFilament.spoolPriceR$.toFixed(2) : "95.00"}
                      className="w-full text-sm font-semibold rounded-xl border border-indigo-500/30 bg-indigo-950/20 p-2.5 pl-9 pr-2 text-slate-100 placeholder-slate-500 focus:border-indigo-400 focus:bg-slate-900/90 focus:outline-none transition"
                    />
                  </div>
                  <div className="relative col-span-1">
                    <input
                      type="number"
                      step="50"
                      min="100"
                      value={project.customSpoolWeightG || 1000}
                      onChange={e => setProject({ ...project, customSpoolWeightG: parseFloat(e.target.value) || 1000 })}
                      placeholder="1000"
                      title="Peso do carretel em gramas"
                      className="w-full text-sm font-semibold rounded-xl border border-white/10 bg-white/[0.04] p-2.5 pr-6 text-slate-100 placeholder-slate-500 focus:border-indigo-400 focus:outline-none transition text-right"
                    />
                    <span className="absolute right-2 top-2.5 text-xs text-slate-400 font-semibold">g</span>
                  </div>
                </div>

                <div className="flex items-center justify-between mt-1.5 gap-1 flex-wrap">
                  <span className="text-[10px] text-slate-400">Atalhos rápidos:</span>
                  <div className="flex gap-1">
                    {[79, 89, 99, 119, 139].map(val => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setProject({ ...project, customFilamentPriceR$: val })}
                        className={`px-1.5 py-0.5 rounded text-[10px] transition ${
                          activeFilamentPrice === val
                            ? 'bg-indigo-500 text-white font-bold'
                            : 'bg-white/5 hover:bg-white/10 text-slate-300'
                        }`}
                      >
                        R${val}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Quantidade de Peças Impressas por Mesa (Fatiador) */}
              <div className="sm:col-span-2 bg-gradient-to-r from-indigo-500/10 via-purple-500/10 to-slate-900/50 p-4 rounded-2xl border border-indigo-500/30">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-2.5">
                  <div>
                    <label className="text-xs font-bold text-white flex items-center gap-2">
                      <Layers className="w-4 h-4 text-indigo-400" />
                      <span>Quantidade de Peças Impressas por Mesa</span>
                      <span className="text-[10px] font-bold bg-indigo-500/20 text-indigo-300 px-2 py-0.5 rounded-full border border-indigo-500/30">
                        Divisor do Fatiador
                      </span>
                    </label>
                    <p className="text-[11px] text-slate-300 mt-0.5">
                      Informe quantas peças foram colocadas na mesa do fatiador. Os valores de filamento, tempo e energia totais serão divididos por essa quantidade para calcular o custo unitário exato de cada peça impressa.
                    </p>
                  </div>
                  
                  <div className="flex items-center gap-2 shrink-0 self-start sm:self-auto">
                    <button
                      type="button"
                      onClick={() => setProject({ ...project, piecesPerBed: Math.max(1, (project.piecesPerBed || 1) - 1) })}
                      className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 border border-white/10 text-white font-bold flex items-center justify-center transition"
                      title="Diminuir peças por mesa"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <div className="relative">
                      <input
                        type="number"
                        min="1"
                        step="1"
                        value={project.piecesPerBed || 1}
                        onChange={e => {
                          const val = parseInt(e.target.value) || 1;
                          setProject({ ...project, piecesPerBed: Math.max(1, val) });
                        }}
                        className="w-16 text-center text-sm font-black rounded-xl border border-indigo-500/40 bg-slate-950/90 p-1.5 text-indigo-300 focus:border-indigo-400 focus:outline-none transition shadow-inner"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setProject({ ...project, piecesPerBed: (project.piecesPerBed || 1) + 1 })}
                      className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 border border-white/10 text-white font-bold flex items-center justify-center transition"
                      title="Aumentar peças por mesa"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Atalhos rápidos de quantidade por mesa */}
                <div className="flex items-center gap-1.5 flex-wrap pt-2 border-t border-white/10">
                  <span className="text-[11px] text-slate-400 font-medium mr-1">Atalhos rápidos:</span>
                  {[1, 2, 3, 4, 6, 8, 10, 12, 16, 20].map(qty => (
                    <button
                      key={qty}
                      type="button"
                      onClick={() => setProject({ ...project, piecesPerBed: qty })}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
                        (project.piecesPerBed || 1) === qty
                          ? 'bg-indigo-500 text-white font-bold shadow-md shadow-indigo-500/30 border border-indigo-400/40'
                          : 'bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10'
                      }`}
                    >
                      {qty === 1 ? '1x (Individual)' : `${qty}x`}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  {(project.piecesPerBed || 1) > 1 ? 'Peso Total da Mesa com Suportes (gramas)' : 'Peso da Peça com Suportes (gramas)'}
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={project.filamentUsedGrams || ''}
                    onChange={e => setProject({ ...project, filamentUsedGrams: parseFloat(e.target.value) || 0 })}
                    placeholder="Ex: 110"
                    className="w-full text-sm font-semibold rounded-xl border border-white/10 bg-white/[0.04] p-2.5 pr-8 text-slate-100 placeholder-slate-500 focus:border-indigo-400 focus:bg-slate-900/80 focus:outline-none transition"
                  />
                  <span className="absolute right-3 top-2.5 text-xs text-slate-400 font-bold">g</span>
                </div>
                <p className="text-[11px] text-slate-400 mt-1">
                  {(project.piecesPerBed || 1) > 1 
                    ? `Total na mesa: ${project.filamentUsedGrams || 0}g ➔ ${results.effectiveFilamentWeightG.toFixed(1)}g por peça com perdas`
                    : 'Obtido na prévia do Cura, PrusaSlicer ou Bambu Studio'}
                </p>
              </div>

              {/* Tempo de Impressão */}
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  {(project.piecesPerBed || 1) > 1 ? 'Tempo Total de Impressão da Mesa' : 'Tempo de Impressão'}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <div className="relative">
                    <input
                      type="number"
                      min="0"
                      value={project.printTimeHours === 0 ? '' : project.printTimeHours}
                      placeholder="0"
                      onChange={e => setProject({ ...project, printTimeHours: parseInt(e.target.value) || 0 })}
                      className="w-full text-sm font-semibold rounded-xl border border-white/10 bg-white/[0.04] p-2 pr-6 text-slate-100 placeholder-slate-500 focus:border-indigo-400 focus:bg-slate-900/80 focus:outline-none transition"
                    />
                    <span className="absolute right-2.5 top-2 text-xs text-slate-400 font-medium">h</span>
                  </div>
                  <div className="relative">
                    <input
                      type="number"
                      min="0"
                      max="59"
                      value={project.printTimeMinutes === 0 ? '' : project.printTimeMinutes}
                      placeholder="0"
                      onChange={e => setProject({ ...project, printTimeMinutes: parseInt(e.target.value) || 0 })}
                      className="w-full text-sm font-semibold rounded-xl border border-white/10 bg-white/[0.04] p-2 pr-6 text-slate-100 placeholder-slate-500 focus:border-indigo-400 focus:bg-slate-900/80 focus:outline-none transition"
                    />
                    <span className="absolute right-2.5 top-2 text-xs text-slate-400 font-medium">min</span>
                  </div>
                </div>
                <p className="text-[11px] text-slate-400 mt-1">
                  {(project.piecesPerBed || 1) > 1 
                    ? `Total na mesa: ${project.printTimeHours}h ${project.printTimeMinutes}m ➔ ${formatHoursMinutes(results.totalPrintTimeHours)} por peça impressa`
                    : `Total: ${results.totalPrintTimeHours.toFixed(2)} horas de máquina`}
                </p>
              </div>

              {/* Taxa de Perda / Falha */}
              <div className="sm:col-span-2">
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-slate-300">
                    Taxa de Falha / Purga (%)
                  </label>
                  <span className="text-xs font-bold text-amber-400">
                    +{project.failureRatePercent}% ({results.effectiveFilamentWeightG.toFixed(1)}g por peça consumidos no cálculo)
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  {[3, 5, 8, 12, 15].map(pct => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => setProject({ ...project, failureRatePercent: pct })}
                      className={`flex-1 py-1.5 text-xs rounded-xl font-semibold transition ${
                        project.failureRatePercent === pct
                          ? 'bg-gradient-to-r from-indigo-500 to-purple-500 text-white font-bold shadow-md shadow-indigo-500/25 border border-indigo-400/40'
                          : 'bg-white/5 text-slate-300 hover:bg-white/10 border border-white/10'
                      }`}
                    >
                      {pct}%
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-slate-400 mt-1">Cobre perdas em suportes, brim, testes e falhas eventuais</p>
              </div>

              {/* Card de Divisão por Peça quando peças por mesa > 1 */}
              {(project.piecesPerBed || 1) > 1 && (
                <div className="sm:col-span-2 bg-indigo-950/40 border border-indigo-500/30 rounded-2xl p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-indigo-200 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                      <span>Divisão do Lote da Mesa ({project.piecesPerBed} Peças na Mesa)</span>
                    </span>
                    <span className="text-[11px] font-mono text-emerald-400 font-bold">
                      Custo de Produção: {formatCurrency(results.rawProductionCost)} / peça
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center text-xs">
                    <div className="bg-white/5 p-2 rounded-xl border border-white/5">
                      <p className="text-[10px] text-slate-400">Filamento / Peça</p>
                      <p className="font-bold text-slate-100 mt-0.5">{results.effectiveFilamentWeightG.toFixed(1)}g</p>
                      <p className="text-[10px] text-indigo-300">{formatCurrency(results.filamentCost)}</p>
                    </div>
                    <div className="bg-white/5 p-2 rounded-xl border border-white/5">
                      <p className="text-[10px] text-slate-400">Tempo / Peça</p>
                      <p className="font-bold text-slate-100 mt-0.5">{formatHoursMinutes(results.totalPrintTimeHours)}</p>
                      <p className="text-[10px] text-indigo-300">{formatCurrency(results.energyCost + results.machineTotalCost)} (maq+luz)</p>
                    </div>
                    <div className="bg-white/5 p-2 rounded-xl border border-white/5">
                      <p className="text-[10px] text-slate-400">Total da Mesa Completa</p>
                      <p className="font-bold text-amber-300 mt-0.5">{results.bedEffectiveFilamentWeightG.toFixed(1)}g</p>
                      <p className="text-[10px] text-amber-400 font-bold">{formatCurrency(results.bedProductionCost)}</p>
                    </div>
                  </div>

                  <p className="text-[11px] text-slate-400 text-center">
                    💡 O valor total utilizado no fatiador ({formatCurrency(results.bedProductionCost)}) foi dividido por {project.piecesPerBed} peças para gerar o custo exato de cada peça impressa.
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Section 2: Máquina, Consumo Elétrico & Depreciação */}
          <div className="bg-white/[0.04] backdrop-blur-xl rounded-3xl p-6 border border-white/10 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2 text-slate-100 font-bold">
                <Printer className="w-5 h-5 text-indigo-400" />
                <span>2. Máquina, Consumo Elétrico & Depreciação</span>
              </div>
              <span className="text-xs text-slate-400 font-mono">
                Custo Máquina + Energia: <strong className="text-indigo-300">{formatCurrency(results.energyCost + results.machineTotalCost)}</strong>
                {(project.piecesPerBed || 1) > 1 && <span className="text-slate-400 font-normal"> / peça</span>}
              </span>
            </div>

            {/* Lista dos 3 Cards: Máquina, Consumo Elétrico e Desgaste (um abaixo do outro de forma bem organizada) */}
            <div className="flex flex-col gap-4">
              {/* Card 1: Impressora 3D */}
              <div className="bg-white/[0.03] hover:bg-white/[0.04] border border-white/10 rounded-2xl p-4 md:p-5 transition-all shadow-sm">
                <div className="flex items-center justify-between gap-2 pb-3 mb-3.5 border-b border-white/10 flex-wrap">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-indigo-500/15 border border-indigo-500/30 text-indigo-400 flex items-center justify-center shrink-0">
                      <Printer className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="text-xs sm:text-sm font-bold text-white">Impressora 3D</h4>
                      <p className="text-[11px] text-slate-400">Equipamento selecionado & dados técnicos nominais</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-semibold text-indigo-300 bg-indigo-500/10 border border-indigo-500/20 px-2.5 py-1 rounded-full shrink-0 flex items-center gap-1.5">
                      <Zap className="w-3.5 h-3.5 text-amber-400" />
                      {currentPrinter?.powerWatts || 200}W de potência
                    </span>
                    <button
                      type="button"
                      onClick={handleGoToSettingsPrintersFilaments}
                      className="text-indigo-400 hover:text-indigo-300 font-semibold flex items-center gap-1 transition text-xs px-2.5 py-1 rounded-xl bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-500/20 cursor-pointer"
                      title="Configurar ou cadastrar novas impressoras 3D"
                    >
                      <span>+ Cadastrar Impressora</span>
                      {!hasActivePlan && <Lock className="w-3 h-3 text-amber-400" />}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                  <div className="md:col-span-7 space-y-1.5">
                    <label className="block text-[11px] font-semibold text-slate-300">
                      Modelo da Impressora Selecionada:
                    </label>
                    <select
                      value={project.selectedPrinterId}
                      onChange={e => setProject({ ...project, selectedPrinterId: e.target.value })}
                      className="w-full text-xs font-medium rounded-xl border border-white/10 bg-slate-900/90 p-3 text-slate-100 focus:border-indigo-400 focus:outline-none transition backdrop-blur-md shadow-inner"
                    >
                      {(Object.entries(printerGroups) as [string, PrinterType[]][]).map(([brand, list]) => list.length > 0 && (
                        <optgroup key={brand} label={`─── ${brand} (${list.length}) ───`} className="bg-slate-950 text-indigo-300 font-bold">
                          {list.map(printer => (
                            <option key={printer.id} value={printer.id} className="bg-slate-900 text-slate-100 font-normal">
                              {printer.name} • {printer.powerWatts}W ({formatCurrency((printer.powerWatts / 1000) * project.energyCostKwh)}/h de energia)
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </div>

                  <div className="md:col-span-5 p-3 rounded-xl bg-slate-900/70 border border-white/5 grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-[10px] text-slate-400 block">Consumo Elétrico/h:</span>
                      <span className="font-bold text-amber-300 text-[11px]">
                        {formatCurrency(((currentPrinter?.powerWatts || 200) / 1000) * project.energyCostKwh)}/h
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block">Desgaste Ref. (peças):</span>
                      <span className="font-bold text-slate-200 text-[11px]">
                        {formatCurrency(currentPrinter?.maintenanceCostPerHourR$ || 0.50)}/h
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block">Preço de Aquisição:</span>
                      <span className="font-semibold text-slate-300 text-[11px]">
                        {formatCurrency(printerPurchasePrice)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block">Vida Útil Estimada:</span>
                      <span className="font-semibold text-slate-300 text-[11px]">
                        {printerLifespanHours.toLocaleString('pt-BR')} horas
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Card 2: Consumo Elétrico */}
              <div className="bg-white/[0.03] hover:bg-white/[0.04] border border-white/10 rounded-2xl p-4 md:p-5 transition-all shadow-sm">
                <div className="flex items-center justify-between gap-2 pb-3 mb-3.5 border-b border-white/10 flex-wrap">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center shrink-0">
                      <Zap className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="text-xs sm:text-sm font-bold text-white">Consumo Elétrico & Tarifa</h4>
                      <p className="text-[11px] text-slate-400">Tarifa por kWh (médias ANEEL por Estado ou valor personalizado)</p>
                    </div>
                  </div>
                  <span className="text-[11px] font-semibold text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1 rounded-full shrink-0 flex items-center gap-1.5">
                    {project.energyState || 'SP'} • {formatCurrency(project.energyCostKwh)} / kWh
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                  <div className="md:col-span-7 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                          Estado (Tarifas Médias ANEEL):
                        </label>
                        <select
                          value={project.energyState || 'SP'}
                          onChange={e => {
                            const selectedUf = e.target.value;
                            const foundState = BRAZILIAN_STATES_ENERGY.find(s => s.uf === selectedUf);
                            setProject({
                              ...project,
                              energyState: selectedUf,
                              energyCostKwh: foundState ? foundState.rateKwh : project.energyCostKwh
                            });
                          }}
                          className="w-full text-xs font-medium rounded-xl border border-white/10 bg-slate-900/90 p-2.5 text-slate-100 focus:border-indigo-400 focus:outline-none transition cursor-pointer shadow-inner"
                        >
                          {BRAZILIAN_STATES_ENERGY.map(st => (
                            <option key={st.uf} value={st.uf} className="bg-slate-900 text-slate-100">
                              {st.name} ({st.uf}) — R$ {st.rateKwh.toFixed(2)}/kWh
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                          Tarifa de Energia (R$ / kWh):
                        </label>
                        <div className="relative">
                          <span className="absolute left-3 top-2.5 text-xs text-slate-400 font-bold">R$</span>
                          <input
                            type="number"
                            step="0.01"
                            min="0.10"
                            value={project.energyCostKwh}
                            onChange={e => setProject({ ...project, energyCostKwh: parseFloat(e.target.value) || 0 })}
                            className="w-full text-xs font-semibold rounded-xl border border-white/10 bg-slate-900/90 p-2.5 pl-9 pr-14 text-slate-100 focus:border-indigo-400 focus:outline-none transition shadow-inner"
                          />
                          <span className="absolute right-3 top-2.5 text-xs text-slate-400 font-medium">/ kWh</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 text-[11px] flex-wrap pt-1">
                      <span className="text-slate-400 font-medium">Atalhos de tarifas:</span>
                      <button
                        type="button"
                        onClick={() => {
                          const sp = BRAZILIAN_STATES_ENERGY.find(s => s.uf === 'SP');
                          setProject({ ...project, energyState: 'SP', energyCostKwh: sp?.rateKwh || 0.86 });
                        }}
                        className={`px-2 py-1 rounded-lg transition font-medium cursor-pointer text-xs ${
                          (project.energyState === 'SP' || !project.energyState) && project.energyCostKwh === 0.86
                            ? 'bg-indigo-600 text-white font-bold shadow-sm'
                            : 'bg-white/5 hover:bg-white/10 text-slate-300'
                        }`}
                      >
                        SP (R$ 0,86)
                      </button>
                      <button
                        type="button"
                        onClick={() => setProject({ ...project, energyCostKwh: 0.72 })}
                        className="px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 transition cursor-pointer text-xs"
                      >
                        Verde (R$ 0,72)
                      </button>
                      <button
                        type="button"
                        onClick={() => setProject({ ...project, energyCostKwh: 0.85 })}
                        className="px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 transition cursor-pointer text-xs"
                      >
                        Média BR (R$ 0,85)
                      </button>
                      <button
                        type="button"
                        onClick={() => setProject({ ...project, energyCostKwh: 0.98 })}
                        className="px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 transition cursor-pointer text-xs"
                      >
                        Vermelha (R$ 0,98)
                      </button>
                      <button
                        type="button"
                        onClick={() => setProject({ ...project, energyCostKwh: 1.15 })}
                        className="px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 transition cursor-pointer text-xs"
                      >
                        Pico (R$ 1,15)
                      </button>
                    </div>
                  </div>

                  <div className="md:col-span-5 p-3.5 rounded-xl bg-slate-900/70 border border-white/5 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">Custo de energia por hora:</span>
                      <span className="font-bold text-amber-300 text-xs">{formatCurrency(results.energyCostPerHour)}/h</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">Energia consumida na peça:</span>
                      <span className="font-bold text-slate-200 text-xs">{results.energyKwhConsumed.toFixed(3)} kWh</span>
                    </div>
                    <div className="flex items-center justify-between pt-1.5 border-t border-white/5">
                      <span className="text-slate-300 font-semibold">Total elétrico na peça:</span>
                      <span className="font-extrabold text-emerald-400 text-sm">{formatCurrency(results.energyCost)}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Card 3: Desgaste e Depreciação da Máquina (Inserção Manual + Balão Informativo) */}
              <div className="bg-white/[0.03] hover:bg-white/[0.04] border border-white/10 rounded-2xl p-4 md:p-5 transition-all shadow-sm">
                <div className="flex items-center justify-between gap-2 pb-3 mb-3.5 border-b border-white/10 flex-wrap">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-400 flex items-center justify-center shrink-0">
                      <Wrench className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="text-xs sm:text-sm font-bold text-white">Desgaste da Máquina</h4>
                        <button
                          type="button"
                          onClick={() => setShowDepreciationBalloon(!showDepreciationBalloon)}
                          title={showDepreciationBalloon ? "Ocultar balão de sugestão" : "Ver balão informativo com sugestão medida"}
                          className="text-cyan-400 hover:text-cyan-300 transition cursor-pointer flex items-center gap-1 text-[11px] font-semibold bg-cyan-500/10 hover:bg-cyan-500/20 px-2 py-0.5 rounded-md border border-cyan-500/20"
                        >
                          <Info className="w-3.5 h-3.5" />
                          <span>{showDepreciationBalloon ? "Ocultar Balão" : "Ver Balão Informativo"}</span>
                        </button>
                      </div>
                      <p className="text-[11px] text-slate-400">Inserção manual por peça impressa (sem cobrança oculta obrigatória)</p>
                    </div>
                  </div>
                  <span className="text-[11px] font-semibold text-cyan-300 bg-cyan-500/10 border border-cyan-500/20 px-2.5 py-1 rounded-full shrink-0">
                    {formatCurrency(results.depreciationCost)} / peça
                  </span>
                </div>

                {/* BALÃO INFORMATIVO COM SUGESTÃO MEDIDA COM BASE NA UTILIZAÇÃO DA IMPRESSORA */}
                {showDepreciationBalloon && (
                  <div className="relative mb-4 bg-gradient-to-br from-cyan-950/80 via-slate-900/95 to-indigo-950/60 border border-cyan-500/35 rounded-2xl p-3.5 sm:p-4 shadow-xl shadow-cyan-950/40 text-xs">
                    {/* Ponta / Cauda do Balão Informativo */}
                    <div className="absolute -top-1.5 left-8 w-3 h-3 bg-cyan-950 border-l border-t border-cyan-500/35 rotate-45 transform pointer-events-none" />

                    <div className="flex items-center justify-between gap-2 mb-2.5 flex-wrap">
                      <div className="flex items-center gap-2 text-cyan-300 font-bold text-xs">
                        <Sparkles className="w-4 h-4 text-cyan-400 shrink-0" />
                        <span>Balão Informativo: Sugestão Medida com Base na Utilização da Máquina</span>
                      </div>
                      <span className="text-[10px] font-extrabold text-cyan-200 bg-cyan-500/20 border border-cyan-500/30 px-2 py-0.5 rounded-lg shrink-0">
                        Sugestão: {formatCurrency(suggestedPieceDepreciation)}
                      </span>
                    </div>

                    <p className="text-xs text-slate-300 leading-relaxed mb-3">
                      Com base na impressora <strong className="text-white font-bold">{currentPrinter?.name || 'Selecionada'}</strong> e no tempo de utilização de <strong className="text-cyan-300 font-bold">{results.totalPrintTimeHours.toFixed(2)} horas</strong> nesta peça:
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 bg-slate-950/85 rounded-xl p-3 border border-white/5 text-[11px]">
                      <div>
                        <span className="text-slate-400 block text-[10px]">Depreciação de Aquisição:</span>
                        <span className="text-slate-200 font-bold text-xs">{formatCurrency(hourlyAmortization)}/h</span>
                        <span className="text-[9.5px] text-slate-400 block mt-0.5">
                          {formatCurrency(printerPurchasePrice)} ÷ {printerLifespanHours.toLocaleString('pt-BR')}h
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px]">Desgaste Ref. (Bicos/Peças):</span>
                        <span className="text-slate-200 font-bold text-xs">{formatCurrency(hourlyMaintenanceRef)}/h</span>
                        <span className="text-[9.5px] text-slate-400 block mt-0.5">preventiva estimada</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px]">Taxa Horária Medida Total:</span>
                        <span className="text-cyan-300 font-extrabold text-xs">{formatCurrency(totalHourlyDepreciationWearRate)}/h</span>
                        <span className="text-[9.5px] text-emerald-400 font-semibold block mt-0.5">
                          × {results.totalPrintTimeHours.toFixed(2)}h = {formatCurrency(suggestedPieceDepreciation)}
                        </span>
                      </div>
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-3 flex-wrap">
                      <span className="text-[11px] text-slate-300">
                        Valor sugerido medido para esta peça: <strong className="text-emerald-400 font-extrabold text-sm">{formatCurrency(suggestedPieceDepreciation)}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => setProject({ ...project, customDepreciationCostR$: suggestedPieceDepreciation })}
                        className="py-1.5 px-3.5 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-500 hover:from-cyan-400 hover:to-indigo-400 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-1.5 shadow-md shadow-cyan-500/20 transition cursor-pointer active:scale-[0.98]"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Aplicar Sugestão Medida ({formatCurrency(suggestedPieceDepreciation)})</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Campo Manual de Inserção do Valor e Atalhos Rápidos */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                  <div className="md:col-span-6 space-y-1.5">
                    <label className="block text-[11px] font-semibold text-slate-300">
                      Custo Manual de Desgaste (R$ por peça):
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-2.5 text-xs text-slate-400 font-bold">R$</span>
                      <input
                        type="number"
                        step="0.05"
                        min="0"
                        value={project.customDepreciationCostR$ ? project.customDepreciationCostR$ : ''}
                        onChange={e => setProject({
                          ...project,
                          customDepreciationCostR$: e.target.value === '' ? 0 : Math.max(0, parseFloat(e.target.value) || 0)
                        })}
                        placeholder="0.00"
                        className="w-full text-xs font-semibold rounded-xl border border-cyan-500/40 bg-slate-900/90 p-2.5 pl-9 pr-16 text-slate-100 placeholder-slate-500 focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400 focus:outline-none transition shadow-inner"
                      />
                      <span className="absolute right-3 top-2.5 text-xs text-slate-400 font-medium">na peça</span>
                    </div>
                    <p className="text-[10.5px] text-slate-400">
                      Insira o valor que desejar. Se mantiver 0, nenhum custo de máquina será cobrado.
                    </p>
                  </div>

                  <div className="md:col-span-6 space-y-1.5">
                    <span className="block text-[11px] font-semibold text-slate-300">
                      Atalhos Rápidos:
                    </span>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {[0, 0.5, 1, 2].map(val => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => setProject({ ...project, customDepreciationCostR$: val })}
                          className={`px-2.5 py-1 rounded-lg transition cursor-pointer text-xs ${
                            (project.customDepreciationCostR$ || 0) === val
                              ? 'bg-cyan-500 text-slate-950 font-bold shadow-sm'
                              : 'bg-white/5 hover:bg-white/10 text-slate-300'
                          }`}
                        >
                          {val === 0 ? 'R$ 0,00' : `R$ ${val.toFixed(2).replace('.', ',')}`}
                        </button>
                      ))}
                      {currentPrinter && (
                        <button
                          type="button"
                          onClick={() => setProject({ ...project, customDepreciationCostR$: suggestedPieceDepreciation })}
                          title={`Usar valor medido sugerido (${formatCurrency(suggestedPieceDepreciation)})`}
                          className="px-2.5 py-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/30 font-semibold transition cursor-pointer flex items-center gap-1 text-xs"
                        >
                          <Sparkles className="w-3 h-3" />
                          <span>Sugerir R$ {suggestedPieceDepreciation.toFixed(2).replace('.', ',')}</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Painel Detalhado de Cálculo de Consumo e Tarifa de Energia (Com Blur no Plano Gratuito) */}
            <div className="relative rounded-2xl overflow-hidden group">
              <div
                className={`rounded-2xl p-4 border border-amber-500/20 bg-gradient-to-br from-amber-500/10 via-slate-900/40 to-slate-900/60 backdrop-blur-md transition-all duration-300 ${
                  !hasActivePlan ? 'filter blur-[5px] select-none opacity-40 pointer-events-none' : ''
                }`}
              >
                <div className="flex items-center justify-between mb-3 border-b border-white/10 pb-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
                    <Zap className="w-4 h-4 text-amber-400" />
                    <span>Consumo Elétrico em Tempo Real da Peça</span>
                    {hasActivePlan && (
                      <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-bold text-[9px] border border-amber-500/30 flex items-center gap-1">
                        <Sparkles className="w-2.5 h-2.5" /> PRO
                      </span>
                    )}
                  </div>
                  <span className="text-xs font-mono font-bold text-amber-300">
                    Total Energia: {formatCurrency(results.energyCost)}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center text-xs">
                  <div className="bg-slate-900/60 rounded-xl p-2.5 border border-white/5">
                    <span className="text-slate-400 block text-[10px] uppercase tracking-wider font-semibold">Potência Nominal</span>
                    <span className="font-bold text-slate-100 text-sm">{currentPrinter?.powerWatts || 200} W</span>
                    <span className="text-[10px] text-slate-400 block mt-0.5">{((currentPrinter?.powerWatts || 200) / 1000).toFixed(2)} kW</span>
                  </div>
                  <div className="bg-slate-900/60 rounded-xl p-2.5 border border-white/5">
                    <span className="text-slate-400 block text-[10px] uppercase tracking-wider font-semibold">Tempo de Impressão</span>
                    <span className="font-bold text-slate-100 text-sm">{results.totalPrintTimeHours.toFixed(2)} horas</span>
                    <span className="text-[10px] text-slate-400 block mt-0.5">
                      {(project.piecesPerBed || 1) > 1 
                        ? `por peça (${project.printTimeHours}h ${project.printTimeMinutes}m total mesa)` 
                        : `${project.printTimeHours}h ${project.printTimeMinutes}min`}
                    </span>
                  </div>
                  <div className="bg-slate-900/60 rounded-xl p-2.5 border border-white/5">
                    <span className="text-slate-400 block text-[10px] uppercase tracking-wider font-semibold">Energia Consumida</span>
                    <span className="font-bold text-amber-300 text-sm">{results.energyKwhConsumed.toFixed(3)} kWh</span>
                    <span className="text-[10px] text-slate-400 block mt-0.5">nesta peça</span>
                  </div>
                  <div className="bg-slate-900/60 rounded-xl p-2.5 border border-white/5">
                    <span className="text-slate-400 block text-[10px] uppercase tracking-wider font-semibold">Tarifa Elétrica</span>
                    <span className="font-bold text-emerald-400 text-sm">{formatCurrency(project.energyCostKwh)}</span>
                    <span className="text-[10px] text-slate-400 block mt-0.5">por cada kWh</span>
                  </div>
                </div>

                {/* Linha de resumo da fórmula de energia */}
                <div className="mt-3 pt-2 border-t border-white/10 flex items-center justify-between flex-wrap gap-2 text-[11px] text-slate-300">
                  <span className="text-slate-400">
                    Fórmula: ({currentPrinter?.powerWatts || 200}W ÷ 1.000) × {results.totalPrintTimeHours.toFixed(2)}h = <strong className="text-amber-300">{results.energyKwhConsumed.toFixed(3)} kWh</strong> × {formatCurrency(project.energyCostKwh)}
                  </span>
                  <span className="text-slate-300 font-semibold">
                    Custo elétrico por hora de impressão: <strong className="text-amber-300">{formatCurrency(results.energyCostPerHour)}/h</strong>
                  </span>
                </div>
              </div>

              {/* Overlay de Bloqueio PRO com Blur */}
              {!hasActivePlan && (
                <div
                  onClick={() => onOpenRestrictedFeature?.('Consumo Elétrico em Tempo Real')}
                  className="absolute inset-0 z-20 flex flex-col items-center justify-center p-4 bg-slate-950/75 backdrop-blur-[2px] rounded-2xl border border-amber-500/30 text-center cursor-pointer hover:bg-slate-950/85 transition"
                >
                  <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-amber-500/20 to-orange-500/20 border border-amber-500/40 text-amber-300 flex items-center justify-center mb-1.5 shadow-lg shadow-amber-500/10">
                    <Lock className="w-4 h-4" />
                  </div>
                  <span className="text-xs font-black text-white mb-0.5 tracking-tight flex items-center gap-1.5">
                    <span>Consumo Elétrico em Tempo Real</span>
                    <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-bold text-[9px] border border-amber-500/30">
                      PRO
                    </span>
                  </span>
                  <p className="text-[11px] text-slate-300 max-w-sm mb-2.5 leading-relaxed">
                    Acompanhe em tempo real a potência em Watts, kWh consumidos na peça e custo exato por hora com a tarifa elétrica configurada.
                  </p>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenRestrictedFeature?.('Consumo Elétrico em Tempo Real');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black text-[11px] shadow-lg shadow-amber-500/20 transition transform active:scale-95"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Desbloquear na Versão PRO</span>
                  </button>
                </div>
              )}
            </div>

            {/* Quick breakdown metrics of machine wear & energy */}
            <div className="bg-white/[0.03] p-3.5 rounded-2xl grid grid-cols-3 gap-2 text-center text-xs border border-white/10 backdrop-blur-md">
              <div className="flex flex-col items-center justify-center">
                <span className="text-slate-400 block text-[10px] uppercase tracking-wider font-semibold">Energia da Peça</span>
                <span className="font-bold text-amber-300 text-sm mt-0.5">{formatCurrency(results.energyCost)}</span>
                <span className="text-[10px] text-slate-500 block mt-0.5">consumo elétrico</span>
              </div>
              <div className="flex flex-col items-center justify-center">
                <span className="text-slate-400 block text-[10px] uppercase tracking-wider font-semibold">Desgaste Máquina</span>
                <span className="font-bold text-cyan-300 text-sm mt-0.5">{formatCurrency(results.depreciationCost)}</span>
                <span className="text-[10px] text-slate-400 block mt-0.5">manual na peça</span>
              </div>
              <div className="flex flex-col items-center justify-center">
                <span className="text-slate-400 block text-[10px] uppercase tracking-wider font-semibold">Total Máquina + Luz</span>
                <span className="font-bold text-slate-100 text-sm mt-0.5">{formatCurrency(results.energyCost + results.depreciationCost)}</span>
                <span className="text-[10px] text-slate-500 block mt-0.5">custo de máquina/peça</span>
              </div>
            </div>
          </div>

          {/* Section 3: Mão de Obra & Pós-processamento */}
          <div className="bg-white/[0.04] backdrop-blur-xl rounded-3xl p-6 border border-white/10 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2 text-slate-100 font-bold">
                <Wrench className="w-5 h-5 text-indigo-400" />
                <span>3. Mão de Obra & Pós-processamento</span>
              </div>
              <span className="text-xs text-slate-400 font-mono">
                Custo: <strong className="text-indigo-300">{formatCurrency(results.totalLaborCost)}</strong>
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Preparação & Fatiamento
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min="0"
                    value={project.prepTimeMinutes === 0 ? '' : project.prepTimeMinutes}
                    placeholder="0"
                    onChange={e => setProject({ ...project, prepTimeMinutes: parseInt(e.target.value) || 0 })}
                    className="w-full text-sm font-semibold rounded-xl border border-white/10 bg-white/[0.04] p-2.5 pr-9 text-slate-100 placeholder-slate-500 focus:border-indigo-400 focus:bg-slate-900/80 focus:outline-none transition"
                  />
                  <span className="absolute right-3 top-2.5 text-xs text-slate-400">min</span>
                </div>
                <p className="text-[10px] text-slate-400 mt-1">Limpar mesa, fatiar modelo</p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Pós-processamento
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min="0"
                    value={project.postProcessTimeMinutes === 0 ? '' : project.postProcessTimeMinutes}
                    placeholder="0"
                    onChange={e => setProject({ ...project, postProcessTimeMinutes: parseInt(e.target.value) || 0 })}
                    className="w-full text-sm font-semibold rounded-xl border border-white/10 bg-white/[0.04] p-2.5 pr-9 text-slate-100 placeholder-slate-500 focus:border-indigo-400 focus:bg-slate-900/80 focus:outline-none transition"
                  />
                  <span className="absolute right-3 top-2.5 text-xs text-slate-400">min</span>
                </div>
                <p className="text-[10px] text-slate-400 mt-1">Tirar suportes, lixar, montar</p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Sua Hora de Trabalho
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-xs text-slate-400 font-bold">R$</span>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={project.hourlyLaborRateR$ ? project.hourlyLaborRateR$ : ''}
                    placeholder="0.00"
                    onChange={e => setProject({ ...project, hourlyLaborRateR$: parseFloat(e.target.value) || 0 })}
                    className="w-full text-sm font-semibold rounded-xl border border-white/10 bg-white/[0.04] p-2.5 pl-9 text-slate-100 placeholder-slate-500 focus:border-indigo-400 focus:bg-slate-900/80 focus:outline-none transition"
                  />
                </div>
                <p className="text-[10px] text-slate-400 mt-1">Ex: R$ 25,00 a R$ 40,00/h</p>
              </div>
            </div>
          </div>

          {/* Section 4: Embalagem & Custos Extras */}
          <div className="bg-white/[0.04] backdrop-blur-xl rounded-3xl p-6 border border-white/10 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2 text-slate-100 font-bold">
                <Package className="w-5 h-5 text-indigo-400" />
                <span>4. Embalagem & Insumos Extras</span>
              </div>
              <span className="text-xs text-slate-400 font-mono">
                Total: <strong className="text-indigo-300">{formatCurrency(results.extraCostsTotal)}</strong>
              </span>
            </div>

            <div className="space-y-2">
              {project.extraCosts.map(item => (
                <div key={item.id} className="flex items-center justify-between p-3 bg-white/[0.03] rounded-2xl border border-white/10 text-xs backdrop-blur-md">
                  <span className="font-medium text-slate-200">{item.name}</span>
                  <div className="flex items-center gap-3">
                    <span className="font-bold text-white">{formatCurrency(item.costR$)}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveExtraCost(item.id)}
                      className="text-slate-400 hover:text-rose-400 transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Add extra cost form */}
            <form onSubmit={handleAddExtraCost} className="flex gap-2 pt-1">
              <input
                type="text"
                value={newExtraName}
                onChange={e => setNewExtraName(e.target.value)}
                placeholder="Item extra (ex: Ímã de neodímio, parafusos)"
                className="flex-1 text-xs font-medium rounded-xl border border-white/10 bg-white/[0.04] p-2.5 text-slate-100 placeholder-slate-500 focus:border-indigo-400 focus:bg-slate-900/80 focus:outline-none transition"
              />
              <div className="relative w-28">
                <span className="absolute left-2.5 top-2.5 text-xs text-slate-400 font-bold">R$</span>
                <input
                  type="text"
                  value={newExtraCost}
                  onChange={e => setNewExtraCost(e.target.value)}
                  placeholder="0,00"
                  className="w-full text-xs font-semibold rounded-xl border border-white/10 bg-white/[0.04] p-2.5 pl-7 text-slate-100 placeholder-slate-500 focus:border-indigo-400 focus:bg-slate-900/80 focus:outline-none transition"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 bg-gradient-to-r from-indigo-500 to-purple-500 hover:from-indigo-400 hover:to-purple-400 text-white rounded-xl text-xs font-semibold flex items-center gap-1 transition shadow-lg shadow-indigo-500/20"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </form>
          </div>

          {/* Section 5: Markup sobre o Custo & Impostos */}
          <div className="bg-white/[0.04] backdrop-blur-xl rounded-3xl p-6 border border-white/10 shadow-xl space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-3">
              <div className="flex items-center gap-2 text-slate-100 font-bold">
                <TrendingUp className="w-5 h-5 text-indigo-400" />
                <span>5. Markup de Venda & Impostos</span>
              </div>
              <div className="flex items-center gap-1.5 bg-black/40 p-1 rounded-xl border border-white/10 text-xs">
                <button
                  type="button"
                  onClick={() => setProject({ ...project, pricingModel: 'markup' })}
                  className={`px-3 py-1 rounded-lg font-bold transition ${
                    (project.pricingModel || 'markup') === 'markup'
                      ? 'bg-indigo-500 text-white shadow-sm'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Markup Multiplicador
                </button>
                <button
                  type="button"
                  onClick={() => setProject({ ...project, pricingModel: 'margin' })}
                  className={`px-3 py-1 rounded-lg font-bold transition ${
                    project.pricingModel === 'margin'
                      ? 'bg-indigo-500 text-white shadow-sm'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Margem Líquida %
                </button>
              </div>
            </div>

            <div className="space-y-4">
              {(project.pricingModel || 'markup') === 'markup' ? (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <div>
                      <span className="text-xs font-semibold text-slate-200">Markup sobre o Custo Real</span>
                      <p className="text-[11px] text-slate-400">Multiplica o custo direto de produção para gerar preços realistas de mercado</p>
                    </div>
                    <div className="text-right">
                      <span className="text-base font-black text-indigo-300">
                        {project.markupPercent ?? 100}%
                      </span>
                      <span className="text-xs font-bold text-amber-400 ml-1.5">
                        ({(1 + ((project.markupPercent ?? 100) / 100)).toFixed(1)}x Custo)
                      </span>
                    </div>
                  </div>

                  <input
                    type="range"
                    min="20"
                    max="300"
                    step="5"
                    value={project.markupPercent ?? 100}
                    onChange={e => setProject({ ...project, markupPercent: parseInt(e.target.value) || 100 })}
                    className="w-full accent-indigo-500 cursor-pointer h-2 bg-white/10 rounded-lg"
                  />

                  {/* Preset quick buttons for Markup */}
                  <div className="flex items-center gap-1.5 flex-wrap pt-2">
                    {[
                      { pct: 50, mult: '1.5x', label: 'Atacado / B2B' },
                      { pct: 80, mult: '1.8x', label: 'Competitivo' },
                      { pct: 100, mult: '2.0x (Dobro)', label: 'Padrão Maker' },
                      { pct: 150, mult: '2.5x', label: 'Peça Trabalhada' },
                      { pct: 200, mult: '3.0x (Triplo)', label: 'Design / Pintura' },
                      { pct: 300, mult: '4.0x', label: 'Exclusivo' },
                    ].map(preset => (
                      <button
                        key={preset.pct}
                        type="button"
                        onClick={() => setProject({ ...project, markupPercent: preset.pct })}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
                          (project.markupPercent ?? 100) === preset.pct
                            ? 'bg-indigo-500 text-white font-bold shadow-md shadow-indigo-500/30 border border-indigo-400/40'
                            : 'bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10'
                        }`}
                        title={preset.label}
                      >
                        +{preset.pct}% ({preset.mult})
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-slate-300">Margem Desejada no Bolso (%)</span>
                    <span className="text-sm font-extrabold text-white">{project.desiredProfitMarginPercent}%</span>
                  </div>
                  <input
                    type="range"
                    min="15"
                    max="70"
                    step="1"
                    value={project.desiredProfitMarginPercent}
                    onChange={e => setProject({ ...project, desiredProfitMarginPercent: parseInt(e.target.value) || 30 })}
                    className="w-full accent-indigo-500 cursor-pointer h-2 bg-white/10 rounded-lg"
                  />
                  <div className="flex justify-between text-[10px] text-slate-400 mt-1 font-mono">
                    <span>15% (Baixa)</span>
                    <span>35% (Padrão)</span>
                    <span>50% (Criativo)</span>
                    <span>70% (Exclusivo)</span>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Imposto sobre Venda (%)
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      max="30"
                      value={project.taxPercent ? project.taxPercent : ''}
                      placeholder="0"
                      onChange={e => setProject({ ...project, taxPercent: parseFloat(e.target.value) || 0 })}
                      className="w-full text-sm font-semibold rounded-xl border border-white/10 bg-white/[0.04] p-2 pr-7 text-slate-100 placeholder-slate-500 focus:border-indigo-400 focus:bg-slate-900/80 focus:outline-none transition"
                    />
                    <span className="absolute right-3 top-2 text-xs text-slate-400 font-bold">%</span>
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1">Ex: MEI fixo (0%), Simples Nacional (~4% a 6%)</p>
                </div>

                <div className="bg-indigo-950/40 p-3.5 rounded-2xl border border-indigo-500/30 text-xs backdrop-blur-md flex flex-col justify-between">
                  <div>
                    <span className="text-[11px] font-bold text-indigo-300 block mb-1">
                      {(project.pricingModel || 'markup') === 'markup' ? 'Lucro Líquido no PIX (com Markup):' : 'Lucro Limpo Estimado:'}
                    </span>
                    <span className="text-base font-extrabold text-emerald-400 block">
                      {formatCurrency(results.profitInDirectPix)} por peça
                    </span>
                  </div>
                  <span className="text-[10px] text-slate-400 mt-1 block">
                    No pedido ({project.batchQuantity}x): {formatCurrency(results.profitInDirectPix * project.batchQuantity)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Dynamic Results & Pricing Matrix (5 cols on lg) */}
        <div className="lg:col-span-5 space-y-5">
          
          {/* Main Price Card */}
          <div className="bg-slate-900/60 backdrop-blur-2xl text-white rounded-3xl p-6 shadow-2xl border border-white/10 relative overflow-hidden">
            {/* Ambient glow */}
            <div className="absolute -top-10 -right-10 w-56 h-56 bg-indigo-500/15 rounded-full blur-3xl pointer-events-none" />
            <div className="absolute -bottom-10 -left-10 w-56 h-56 bg-purple-500/10 rounded-full blur-3xl pointer-events-none" />

            <div className="flex items-center justify-between mb-2 relative z-10">
              <div className="flex items-center gap-2">
                <span className="text-xs uppercase font-bold tracking-wider text-indigo-300 bg-indigo-500/20 px-3 py-1 rounded-full border border-indigo-500/30">
                  Precificação Inteligente
                </span>
                <span className="text-[11px] text-slate-400 hidden sm:inline">
                  (Custo Real &amp; Markup Separados)
                </span>
              </div>
              <span className="text-xs text-slate-400 font-mono">
                {results.totalPrintTimeHours.toFixed(1)}h de impressão
              </span>
            </div>

            {/* 1. CUSTO REAL DE FABRICAÇÃO (SEPARADO) */}
            <div className="bg-slate-950/70 rounded-2xl p-4 border border-slate-700/60 relative z-10 space-y-3 shadow-sm">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-lg bg-slate-800 text-slate-300 flex items-center justify-center text-xs font-bold border border-slate-700">
                    1
                  </div>
                  <div>
                    <span className="text-xs font-bold text-slate-200 block">Custo Real de Fabricação (Unitário)</span>
                    <span className="text-[10px] text-slate-400">Total gasto na fabricação direta (sem lucro ou markup)</span>
                  </div>
                </div>
                {(project.piecesPerBed || 1) > 1 && (
                  <span className="text-[10px] font-bold text-indigo-300 bg-indigo-500/20 px-2 py-0.5 rounded-full border border-indigo-500/30">
                    {project.piecesPerBed} pçs/mesa
                  </span>
                )}
              </div>

              <div className="flex items-baseline gap-2">
                <span className="text-3xl sm:text-4xl font-black tracking-tight text-white">
                  {formatCurrency(results.totalUnitCost)}
                </span>
                <span className="text-xs text-slate-400 font-medium">/ peça</span>
                {project.batchQuantity > 1 && (
                  <span className="text-xs text-slate-400 ml-1">
                    ({formatCurrency(results.batchTotalCost)} total no pedido {project.batchQuantity}x)
                  </span>
                )}
              </div>

              {(project.piecesPerBed || 1) > 1 && (
                <p className="text-[11px] text-indigo-300/90">
                  Mesa fatiada: {formatCurrency(results.bedProductionCost)} ({results.bedEffectiveFilamentWeightG.toFixed(1)}g / {formatHoursMinutes(results.bedPrintTimeHours)})
                </p>
              )}

              {/* Visual Cost Stacked Bar */}
              <div className="space-y-1.5 pt-1">
                <div className="flex justify-between text-[10px] text-slate-400 font-medium">
                  <span>Composição do Custo Real</span>
                  <span>100% Produção</span>
                </div>
                <div className="h-2 w-full bg-white/10 rounded-full flex overflow-hidden border border-white/5">
                  <div style={{ width: `${pctFilament}%` }} className="bg-blue-500 transition-all" title={`Filamento: ${formatPercent(pctFilament)}`} />
                  <div style={{ width: `${pctEnergy}%` }} className="bg-yellow-500 transition-all" title={`Energia: ${formatPercent(pctEnergy)}`} />
                  <div style={{ width: `${pctMachine}%` }} className="bg-indigo-500 transition-all" title={`Máquina: ${formatPercent(pctMachine)}`} />
                  <div style={{ width: `${pctLabor}%` }} className="bg-emerald-500 transition-all" title={`Mão de Obra: ${formatPercent(pctLabor)}`} />
                  <div style={{ width: `${pctExtras}%` }} className="bg-purple-500 transition-all" title={`Extras: ${formatPercent(pctExtras)}`} />
                </div>
                
                {/* Cost Legend */}
                <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[10px] text-slate-300 pt-0.5">
                  <div className="flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                    <span>Filamento: {formatCurrency(results.filamentCost)}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-yellow-500" />
                    <span>Energia: {formatCurrency(results.energyCost)}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-indigo-500" />
                    <span>Desgaste: {formatCurrency(results.machineTotalCost)}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    <span>Mão de Obra: {formatCurrency(results.totalLaborCost)}</span>
                  </div>
                  <div className="flex items-center gap-1.5 col-span-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-purple-500" />
                    <span>Embalagem &amp; Extras: {formatCurrency(results.extraCostsTotal)}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* 2. CÁLCULO DO MARKUP (SEPARADO DO CUSTO REAL) */}
            <div className="bg-gradient-to-br from-indigo-950/60 via-slate-900/80 to-purple-950/40 rounded-2xl p-4 border border-indigo-500/30 relative z-10 space-y-3 shadow-lg shadow-indigo-500/10">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-lg bg-indigo-500/30 text-indigo-300 border border-indigo-500/40 flex items-center justify-center text-xs font-bold">
                    2
                  </div>
                  <div>
                    <span className="text-xs font-bold text-indigo-200 flex items-center gap-1.5">
                      <span>Cálculo do Markup</span>
                      <TrendingUp className="w-3.5 h-3.5 text-indigo-400" />
                    </span>
                    <span className="text-[10px] text-slate-400">Margem e lucro de contribuição adicionados à peça</span>
                  </div>
                </div>
                <span className="text-[11px] font-bold text-indigo-300 bg-indigo-500/20 px-2.5 py-0.5 rounded-full border border-indigo-500/30">
                  +{results.markupPercent ?? 100}% ({((results.markupMultiplier ?? 2)).toFixed(1)}x Custo)
                </span>
              </div>

              {/* Equação Matemática Visual */}
              <div className="bg-slate-950/80 p-3 rounded-xl border border-indigo-500/20">
                <div className="grid grid-cols-3 gap-2 text-center items-center">
                  <div className="p-2 rounded-lg bg-white/[0.03] border border-white/5">
                    <span className="text-[10px] text-slate-400 block font-medium">Custo Real</span>
                    <span className="text-xs sm:text-sm font-bold text-slate-200">
                      {formatCurrency(results.totalUnitCost)}
                    </span>
                  </div>
                  <div className="relative p-2 rounded-lg bg-indigo-500/15 border border-indigo-500/30">
                    <span className="absolute -left-2 top-1/2 -translate-y-1/2 text-xs font-bold text-indigo-400">+</span>
                    <span className="text-[10px] text-indigo-300 block font-medium">Markup (+{results.markupPercent}%)</span>
                    <span className="text-xs sm:text-sm font-extrabold text-indigo-300">
                      +{formatCurrency(results.markupAmount)}
                    </span>
                    <span className="absolute -right-2 top-1/2 -translate-y-1/2 text-xs font-bold text-indigo-400">=</span>
                  </div>
                  <div className="p-2 rounded-lg bg-emerald-500/15 border border-emerald-500/30">
                    <span className="text-[10px] text-emerald-300 block font-medium">Preço Base</span>
                    <span className="text-xs sm:text-sm font-black text-emerald-400">
                      {formatCurrency(results.basePriceWithMarkup)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Detalhamento e Atalhos Rápidos de Markup */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-0.5">
                <div className="text-[11px] text-slate-300 leading-tight">
                  <span>Lucro bruto por peça: </span>
                  <strong className="text-emerald-400 font-bold">{formatCurrency(results.markupAmount)}</strong>
                  {project.batchQuantity > 1 && (
                    <span className="text-slate-400 ml-1">
                      ({formatCurrency(results.markupAmount * project.batchQuantity)} no lote)
                    </span>
                  )}
                </div>
                
                {/* Botões rápidos para testar outros markups */}
                <div className="flex items-center gap-1 shrink-0">
                  <span className="text-[10px] text-slate-400 mr-0.5">Ajustar:</span>
                  {[50, 80, 100, 150, 200].map(pct => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => setProject({ ...project, markupPercent: pct, pricingModel: 'markup' })}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold transition cursor-pointer ${
                        (project.markupPercent ?? 100) === pct
                          ? 'bg-indigo-500 text-white shadow-sm'
                          : 'bg-white/5 hover:bg-white/10 text-slate-400 hover:text-slate-200'
                      }`}
                      title={`Markup +${pct}%`}
                    >
                      +{pct}%
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Channels Suggested Prices */}
            <div className="space-y-3 pt-3 border-t border-white/10 relative z-10">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                  <span>Preços de Venda Recomendados por Canal:</span>
                  {!hasActivePlan && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-bold text-[9px] border border-amber-500/30 flex items-center gap-1">
                      <Lock className="w-2.5 h-2.5" /> PRO
                    </span>
                  )}
                </span>
                {!hasActivePlan && (
                  <button
                    type="button"
                    onClick={() => onOpenRestrictedFeature?.('Preços Recomendados por Canal')}
                    className="text-[11px] text-amber-400 hover:text-amber-300 font-bold transition flex items-center gap-1"
                  >
                    <span>Desbloquear</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                )}
              </div>

              {/* Relative wrapper for blur + lock overlay */}
              <div className="relative rounded-2xl overflow-hidden group">
                {/* Blurred Content Container when !hasActivePlan */}
                <div
                  className={`space-y-2.5 transition-all duration-300 ${
                    !hasActivePlan
                      ? 'filter blur-[5px] select-none opacity-40 pointer-events-none'
                      : ''
                  }`}
                >
                  {/* Alerta global quando algum canal tem margem matematicamente inviável */}
                  {results.hasAnyInfeasibleChannel && (
                    <div className="p-3 rounded-2xl bg-rose-950/50 border border-rose-500/35 text-[11px] text-rose-200 leading-relaxed">
                      <strong className="text-rose-300 block mb-0.5">
                        Atenção: combinação de margem alvo + imposto + comissão inviável em um ou mais canais
                      </strong>
                      Quando a soma das deduções atinge ou supera 100%, não existe preço positivo que entregue essa margem. Ajuste a margem alvo ou imposto.
                    </div>
                  )}

                  {/* Channel 1: Venda Direta Pix */}
                  <div className={`bg-white/[0.04] hover:bg-white/[0.08] p-3.5 rounded-2xl border transition backdrop-blur-md flex items-center justify-between gap-3 shadow-sm ${
                    results.channelViability.directPix.viable ? 'border-white/10' : 'border-rose-500/40 bg-rose-950/25'
                  }`}>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-emerald-400" />
                        <span className="text-xs font-bold text-white">Venda Direta / Pix</span>
                        <span className="text-[10px] bg-emerald-500/20 text-emerald-300 font-semibold px-1.5 py-0.5 rounded-md border border-emerald-500/30">
                          0% taxa
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {results.channelViability.directPix.viable
                          ? 'WhatsApp, Instagram, Amigos'
                          : results.channelViability.directPix.reason}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      {results.channelViability.directPix.viable ? (
                        <>
                          <span className="text-lg font-black text-emerald-400 block">
                            {formatCurrency(results.suggestedDirectPixPrice)}
                          </span>
                          <span className="text-[10px] text-slate-400">
                            Lucro líquido: {formatCurrency(results.profitInDirectPix)}
                          </span>
                        </>
                      ) : (
                        <>
                          <span className="text-xs font-black text-rose-400 block uppercase tracking-wide">
                            Margem Inviável
                          </span>
                          <span className="text-[10px] text-rose-300/80">
                            Soma: {results.channelViability.directPix.totalDeductionsPercent.toFixed(1)}% ≥ 100%
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Channel 2: Shopee */}
                  <div className={`bg-white/[0.04] hover:bg-white/[0.08] p-3.5 rounded-2xl border transition backdrop-blur-md flex items-center justify-between gap-3 shadow-sm ${
                    results.channelViability.shopee.viable ? 'border-white/10' : 'border-rose-500/40 bg-rose-950/25'
                  }`}>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-orange-400" />
                        <span className="text-xs font-bold text-white">Shopee Brasil</span>
                        <span className="text-[10px] bg-orange-500/20 text-orange-300 font-semibold px-1.5 py-0.5 rounded-md border border-orange-500/30">
                          20% + R$4
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {results.channelViability.shopee.viable
                          ? 'Com Programa Frete Grátis'
                          : results.channelViability.shopee.reason}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      {results.channelViability.shopee.viable ? (
                        <>
                          <span className="text-lg font-black text-orange-400 block">
                            {formatCurrency(results.suggestedShopeePrice)}
                          </span>
                          <span className="text-[10px] text-slate-400">
                            Lucro líquido: {formatCurrency(results.profitInShopee)}
                          </span>
                        </>
                      ) : (
                        <>
                          <span className="text-xs font-black text-rose-400 block uppercase tracking-wide">
                            Margem Inviável
                          </span>
                          <span className="text-[10px] text-rose-300/80">
                            Soma: {results.channelViability.shopee.totalDeductionsPercent.toFixed(1)}% ≥ 100%
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Channel 3: Mercado Livre com Seleção Clássico vs Premium */}
                  {(() => {
                    const activeMlViability = isMLPremium
                      ? results.channelViability.mercadoLivrePremium
                      : results.channelViability.mercadoLivreClassico;
                    const altMlViability = isMLPremium
                      ? results.channelViability.mercadoLivreClassico
                      : results.channelViability.mercadoLivrePremium;
                    const altMlPrice = isMLPremium
                      ? results.suggestedMercadoLivreClassicoPrice
                      : results.suggestedMercadoLivrePremiumPrice;

                    return (
                      <div className={`bg-white/[0.04] hover:bg-white/[0.06] p-3.5 rounded-2xl border transition backdrop-blur-md space-y-2.5 shadow-sm ${
                        activeMlViability.viable ? 'border-yellow-500/20' : 'border-rose-500/40 bg-rose-950/25'
                      }`}>
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="w-2 h-2 rounded-full bg-yellow-400" />
                              <span className="text-xs font-bold text-white">Mercado Livre</span>
                              <span className="text-[10px] bg-yellow-500/20 text-yellow-300 font-semibold px-2 py-0.5 rounded-md border border-yellow-500/30">
                                {isMLPremium ? '19% (Premium)' : '14% (Clássico)'}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-400 mt-0.5">
                              {!activeMlViability.viable
                                ? activeMlViability.reason
                                : isMLPremium
                                ? 'Parcelamento sem juros em até 10x/12x • Maior exposição'
                                : 'Maior margem de lucro por venda • Comprador arca com juros'}
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            {activeMlViability.viable ? (
                              <>
                                <span className="text-lg font-black text-yellow-400 block transition-all">
                                  {formatCurrency(results.suggestedMercadoLivrePrice)}
                                </span>
                                <span className="text-[10px] text-slate-400">
                                  Lucro líquido: {formatCurrency(results.profitInMercadoLivre)}
                                </span>
                              </>
                            ) : (
                              <>
                                <span className="text-xs font-black text-rose-400 block uppercase tracking-wide">
                                  Margem Inviável
                                </span>
                                <span className="text-[10px] text-rose-300/80">
                                  Soma: {activeMlViability.totalDeductionsPercent.toFixed(1)}% ≥ 100%
                                </span>
                              </>
                            )}
                          </div>
                        </div>

                        {/* Botões de Seleção: Clássico vs Premium */}
                        <div className="pt-2 border-t border-white/5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 p-1 bg-slate-950/60 rounded-xl border border-white/10 w-full sm:w-auto">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setProject({ ...project, mlListingType: 'classico' });
                              }}
                              className={`flex-1 sm:flex-initial px-2.5 py-1 rounded-lg text-[11px] font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                                !isMLPremium
                                  ? 'bg-yellow-400 text-slate-950 shadow-md shadow-yellow-500/20'
                                  : 'text-slate-400 hover:text-white hover:bg-white/5'
                              }`}
                              title="Anúncio Clássico: 14% de comissão"
                            >
                              <span>Clássico (14%)</span>
                              {!isMLPremium && (
                                <span className="text-[9px] bg-black/25 px-1 py-0.2 rounded font-mono font-bold">Ativo</span>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setProject({ ...project, mlListingType: 'premium' });
                              }}
                              className={`flex-1 sm:flex-initial px-2.5 py-1 rounded-lg text-[11px] font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                                isMLPremium
                                  ? 'bg-yellow-400 text-slate-950 shadow-md shadow-yellow-500/20'
                                  : 'text-slate-400 hover:text-white hover:bg-white/5'
                              }`}
                              title="Anúncio Premium: 19% de comissão com parcelamento sem juros"
                            >
                              <Crown className="w-3 h-3" />
                              <span>Premium (19%)</span>
                              {isMLPremium && (
                                <span className="text-[9px] bg-black/25 px-1 py-0.2 rounded font-mono font-bold">Ativo</span>
                              )}
                            </button>
                          </div>

                          {/* Info de Taxa / Frete Grátis e Comparação rápida */}
                          <div className="flex items-center gap-2 text-[10px] text-slate-400">
                            <span>
                              {!activeMlViability.viable
                                ? `Máx. margem: < ${activeMlViability.maxFeasibleMarginPercent.toFixed(1)}%`
                                : results.suggestedMercadoLivrePrice >= 79
                                ? '📦 Frete Grátis incluso (≥ R$ 79)'
                                : '🏷️ Taxa fixa R$ 6,00 (< R$ 79)'}
                            </span>
                            <span className="text-slate-500 hidden md:inline">|</span>
                            <span className="text-slate-400 hidden md:inline">
                              {isMLPremium
                                ? `Clássico: ${altMlViability.viable ? formatCurrency(altMlPrice) : 'Inviável'}`
                                : `Premium: ${altMlViability.viable ? formatCurrency(altMlPrice) : 'Inviável'}`}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </div>

                {/* PRO Unlock Overlay when !hasActivePlan */}
                {!hasActivePlan && (
                  <div
                    onClick={() => onOpenRestrictedFeature?.('Preços Recomendados por Canal')}
                    className="absolute inset-0 z-20 flex flex-col items-center justify-center p-4 bg-slate-950/75 backdrop-blur-[2px] rounded-2xl border border-amber-500/30 text-center cursor-pointer hover:bg-slate-950/85 transition"
                  >
                    <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-amber-500/20 to-orange-500/20 border border-amber-500/40 text-amber-300 flex items-center justify-center mb-2 shadow-lg shadow-amber-500/10">
                      <Lock className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-black text-white mb-1 tracking-tight">
                      Preços por Canal Bloqueados no Teste
                    </span>
                    <p className="text-[11px] text-slate-300 max-w-xs mb-3 leading-relaxed">
                      Desbloqueie os preços recomendados calculados para <strong>Venda Direta / Pix</strong>, <strong>Shopee</strong> e <strong>Mercado Livre</strong> com taxas automáticas.
                    </p>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenRestrictedFeature?.('Preços Recomendados por Canal');
                      }}
                      className="px-4 py-2 bg-gradient-to-r from-amber-500 via-amber-400 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black rounded-xl text-xs transition shadow-lg shadow-amber-500/20 flex items-center gap-1.5"
                    >
                      <Crown className="w-3.5 h-3.5 fill-current" />
                      <span>Desbloquear com Assinatura PRO</span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Bottom Actions */}
            <div className="pt-5 mt-4 border-t border-white/10 grid grid-cols-2 gap-2.5 relative z-10">
              <button
                type="button"
                onClick={handleSaveQuoteClick}
                className="w-full py-3 px-3 bg-white/[0.05] hover:bg-white/[0.1] text-slate-200 hover:text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 border border-white/10 backdrop-blur-md shadow-sm"
              >
                <span>💾 Salvar Orçamento</span>
                {!hasActivePlan && (
                  <span className="bg-amber-500/20 text-amber-300 px-1 py-0.2 rounded text-[9px] font-bold border border-amber-500/30 flex items-center gap-0.5">
                    <Lock className="w-2.5 h-2.5" /> PRO
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={handleGoToCompetitorsClick}
                className="w-full py-3 px-3 bg-gradient-to-r from-indigo-500 to-purple-500 hover:from-indigo-400 hover:to-purple-400 text-white font-bold rounded-xl text-xs transition flex items-center justify-center gap-1.5 shadow-lg shadow-indigo-500/25"
              >
                <span>🥊 Ver Concorrentes</span>
                {!hasActivePlan ? (
                  <span className="bg-amber-400 text-slate-950 px-1.5 py-0.2 rounded text-[9px] font-black flex items-center gap-0.5">
                    <Lock className="w-2.5 h-2.5" /> PRO
                  </span>
                ) : (
                  <ArrowRight className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          {/* Quick Tip / 3D Printing Advice Card */}
          <div className="bg-indigo-950/30 border border-indigo-500/25 rounded-3xl p-5 text-xs text-indigo-200/90 space-y-2 backdrop-blur-xl shadow-lg">
            <div className="flex items-center gap-2 font-bold text-indigo-300">
              <Info className="w-4 h-4 text-indigo-400" />
              <span>Dica de Especialista em Impressão 3D</span>
            </div>
            <p className="leading-relaxed text-slate-300">
              Nunca cobre apenas pelo peso do filamento. Em peças com tempo longo (acima de 6h), a <strong className="text-white">depreciação e risco de queda de energia</strong> representam mais de 35% do risco. Embutir a taxa de falha (7-10%) é a garantia de não pagar para trabalhar.
            </p>
            <button
              type="button"
              onClick={handleGoToMarketplacesClick}
              className="text-indigo-400 hover:text-indigo-300 font-bold flex items-center gap-1.5 pt-1 transition"
            >
              <span>Ver simulador detalhado de taxas dos marketplaces</span>
              {!hasActivePlan ? (
                <span className="bg-amber-500/20 text-amber-300 px-1.5 py-0.5 rounded text-[9px] font-bold border border-amber-500/30 flex items-center gap-0.5">
                  <Lock className="w-2.5 h-2.5" /> PRO
                </span>
              ) : (
                <ArrowRight className="w-3 h-3" />
              )}
            </button>
          </div>

        </div>
      </div>

      {/* Toast de Confirmação ao Zerar Projeto */}
      {resetToast && (
        <div 
          id="reset-success-toast"
          className="fixed bottom-6 right-6 z-50 flex items-center gap-3 px-4 py-3 rounded-2xl bg-slate-900/95 border border-emerald-500/40 text-white shadow-2xl shadow-emerald-950/50 backdrop-blur-xl animate-in slide-in-from-bottom-5"
        >
          <div className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0 border border-emerald-500/30">
            <CheckCircle2 className="w-4 h-4" />
          </div>
          <div>
            <p className="text-xs font-bold text-white">Todas as informações foram zeradas!</p>
            <p className="text-[11px] text-slate-300">Tudo pronto para iniciar um novo projeto do zero.</p>
          </div>
          {previousProjectBackup && (
            <button
              id="btn-undo-reset"
              type="button"
              onClick={handleUndoReset}
              className="ml-2 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-amber-300 transition shrink-0 cursor-pointer"
            >
              Desfazer
            </button>
          )}
          <button
            type="button"
            onClick={() => setResetToast(false)}
            className="p-1 text-slate-400 hover:text-white rounded-lg transition shrink-0 cursor-pointer"
            title="Fechar"
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
};
