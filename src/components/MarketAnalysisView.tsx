import { apiFetch } from '../lib/apiFetch';
import React, { useState, useEffect, useRef } from 'react';
import {
  ProjectInput,
  CostBreakdownResult,
  MarketAnalysisResponse,
  MarketOpportunityListing,
} from '../types';
import { MarketOpportunityDeepReportView } from './MarketOpportunityDeepReportView';
import {
  Search,
  Sparkles,
  TrendingUp,
  CheckCircle2,
  ExternalLink,
  Layers,
  DollarSign,
  Flame,
  ShieldCheck,
  Award,
  RotateCcw,
  Zap,
  Check,
  MapPin,
} from 'lucide-react';

interface MarketAnalysisViewProps {
  project: ProjectInput;
  setProject: React.Dispatch<React.SetStateAction<ProjectInput>>;
  results: CostBreakdownResult;
  onGoToCalculator: () => void;
  onShowToast: (message: string) => void;
}

export const MarketAnalysisView: React.FC<MarketAnalysisViewProps> = ({
  project,
  setProject,
  results,
  onGoToCalculator,
  onShowToast,
}) => {
  const [searchTerm, setSearchTerm] = useState(project.pieceName || '');
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<MarketAnalysisResponse | null>(null);
  const [filterMode, setFilterMode] = useState<'opportunities_only' | 'all'>('opportunities_only');
  const [sortBy, setSortBy] = useState<'score' | 'sales' | 'margin' | 'price'>('score');
  const abortControllerRef = useRef<AbortController | null>(null);

  // Suggested search queries popular in 3D printing
  const popularPresets = [
    { label: 'Suporte Alexa Echo Dot', query: 'Suporte Alexa Echo Dot' },
    { label: 'Suporte Headset Gamer', query: 'Suporte Headset Gamer' },
    { label: 'Vaso Espiral Torcido', query: 'Vaso Espiral Torcido' },
    { label: 'Dragão Articulado', query: 'Dragão Articulado' },
    { label: 'Cortador de Biscoito', query: 'Cortador de Biscoito' },
  ];

  const fetchAnalysis = async (queryToSearch: string) => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    const q = queryToSearch.trim() || project.pieceName.trim() || 'Peça em Impressão 3D';
    setLoading(true);
    try {
      const baseCost = results.totalUnitCost > 0 ? results.totalUnitCost : 15.0;
      const res = await apiFetch(`/api/market-analysis/search?pieceName=${encodeURIComponent(q)}&baseCost=${baseCost}`, {
        signal: controller.signal,
      });
      if (!res.ok) throw new Error('Falha ao consultar análise de mercado');
      const json: MarketAnalysisResponse = await res.json();
      setData(json);
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        return;
      }
      console.error(err);
      onShowToast('Erro ao carregar análise de mercado. Verifique a conexão.');
    } finally {
      if (abortControllerRef.current === controller) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    // Initial fetch using current project pieceName or default
    const initialQuery = project.pieceName.trim() || 'Suporte Alexa Echo Dot';
    fetchAnalysis(initialQuery);

    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchTerm.trim()) {
      fetchAnalysis(searchTerm);
    }
  };

  const displayedListings = React.useMemo(() => {
    if (!data) return [];
    let list = filterMode === 'opportunities_only' ? [...data.opportunities] : [...data.opportunities, ...data.otherListings];

    if (sortBy === 'score') {
      list.sort((a, b) => (b.opportunityScore ?? -1) - (a.opportunityScore ?? -1));
    } else if (sortBy === 'sales') {
      list.sort((a, b) => (b.soldCount ?? -1) - (a.soldCount ?? -1));
    } else if (sortBy === 'margin') {
      list.sort((a, b) => (b.estimatedMarginPercent ?? -999) - (a.estimatedMarginPercent ?? -999));
    } else if (sortBy === 'price') {
      list.sort((a, b) => a.price - b.price);
    }

    return list;
  }, [data, filterMode, sortBy]);

  return (
    <div className="space-y-8 animate-in fade-in duration-300 pb-12">
      {/* Header Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-950/80 via-slate-900 to-slate-900 border border-indigo-500/30 p-6 sm:p-8 shadow-2xl">
        <div className="absolute -right-16 -top-16 w-80 h-80 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute right-1/4 -bottom-20 w-60 h-60 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 max-w-4xl space-y-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 text-xs font-bold uppercase tracking-wider">
              <TrendingUp className="w-3.5 h-3.5 text-indigo-400" />
              Inteligência de Mercado 3D
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-xs font-bold">
              <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
              Mercado Livre & MakerWorld
            </span>
          </div>

          <h1 className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight">
            Análise de Mercado & <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 via-teal-300 to-indigo-400">Oportunidades de Venda</span>
          </h1>

          <p className="text-sm sm:text-base text-slate-300 max-w-3xl leading-relaxed">
            Consulte <strong>anúncios reais coletados via API do Mercado Livre</strong> e compare com seu custo unitário da Calculadora.
            Diferenciamos claramente <strong>dados reais</strong>, <strong>estimativas baseadas no seu custo</strong> e <strong>métricas indisponíveis</strong> (sem fabricar anúncios, avaliações ou STLs testados).
          </p>

          {/* Search Form */}
          <form onSubmit={handleSearchSubmit} className="pt-2">
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search className="absolute left-4 top-3.5 w-5 h-5 text-slate-400" />
                <input
                  id="market-analysis-search-input"
                  type="text"
                  value={searchTerm}
                  onChange={e => setSearchTerm(e.target.value)}
                  placeholder="Nome da peça para analisar (ex: Suporte Alexa, Vaso Espiral, Organizador)..."
                  className="w-full pl-12 pr-4 py-3 text-sm font-semibold rounded-2xl bg-white/[0.07] hover:bg-white/[0.1] focus:bg-slate-900 border border-white/15 focus:border-indigo-400 text-white placeholder-slate-400 focus:outline-none transition shadow-inner"
                />
              </div>
              <button
                id="btn-execute-market-search"
                type="submit"
                disabled={loading}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-500 hover:to-indigo-400 text-white font-bold text-sm shadow-lg shadow-indigo-600/30 active:scale-95 transition cursor-pointer disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <RotateCcw className="w-4 h-4 animate-spin" />
                    <span>Analisando Mercado...</span>
                  </>
                ) : (
                  <>
                    <Search className="w-4 h-4" />
                    <span>Analisar Oportunidade</span>
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Quick presets tags */}
          <div className="flex items-center gap-2 flex-wrap pt-1">
            <span className="text-xs font-semibold text-slate-400">Exemplos rápidos:</span>
            {popularPresets.map(preset => (
              <button
                key={preset.query}
                type="button"
                onClick={() => {
                  setSearchTerm(preset.query);
                  fetchAnalysis(preset.query);
                }}
                className="px-2.5 py-1 rounded-xl bg-white/[0.05] hover:bg-indigo-500/20 border border-white/10 hover:border-indigo-500/30 text-xs text-slate-300 hover:text-indigo-200 transition cursor-pointer"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Strategic Opportunity Criteria Card */}
      <div className="rounded-2xl bg-slate-900/90 border border-emerald-500/30 p-4 sm:p-5 shadow-lg backdrop-blur-md">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0 border border-emerald-500/30">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-bold text-white">Transparência & Origem dos Dados</h3>
                {data?.dataAvailability?.mercadolivreListings === 'real' ? (
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-emerald-400" />
                    Dado Real: {data.stats.totalAnalyzed} anúncio(s) ML
                  </span>
                ) : (
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40">
                    Dados ML Indisponíveis no Momento
                  </span>
                )}
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/40">
                  Lucro/Margem: Estimativa
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                {data?.dataAvailability?.mercadolivreReason
                  ? data.dataAvailability.mercadolivreReason
                  : 'Anúncios e preços exibidos vêm da coleta real do Mercado Livre. Campos não fornecidos pela API pública (idade do anúncio, vendas mensais do item, STLs do MakerWorld) são marcados como Indisponíveis.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="text-right">
              <span className="text-[11px] text-slate-400 block font-medium">Seu custo na Calculadora:</span>
              <span className="text-sm font-extrabold text-indigo-300">
                R$ {results.totalUnitCost > 0 ? results.totalUnitCost.toFixed(2).replace('.', ',') : '15,00'} / peça
              </span>
            </div>
            <button
              type="button"
              onClick={onGoToCalculator}
              className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-slate-200 transition cursor-pointer"
              title="Ajustar parâmetros de custo na Calculadora"
            >
              Editar Custos
            </button>
          </div>
        </div>
      </div>

      {/* KPI Stats Grid */}
      {data && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="p-4 sm:p-5 rounded-2xl bg-slate-900/80 border border-white/10 shadow-sm">
            <div className="flex items-center justify-between text-slate-400 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider">Oportunidades Reais</span>
              <Award className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="text-2xl sm:text-3xl font-extrabold text-emerald-400">
              {data.stats.totalAnalyzed > 0 ? data.stats.opportunitiesCount : '—'}
            </div>
            <p className="text-[11px] text-slate-400 mt-1">
              {data.stats.totalAnalyzed > 0
                ? `de ${data.stats.totalAnalyzed} anúncio(s) real(is) coletado(s)`
                : 'Indisponível (0 anúncios reais retornados)'}
            </p>
          </div>

          <div className="p-4 sm:p-5 rounded-2xl bg-slate-900/80 border border-white/10 shadow-sm">
            <div className="flex items-center justify-between text-slate-400 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider">Preço Médio ML (Real)</span>
              <DollarSign className="w-4 h-4 text-indigo-400" />
            </div>
            <div className="text-2xl sm:text-3xl font-extrabold text-white">
              {data.stats.averagePrice !== null
                ? `R$ ${data.stats.averagePrice.toFixed(2).replace('.', ',')}`
                : 'Indisponível'}
            </div>
            <p className="text-[11px] text-slate-400 mt-1">
              {data.stats.minPrice !== null && data.stats.maxPrice !== null
                ? `Faixa real: R$ ${data.stats.minPrice.toFixed(2).replace('.', ',')} a R$ ${data.stats.maxPrice.toFixed(2).replace('.', ',')}`
                : 'Sem preços reais coletados'}
            </p>
          </div>

          <div className="p-4 sm:p-5 rounded-2xl bg-slate-900/80 border border-white/10 shadow-sm">
            <div className="flex items-center justify-between text-slate-400 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider">Vendas / Mês</span>
              <Flame className="w-4 h-4 text-amber-400" />
            </div>
            <div className="text-2xl sm:text-3xl font-extrabold text-amber-400">
              {data.stats.topMonthlySales !== null ? `${data.stats.topMonthlySales} un/mês` : 'Indisponível'}
            </div>
            <p className="text-[11px] text-slate-400 mt-1">
              {data.stats.topMonthlySales !== null
                ? 'Velocidade mensal informada pela fonte'
                : 'API pública não fornece vendas mensais por anúncio'}
            </p>
          </div>

          <div className="p-4 sm:p-5 rounded-2xl bg-slate-900/80 border border-white/10 shadow-sm">
            <div className="flex items-center justify-between text-slate-400 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider">STLs MakerWorld</span>
              <Layers className="w-4 h-4 text-cyan-400" />
            </div>
            <div className="text-2xl sm:text-3xl font-extrabold text-cyan-400">
              Busca Manual
            </div>
            <p className="text-[11px] text-slate-400 mt-1">
              Sem catálogo STL automatizado — pesquise direto no MakerWorld
            </p>
          </div>
        </div>
      )}

      {/* Deep Market Intelligence Diagnosis (Joom Pulse Qualitative Analysis) */}
      {data?.deepAnalysis && (
        <MarketOpportunityDeepReportView report={data.deepAnalysis} />
      )}

      {/* Strategic Sales Recommendation Banner */}
      {data?.strategy && (
        <div className="rounded-3xl bg-gradient-to-r from-slate-900 via-indigo-950/50 to-slate-900 border border-indigo-500/30 p-6 sm:p-7 shadow-xl space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-indigo-500/20 text-indigo-400 flex items-center justify-center shrink-0 border border-indigo-500/30">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-bold text-white">{data.strategy.title}</h2>
                <p className="text-xs text-slate-400">{data.strategy.summary}</p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="bg-white/[0.05] border border-white/10 px-3.5 py-2 rounded-2xl text-right">
                <span className="text-[10px] uppercase font-bold text-slate-400 block">Preço Alvo (Estimativa)</span>
                <span className="text-lg font-extrabold text-emerald-400">
                  {data.strategy.targetPriceR$ !== null
                    ? `R$ ${data.strategy.targetPriceR$.toFixed(2).replace('.', ',')}`
                    : 'Indisponível'}
                </span>
              </div>
              <div className="bg-white/[0.05] border border-white/10 px-3.5 py-2 rounded-2xl text-right">
                <span className="text-[10px] uppercase font-bold text-slate-400 block">Margem Est.</span>
                <span className="text-lg font-extrabold text-indigo-300">
                  {data.strategy.targetNetMarginPercent !== null
                    ? `~${data.strategy.targetNetMarginPercent}%`
                    : 'Indisponível'}
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Differentiation Tips */}
            <div className="space-y-2.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
                <Zap className="w-3.5 h-3.5 text-amber-400" />
                Sugestões Práticas de Posicionamento:
              </h4>
              <ul className="space-y-2">
                {(data.strategy.differentiationTips || []).map((tip, idx) => (
                  <li key={idx} className="flex items-start gap-2.5 text-xs text-slate-300 leading-relaxed">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Colors & Projections */}
            <div className="space-y-3 bg-white/[0.03] border border-white/10 rounded-2xl p-4">
              <div>
                <h4 className="text-xs font-bold text-slate-300 mb-1.5">Variações de Cor Sugeridas:</h4>
                <div className="flex flex-wrap gap-1.5">
                  {(data.strategy.recommendedBundleOrColors || []).map((color, idx) => (
                    <span key={idx} className="px-2.5 py-1 rounded-xl bg-white/[0.06] border border-white/10 text-[11px] font-medium text-slate-300">
                      {color}
                    </span>
                  ))}
                </div>
              </div>

              <div className="pt-2 border-t border-white/10 flex items-center justify-between text-xs gap-2">
                <div>
                  <span className="text-slate-400 block text-[11px]">Projeção de Faturamento:</span>
                  <strong className="text-white font-bold">
                    {data.strategy.estimatedMonthlyRevenueR$ !== null
                      ? `R$ ${data.strategy.estimatedMonthlyRevenueR$.toFixed(2).replace('.', ',')} / mês`
                      : 'Indisponível'}
                  </strong>
                </div>
                <div className="text-right">
                  <span className="text-slate-400 block text-[11px]">Lucro Líquido Estimado:</span>
                  <strong className="text-emerald-400 font-bold">
                    {data.strategy.estimatedMonthlyProfitR$ !== null
                      ? `R$ ${data.strategy.estimatedMonthlyProfitR$.toFixed(2).replace('.', ',')} / mês`
                      : 'Indisponível'}
                  </strong>
                </div>
              </div>
              {data.strategy.unavailableReason && (
                <p className="text-[11px] text-amber-300/90 leading-relaxed">
                  {data.strategy.unavailableReason}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MakerWorld Manual Search Section (no fabricated STLs) */}
      {data && (
        <div className="rounded-2xl bg-slate-900/80 border border-cyan-500/25 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-cyan-500/20 text-cyan-400 flex items-center justify-center shrink-0 border border-cyan-500/30">
              <Layers className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2 flex-wrap">
                <span>Busca Manual de STLs no MakerWorld</span>
                <span className="px-2 py-0.5 rounded-full bg-white/10 text-slate-300 text-[10px] font-semibold border border-white/10">
                  Sem integração automatizada de STLs
                </span>
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Não listamos modelos fictícios nem métricas fabricadas de downloads. Pesquise diretamente no MakerWorld, fatie o STL real e informe o peso/tempo exatos na Calculadora.
              </p>
            </div>
          </div>

          <a
            href={data.makerworldSearchUrl || `https://makerworld.com/en/search/models?keyword=${encodeURIComponent(data.query)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-xs font-bold text-cyan-300 hover:text-cyan-200 transition shrink-0 cursor-pointer"
          >
            <span>Pesquisar "{data.query}" no MakerWorld</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      )}

      {/* Filter and Sorting Header for Marketplace Listings */}
      <div className="space-y-4 pt-4 border-t border-white/10">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              Anúncios do Mercado Livre Analisados
              <span className="px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 text-[11px] font-semibold border border-indigo-500/30">
                {displayedListings.length} anúncios
              </span>
            </h2>
            <p className="text-xs text-slate-400">
              Analisando concorrência, reputação do vendedor, dias no ar e vendas validadas
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Filter Mode Toggle */}
            <div className="flex items-center bg-white/[0.04] p-1 rounded-xl border border-white/10">
              <button
                type="button"
                onClick={() => setFilterMode('opportunities_only')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  filterMode === 'opportunities_only'
                    ? 'bg-emerald-500 text-slate-950 shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Apenas Boas Oportunidades ({data?.opportunities.length || 0})
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  filterMode === 'all'
                    ? 'bg-white/20 text-white shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Ver Todos ({data ? data.opportunities.length + data.otherListings.length : 0})
              </button>
            </div>

            {/* Sort Dropdown */}
            <select
              value={sortBy}
              onChange={e => setSortBy(e.target.value as any)}
              className="px-3 py-1.5 rounded-xl bg-white/[0.06] border border-white/10 text-xs font-semibold text-slate-200 focus:outline-none focus:border-indigo-400 cursor-pointer"
            >
              <option value="score" className="bg-slate-900">Ordenar por: Score de Oportunidade</option>
              <option value="sales" className="bg-slate-900">Ordenar por: Mais Vendidos</option>
              <option value="margin" className="bg-slate-900">Ordenar por: Maior Margem de Lucro</option>
              <option value="price" className="bg-slate-900">Ordenar por: Menor Preço</option>
            </select>
          </div>
        </div>

        {/* Listings Grid */}
        {displayedListings.length === 0 ? (
          <div className="rounded-2xl bg-slate-900/70 border border-white/10 p-8 text-center space-y-3">
            <p className="text-sm font-bold text-white">
              Nenhum anúncio real encontrado para exibição neste filtro.
            </p>
            <p className="text-xs text-slate-400 max-w-xl mx-auto">
              {data?.dataAvailability?.mercadolivreReason ||
                'Não fabricamos anúncios de exemplo quando a API do Mercado Livre não retorna itens. Tente alternar para "Ver Todos", ajustar o termo de busca ou verificar a conexão da conta ML.'}
            </p>
          </div>
        ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {displayedListings.map(item => (
            <div
              key={item.id}
              className={`rounded-2xl p-5 border transition-all shadow-lg flex flex-col justify-between group ${
                item.isGoodOpportunity
                  ? 'bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950/20 border-emerald-500/40 hover:border-emerald-400 shadow-emerald-950/20'
                  : 'bg-slate-900/60 border-white/10 hover:border-white/20 opacity-90'
              }`}
            >
              <div className="space-y-4">
                {/* Header Badge */}
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 flex-wrap">
                    {item.isGoodOpportunity ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[11px] font-extrabold tracking-wide">
                        <Award className="w-3.5 h-3.5 text-emerald-400" />
                        BOA OPORTUNIDADE{item.opportunityScore !== null ? ` • ${item.opportunityScore}/100` : ''}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-800 text-slate-400 border border-white/10 text-[11px] font-semibold">
                        Alta Concorrência ou Dados Parciais
                      </span>
                    )}

                    {item.isRealListing && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 text-[10px] font-black uppercase tracking-wider">
                        <ShieldCheck className="w-3 h-3 text-cyan-400" />
                        DADO REAL ML
                      </span>
                    )}
                  </div>

                  <span className="text-xs font-semibold text-yellow-400/90 flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-yellow-400" />
                    Mercado Livre
                  </span>
                </div>

                {/* Title & Seller */}
                <div>
                  <a
                    href={item.permalink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group-hover:text-yellow-300 transition-colors"
                    title="Clique para ir direto ao anúncio oficial no Mercado Livre"
                  >
                    <h3 className="text-sm sm:text-base font-bold text-white leading-snug flex items-start justify-between gap-2">
                      <span>{item.title}</span>
                      <ExternalLink className="w-4 h-4 text-slate-400 group-hover:text-yellow-300 shrink-0 mt-0.5 transition-colors" />
                    </h3>
                  </a>

                  <div className="flex items-center gap-2 mt-2 flex-wrap">
                    <span className="text-xs text-slate-200 font-semibold bg-white/5 px-2.5 py-1 rounded-lg border border-white/10">
                      Vendedor: <strong className="text-white font-bold">{item.sellerNickname}</strong>
                    </span>
                    <span className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${
                      item.sellerReputation === 'sem_medalha'
                        ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                        : item.sellerReputation === 'verde'
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                        : item.sellerReputation === 'mercado_lider'
                        ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                        : 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                    }`}>
                      {item.sellerReputationBadge}
                    </span>

                    {item.sellerLocation && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                        <MapPin className="w-3 h-3 text-slate-500" />
                        {item.sellerLocation}
                      </span>
                    )}
                  </div>
                </div>

                {/* Metrics Matrix */}
                <div className="grid grid-cols-3 gap-2 bg-white/[0.03] border border-white/10 rounded-xl p-3 text-center">
                  <div>
                    <span className="text-[10px] text-slate-400 block font-medium">Preço Real ML:</span>
                    <span className="text-sm font-extrabold text-white">
                      {item.priceFormatted}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block font-medium">Idade do Anúncio:</span>
                    <span className="text-sm font-extrabold text-slate-300">
                      {item.listingAgeDays !== null ? `${item.listingAgeDays} dias` : 'Indisponível'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block font-medium">Vendas da Conta:</span>
                    <span className="text-sm font-extrabold text-emerald-400">
                      {item.soldCount !== null ? `${item.soldCount} vendas` : 'Indisponível'}
                    </span>
                  </div>
                </div>

                {/* Profit Simulation based on user's cost */}
                {item.estimatedNetProfit !== undefined && (
                  <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/20 p-3 flex items-center justify-between">
                    <div>
                      <span className="text-[11px] text-emerald-300 font-medium block">
                        Lucro Líquido Estimado (Simulação ML Clássico):
                      </span>
                      <span className="text-xs text-slate-300">
                        Custo R$ {item.estimatedProductionCost?.toFixed(2)} vs Preço {item.priceFormatted}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className={`text-base font-black block ${item.estimatedNetProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {item.estimatedNetProfit >= 0 ? '+' : ''} R$ {item.estimatedNetProfit.toFixed(2).replace('.', ',')}
                      </span>
                      <span className="text-[10px] font-bold text-emerald-300">
                        ~{item.estimatedMarginPercent}% margem (estimativa)
                      </span>
                    </div>
                  </div>
                )}

                {/* Reasons / Strategic highlights */}
                {item.opportunityReasons && item.opportunityReasons.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                      Detalhes da Coleta:
                    </span>
                    <div className="space-y-1">
                      {(item.opportunityReasons || []).map((reason, idx) => (
                        <div key={idx} className="flex items-start gap-2 text-xs text-slate-300">
                          <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                          <span>{reason}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="pt-4 mt-4 border-t border-white/10 flex items-center gap-2.5">
                <a
                  href={item.permalink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-yellow-500 hover:bg-yellow-400 text-slate-950 font-black text-xs transition shadow-lg shadow-yellow-500/20 cursor-pointer"
                >
                  <span>Ir para o Anúncio no Mercado Livre</span>
                  <ExternalLink className="w-4 h-4" />
                </a>

                {item.suggestedSalePrice !== undefined && (
                  <button
                    type="button"
                    onClick={() => {
                      onShowToast(`Referência estimada de R$ ${item.suggestedSalePrice?.toFixed(2).replace('.', ',')} anotada!`);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-500/40 text-xs font-bold text-indigo-300 hover:text-indigo-200 transition cursor-pointer shrink-0"
                    title="Referência estimada (-5% sobre preço observado)"
                  >
                    <span>Ref. Est.: R$ {item.suggestedSalePrice.toFixed(2).replace('.', ',')}</span>
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
        )}
      </div>
    </div>
  );
};
