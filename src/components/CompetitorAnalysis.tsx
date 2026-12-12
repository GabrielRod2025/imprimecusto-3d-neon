import { apiFetch } from '../lib/apiFetch';
import React, { useState, useMemo, useEffect } from 'react';
import { 
  Plus, 
  Star, 
  ExternalLink, 
  Trash2, 
  TrendingUp, 
  TrendingDown, 
  CheckCircle, 
  Sparkles, 
  Search,
  ShoppingBag,
  Award,
  Zap,
  RotateCcw,
  Check,
  ShieldCheck,
  Tag,
  Loader2,
  Pencil
} from 'lucide-react';
import { CompetitorItem, ProjectInput, CostBreakdownResult, MarketplacePlatform, PlatformSearchLink } from '../types';
import { formatCurrency } from '../utils/calculations';

interface CompetitorAnalysisProps {
  competitors: CompetitorItem[];
  setCompetitors: React.Dispatch<React.SetStateAction<CompetitorItem[]>>;
  project: ProjectInput;
  results: CostBreakdownResult;
  onBackToCalculator: () => void;
  onGoToMarketAnalysis?: () => void;
}

export const CompetitorAnalysis: React.FC<CompetitorAnalysisProps> = ({
  competitors,
  setCompetitors,
  project,
  results,
  onBackToCalculator,
  onGoToMarketAnalysis,
}) => {
  // Active platform filter tab: 'Todos', 'Mercado Livre', 'Shopee', 'Amazon', 'Outro'
  const [selectedFilter, setSelectedFilter] = useState<'Todos' | 'Mercado Livre' | 'Shopee' | 'Amazon' | 'Outro'>('Todos');
  
  // Search state for the piece name being analyzed - initializes with current project piece or sensible default
  const [searchPiece, setSearchPiece] = useState<string>(() => {
    return project.pieceName && project.pieceName.trim() ? project.pieceName.trim() : 'Suporte Articulado para Headset Gamer';
  });

  // Inline price editing state for real ads
  const [editingCompId, setEditingCompId] = useState<string | null>(null);
  const [editPriceVal, setEditPriceVal] = useState<string>('');

  const handleStartEditPrice = (comp: CompetitorItem, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingCompId(comp.id);
    setEditPriceVal(comp.priceR$.toFixed(2).replace('.', ','));
  };

  const handleSavePrice = (id: string, e: React.MouseEvent | React.FormEvent) => {
    e.stopPropagation();
    e.preventDefault();
    const val = parseFloat(editPriceVal.replace(',', '.'));
    if (!isNaN(val) && val > 0) {
      setRealAds(prev => prev.map(c => c.id === id ? { 
        ...c, 
        priceR$: val, 
        priceFormatted: `R$ ${val.toFixed(2).replace('.', ',')}` 
      } : c));
      setCompetitors(prev => prev.map(c => c.id === id ? { 
        ...c, 
        priceR$: val, 
        priceFormatted: `R$ ${val.toFixed(2).replace('.', ',')}` 
      } : c));
    }
    setEditingCompId(null);
  };

  // Real marketplace search states (never supplemented with synthetic ads)
  const [isSearchingReal, setIsSearchingReal] = useState<boolean>(false);
  const [realAds, setRealAds] = useState<CompetitorItem[]>([]);
  const [platformSearchLinks, setPlatformSearchLinks] = useState<PlatformSearchLink[]>([]);
  const [lastSearchedPiece, setLastSearchedPiece] = useState<string>('');
  const [searchSource, setSearchSource] = useState<'live_search' | 'cache' | 'no_results' | null>(null);
  const [searchNotice, setSearchNotice] = useState<string | null>(null);

  const buildLocalSearchLinks = (term: string): PlatformSearchLink[] => {
    const encoded = encodeURIComponent(term);
    return [
      {
        platform: 'Mercado Livre',
        label: `Buscar "${term}" no Mercado Livre`,
        searchUrl: `https://lista.mercadolivre.com.br/${encoded}`,
        note: 'Link de busca manual — não representa anúncio verificado nem entra nas estatísticas.',
        isVerifiedListing: false,
      },
      {
        platform: 'Shopee',
        label: `Buscar "${term}" na Shopee`,
        searchUrl: `https://shopee.com.br/search?keyword=${encoded}`,
        note: 'Link de busca manual — não representa anúncio verificado nem entra nas estatísticas.',
        isVerifiedListing: false,
      },
      {
        platform: 'Amazon',
        label: `Buscar "${term}" na Amazon Brasil`,
        searchUrl: `https://www.amazon.com.br/s?k=${encoded}`,
        note: 'Link de busca manual — não representa anúncio verificado nem entra nas estatísticas.',
        isVerifiedListing: false,
      },
    ];
  };

  const executeRealSearch = async (termToSearch: string) => {
    const term = termToSearch.trim();
    if (!term) return;

    setIsSearchingReal(true);
    setLastSearchedPiece(term);
    setSearchNotice(null);

    try {
      const queryParam = encodeURIComponent(term);
      const costParam = results.totalUnitCost || 25.0;
      const res = await apiFetch(`/api/competitors/real-search?q=${queryParam}&baseCost=${costParam}`);

      if (res.ok) {
        const data = await res.json();
        const items: CompetitorItem[] = Array.isArray(data.items)
          ? data.items.filter((item: CompetitorItem) => item && item.isRealAd === true && item.dataOrigin !== 'manual')
          : [];
        setRealAds(items);
        setPlatformSearchLinks(
          Array.isArray(data.platformSearchLinks) && data.platformSearchLinks.length > 0
            ? data.platformSearchLinks
            : buildLocalSearchLinks(term)
        );
        setSearchSource(items.length > 0 ? data.source || 'live_search' : 'no_results');
        if (items.length === 0) {
          setSearchNotice('Nenhum anúncio real verificado foi retornado pelas fontes conectadas para este termo no momento.');
        }
        return;
      }

      setRealAds([]);
      setPlatformSearchLinks(buildLocalSearchLinks(term));
      setSearchSource('no_results');
      setSearchNotice('Não foi possível consultar anúncios reais agora. Use os links de busca manual abaixo ou cadastre concorrentes manualmente.');
    } catch (err) {
      console.warn('[CompetitorAnalysis] Error searching real ads:', err);
      setRealAds([]);
      setPlatformSearchLinks(buildLocalSearchLinks(term));
      setSearchSource('no_results');
      setSearchNotice('Erro de conexão ao buscar anúncios reais. Nenhum anúncio sintético foi inserido.');
    } finally {
      setIsSearchingReal(false);
    }
  };

  // Initial search on mount
  useEffect(() => {
    const initialTerm = project.pieceName && project.pieceName.trim() 
      ? project.pieceName.trim() 
      : searchPiece;
    executeRealSearch(initialTerm);
  }, []);

  // Automatically synchronize searchPiece and re-search whenever project.pieceName is updated in the calculator
  useEffect(() => {
    if (project.pieceName && project.pieceName.trim() && project.pieceName.trim() !== lastSearchedPiece) {
      setSearchPiece(project.pieceName.trim());
      executeRealSearch(project.pieceName.trim());
    }
  }, [project.pieceName]);

  const [isAdding, setIsAdding] = useState(false);

  // New competitor form state
  const [sellerName, setSellerName] = useState('');
  const [productTitle, setProductTitle] = useState('');
  const [platform, setPlatform] = useState<MarketplacePlatform>('Mercado Livre');
  const [price, setPrice] = useState('');
  const [shippingType, setShippingType] = useState<'gratis' | 'comprador'>('gratis');
  const [rating, setRating] = useState('4.8');
  const [salesEstimate, setSalesEstimate] = useState('250');
  const [qualityNotes, setQualityNotes] = useState('');
  const [customProductUrl, setCustomProductUrl] = useState('');

  // Quick search presets for 3D printing products
  const quickSearchPresets = [
    'Suporte Headset Gamer',
    'Vaso Geométrico Low-Poly',
    'Suporte Celular Articulado',
    'Organizador de Cabos Desk',
    'Luminária Lithophane',
    'Action Figure / Colecionável',
    'Case Raspberry Pi',
  ];

  // Open external marketplace ad safely in a new tab
  const handleOpenAd = (url?: string) => {
    if (!url) return;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  // Combine strictly custom user-added competitors + real fetched ads (zero synthetic fallbacks)
  const allCompetitors = useMemo(() => {
    const validUserCompetitors = competitors.map(c => ({
      ...c,
      dataOrigin: c.dataOrigin || ('manual' as const),
      isRealAd: false,
    }));
    return [...validUserCompetitors, ...realAds];
  }, [competitors, realAds]);

  // Filter by active platform tab
  const filteredCompetitors = useMemo(() => {
    if (selectedFilter === 'Todos') {
      return allCompetitors;
    }
    return allCompetitors.filter(c => c.platform === selectedFilter);
  }, [allCompetitors, selectedFilter]);

  // Counts per tab
  const countMercadoLivre = allCompetitors.filter(c => c.platform === 'Mercado Livre').length;
  const countShopee = allCompetitors.filter(c => c.platform === 'Shopee').length;
  const countAmazon = allCompetitors.filter(c => c.platform === 'Amazon').length;
  const countOutro = allCompetitors.filter(c => c.platform === 'Outro').length;

  const handleAddCompetitor = (e: React.FormEvent) => {
    e.preventDefault();
    const priceNum = parseFloat(price.replace(',', '.'));
    if (!sellerName.trim() || !priceNum || priceNum <= 0) return;

    const finalTitle = productTitle.trim() || `${searchPiece} Custom`;
    const fallbackUrl = platform === 'Mercado Livre'
      ? `https://lista.mercadolivre.com.br/${encodeURIComponent(finalTitle)}`
      : platform === 'Shopee'
      ? `https://shopee.com.br/search?keyword=${encodeURIComponent(finalTitle)}`
      : `https://www.amazon.com.br/s?k=${encodeURIComponent(finalTitle)}`;

    const parsedRating = rating.trim() ? parseFloat(rating) : undefined;
    const parsedSales = salesEstimate.trim() ? parseInt(salesEstimate, 10) : undefined;
    const newItem: CompetitorItem = {
      id: `custom-comp-${Date.now()}`,
      sellerName: sellerName.trim(),
      productTitle: finalTitle,
      platform,
      priceR$: priceNum,
      shippingType,
      rating: parsedRating && !Number.isNaN(parsedRating) ? parsedRating : undefined,
      salesCountEstimate: parsedSales && !Number.isNaN(parsedSales) && parsedSales > 0 ? parsedSales : undefined,
      productUrl: customProductUrl.trim() || fallbackUrl,
      materialsAndQualityNotes: qualityNotes.trim() || 'Anotado manualmente pelo usuário',
      tags: ['Cadastro Manual', 'Adicionado por Você'],
      badge: 'SEU CADASTRO',
      isRealAd: false,
      dataOrigin: 'manual',
    };

    setCompetitors(prev => [newItem, ...prev]);
    setSellerName('');
    setProductTitle('');
    setPrice('');
    setQualityNotes('');
    setCustomProductUrl('');
    setIsAdding(false);
  };

  const handleDelete = (id: string) => {
    setCompetitors(prev => prev.filter(c => c.id !== id));
  };

  // Compute market stats strictly from real fetched ads + user-registered manual ads
  const currentPrices = filteredCompetitors.map(c => c.priceR$).filter(p => typeof p === 'number' && p > 0);
  const avgCompetitorPrice = currentPrices.length
    ? currentPrices.reduce((a, b) => a + b, 0) / currentPrices.length
    : null;
  const minCompetitorPrice = currentPrices.length ? Math.min(...currentPrices) : null;
  const maxCompetitorPrice = currentPrices.length ? Math.max(...currentPrices) : null;

  // Suggested price and viability based on current tab
  const mlChannelKey = results.mlListingType === 'premium' ? 'mercadoLivrePremium' : 'mercadoLivreClassico';
  const selectedChannelKey =
    selectedFilter === 'Shopee'
      ? 'shopee'
      : selectedFilter === 'Amazon'
      ? 'amazon'
      : mlChannelKey;
  const isTabChannelViable = results.channelViability?.[selectedChannelKey]?.viable ?? true;
  const yourTabPrice = selectedFilter === 'Mercado Livre'
    ? results.suggestedMercadoLivrePrice
    : selectedFilter === 'Shopee'
    ? results.suggestedShopeePrice
    : selectedFilter === 'Amazon'
    ? (results.suggestedAmazonPrice ?? 0)
    : results.suggestedMercadoLivrePrice;

  const activeSearchLinks = platformSearchLinks.length > 0
    ? platformSearchLinks
    : buildLocalSearchLinks(searchPiece.trim() || project.pieceName || 'Impressão 3D');

  return (
    <div className="space-y-6">
      {/* Top Header Card with Product Context & Search */}
      <div className="bg-white/[0.04] backdrop-blur-xl rounded-3xl p-6 border border-white/10 shadow-2xl shadow-black/30 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1.5 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                Radar de Concorrência Oficial
              </span>
              <span className="text-xs text-slate-300 bg-white/5 px-2.5 py-0.5 rounded-full border border-white/10 flex items-center gap-1.5">
                <span>Peça no Cálculo:</span>
                <strong className={project.pieceName?.trim() ? "text-yellow-400 font-bold" : "text-slate-400 font-normal italic"}>
                  {project.pieceName?.trim() ? project.pieceName : 'Sem nome definido na calculadora'}
                </strong>
              </span>
            </div>
            <h2 className="text-2xl font-black text-white">
              Análise de Concorrentes Reais por Marketplace
            </h2>
            <p className="text-xs text-slate-400 mt-1 max-w-2xl">
              Exibimos apenas <strong>anúncios reais coletados</strong> pelas fontes conectadas e <strong>anúncios cadastrados manualmente por você</strong>. Links de busca manual ficam separados e não entram nas estatísticas.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {onGoToMarketAnalysis && (
              <button
                type="button"
                onClick={onGoToMarketAnalysis}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 font-bold rounded-xl text-xs border border-emerald-500/40 shadow-sm transition"
                title="Análise de Mercado Livre com contas iniciantes/verdes e STLs do MakerWorld"
              >
                <Sparkles className="w-4 h-4 text-emerald-400" />
                <span>Oportunidades & STLs ML</span>
              </button>
            )}
            <button
              onClick={() => setIsAdding(!isAdding)}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-indigo-500 to-purple-500 hover:from-indigo-400 hover:to-purple-400 text-white font-bold rounded-xl text-xs transition shadow-lg shadow-indigo-500/25"
            >
              <Plus className="w-4 h-4" />
              <span>Cadastrar Novo Anúncio</span>
            </button>
            <button
              onClick={onBackToCalculator}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-white/5 hover:bg-white/10 text-slate-200 hover:text-white font-semibold rounded-xl text-xs border border-white/10 backdrop-blur-md transition"
            >
              <span>Ajustar Custos da Peça</span>
            </button>
          </div>
        </div>

        {/* Dynamic Search Bar for Piece Name with Real-Time Marketplace Search */}
        <div className="pt-4 border-t border-white/10 space-y-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              executeRealSearch(searchPiece);
            }}
            className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
          >
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-indigo-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchPiece}
                onChange={e => setSearchPiece(e.target.value)}
                placeholder="Digite o nome da peça (ex: Suporte Headset Gamer, Vaso Decorativo 3D, Dragão Articulado...)"
                className="w-full text-xs font-semibold rounded-2xl border border-indigo-500/30 bg-white/[0.05] p-3 pl-10 pr-28 text-white placeholder-slate-400 focus:border-indigo-400 focus:bg-slate-900/90 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 transition shadow-inner"
              />
              {project.pieceName?.trim() && searchPiece !== project.pieceName.trim() && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchPiece(project.pieceName.trim());
                    executeRealSearch(project.pieceName.trim());
                  }}
                  title="Restaurar nome da peça do cálculo atual"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 px-2.5 py-1 text-[11px] font-bold bg-white/10 hover:bg-indigo-500/30 text-indigo-300 rounded-lg transition"
                >
                  Peça Calculadora
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={isSearchingReal}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 bg-gradient-to-r from-emerald-500 via-teal-500 to-indigo-600 hover:from-emerald-400 hover:to-indigo-500 text-white font-black rounded-2xl text-xs shadow-lg shadow-emerald-500/20 transition duration-200 disabled:opacity-60 shrink-0 cursor-pointer"
            >
              {isSearchingReal ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-white" />
                  <span>Buscando Anúncios Reais...</span>
                </>
              ) : (
                <>
                  <Zap className="w-4 h-4 text-amber-300 fill-amber-300" />
                  <span>Buscar Anúncios Reais</span>
                </>
              )}
            </button>

            {/* Quick action: Reset to project piece if different */}
            {project.pieceName?.trim() && searchPiece !== project.pieceName.trim() && (
              <button
                type="button"
                onClick={() => {
                  setSearchPiece(project.pieceName.trim());
                  executeRealSearch(project.pieceName.trim());
                }}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-300 font-bold rounded-xl text-xs border border-indigo-500/30 transition shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Resetar: "{project.pieceName}"</span>
              </button>
            )}
          </form>

          {/* Real Search Loading & Status Indicator */}
          {isSearchingReal && (
            <div className="flex items-center gap-3 p-3.5 bg-indigo-500/15 border border-indigo-500/30 rounded-2xl text-xs text-indigo-200 animate-pulse">
              <Loader2 className="w-4 h-4 animate-spin text-indigo-400 shrink-0" />
              <span>
                Buscando anúncios reais e ativos no <strong>Mercado Livre</strong>, <strong>Shopee</strong> e <strong>Amazon</strong> para: <em className="text-yellow-300 font-bold">"{searchPiece}"</em>...
              </span>
            </div>
          )}

          {!isSearchingReal && realAds.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-emerald-500/10 border border-emerald-500/20 rounded-2xl text-xs text-emerald-300">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>
                  <strong>{realAds.length} anúncio(s) real(is)</strong> coletado(s) para: <strong className="text-white">"{lastSearchedPiece || searchPiece}"</strong>
                </span>
              </div>
              <span className="text-[11px] text-emerald-400/90 font-semibold bg-emerald-500/20 px-2 py-0.5 rounded-full border border-emerald-500/30">
                {searchSource === 'cache' ? 'Dados Reais (Cache)' : 'Dados Reais Coletados'}
              </span>
            </div>
          )}

          {!isSearchingReal && realAds.length === 0 && searchNotice && (
            <div className="flex flex-wrap items-center justify-between gap-2 p-3 bg-amber-500/10 border border-amber-500/30 rounded-2xl text-xs text-amber-200">
              <span>{searchNotice}</span>
              <span className="text-[11px] font-semibold bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded-full border border-amber-500/30">
                Sem anúncios sintéticos
              </span>
            </div>
          )}

          {/* Quick Search Chips */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs">
            <span className="text-slate-400 font-medium text-[11px] shrink-0">Sugestões rápidas:</span>
            {quickSearchPresets.map(preset => (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  setSearchPiece(preset);
                  executeRealSearch(preset);
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition shrink-0 ${
                  searchPiece.toLowerCase() === preset.toLowerCase()
                    ? 'bg-indigo-500 text-white font-bold shadow-sm'
                    : 'bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>

          {/* Separate Unverified Manual Search Links (never counted as verified listings) */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-[11px] text-slate-400 font-medium">Links de busca manual (não verificados):</span>
            {activeSearchLinks.map(link => (
              <a
                key={link.platform}
                href={link.searchUrl}
                target="_blank"
                rel="noreferrer"
                title={link.note}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition ${
                  link.platform === 'Mercado Livre'
                    ? 'bg-yellow-500/10 hover:bg-yellow-500/20 text-yellow-300 border-yellow-500/30'
                    : link.platform === 'Shopee'
                    ? 'bg-orange-500/10 hover:bg-orange-500/20 text-orange-300 border-orange-500/30'
                    : 'bg-sky-500/10 hover:bg-sky-500/20 text-sky-300 border-sky-500/30'
                }`}
              >
                <ShoppingBag className="w-3 h-3" />
                <span>Buscar no {link.platform}</span>
                <ExternalLink className="w-2.5 h-2.5 opacity-70" />
              </a>
            ))}
          </div>
        </div>

        {/* Market Benchmark Ribbon */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-white/10">
          <div className="p-3.5 bg-white/[0.03] rounded-2xl border border-white/10 backdrop-blur-md">
            <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">Seu Custo Direto</span>
            <span className="text-lg font-black text-white">{formatCurrency(results.totalUnitCost)}</span>
            <span className="text-[10px] text-slate-400 block mt-0.5">Filamento + Máquina + Mão de Obra</span>
          </div>

          <div className="p-3.5 bg-indigo-950/30 rounded-2xl border border-indigo-500/20 backdrop-blur-md">
            <span className="text-[10px] uppercase font-bold text-indigo-400 block tracking-wider">
              Seu Preço Sugerido ({selectedFilter === 'Todos' ? 'ML' : selectedFilter})
            </span>
            {isTabChannelViable ? (
              <span className="text-lg font-black text-indigo-300">{formatCurrency(yourTabPrice)}</span>
            ) : (
              <span className="text-lg font-black text-rose-400">Margem Inviável</span>
            )}
            <span className="text-[10px] text-indigo-400/80 block mt-0.5">
              {isTabChannelViable
                ? results.pricingModel === 'markup'
                  ? `Markup ${results.markupPercent}% sobre custo`
                  : `Com ${project.desiredProfitMarginPercent}% margem líquida`
                : 'Soma de margem + imposto + taxa ≥ 100%'}
            </span>
          </div>

          <div className="p-3.5 bg-white/[0.03] rounded-2xl border border-white/10 backdrop-blur-md">
            <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
              Média Concorrentes ({selectedFilter})
            </span>
            <span className="text-lg font-black text-white">
              {avgCompetitorPrice !== null ? formatCurrency(avgCompetitorPrice) : 'Indisponível'}
            </span>
            <span className="text-[10px] text-slate-400 block mt-0.5">
              {currentPrices.length > 0
                ? `Baseado em ${currentPrices.length} anúncio(s) real/manual`
                : 'Sem anúncios coletados ou cadastrados'}
            </span>
          </div>

          <div className="p-3.5 bg-white/[0.03] rounded-2xl border border-white/10 backdrop-blur-md">
            <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">Faixa de Preço no Canal</span>
            <span className="text-lg font-black text-emerald-400">
              {minCompetitorPrice !== null && maxCompetitorPrice !== null
                ? `${formatCurrency(minCompetitorPrice)} a ${formatCurrency(maxCompetitorPrice)}`
                : 'Indisponível'}
            </span>
            <span className="text-[10px] text-slate-400 block mt-0.5">
              {currentPrices.length > 0 ? 'Menor vs Maior preço observado' : 'Nenhum dado real disponível'}
            </span>
          </div>
        </div>
      </div>

      {/* Add Competitor Modal / Inline Form */}
      {isAdding && (
        <div className="bg-slate-900/90 backdrop-blur-2xl rounded-3xl p-6 border border-indigo-500/40 shadow-2xl shadow-indigo-500/10 space-y-4 animate-in fade-in">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <div className="flex items-center gap-2">
              <Plus className="w-5 h-5 text-indigo-400" />
              <h3 className="font-bold text-base text-white">Cadastrar Anúncio Concorrente Manualmente</h3>
            </div>
            <button
              onClick={() => setIsAdding(false)}
              className="text-slate-400 hover:text-white text-xs font-semibold"
            >
              Cancelar
            </button>
          </div>

          <form onSubmit={handleAddCompetitor} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Nome da Loja / Vendedor *
                </label>
                <input
                  type="text"
                  required
                  value={sellerName}
                  onChange={e => setSellerName(e.target.value)}
                  placeholder="Ex: PrintStore 3D Brasil"
                  className="w-full text-xs font-medium rounded-xl border border-white/10 bg-white/[0.04] p-2.5 text-slate-100 placeholder-slate-500 focus:border-indigo-400 focus:bg-slate-900/80 focus:outline-none transition"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Plataforma *
                </label>
                <select
                  value={platform}
                  onChange={e => setPlatform(e.target.value as MarketplacePlatform)}
                  className="w-full text-xs font-medium rounded-xl border border-white/10 bg-slate-900/90 p-2.5 text-slate-100 focus:border-indigo-400 focus:outline-none transition"
                >
                  <option value="Mercado Livre" className="bg-slate-900 text-slate-100">Mercado Livre</option>
                  <option value="Shopee" className="bg-slate-900 text-slate-100">Shopee Brasil</option>
                  <option value="Amazon" className="bg-slate-900 text-slate-100">Amazon Brasil</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Preço do Anúncio (R$) *
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-xs text-slate-400 font-bold">R$</span>
                  <input
                    type="text"
                    required
                    value={price}
                    onChange={e => setPrice(e.target.value)}
                    placeholder="49,90"
                    className="w-full text-xs font-bold rounded-xl border border-white/10 bg-white/[0.04] p-2.5 pl-9 text-slate-100 placeholder-slate-500 focus:border-indigo-400 focus:bg-slate-900/80 focus:outline-none transition"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Título do Produto do Concorrente
                </label>
                <input
                  type="text"
                  value={productTitle}
                  onChange={e => setProductTitle(e.target.value)}
                  placeholder={`Ex: ${searchPiece} Reforçado`}
                  className="w-full text-xs font-medium rounded-xl border border-white/10 bg-white/[0.04] p-2.5 text-slate-100 placeholder-slate-500 focus:border-indigo-400 focus:bg-slate-900/80 focus:outline-none transition"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Modalidade de Frete
                </label>
                <select
                  value={shippingType}
                  onChange={e => setShippingType(e.target.value as 'gratis' | 'comprador')}
                  className="w-full text-xs font-medium rounded-xl border border-white/10 bg-slate-900/90 p-2.5 text-slate-100 focus:border-indigo-400 focus:outline-none transition"
                >
                  <option value="gratis" className="bg-slate-900 text-slate-100">Frete Grátis</option>
                  <option value="comprador" className="bg-slate-900 text-slate-100">Frete Pago pelo Comprador</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Vendas Estimadas
                </label>
                <input
                  type="number"
                  value={salesEstimate}
                  onChange={e => setSalesEstimate(e.target.value)}
                  placeholder="Ex: 250"
                  className="w-full text-xs font-medium rounded-xl border border-white/10 bg-white/[0.04] p-2.5 text-slate-100 placeholder-slate-500 focus:border-indigo-400 focus:bg-slate-900/80 focus:outline-none transition"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Link / URL Direta do Anúncio (Opcional)
              </label>
              <input
                type="url"
                value={customProductUrl}
                onChange={e => setCustomProductUrl(e.target.value)}
                placeholder="Ex: https://produto.mercadolivre.com.br/MLB-123456 ou https://shopee.com.br/..."
                className="w-full text-xs font-medium rounded-xl border border-white/10 bg-white/[0.04] p-2.5 text-slate-100 placeholder-slate-500 focus:border-indigo-400 focus:bg-slate-900/80 focus:outline-none transition"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                Se deixar em branco, geraremos o link de busca direta do produto no marketplace selecionado.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Anotações de Acabamento & Pontos Fracos do Concorrente
              </label>
              <input
                type="text"
                value={qualityNotes}
                onChange={e => setQualityNotes(e.target.value)}
                placeholder="Ex: Reclamações de fragilidade, linhas de camada visíveis, preenchimento fraco..."
                className="w-full text-xs font-medium rounded-xl border border-white/10 bg-white/[0.04] p-2.5 text-slate-100 placeholder-slate-500 focus:border-indigo-400 focus:bg-slate-900/80 focus:outline-none transition"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsAdding(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-400 hover:text-white rounded-xl transition"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 py-2 text-xs font-bold text-white bg-gradient-to-r from-indigo-500 to-purple-500 hover:from-indigo-400 hover:to-purple-400 rounded-xl shadow-lg shadow-indigo-500/25 transition"
              >
                Salvar Anúncio
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Platform Filter Tabs: Todos, Mercado Livre, Shopee, Amazon */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-1">
        <div className="flex items-center gap-2 overflow-x-auto">
          {/* Tab 1: Todos */}
          <button
            onClick={() => setSelectedFilter('Todos')}
            className={`px-4 py-2 rounded-2xl text-xs font-bold transition flex items-center gap-2 ${
              selectedFilter === 'Todos'
                ? 'bg-gradient-to-r from-indigo-500 to-purple-500 text-white shadow-lg shadow-indigo-500/20'
                : 'bg-white/5 text-slate-300 hover:bg-white/10 border border-white/10 backdrop-blur-md'
            }`}
          >
            <span>Todos os Marketplaces</span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
              selectedFilter === 'Todos' ? 'bg-white/20 text-white' : 'bg-white/10 text-slate-400'
            }`}>
              {allCompetitors.length}
            </span>
          </button>

          {/* Tab 2: Mercado Livre (10+ Melhores) */}
          <button
            onClick={() => setSelectedFilter('Mercado Livre')}
            className={`px-4 py-2 rounded-2xl text-xs font-bold transition flex items-center gap-2 ${
              selectedFilter === 'Mercado Livre'
                ? 'bg-yellow-500 text-slate-950 shadow-lg shadow-yellow-500/20 font-black'
                : 'bg-white/5 text-yellow-300 hover:bg-yellow-500/10 border border-yellow-500/20 backdrop-blur-md'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-yellow-400 inline-block" />
            <span>Mercado Livre</span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
              selectedFilter === 'Mercado Livre' ? 'bg-slate-950/20 text-slate-950' : 'bg-yellow-500/20 text-yellow-300'
            }`}>
              {countMercadoLivre} Melhores
            </span>
          </button>

          {/* Tab 3: Shopee (10+ Melhores) */}
          <button
            onClick={() => setSelectedFilter('Shopee')}
            className={`px-4 py-2 rounded-2xl text-xs font-bold transition flex items-center gap-2 ${
              selectedFilter === 'Shopee'
                ? 'bg-orange-500 text-white shadow-lg shadow-orange-500/20 font-black'
                : 'bg-white/5 text-orange-300 hover:bg-orange-500/10 border border-orange-500/20 backdrop-blur-md'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-orange-400 inline-block" />
            <span>Shopee</span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
              selectedFilter === 'Shopee' ? 'bg-white/20 text-white' : 'bg-orange-500/20 text-orange-300'
            }`}>
              {countShopee} Melhores
            </span>
          </button>

          {/* Tab 4: Amazon (10+ Melhores) */}
          <button
            onClick={() => setSelectedFilter('Amazon')}
            className={`px-4 py-2 rounded-2xl text-xs font-bold transition flex items-center gap-2 ${
              selectedFilter === 'Amazon'
                ? 'bg-amber-500 text-slate-950 shadow-lg shadow-amber-500/20 font-black'
                : 'bg-white/5 text-amber-300 hover:bg-amber-500/10 border border-amber-500/20 backdrop-blur-md'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-amber-400 inline-block" />
            <span>Amazon Brasil</span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
              selectedFilter === 'Amazon' ? 'bg-slate-950/20 text-slate-950' : 'bg-amber-500/20 text-amber-300'
            }`}>
              {countAmazon} Melhores
            </span>
          </button>

          {/* Tab 5: Outros Marketplaces (se houver) */}
          {countOutro > 0 && (
            <button
              onClick={() => setSelectedFilter('Outro')}
              className={`px-4 py-2 rounded-2xl text-xs font-bold transition flex items-center gap-2 ${
                selectedFilter === 'Outro'
                  ? 'bg-indigo-500 text-white shadow-lg shadow-indigo-500/20 font-black'
                  : 'bg-white/5 text-indigo-300 hover:bg-indigo-500/10 border border-indigo-500/20 backdrop-blur-md'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-indigo-400 inline-block" />
              <span>Magalu / Outras Lojas</span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                selectedFilter === 'Outro' ? 'bg-white/20 text-white' : 'bg-indigo-500/20 text-indigo-300'
              }`}>
                {countOutro} Melhores
              </span>
            </button>
          )}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-400 font-medium">
          <div>
            Exibindo <strong className="text-white">{filteredCompetitors.length} anúncios</strong> para <em className="text-yellow-400 font-semibold">"{searchPiece}"</em>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-indigo-300 bg-indigo-500/10 px-3 py-1 rounded-full border border-indigo-500/20">
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Clique em qualquer card para abrir o anúncio oficial</span>
          </div>
        </div>
      </div>

      {/* Competitors List Grid */}
      {filteredCompetitors.length === 0 ? (
        <div className="rounded-3xl bg-white/[0.03] border border-white/10 p-8 text-center space-y-4">
          <div className="text-base font-bold text-white">
            Nenhum anúncio real ou cadastrado encontrado para "{searchPiece}"{selectedFilter !== 'Todos' ? ` em ${selectedFilter}` : ''}
          </div>
          <p className="text-xs text-slate-400 max-w-xl mx-auto leading-relaxed">
            Para evitar métricas enganosas, esta tela não gera anúncios sintéticos nem transforma links de busca em anúncios verificados. Você pode abrir os links de busca manual nos marketplaces ou cadastrar concorrentes reais manualmente.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {activeSearchLinks.map(link => (
              <a
                key={link.platform}
                href={link.searchUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 border border-white/15 text-xs font-semibold transition"
              >
                <span>Busca manual: {link.platform}</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            ))}
            <button
              type="button"
              onClick={() => setIsAdding(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-200 border border-indigo-500/40 text-xs font-bold transition"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Cadastrar Concorrente Manual</span>
            </button>
          </div>
        </div>
      ) : (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filteredCompetitors.map((comp) => {
          const compChannelKey =
            comp.platform === 'Shopee'
              ? 'shopee'
              : comp.platform === 'Amazon'
              ? 'amazon'
              : mlChannelKey;
          const isCompChannelViable = results.channelViability?.[compChannelKey]?.viable ?? true;
          const yourChannelPrice = comp.platform === 'Mercado Livre'
            ? results.suggestedMercadoLivrePrice
            : comp.platform === 'Shopee'
            ? results.suggestedShopeePrice
            : comp.platform === 'Amazon'
            ? (results.suggestedAmazonPrice ?? 0)
            : results.suggestedMercadoLivrePrice;

          const diffR$ = yourChannelPrice - comp.priceR$;
          const diffPct = comp.priceR$ > 0 ? ((diffR$) / comp.priceR$) * 100 : 0;
          const isYouCheaper = isCompChannelViable && diffR$ < -0.5;
          const isYouMoreExpensive = isCompChannelViable && diffR$ > 0.5;

          // Estimated competitor payout after typical platform fees
          const estPlatformFee = comp.platform === 'Shopee'
            ? (comp.priceR$ * 0.20 + 4.00)
            : comp.platform === 'Mercado Livre'
            ? (comp.priceR$ * 0.14 + (comp.priceR$ < 79 ? 6.00 : 19.50))
            : (comp.priceR$ * 0.15 + 3.50); // Amazon
          
          const estCompetitorNetPayout = Math.max(0, comp.priceR$ - estPlatformFee);
          const estCompetitorProfit = estCompetitorNetPayout - results.rawProductionCost;

          // Platform style variants
          const isML = comp.platform === 'Mercado Livre';
          const isShopee = comp.platform === 'Shopee';
          const isAmazon = comp.platform === 'Amazon';

          return (
            <div
              key={comp.id}
              onClick={() => handleOpenAd(comp.productUrl)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleOpenAd(comp.productUrl);
                }
              }}
              title={`Clique para abrir este anúncio no ${comp.platform}`}
              className={`bg-white/[0.04] backdrop-blur-xl rounded-3xl p-5 border transition-all duration-200 flex flex-col justify-between space-y-4 shadow-xl cursor-pointer group hover:-translate-y-1.5 hover:shadow-2xl hover:bg-white/[0.07] relative select-none ${
                isML 
                  ? 'border-yellow-500/20 hover:border-yellow-400 hover:shadow-yellow-500/15' 
                  : isShopee 
                  ? 'border-orange-500/20 hover:border-orange-400 hover:shadow-orange-500/15' 
                  : 'border-amber-500/20 hover:border-amber-400 hover:shadow-amber-500/15'
              }`}
            >
              {/* Card Header & Badges */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {/* Ranking Badge if available */}
                    {comp.ranking && (
                      <span className="px-2 py-0.5 rounded-lg text-[10px] font-black bg-white/10 text-white border border-white/20">
                        #{comp.ranking}
                      </span>
                    )}

                    {/* Platform Badge */}
                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                      isShopee
                        ? 'bg-orange-500/20 text-orange-300 border-orange-500/40'
                        : isML
                        ? 'bg-yellow-500/20 text-yellow-300 border-yellow-500/40'
                        : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                    }`}>
                      {comp.platform}
                    </span>

                    {/* Verified Real Ad Badge */}
                    {comp.isRealAd && (
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-black bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 flex items-center gap-1 shadow-sm shadow-emerald-500/10">
                        <ShieldCheck className="w-3 h-3 text-emerald-400" />
                        <span>ANÚNCIO REAL</span>
                      </span>
                    )}

                    {/* Custom Highlights */}
                    {comp.badge && (
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider ${
                        isShopee 
                          ? 'bg-orange-500/30 text-orange-200' 
                          : isML 
                          ? 'bg-yellow-500/30 text-yellow-200' 
                          : 'bg-amber-500/30 text-amber-200'
                      }`}>
                        {comp.badge}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 text-slate-400">
                    {comp.productUrl && (
                      <span
                        title={`Abrir página do anúncio no ${comp.platform}`}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold transition ${
                          isML 
                            ? 'text-yellow-300 bg-yellow-500/15 group-hover:bg-yellow-400 group-hover:text-slate-950' 
                            : isShopee 
                            ? 'text-orange-300 bg-orange-500/15 group-hover:bg-orange-500 group-hover:text-white' 
                            : 'text-amber-300 bg-amber-500/15 group-hover:bg-amber-400 group-hover:text-slate-950'
                        }`}
                      >
                        <span className="hidden sm:inline">Ver no {comp.platform}</span>
                        <ExternalLink className="w-3 h-3 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                      </span>
                    )}
                    {comp.id.startsWith('custom-') && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDelete(comp.id);
                        }}
                        title="Excluir Concorrente Cadastrado"
                        className="p-1 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Product Thumbnail Image and Title */}
                <div className="flex items-start gap-3">
                  {comp.imageUrl && (
                    <img
                      src={comp.imageUrl}
                      alt={comp.productTitle}
                      className="w-16 h-16 object-contain rounded-xl bg-white/5 border border-white/10 p-1 shrink-0 group-hover:border-indigo-500/30 transition-colors"
                      referrerPolicy="no-referrer"
                    />
                  )}
                  <div className="flex-1 min-w-0">
                    <h4 className="font-bold text-white text-sm line-clamp-2 group-hover:text-indigo-200 transition-colors" title={comp.productTitle}>
                      {comp.productTitle}
                    </h4>
                    <p className="text-xs text-slate-400 mt-1 flex items-center justify-between">
                      <span>Loja: <strong className="text-slate-200">{comp.sellerName}</strong></span>
                      {comp.highlightText && (
                        <span className="text-[11px] text-indigo-300 font-semibold">{comp.highlightText}</span>
                      )}
                    </p>
                  </div>
                </div>
              </div>

              {/* Price Comparison Block */}
              <div className="bg-white/[0.03] rounded-2xl p-3.5 border border-white/10 backdrop-blur-md space-y-2 mt-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400">Preço do Anúncio:</span>
                  {editingCompId === comp.id ? (
                    <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
                      <span className="text-xs text-slate-400">R$</span>
                      <input
                        type="text"
                        className="w-20 px-2 py-0.5 text-xs font-black bg-slate-900 border border-indigo-500 rounded text-white"
                        value={editPriceVal}
                        onChange={e => setEditPriceVal(e.target.value)}
                        autoFocus
                        onKeyDown={e => {
                          if (e.key === 'Enter') handleSavePrice(comp.id, e);
                          if (e.key === 'Escape') setEditingCompId(null);
                        }}
                      />
                      <button
                        type="button"
                        onClick={e => handleSavePrice(comp.id, e)}
                        className="p-1 bg-emerald-500 text-white rounded hover:bg-emerald-600"
                        title="Confirmar preço exato"
                      >
                        <Check className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={e => { e.stopPropagation(); setEditingCompId(null); }}
                        className="p-1 bg-slate-700 text-slate-300 rounded hover:bg-slate-600"
                        title="Cancelar"
                      >
                        <RotateCcw className="w-3 h-3" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <span className="text-base font-black text-white">
                        {comp.priceFormatted || formatCurrency(comp.priceR$)}
                      </span>
                      <button
                        type="button"
                        onClick={e => handleStartEditPrice(comp, e)}
                        className="p-1 text-slate-400 hover:text-indigo-300 hover:bg-white/10 rounded transition"
                        title="Ajustar ou editar o preço do anúncio"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400">Seu Preço Sugerido ({comp.platform === 'Outro' ? 'Calculadora' : comp.platform}):</span>
                  {isCompChannelViable ? (
                    <span className="text-base font-black text-indigo-400">{formatCurrency(yourChannelPrice)}</span>
                  ) : (
                    <span className="text-xs font-black text-rose-400">Margem Inviável</span>
                  )}
                </div>

                {/* Comparative Badge */}
                <div className="pt-2 border-t border-white/10">
                  {!isCompChannelViable ? (
                    <div className="flex items-center gap-1.5 text-xs text-rose-300 bg-rose-500/20 border border-rose-500/30 px-2 py-1 rounded-xl font-bold">
                      <span>Ajuste a margem ou imposto: canal inviável no modelo atual.</span>
                    </div>
                  ) : isYouCheaper ? (
                    <div className="flex items-center gap-1.5 text-xs text-emerald-300 bg-emerald-500/20 border border-emerald-500/30 px-2 py-1 rounded-xl font-bold">
                      <TrendingDown className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>Você está {formatCurrency(Math.abs(diffR$))} ({Math.abs(diffPct).toFixed(0)}%) mais barato!</span>
                    </div>
                  ) : isYouMoreExpensive ? (
                    <div className="flex items-center gap-1.5 text-xs text-amber-300 bg-amber-500/20 border border-amber-500/30 px-2 py-1 rounded-xl font-bold">
                      <TrendingUp className="w-4 h-4 text-amber-400 shrink-0" />
                      <span>Você está {formatCurrency(diffR$)} ({diffPct.toFixed(0)}%) acima</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 text-xs text-blue-300 bg-blue-500/20 border border-blue-500/30 px-2 py-1 rounded-xl font-bold">
                      <CheckCircle className="w-4 h-4 text-blue-400 shrink-0" />
                      <span>Preço empatado exatamente na faixa!</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Competitor Health & Margins Estimate */}
              <div className="space-y-1.5 text-[11px]">
                <div className="flex justify-between text-slate-400">
                  <span>Frete & Envio:</span>
                  <span className="font-semibold text-slate-200">
                    {comp.shippingType === 'gratis'
                      ? (isML ? 'Frete Grátis (≥ R$ 79 / ML)' : isAmazon ? 'Frete Grátis (Prime)' : 'Frete Grátis')
                      : 'Pago pelo Comprador'}
                  </span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>Avaliação / Vendas:</span>
                  <span className="font-semibold text-slate-200 flex items-center gap-1">
                    {comp.rating !== undefined ? (
                      <>
                        <Star className="w-3 h-3 text-amber-400 fill-amber-400" />
                        <span>{comp.rating.toFixed(1)}</span>
                      </>
                    ) : (
                      <span className="text-slate-400">Avaliação indisponível</span>
                    )}
                    <span className="text-slate-500">•</span>
                    <span>
                      {comp.salesCountEstimate !== undefined && comp.salesCountEstimate > 0
                        ? `${comp.salesCountEstimate} vendas`
                        : 'Vendas indisponíveis'}
                    </span>
                  </span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>Lucro Est. (Estimativa):</span>
                  <span className={`font-bold ${estCompetitorProfit > 15 ? 'text-emerald-400' : 'text-slate-300'}`}>
                    {formatCurrency(estCompetitorProfit)} / peça
                  </span>
                </div>
              </div>

              {/* Quality & Weaknesses notes */}
              {comp.materialsAndQualityNotes && (
                <div className="p-3 bg-white/[0.03] rounded-2xl text-[11px] text-slate-300 border border-white/10 backdrop-blur-md">
                  <span className="font-bold text-indigo-300 block mb-0.5">Observações do Anúncio:</span>
                  <p className="line-clamp-2 text-slate-400 leading-relaxed">{comp.materialsAndQualityNotes}</p>
                </div>
              )}

              {/* Action button to open ad directly */}
              {comp.productUrl && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleOpenAd(comp.productUrl);
                  }}
                  className={`w-full py-2.5 px-3.5 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition duration-200 shadow-md ${
                    isML
                      ? 'bg-yellow-400 text-slate-950 hover:bg-yellow-300 group-hover:shadow-yellow-400/25 group-hover:scale-[1.01]'
                      : isShopee
                      ? 'bg-orange-500 text-white hover:bg-orange-400 group-hover:shadow-orange-500/25 group-hover:scale-[1.01]'
                      : 'bg-amber-400 text-slate-950 hover:bg-amber-300 group-hover:shadow-amber-400/25 group-hover:scale-[1.01]'
                  }`}
                >
                  <span>Acessar Anúncio no {comp.platform}</span>
                  <ExternalLink className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </button>
              )}
            </div>
          );
        })}
      </div>
      )}

      {/* Strategic Differentiation Playbook for 3D Printing */}
      <div className="bg-slate-900/60 backdrop-blur-2xl text-slate-100 rounded-3xl p-6 border border-white/10 shadow-2xl space-y-4">
        <div className="flex items-center gap-2 text-indigo-400">
          <Sparkles className="w-5 h-5" />
          <h3 className="font-extrabold text-base text-white">
            Playbook do Maker: Como Superar Concorrentes no Mercado Livre, Shopee e Amazon
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2">
          <div className="bg-white/[0.03] p-4 rounded-2xl border border-white/10 backdrop-blur-md">
            <div className="w-8 h-8 rounded-xl bg-yellow-500/20 text-yellow-300 border border-yellow-500/30 flex items-center justify-center font-bold mb-2">
              ML
            </div>
            <h4 className="font-bold text-sm text-white mb-1">Mercado Livre Full</h4>
            <p className="text-xs text-slate-400 leading-relaxed">
              Anúncios com entrega FULL ganham 70% da Buy Box. Venda kits com 2 peças ou acrescente acessórios para superar o piso de R$ 79 com frete grátis mantendo margem alta.
            </p>
          </div>

          <div className="bg-white/[0.03] p-4 rounded-2xl border border-white/10 backdrop-blur-md">
            <div className="w-8 h-8 rounded-xl bg-orange-500/20 text-orange-300 border border-orange-500/30 flex items-center justify-center font-bold mb-2">
              SH
            </div>
            <h4 className="font-bold text-sm text-white mb-1">Shopee: Variações & Cupons</h4>
            <p className="text-xs text-slate-400 leading-relaxed">
              Ofereça 8+ opções de cores no anúncio (Preto Fosco, Silk Ouro, Mármore, Neon). Clientes da Shopee compram por impulso quando encontram a cor exata do setup.
            </p>
          </div>

          <div className="bg-white/[0.03] p-4 rounded-2xl border border-white/10 backdrop-blur-md">
            <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-300 border border-amber-500/30 flex items-center justify-center font-bold mb-2">
              AMZ
            </div>
            <h4 className="font-bold text-sm text-white mb-1">Amazon: Alto Ticket & Prime</h4>
            <p className="text-xs text-slate-400 leading-relaxed">
              O comprador da Amazon tem maior poder aquisitivo e valoriza acabamento perfeito. Capriche no PETG/PLA+ reforçado, caixa de envio bonita e garantia de 1 ano.
            </p>
          </div>

          <div className="bg-white/[0.03] p-4 rounded-2xl border border-white/10 backdrop-blur-md">
            <div className="w-8 h-8 rounded-xl bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 flex items-center justify-center font-bold mb-2">
              3D
            </div>
            <h4 className="font-bold text-sm text-white mb-1">Fotos Reais em Setup</h4>
            <p className="text-xs text-slate-400 leading-relaxed">
              90% dos concorrentes usam print cinza do fatiador 3D. Fotografe sua peça em mesa real com luz natural ou RGB. Gera confiança imediata e dobra suas vendas.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
