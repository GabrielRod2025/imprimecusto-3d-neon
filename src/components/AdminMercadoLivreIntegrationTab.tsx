import { apiFetch } from '../lib/apiFetch';
import React, { useState, useEffect, useRef } from 'react';
import {
  Store,
  ShieldCheck,
  TrendingUp,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  RefreshCw,
  Sparkles,
  Package,
  Layers,
  Award,
  Clock,
  ArrowUpRight,
  Info,
  DollarSign,
  Tag,
  Camera,
  FileText,
  Truck,
  Eye,
  Check,
  XCircle,
  AlertCircle,
  Wand2,
  Edit3,
  ArrowRight,
  Sliders,
  CheckCheck,
  Lock,
  Crown,
  Search,
  Globe,
  ListFilter,
  Plus,
  Copy,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  ArrowLeftRight,
  HelpCircle,
  Star,
  Percent,
  ShoppingBag,
  Box,
  ArrowUpDown,
  BarChart3,
  TrendingDown,
  Flame,
  Activity,
  Users,
  Zap,
  LayoutGrid,
  Download,
  FileSpreadsheet,
  Bot,
} from 'lucide-react';
import {
  MercadoLivreAdminDashboardData,
  MercadoLivreListing,
  MercadoLivreImprovementAction,
  MercadoLivreOptimizationChange,
  MercadoLivreListingTechSpecsAnalysis,
  SeoKeywordSuggestion,
  MercadoLivreListingAttribute,
  MercadoLivreConnectedAccount
} from '../types';
import { MercadoLivreMetricsSparkline } from './MercadoLivreMetricsSparkline';
import { MercadoLivreListingDetailModal } from './MercadoLivreListingDetailModal';
import { MercadoLivreConversionOptimizerTab } from './MercadoLivreConversionOptimizerTab';
import { MercadoLivreStoreSidebar } from './MercadoLivreStoreSidebar';
import { MercadoLivreIndexationBot } from './MercadoLivreIndexationBotModal';
import {
  calculateSalesChance,
  MercadoLivreSalesThermometerBadge,
} from './MercadoLivreSalesThermometer';
import {
  extractIncorporatedKeywordsFromListing,
  extractProductNameFromListing,
} from '../utils/mercadolivreKeywords';

interface AdminMercadoLivreIntegrationTabProps {
  safeToast: (msg: string) => void;
  hasActivePlan?: boolean;
  onOpenSubscription?: (featureName?: string) => void;
}

export const AdminMercadoLivreIntegrationTab: React.FC<AdminMercadoLivreIntegrationTabProps> = ({
  safeToast,
  hasActivePlan = false,
  onOpenSubscription,
}) => {
  const [data, setData] = useState<MercadoLivreAdminDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listingFilter, setListingFilter] = useState<'all' | 'active' | 'paused'>('all');
  const [selectedAd, setSelectedAd] = useState<MercadoLivreListing | null>(null);
  const [selectedDetailListing, setSelectedDetailListing] = useState<MercadoLivreListing | null>(null);
  const [selectedDetailRank, setSelectedDetailRank] = useState<number | undefined>(undefined);
  const [selectedDetailInitialTab, setSelectedDetailInitialTab] = useState<'bot_indexacao' | 'ai_audit' | 'termometro_conversao' | 'descricao' | 'ficha_tecnica' | undefined>('bot_indexacao');
  const [sortBy, setSortBy] = useState<'profitability' | 'margin' | 'sales' | 'visits' | 'price'>('profitability');
  const [searchListingQuery, setSearchListingQuery] = useState('');
  const [activeListingTab, setActiveListingTab] = useState<'geral' | 'bot_indexacao' | 'status_recom' | 'conversao' | 'visitas' | 'termometro'>('geral');
  const [isImprovementsOpen, setIsImprovementsOpen] = useState(false);
  const [isGeneralTableOpen, setIsGeneralTableOpen] = useState(false);

  // Top horizontal scrollbar synchronization refs and state
  const topScrollRef = useRef<HTMLDivElement>(null);
  const tableScrollRef = useRef<HTMLDivElement>(null);
  const tableRef = useRef<HTMLTableElement>(null);
  const [tableScrollWidth, setTableScrollWidth] = useState<number>(1350);
  const isSyncingScrollRef = useRef<boolean>(false);

  const handleTopScroll = () => {
    if (isSyncingScrollRef.current) return;
    if (!topScrollRef.current || !tableScrollRef.current) return;
    isSyncingScrollRef.current = true;
    tableScrollRef.current.scrollLeft = topScrollRef.current.scrollLeft;
    requestAnimationFrame(() => {
      isSyncingScrollRef.current = false;
    });
  };

  const handleTableScroll = () => {
    if (isSyncingScrollRef.current) return;
    if (!topScrollRef.current || !tableScrollRef.current) return;
    isSyncingScrollRef.current = true;
    topScrollRef.current.scrollLeft = tableScrollRef.current.scrollLeft;
    requestAnimationFrame(() => {
      isSyncingScrollRef.current = false;
    });
  };

  const handleScrollLeft = () => {
    if (!tableScrollRef.current) return;
    tableScrollRef.current.scrollBy({ left: -320, behavior: 'smooth' });
  };

  const handleScrollRight = () => {
    if (!tableScrollRef.current) return;
    tableScrollRef.current.scrollBy({ left: 320, behavior: 'smooth' });
  };

  // SEO & Technical Specs Analysis State
  const [seoActiveTab, setSeoActiveTab] = useState<'ficha_tecnica' | 'seo_palavras' | 'google_ml'>('ficha_tecnica');
  const [userKeywordsInput, setUserKeywordsInput] = useState('');
  const [isAnalyzingSeo, setIsAnalyzingSeo] = useState(false);
  const [activeAnalysis, setActiveAnalysis] = useState<MercadoLivreListingTechSpecsAnalysis | null>(null);

  // Optimization Review Modal State
  const [selectedImprovement, setSelectedImprovement] = useState<MercadoLivreImprovementAction | null>(null);
  const [editingChanges, setEditingChanges] = useState<MercadoLivreOptimizationChange[]>([]);
  const [applyingOptimizations, setApplyingOptimizations] = useState(false);
  const [appliedResults, setAppliedResults] = useState<{ processedCount: number; results: any[] } | null>(null);

  // Multi-Account State
  const [activeAccountId, setActiveAccountId] = useState<string>(() => {
    try {
      return localStorage.getItem('imprimecusto_active_ml_account') || '';
    } catch {
      return '';
    }
  });
  const [connectedAccounts, setConnectedAccounts] = useState<MercadoLivreConnectedAccount[]>([]);

  const fetchDashboardData = async (isManualRefresh = false, targetAccountId?: string) => {
    const accountIdToLoad = targetAccountId || activeAccountId;
    if (isManualRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);

    try {
      const res = await apiFetch(
        `/api/admin/mercadolivre/dashboard?accountId=${encodeURIComponent(accountIdToLoad)}`
      );
      const json = await res.json();
      if (json.success && json.data) {
        setData(json.data);
        if (json.data.activeAccountId) {
          setActiveAccountId(String(json.data.activeAccountId));
          try {
            localStorage.setItem('imprimecusto_active_ml_account', String(json.data.activeAccountId));
          } catch {}
        }
        if (Array.isArray(json.data.connectedAccounts)) {
          setConnectedAccounts(json.data.connectedAccounts);
        }
        if (isManualRefresh) {
          safeToast(`Dados da loja "${json.data.account?.nickname || 'Mercado Livre'}" atualizados!`);
        }
      } else {
        throw new Error(json.error || 'Falha ao buscar dados do Mercado Livre.');
      }
    } catch (err: any) {
      console.error('[AdminMercadoLivreIntegrationTab] Error:', err);
      setError(err.message || 'Erro ao carregar dados do Mercado Livre.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchDashboardData(false, activeAccountId);
  }, []);

  const handleSelectStoreAccount = (newAccountId: string) => {
    if (newAccountId === activeAccountId && !loading) return;
    setActiveAccountId(newAccountId);
    try {
      localStorage.setItem('imprimecusto_active_ml_account', newAccountId);
    } catch {}
    fetchDashboardData(true, newAccountId);
  };

  // Update top scrollbar track width whenever table content or window dimensions change
  useEffect(() => {
    const updateScrollWidth = () => {
      if (tableRef.current) {
        setTableScrollWidth(Math.max(tableRef.current.scrollWidth, 1280));
      }
    };
    updateScrollWidth();
    const timer = setTimeout(updateScrollWidth, 150);
    window.addEventListener('resize', updateScrollWidth);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', updateScrollWidth);
    };
  }, [data, activeListingTab, listingFilter, sortBy, searchListingQuery, isGeneralTableOpen]);

  const handleOpenOptimizationModal = (imp: MercadoLivreImprovementAction) => {
    setSelectedImprovement(imp);
    setAppliedResults(null);
    // Deep clone changesPreview so user can freely edit values
    const changesCopy = (imp.changesPreview || []).map(c => ({
      ...c,
      userValue: c.userValue ?? c.suggestedValue,
    }));
    setEditingChanges(changesCopy);
  };

  const handleUserValueChange = (index: number, newValue: any) => {
    setEditingChanges(prev => {
      const updated = [...prev];
      updated[index] = { ...updated[index], userValue: newValue };
      return updated;
    });
  };

  const handleRemoveChange = (index: number) => {
    setEditingChanges(prev => prev.filter((_, i) => i !== index));
  };

  const handleApplyOptimizations = async () => {
    if (editingChanges.length === 0) {
      safeToast('Nenhuma alteração na lista para aplicar.');
      return;
    }

    setApplyingOptimizations(true);
    try {
      const res = await apiFetch('/api/admin/mercadolivre/apply-optimizations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ changes: editingChanges }),
      });
      const json = await res.json();

      if (json.success) {
        setAppliedResults(json);
        safeToast(`${json.processedCount} otimizações enviadas ao Mercado Livre com sucesso!`);
        // Refresh live data in background
        fetchDashboardData();
      } else {
        throw new Error(json.error || 'Falha ao aplicar alterações.');
      }
    } catch (err: any) {
      console.error('Error applying optimizations:', err);
      safeToast(`Erro: ${err.message}`);
    } finally {
      setApplyingOptimizations(false);
    }
  };

  // Export listings & stock to CSV (Excel)
  const handleExportMlCsv = () => {
    const items = data?.listings || [];
    if (items.length === 0) {
      safeToast('Nenhum anúncio disponível para exportar.');
      return;
    }

    const headers = [
      'ID_MLB',
      'Titulo',
      'SKU',
      'Estoque_Disponivel',
      'Preco_Venda_BRL',
      'Vendas_Totais',
      'Status',
      'Tipo_Anuncio',
      'Frete_Gratis',
      'Categoria',
      'Link_Anuncio'
    ];

    const escapeCsv = (str: any) => {
      if (str === null || str === undefined) return '""';
      const s = String(str).replace(/"/g, '""');
      return `"${s}"`;
    };

    const rows = items.map(item => [
      escapeCsv(item.id),
      escapeCsv(item.title),
      escapeCsv(item.sku || `ML-${item.id.replace('MLB', '')}`),
      item.availableQuantity ?? 0,
      Number(item.price || 0).toFixed(2),
      item.soldQuantity ?? 0,
      escapeCsv(item.status === 'active' ? 'Ativo' : item.status === 'paused' ? 'Pausado' : item.status),
      escapeCsv(item.listingTypeLabel || item.listingTypeId || 'Clássico'),
      item.freeShipping ? 'Sim' : 'Não',
      escapeCsv(item.categoryName || item.categoryId || 'Geral'),
      escapeCsv(item.permalink || '')
    ]);

    const csvContent = '\uFEFF' + [headers.join(';'), ...rows.map(r => r.join(';'))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const dateStr = new Date().toISOString().split('T')[0];
    link.href = url;
    link.setAttribute('download', `mercadolivre_produtos_estoque_${dateStr}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    safeToast(`Planilha CSV com ${items.length} produtos e estoques exportada com sucesso!`);
  };

  // Export listings & stock to JSON
  const handleExportMlJson = () => {
    const items = data?.listings || [];
    if (items.length === 0) {
      safeToast('Nenhum anúncio disponível para exportar.');
      return;
    }
    const dateStr = new Date().toISOString().split('T')[0];
    const dataObj = {
      exportedAt: new Date().toISOString(),
      account: data?.account?.nickname || 'Mercado Livre',
      totalItems: items.length,
      totalStockUnits: data?.listingsSummary?.totalStockUnits || items.reduce((acc, i) => acc + (i.availableQuantity || 0), 0),
      items
    };
    const blob = new Blob([JSON.stringify(dataObj, null, 2)], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `mercadolivre_catalogo_estoque_${dateStr}.json`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    safeToast(`Arquivo JSON com catálogo e estoques exportado com sucesso!`);
  };

  // Open Listing Diagnostic Modal and trigger SEO & Tech Specs analysis
  const handleOpenListingDiagnostic = async (item: MercadoLivreListing) => {
    setSelectedAd(item);
    setSeoActiveTab('ficha_tecnica');
    const initialKws = extractIncorporatedKeywordsFromListing(item.title, undefined, item.attributes).slice(0, 4).join(', ');
    setUserKeywordsInput(initialKws);
    setIsAnalyzingSeo(true);

    try {
      const res = await apiFetch('/api/admin/mercadolivre/analyze-seo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ listing: item, keywords: initialKws }),
      });
      const json = await res.json();
      if (json.success && json.analysis) {
        setActiveAnalysis(json.analysis);
      } else {
        setActiveAnalysis(null);
      }
    } catch (err) {
      console.error('Error analyzing SEO:', err);
    } finally {
      setIsAnalyzingSeo(false);
    }
  };

  // Run SEO Analysis with custom user keywords
  const handleRunSeoAnalysis = async (keywords: string) => {
    if (!selectedAd) return;
    setIsAnalyzingSeo(true);
    try {
      const res = await apiFetch('/api/admin/mercadolivre/analyze-seo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ listing: selectedAd, keywords }),
      });
      const json = await res.json();
      if (json.success && json.analysis) {
        setActiveAnalysis(json.analysis);
        safeToast('Novas sugestões de SEO para Mercado Livre e Google geradas!');
      }
    } catch (err: any) {
      safeToast(`Erro ao analisar SEO: ${err.message}`);
    } finally {
      setIsAnalyzingSeo(false);
    }
  };

  // Convert an SEO recommendation into an Optimization Action with Review Modal
  const handleApplySeoSuggestionToReview = (sug: SeoKeywordSuggestion) => {
    if (!selectedAd) return;

    const isTitleTarget = sug.recommendedPlacement?.toLowerCase().includes('título') || sug.recommendedPlacement?.toLowerCase().includes('titulo');

    const change: MercadoLivreOptimizationChange = {
      listingId: selectedAd.id,
      listingTitle: selectedAd.title,
      thumbnail: selectedAd.thumbnail,
      field: isTitleTarget ? 'title' : 'attributes',
      fieldName: isTitleTarget ? 'Título do Anúncio (SEO)' : `Ficha Técnica (${sug.suggestedAttributeField || 'Atributo'})`,
      currentValue: isTitleTarget ? selectedAd.title : '(Não preenchido)',
      suggestedValue: isTitleTarget 
        ? `${selectedAd.title} ${sug.keyword}`.slice(0, 60)
        : (sug.suggestedAttributeValue || sug.keyword),
      userValue: isTitleTarget 
        ? `${selectedAd.title} ${sug.keyword}`.slice(0, 60)
        : (sug.suggestedAttributeValue || sug.keyword),
      reason: sug.impact || `Indexação da palavra-chave "${sug.keyword}" no Mercado Livre e Google.`,
    };

    const action: MercadoLivreImprovementAction = {
      id: `seo-action-${Date.now()}`,
      category: 'ficha_tecnica',
      priority: 'alta',
      title: `Otimização SEO: Inserir "${sug.keyword}"`,
      description: `Aplicar a palavra-chave "${sug.keyword}" para impulsionar a indexação orgânica no Mercado Livre e no Google Search/Shopping.`,
      impact: sug.impact || 'Melhora expressiva de posicionamento nas buscas.',
      canAutoOptimize: true,
      affectedListingsCount: 1,
      changesPreview: [change],
    };

    // Open optimization review modal directly
    setSelectedAd(null);
    handleOpenOptimizationModal(action);
  };

  // Apply Title Proposal into Review Modal
  const handleApplyProposedTitle = (newTitle: string) => {
    if (!selectedAd) return;

    const change: MercadoLivreOptimizationChange = {
      listingId: selectedAd.id,
      listingTitle: selectedAd.title,
      thumbnail: selectedAd.thumbnail,
      field: 'title',
      fieldName: 'Título Otimizado para Busca Orgânica (SEO)',
      currentValue: selectedAd.title,
      suggestedValue: newTitle,
      userValue: newTitle,
      reason: 'Título reformulado com palavras-chave de maior intenção de compra no Mercado Livre e Google.',
    };

    const action: MercadoLivreImprovementAction = {
      id: `seo-title-action-${Date.now()}`,
      category: 'titulos',
      priority: 'alta',
      title: 'Atualizar Título com SEO Otimizado',
      description: 'Substituição pelo título otimizado para o algoritmo do Mercado Livre e rastreamento do Google.',
      impact: 'Mais cliques nas pesquisas orgânicas e maior taxa de conversão.',
      canAutoOptimize: true,
      affectedListingsCount: 1,
      changesPreview: [change],
    };

    setSelectedAd(null);
    handleOpenOptimizationModal(action);
  };

  if (loading) {
    return (
      <div className="py-20 flex flex-col items-center justify-center gap-3 text-slate-400">
        <RefreshCw className="w-8 h-8 animate-spin text-amber-400" />
        <div className="text-sm font-semibold text-white">Carregando Integração Oficial do Mercado Livre...</div>
        <div className="text-xs text-slate-500">Buscando status da conta, reputação, anúncios e auditoria</div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-6 bg-rose-500/10 border border-rose-500/30 rounded-3xl text-center space-y-4">
        <AlertTriangle className="w-10 h-10 text-rose-400 mx-auto" />
        <div className="text-white font-bold text-base">Falha ao Conectar com a API do Mercado Livre</div>
        <div className="text-xs text-rose-200 max-w-md mx-auto">{error}</div>
        <button
          type="button"
          onClick={() => fetchDashboardData(true)}
          className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold transition"
        >
          Tentar Novamente
        </button>
      </div>
    );
  }

  const { integrationStatus, account, listingsSummary, listings, improvements } = data;

  const totalVisitsCount =
    typeof listingsSummary?.totalVisits === 'number'
      ? listingsSummary.totalVisits
      : (listings || []).reduce((acc, item) => acc + (item.metrics7Days?.visits || 0), 0);

  const filteredListings = listings
    .filter(item => {
      if (listingFilter === 'active') return item.status === 'active';
      if (listingFilter === 'paused') return item.status === 'paused';
      return true;
    })
    .filter(item => {
      if (!searchListingQuery.trim()) return true;
      const q = searchListingQuery.toLowerCase();
      return item.title.toLowerCase().includes(q) || item.id.toLowerCase().includes(q);
    })
    .sort((a, b) => {
      if (sortBy === 'profitability') {
        const profA = a.metrics7Days?.totalNetProfit7Days ?? (a.payout?.netProfitUnit ? a.payout.netProfitUnit * (a.soldQuantity || 1) : 0);
        const profB = b.metrics7Days?.totalNetProfit7Days ?? (b.payout?.netProfitUnit ? b.payout.netProfitUnit * (b.soldQuantity || 1) : 0);
        return profB - profA;
      }
      if (sortBy === 'margin') {
        return (b.payout?.profitMarginPercent ?? 0) - (a.payout?.profitMarginPercent ?? 0);
      }
      if (sortBy === 'sales') {
        return (b.metrics7Days?.salesUnits ?? b.soldQuantity ?? 0) - (a.metrics7Days?.salesUnits ?? a.soldQuantity ?? 0);
      }
      if (sortBy === 'visits') {
        return (b.metrics7Days?.visits ?? 0) - (a.metrics7Days?.visits ?? 0);
      }
      if (sortBy === 'price') {
        return b.price - a.price;
      }
      return 0;
    });

  return (
    <div className="space-y-6 animate-in fade-in relative">
      {/* Trial / Non-active plan Paywall Blur Overlay */}
      {!hasActivePlan && (
        <div className="sticky top-20 z-30 mb-2">
          <div className="bg-slate-900/90 backdrop-blur-xl border-2 border-amber-500/50 rounded-3xl p-6 sm:p-8 text-center shadow-2xl shadow-black/80 max-w-2xl mx-auto space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-amber-500/20 text-amber-300 border border-amber-500/40 flex items-center justify-center mx-auto shadow-lg shadow-amber-500/10">
              <Lock className="w-7 h-7" />
            </div>

            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-bold">
              <Crown className="w-3.5 h-3.5 text-amber-400" />
              <span>Ferramenta Exclusiva para Assinantes Ativos</span>
            </div>

            <h3 className="text-xl sm:text-2xl font-black text-white tracking-tight">
              Otimizador Automático do Mercado Livre
            </h3>

            <p className="text-xs sm:text-sm text-slate-300 max-w-lg mx-auto leading-relaxed">
              No período de teste gratuito de 24 horas, você tem acesso liberado à <strong>Calculadora de Custos</strong>. Para conectar sua conta oficial, analisar saúde dos anúncios e <strong>aplicar otimizações automáticas em 1 clique</strong>, ative o Plano PRO.
            </p>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => onOpenSubscription?.('Otimização Mercado Livre')}
                className="w-full sm:w-auto px-6 py-3 bg-gradient-to-r from-amber-500 via-amber-400 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black rounded-xl text-xs sm:text-sm transition shadow-xl shadow-amber-500/25 flex items-center justify-center gap-2 cursor-pointer"
              >
                <Crown className="w-4 h-4 fill-current" />
                <span>Adquirir Plano Pago (a partir de R$ 19,90)</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center justify-center gap-2 text-[11px] text-slate-400 pt-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              <span>Liberação imediata via Pix automático ou Cartão • Sem fidelidade</span>
            </div>
          </div>
        </div>
      )}

      {/* Main Content with Dedicated Store Sidebar on Left */}
      <div className={`flex flex-col lg:flex-row gap-6 items-start transition-all duration-300 ${!hasActivePlan ? 'filter blur-[7px] pointer-events-none select-none opacity-60' : ''}`}>
        {/* Exclusive Left Sidebar for Connected Mercado Livre Accounts */}
        <MercadoLivreStoreSidebar
          accounts={
            connectedAccounts.length > 0
              ? connectedAccounts
              : [
                  {
                    accountId: String(account.id || ''),
                    nickname: account.nickname || 'Loja',
                    email: account.email,
                    companyName: account.companyName,
                    status: 'connected',
                    connectedAt: account.registrationDate || new Date().toISOString(),
                    itemCount: listingsSummary.total || listings.length,
                    reputationBadge: account.reputation?.badge || 'Reputação Verde (Nível 5)',
                  },
                ]
          }
          activeAccountId={String(account.id || activeAccountId)}
          onSelectAccount={handleSelectStoreAccount}
          onAccountsUpdated={(updatedAccounts, selectIdAfter) => {
            setConnectedAccounts(updatedAccounts);
            const targetId = selectIdAfter || activeAccountId;
            setActiveAccountId(targetId);
            fetchDashboardData(true, targetId);
          }}
          onShowToast={safeToast}
          contextLabel="Lojas no Otimizador ML"
        />

        {/* Isolated Store Dashboard Content */}
        <div className="flex-1 min-w-0 space-y-6 w-full">
      {/* Header bar with Active Store Badge, Status and Refresh */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-gradient-to-r from-amber-500/15 via-yellow-500/10 to-transparent p-5 rounded-3xl border border-amber-500/30">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center shrink-0">
            <Store className="w-6 h-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-bold text-white">
                Otimizador Mercado Livre — <span className="text-amber-400 font-black">{account.nickname}</span>
              </h3>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Loja Isolada (#{account.id})
              </span>
            </div>
            <p className="text-xs text-amber-200/90 mt-0.5">
              Visualizando estritamente os anúncios, reputação e faturamento da loja <strong>{account.nickname}</strong>. Alterne entre suas contas no menu lateral.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-end sm:self-auto">
          <button
            type="button"
            onClick={() => {
              if (listings.length > 0) {
                setSelectedAd(listings[0]);
              } else {
                setActiveListingTab('bot_indexacao');
              }
            }}
            className="px-3.5 py-2 bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 text-xs font-black rounded-xl shadow-lg shadow-amber-500/20 flex items-center gap-1.5 transition cursor-pointer"
            title="Abrir BOT Analisador de Indexação, Campos Aparentes e Ocultos da Categoria, Título e Descrição"
          >
            <Bot className="w-4 h-4 text-slate-950" />
            <span>BOT Indexação & Ficha Técnica</span>
          </button>

          <button
            type="button"
            onClick={handleExportMlCsv}
            className="px-3.5 py-2 bg-emerald-600/30 hover:bg-emerald-600/40 text-emerald-300 text-xs font-bold rounded-xl border border-emerald-500/40 flex items-center gap-1.5 transition shadow-sm cursor-pointer"
            title="Exportar todos os produtos e estoques em planilha Excel (CSV)"
          >
            <Download className="w-3.5 h-3.5 text-emerald-400" />
            <span>Exportar Estoque (CSV)</span>
          </button>

          <button
            type="button"
            onClick={() => fetchDashboardData(true)}
            disabled={refreshing}
            className="px-3.5 py-2 bg-white/10 hover:bg-white/15 text-white text-xs font-bold rounded-xl border border-white/10 flex items-center gap-1.5 transition disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{refreshing ? 'Atualizando...' : 'Atualizar Dados'}</span>
          </button>

          {account.permalink && (
            <a
              href={account.permalink}
              target="_blank"
              rel="noreferrer"
              className="px-3.5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black rounded-xl shadow-lg shadow-amber-500/20 flex items-center gap-1.5 transition"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Ver no Mercado Livre</span>
            </a>
          )}
        </div>
      </div>

      {/* Grid: 1. Status & Account Info | 2. Seller Reputation */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Card 1: Informações da Conta & Status da Integração */}
        <div className="bg-white/[0.03] p-5 sm:p-6 rounded-3xl border border-white/10 space-y-5 min-w-0 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
            <div className="flex items-center gap-2 min-w-0">
              <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
              <h4 className="text-sm font-bold text-white truncate">Status da Conexão & Informações da Conta</h4>
            </div>
            <span className="text-[10px] font-mono text-slate-400 bg-white/5 px-2 py-0.5 rounded-lg border border-white/10 shrink-0">
              ID: {account.id}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-3 bg-white/[0.02] border border-white/5 rounded-2xl space-y-1">
              <span className="text-[11px] text-slate-400">Apelido (Nickname)</span>
              <div className="font-bold text-white text-sm font-mono">{account.nickname}</div>
            </div>

            <div className="p-3 bg-white/[0.02] border border-white/5 rounded-2xl space-y-1">
              <span className="text-[11px] text-slate-400">E-mail Cadastrado</span>
              <div className="font-bold text-white truncate font-mono text-xs" title={account.email}>
                {account.email}
              </div>
            </div>

            <div className="p-3 bg-white/[0.02] border border-white/5 rounded-2xl space-y-1">
              <span className="text-[11px] text-slate-400">Razão Social / Marca</span>
              <div className="font-bold text-white truncate" title={account.companyName || 'Pessoa Física / Vendedor'}>
                {account.companyName || 'Vendedor Autônomo'}
              </div>
            </div>

            <div className="p-3 bg-white/[0.02] border border-white/5 rounded-2xl space-y-1">
              <span className="text-[11px] text-slate-400">CNPJ / Documento</span>
              <div className="font-bold text-white font-mono">{account.cnpj || 'Cadastrado'}</div>
            </div>

            <div className="p-3 bg-white/[0.02] border border-white/5 rounded-2xl space-y-1">
              <span className="text-[11px] text-slate-400">Localização do Vendedor</span>
              <div className="font-bold text-white">
                {account.city} - {account.state}
              </div>
            </div>

            <div className="p-3 bg-white/[0.02] border border-white/5 rounded-2xl space-y-1">
              <span className="text-[11px] text-slate-400">Experiência Comercial</span>
              <div className="font-bold text-emerald-400 uppercase tracking-wide">
                {account.sellerExperience || 'VENDEDOR'}
              </div>
            </div>
          </div>

          {/* Integration technical specs pills */}
          <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-2xl flex flex-wrap items-center justify-between gap-3 text-[11px]">
            <div className="flex items-center gap-2 text-emerald-300">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                Credenciais ativas com <strong>Client ID {integrationStatus.clientId}</strong>
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-full font-bold bg-emerald-500/20 text-emerald-300">
                Permissão de Venda: Ativa
              </span>
              <span className="px-2 py-0.5 rounded-full font-bold bg-emerald-500/20 text-emerald-300">
                Faturamento: Habilitado
              </span>
            </div>
          </div>
        </div>

        {/* Card 2: Reputação & Termômetro do Mercado Livre */}
        {(() => {
          const rawLevel = String(account.reputation?.levelId || '').toLowerCase();
          const rawBadge = String(account.reputation?.badge || 'Sem Medalha');
          const hasReputation =
            ['1_red', '2_orange', '3_yellow', '4_light_green', '5_green'].includes(rawLevel) ||
            Boolean(account.reputation?.powerSellerStatus);

          let activeThermometerIdx = -1;
          let levelTitle = 'Termômetro Apagado (Sem Reputação)';
          let levelTextClass = 'text-slate-500';
          let badgeClass = 'bg-slate-800/80 text-slate-400 border-slate-700';
          let activeSegmentClass = 'bg-slate-800/70';

          if (hasReputation) {
            if (rawLevel === '1_red') {
              activeThermometerIdx = 0;
              levelTitle = 'Nível 1 (Vermelho)';
              levelTextClass = 'text-rose-400';
              badgeClass = 'bg-rose-500/20 text-rose-300 border-rose-500/30';
              activeSegmentClass = 'bg-rose-500 shadow-lg shadow-rose-500/50 ring-1 ring-rose-300';
            } else if (rawLevel === '2_orange') {
              activeThermometerIdx = 1;
              levelTitle = 'Nível 2 (Laranja)';
              levelTextClass = 'text-orange-400';
              badgeClass = 'bg-orange-500/20 text-orange-300 border-orange-500/30';
              activeSegmentClass = 'bg-orange-500 shadow-lg shadow-orange-500/50 ring-1 ring-orange-300';
            } else if (rawLevel === '3_yellow') {
              activeThermometerIdx = 2;
              levelTitle = 'Nível 3 (Amarelo)';
              levelTextClass = 'text-yellow-400';
              badgeClass = 'bg-yellow-500/20 text-yellow-300 border-yellow-500/30';
              activeSegmentClass = 'bg-yellow-400 shadow-lg shadow-yellow-400/50 ring-1 ring-yellow-200';
            } else if (rawLevel === '4_light_green') {
              activeThermometerIdx = 3;
              levelTitle = 'Nível 4 (Verde Claro)';
              levelTextClass = 'text-lime-400';
              badgeClass = 'bg-lime-500/20 text-lime-300 border-lime-500/30';
              activeSegmentClass = 'bg-lime-400 shadow-lg shadow-lime-400/50 ring-1 ring-lime-200';
            } else {
              activeThermometerIdx = 4;
              levelTitle = 'Nível 5 (Verde Escuro - Topo)';
              levelTextClass = 'text-emerald-400';
              badgeClass = 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30';
              activeSegmentClass = 'bg-emerald-400 shadow-lg shadow-emerald-500/50 ring-1 ring-emerald-200 animate-pulse';
            }
          }

          const completedSales = account.reputation?.transactions?.completed ?? 0;
          const canceledSales = account.reputation?.transactions?.canceled ?? 0;
          const totalTransactions = account.reputation?.transactions?.total ?? 0;
          const realClaimsRate = account.reputation?.metrics?.claimsRate ?? 0;
          const realClaimsValue = account.reputation?.metrics?.claimsValue ?? 0;
          const realDelayedRate = account.reputation?.metrics?.delayedRate ?? 0;
          const realDelayedValue = account.reputation?.metrics?.delayedValue ?? 0;
          const onTimePercent = `${Math.max(0, Math.round((100 - realDelayedRate) * 10) / 10)}%`;

          const realCancellationsRate = account.reputation?.metrics?.cancellationsRate ?? 0;
          const realCancellationsValue = account.reputation?.metrics?.cancellationsValue ?? 0;
          const cancellationsLimit = account.reputation?.metrics?.cancellationsLimitPercent ?? 2;
          const isCancellationsAboveLimit = realCancellationsRate > cancellationsLimit;

          return (
            <div className="bg-white/[0.03] p-5 sm:p-6 rounded-3xl border border-white/10 space-y-5 min-w-0 overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                <div className="flex items-center gap-2 min-w-0">
                  <Award className={`w-5 h-5 shrink-0 ${hasReputation ? levelTextClass : 'text-slate-500'}`} />
                  <h4 className="text-sm font-bold text-white truncate">Reputação e Termômetro Oficial</h4>
                </div>
                <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border shrink-0 ${badgeClass}`}>
                  {rawBadge}
                </span>
              </div>

              {/* Visual ML Thermometer — Official Mercado Livre style:
                  - With Reputation: 5 official colors where inactive bars are dimmed/thinner and ONLY the account's reputation color is strong & vivid
                  - Without Reputation: Completely unlit without colors */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400">Nível do Termômetro Mercado Livre:</span>
                  <span className={`${levelTextClass} font-bold`}>{levelTitle}</span>
                </div>

                {(() => {
                  const mlThermometerSegments = [
                    {
                      label: 'Vermelho',
                      dimClass: 'bg-rose-500/25 border border-rose-500/20 opacity-40 h-2',
                      strongClass:
                        'bg-rose-500 h-3.5 shadow-lg shadow-rose-500/60 ring-2 ring-rose-300 brightness-110 z-10',
                      labelActiveClass: 'text-rose-400 font-extrabold scale-105',
                      labelDimClass: 'text-rose-400/40 font-medium',
                    },
                    {
                      label: 'Laranja',
                      dimClass: 'bg-orange-500/25 border border-orange-500/20 opacity-40 h-2',
                      strongClass:
                        'bg-orange-500 h-3.5 shadow-lg shadow-orange-500/60 ring-2 ring-orange-300 brightness-110 z-10',
                      labelActiveClass: 'text-orange-400 font-extrabold scale-105',
                      labelDimClass: 'text-orange-400/40 font-medium',
                    },
                    {
                      label: 'Amarelo',
                      dimClass: 'bg-yellow-400/25 border border-yellow-400/20 opacity-40 h-2',
                      strongClass:
                        'bg-yellow-400 h-3.5 shadow-lg shadow-yellow-400/60 ring-2 ring-yellow-200 brightness-110 z-10',
                      labelActiveClass: 'text-yellow-400 font-extrabold scale-105',
                      labelDimClass: 'text-yellow-400/40 font-medium',
                    },
                    {
                      label: 'Verde Claro',
                      dimClass: 'bg-lime-400/25 border border-lime-400/20 opacity-40 h-2',
                      strongClass:
                        'bg-lime-400 h-3.5 shadow-lg shadow-lime-400/60 ring-2 ring-lime-200 brightness-110 z-10',
                      labelActiveClass: 'text-lime-400 font-extrabold scale-105',
                      labelDimClass: 'text-lime-400/40 font-medium',
                    },
                    {
                      label: 'Verde Escuro',
                      dimClass: 'bg-emerald-500/25 border border-emerald-500/20 opacity-40 h-2',
                      strongClass:
                        'bg-emerald-500 h-3.5 shadow-lg shadow-emerald-500/60 ring-2 ring-emerald-200 brightness-110 z-10',
                      labelActiveClass: 'text-emerald-400 font-extrabold scale-105',
                      labelDimClass: 'text-emerald-400/40 font-medium',
                    },
                  ];

                  return (
                    <>
                      <div className="grid grid-cols-5 items-center gap-1.5 h-5 rounded-full px-1.5 bg-black/50 border border-white/10">
                        {mlThermometerSegments.map((seg, segIdx) => {
                          const isActiveSeg = hasReputation && segIdx === activeThermometerIdx;
                          const roundedClass =
                            segIdx === 0 ? 'rounded-l-full rounded-r-sm' : segIdx === 4 ? 'rounded-r-full rounded-l-sm' : 'rounded-sm';

                          const barLook = !hasReputation
                            ? 'bg-slate-800/70 border border-white/5 opacity-45 h-2'
                            : isActiveSeg
                            ? seg.strongClass
                            : seg.dimClass;

                          return (
                            <div
                              key={segIdx}
                              className={`${roundedClass} transition-all duration-300 ${barLook}`}
                              title={
                                hasReputation
                                  ? isActiveSeg
                                    ? `${levelTitle} — Reputação ativa da conta (Cor em destaque)`
                                    : `${seg.label} (Cor apagada)`
                                  : 'Termômetro apagado (Conta sem reputação/medalha)'
                              }
                            />
                          );
                        })}
                      </div>

                      {hasReputation ? (
                        <div className="flex justify-between text-[10px] px-1">
                          {mlThermometerSegments.map((seg, segIdx) => {
                            const isActiveSeg = segIdx === activeThermometerIdx;
                            return (
                              <span
                                key={segIdx}
                                className={`transition-all ${
                                  isActiveSeg ? seg.labelActiveClass : seg.labelDimClass
                                }`}
                              >
                                {seg.label}
                              </span>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="text-[10px] text-slate-500 text-center pt-0.5">
                          Termômetro apagado — Esta loja ainda não possui medalha ou vendas concluídas suficientes para ativar cor de reputação.
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>

              {/* Metrics summary: Vendas Concluídas, Taxa de Reclamação, Despacho no Prazo e Cancelamento de Vendas */}
              <div className="grid grid-cols-2 gap-3 text-center">
                <div className="p-3 bg-white/[0.02] border border-white/10 rounded-2xl min-w-0">
                  <span className="text-[10px] text-slate-400 block mb-1">Vendas Concluídas</span>
                  <span className="text-lg font-black text-white">{completedSales}</span>
                  <span className="text-[10px] block mt-0.5 text-emerald-400 font-medium">
                    de {totalTransactions} pedidos (365d)
                  </span>
                </div>

                <div className="p-3 bg-white/[0.02] border border-white/10 rounded-2xl">
                  <span className="text-[10px] text-slate-400 block mb-1">Taxa Reclamações</span>
                  <span className="text-lg font-black text-white">{realClaimsRate}%</span>
                  <span className={`text-[10px] block mt-0.5 font-medium ${realClaimsRate <= 2 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {realClaimsValue} rec. ({realClaimsRate <= 2 ? '< 2% Seguro' : 'Acima de 2%'})
                  </span>
                </div>

                <div className="p-3 bg-white/[0.02] border border-white/10 rounded-2xl">
                  <span className="text-[10px] text-slate-400 block mb-1">Despacho no Prazo</span>
                  <span className="text-lg font-black text-white">{onTimePercent}</span>
                  <span className={`text-[10px] block mt-0.5 font-medium ${realDelayedRate <= 15 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {realDelayedRate}% atraso ({realDelayedValue} env.)
                  </span>
                </div>

                <div
                  className={`p-3 rounded-2xl transition-all ${
                    isCancellationsAboveLimit
                      ? 'bg-rose-500/15 border-2 border-rose-500/60 shadow-md shadow-rose-500/20'
                      : 'bg-amber-500/15 border-2 border-amber-400/50 shadow-md shadow-amber-500/10'
                  }`}
                >
                  <span
                    className={`text-[10px] font-bold block mb-1 ${
                      isCancellationsAboveLimit ? 'text-rose-200' : 'text-amber-200'
                    }`}
                  >
                    Cancelamento Vendas
                  </span>
                  <span
                    className={`text-lg font-black ${
                      isCancellationsAboveLimit ? 'text-rose-400' : 'text-amber-400'
                    }`}
                  >
                    {realCancellationsRate}%
                  </span>
                  <span
                    className={`text-[10px] block mt-0.5 font-bold ${
                      isCancellationsAboveLimit ? 'text-rose-300' : 'text-amber-300'
                    }`}
                  >
                    {isCancellationsAboveLimit
                      ? `Acima do limite (> ${cancellationsLimit}%)`
                      : `Até o limite (Máx. ${cancellationsLimit}%)`}
                  </span>
                  <span
                    className={`text-[9px] block mt-0.5 ${
                      isCancellationsAboveLimit ? 'text-rose-300/80' : 'text-amber-200/80'
                    }`}
                  >
                    {realCancellationsValue} vend. / {canceledSales} total
                  </span>
                </div>
              </div>

              <div
                className={`p-3 rounded-2xl flex flex-wrap items-center justify-between gap-2 text-xs border ${
                  isCancellationsAboveLimit
                    ? 'bg-rose-500/10 border-rose-500/40 text-rose-200'
                    : 'bg-amber-500/10 border-amber-400/40 text-amber-200'
                }`}
              >
                <div className="flex items-center gap-2">
                  {isCancellationsAboveLimit ? (
                    <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                  )}
                  <span>
                    Cancelamento de vendas:{' '}
                    <strong className={isCancellationsAboveLimit ? 'text-rose-300' : 'text-amber-300'}>
                      {realCancellationsRate}% ({realCancellationsValue} pelo vendedor / {canceledSales} canceladas no histórico)
                    </strong>
                  </span>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                    isCancellationsAboveLimit
                      ? 'bg-rose-500/20 border-rose-500/50 text-rose-300'
                      : 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                  }`}
                >
                  {isCancellationsAboveLimit
                    ? `ACIMA DO LIMITE (${realCancellationsRate}% > ${cancellationsLimit}%)`
                    : `ATÉ O LIMITE (${realCancellationsRate}% ≤ ${cancellationsLimit}%)`}
                </span>
              </div>
            </div>
          );
        })()}
      </div>

      {/* Disconnected or Sync Warning Banner */}
      {(data.isDisconnected || data.syncWarning || !data.integrationStatus?.connected) && (
        <div className="p-4 rounded-2xl bg-amber-950/40 border border-amber-500/35 text-amber-100 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-amber-200">
                Integração Mercado Livre desconectada ou sem chave válida neste ambiente
              </p>
              <p className="text-amber-100/80 mt-0.5">
                {data.syncWarning ||
                  data.integrationStatus?.reason ||
                  'Reconecte a conta via OAuth para consultar e sincronizar anúncios ao vivo. Nenhum dado artificial foi gerado.'}
              </p>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-rose-500/20 border border-rose-500/40 text-rose-200 text-[10px] font-extrabold uppercase shrink-0 self-start sm:self-center">
            {data.integrationStatus?.status === 'expired' ? 'Token Expirado' : 'Desconectado'}
          </span>
        </div>
      )}

      {/* Overview Cards: Ad Status Breakdown + Real Traffic & Sales Thermometer */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
        <div className="bg-white/[0.03] p-3.5 rounded-2xl border border-white/10 space-y-1 min-w-0 overflow-hidden">
          <div className="flex items-center justify-between text-slate-400 text-xs">
            <span className="truncate">Total ML</span>
            <Package className="w-4 h-4 text-indigo-400 shrink-0" />
          </div>
          <div className="text-xl font-black text-white">{listingsSummary.total}</div>
          <span className="text-[10px] text-indigo-300 block truncate">
            {data.integrationStatus?.connected ? 'Ativos + Pausados' : 'Último snapshot'}
          </span>
        </div>

        <div className="bg-white/[0.03] p-3.5 rounded-2xl border border-emerald-500/20 space-y-1">
          <div className="flex items-center justify-between text-slate-400 text-xs">
            <span>Ativos ML</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-xl font-black text-emerald-400">{listingsSummary.active}</div>
          <span className="text-[10px] text-emerald-300 block">Publicados p/ venda</span>
        </div>

        <div className="bg-white/[0.03] p-3.5 rounded-2xl border border-amber-500/20 space-y-1">
          <div className="flex items-center justify-between text-slate-400 text-xs">
            <span>Pausados ML</span>
            <Clock className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-xl font-black text-amber-400">{listingsSummary.paused}</div>
          <span className="text-[10px] text-amber-300 block">Inativos / sem estoque</span>
        </div>

        <div className="bg-white/[0.03] p-3.5 rounded-2xl border border-sky-500/20 space-y-1">
          <div className="flex items-center justify-between text-slate-400 text-xs">
            <span>Ticket Médio</span>
            <DollarSign className="w-4 h-4 text-sky-400" />
          </div>
          <div className="text-xl font-black text-white">
            {listingsSummary.total > 0
              ? (listingsSummary?.averagePrice ?? 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
              : '—'}
          </div>
          <span className="text-[10px] text-sky-300 block">{(listingsSummary?.totalStockUnits ?? 0)} un. ML</span>
        </div>

        {/* Card 5: Termômetro Global da Loja (Real data only; Indisponível when disconnected/empty) */}
        {(() => {
          const isConnectedLive = Boolean(data.integrationStatus?.connected) && listingsSummary.total > 0;
          const activeRatio = listingsSummary.total > 0
            ? Math.round((listingsSummary.active / listingsSummary.total) * 100)
            : null;
          return (
            <button
              type="button"
              onClick={() => setActiveListingTab('termometro')}
              className="bg-gradient-to-br from-amber-500/10 via-rose-500/10 to-transparent p-3.5 rounded-2xl border border-rose-500/25 space-y-1 text-left hover:border-rose-500/40 hover:bg-white/[0.04] transition group cursor-pointer"
              title="Abrir painel de Termômetros da loja"
            >
              <div className="flex items-center justify-between text-rose-300 text-xs">
                <span className="font-bold">Taxa Ativos ML</span>
                <Flame className="w-4 h-4 text-rose-400" />
              </div>
              <div className="text-xl font-black text-rose-200 flex items-center gap-1.5">
                {activeRatio !== null ? (
                  <>
                    <span>{activeRatio}%</span>
                    <span className="text-[11px] font-bold text-amber-300">
                      {listingsSummary.active}/{listingsSummary.total}
                    </span>
                  </>
                ) : (
                  <span className="text-sm text-slate-400">Indisponível</span>
                )}
              </div>
              <span className="text-[10px] text-rose-300/80 block group-hover:text-rose-200">
                {isConnectedLive ? 'Proporção real da loja →' : 'Conecte para atualizar →'}
              </span>
            </button>
          );
        })()}

        {/* Card 6: Visitas registradas (Real summary only; never hardcoded 16 ativos) */}
        {(() => {
          const totalVisitsReal = listingsSummary?.totalVisits ?? 0;
          const hasLiveVisits = Boolean(data.integrationStatus?.connected) && totalVisitsReal > 0;
          return (
            <button
              type="button"
              onClick={() => setActiveListingTab('visitas')}
              className="bg-gradient-to-br from-emerald-500/10 via-sky-500/10 to-transparent p-3.5 rounded-2xl border border-emerald-500/25 space-y-1 text-left hover:border-emerald-500/40 hover:bg-white/[0.04] transition group cursor-pointer"
              title="Abrir painel de visitas"
            >
              <div className="flex items-center justify-between text-emerald-300 text-xs">
                <span className="font-bold">Visitas (7d)</span>
                <span className={`h-2 w-2 rounded-full ${hasLiveVisits ? 'bg-emerald-500' : 'bg-slate-500'}`} />
              </div>
              <div className="text-xl font-black text-emerald-300 flex items-center gap-1">
                {hasLiveVisits ? (
                  <>
                    <span>{totalVisitsReal.toLocaleString('pt-BR')}</span>
                    <span className="text-[11px] font-medium text-slate-300">visitas</span>
                  </>
                ) : (
                  <span className="text-sm text-slate-400">Indisponível</span>
                )}
              </div>
              <span className="text-[10px] text-emerald-300/80 block group-hover:text-emerald-200">
                {hasLiveVisits ? 'Consolidado dos anúncios →' : 'Sem telemetria ao vivo'}
              </span>
            </button>
          );
        })()}
      </div>

      {/* Card Oculto (Expansível ao clicar): O que precisa ser melhorado nos seus anúncios */}
      <div className="bg-white/[0.03] rounded-3xl border border-white/10 overflow-hidden transition-all">
        <button
          type="button"
          onClick={() => setIsImprovementsOpen(prev => !prev)}
          className="w-full p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-left hover:bg-white/[0.03] transition cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="text-sm font-bold text-white">
                  O que precisa ser melhorado nos seus anúncios
                </h4>
                <span className="text-[10px] font-bold text-amber-300 bg-amber-500/15 px-2.5 py-0.5 rounded-full border border-amber-500/30">
                  {improvements.length} Recomendações
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                {isImprovementsOpen
                  ? 'Clique para ocultar o painel de recomendações e auditoria automática.'
                  : 'Painel recolhido para dar destaque aos seus anúncios — clique aqui para abrir e ver as recomendações.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
            <span className="px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-xs font-bold text-slate-200 flex items-center gap-1.5">
              <span>{isImprovementsOpen ? 'Ocultar Recomendações' : 'Abrir Recomendações'}</span>
              {isImprovementsOpen ? (
                <ChevronUp className="w-4 h-4 text-amber-400" />
              ) : (
                <ChevronDown className="w-4 h-4 text-amber-400" />
              )}
            </span>
          </div>
        </button>

        {isImprovementsOpen && (
          <div className="p-5 sm:p-6 pt-0 border-t border-white/10 space-y-4 animate-in fade-in">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4">
              {improvements.map((imp) => {
                const isHigh = imp.priority === 'alta';
                const isMed = imp.priority === 'media';

                return (
                  <div
                    key={imp.id}
                    className={`p-5 rounded-2xl border transition space-y-3.5 flex flex-col justify-between ${
                      isHigh
                        ? 'bg-rose-500/[0.04] border-rose-500/30 hover:border-rose-500/50'
                        : isMed
                        ? 'bg-amber-500/[0.04] border-amber-500/30 hover:border-amber-500/50'
                        : 'bg-emerald-500/[0.04] border-emerald-500/30 hover:border-emerald-500/50'
                    }`}
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          {imp.category === 'fotos' && <Camera className="w-4 h-4 text-sky-400" />}
                          {imp.category === 'titulos' && <Tag className="w-4 h-4 text-purple-400" />}
                          {imp.category === 'reputacao' && <Award className="w-4 h-4 text-amber-400" />}
                          {imp.category === 'envios' && <Truck className="w-4 h-4 text-emerald-400" />}
                          {imp.category === 'precos' && <DollarSign className="w-4 h-4 text-teal-400" />}
                          <span className="font-bold text-white text-xs">{imp.title}</span>
                        </div>

                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                            isHigh
                              ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                              : isMed
                              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                              : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                          }`}
                        >
                          Prioridade {imp.priority}
                        </span>
                      </div>

                      <p className="text-xs text-slate-300 leading-relaxed">{imp.description}</p>

                      <div className="text-[11px] text-slate-400 flex items-center justify-between pt-1 border-t border-white/5">
                        <span>Impacto:</span>
                        <span className="text-amber-300 font-semibold text-right">{imp.impact}</span>
                      </div>
                    </div>

                    {/* Automation Action Button */}
                    <div className="pt-2 border-t border-white/5 flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-400">
                        {imp.affectedListingsCount ? `${imp.affectedListingsCount} anúncio(s) afetado(s)` : 'Geral da Conta'}
                      </span>

                      {imp.canAutoOptimize ? (
                        <button
                          type="button"
                          onClick={() => handleOpenOptimizationModal(imp)}
                          className="px-3.5 py-2 bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 rounded-xl text-xs font-black shadow-lg shadow-amber-500/20 flex items-center gap-1.5 transition active:scale-95"
                        >
                          <Wand2 className="w-3.5 h-3.5" />
                          <span>Otimizar Automaticamente</span>
                        </button>
                      ) : (
                        <span className="text-[10px] font-bold text-slate-500 px-2.5 py-1 bg-white/5 rounded-lg border border-white/5">
                          Monitoramento Ativo
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Section: Central de Gestão & Diagnóstico — Barra de Módulos Horizontal + Área Principal 100% Enquadrada */}
      <div className="space-y-5 min-w-0 w-full">
        {/* BARRA HORIZONTAL DE MÓDULOS DE GESTÃO (5 Módulos em Quadro Total) */}
        <div className="bg-slate-900/95 border border-white/10 rounded-3xl p-4 sm:p-5 shadow-2xl backdrop-blur-xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-500/20 to-amber-500/20 border border-indigo-500/30 flex items-center justify-center text-amber-400 shadow-sm shrink-0">
                <LayoutGrid className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-xs font-black uppercase tracking-wider text-white">Módulos de Gestão & Vitrine de Anúncios</h3>
                <p className="text-[10px] text-slate-400">Seus anúncios em destaque total — clique em qualquer anúncio para abrir o BOT de Indexação e Vídeo</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[10px]">
              <span className="px-2.5 py-1 rounded-xl bg-white/[0.03] border border-white/10 text-slate-300 font-mono">
                Ativos: <strong className="text-emerald-400">{listingsSummary.active}/{listings.length}</strong>
              </span>
              <span className="px-2.5 py-1 rounded-xl bg-white/[0.03] border border-white/10 text-slate-300 font-mono">
                Visitas 7D: <strong className="text-sky-400">{(totalVisitsCount || 0).toLocaleString('pt-BR')}</strong>
              </span>
              <span className="px-2.5 py-1 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 font-bold flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                API 100% OK
              </span>
            </div>
          </div>

          {/* 5 Módulos em Grid Responsivo */}
          <nav className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-2.5">
            {/* Botão 1: Vitrine de Anúncios & Tabela 7D */}
            <button
              type="button"
              id="btn-menu-tabela-geral"
              onClick={() => setActiveListingTab('geral')}
              className={`p-3 rounded-2xl text-left transition flex items-start gap-2.5 cursor-pointer group min-w-0 ${
                activeListingTab === 'geral'
                  ? 'bg-gradient-to-r from-indigo-600 to-indigo-500 text-white shadow-xl shadow-indigo-600/30 border border-indigo-400/50'
                  : 'bg-white/[0.02] hover:bg-white/[0.06] text-slate-300 hover:text-white border border-white/5'
              }`}
            >
              <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 transition ${
                activeListingTab === 'geral'
                  ? 'bg-white/20 text-white'
                  : 'bg-indigo-500/15 text-indigo-400 group-hover:bg-indigo-500/25'
              }`}>
                <ShoppingBag className="w-4 h-4" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold truncate">Anúncios em Destaque</span>
                  <span className={`text-[9px] font-black px-1.5 py-0.5 rounded-full shrink-0 ${
                    activeListingTab === 'geral' ? 'bg-white/20 text-white' : 'bg-white/10 text-slate-300'
                  }`}>
                    {listings.length}
                  </span>
                </div>
                <p className={`text-[10px] line-clamp-2 mt-0.5 leading-tight ${
                  activeListingTab === 'geral' ? 'text-indigo-100' : 'text-slate-400'
                }`}>
                  Cards de anúncios + Tabela 7D
                </p>
              </div>
            </button>

            {/* Botão 2: Aba Status & Recomendações */}
            <button
              type="button"
              id="btn-menu-status-recom"
              onClick={() => setActiveListingTab('status_recom')}
              className={`p-3 rounded-2xl text-left transition flex items-start gap-2.5 cursor-pointer group min-w-0 ${
                activeListingTab === 'status_recom'
                  ? 'bg-gradient-to-r from-amber-500 to-yellow-500 text-slate-950 font-black shadow-xl shadow-amber-500/30 border border-amber-300'
                  : 'bg-white/[0.02] hover:bg-white/[0.06] text-slate-300 hover:text-white border border-white/5'
              }`}
            >
              <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 transition ${
                activeListingTab === 'status_recom'
                  ? 'bg-black/20 text-slate-950'
                  : 'bg-amber-500/15 text-amber-400 group-hover:bg-amber-500/25'
              }`}>
                <Sparkles className="w-4 h-4" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold truncate">Status & Recom.</span>
                  <span className={`text-[9px] font-black px-1.5 py-0.5 rounded-full shrink-0 ${
                    activeListingTab === 'status_recom' ? 'bg-black/20 text-slate-950' : 'bg-amber-500/20 text-amber-300'
                  }`}>
                    Checklist
                  </span>
                </div>
                <p className={`text-[10px] line-clamp-2 mt-0.5 leading-tight ${
                  activeListingTab === 'status_recom' ? 'text-slate-900 font-medium' : 'text-slate-400'
                }`}>
                  Diagnóstico acionável por anúncio
                </p>
              </div>
            </button>

            {/* Botão 3: Visitas em Tempo Real */}
            <button
              type="button"
              id="btn-menu-visitas"
              onClick={() => setActiveListingTab('visitas')}
              className={`p-3 rounded-2xl text-left transition flex items-start gap-2.5 cursor-pointer group min-w-0 ${
                activeListingTab === 'visitas'
                  ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-xl shadow-emerald-600/30 border border-emerald-400/50'
                  : 'bg-white/[0.02] hover:bg-white/[0.06] text-slate-300 hover:text-white border border-white/5'
              }`}
            >
              <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 transition ${
                activeListingTab === 'visitas'
                  ? 'bg-white/20 text-white'
                  : 'bg-emerald-500/15 text-emerald-400 group-hover:bg-emerald-500/25'
              }`}>
                <Activity className="w-4 h-4 animate-pulse" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold truncate">Visitas Ao Vivo</span>
                  <span className={`text-[9px] font-black px-1.5 py-0.5 rounded-full flex items-center gap-1 shrink-0 ${
                    activeListingTab === 'visitas'
                      ? 'bg-white/20 text-white'
                      : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                  }`}>
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                    LIVE
                  </span>
                </div>
                <p className={`text-[10px] line-clamp-2 mt-0.5 leading-tight ${
                  activeListingTab === 'visitas' ? 'text-emerald-100' : 'text-slate-400'
                }`}>
                  Fluxo ao vivo e tráfego 24h
                </p>
              </div>
            </button>

            {/* Botão 4: Termômetros de Vendas */}
            <button
              type="button"
              id="btn-menu-termometro"
              onClick={() => setActiveListingTab('termometro')}
              className={`p-3 rounded-2xl text-left transition flex items-start gap-2.5 cursor-pointer group min-w-0 ${
                activeListingTab === 'termometro'
                  ? 'bg-gradient-to-r from-rose-600 via-rose-500 to-amber-500 text-white font-bold shadow-xl shadow-rose-600/30 border border-rose-300/50'
                  : 'bg-white/[0.02] hover:bg-white/[0.06] text-slate-300 hover:text-white border border-white/5'
              }`}
            >
              <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 transition ${
                activeListingTab === 'termometro'
                  ? 'bg-white/20 text-white'
                  : 'bg-rose-500/15 text-rose-400 group-hover:bg-rose-500/25'
              }`}>
                <Flame className="w-4 h-4 text-rose-400" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold truncate">Termômetros</span>
                  <span className={`text-[9px] font-black px-1.5 py-0.5 rounded-full shrink-0 ${
                    activeListingTab === 'termometro'
                      ? 'bg-white/20 text-white'
                      : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                  }`}>
                    78%
                  </span>
                </div>
                <p className={`text-[10px] line-clamp-2 mt-0.5 leading-tight ${
                  activeListingTab === 'termometro' ? 'text-rose-100' : 'text-slate-400'
                }`}>
                  Conversão, pilares ML e score
                </p>
              </div>
            </button>

            {/* Botão 5: BOT de Indexação & Ficha Técnica (Campos Aparentes + Ocultos + Título + Descrição) */}
            <button
              type="button"
              onClick={() => setActiveListingTab('bot_indexacao')}
              className={`text-left p-3 rounded-2xl transition flex items-start gap-2.5 border cursor-pointer min-w-0 ${
                activeListingTab === 'bot_indexacao'
                  ? 'bg-gradient-to-r from-amber-500 to-yellow-500 text-slate-950 border-amber-300 shadow-lg shadow-amber-500/25'
                  : 'bg-amber-500/10 hover:bg-amber-500/20 text-amber-200 border-amber-500/30'
              }`}
            >
              <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                activeListingTab === 'bot_indexacao'
                  ? 'bg-slate-950/20 text-slate-950'
                  : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
              }`}>
                <Bot className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-black truncate">BOT Indexação</span>
                  <span className={`text-[9px] font-black px-1.5 py-0.5 rounded-full shrink-0 ${
                    activeListingTab === 'bot_indexacao'
                      ? 'bg-slate-950 text-amber-400'
                      : 'bg-amber-500/30 text-amber-200 border border-amber-400/40'
                  }`}>
                    BOT
                  </span>
                </div>
                <p className={`text-[10px] line-clamp-2 mt-0.5 leading-tight ${
                  activeListingTab === 'bot_indexacao' ? 'text-slate-900 font-medium' : 'text-amber-200/80'
                }`}>
                  Campos aparentes e ocultos, título e descrição
                </p>
              </div>
            </button>
          </nav>
        </div>

        {/* CONTEÚDO PRINCIPAL 100% LARGURA */}
        <div className="min-w-0 w-full space-y-5">
          {/* Barra de Pesquisa, Filtros e Ordenação + Destaque dos Anúncios */}
          <div className="bg-white/[0.03] rounded-3xl border border-white/10 p-5 sm:p-6 shadow-xl space-y-4 overflow-hidden">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  {activeListingTab === 'geral' && (
                    <>
                      <h4 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
                        <ShoppingBag className="w-5 h-5 text-amber-400" />
                        <span>Seus Anúncios em Destaque ({filteredListings.length} de {listings.length})</span>
                      </h4>
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-500/20 text-amber-300 border border-amber-500/30">
                        Destaque Principal
                      </span>
                    </>
                  )}
                  {activeListingTab === 'status_recom' && (
                    <>
                      <h4 className="text-base font-bold text-white flex items-center gap-2">
                        <Sparkles className="w-5 h-5 text-amber-400" />
                        <span>Aba de Status Operacional & Recomendações ({filteredListings.length})</span>
                      </h4>
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-500/20 text-amber-300 border border-amber-500/30">
                        Auditoria Ativa
                      </span>
                    </>
                  )}
                  {activeListingTab === 'visitas' && (
                    <>
                      <h4 className="text-base font-bold text-white flex items-center gap-2">
                        <Activity className="w-5 h-5 text-emerald-400 animate-pulse" />
                        <span>Monitoramento de Visitas em Tempo Real & Tráfego</span>
                      </h4>
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                        AO VIVO
                      </span>
                    </>
                  )}
                  {activeListingTab === 'termometro' && (
                    <>
                      <h4 className="text-base font-bold text-white flex items-center gap-2">
                        <Flame className="w-5 h-5 text-rose-400" />
                        <span>Termômetros de Vendas & Previsão de Conversão</span>
                      </h4>
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-rose-500/20 text-rose-300 border border-rose-500/30">
                        5 Pilares ML
                      </span>
                    </>
                  )}
                  {activeListingTab === 'conversao' && (
                    <>
                      <h4 className="text-base font-bold text-white flex items-center gap-2">
                        <Flame className="w-5 h-5 text-rose-400 animate-pulse" />
                        <span>Visitas em Tempo Real & Termômetro de Vendas</span>
                      </h4>
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-rose-500/20 text-rose-300 border border-rose-500/30">
                        AO VIVO
                      </span>
                    </>
                  )}
                  {activeListingTab === 'bot_indexacao' && (
                    <>
                      <h4 className="text-base font-bold text-white flex items-center gap-2">
                        <Bot className="w-5 h-5 text-amber-400" />
                        <span>BOT Analisador de Indexação — Campos Aparentes e Ocultos da Categoria, Título & Descrição</span>
                      </h4>
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-500/20 text-amber-300 border border-amber-500/30">
                        API Oficial ML
                      </span>
                    </>
                  )}
                </div>
                <p className="text-xs text-slate-400 mt-1">
                  {activeListingTab === 'geral' && 'Clique em qualquer anúncio abaixo para abrir automaticamente o BOT de Indexação, Ficha Técnica Semântica e Gerador de Prompt para Google Flow.'}
                  {activeListingTab === 'status_recom' && 'Diagnóstico completo da qualidade técnica e ficha cadastral de cada anúncio, com ações automáticas de melhoria prontas para envio à API.'}
                  {activeListingTab === 'visitas' && 'Acompanhe o tráfego ao vivo de visitantes em seus anúncios de impressão 3D, palavras-chave do Google/ML e horários nobres de compra.'}
                  {activeListingTab === 'termometro' && 'Identifique o termômetro de probabilidade de vendas de cada item e aplique as recomendações para multiplicar a taxa de conversão.'}
                  {activeListingTab === 'conversao' && 'Central integrada de tráfego, termômetros e otimização de conversão para multiplicar suas vendas no Mercado Livre.'}
                  {activeListingTab === 'bot_indexacao' && 'Inspecione 100% dos campos aparentes e ocultos da Ficha Técnica da categoria no Mercado Livre, veja o que falta preencher para melhorar a indexação e edite o Título e o Texto da Descrição.'}
                </p>
              </div>
            </div>

            {/* Filter and Sorting Toolbar */}
            <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 bg-black/40 p-3 rounded-2xl border border-white/5">
              {/* Search Input */}
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchListingQuery}
                  onChange={(e) => setSearchListingQuery(e.target.value)}
                  placeholder="Pesquisar anúncio por título ou MLB..."
                  className="w-full pl-9 pr-3 py-1.5 bg-white/5 border border-white/10 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400/50"
                />
                {searchListingQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchListingQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-slate-400 hover:text-white bg-white/10 px-1.5 py-0.5 rounded"
                  >
                    Limpar
                  </button>
                )}
              </div>

              {/* Status Filter */}
              <div className="flex items-center gap-1 bg-white/5 p-1 rounded-xl border border-white/5">
                <button
                  type="button"
                  onClick={() => setListingFilter('all')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                    listingFilter === 'all' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Todos ({listings.length})
                </button>
                <button
                  type="button"
                  onClick={() => setListingFilter('active')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                    listingFilter === 'active' ? 'bg-emerald-600 text-white shadow' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Ativos ({listingsSummary.active})
                </button>
                <button
                  type="button"
                  onClick={() => setListingFilter('paused')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                    listingFilter === 'paused' ? 'bg-amber-600 text-white shadow' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Pausados ({listingsSummary.paused})
                </button>
              </div>

              {/* Sort Selector */}
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-400 flex items-center gap-1 whitespace-nowrap">
                  <ArrowUpDown className="w-3.5 h-3.5 text-amber-400" />
                  <span>Ordem:</span>
                </span>
                <select
                  value={sortBy}
                  onChange={(e: any) => setSortBy(e.target.value)}
                  className="bg-white/5 border border-white/10 text-white rounded-xl px-2.5 py-1.5 text-xs font-bold focus:outline-none focus:border-amber-400/50"
                >
                  <option value="profitability" className="bg-slate-900 text-white">
                    💰 Mais Rentável (Padrão)
                  </option>
                  <option value="margin" className="bg-slate-900 text-white">
                    📈 Maior Margem %
                  </option>
                  <option value="sales" className="bg-slate-900 text-white">
                    🛍️ Mais Vendidos (7D)
                  </option>
                  <option value="visits" className="bg-slate-900 text-white">
                    👁️ Mais Visitados (7D)
                  </option>
                  <option value="price" className="bg-slate-900 text-white">
                    💲 Maior Preço
                  </option>
                </select>
              </div>
            </div>

            {/* VITRINE DE ANÚNCIOS EM DESTAQUE (EXIBIDA DIRETAMENTE NA VISÃO PRINCIPAL) */}
            {activeListingTab === 'geral' && (
              <div className="pt-2">
                {filteredListings.length === 0 ? (
                  <div className="py-12 text-center text-slate-400 bg-black/30 rounded-2xl border border-white/5">
                    Nenhum anúncio encontrado com os filtros selecionados.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {filteredListings.map((item, rankIdx) => {
                      const isActive = item.status === 'active';
                      const payout = item.payout;
                      const metrics = item.metrics7Days;
                      const isTop1 = rankIdx === 0 && sortBy === 'profitability';
                      const isTop2 = rankIdx === 1 && sortBy === 'profitability';
                      const isTop3 = rankIdx === 2 && sortBy === 'profitability';

                      return (
                        <div
                          key={item.id}
                          className="group rounded-3xl bg-gradient-to-b from-slate-900/95 to-slate-950/95 border border-white/10 hover:border-amber-400/50 p-4 sm:p-5 flex flex-col justify-between gap-4 shadow-xl transition-all hover:shadow-amber-500/10"
                        >
                          <div className="space-y-3.5">
                            {/* Top status + rank + thermometer */}
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`px-2.5 py-0.5 rounded-full font-mono font-black text-[11px] ${
                                    isTop1
                                      ? 'bg-amber-400 text-slate-950 shadow-sm shadow-amber-400/40'
                                      : isTop2
                                      ? 'bg-slate-300 text-slate-950'
                                      : isTop3
                                      ? 'bg-amber-700 text-amber-100'
                                      : 'bg-white/10 text-slate-300'
                                  }`}
                                >
                                  #{rankIdx + 1}
                                </span>
                                <span
                                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                                    isActive
                                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                      : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                                  }`}
                                >
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full ${
                                      isActive ? 'bg-emerald-400' : 'bg-amber-400'
                                    }`}
                                  />
                                  {isActive ? 'Ativo' : 'Pausado'}
                                </span>
                                <span className="text-[10px] font-mono text-slate-400">
                                  {item.id}
                                </span>
                              </div>

                              <MercadoLivreSalesThermometerBadge
                                listing={item}
                                onClick={() => {
                                  setSelectedDetailListing(item);
                                  setSelectedDetailRank(rankIdx);
                                  setSelectedDetailInitialTab('termometro_conversao');
                                }}
                              />
                            </div>

                            {/* Product Image & Title */}
                            <div
                              onClick={() => {
                                setSelectedDetailListing(item);
                                setSelectedDetailRank(rankIdx);
                                setSelectedDetailInitialTab('bot_indexacao');
                              }}
                              className="flex items-start gap-3.5 cursor-pointer"
                            >
                              <div className="w-20 h-20 rounded-2xl bg-white p-1.5 shrink-0 border border-white/20 overflow-hidden shadow-md group-hover:scale-[1.03] transition">
                                <img
                                  src={item.thumbnail}
                                  alt={item.title}
                                  className="w-full h-full object-contain"
                                  referrerPolicy="no-referrer"
                                />
                              </div>
                              <div className="flex-1 min-w-0 space-y-1.5">
                                <h5 className="text-sm font-black text-white group-hover:text-amber-300 transition line-clamp-2 leading-snug">
                                  {item.title}
                                </h5>
                                <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                                  <span className="px-2 py-0.5 rounded-md bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 font-bold">
                                    {item.listingTypeLabel || 'Premium'}
                                  </span>
                                  {item.freeShipping && (
                                    <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-bold flex items-center gap-1">
                                      <Truck className="w-3 h-3" />
                                      Frete Grátis
                                    </span>
                                  )}
                                  <span className="px-2 py-0.5 rounded-md bg-white/5 text-slate-300 border border-white/10 font-mono">
                                    Estoque: {item.availableQuantity ?? 0} un.
                                  </span>
                                </div>
                              </div>
                            </div>

                            {/* Key Financial & 7D Metrics Strip */}
                            <div className="grid grid-cols-3 gap-2 p-2.5 rounded-2xl bg-black/50 border border-white/10 text-center">
                              <div>
                                <span className="text-[9px] uppercase tracking-wider text-slate-400 block">
                                  Preço Venda
                                </span>
                                <span className="text-xs sm:text-sm font-black text-white font-mono">
                                  {(item.price ?? 0).toLocaleString('pt-BR', {
                                    style: 'currency',
                                    currency: 'BRL',
                                  })}
                                </span>
                              </div>
                              <div className="border-x border-white/10 px-1">
                                <span className="text-[9px] uppercase tracking-wider text-slate-400 block">
                                  Você Recebe
                                </span>
                                <span className="text-xs sm:text-sm font-black text-emerald-400 font-mono">
                                  {(payout?.netAmount || item.price * 0.83).toLocaleString('pt-BR', {
                                    style: 'currency',
                                    currency: 'BRL',
                                  })}
                                </span>
                              </div>
                              <div>
                                <span className="text-[9px] uppercase tracking-wider text-slate-400 block">
                                  7 Dias
                                </span>
                                <span className="text-xs font-bold text-sky-300 font-mono block">
                                  {metrics?.visits || 0} vis. • {metrics?.salesUnits || 0} vds
                                </span>
                              </div>
                            </div>
                          </div>

                          {/* Card Actions: Destaque para o BOT de Indexação + Vídeo Google Flow */}
                          <div className="space-y-2 pt-2 border-t border-white/10">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedDetailListing(item);
                                setSelectedDetailRank(rankIdx);
                                setSelectedDetailInitialTab('bot_indexacao');
                              }}
                              className="w-full py-2.5 px-3.5 rounded-xl bg-gradient-to-r from-amber-500 via-amber-400 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 font-black text-xs flex items-center justify-center gap-2 shadow-lg shadow-amber-500/20 transition cursor-pointer active:scale-95"
                            >
                              <Bot className="w-4 h-4 text-slate-950 shrink-0" />
                              <span>Abrir Anúncio • BOT Indexação & Vídeo</span>
                            </button>

                            <div className="grid grid-cols-3 gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedDetailListing(item);
                                  setSelectedDetailRank(rankIdx);
                                  setSelectedDetailInitialTab('ai_audit');
                                }}
                                className="py-1.5 px-2 rounded-lg bg-purple-500/15 hover:bg-purple-500/25 border border-purple-500/30 text-purple-200 font-bold text-[10px] flex items-center justify-center gap-1 transition cursor-pointer"
                              >
                                <Sparkles className="w-3 h-3 text-purple-300" />
                                <span>Análise IA</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedDetailListing(item);
                                  setSelectedDetailRank(rankIdx);
                                  setSelectedDetailInitialTab('descricao');
                                }}
                                className="py-1.5 px-2 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/30 text-sky-200 font-bold text-[10px] flex items-center justify-center gap-1 transition cursor-pointer"
                              >
                                <FileText className="w-3 h-3 text-sky-300" />
                                <span>Descrição</span>
                              </button>

                              <a
                                href={item.permalink}
                                target="_blank"
                                rel="noreferrer"
                                className="py-1.5 px-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white font-bold text-[10px] flex items-center justify-center gap-1 transition"
                              >
                                <ExternalLink className="w-3 h-3" />
                                <span>Ver no ML</span>
                              </a>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

        {/* CARD OCULTO (EXPANSÍVEL AO CLICAR): TABELA GERAL & MÉTRICAS COMPLETAS DE 7 DIAS */}
        {activeListingTab === 'geral' && (
          <div className="rounded-3xl border border-white/10 bg-white/[0.03] overflow-hidden shadow-xl transition-all">
            <button
              type="button"
              onClick={() => setIsGeneralTableOpen(prev => !prev)}
              className="w-full p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-left hover:bg-white/[0.03] transition cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-400 shrink-0">
                  <BarChart3 className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-sm sm:text-base font-bold text-white">
                      Tabela Geral & Métricas Completas de 7 Dias ({listings.length} anúncios)
                    </h4>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                      100% Carregado
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {isGeneralTableOpen
                      ? 'Clique para recolher a tabela comparativa completa de 7 dias.'
                      : 'Tabela recolhida para destacar os cards dos anúncios — clique aqui para expandir todas as colunas e gráficos de 7 dias.'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                <span className="px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-xs font-bold text-slate-200 flex items-center gap-1.5">
                  <span>{isGeneralTableOpen ? 'Ocultar Tabela Geral' : 'Abrir Tabela Geral (7 Dias)'}</span>
                  {isGeneralTableOpen ? (
                    <ChevronUp className="w-4 h-4 text-indigo-400" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-indigo-400" />
                  )}
                </span>
              </div>
            </button>

            {isGeneralTableOpen && (
              <div className="border-t border-white/10 bg-black/40 animate-in fade-in">
                {/* BARRA DE ROLAGEM HORIZONTAL NO CANTO SUPERIOR */}
                <div className="bg-slate-900/95 border-b border-white/10 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 backdrop-blur-md">
                  <div className="flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-xl bg-amber-500/20 text-amber-300 border border-amber-500/30 flex items-center justify-center shrink-0 shadow-sm shadow-amber-500/10">
                      <ArrowLeftRight className="w-3.5 h-3.5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-white tracking-wide">
                          Barra de Rolagem Superior
                        </span>
                        <span className="text-[10px] text-amber-300 font-bold bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 rounded-full">
                          Canto Superior
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-400 hidden sm:block">
                        Arraste a barra dourada logo abaixo ou use os botões para navegar entre todas as 9 colunas
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={handleScrollLeft}
                      className="px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/15 text-slate-300 hover:text-white transition flex items-center gap-1 text-xs font-bold border border-white/10 active:scale-95 cursor-pointer"
                      title="Rolar colunas para a esquerda"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      <span>Esquerda</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleScrollRight}
                      className="px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/15 text-slate-300 hover:text-white transition flex items-center gap-1 text-xs font-bold border border-white/10 active:scale-95 cursor-pointer"
                      title="Rolar colunas para a direita"
                    >
                      <span>Direita</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

            {/* A barra de rolagem física nativa no canto superior */}
            <div
              ref={topScrollRef}
              onScroll={handleTopScroll}
              className="overflow-x-auto overflow-y-hidden h-3.5 w-full bg-slate-950/90 border-b border-amber-500/30 cursor-ew-resize
                [&::-webkit-scrollbar]:h-2.5
                [&::-webkit-scrollbar-track]:bg-slate-950
                [&::-webkit-scrollbar-thumb]:bg-gradient-to-r
                [&::-webkit-scrollbar-thumb]:from-amber-500
                [&::-webkit-scrollbar-thumb]:via-yellow-400
                [&::-webkit-scrollbar-thumb]:to-amber-500
                [&::-webkit-scrollbar-thumb]:rounded-full
                hover:[&::-webkit-scrollbar-thumb]:from-amber-400
                hover:[&::-webkit-scrollbar-thumb]:to-yellow-300"
              style={{
                scrollbarWidth: 'thin',
                scrollbarColor: '#f59e0b #020617',
              }}
              title="Barra de rolagem superior: arraste para mover as colunas da tabela"
            >
              <div style={{ width: `${tableScrollWidth}px`, height: '1px' }} />
            </div>

            {/* Tabela de Anúncios com rolagem sincronizada e dimensões otimizadas */}
            <div
              ref={tableScrollRef}
              onScroll={handleTableScroll}
              className="overflow-x-auto"
            >
              <table ref={tableRef} className="w-full text-left text-xs min-w-[960px]">
                <thead>
                  <tr className="border-b border-white/10 text-slate-400 text-[10px] uppercase tracking-wider bg-white/[0.02]">
                  <th className="py-3 px-2.5 min-w-[200px]"># • Anúncio</th>
                  <th className="py-3 px-2 min-w-[80px]">Preço</th>
                  <th className="py-3 px-2 min-w-[85px]">Condições</th>
                  <th className="py-3 px-2 min-w-[105px]">Você Recebe</th>
                  <th className="py-3 px-2.5 min-w-[210px]">Métricas 7 Dias vs Mês Ant.</th>
                  <th className="py-3 px-2 min-w-[90px]">Qualidade</th>
                  <th className="py-3 px-2 min-w-[90px]">Exp. Compra</th>
                  <th className="py-3 px-2 min-w-[110px]">Status & Recom.</th>
                  <th className="py-3 px-2 min-w-[105px] text-center">Termômetro</th>
                  <th className="py-3 px-2.5 text-right min-w-[90px]">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {filteredListings.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-12 text-center text-slate-500">
                      Nenhum anúncio encontrado com os filtros selecionados.
                    </td>
                  </tr>
                ) : (
                  filteredListings.map((item, rankIdx) => {
                    const isActive = item.status === 'active';
                    const isPaused = item.status === 'paused';
                    const payout = item.payout;
                    const metrics = item.metrics7Days;
                    const quality = item.quality;
                    const exp = item.buyingExperience;
                    const statusInfo = item.statusAndRecommendations;

                    // Rank Styling
                    const isTop1 = rankIdx === 0 && sortBy === 'profitability';
                    const isTop2 = rankIdx === 1 && sortBy === 'profitability';
                    const isTop3 = rankIdx === 2 && sortBy === 'profitability';

                    return (
                      <tr key={item.id} className="hover:bg-white/[0.025] transition group">
                        {/* 1. Anúncio & Rank */}
                        <td className="py-3.5 px-3">
                          <div className="flex items-start gap-2.5">
                            {/* Rank badge */}
                            <span
                              className={`w-6 h-6 rounded-full flex items-center justify-center font-black text-[11px] shrink-0 font-mono ${
                                isTop1
                                  ? 'bg-amber-400 text-slate-950 shadow-md shadow-amber-400/40 ring-2 ring-amber-400/50'
                                  : isTop2
                                  ? 'bg-slate-300 text-slate-950 ring-1 ring-slate-200'
                                  : isTop3
                                  ? 'bg-amber-700 text-amber-100 ring-1 ring-amber-600'
                                  : 'bg-white/5 text-slate-400 border border-white/10'
                              }`}
                              title={`#${rankIdx + 1} na ordem de ${
                                sortBy === 'profitability' ? 'maior rentabilidade' : sortBy
                              }`}
                            >
                              {rankIdx + 1}
                            </span>

                            <img
                              src={item.thumbnail}
                              alt={item.title}
                              className="w-11 h-11 rounded-xl object-cover bg-black/40 border border-white/10 shrink-0 cursor-pointer hover:opacity-80 transition"
                              referrerPolicy="no-referrer"
                              onClick={() => {
                                setSelectedDetailListing(item);
                                setSelectedDetailRank(rankIdx);
                                setSelectedDetailInitialTab('bot_indexacao');
                              }}
                            />

                            <div className="max-w-xs">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedDetailListing(item);
                                  setSelectedDetailRank(rankIdx);
                                  setSelectedDetailInitialTab('bot_indexacao');
                                }}
                                className="font-bold text-white hover:text-amber-400 text-left transition line-clamp-2 cursor-pointer"
                                title="Abrir anúncio com BOT de Indexação e Ficha Técnica Semântica do Título"
                              >
                                {item.title}
                              </button>

                              <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[10px] text-slate-400 font-mono">
                                <span>MLB: {item.id}</span>
                                <span>•</span>
                                <span className="text-indigo-300 font-sans font-semibold">
                                  {item.listingTypeLabel || 'Premium'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedDetailListing(item);
                                    setSelectedDetailRank(rankIdx);
                                    setSelectedDetailInitialTab('bot_indexacao');
                                  }}
                                  className="px-2 py-0.5 rounded-md bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 font-sans font-black text-[9px] flex items-center gap-1 transition cursor-pointer shadow-sm"
                                  title="Abrir BOT de Indexação e Ficha Técnica Semântica deste anúncio"
                                >
                                  <Bot className="w-2.5 h-2.5 text-amber-400" />
                                  <span>BOT Indexação & Ficha</span>
                                </button>
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* 2. Preço */}
                        <td className="py-3.5 px-3">
                          <div className="font-bold text-white font-mono text-sm">
                            {(item.price ?? 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                          </div>
                          <span className="text-[10px] text-slate-400">
                            {item.listingTypeLabel || 'Premium'}
                          </span>
                        </td>

                        {/* 3. Condições */}
                        <td className="py-3.5 px-3">
                          <div className="space-y-1">
                            <span className="inline-block px-2 py-0.5 rounded-md text-[10px] font-bold bg-white/5 text-slate-300 border border-white/10">
                              {item.conditionLabel || 'Novo'}
                            </span>
                            <div>
                              {item.freeShipping ? (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-400">
                                  <Truck className="w-3 h-3" />
                                  Frete Grátis
                                </span>
                              ) : (
                                <span className="text-[10px] text-slate-400">
                                  Envio Padrão
                                </span>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* 4. Você Recebe */}
                        <td className="py-3.5 px-3">
                          <div className="space-y-0.5">
                            <div className="font-black text-emerald-400 font-mono text-sm">
                              {(payout?.netAmount || (item.price * 0.83)).toLocaleString('pt-BR', {
                                style: 'currency',
                                currency: 'BRL',
                              })}
                            </div>
                            <div className="text-[10px] text-amber-300 font-semibold flex items-center gap-1">
                              <span>Lucro 3D:</span>
                              <span className="font-mono font-bold">
                                {(payout?.netProfitUnit || 25).toLocaleString('pt-BR', {
                                  style: 'currency',
                                  currency: 'BRL',
                                })}
                              </span>
                            </div>
                            <div className="text-[9px] text-slate-400">
                              Margem: <strong className="text-emerald-400 font-mono">{payout?.profitMarginPercent || 45}%</strong>
                            </div>
                          </div>
                        </td>

                        {/* 5. Métricas Últimos 7 Dias (com Números e Gráficos Comparativos) */}
                        <td className="py-3.5 px-3">
                          <div className="flex items-center gap-3">
                            {/* Visitas Sparkline */}
                            <MercadoLivreMetricsSparkline
                              label="Visitas"
                              currentData={metrics?.dailyVisitsCurrent || [0, 0, 0, 0, 0, 0, 0]}
                              previousData={metrics?.dailyVisitsPrevious || [0, 0, 0, 0, 0, 0, 0]}
                              currentTotal={metrics?.visits || 0}
                              previousTotal={metrics?.visitsPreviousMonth || 0}
                              color="sky"
                            />

                            {/* Vendas Sparkline */}
                            <MercadoLivreMetricsSparkline
                              label="Vendas"
                              currentData={metrics?.dailySalesCurrent || [0, 0, 0, 0, 0, 0, 0]}
                              previousData={metrics?.dailySalesPrevious || [0, 0, 0, 0, 0, 0, 0]}
                              currentTotal={metrics?.salesUnits || 0}
                              previousTotal={metrics?.salesUnitsPreviousMonth || 0}
                              unit="un"
                              color="emerald"
                            />

                            {/* Conversão */}
                            <div className="flex flex-col min-w-[80px]">
                              <span className="text-[10px] text-slate-400 font-medium">Conversão:</span>
                              <div className="flex items-baseline gap-1 mt-0.5">
                                <span className="text-xs font-bold text-white font-mono">
                                  {metrics?.conversionRate || 0}%
                                </span>
                                {(metrics?.conversionRateDiffPp || 0) >= 0 ? (
                                  <span className="text-[9px] font-bold text-emerald-400 flex items-center">
                                    <TrendingUp className="w-2.5 h-2.5" />
                                    +{metrics?.conversionRateDiffPp} pp
                                  </span>
                                ) : (
                                  <span className="text-[9px] font-bold text-rose-400 flex items-center">
                                    <TrendingDown className="w-2.5 h-2.5" />
                                    {metrics?.conversionRateDiffPp} pp
                                  </span>
                                )}
                              </div>
                              <span className="text-[9px] text-slate-500 font-mono mt-0.5">
                                Mês ant: {metrics?.conversionRatePreviousMonth || 0}%
                              </span>
                            </div>
                          </div>
                        </td>

                        {/* 6. Qualidade de Anúncio */}
                        <td className="py-3.5 px-3">
                          <div className="space-y-1.5">
                            <div className="flex items-center gap-1.5">
                              <div className="w-10 bg-black/40 h-1.5 rounded-full overflow-hidden border border-white/10">
                                <div
                                  className="bg-indigo-400 h-full rounded-full"
                                  style={{ width: `${quality?.score || 85}%` }}
                                />
                              </div>
                              <span className="text-[11px] font-bold text-white font-mono">
                                {quality?.score || 85}/100
                              </span>
                            </div>
                            <span className="inline-block px-2 py-0.5 rounded-md text-[9px] font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                              {quality?.level || 'Profissional'}
                            </span>
                          </div>
                        </td>

                        {/* 7. Experiência de Compra */}
                        <td className="py-3.5 px-3">
                          <div className="space-y-1">
                            <span className="inline-block px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                              {exp?.buyerExperienceBadge || 'Excelente'}
                            </span>
                            <div className="text-[10px] text-slate-400 flex items-center gap-1">
                              <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                              <span className="font-bold text-white font-mono">{exp?.averageRating || 4.9}</span>
                              <span className="text-slate-500">({exp?.reviewsCount || 40})</span>
                            </div>
                            <div className="text-[9px] text-slate-500">
                              Reclamações: <strong className="text-emerald-400 font-mono">{exp?.claimsRate || 0.4}%</strong>
                            </div>
                          </div>
                        </td>

                        {/* 8. Status & Recomendações */}
                        <td className="py-3.5 px-3">
                          <div className="space-y-1.5">
                            <div>
                              {isActive && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                                  Ativo
                                </span>
                              )}
                              {isPaused && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                                  <Clock className="w-3 h-3" />
                                  Pausado
                                </span>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => {
                                setSelectedDetailListing(item);
                                setSelectedDetailRank(rankIdx);
                              }}
                              className="px-2 py-1 rounded-lg text-[10px] font-bold bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 transition flex items-center gap-1"
                              title="Abrir recomendações detalhadas"
                            >
                              <Sparkles className="w-3 h-3 text-amber-400" />
                              <span>{statusInfo?.recommendations?.length || 2} Recomendações</span>
                            </button>
                          </div>
                        </td>

                        {/* 8.5. Termômetro de Vendas & Conversão */}
                        <td className="py-3.5 px-3 text-center">
                          <div className="flex justify-center">
                            <MercadoLivreSalesThermometerBadge
                              listing={item}
                              onClick={() => {
                                setSelectedDetailListing(item);
                                setSelectedDetailRank(rankIdx);
                                setSelectedDetailInitialTab('termometro_conversao');
                              }}
                            />
                          </div>
                        </td>

                        {/* 9. Ações */}
                        <td className="py-3.5 px-3 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedDetailListing(item);
                                setSelectedDetailRank(rankIdx);
                                setSelectedDetailInitialTab('bot_indexacao');
                              }}
                              className="px-2.5 py-1 bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 rounded-lg text-[10px] font-black transition flex items-center gap-1 cursor-pointer shadow-sm active:scale-95"
                              title="Abrir anúncio com BOT Analisador de Indexação: Campos Aparentes e Ocultos da Categoria com Semântica do Título + Preenchimento Manual"
                            >
                              <Bot className="w-3.5 h-3.5 text-slate-950" />
                              <span>BOT Indexação & Ficha</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setSelectedDetailListing(item);
                                setSelectedDetailRank(rankIdx);
                                setSelectedDetailInitialTab('ai_audit');
                              }}
                              className="px-2.5 py-1 bg-gradient-to-r from-purple-500/25 via-amber-500/20 to-yellow-500/20 hover:from-purple-500/35 hover:to-amber-500/30 text-white border border-purple-500/30 rounded-lg text-[10px] font-bold transition flex items-center gap-1 shadow-sm active:scale-95 cursor-pointer"
                              title="Abrir diagnóstico completo com análise de IA, métricas e rentabilidade"
                            >
                              <Sparkles className="w-3 h-3 text-purple-300 animate-pulse" />
                              <span className="text-purple-200">Análise IA</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setSelectedDetailListing(item);
                                setSelectedDetailRank(rankIdx);
                                setSelectedDetailInitialTab('descricao');
                              }}
                              className="px-2 py-1 bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 hover:text-white rounded-lg text-[10px] font-bold transition border border-sky-500/25 flex items-center gap-1 cursor-pointer"
                              title="Editar texto original ou sugestão da IA e enviar direto ao Mercado Livre"
                            >
                              <FileText className="w-3 h-3 text-sky-400" />
                              <span>Descrição</span>
                            </button>

                            <a
                              href={item.permalink}
                              target="_blank"
                              rel="noreferrer"
                              className="p-1.5 bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white rounded-lg text-[10px] transition border border-white/10"
                              title="Abrir no Mercado Livre oficial"
                            >
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
                </tbody>
              </table>
              </div>
              </div>
            )}
          </div>
        )}

        {/* VIEW 2: ABA DEDICADA DE STATUS E RECOMENDAÇÕES */}
        {activeListingTab === 'status_recom' && (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Sparkles className="w-5 h-5 text-amber-400 shrink-0" />
                <p className="text-xs text-amber-200">
                  Visualização detalhada de <strong>Status Operacional & Recomendações de Otimização</strong> para cada anúncio da sua loja, ordenados do mais rentável para o menos.
                </p>
              </div>
              <span className="text-xs font-bold text-amber-300 whitespace-nowrap">
                {filteredListings.length} anúncios mapeados
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4">
              {filteredListings.map((item, rankIdx) => {
                const statusInfo = item.statusAndRecommendations;
                const payout = item.payout;
                const metrics = item.metrics7Days;

                return (
                  <div
                    key={item.id}
                    className="p-5 rounded-2xl bg-white/[0.025] border border-white/10 hover:border-amber-500/30 transition space-y-4"
                  >
                    {/* Listing Header */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/5 pb-3">
                      <div className="flex items-center gap-3">
                        <span className="w-7 h-7 rounded-xl bg-amber-400/20 text-amber-300 border border-amber-400/30 font-mono font-black text-xs flex items-center justify-center shrink-0">
                          #{rankIdx + 1}
                        </span>
                        <img
                          src={item.thumbnail}
                          alt={item.title}
                          className="w-12 h-12 rounded-xl object-cover bg-black/40 border border-white/10 shrink-0"
                          referrerPolicy="no-referrer"
                        />
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-white line-clamp-1">{item.title}</span>
                            <span className="text-[10px] text-slate-400 font-mono">MLB: {item.id}</span>
                          </div>
                          <div className="flex items-center gap-3 text-xs mt-0.5">
                            <span className="text-slate-400">
                              Preço: <strong className="text-white font-mono">R$ {item.price.toFixed(2)}</strong>
                            </span>
                            <span className="text-slate-400">
                              Repasse ML: <strong className="text-emerald-400 font-mono">R$ {payout?.netAmount?.toFixed(2) || (item.price * 0.83).toFixed(2)}</strong>
                            </span>
                            <span className="text-slate-400">
                              Lucro 7D: <strong className="text-amber-300 font-mono">R$ {metrics?.totalNetProfit7Days?.toFixed(2) || '0.00'}</strong>
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 self-start sm:self-center">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            item.status === 'active'
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                              : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                          }`}
                        >
                          {statusInfo?.operationalStatus || (item.status === 'active' ? 'Ativo' : 'Pausado')}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedDetailListing(item);
                            setSelectedDetailRank(rankIdx);
                            setSelectedDetailInitialTab('bot_indexacao');
                          }}
                          className="px-3 py-1.5 bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 font-black rounded-xl text-xs shadow-sm transition active:scale-95 flex items-center gap-1.5 cursor-pointer"
                        >
                          <Bot className="w-3.5 h-3.5 text-slate-950" />
                          <span>BOT Indexação & Ficha</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedDetailListing(item);
                            setSelectedDetailRank(rankIdx);
                            setSelectedDetailInitialTab('ai_audit');
                          }}
                          className="px-3 py-1.5 bg-gradient-to-r from-purple-600 via-amber-500 to-yellow-500 text-white font-bold rounded-xl text-xs shadow-sm transition active:scale-95 flex items-center gap-1.5 cursor-pointer"
                        >
                          <Sparkles className="w-3.5 h-3.5 text-purple-200" />
                          <span>Análise IA & Diagnóstico</span>
                        </button>
                      </div>
                    </div>

                    {/* Recommendations breakdown */}
                    <div className="space-y-2">
                      <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                        <Sparkles className="w-3 h-3 text-amber-400" />
                        <span>Recomendações e Oportunidades ({statusInfo?.recommendations?.length || 0})</span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        {statusInfo?.recommendations?.map((rec, rIdx) => (
                          <div
                            key={rIdx}
                            className="p-3 rounded-xl bg-black/30 border border-white/5 space-y-1.5 flex flex-col justify-between"
                          >
                            <div>
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold text-white flex items-center gap-1">
                                  {rec.category === 'seo' && <Tag className="w-3 h-3 text-purple-400" />}
                                  {rec.category === 'foto' && <Camera className="w-3 h-3 text-sky-400" />}
                                  {rec.category === 'preco' && <DollarSign className="w-3 h-3 text-teal-400" />}
                                  {rec.category === 'ficha_tecnica' && <Layers className="w-3 h-3 text-indigo-400" />}
                                  {rec.category === 'logistica' && <Truck className="w-3 h-3 text-emerald-400" />}
                                  {rec.category === 'estoque' && <Box className="w-3 h-3 text-amber-400" />}
                                  <span>{rec.title}</span>
                                </span>
                                <span
                                  className={`px-1.5 py-0.2 rounded text-[9px] font-black uppercase ${
                                    rec.priority === 'alta'
                                      ? 'bg-rose-500/20 text-rose-300'
                                      : rec.priority === 'media'
                                      ? 'bg-amber-500/20 text-amber-300'
                                      : 'bg-emerald-500/20 text-emerald-300'
                                  }`}
                                >
                                  {rec.priority}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-300 mt-1 leading-relaxed">{rec.description}</p>
                            </div>

                            <div className="flex items-center justify-between pt-1.5 border-t border-white/5 text-[10px]">
                              <span className="text-amber-300">Impacto: {rec.expectedImpact}</span>
                              {rec.suggestedActionLabel && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedDetailListing(item);
                                    setSelectedDetailRank(rankIdx);
                                  }}
                                  className="text-amber-400 hover:text-amber-300 font-bold underline"
                                >
                                  {rec.suggestedActionLabel} →
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* VIEW 3: ABA ANALISADOR DE VISITAS EM TEMPO REAL, TERMÔMETRO DE VENDAS & SUGESTÕES */}
        {(activeListingTab === 'conversao' || activeListingTab === 'visitas' || activeListingTab === 'termometro') && (
          <MercadoLivreConversionOptimizerTab
            listings={filteredListings}
            safeToast={safeToast}
            focusSection={
              activeListingTab === 'visitas'
                ? 'visitas'
                : activeListingTab === 'termometro'
                ? 'termometro'
                : 'all'
            }
            onSelectListing={(item, initialTab) => {
              setSelectedDetailListing(item);
              const idx = data.listings.findIndex((l) => l.id === item.id);
              setSelectedDetailRank(idx >= 0 ? idx : 0);
              setSelectedDetailInitialTab(initialTab || 'termometro_conversao');
            }}
          />
        )}

        {/* VIEW 4: ABA DEDICADA DO BOT ANALISADOR DE INDEXAÇÃO, CAMPOS APARENTES/OCULTOS DA CATEGORIA, TÍTULO & DESCRIÇÃO */}
        {activeListingTab === 'bot_indexacao' && (
          <MercadoLivreIndexationBot
            listings={filteredListings}
            activeAccountId={String(account.id || activeAccountId)}
            safeToast={safeToast}
            onListingUpdated={() => fetchDashboardData(true, String(account.id || activeAccountId))}
          />
        )}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* MODAL 1: REVISÃO E EDIÇÃO DAS OTIMIZAÇÕES AUTOMATIZADAS                   */}
      {/* Permite ver exatamente o que será alterado, editar campos e enviar à API  */}
      {/* ========================================================================= */}
      {selectedImprovement && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-in fade-in">
          <div className="w-full max-w-3xl max-h-[90vh] flex flex-col bg-slate-900 border border-amber-500/30 rounded-3xl shadow-2xl overflow-hidden">
            {/* Modal Header */}
            <div className="p-5 border-b border-white/10 flex items-center justify-between bg-gradient-to-r from-amber-500/15 via-yellow-500/5 to-transparent">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center shrink-0">
                  <Wand2 className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="text-sm font-bold text-white">{selectedImprovement.title}</h4>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-500/20 text-amber-300 border border-amber-500/30">
                      Revisão Prévia
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Veja o que a ferramenta planejou alterar. Você pode <strong>editar qualquer valor</strong> antes de aplicar as mudanças no Mercado Livre.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedImprovement(null)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-white/10 transition"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-5 flex-1">
              {/* Success Report Screen if already executed */}
              {appliedResults ? (
                <div className="p-5 bg-emerald-500/10 border border-emerald-500/30 rounded-2xl space-y-4 text-center">
                  <div className="w-12 h-12 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center mx-auto">
                    <CheckCheck className="w-6 h-6" />
                  </div>
                  <div>
                    <h5 className="text-white font-bold text-base">Otimizações Aplicadas com Sucesso!</h5>
                    <p className="text-xs text-slate-300 mt-1">
                      {appliedResults.processedCount} ajustes foram processados e sincronizados com o Mercado Livre.
                    </p>
                  </div>

                  <div className="text-left space-y-2 max-h-60 overflow-y-auto p-3 bg-black/40 rounded-xl border border-white/5 text-xs">
                    {appliedResults.results.map((res: any, idx: number) => (
                      <div key={idx} className="flex items-start gap-2 text-slate-300">
                        <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                        <span>{res.message}</span>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedImprovement(null);
                      setAppliedResults(null);
                    }}
                    className="px-5 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black rounded-xl shadow-lg shadow-emerald-500/20 transition"
                  >
                    Fechar e Ver Resultados
                  </button>
                </div>
              ) : editingChanges.length === 0 ? (
                <div className="py-12 text-center text-slate-400 space-y-3">
                  <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto" />
                  <div className="text-sm font-bold text-white">Nenhum anúncio requer alteração neste critério</div>
                  <p className="text-xs text-slate-400 max-w-sm mx-auto">
                    Todos os anúncios aplicáveis já estão de acordo com o padrão ideal ou as alterações foram desmarcadas.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center justify-between text-xs text-slate-400 bg-white/[0.02] p-3 rounded-2xl border border-white/5">
                    <div className="flex items-center gap-2">
                      <Sliders className="w-4 h-4 text-amber-400" />
                      <span>
                        Total de itens na lista de otimização: <strong>{editingChanges.length}</strong>
                      </span>
                    </div>
                    <span className="text-[11px] text-amber-300">
                      Você pode editar o campo de texto diretamente antes de enviar.
                    </span>
                  </div>

                  <div className="space-y-3">
                    {editingChanges.map((item, idx) => (
                      <div
                        key={idx}
                        className="p-4 bg-white/[0.02] border border-white/10 rounded-2xl space-y-3 hover:border-amber-500/30 transition"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <img
                              src={item.thumbnail}
                              alt={item.listingTitle}
                              className="w-12 h-12 rounded-xl object-cover bg-black border border-white/10 shrink-0"
                            />
                            <div>
                              <span className="text-[10px] font-mono text-slate-400 bg-white/5 px-2 py-0.5 rounded">
                                MLB: {item.listingId}
                              </span>
                              <h5 className="text-xs font-bold text-white mt-1 line-clamp-1">
                                {item.listingTitle}
                              </h5>
                              <span className="text-[11px] text-amber-400/90 font-medium">
                                Ajuste: {item.fieldName}
                              </span>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleRemoveChange(idx)}
                            className="text-slate-500 hover:text-rose-400 p-1 transition"
                            title="Remover este anúncio da lista de alteração"
                          >
                            <XCircle className="w-4 h-4" />
                          </button>
                        </div>

                        {/* Comparison: Current vs Suggested/Editable */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs pt-2 border-t border-white/5">
                          <div className="p-2.5 bg-black/30 rounded-xl border border-white/5 space-y-1">
                            <span className="text-[10px] uppercase font-bold text-slate-500 block">
                              Como está hoje (Atual):
                            </span>
                            <div className="text-slate-300 font-mono text-[11px] break-words">
                              {String(item.currentValue)}
                            </div>
                          </div>

                          <div className="p-2.5 bg-amber-500/[0.05] rounded-xl border border-amber-500/20 space-y-1">
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] uppercase font-bold text-amber-400 flex items-center gap-1">
                                <Edit3 className="w-3 h-3" />
                                <span>Como vai ficar (Editável):</span>
                              </span>
                              <span className="text-[9px] text-slate-400">Clique no campo para alterar</span>
                            </div>

                            {item.field === 'status' ? (
                              <select
                                value={item.userValue}
                                onChange={(e) => handleUserValueChange(idx, e.target.value)}
                                className="w-full bg-slate-900 text-white font-bold text-xs p-2 rounded-lg border border-white/10 focus:border-amber-400 outline-none"
                              >
                                <option value="active">active (Reativar Anúncio)</option>
                                <option value="paused">paused (Manter Pausado)</option>
                              </select>
                            ) : item.field === 'title' ? (
                              <div className="space-y-1">
                                <input
                                  type="text"
                                  maxLength={60}
                                  value={item.userValue}
                                  onChange={(e) => handleUserValueChange(idx, e.target.value)}
                                  className="w-full bg-slate-900 text-white font-medium text-xs p-2 rounded-lg border border-white/10 focus:border-amber-400 outline-none"
                                  placeholder="Digite o título otimizado..."
                                />
                                <div className="flex justify-between text-[10px] text-slate-400">
                                  <span>Limite do ML: 60 caracteres</span>
                                  <span className={item.userValue.length > 55 ? 'text-amber-400' : ''}>
                                    {item.userValue.length}/60
                                  </span>
                                </div>
                              </div>
                            ) : (
                              <input
                                type="text"
                                value={item.userValue}
                                onChange={(e) => handleUserValueChange(idx, e.target.value)}
                                className="w-full bg-slate-900 text-white font-medium text-xs p-2 rounded-lg border border-white/10 focus:border-amber-400 outline-none"
                              />
                            )}
                          </div>
                        </div>

                        <div className="text-[11px] text-slate-400 italic">
                          Motivo do ajuste: {item.reason}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer with Actions */}
            {!appliedResults && editingChanges.length > 0 && (
              <div className="p-4 border-t border-white/10 flex items-center justify-between bg-black/40">
                <button
                  type="button"
                  onClick={() => setSelectedImprovement(null)}
                  disabled={applyingOptimizations}
                  className="px-4 py-2 bg-white/5 hover:bg-white/10 text-slate-300 rounded-xl text-xs font-semibold transition"
                >
                  Cancelar
                </button>

                <div className="flex items-center gap-3">
                  <span className="text-[11px] text-slate-400 hidden sm:inline">
                    {editingChanges.length} alterações prontas para envio
                  </span>
                  <button
                    type="button"
                    onClick={handleApplyOptimizations}
                    disabled={applyingOptimizations}
                    className="px-5 py-2.5 bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 text-xs font-black rounded-xl shadow-lg shadow-amber-500/25 flex items-center gap-2 transition active:scale-95 disabled:opacity-50"
                  >
                    {applyingOptimizations ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>Enviando ao Mercado Livre...</span>
                      </>
                    ) : (
                      <>
                        <Wand2 className="w-4 h-4" />
                        <span>Confirmar e Aplicar no Mercado Livre</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 2: BOT DE INDEXAÇÃO & FICHA TÉCNICA COMPLETA (CAMPOS DA CATEGORIA)  */}
      {/* Analisa campos aparentes e ocultos, aponta o que falta preencher e        */}
      {/* permite alterar Título, Texto da Descrição e Ficha Técnica no ML          */}
      {/* ========================================================================= */}
      {selectedAd && (
        <MercadoLivreIndexationBot
          isModal={true}
          listings={listings}
          selectedListing={selectedAd}
          activeAccountId={String(account.id || activeAccountId)}
          onCloseModal={() => setSelectedAd(null)}
          safeToast={safeToast}
          onListingUpdated={() => fetchDashboardData(true, String(account.id || activeAccountId))}
        />
      )}

      {/* MODAL 3: DIAGNÓSTICO COMPLETO DO ANÚNCIO (STATUS, RECOMENDAÇÕES, GRÁFICOS 7D, RENTABILIDADE, ANÁLISE IA) */}
      {selectedDetailListing && (
        <MercadoLivreListingDetailModal
          listing={selectedDetailListing}
          rankIndex={selectedDetailRank}
          initialTab={selectedDetailInitialTab}
          safeToast={safeToast}
          onApplyAction={(action) => handleOpenOptimizationModal(action)}
          onListingUpdated={(updated) => {
            setSelectedDetailListing(updated);
            setData(prev => {
              if (!prev) return prev;
              return {
                ...prev,
                listings: prev.listings.map(l => (l.id === updated.id ? updated : l)),
              };
            });
          }}
          onClose={() => {
            setSelectedDetailListing(null);
            setSelectedDetailRank(undefined);
            setSelectedDetailInitialTab(undefined);
          }}
        />
      )}
        </div>
      </div>
    </div>
  );
};
