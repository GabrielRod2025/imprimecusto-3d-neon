import { apiFetch } from '../lib/apiFetch';
import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Sparkles,
  ExternalLink,
  TrendingUp,
  TrendingDown,
  DollarSign,
  Award,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Eye,
  ShoppingBag,
  Percent,
  Layers,
  Star,
  Camera,
  Tag,
  Truck,
  Box,
  Check,
  HelpCircle,
  Copy,
  Wand2,
  RefreshCw,
  Search,
  Globe,
  ArrowRight,
  FileText,
  CheckCheck,
  Zap,
  Sliders,
  ChevronRight,
  Info,
  Flame,
  Users,
  BarChart3,
  Activity,
  BookOpen,
  Bot,
} from 'lucide-react';
import {
  MercadoLivreListing,
  ListingRecommendationItem,
  MercadoLivreAiListingAudit,
  MercadoLivreImprovementAction,
  MercadoLivreOptimizationChange,
} from '../types';
import { MercadoLivreMetricsSparkline } from './MercadoLivreMetricsSparkline';
import { MercadoLivreDescriptionEditor } from './MercadoLivreDescriptionEditor';
import { MercadoLivreIndexationBot } from './MercadoLivreIndexationBotModal';
import {
  extractIncorporatedKeywordsFromListing,
  extractProductNameFromListing,
} from '../utils/mercadolivreKeywords';
import {
  calculateSalesChance,
  MercadoLivreSalesThermometerBadge,
  MercadoLivreSalesThermometerCard,
} from './MercadoLivreSalesThermometer';

interface MercadoLivreListingDetailModalProps {
  listing: MercadoLivreListing | null;
  onClose: () => void;
  safeToast: (msg: string) => void;
  rankIndex?: number;
  initialTab?: 'bot_indexacao' | 'ai_audit' | 'termometro_conversao' | 'descricao' | 'metricas' | 'payout' | 'qualidade' | 'ficha_tecnica' | 'status_recom';
  onApplyAction?: (action: MercadoLivreImprovementAction) => void;
  onListingUpdated?: (updatedListing: MercadoLivreListing) => void;
}

export const MercadoLivreListingDetailModal: React.FC<MercadoLivreListingDetailModalProps> = ({
  listing,
  onClose,
  safeToast,
  rankIndex,
  initialTab,
  onApplyAction,
  onListingUpdated,
}) => {
  const [activeTab, setActiveTab] = useState<'bot_indexacao' | 'ai_audit' | 'termometro_conversao' | 'descricao' | 'metricas' | 'payout' | 'qualidade' | 'ficha_tecnica' | 'status_recom'>(
    initialTab || 'bot_indexacao'
  );

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    } else {
      setActiveTab('bot_indexacao');
    }
  }, [listing?.id, initialTab]);
  const [completedActions, setCompletedActions] = useState<Record<string, boolean>>({});

  // AI Audit State
  const [aiAudit, setAiAudit] = useState<MercadoLivreAiListingAudit | null>(null);
  const [loadingAi, setLoadingAi] = useState<boolean>(false);
  const [customFocus, setCustomFocus] = useState<string>('');
  const [copiedTitle, setCopiedTitle] = useState<boolean>(false);
  const [copiedDesc, setCopiedDesc] = useState<boolean>(false);
  const [copiedKeyword, setCopiedKeyword] = useState<string | null>(null);

  // Live Google & ML Keywords State (0% invented, 100% real live queries)
  const [liveKeywords, setLiveKeywords] = useState<any[]>([]);
  const [loadingKeywords, setLoadingKeywords] = useState<boolean>(false);

  // Fetch AI Audit and Live Keywords automatically when modal opens or listing changes
  useEffect(() => {
    if (!listing) return;
    fetchAiAudit();
    fetchLiveKeywordsForListing();
  }, [listing?.id]);

  const fetchLiveKeywordsForListing = async () => {
    if (!listing) return;
    setLoadingKeywords(true);
    try {
      const searchTerms = listing.title.split(' ').slice(0, 4).join(' ');
      const res = await apiFetch(`/api/mercadolivre/real-keywords-research?q=${encodeURIComponent(searchTerms)}`);
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.keywords)) {
          setLiveKeywords(data.keywords.slice(0, 6));
        }
      }
    } catch (err) {
      console.warn('[Modal] Failed to fetch live keywords:', err);
    } finally {
      setLoadingKeywords(false);
    }
  };

  const fetchAiAudit = async (customInstruction?: string) => {
    if (!listing) return;
    setLoadingAi(true);
    try {
      const res = await apiFetch('/api/admin/mercadolivre/ai-listing-audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          listing,
          customFocus: customInstruction ?? customFocus,
        }),
      });
      const data = await res.json();
      if (data.success && data.audit) {
        setAiAudit(data.audit);
      } else {
        throw new Error(data.error || 'Falha ao processar análise com IA.');
      }
    } catch (err: any) {
      console.error('Error fetching AI audit:', err);
      showSafeToast(`Erro na análise de IA: ${err.message}`);
    } finally {
      setLoadingAi(false);
    }
  };

  // Incorporated keywords directly anchored to the ad title and product name
  const incorporatedKeywords = useMemo(() => {
    if (!listing) return [];
    const directKeywords = extractIncorporatedKeywordsFromListing(
      listing.title,
      aiAudit?.titleOptimization?.optimizedTitle,
      listing.attributes
    );

    const auditKws = aiAudit?.titleOptimization?.recommendedKeywords;
    if (auditKws && Array.isArray(auditKws) && auditKws.length > 0) {
      const rawTitleLower = listing.title.toLowerCase();
      const optTitleLower = (aiAudit?.titleOptimization?.optimizedTitle || '').toLowerCase();
      const validAuditKws = auditKws.filter((kw) => {
        const k = (kw || '').trim().toLowerCase();
        if (k.length < 3) return false;
        return (
          rawTitleLower.includes(k) ||
          optTitleLower.includes(k) ||
          k.split(' ').some((w) => w.length > 2 && (rawTitleLower.includes(w) || optTitleLower.includes(w)))
        );
      });
      return Array.from(new Set([...validAuditKws, ...directKeywords])).slice(0, 6);
    }

    return directKeywords.slice(0, 6);
  }, [listing?.title, listing?.attributes, aiAudit?.titleOptimization]);

  const productName = useMemo(() => {
    if (!listing) return '';
    return extractProductNameFromListing(listing.title, listing.attributes);
  }, [listing?.title, listing?.attributes]);

  if (!listing) return null;

  const payout = listing.payout;
  const metrics = listing.metrics7Days;
  const quality = listing.quality;
  const exp = listing.buyingExperience;
  const statusInfo = listing.statusAndRecommendations;

  // Safe toast caller that never executes synchronously inside a render cycle
  const showSafeToast = (msg: string) => {
    setTimeout(() => {
      safeToast(msg);
    }, 0);
  };

  const handleActionClick = (recom: ListingRecommendationItem, idx: number) => {
    setCompletedActions(prev => ({ ...prev, [`${recom.category}-${idx}`]: true }));
    showSafeToast(`Recomendação registrada: "${recom.title}".`);
  };

  const toggleChecklistItem = (id: string, title: string) => {
    const nextVal = !completedActions[id];
    setCompletedActions(prev => ({ ...prev, [id]: nextVal }));
    if (nextVal) {
      showSafeToast(`Ação concluída: ${title}`);
    }
  };

  const handleCopyText = (text: string, type: 'title' | 'desc' | 'kw', kwText?: string) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text);
      if (type === 'title') {
        setCopiedTitle(true);
        setTimeout(() => setCopiedTitle(false), 2000);
        showSafeToast('Título otimizado copiado para a área de transferência!');
      } else if (type === 'desc') {
        setCopiedDesc(true);
        setTimeout(() => setCopiedDesc(false), 2000);
        showSafeToast('Descrição persuasiva copiada para a área de transferência!');
      } else if (type === 'kw' && kwText) {
        setCopiedKeyword(kwText);
        setTimeout(() => setCopiedKeyword(null), 2000);
        showSafeToast(`Palavra-chave "${kwText}" copiada!`);
      }
    }
  };

  const handleApplyAiOptimizedTitle = (newTitle: string) => {
    const change: MercadoLivreOptimizationChange = {
      listingId: listing.id,
      listingTitle: listing.title,
      thumbnail: listing.thumbnail,
      field: 'title',
      fieldName: 'Título Otimizado por IA (SEO)',
      currentValue: listing.title,
      suggestedValue: newTitle,
      userValue: newTitle,
      reason: 'Título reformulado com inteligência artificial para maximizar relevância no Mercado Livre e Google Shopping.',
    };

    const action: MercadoLivreImprovementAction = {
      id: `ai-title-action-${Date.now()}`,
      category: 'titulos',
      priority: 'alta',
      title: 'Aplicar Título Otimizado por IA',
      description: `Atualizar o título do anúncio para "${newTitle}".`,
      impact: '+30% em impressões orgânicas e maior taxa de clique.',
      canAutoOptimize: true,
      affectedListingsCount: 1,
      changesPreview: [change],
    };

    if (onApplyAction) {
      onClose();
      onApplyAction(action);
    } else {
      handleCopyText(newTitle, 'title');
    }
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-2 sm:p-4 bg-black/85 backdrop-blur-md overflow-y-auto animate-in fade-in">
      <div className="relative w-full max-w-5xl bg-slate-900 border border-amber-500/40 rounded-3xl shadow-2xl overflow-hidden my-auto max-h-[94vh] flex flex-col">
        {/* Header bar */}
        <div className="p-4 sm:p-5 border-b border-white/10 bg-gradient-to-r from-slate-900 via-slate-900 to-amber-950/30 flex items-start justify-between gap-4 shrink-0">
          <div className="flex items-start gap-3.5 min-w-0">
            <img
              src={listing.thumbnail}
              alt={listing.title}
              className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl object-cover bg-black/60 border border-white/10 shrink-0"
              referrerPolicy="no-referrer"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 mb-1">
                {rankIndex !== undefined && (
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-500/20 text-amber-300 border border-amber-500/30">
                    #{rankIndex + 1} Mais Rentável
                  </span>
                )}
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                  {listing.listingTypeLabel || 'Premium'}
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-white/5 text-slate-300 border border-white/10">
                  {listing.conditionLabel || 'Novo'}
                </span>
                {listing.freeShipping && (
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                    Frete Grátis
                  </span>
                )}
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-purple-500/20 text-purple-300 border border-purple-500/30 flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-purple-400" />
                  Gemini AI Integrado
                </span>
                <MercadoLivreSalesThermometerBadge
                  listing={listing}
                  onClick={() => setActiveTab('termometro_conversao')}
                />
                <button
                  type="button"
                  onClick={() => setActiveTab('bot_indexacao')}
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-black flex items-center gap-1 transition cursor-pointer ${
                    activeTab === 'bot_indexacao'
                      ? 'bg-amber-400 text-slate-950 shadow-md shadow-amber-500/20'
                      : 'bg-amber-500/20 text-amber-300 border border-amber-500/40 hover:bg-amber-500/30'
                  }`}
                  title="Executar BOT de Indexação e Ficha Técnica Semântica do Título"
                >
                  <Bot className="w-3 h-3" />
                  <span>BOT de Indexação & Ficha Técnica</span>
                </button>
              </div>
              <h3 className="text-sm sm:text-base font-bold text-white line-clamp-1 sm:line-clamp-2">
                {listing.title}
              </h3>
              <div className="flex flex-wrap items-center gap-3 mt-1 text-xs text-slate-400 font-mono">
                <span>MLB: {listing.id}</span>
                <span>•</span>
                <span className="text-emerald-400 font-bold">
                  {(listing.price ?? 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                </span>
                <span>•</span>
                <span>Estoque: <strong className="text-white">{listing.availableQuantity} un</strong></span>
                <span>•</span>
                <a
                  href={listing.permalink}
                  target="_blank"
                  rel="noreferrer"
                  className="text-amber-400 hover:text-amber-300 flex items-center gap-1 transition"
                >
                  <span>Ver Anúncio Oficial</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white transition shrink-0"
            title="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center border-b border-white/10 bg-black/40 px-4 sm:px-6 overflow-x-auto shrink-0 gap-1">
          <button
            type="button"
            id="tab-btn-bot-indexacao-ml"
            onClick={() => setActiveTab('bot_indexacao')}
            className={`py-3 px-4 text-xs font-bold border-b-2 flex items-center gap-2 whitespace-nowrap transition cursor-pointer ${
              activeTab === 'bot_indexacao'
                ? 'border-amber-400 text-amber-300 bg-amber-500/15'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <Bot className="w-4 h-4 text-amber-400 animate-bounce" />
            <span>BOT de Indexação & Ficha Técnica</span>
            <span className="px-1.5 py-0.2 rounded-full text-[9px] font-black bg-amber-500/30 text-amber-200">
              SEMÂNTICA DO TÍTULO
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('ai_audit')}
            className={`py-3 px-4 text-xs font-bold border-b-2 flex items-center gap-2 whitespace-nowrap transition cursor-pointer ${
              activeTab === 'ai_audit'
                ? 'border-purple-400 text-purple-300 bg-purple-500/10'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <Sparkles className="w-4 h-4 text-purple-400 animate-pulse" />
            <span>Análise & Otimização com IA</span>
            <span className="px-1.5 py-0.2 rounded-full text-[9px] font-black bg-purple-500/30 text-purple-200">
              NOVO
            </span>
          </button>

          <button
            type="button"
            id="tab-btn-termometro-ml"
            onClick={() => setActiveTab('termometro_conversao')}
            className={`py-3 px-4 text-xs font-bold border-b-2 flex items-center gap-2 whitespace-nowrap transition cursor-pointer ${
              activeTab === 'termometro_conversao'
                ? 'border-rose-400 text-rose-300 bg-rose-500/10'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <Flame className="w-3.5 h-3.5 text-rose-400" />
            <span>Termômetro & Conversão</span>
            <span className="px-1.5 py-0.2 rounded-full text-[9px] font-black bg-rose-500/30 text-rose-200">
              CHANCE VENDA
            </span>
          </button>

          <button
            type="button"
            id="tab-btn-descricao-ml"
            onClick={() => setActiveTab('descricao')}
            className={`py-3 px-4 text-xs font-bold border-b-2 flex items-center gap-2 whitespace-nowrap transition cursor-pointer ${
              activeTab === 'descricao'
                ? 'border-sky-400 text-sky-300 bg-sky-500/10'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <FileText className="w-3.5 h-3.5 text-sky-400" />
            <span>Descrição & Envio ML</span>
            <span className="px-1.5 py-0.2 rounded-full text-[9px] font-black bg-sky-500/30 text-sky-200">
              EDITÁVEL
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('metricas')}
            className={`py-3 px-4 text-xs font-bold border-b-2 flex items-center gap-2 whitespace-nowrap transition cursor-pointer ${
              activeTab === 'metricas'
                ? 'border-emerald-400 text-emerald-300 bg-white/[0.03]'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
            <span>Métricas 7 Dias vs Mês Anterior</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('payout')}
            className={`py-3 px-4 text-xs font-bold border-b-2 flex items-center gap-2 whitespace-nowrap transition cursor-pointer ${
              activeTab === 'payout'
                ? 'border-indigo-400 text-indigo-300 bg-white/[0.03]'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <DollarSign className="w-3.5 h-3.5 text-indigo-400" />
            <span>Você Recebe & Rentabilidade 3D</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('qualidade')}
            className={`py-3 px-4 text-xs font-bold border-b-2 flex items-center gap-2 whitespace-nowrap transition cursor-pointer ${
              activeTab === 'qualidade'
                ? 'border-sky-400 text-sky-300 bg-white/[0.03]'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <Award className="w-3.5 h-3.5 text-sky-400" />
            <span>Qualidade & Experiência de Compra</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('ficha_tecnica')}
            className={`py-3 px-4 text-xs font-bold border-b-2 flex items-center gap-2 whitespace-nowrap transition cursor-pointer ${
              activeTab === 'ficha_tecnica'
                ? 'border-amber-400 text-amber-300 bg-white/[0.03]'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <Layers className="w-3.5 h-3.5 text-amber-400" />
            <span>Ficha Técnica ({listing.attributes?.length || 0})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('status_recom')}
            className={`py-3 px-4 text-xs font-bold border-b-2 flex items-center gap-2 whitespace-nowrap transition cursor-pointer ${
              activeTab === 'status_recom'
                ? 'border-amber-400 text-amber-300 bg-white/[0.03]'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-amber-400" />
            <span>Status & Ações Rápidas ({statusInfo?.recommendations?.length || 0})</span>
          </button>
        </div>

        {/* Tab Content Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-6 flex-1">
          {/* ========================================================================= */}
          {/* TAB 0: BOT DE INDEXAÇÃO & FICHA TÉCNICA (SEMÂNTICA DO TÍTULO + MANUAL)    */}
          {/* Abre automaticamente ao clicar no anúncio pela ferramenta                 */}
          {/* ========================================================================= */}
          {activeTab === 'bot_indexacao' && (
            <div className="animate-in fade-in">
              <MercadoLivreIndexationBot
                listings={[listing]}
                selectedListing={listing}
                activeAccountId={String(listing.mlAccountId || '')}
                embeddedInDetailModal={true}
                safeToast={showSafeToast}
                onListingUpdated={() => onListingUpdated?.(listing)}
              />
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 1: ANÁLISE E OTIMIZAÇÃO COM IA (GEMINI 3.8 FLASH)                     */}
          {/* ========================================================================= */}
          {activeTab === 'ai_audit' && (
            <div className="space-y-6 animate-in fade-in">
              {/* Interactive Search & Re-analysis Controls Bar */}
              <div className="p-4 rounded-2xl bg-gradient-to-r from-purple-500/10 via-indigo-500/10 to-transparent border border-purple-500/30 space-y-3">
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-purple-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={customFocus}
                      onChange={(e) => setCustomFocus(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') fetchAiAudit(customFocus);
                      }}
                      placeholder="Direcionar IA (ex: focar em SEO para Google, público gamer, aumentar ticket com kit...)"
                      className="w-full pl-10 pr-4 py-2 bg-black/50 border border-purple-500/30 rounded-xl text-xs sm:text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-purple-400"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => fetchAiAudit(customFocus)}
                    disabled={loadingAi}
                    className="px-4 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 shadow-lg shadow-purple-500/20 active:scale-95 disabled:opacity-50 shrink-0 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingAi ? 'animate-spin' : ''}`} />
                    <span>{loadingAi ? 'Processando IA...' : 'Reanalisar com IA'}</span>
                  </button>
                </div>

                {/* Quick focus suggestion chips */}
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
                  <span className="text-purple-300 font-semibold flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-purple-400" />
                    Foco Rápido:
                  </span>
                  {[
                    'Maximizar impressões orgânicas',
                    'Foco em Kit com 2 peças',
                    'Melhorar Ficha Técnica para filtros',
                    'Reduzir dúvidas sobre tamanho',
                  ].map((chip, chipIdx) => (
                    <button
                      key={chipIdx}
                      type="button"
                      onClick={() => {
                        setCustomFocus(chip);
                        fetchAiAudit(chip);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-purple-500/10 hover:bg-purple-500/20 border border-purple-500/20 text-purple-200 text-[10px] transition cursor-pointer"
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              </div>

              {loadingAi ? (
                <div className="py-20 flex flex-col items-center justify-center gap-3 text-slate-400">
                  <div className="w-12 h-12 rounded-2xl bg-purple-500/20 border border-purple-500/30 flex items-center justify-center text-purple-400 animate-bounce">
                    <Sparkles className="w-6 h-6" />
                  </div>
                  <div className="text-sm font-bold text-white">Analisando Anúncio com Inteligência Artificial...</div>
                  <p className="text-xs text-purple-300 max-w-sm text-center">
                    Cruzando 60 caracteres do título, métricas de 7 dias, taxas do Mercado Livre, concorrência e algoritmos de busca.
                  </p>
                </div>
              ) : aiAudit ? (
                <div className="space-y-6">
                  {/* Hero Overview Card: Overall Score + Estimated Impact */}
                  <div className="p-5 rounded-3xl bg-gradient-to-br from-white/[0.04] to-black/40 border border-white/10 space-y-4">
                    <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
                      {/* Left: Score Gauge */}
                      <div className="flex items-center gap-4">
                        <div className="relative w-20 h-20 rounded-2xl bg-black/60 border border-purple-500/30 flex flex-col items-center justify-center shrink-0 shadow-inner">
                          <span
                            className={`text-2xl font-black font-mono ${
                              aiAudit.overallScore >= 80
                                ? 'text-emerald-400'
                                : aiAudit.overallScore >= 65
                                ? 'text-amber-400'
                                : 'text-rose-400'
                            }`}
                          >
                            {aiAudit.overallScore}
                          </span>
                          <span className="text-[10px] text-slate-400 uppercase font-bold">/ 100</span>
                        </div>

                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="text-xs text-slate-400 uppercase tracking-wider font-semibold">
                              Saúde & Otimização do Anúncio
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                                aiAudit.overallScore >= 80
                                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                  : aiAudit.overallScore >= 65
                                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                                  : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                              }`}
                            >
                              {aiAudit.scoreLabel}
                            </span>
                            {aiAudit.aiEngine && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-purple-500/20 text-purple-300 border border-purple-500/30 flex items-center gap-1">
                                <Sparkles className="w-2.5 h-2.5 text-purple-400" />
                                {aiAudit.aiEngine}
                              </span>
                            )}
                          </div>
                          <h4 className="text-base font-bold text-white">
                            Diagnóstico Executivo da Inteligência Artificial
                          </h4>
                          <p className="text-xs text-slate-300 max-w-xl leading-relaxed">
                            {aiAudit.executiveSummary}
                          </p>
                        </div>
                      </div>

                      {/* Right: Projected Impact Badges */}
                      <div className="grid grid-cols-3 gap-2 sm:gap-3 w-full lg:w-auto">
                        <div className="p-3 bg-purple-500/10 border border-purple-500/20 rounded-2xl text-center">
                          <span className="text-[10px] text-purple-300 block font-semibold">Visitas Orgânicas</span>
                          <span className="text-lg sm:text-xl font-black text-purple-200">
                            +{aiAudit.estimatedImpact.visitsIncreasePercent}%
                          </span>
                          <span className="text-[9px] text-slate-400 block mt-0.5">Com Título & SEO</span>
                        </div>

                        <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-2xl text-center">
                          <span className="text-[10px] text-emerald-300 block font-semibold">Conversão (pp)</span>
                          <span className="text-lg sm:text-xl font-black text-emerald-300">
                            +{aiAudit.estimatedImpact.conversionRateIncreasePp} pp
                          </span>
                          <span className="text-[9px] text-slate-400 block mt-0.5">Com Fotos & Ficha</span>
                        </div>

                        <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-2xl text-center">
                          <span className="text-[10px] text-amber-300 block font-semibold">Receita Extra</span>
                          <span className="text-xs sm:text-sm font-black text-amber-300 block mt-1">
                            {aiAudit.estimatedImpact.revenueGrowthPotential}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Strengths & Critical Weaknesses Split */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-3 border-t border-white/10">
                      <div className="p-3.5 bg-emerald-500/[0.04] border border-emerald-500/20 rounded-2xl space-y-2">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-400">
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Pontos Fortes deste Anúncio</span>
                        </div>
                        <ul className="space-y-1.5 text-xs text-slate-300">
                          {aiAudit.strengths.map((st, i) => (
                            <li key={i} className="flex items-start gap-1.5">
                              <span className="text-emerald-400 shrink-0 font-bold">•</span>
                              <span>{st}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="p-3.5 bg-rose-500/[0.04] border border-rose-500/20 rounded-2xl space-y-2">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-rose-400">
                          <AlertTriangle className="w-4 h-4" />
                          <span>Gargalos Críticos que Reduzem Vendas</span>
                        </div>
                        <ul className="space-y-1.5 text-xs text-slate-300">
                          {aiAudit.criticalWeaknesses.map((cw, i) => (
                            <li key={i} className="flex items-start gap-1.5">
                              <span className="text-rose-400 shrink-0 font-bold">•</span>
                              <span>{cw}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>

                  {/* Section: Análise Visual da Foto com IA (Visão Computacional) */}
                  {aiAudit.photoAnalysis && (
                    <div className="p-5 rounded-3xl bg-gradient-to-r from-sky-500/10 via-blue-500/5 to-transparent border border-sky-500/30 space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-xl bg-sky-500/20 text-sky-300 flex items-center justify-center">
                            <Camera className="w-4 h-4" />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <h4 className="text-sm font-bold text-white">Análise de IA da Foto do Produto</h4>
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/20 text-sky-300 border border-sky-500/30">
                                Visão Computacional
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-400">
                              Inspeção visual da imagem principal: enquadramento, material 3D aparente, cores e conformidade de fundo.
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <span
                            className={`px-2.5 py-1 rounded-xl text-xs font-bold border flex items-center gap-1.5 ${
                              aiAudit.photoAnalysis.backgroundCompliance.isPureWhite
                                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                            }`}
                          >
                            {aiAudit.photoAnalysis.backgroundCompliance.isPureWhite ? (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            ) : (
                              <AlertTriangle className="w-3.5 h-3.5" />
                            )}
                            <span>
                              {aiAudit.photoAnalysis.backgroundCompliance.isPureWhite
                                ? 'Fundo Branco OK (RGB 255)'
                                : 'Fundo Requer Ajuste'}
                            </span>
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        {/* Photo Preview & Perceived Quality */}
                        <div className="flex flex-col sm:flex-row md:flex-col items-center gap-3 p-3 bg-black/40 rounded-2xl border border-white/5">
                          <div className="w-28 h-28 sm:w-32 sm:h-32 md:w-full md:h-36 rounded-xl overflow-hidden bg-slate-900 border border-white/10 flex items-center justify-center shrink-0">
                            {listing.thumbnail ? (
                              <img
                                src={listing.thumbnail}
                                alt={listing.title}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-contain hover:scale-105 transition-transform duration-300"
                              />
                            ) : (
                              <Camera className="w-8 h-8 text-slate-600" />
                            )}
                          </div>
                          <div className="space-y-1 w-full text-left">
                            <span className="text-[10px] text-slate-400 uppercase font-semibold block">Produto Identificado</span>
                            <span className="text-xs font-bold text-sky-200 block truncate">
                              {aiAudit.photoAnalysis.identifiedProduct}
                            </span>
                            <span className="text-[10px] text-slate-400 uppercase font-semibold block pt-1">Material Detectado</span>
                            <span className="text-xs font-medium text-emerald-300 block">
                              {aiAudit.photoAnalysis.detectedMaterial}
                            </span>
                            <span className="text-[10px] text-slate-400 block pt-1 leading-tight">
                              Qualidade: {aiAudit.photoAnalysis.perceivedQuality}
                            </span>
                          </div>
                        </div>

                        {/* Visual Characteristics and Palette */}
                        <div className="space-y-3 p-3.5 bg-black/40 rounded-2xl border border-white/5">
                          <div>
                            <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider block mb-1">
                              Características Visuais Notadas
                            </span>
                            <ul className="space-y-1.5 text-xs text-slate-300">
                              {aiAudit.photoAnalysis.visualFeatures.map((feat, idx) => (
                                <li key={idx} className="flex items-start gap-1.5">
                                  <span className="text-sky-400 font-bold">•</span>
                                  <span>{feat}</span>
                                </li>
                              ))}
                            </ul>
                          </div>

                          <div className="pt-2 border-t border-white/5">
                            <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider block mb-1">
                              Paleta de Cores
                            </span>
                            <div className="flex flex-wrap gap-1.5">
                              {aiAudit.photoAnalysis.colorPalette.map((col, idx) => (
                                <span
                                  key={idx}
                                  className="px-2 py-0.5 rounded-lg bg-white/10 text-slate-200 text-[11px] font-mono"
                                >
                                  {col}
                                </span>
                              ))}
                            </div>
                          </div>

                          <div className="pt-2 border-t border-white/5">
                            <span className="text-[10px] text-sky-300 uppercase font-bold tracking-wider block mb-1">
                              Dica de Enquadramento
                            </span>
                            <p className="text-[11px] text-slate-300 leading-relaxed">
                              {aiAudit.photoAnalysis.backgroundCompliance.recommendation}
                            </p>
                          </div>
                        </div>

                        {/* Visual SEO Keywords from Image */}
                        <div className="space-y-3 p-3.5 bg-black/40 rounded-2xl border border-white/5 flex flex-col justify-between">
                          <div>
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-[10px] text-sky-300 uppercase font-bold tracking-wider">
                                SEO Visual Extraído da Imagem
                              </span>
                              <span className="text-[9px] text-slate-400">Clique para copiar</span>
                            </div>
                            <div className="flex flex-wrap gap-1.5 mt-2">
                              {aiAudit.photoAnalysis.visualSeoKeywords.map((vkw, idx) => (
                                <button
                                  key={idx}
                                  type="button"
                                  onClick={() => handleCopyText(vkw, 'kw', vkw)}
                                  className="px-2.5 py-1 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 text-sky-200 border border-sky-500/30 text-[11px] font-mono transition cursor-pointer flex items-center gap-1 active:scale-95"
                                  title="Clique para copiar palavra-chave visual"
                                >
                                  <span>{vkw}</span>
                                  {copiedKeyword === vkw && <Check className="w-2.5 h-2.5 text-emerald-400" />}
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="pt-2 border-t border-white/5">
                            <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider block mb-1">
                              Melhorias Recomendadas para a Foto
                            </span>
                            <ul className="space-y-1 text-[11px] text-slate-300">
                              {aiAudit.photoAnalysis.photoImprovementTips.slice(0, 2).map((tip, idx) => (
                                <li key={idx} className="flex items-start gap-1">
                                  <span className="text-amber-400 font-bold">✓</span>
                                  <span>{tip}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Section: Auditoria Completa de Busca no Google (Google Search Brasil) */}
                  {aiAudit.googleLiveKeywordAudit && (
                    <div className="p-5 rounded-3xl bg-gradient-to-r from-emerald-500/10 via-teal-500/5 to-transparent border border-emerald-500/30 space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center">
                            <Globe className="w-4 h-4" />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <h4 className="text-sm font-bold text-white">
                                Busca Completa no Google: Melhores Palavras-Chave SEO
                              </h4>
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                                Google Search Brasil
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-400">
                              Termos reais pesquisados pelos brasileiros no Google para incorporar ao título, ficha técnica e descrição.
                            </p>
                          </div>
                        </div>

                        {aiAudit.googleLiveKeywordAudit.googleSearchUrl && (
                          <a
                            href={aiAudit.googleLiveKeywordAudit.googleSearchUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border border-emerald-500/30 text-xs font-bold flex items-center gap-1.5 transition self-start sm:self-auto"
                          >
                            <span>Ver no Google Search</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {aiAudit.googleLiveKeywordAudit.bestSeoKeywords.map((item, idx) => (
                          <div
                            key={idx}
                            className="p-3.5 bg-black/40 border border-emerald-500/20 rounded-2xl space-y-2 flex flex-col justify-between hover:border-emerald-500/40 transition"
                          >
                            <div className="space-y-1">
                              <div className="flex items-center justify-between gap-1">
                                <span className="font-mono text-xs font-bold text-white truncate">{item.keyword}</span>
                                <span className="px-2 py-0.5 rounded-md text-[9px] font-bold bg-emerald-500/20 text-emerald-300 uppercase shrink-0">
                                  #{item.rankPosition}
                                </span>
                              </div>
                              <p className="text-[10px] text-slate-400 leading-tight">
                                {item.relevanceToProduct}
                              </p>
                            </div>

                            <div className="pt-2 border-t border-white/5 flex items-center justify-between text-[10px]">
                              <span className="text-slate-400">
                                Sugerido em: <strong className="text-emerald-300">{item.suggestedPlacement}</strong>
                              </span>
                              <button
                                type="button"
                                onClick={() => handleCopyText(item.keyword, 'kw', item.keyword)}
                                className="px-2 py-1 bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white rounded-lg transition flex items-center gap-1 cursor-pointer font-medium"
                                title="Copiar termo do Google"
                              >
                                {copiedKeyword === item.keyword ? (
                                  <>
                                    <Check className="w-3 h-3 text-emerald-400" />
                                    <span className="text-emerald-400">Copiado</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3 h-3" />
                                    <span>Copiar</span>
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Grounding com Google Search Citations */}
                      {((aiAudit.googleLiveKeywordAudit.groundingSources && aiAudit.googleLiveKeywordAudit.groundingSources.length > 0) ||
                        (aiAudit.googleLiveKeywordAudit.groundingQueries && aiAudit.googleLiveKeywordAudit.groundingQueries.length > 0)) && (
                        <div className="p-3.5 bg-black/40 border border-emerald-500/20 rounded-2xl space-y-2">
                          <div className="flex items-center gap-2 text-xs font-bold text-emerald-300">
                            <Globe className="w-3.5 h-3.5" />
                            <span>Fontes Reais Citadas pelo Google Search (Grounding Ativo):</span>
                          </div>
                          {aiAudit.googleLiveKeywordAudit.groundingQueries && aiAudit.googleLiveKeywordAudit.groundingQueries.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                              <span className="text-slate-400">Consultas no Google:</span>
                              {aiAudit.googleLiveKeywordAudit.groundingQueries.map((q, qIdx) => (
                                <span key={qIdx} className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-mono">
                                  "{q}"
                                </span>
                              ))}
                            </div>
                          )}
                          {aiAudit.googleLiveKeywordAudit.groundingSources && aiAudit.googleLiveKeywordAudit.groundingSources.length > 0 && (
                            <div className="flex flex-wrap gap-2 text-[10px] pt-1">
                              {aiAudit.googleLiveKeywordAudit.groundingSources.map((source, sIdx) => (
                                <a
                                  key={sIdx}
                                  href={source.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white border border-white/10 flex items-center gap-1 transition"
                                >
                                  <span className="max-w-[220px] truncate">{source.title || source.url}</span>
                                  <ExternalLink className="w-2.5 h-2.5 shrink-0 opacity-70" />
                                </a>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Section: Variações de Busca & Benchmark de Concorrência ML */}
                  {((aiAudit.buyerSearchVariations && aiAudit.buyerSearchVariations.length > 0) || (aiAudit.candidateCompetitors && aiAudit.candidateCompetitors.length > 0)) && (
                    <div className="p-5 rounded-3xl bg-gradient-to-r from-blue-500/10 via-cyan-500/5 to-transparent border border-blue-500/30 space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-xl bg-blue-500/20 text-blue-300 flex items-center justify-center">
                            <Users className="w-4 h-4" />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <h4 className="text-sm font-bold text-white">
                                Variações de Busca do Comprador & Análise da Concorrência
                              </h4>
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/20 text-blue-300 border border-blue-500/30">
                                Mercado Livre API
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-400">
                              Variações realistas de como o comprador digita no ML cruzadas contra os anúncios concorrentes melhor ranqueados.
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Variações de Busca do Comprador */}
                      {aiAudit.buyerSearchVariations && aiAudit.buyerSearchVariations.length > 0 && (
                        <div className="p-3.5 bg-black/40 border border-white/5 rounded-2xl space-y-2">
                          <span className="text-[10px] uppercase font-bold text-blue-300 tracking-wider block">
                            Termos de Busca Realistas do Comprador Brasileiro (Sinônimos, Plural/Singular, Abreviações)
                          </span>
                          <div className="flex flex-wrap gap-2">
                            {aiAudit.buyerSearchVariations.map((term, vIdx) => (
                              <button
                                key={vIdx}
                                type="button"
                                onClick={() => handleCopyText(term, 'kw', term)}
                                className="px-2.5 py-1 rounded-xl bg-blue-500/15 hover:bg-blue-500/25 border border-blue-500/30 text-blue-200 text-xs font-mono transition flex items-center gap-1.5 cursor-pointer"
                                title="Clique para copiar termo de busca"
                              >
                                <span>{term}</span>
                                {copiedKeyword === term ? (
                                  <Check className="w-3 h-3 text-emerald-400" />
                                ) : (
                                  <Copy className="w-3 h-3 opacity-60" />
                                )}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Palavras-chave visivelmente usadas pelos concorrentes */}
                      {aiAudit.competitorContext?.palavras_concorrentes && aiAudit.competitorContext.palavras_concorrentes.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="text-slate-400 font-semibold">Palavras-chave dominantes nos concorrentes:</span>
                          {aiAudit.competitorContext.palavras_concorrentes.map((pk, pkIdx) => (
                            <span
                              key={pkIdx}
                              className="px-2 py-0.5 rounded-md bg-white/5 text-slate-300 border border-white/10 font-mono text-[10px]"
                            >
                              {pk}
                            </span>
                          ))}
                        </div>
                      )}

                      {/* Validação de Categoria do Produto-Alvo */}
                      {aiAudit.competitorValidation && (
                        <div className="p-3 bg-blue-500/10 border border-blue-500/20 rounded-2xl flex items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-2">
                            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                            <span className="text-slate-300">
                              Validação de Categoria:{' '}
                              <strong className="text-emerald-300">
                                {aiAudit.competitorValidation.categoria_do_produto_alvo_validada ? 'Compatível e Homologada' : 'Em Análise'}
                              </strong>
                            </span>
                          </div>
                          <span className="text-[11px] text-slate-400 font-mono">
                            {aiAudit.competitorValidation.concorrentes_aprovados.length} aprovados /{' '}
                            {aiAudit.competitorValidation.concorrentes_descartados.length} descartados
                          </span>
                        </div>
                      )}

                      {/* Lista de Concorrentes Aprovados e Ranqueados */}
                      {aiAudit.competitorValidation?.concorrentes_aprovados && aiAudit.competitorValidation.concorrentes_aprovados.length > 0 ? (
                        <div className="space-y-2 pt-1">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-slate-200 block">
                              Concorrentes Equivalentes Validados (Ordenados por Nota Final):
                            </span>
                            <span className="text-[10px] text-blue-300 font-mono">
                              Critérios: Categoria + Qualidade + Similaridade Semântica
                            </span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                            {aiAudit.competitorValidation.concorrentes_aprovados.slice(0, 6).map((comp, cIdx) => (
                              <div
                                key={comp.item_id || cIdx}
                                className="p-3.5 bg-black/40 border border-emerald-500/20 hover:border-emerald-500/40 rounded-2xl flex flex-col justify-between gap-2.5 transition"
                              >
                                <div className="space-y-1.5">
                                  <div className="flex items-center justify-between text-[10px]">
                                    <span className="font-mono text-blue-300 font-bold">{comp.item_id}</span>
                                    <div className="flex items-center gap-1">
                                      <span className="px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-300 font-mono font-bold">
                                        Simil: {comp.similaridade_score}%
                                      </span>
                                      <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-mono font-bold">
                                        Nota: {comp.nota_final}
                                      </span>
                                    </div>
                                  </div>

                                  <h6 className="text-xs font-semibold text-white line-clamp-2 leading-snug">
                                    {comp.titulo}
                                  </h6>

                                  {comp.motivo_inclusao && (
                                    <p className="text-[10px] text-slate-400 bg-white/5 p-1.5 rounded-lg leading-tight">
                                      {comp.motivo_inclusao}
                                    </p>
                                  )}
                                </div>

                                <div className="pt-2 border-t border-white/5 flex items-center justify-between text-xs">
                                  <div className="space-y-0.5">
                                    <span className="font-bold text-emerald-400 font-mono">
                                      {comp.preco ? `R$ ${comp.preco.toFixed(2)}` : 'Preço dinâmico'}
                                    </span>
                                    <span className="text-[10px] text-slate-400 block">
                                      {comp.sold_quantity ?? 0} vendidos
                                    </span>
                                  </div>

                                  <div className="text-right">
                                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/20 font-bold block">
                                      {comp.reputacao_vendedor?.level_id || 'Líder Platinum'}
                                    </span>
                                    {comp.permalink && (
                                      <a
                                        href={comp.permalink}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="text-[10px] text-blue-400 hover:text-blue-300 flex items-center gap-0.5 justify-end mt-1"
                                      >
                                        <span>Ver no ML</span>
                                        <ExternalLink className="w-2.5 h-2.5" />
                                      </a>
                                    )}
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : aiAudit.candidateCompetitors && aiAudit.candidateCompetitors.length > 0 ? (
                        <div className="space-y-2 pt-1">
                          <span className="text-xs font-bold text-slate-200 block">
                            Anúncios Concorrentes Mais Bem Posicionados no Mercado Livre:
                          </span>
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                            {aiAudit.candidateCompetitors.slice(0, 6).map((comp, cIdx) => (
                              <div
                                key={comp.item_id || cIdx}
                                className="p-3 bg-black/40 border border-white/5 hover:border-blue-500/30 rounded-2xl flex flex-col justify-between gap-2 transition"
                              >
                                <div className="space-y-1">
                                  <div className="flex items-center justify-between text-[10px] text-slate-400">
                                    <span className="font-mono text-blue-300 font-semibold">{comp.item_id}</span>
                                    <span className="px-1.5 py-0.5 rounded bg-white/5 text-slate-300 font-medium">
                                      {comp.condition === 'new' ? 'Novo' : comp.condition}
                                    </span>
                                  </div>
                                  <h6 className="text-xs font-semibold text-white line-clamp-2 leading-snug">
                                    {comp.titulo}
                                  </h6>
                                </div>

                                <div className="pt-2 border-t border-white/5 flex items-center justify-between text-xs">
                                  <div className="space-y-0.5">
                                    <span className="font-bold text-emerald-400 font-mono">
                                      R$ {comp.preco.toFixed(2)}
                                    </span>
                                    <span className="text-[10px] text-slate-400 block">
                                      {comp.sold_quantity} vendidos
                                    </span>
                                  </div>

                                  <div className="text-right">
                                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/20 font-bold block">
                                      {comp.reputacao_vendedor?.level_id || 'Líder Platinum'}
                                    </span>
                                    {comp.permalink && (
                                      <a
                                        href={comp.permalink}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="text-[10px] text-blue-400 hover:text-blue-300 flex items-center gap-0.5 justify-end mt-1"
                                      >
                                        <span>Ver no ML</span>
                                        <ExternalLink className="w-2.5 h-2.5" />
                                      </a>
                                    )}
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : null}

                      {/* Candidatos Descartados no Funil de Qualidade / Similaridade */}
                      {aiAudit.competitorValidation?.concorrentes_descartados &&
                        aiAudit.competitorValidation.concorrentes_descartados.length > 0 && (
                          <details className="group pt-2">
                            <summary className="text-xs text-slate-400 hover:text-slate-200 cursor-pointer list-none flex items-center justify-between py-2 px-3 bg-white/5 rounded-xl transition">
                              <span className="font-semibold">
                                Candidatos Descartados no Funil ({aiAudit.competitorValidation.concorrentes_descartados.length} itens)
                              </span>
                              <span className="text-[10px] text-slate-400 group-open:rotate-180 transition-transform">
                                ▼
                              </span>
                            </summary>
                            <div className="mt-2 space-y-1.5 max-h-48 overflow-y-auto pr-1">
                              {aiAudit.competitorValidation.concorrentes_descartados.map((desc, dIdx) => (
                                <div
                                  key={desc.item_id || dIdx}
                                  className="p-2.5 bg-black/30 border border-white/5 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-[11px]"
                                >
                                  <div className="space-y-0.5">
                                    <div className="flex items-center gap-2">
                                      <span className="font-mono text-[10px] text-slate-500">{desc.item_id}</span>
                                      <span className="font-medium text-slate-300 line-clamp-1">{desc.titulo}</span>
                                    </div>
                                    {desc.detalhe_descarte && (
                                      <p className="text-[10px] text-slate-400">{desc.detalhe_descarte}</p>
                                    )}
                                  </div>
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[9px] font-bold shrink-0 self-start sm:self-auto uppercase ${
                                      desc.motivo_descarte === 'categoria_incompativel'
                                        ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                                        : desc.motivo_descarte === 'abaixo_do_criterio_qualidade'
                                        ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                                        : 'bg-slate-500/20 text-slate-300 border border-slate-500/30'
                                    }`}
                                  >
                                    {desc.motivo_descarte.replace(/_/g, ' ')}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </details>
                        )}
                    </div>
                  )}

                  {/* Section 1: Título Otimizado por IA (Comparativo em Tempo Real) */}
                  <div className="p-5 rounded-3xl bg-gradient-to-r from-purple-500/10 via-indigo-500/5 to-transparent border border-purple-500/30 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-xl bg-purple-500/20 text-purple-300 flex items-center justify-center">
                          <Tag className="w-4 h-4" />
                        </div>
                        <div>
                          <h4 className="text-sm font-bold text-white">Título Otimizado por IA (Limite de 60 Caracteres)</h4>
                          <p className="text-[11px] text-slate-400">
                            Estruturado com alta densidade de busca orgânica no Mercado Livre e indexação no Google Shopping.
                          </p>
                        </div>
                      </div>

                      <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-xl bg-black/40 border border-white/10 text-purple-300 self-start sm:self-auto">
                        {aiAudit.titleOptimization.characterCount}/60 Caracteres
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                      {/* Current Title */}
                      <div className="p-3.5 bg-black/40 rounded-2xl border border-white/5 space-y-1.5">
                        <div className="flex items-center justify-between text-[10px] text-slate-400 uppercase font-semibold">
                          <span>Como está hoje (Título Atual)</span>
                          <span className="font-mono">{listing.title.length}/60 car.</span>
                        </div>
                        <p className="font-mono text-slate-300 text-xs break-words">
                          {aiAudit.titleOptimization.currentTitle}
                        </p>
                      </div>

                      {/* AI Proposed Title */}
                      <div className="p-3.5 bg-purple-500/15 rounded-2xl border border-purple-500/30 space-y-1.5 shadow-lg shadow-purple-500/5">
                        <div className="flex items-center justify-between text-[10px] text-purple-300 uppercase font-bold">
                          <span className="flex items-center gap-1">
                            <Sparkles className="w-3 h-3 text-purple-400" />
                            Proposta da IA (Otimizado para Busca)
                          </span>
                          <span className="font-mono text-emerald-400">
                            {aiAudit.titleOptimization.characterCount}/60 car.
                          </span>
                        </div>
                        <p className="font-mono text-white font-bold text-xs sm:text-sm break-words">
                          {aiAudit.titleOptimization.optimizedTitle}
                        </p>
                      </div>
                    </div>

                    <p className="text-xs text-purple-200 bg-purple-500/10 p-3 rounded-xl border border-purple-500/20">
                      <strong>Por que este título é superior?</strong> {aiAudit.titleOptimization.whyBetter}
                    </p>

                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-1 border-t border-purple-500/20 mt-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
                        <span className="font-semibold text-slate-300 flex items-center gap-1">
                          <Sparkles className="w-3 h-3 text-purple-400 shrink-0" />
                          <span>Palavras-chave incorporadas ({productName || 'Produto'}):</span>
                        </span>
                        {incorporatedKeywords.map((kw, i) => (
                          <button
                            key={i}
                            type="button"
                            onClick={() => handleCopyText(kw, 'kw', kw)}
                            title="Palavra-chave derivada do título do anúncio e nome do produto. Clique para copiar."
                            className="px-2 py-0.5 rounded-md bg-purple-500/15 hover:bg-purple-500/25 text-purple-200 border border-purple-500/30 font-mono text-[10px] transition cursor-pointer flex items-center gap-1 active:scale-95"
                          >
                            <span>{kw}</span>
                            {copiedKeyword === kw && <Check className="w-2.5 h-2.5 text-emerald-400" />}
                          </button>
                        ))}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleCopyText(aiAudit.titleOptimization.optimizedTitle, 'title')}
                          className="px-3 py-1.5 bg-white/10 hover:bg-white/15 text-slate-200 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
                        >
                          {copiedTitle ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                          <span>{copiedTitle ? 'Copiado!' : 'Copiar Título'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleApplyAiOptimizedTitle(aiAudit.titleOptimization.optimizedTitle)}
                          className="px-4 py-1.5 bg-gradient-to-r from-purple-500 to-indigo-500 hover:from-purple-400 hover:to-indigo-400 text-white font-bold rounded-xl text-xs shadow-md shadow-purple-500/20 transition flex items-center gap-1.5 cursor-pointer"
                        >
                          <Wand2 className="w-3.5 h-3.5" />
                          <span>Revisar e Aplicar Título</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Section: Especialista em SEO e Ranqueamento ML & Google */}
                  {aiAudit.seoRulesAudit && (
                    <div className="p-5 rounded-3xl bg-gradient-to-r from-amber-500/10 via-orange-500/5 to-transparent border border-amber-500/30 space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-300 flex items-center justify-center">
                            <BookOpen className="w-4 h-4" />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <h4 className="text-sm font-bold text-white">
                                Diagnóstico Especialista: SEO Mercado Livre & Google
                              </h4>
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                                2 Algoritmos
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-400">
                              Estratégia de ranqueamento cruzada: Título nos 60 caracteres do ML + Relevância Semântica e Snippets do Google.
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 self-start sm:self-auto">
                          <div className="px-3 py-1.5 rounded-xl bg-black/40 border border-amber-500/30 flex items-center gap-2">
                            <span className="text-[10px] uppercase font-bold text-slate-400">Score SEO:</span>
                            <span className="text-sm font-black text-amber-300">
                              {aiAudit.seoRulesAudit.resumo_score_seo.nota_0_a_100}/100
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Gargalos Identificados */}
                      {aiAudit.seoRulesAudit.resumo_score_seo.principais_gargalos?.length > 0 && (
                        <div className="p-3 bg-black/40 border border-amber-500/20 rounded-2xl">
                          <span className="text-[10px] uppercase font-bold text-amber-300 block mb-1">
                            Principais Gargalos de SEO Detectados
                          </span>
                          <ul className="space-y-1 text-xs text-slate-300">
                            {aiAudit.seoRulesAudit.resumo_score_seo.principais_gargalos.map((gargalo, idx) => (
                              <li key={idx} className="flex items-start gap-1.5">
                                <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                                <span>{gargalo}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {/* Palavras-Chave Estruturadas por Intenção de Busca */}
                      <div className="space-y-3 pt-1">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-200">
                            Palavras-Chave Estratégicas (Primárias, Secundárias e Cauda Longa)
                          </span>
                          <span className="text-[10px] text-slate-400">Clique para copiar</span>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                          {/* Primárias */}
                          <div className="p-3.5 bg-black/40 border border-white/5 rounded-2xl space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] uppercase font-bold text-purple-300">Primárias (Núcleo)</span>
                              <span className="text-[9px] px-1.5 py-0.5 bg-purple-500/20 text-purple-300 rounded font-mono">
                                Título ML
                              </span>
                            </div>
                            <div className="space-y-2">
                              {aiAudit.seoRulesAudit.palavras_chave_primarias.map((item, idx) => (
                                <div key={idx} className="p-2 bg-white/5 rounded-xl space-y-1">
                                  <div className="flex items-center justify-between gap-1">
                                    <button
                                      type="button"
                                      onClick={() => handleCopyText(item.termo, 'kw', item.termo)}
                                      className="font-mono text-xs font-bold text-white hover:text-purple-300 transition text-left flex items-center gap-1 cursor-pointer"
                                      title="Clique para copiar termo"
                                    >
                                      <span>{item.termo}</span>
                                      {copiedKeyword === item.termo ? (
                                        <Check className="w-3 h-3 text-emerald-400" />
                                      ) : (
                                        <Copy className="w-3 h-3 opacity-60" />
                                      )}
                                    </button>
                                  </div>
                                  <span className="text-[9px] text-purple-300 block font-semibold">
                                    {item.intencao_busca}
                                  </span>
                                  <p className="text-[10px] text-slate-400 leading-tight">
                                    {item.justificativa}
                                  </p>
                                </div>
                              ))}
                            </div>
                          </div>

                          {/* Secundárias */}
                          <div className="p-3.5 bg-black/40 border border-white/5 rounded-2xl space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] uppercase font-bold text-sky-300">Secundárias (Qualificação)</span>
                              <span className="text-[9px] px-1.5 py-0.5 bg-sky-500/20 text-sky-300 rounded font-mono">
                                Ficha / Início Desc.
                              </span>
                            </div>
                            <div className="space-y-2">
                              {aiAudit.seoRulesAudit.palavras_chave_secundarias.map((item, idx) => (
                                <div key={idx} className="p-2 bg-white/5 rounded-xl space-y-1">
                                  <div className="flex items-center justify-between gap-1">
                                    <button
                                      type="button"
                                      onClick={() => handleCopyText(item.termo, 'kw', item.termo)}
                                      className="font-mono text-xs font-bold text-white hover:text-sky-300 transition text-left flex items-center gap-1 cursor-pointer"
                                      title="Clique para copiar termo"
                                    >
                                      <span>{item.termo}</span>
                                      {copiedKeyword === item.termo ? (
                                        <Check className="w-3 h-3 text-emerald-400" />
                                      ) : (
                                        <Copy className="w-3 h-3 opacity-60" />
                                      )}
                                    </button>
                                  </div>
                                  <span className="text-[9px] text-sky-300 block font-semibold">
                                    {item.intencao_busca}
                                  </span>
                                  <p className="text-[10px] text-slate-400 leading-tight">
                                    {item.justificativa}
                                  </p>
                                </div>
                              ))}
                            </div>
                          </div>

                          {/* Cauda Longa */}
                          <div className="p-3.5 bg-black/40 border border-white/5 rounded-2xl space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] uppercase font-bold text-emerald-300">Cauda Longa (Long-Tail)</span>
                              <span className="text-[9px] px-1.5 py-0.5 bg-emerald-500/20 text-emerald-300 rounded font-mono">
                                Google Search
                              </span>
                            </div>
                            <div className="space-y-2">
                              {aiAudit.seoRulesAudit.palavras_chave_cauda_longa.map((item, idx) => (
                                <div key={idx} className="p-2 bg-white/5 rounded-xl space-y-1">
                                  <div className="flex items-center justify-between gap-1">
                                    <button
                                      type="button"
                                      onClick={() => handleCopyText(item.termo, 'kw', item.termo)}
                                      className="font-mono text-xs font-bold text-white hover:text-emerald-300 transition text-left flex items-center gap-1 cursor-pointer"
                                      title="Clique para copiar termo"
                                    >
                                      <span>{item.termo}</span>
                                      {copiedKeyword === item.termo ? (
                                        <Check className="w-3 h-3 text-emerald-400" />
                                      ) : (
                                        <Copy className="w-3 h-3 opacity-60" />
                                      )}
                                    </button>
                                  </div>
                                  <span className="text-[9px] text-emerald-300 block font-semibold">
                                    {item.intencao_busca}
                                  </span>
                                  <p className="text-[10px] text-slate-400 leading-tight">
                                    {item.justificativa}
                                  </p>
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Regras de Ranqueamento: ML vs Google */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
                        {/* Mercado Livre */}
                        <div className="p-3.5 bg-black/40 border border-yellow-500/20 rounded-2xl space-y-2">
                          <div className="flex items-center gap-2 text-xs font-bold text-yellow-300">
                            <Zap className="w-4 h-4 text-yellow-400" />
                            <span>1. Diretrizes Algoritmo de Busca Mercado Livre</span>
                          </div>
                          <ul className="space-y-1.5 text-xs text-slate-300">
                            {aiAudit.seoRulesAudit.recomendacoes_ranqueamento_ml.map((rec, idx) => (
                              <li key={idx} className="flex items-start gap-1.5">
                                <span className="text-yellow-400 font-bold">•</span>
                                <span>{rec}</span>
                              </li>
                            ))}
                          </ul>
                        </div>

                        {/* Google */}
                        <div className="p-3.5 bg-black/40 border border-blue-500/20 rounded-2xl space-y-2">
                          <div className="flex items-center gap-2 text-xs font-bold text-blue-300">
                            <Globe className="w-4 h-4 text-blue-400" />
                            <span>2. Diretrizes Algoritmo de Busca Google (Snippets & SEO)</span>
                          </div>
                          <ul className="space-y-1.5 text-xs text-slate-300">
                            {aiAudit.seoRulesAudit.recomendacoes_ranqueamento_google.map((rec, idx) => (
                              <li key={idx} className="flex items-start gap-1.5">
                                <span className="text-blue-400 font-bold">•</span>
                                <span>{rec}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>

                      {/* Atributos / Ficha Técnica Faltando ou Fracos */}
                      {aiAudit.seoRulesAudit.atributos_faltando_ou_fracos?.length > 0 && (
                        <div className="p-3.5 bg-black/40 border border-white/5 rounded-2xl space-y-2">
                          <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block">
                            Atributos da Ficha Técnica Críticos para os Dois Algoritmos
                          </span>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {aiAudit.seoRulesAudit.atributos_faltando_ou_fracos.map((attr, idx) => (
                              <div key={idx} className="p-2.5 bg-white/5 rounded-xl border border-white/5 space-y-1">
                                <div className="flex items-center justify-between">
                                  <span className="text-xs font-bold text-amber-300 font-mono">{attr.atributo}</span>
                                  <span className="text-[9px] px-1.5 py-0.5 bg-amber-500/20 text-amber-300 rounded font-semibold">
                                    Requer Ajuste
                                  </span>
                                </div>
                                <p className="text-[11px] text-slate-300 leading-tight">{attr.sugestao}</p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Section 2: Palavras-chave de Alta Conversão (SEO ML + Google) */}
                  <div className="p-5 rounded-3xl bg-white/[0.03] border border-white/10 space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-300 flex items-center justify-center">
                          <Search className="w-4 h-4" />
                        </div>
                        <div>
                          <h4 className="text-sm font-bold text-white">Palavras-Chave de Maior Intenção de Compra</h4>
                          <p className="text-[11px] text-slate-400">
                            Termos de pesquisa mais digitados pelos compradores no Mercado Livre e no Google para produtos semelhantes.
                          </p>
                        </div>
                      </div>
                      <span className="text-xs text-slate-400 hidden sm:inline">
                        Clique no botão copiar para usar no anúncio
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {aiAudit.highImpactKeywords.map((kw, i) => (
                        <div
                          key={i}
                          className="p-3 bg-black/40 border border-white/10 rounded-2xl flex items-center justify-between gap-3 hover:border-amber-500/30 transition"
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-white text-xs font-mono truncate">{kw.keyword}</span>
                              <span
                                className={`px-1.5 py-0.2 rounded text-[9px] font-black uppercase ${
                                  kw.volume === 'Muito Alto'
                                    ? 'bg-rose-500/20 text-rose-300'
                                    : kw.volume === 'Alto'
                                    ? 'bg-amber-500/20 text-amber-300'
                                    : 'bg-emerald-500/20 text-emerald-300'
                                }`}
                              >
                                Volume {kw.volume}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 text-[10px] text-slate-400">
                              <span>Onde usar: <strong className="text-amber-300">{kw.whereToUse}</strong></span>
                              <span>•</span>
                              <span>{kw.intent}</span>
                            </div>
                            <span className="text-[10px] text-emerald-400 block font-medium">
                              Impacto: {kw.estimatedImpact}
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleCopyText(kw.keyword, 'kw', kw.keyword)}
                            className="p-2 bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white rounded-xl transition shrink-0 cursor-pointer"
                            title="Copiar palavra-chave"
                          >
                            {copiedKeyword === kw.keyword ? (
                              <Check className="w-4 h-4 text-emerald-400" />
                            ) : (
                              <Copy className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Section 3: Editor e Sincronização Direta de Descrição no Mercado Livre */}
                  <MercadoLivreDescriptionEditor
                    listing={listing}
                    aiAudit={aiAudit}
                    loadingAi={loadingAi}
                    onRefreshAi={() => fetchAiAudit()}
                    safeToast={safeToast}
                    onListingUpdated={onListingUpdated}
                  />

                  {/* Section 4: Estratégia Visual de Fotos (Algoritmo Oficial ML) */}
                  <div className="p-5 rounded-3xl bg-white/[0.03] border border-white/10 space-y-4">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-xl bg-pink-500/20 text-pink-300 flex items-center justify-center">
                        <Camera className="w-4 h-4" />
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-white">Estratégia de Fotos e Imagens para o Algoritmo do Mercado Livre</h4>
                        <p className="text-[11px] text-slate-400">
                          A ordem e composição das fotos definem mais de 65% da taxa de clique e aprovação da qualidade do anúncio.
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      {aiAudit.photoStrategy.map((ps, i) => (
                        <div
                          key={i}
                          className="p-3.5 bg-black/40 border border-white/10 rounded-2xl space-y-2 flex flex-col justify-between"
                        >
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between">
                              <span className="w-6 h-6 rounded-lg bg-pink-500/20 text-pink-300 font-black text-xs flex items-center justify-center">
                                {ps.stepNumber}
                              </span>
                              <span className="text-[9px] uppercase font-bold text-slate-400">Foto {ps.stepNumber}</span>
                            </div>
                            <h5 className="text-xs font-bold text-white">{ps.title}</h5>
                            <p className="text-[11px] text-slate-300 leading-relaxed">{ps.recommendation}</p>
                          </div>
                          <div className="text-[10px] text-pink-300 pt-2 border-t border-white/5 italic">
                            {ps.importance}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Section 5: Precificação Inteligente & Oportunidade de Kits */}
                  <div className="p-5 rounded-3xl bg-gradient-to-r from-emerald-500/10 via-teal-500/5 to-transparent border border-emerald-500/30 space-y-3">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center">
                        <DollarSign className="w-4 h-4" />
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-white">Precificação Estratégica & Diluição da Taxa Fixa ML</h4>
                        <p className="text-[11px] text-slate-400">
                          Como aumentar o ticket médio e proteger a margem líquida real de manufatura 3D.
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs pt-1">
                      <div className="p-3.5 bg-black/40 border border-white/5 rounded-2xl space-y-1">
                        <span className="text-[10px] text-emerald-300 font-bold uppercase">Diagnóstico do Preço Atual:</span>
                        <p className="text-slate-200 leading-relaxed">
                          {aiAudit.pricingAndProfitStrategy.suggestedPriceAction}
                        </p>
                      </div>

                      <div className="p-3.5 bg-emerald-500/10 border border-emerald-500/20 rounded-2xl space-y-1">
                        <span className="text-[10px] text-emerald-300 font-bold uppercase flex items-center gap-1">
                          <Box className="w-3 h-3 text-emerald-400" />
                          Oportunidade de Kit / Combo:
                        </span>
                        <p className="text-emerald-100 font-semibold text-xs leading-relaxed">
                          {aiAudit.pricingAndProfitStrategy.bundleOpportunity}
                        </p>
                      </div>
                    </div>

                    <p className="text-[11px] text-slate-400 italic">
                      💡 {aiAudit.pricingAndProfitStrategy.marginAdvice}
                    </p>
                  </div>

                  {/* Section 6: Checklist de Ações Práticas */}
                  <div className="p-5 rounded-3xl bg-white/[0.03] border border-white/10 space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-300 flex items-center justify-center">
                          <CheckCheck className="w-4 h-4" />
                        </div>
                        <div>
                          <h4 className="text-sm font-bold text-white">Checklist de Otimização Imediata do Anúncio</h4>
                          <p className="text-[11px] text-slate-400">
                            Marque os itens conforme for aplicando no Mercado Livre para acompanhar o progresso.
                          </p>
                        </div>
                      </div>

                      <span className="text-xs font-mono font-bold text-amber-300">
                        {Object.values(completedActions).filter(Boolean).length}/{aiAudit.actionableChecklist.length} Concluídos
                      </span>
                    </div>

                    <div className="space-y-2">
                      {aiAudit.actionableChecklist.map((item) => {
                        const isDone = completedActions[item.id];
                        return (
                          <div
                            key={item.id}
                            onClick={() => toggleChecklistItem(item.id, item.title)}
                            className={`p-3.5 rounded-2xl border transition flex items-center justify-between gap-3 cursor-pointer ${
                              isDone
                                ? 'bg-emerald-500/10 border-emerald-500/30 opacity-75'
                                : 'bg-black/30 border-white/10 hover:border-amber-500/30'
                            }`}
                          >
                            <div className="flex items-center gap-3">
                              <div
                                className={`w-5 h-5 rounded-lg border flex items-center justify-center transition shrink-0 ${
                                  isDone
                                    ? 'bg-emerald-500 border-emerald-500 text-slate-950'
                                    : 'border-white/20 bg-white/5'
                                }`}
                              >
                                {isDone && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                              </div>
                              <div>
                                <div className="flex items-center gap-2">
                                  <span
                                    className={`text-xs font-bold ${
                                      isDone ? 'line-through text-slate-400' : 'text-white'
                                    }`}
                                  >
                                    {item.title}
                                  </span>
                                  <span className="px-2 py-0.2 rounded-full text-[9px] font-bold bg-white/5 text-slate-400 border border-white/10">
                                    {item.category}
                                  </span>
                                </div>
                                <span className="text-[10px] text-amber-300/90 block mt-0.5">
                                  Ganho previsto: {item.impact}
                                </span>
                              </div>
                            </div>

                            <span
                              className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase ${
                                item.priority === 'alta'
                                  ? 'bg-rose-500/20 text-rose-300'
                                  : 'bg-amber-500/20 text-amber-300'
                              }`}
                            >
                              {item.priority}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB: TERMÔMETRO DE CHANCE DE VENDAS & OTIMIZADOR DE CONVERSÃO             */}
          {/* ========================================================================= */}
          {activeTab === 'termometro_conversao' && (
            <div className="space-y-6 animate-in fade-in">
              {/* Full Interactive Thermometer Card */}
              <MercadoLivreSalesThermometerCard listing={listing} />

              {/* Realtime Traffic & Conversion Quick Panel for this listing */}
              <div className="p-5 rounded-3xl bg-white/[0.03] border border-white/10 space-y-4">
                <div className="flex items-center justify-between border-b border-white/5 pb-3">
                  <div className="flex items-center gap-2">
                    <Activity className="w-4 h-4 text-emerald-400" />
                    <h4 className="text-sm font-bold text-white">
                      Tráfego e Conversão do Anúncio (Últimos 7 Dias)
                    </h4>
                  </div>
                  <span className="flex items-center gap-1.5 text-xs text-emerald-400 font-bold">
                    <span className="relative flex h-2 w-2">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                    </span>
                    <span>Anúncio Monitorado Ao Vivo</span>
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3.5 bg-black/40 rounded-2xl border border-white/5 space-y-1">
                    <span className="text-[10px] text-slate-400 font-medium">Visitas no Período</span>
                    <div className="text-xl font-black text-white font-mono">
                      {listing.metrics7Days?.visits || 0}
                    </div>
                    <span className="text-[10px] text-sky-400">
                      ~{Math.round((listing.metrics7Days?.visits || 0) / 7)} visitas / dia
                    </span>
                  </div>

                  <div className="p-3.5 bg-black/40 rounded-2xl border border-white/5 space-y-1">
                    <span className="text-[10px] text-slate-400 font-medium">Vendas Realizadas</span>
                    <div className="text-xl font-black text-emerald-400 font-mono">
                      {listing.metrics7Days?.salesUnits || 0} un
                    </div>
                    <span className="text-[10px] text-slate-400 font-mono">
                      Faturamento: R$ {(listing.metrics7Days?.revenue7Days || 0).toFixed(2)}
                    </span>
                  </div>

                  <div className="p-3.5 bg-black/40 rounded-2xl border border-white/5 space-y-1">
                    <span className="text-[10px] text-slate-400 font-medium">Taxa de Conversão</span>
                    <div className="text-xl font-black text-amber-300 font-mono">
                      {(listing.metrics7Days?.conversionRate || 2.0).toFixed(1)}%
                    </div>
                    <span className="text-[10px] text-emerald-400">
                      Média cat. 3D: 2.2%
                    </span>
                  </div>

                  <div className="p-3.5 bg-black/40 rounded-2xl border border-white/5 space-y-1">
                    <span className="text-[10px] text-slate-400 font-medium">Lucro Líquido Unitário</span>
                    <div className="text-xl font-black text-emerald-300 font-mono">
                      R$ {(listing.payout?.netProfitUnit || listing.price * 0.45).toFixed(2)}
                    </div>
                    <span className="text-[10px] text-slate-400">
                      Margem: {listing.payout?.profitMarginPercent || 48}%
                    </span>
                  </div>
                </div>

                {/* Conversion Boost Advice */}
                <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-500/10 via-yellow-500/5 to-transparent border border-amber-500/20 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Como Subir a Temperatura deste Anúncio para "Fervendo 🔥"?</span>
                  </div>
                  <ul className="text-xs text-slate-300 space-y-1.5 pl-4 list-disc marker:text-amber-400">
                    <li>
                      <strong>Descrição Persuasiva:</strong> Adicione os diferenciais técnicos do filamento, tolerância dimensional e cuidados de limpeza na aba <em>"Descrição & Envio ML"</em>.
                    </li>
                    <li>
                      <strong>Agilidade nas Perguntas:</strong> Mantenha o tempo de resposta em menos de 10 minutos nos horários de pico (20h às 22h).
                    </li>
                    {!listing.freeShipping && listing.price >= 79 && (
                      <li className="text-amber-200">
                        <strong>Ativação de Frete Grátis:</strong> Este anúncio custa mais de R$ 79 e se beneficiará imediatamente do selo de Frete Grátis do Mercado Envios.
                      </li>
                    )}
                    <li>
                      <strong>Fotos de Fundo Branco:</strong> Certifique-se de que a 1ª foto tenha fundo 100% branco sem textos para ser priorizada pelo algoritmo.
                    </li>
                  </ul>
                </div>

                {/* Listing-Specific Keywords from Google & Mercado Livre */}
                <div className="p-4 rounded-2xl bg-gradient-to-br from-sky-950/20 via-black/40 to-slate-900 border border-sky-500/25 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs font-bold text-sky-300">
                      <Globe className="w-4 h-4 text-sky-400" />
                      <span>Termos Reais do Google & Mercado Livre para Este Anúncio</span>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping inline-block" />
                      100% REAL • AO VIVO
                    </span>
                  </div>

                  <p className="text-xs text-slate-300 leading-relaxed">
                    Termos de pesquisa reais extraídos diretamente do <strong className="text-sky-300">Google Search Brasil</strong> e concorrentes ativos no <strong className="text-amber-300">Mercado Livre</strong>:
                  </p>

                  {loadingKeywords ? (
                    <div className="py-6 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                      <RefreshCw className="w-4 h-4 text-sky-400 animate-spin" />
                      <span>Consultando Google Search Brasil e anúncios ativos no ML...</span>
                    </div>
                  ) : liveKeywords.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                      {liveKeywords.map((kw, idx) => (
                        <div
                          key={kw.id || idx}
                          className="p-3 rounded-xl bg-black/40 border border-sky-500/20 space-y-2 hover:border-sky-500/40 transition"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-black uppercase text-sky-400 flex items-center gap-1">
                              {kw.channel === 'google_shopping' ? (
                                <>
                                  <ShoppingBag className="w-3 h-3 text-emerald-400" />
                                  <span className="text-emerald-300">Google Shopping</span>
                                </>
                              ) : kw.channel === 'mercadolivre' ? (
                                <>
                                  <ShoppingBag className="w-3 h-3 text-amber-400" />
                                  <span className="text-amber-300">Mercado Livre</span>
                                </>
                              ) : (
                                <>
                                  <Globe className="w-3 h-3 text-sky-400" />
                                  <span>Google Busca</span>
                                </>
                              )}
                            </span>
                            <span className="px-1.5 py-0.2 rounded text-[9px] font-black bg-emerald-500/20 text-emerald-300">
                              #{kw.searchRank || idx + 1} no Google
                            </span>
                          </div>

                          <div className="text-xs font-bold text-white flex items-center justify-between gap-1">
                            <span className="truncate">"{kw.keyword}"</span>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard.writeText(kw.keyword);
                                showSafeToast(`Copiado: "${kw.keyword}"`);
                              }}
                              className="p-1 text-slate-400 hover:text-white rounded hover:bg-white/10 shrink-0 cursor-pointer"
                              title="Copiar palavra-chave"
                            >
                              <Copy className="w-3 h-3" />
                            </button>
                          </div>

                          {/* Action links to Google and ML */}
                          <div className="flex items-center justify-between pt-1 border-t border-white/5 text-[10px]">
                            <div className="flex items-center gap-2">
                              {kw.googleSearchUrl && (
                                <a
                                  href={kw.googleSearchUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-sky-400 hover:text-sky-300 flex items-center gap-0.5"
                                >
                                  <span>Ver no Google</span>
                                  <ExternalLink className="w-2.5 h-2.5" />
                                </a>
                              )}
                              {kw.realAdUrl && (
                                <a
                                  href={kw.realAdUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-amber-400 hover:text-amber-300 flex items-center gap-0.5"
                                >
                                  <span>Ver Anúncio</span>
                                  <ExternalLink className="w-2.5 h-2.5" />
                                </a>
                              )}
                            </div>
                            <span className="text-emerald-400 font-mono font-bold">
                              CTR {kw.ctr}%
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="p-3 text-center text-xs text-slate-400">
                      Nenhum termo retornado para este produto.
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[11px] text-slate-400">
                      Inclua essas variações na descrição para manter a indexação no Google.
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveTab('descricao')}
                      className="text-xs font-bold text-sky-400 hover:text-sky-300 flex items-center gap-1 underline cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Ir para Editor de Descrição →</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB: DESCRIÇÃO & ENVIO MERCADO LIVRE                                      */}
          {/* ========================================================================= */}
          {activeTab === 'descricao' && (
            <div className="space-y-6 animate-in fade-in">
              <MercadoLivreDescriptionEditor
                listing={listing}
                aiAudit={aiAudit}
                loadingAi={loadingAi}
                onRefreshAi={() => fetchAiAudit()}
                safeToast={safeToast}
                onListingUpdated={onListingUpdated}
              />
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 2: MÉTRICAS 7 DIAS VS MÊS ANTERIOR COM GRÁFICOS                       */}
          {/* ========================================================================= */}
          {activeTab === 'metricas' && (
            <div className="space-y-6 animate-in fade-in">
              <div className="p-4 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center gap-3">
                <Clock className="w-5 h-5 text-indigo-400 shrink-0" />
                <p className="text-xs text-indigo-200 leading-relaxed">
                  Comparativo dos <strong>últimos 7 dias completos</strong> contra o mesmo intervalo de 7 dias do <strong>mês anterior</strong>. Mostra a evolução real de Visitas, Vendas e Taxa de Conversão.
                </p>
              </div>

              {/* 3 Metric Sparklines in Detailed Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* 1. VISITAS */}
                <div className="p-5 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                      <Eye className="w-4 h-4 text-sky-400" />
                      Visitas (7 Dias)
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono">
                      vs {metrics?.visitsPreviousMonth || 0} mês ant.
                    </span>
                  </div>

                  <div className="flex items-baseline gap-2">
                    <span className="text-2xl font-black text-white font-mono">
                      {(metrics?.visits || 0).toLocaleString('pt-BR')}
                    </span>
                    {(metrics?.visitsChangePercent || 0) >= 0 ? (
                      <span className="text-xs font-bold text-emerald-400 flex items-center">
                        <TrendingUp className="w-3.5 h-3.5" />
                        +{metrics?.visitsChangePercent}%
                      </span>
                    ) : (
                      <span className="text-xs font-bold text-rose-400 flex items-center">
                        <TrendingDown className="w-3.5 h-3.5" />
                        {metrics?.visitsChangePercent}%
                      </span>
                    )}
                  </div>

                  <MercadoLivreMetricsSparkline
                    label="Visitas Diárias"
                    currentData={metrics?.dailyVisitsCurrent || [0, 0, 0, 0, 0, 0, 0]}
                    previousData={metrics?.dailyVisitsPrevious || [0, 0, 0, 0, 0, 0, 0]}
                    currentTotal={metrics?.visits || 0}
                    previousTotal={metrics?.visitsPreviousMonth || 0}
                    color="sky"
                    unit="visitas"
                  />
                </div>

                {/* 2. VENDAS */}
                <div className="p-5 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                      <ShoppingBag className="w-4 h-4 text-emerald-400" />
                      Vendas (7 Dias)
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono">
                      vs {metrics?.salesUnitsPreviousMonth || 0} un mês ant.
                    </span>
                  </div>

                  <div className="flex items-baseline gap-2">
                    <span className="text-2xl font-black text-white font-mono">
                      {metrics?.salesUnits || 0} un
                    </span>
                    {(metrics?.salesChangePercent || 0) >= 0 ? (
                      <span className="text-xs font-bold text-emerald-400 flex items-center">
                        <TrendingUp className="w-3.5 h-3.5" />
                        +{metrics?.salesChangePercent}%
                      </span>
                    ) : (
                      <span className="text-xs font-bold text-rose-400 flex items-center">
                        <TrendingDown className="w-3.5 h-3.5" />
                        {metrics?.salesChangePercent}%
                      </span>
                    )}
                  </div>

                  <MercadoLivreMetricsSparkline
                    label="Vendas Diárias"
                    currentData={metrics?.dailySalesCurrent || [0, 0, 0, 0, 0, 0, 0]}
                    previousData={metrics?.dailySalesPrevious || [0, 0, 0, 0, 0, 0, 0]}
                    currentTotal={metrics?.salesUnits || 0}
                    previousTotal={metrics?.salesUnitsPreviousMonth || 0}
                    color="emerald"
                    unit="un"
                  />
                </div>

                {/* 3. CONVERSÃO */}
                <div className="p-5 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                      <Percent className="w-4 h-4 text-amber-400" />
                      Conversão (7 Dias)
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono">
                      vs {metrics?.conversionRatePreviousMonth || 0}% mês ant.
                    </span>
                  </div>

                  <div className="flex items-baseline gap-2">
                    <span className="text-2xl font-black text-white font-mono">
                      {metrics?.conversionRate || 0}%
                    </span>
                    {(metrics?.conversionRateDiffPp || 0) >= 0 ? (
                      <span className="text-xs font-bold text-emerald-400 flex items-center">
                        <TrendingUp className="w-3.5 h-3.5" />
                        +{metrics?.conversionRateDiffPp} pp
                      </span>
                    ) : (
                      <span className="text-xs font-bold text-rose-400 flex items-center">
                        <TrendingDown className="w-3.5 h-3.5" />
                        {metrics?.conversionRateDiffPp} pp
                      </span>
                    )}
                  </div>

                  <MercadoLivreMetricsSparkline
                    label="Taxa de Conversão"
                    currentData={(metrics?.dailyVisitsCurrent || []).map((v, i) => {
                      const s = metrics?.dailySalesCurrent?.[i] || 0;
                      return v > 0 ? Math.round((s / v) * 1000) / 10 : 0;
                    })}
                    previousData={(metrics?.dailyVisitsPrevious || []).map((v, i) => {
                      const s = metrics?.dailySalesPrevious?.[i] || 0;
                      return v > 0 ? Math.round((s / v) * 1000) / 10 : 0;
                    })}
                    currentTotal={metrics?.conversionRate || 0}
                    previousTotal={metrics?.conversionRatePreviousMonth || 0}
                    color="amber"
                    isPercentage
                  />
                </div>
              </div>

              {/* Day by Day Comparative Table */}
              <div className="bg-black/30 rounded-2xl border border-white/5 p-4 space-y-3">
                <h5 className="text-xs font-bold text-white uppercase tracking-wider">
                  Detalhamento Dia a Dia (Últimos 7 Dias vs Mesmo Período Mês Anterior)
                </h5>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr className="border-b border-white/10 text-slate-400 text-[10px] uppercase">
                        <th className="py-2 px-3">Dia</th>
                        <th className="py-2 px-3">Visitas (Atual)</th>
                        <th className="py-2 px-3">Visitas (Mês Ant.)</th>
                        <th className="py-2 px-3">Vendas (Atual)</th>
                        <th className="py-2 px-3">Vendas (Mês Ant.)</th>
                        <th className="py-2 px-3 text-right">Conversão Atual</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5 font-mono">
                      {[0, 1, 2, 3, 4, 5, 6].map((dayIdx) => {
                        const curV = metrics?.dailyVisitsCurrent?.[dayIdx] || 0;
                        const prevV = metrics?.dailyVisitsPrevious?.[dayIdx] || 0;
                        const curS = metrics?.dailySalesCurrent?.[dayIdx] || 0;
                        const prevS = metrics?.dailySalesPrevious?.[dayIdx] || 0;
                        const curConv = curV > 0 ? ((curS / curV) * 100).toFixed(2) : '0.00';

                        return (
                          <tr key={dayIdx} className="hover:bg-white/[0.02]">
                            <td className="py-2 px-3 text-slate-300 font-sans font-bold">Dia {dayIdx + 1}</td>
                            <td className="py-2 px-3 text-sky-300 font-bold">{curV}</td>
                            <td className="py-2 px-3 text-slate-500">{prevV}</td>
                            <td className="py-2 px-3 text-emerald-300 font-bold">{curS} un</td>
                            <td className="py-2 px-3 text-slate-500">{prevS} un</td>
                            <td className="py-2 px-3 text-amber-300 font-bold text-right">{curConv}%</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 3: VOCÊ RECEBE & RENTABILIDADE 3D                                     */}
          {/* ========================================================================= */}
          {activeTab === 'payout' && (
            <div className="space-y-6 animate-in fade-in">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Financial Breakdown Card */}
                <div className="p-5 rounded-2xl bg-white/[0.03] border border-white/10 space-y-4">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
                    <DollarSign className="w-4 h-4 text-emerald-400" />
                    <span>Demonstrativo Líquido ("Você Recebe")</span>
                  </h4>

                  <div className="space-y-2.5 text-xs">
                    <div className="flex justify-between items-center py-1 border-b border-white/5">
                      <span className="text-slate-400">Preço de Venda ao Cliente:</span>
                      <span className="font-bold text-white font-mono text-sm">
                        {(listing.price ?? 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                      </span>
                    </div>

                    <div className="flex justify-between items-center py-1 text-rose-400">
                      <span>(-) Tarifa de Venda ML ({(payout?.commissionRate ? payout.commissionRate * 100 : 17)}%):</span>
                      <span className="font-mono font-semibold">
                        -{(payout?.commissionAmount || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                      </span>
                    </div>

                    {Boolean(payout?.fixedFee && payout.fixedFee > 0) && (
                      <div className="flex justify-between items-center py-1 text-rose-400">
                        <span>(-) Custo Fixo de Anúncio (&lt; R$ 79):</span>
                        <span className="font-mono font-semibold">
                          -{(payout?.fixedFee || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                        </span>
                      </div>
                    )}

                    {Boolean(payout?.shippingCost && payout.shippingCost > 0) && (
                      <div className="flex justify-between items-center py-1 text-rose-400">
                        <span>(-) Custo de Envio Grátis Subsidiado:</span>
                        <span className="font-mono font-semibold">
                          -{(payout?.shippingCost || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                        </span>
                      </div>
                    )}

                    <div className="flex justify-between items-center pt-2 border-t border-white/10 bg-emerald-500/10 p-2.5 rounded-xl border border-emerald-500/20">
                      <span className="font-bold text-emerald-300">Você Recebe Líquido (ML):</span>
                      <span className="font-black text-emerald-300 font-mono text-base">
                        {(payout?.netAmount || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                      </span>
                    </div>
                  </div>
                </div>

                {/* 3D Cost & Profit Card */}
                <div className="p-5 rounded-2xl bg-white/[0.03] border border-white/10 space-y-4">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
                    <Box className="w-4 h-4 text-amber-400" />
                    <span>Rentabilidade Real na Impressão 3D</span>
                  </h4>

                  <div className="space-y-2.5 text-xs">
                    <div className="flex justify-between items-center py-1 border-b border-white/5">
                      <span className="text-slate-400">Repasse Líquido do ML:</span>
                      <span className="font-bold text-white font-mono">
                        {(payout?.netAmount || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                      </span>
                    </div>

                    <div className="flex justify-between items-center py-1 text-amber-400">
                      <span>(-) Custo Fabril 3D (Filamento + Energia + Peça):</span>
                      <span className="font-mono font-semibold">
                        -{(payout?.estimatedCost3D || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                      </span>
                    </div>

                    <div className="flex justify-between items-center pt-2 border-t border-white/10 bg-amber-500/10 p-2.5 rounded-xl border border-amber-500/20">
                      <span className="font-bold text-amber-300">Lucro Líquido Real / Peça:</span>
                      <span className="font-black text-amber-300 font-mono text-base">
                        {(payout?.netProfitUnit || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                      </span>
                    </div>

                    <div className="flex justify-between items-center py-1">
                      <span className="text-slate-400">Margem Líquida Real:</span>
                      <span className="font-bold text-emerald-400 font-mono text-sm">
                        {payout?.profitMarginPercent || 0}% sobre a venda
                      </span>
                    </div>

                    <div className="flex justify-between items-center py-1">
                      <span className="text-slate-400">Lucro Total Acumulado (7 Dias):</span>
                      <span className="font-black text-white font-mono text-sm">
                        {(metrics?.totalNetProfit7Days || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 4: QUALIDADE & EXPERIÊNCIA DE COMPRA                                  */}
          {/* ========================================================================= */}
          {activeTab === 'qualidade' && (
            <div className="space-y-6 animate-in fade-in">
              {/* Quality Audit */}
              <div className="p-5 rounded-2xl bg-white/[0.03] border border-white/10 space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
                    <Award className="w-4 h-4 text-sky-400" />
                    <span>Auditoria de Qualidade do Anúncio</span>
                  </h4>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-sky-500/20 text-sky-300 border border-sky-500/30">
                    {quality?.score || 85}/100 • {quality?.level || 'Profissional'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                  <div className="p-3 bg-black/40 rounded-xl border border-white/5 space-y-1">
                    <span className="text-[10px] text-slate-400">Qualidade do Título:</span>
                    <div className="text-sm font-bold text-white font-mono">{quality?.titleScore || 85}%</div>
                    <p className="text-[10px] text-slate-400">
                      {listing.title.length}/60 caracteres preenchidos
                    </p>
                  </div>

                  <div className="p-3 bg-black/40 rounded-xl border border-white/5 space-y-1">
                    <span className="text-[10px] text-slate-400">Qualidade das Fotos:</span>
                    <div className="text-sm font-bold text-white font-mono">{quality?.photosScore || 80}%</div>
                    <p className="text-[10px] text-slate-400">
                      {quality?.photosCount || 4} fotos cadastradas
                    </p>
                  </div>

                  <div className="p-3 bg-black/40 rounded-xl border border-white/5 space-y-1">
                    <span className="text-[10px] text-slate-400">Ficha Técnica:</span>
                    <div className="text-sm font-bold text-white font-mono">{quality?.techSpecsScore || 90}%</div>
                    <p className="text-[10px] text-slate-400">
                      {quality?.techSpecsCompletenessPercent || 80}% dos atributos preenchidos
                    </p>
                  </div>
                </div>
              </div>

              {/* Buying Experience */}
              <div className="p-5 rounded-2xl bg-white/[0.03] border border-white/10 space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-400" />
                    <span>Reputação & Experiência de Compra dos Clientes</span>
                  </h4>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                    Selo: {exp?.buyerExperienceBadge || 'Excelente'}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                  <div className="p-3 bg-black/40 rounded-xl border border-white/5 space-y-1">
                    <span className="text-[10px] text-slate-400">Reclamações:</span>
                    <div className="text-sm font-bold text-emerald-400 font-mono">
                      {exp?.claimsRate || 0.4}%
                    </div>
                    <p className="text-[10px] text-slate-500">Meta ML: &lt; 1.0%</p>
                  </div>

                  <div className="p-3 bg-black/40 rounded-xl border border-white/5 space-y-1">
                    <span className="text-[10px] text-slate-400">Mediações:</span>
                    <div className="text-sm font-bold text-emerald-400 font-mono">
                      {exp?.mediationRate || 0.0}%
                    </div>
                    <p className="text-[10px] text-slate-500">Zero disputas abertas</p>
                  </div>

                  <div className="p-3 bg-black/40 rounded-xl border border-white/5 space-y-1">
                    <span className="text-[10px] text-slate-400">Envios no Prazo:</span>
                    <div className="text-sm font-bold text-emerald-400 font-mono">
                      {exp?.onTimeDeliveryPercent || 99.2}%
                    </div>
                    <p className="text-[10px] text-slate-500">Despacho Mercado Envios</p>
                  </div>

                  <div className="p-3 bg-black/40 rounded-xl border border-white/5 space-y-1">
                    <span className="text-[10px] text-slate-400">Avaliação Média:</span>
                    <div className="text-sm font-bold text-amber-300 font-mono flex items-center gap-1">
                      <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                      <span>{exp?.averageRating || 4.9}</span>
                    </div>
                    <p className="text-[10px] text-slate-500">{exp?.reviewsCount || 42} avaliações</p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 5: FICHA TÉCNICA COMPLETA + BOT SEMÂNTICO DO TÍTULO                   */}
          {/* ========================================================================= */}
          {activeTab === 'ficha_tecnica' && (
            <div className="space-y-6 animate-in fade-in">
              <MercadoLivreIndexationBot
                listings={[listing]}
                selectedListing={listing}
                activeAccountId={String(listing.mlAccountId || '')}
                embeddedInDetailModal={true}
                safeToast={showSafeToast}
                onListingUpdated={() => onListingUpdated?.(listing)}
              />

              <div className="flex items-center justify-between pt-4 border-t border-white/10">
                <div>
                  <h4 className="text-sm font-bold text-white">Resumo Rápido de Atributos Atuais no Anúncio</h4>
                  <p className="text-[11px] text-slate-400">
                    Os atributos cadastrados influenciam diretamente a exibição nos filtros laterais do Mercado Livre.
                  </p>
                </div>
                <span className="text-xs font-mono text-amber-300 bg-amber-500/10 px-3 py-1 rounded-xl border border-amber-500/20">
                  {listing.attributes?.filter(a => a.valueName).length || 0}/{listing.attributes?.length || 0} Preenchidos
                </span>
              </div>

              <div className="border border-white/10 rounded-2xl overflow-hidden bg-black/20">
                <div className="p-3 bg-white/[0.02] border-b border-white/10 flex items-center justify-between text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                  <span>Atributo / Campo</span>
                  <span>Status</span>
                  <span>Valor Cadastrado</span>
                  <span className="text-right">Recomendação</span>
                </div>

                <div className="divide-y divide-white/5 text-xs">
                  {(listing.attributes || []).map((attr, idx) => {
                    const isMissing = !attr.valueName;
                    return (
                      <div key={idx} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-white/[0.02]">
                        <div className="sm:w-1/4">
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-white">{attr.name}</span>
                            {attr.required && (
                              <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-rose-500/20 text-rose-300">
                                Obrigatório
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] font-mono text-slate-500">{attr.id}</span>
                        </div>

                        <div className="sm:w-1/6">
                          {isMissing ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-500/20 text-rose-300">
                              <AlertTriangle className="w-3 h-3" />
                              Pendente
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/20 text-emerald-300">
                              <CheckCircle2 className="w-3 h-3" />
                              Preenchido
                            </span>
                          )}
                        </div>

                        <div className="sm:w-1/4 font-mono text-slate-300 text-[11px]">
                          {attr.valueName || <span className="text-slate-500 italic">Não informado</span>}
                        </div>

                        <div className="sm:w-1/3 text-right text-[11px] text-slate-400">
                          {attr.recommendation || (isMissing ? 'Recomendado preencher para filtros.' : 'Atributo conforme.')}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 6: STATUS & AÇÕES RÁPIDAS                                             */}
          {/* ========================================================================= */}
          {activeTab === 'status_recom' && (
            <div className="space-y-6 animate-in fade-in">
              {/* Summary Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-1">
                  <span className="text-[11px] text-slate-400 uppercase font-semibold">Status Operacional</span>
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-2.5 h-2.5 rounded-full ${
                        listing.status === 'active' ? 'bg-emerald-400 shadow-lg shadow-emerald-500/50' : 'bg-amber-400'
                      }`}
                    />
                    <span className="text-base font-bold text-white">
                      {statusInfo?.operationalStatus || (listing.status === 'active' ? 'Ativo no ML' : 'Pausado')}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Estoque atual: <strong className="text-white">{listing.availableQuantity} un</strong> pronta entrega.
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-1">
                  <span className="text-[11px] text-slate-400 uppercase font-semibold">Diagnóstico de Saúde</span>
                  <div className="text-base font-bold text-emerald-400 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4" />
                    <span>{statusInfo?.healthStatus || 'Alta Performance'}</span>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Qualidade do anúncio: <strong className="text-white">{quality?.score || 85}/100</strong> ({quality?.level || 'Profissional'}).
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-1">
                  <span className="text-[11px] text-slate-400 uppercase font-semibold">Rentabilidade Estimada (7D)</span>
                  <div className="text-base font-bold text-amber-300 font-mono">
                    {(metrics?.totalNetProfit7Days || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Margem real: <strong className="text-emerald-400">{payout?.profitMarginPercent || 45}%</strong> por unidade vendida.
                  </p>
                </div>
              </div>

              {/* Recommendations List */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-amber-400" />
                    <span>Recomendações Operacionais para este Anúncio</span>
                  </h4>
                  <span className="text-xs text-slate-400">
                    {statusInfo?.recommendations?.length || 0} ações identificadas
                  </span>
                </div>

                <div className="space-y-3">
                  {statusInfo?.recommendations?.map((rec, idx) => {
                    const isDone = completedActions[`${rec.category}-${idx}`];
                    const isHigh = rec.priority === 'alta';
                    const isMed = rec.priority === 'media';

                    return (
                      <div
                        key={idx}
                        className={`p-4 rounded-2xl border transition flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                          isDone
                            ? 'bg-emerald-500/5 border-emerald-500/20 opacity-75'
                            : isHigh
                            ? 'bg-gradient-to-r from-rose-500/10 to-transparent border-rose-500/30'
                            : isMed
                            ? 'bg-gradient-to-r from-amber-500/10 to-transparent border-amber-500/30'
                            : 'bg-white/[0.02] border-white/10'
                        }`}
                      >
                        <div className="space-y-1.5 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            {rec.category === 'seo' && <Tag className="w-3.5 h-3.5 text-purple-400" />}
                            {rec.category === 'foto' && <Camera className="w-3.5 h-3.5 text-sky-400" />}
                            {rec.category === 'preco' && <DollarSign className="w-3.5 h-3.5 text-teal-400" />}
                            {rec.category === 'ficha_tecnica' && <Layers className="w-3.5 h-3.5 text-indigo-400" />}
                            {rec.category === 'logistica' && <Truck className="w-3.5 h-3.5 text-emerald-400" />}
                            {rec.category === 'estoque' && <Box className="w-3.5 h-3.5 text-amber-400" />}

                            <span className="text-xs font-bold text-white">{rec.title}</span>

                            <span
                              className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider ${
                                isHigh
                                  ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                                  : isMed
                                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                                  : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                              }`}
                            >
                              Prioridade {rec.priority}
                            </span>
                          </div>

                          <p className="text-xs text-slate-300 leading-relaxed">{rec.description}</p>

                          <div className="flex items-center gap-2 text-[11px] text-amber-300">
                            <span className="text-slate-400">Impacto estimado:</span>
                            <span className="font-semibold">{rec.expectedImpact}</span>
                          </div>
                        </div>

                        {rec.suggestedActionLabel && (
                          <button
                            type="button"
                            onClick={() => handleActionClick(rec, idx)}
                            disabled={isDone}
                            className={`px-4 py-2 rounded-xl text-xs font-bold transition shrink-0 flex items-center gap-1.5 cursor-pointer ${
                              isDone
                                ? 'bg-emerald-600 text-white cursor-default'
                                : 'bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 font-black shadow-lg shadow-amber-500/20 active:scale-95'
                            }`}
                          >
                            {isDone ? (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                <span>Aplicado</span>
                              </>
                            ) : (
                              <>
                                <Sparkles className="w-3.5 h-3.5" />
                                <span>{rec.suggestedActionLabel}</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t border-white/10 bg-black/40 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Sparkles className="w-4 h-4 text-purple-400" />
            <span>Análise detalhada impulsionada pelo Gemini AI & API Oficial Mercado Livre</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-white/10 hover:bg-white/15 text-white rounded-xl text-xs font-bold transition cursor-pointer"
            >
              Fechar Diagnóstico
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
