import {
  MarketOpportunityListing,
  MakerWorldModelItem,
  MarketOpportunityStrategy,
  MarketAnalysisResponse,
  MarketOpportunityDeepReport,
  MarketDataAvailability,
} from '../src/types.js';
import { MercadoLivreService } from './mercadolivre.js';
import {
  generateDeepMarketAnalysis,
  RawCompetitorItemForPrompt,
} from './marketOpportunityIntelligence.js';

interface QualitativeTipPreset {
  keywords: string[];
  category: string;
  salesTips: string[];
}

// Qualitative 3D printing production tips only (never used to fabricate prices, ads, sales, or STLs)
const QUALITATIVE_TIPS: QualitativeTipPreset[] = [
  {
    keywords: ['alexa', 'echo', 'echo dot', 'suporte alexa'],
    category: 'Suportes e Setup Tech',
    salesTips: [
      'Destaque compatibilidade exata (ex: Echo Dot 4ª/5ª geração) no título e ficha técnica.',
      'Fotografe a peça real com o dispositivo encaixado para demonstrar que o som não é abafado.',
      'Ofereça variações de cores foscas ou Silk com boa organização de cabos.',
    ],
  },
  {
    keywords: ['headset', 'fone', 'suporte headset', 'headphone', 'gamer'],
    category: 'Acessórios Setup Gamer',
    salesTips: [
      'Inclua fixação (fita dupla-face 3M ou parafusos) e detalhe peso suportado na descrição.',
      'Considere kits com 2 unidades (fone + controle) para elevar o ticket médio.',
      'Mostre fotos reais em mesa gamer destacando acabamento de camada.',
    ],
  },
  {
    keywords: ['vaso', 'cachepot', 'cachepo', 'decorativo', 'floreira', 'planta'],
    category: 'Decoração e Casa',
    salesTips: [
      'Avalie impressão em Modo Vaso (Vase Mode) quando aplicável para reduzir tempo e material.',
      'Kits com múltiplos tamanhos (P, M, G) ajudam a compor ticket acima de R$ 79,00.',
      'Fotografe com planta real e iluminação natural para melhorar conversão.',
    ],
  },
  {
    keywords: ['dragao', 'dragon', 'articulado', 'flexivel', 'brinquedo', 'fidget'],
    category: 'Articulados e Colecionáveis',
    salesTips: [
      'Filamentos Dual Color / Silk costumam agregar percepção de valor em peças articuladas.',
      'Vídeos curtos demonstrando articulação aumentam a confiança do comprador.',
      'Informe dimensões reais (cm) e recomendações de faixa etária na descrição.',
    ],
  },
  {
    keywords: ['cortador', 'biscoito', 'pasta americana', 'confeitaria', 'molde'],
    category: 'Confeitaria e Eventos',
    salesTips: [
      'Monte kits temáticos com 4 a 6 unidades para melhorar a relação frete/preço.',
      'Informe medidas exatas de corte e orientações de higienização (não lavar em água quente).',
    ],
  },
];

function findQualitativePreset(query: string): QualitativeTipPreset | null {
  const clean = query.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  for (const p of QUALITATIVE_TIPS) {
    if (p.keywords.some(k => clean.includes(k))) {
      return p;
    }
  }
  return null;
}

/**
 * Computes transparent estimated profit for a real listing price using user's production cost
 * and Mercado Livre Clássico fee rules (14% + R$ 6,00 if < R$ 79,00, or + R$ 19,50 shipping if >= R$ 79,00).
 */
function computeEstimatedMlProfit(price: number, baseUnitCost: number): {
  estimatedNetProfit: number;
  estimatedMarginPercent: number;
  suggestedSalePrice: number;
} {
  const mlCommissionPercent = 14; // Clássico
  const fixedOrShippingFee = price < 79 ? 6.0 : 19.5;
  const mlFee = price * (mlCommissionPercent / 100) + fixedOrShippingFee;
  const netRevenue = price - mlFee;
  const estimatedNetProfit = Number((netRevenue - baseUnitCost).toFixed(2));
  const estimatedMarginPercent = price > 0 ? Math.round((estimatedNetProfit / price) * 100) : 0;
  const suggestedSalePrice = Number(Math.max(19.9, Math.round(price * 0.95 * 10) / 10 - 0.1).toFixed(2));

  return {
    estimatedNetProfit,
    estimatedMarginPercent,
    suggestedSalePrice,
  };
}

/**
 * Generates actionable strategy strictly from real observed listings (never fabricating sales/revenue).
 */
function buildOpportunityStrategy(
  pieceName: string,
  baseUnitCost: number,
  realListings: MarketOpportunityListing[],
  opportunities: MarketOpportunityListing[],
  preset: QualitativeTipPreset | null
): MarketOpportunityStrategy {
  const cleanPiece = pieceName.trim() || 'Peça em Impressão 3D';
  const referenceListing = opportunities[0] || realListings[0] || null;

  const tips = preset
    ? [...preset.salesTips]
    : [
        'Use a Calculadora de Custos para validar sua margem líquida real antes de publicar o anúncio.',
        'Em anúncios a partir de R$ 79,00 no Mercado Livre, considere o custo de frete obrigatório (R$ 19,50 base) na precificação.',
        'Publique fotos reais da peça impressa mostrando acabamento e medidas exatas.',
      ];

  if (!referenceListing) {
    return {
      title: `Orientações Gerais: ${cleanPiece}`,
      summary:
        'Nenhum anúncio real do Mercado Livre foi retornado para este termo no momento. Preço alvo, margem e projeções mensais estão indisponíveis até haver coleta real.',
      targetPriceR$: null,
      targetNetMarginPercent: null,
      differentiationTips: tips,
      recommendedBundleOrColors: [
        'Preto Fosco',
        'Branco / Off-White',
        'Cinza Grafite',
        'Variações Silk / Especiais',
      ],
      estimatedMonthlySales: null,
      estimatedMonthlyRevenueR$: null,
      estimatedMonthlyProfitR$: null,
      isEstimate: true,
      unavailableReason: 'Sem anúncios reais coletados na API do Mercado Livre para estimar preço de mercado ou projeções.',
    };
  }

  const targetPrice = referenceListing.suggestedSalePrice ?? null;
  const netMargin = referenceListing.estimatedMarginPercent ?? null;

  // Monthly velocity is only populated if real monthly sales exist (never invented)
  const monthlyVelocity = referenceListing.soldVelocityMonthly;
  const estimatedMonthlySales = monthlyVelocity !== null && monthlyVelocity > 0 ? monthlyVelocity : null;
  const estimatedMonthlyRevenueR$ =
    estimatedMonthlySales !== null && targetPrice !== null
      ? Number((estimatedMonthlySales * targetPrice).toFixed(2))
      : null;
  const estimatedMonthlyProfitR$ =
    estimatedMonthlySales !== null && referenceListing.estimatedNetProfit !== undefined
      ? Number((estimatedMonthlySales * referenceListing.estimatedNetProfit).toFixed(2))
      : null;

  return {
    title: `Referência Estratégica (Estimativa): ${cleanPiece}`,
    summary: `Baseado em ${realListings.length} anúncio(s) real(is) coletado(s) no Mercado Livre e no seu custo unitário de R$ ${baseUnitCost.toFixed(2).replace('.', ',')}. Projeções de velocidade mensal permanecem indisponíveis quando a API não fornece vendas por período.`,
    targetPriceR$: targetPrice,
    targetNetMarginPercent: netMargin,
    differentiationTips: tips,
    recommendedBundleOrColors: [
      'Preto Fosco',
      'Branco / Off-White',
      'Cinza Grafite',
      'Variações Silk / Especiais',
    ],
    estimatedMonthlySales,
    estimatedMonthlyRevenueR$,
    estimatedMonthlyProfitR$,
    isEstimate: true,
    unavailableReason:
      estimatedMonthlySales === null
        ? 'A API pública do Mercado Livre não informa velocidade mensal de vendas por anúncio; projeções mensais não são fabricadas.'
        : undefined,
  };
}

export interface MarketAnalysisOptions {
  skipLiveNetwork?: boolean;
  mlListingsProvider?: (
    query: string,
    limit: number
  ) => Promise<Awaited<ReturnType<typeof MercadoLivreService.searchRealMarketplaceListings>>>;
  domainDiscoveryProvider?: (
    query: string
  ) => Promise<Awaited<ReturnType<typeof MercadoLivreService.getDomainDiscovery>>>;
  trendsProvider?: (
    categoryId?: string
  ) => Promise<Awaited<ReturnType<typeof MercadoLivreService.getTrends>>>;
  skipAiDeepAnalysis?: boolean;
}

/**
 * Main service to execute Market Opportunity Analysis using ONLY real data.
 * Never fabricates fallback listings, fake MakerWorld STLs, fake ages, fake ratings, or fake summary numbers.
 */
export async function analyzeMarketOpportunities(
  pieceName: string,
  baseUnitCost: number = 15.0,
  options?: MarketAnalysisOptions
): Promise<MarketAnalysisResponse> {
  const cleanQuery = pieceName.trim() || 'Peça em Impressão 3D';
  const preset = findQualitativePreset(cleanQuery);
  const makerworldSearchUrl = `https://makerworld.com/en/search/models?keyword=${encodeURIComponent(cleanQuery)}`;

  const opportunities: MarketOpportunityListing[] = [];
  const otherListings: MarketOpportunityListing[] = [];
  const seenListingIds = new Set<string>();
  let mlFetchError: string | undefined;

  const mapRealMlItem = (
    realItem: Awaited<ReturnType<typeof MercadoLivreService.searchRealMarketplaceListings>>[number],
    idx: number
  ) => {
    if (!realItem.itemId || seenListingIds.has(realItem.itemId) || !(realItem.price > 0) || !realItem.permalink) {
      return;
    }
    seenListingIds.add(realItem.itemId);

    const price = Number(realItem.price);
    const priceFormatted = `R$ ${price.toFixed(2).replace('.', ',')}`;
    const { estimatedNetProfit, estimatedMarginPercent, suggestedSalePrice } = computeEstimatedMlProfit(
      price,
      baseUnitCost
    );

    // Real seller historical completed sales (null if 0 or not returned)
    const soldCount: number | null =
      typeof realItem.sellerTotalSales === 'number' && realItem.sellerTotalSales > 0
        ? realItem.sellerTotalSales
        : null;

    // Public search API does not reliably provide listing publication age or monthly velocity
    const listingAgeDays: number | null = null;
    const soldVelocityMonthly: number | null = null;

    const reputation = realItem.sellerReputation || 'indisponivel';
    const isAccessibleSeller = ['sem_medalha', 'verde', 'mercado_lider'].includes(reputation);
    const hasProvenSales = soldCount !== null && soldCount >= 10;
    const isGoodOpportunity = isAccessibleSeller && hasProvenSales;

    const reasons: string[] = [
      `Anúncio real verificado no Mercado Livre (${realItem.itemId}).`,
      `Vendedor real: ${realItem.sellerNickname} (${realItem.sellerReputationBadge || 'Reputação não informada'}).`,
    ];

    if (reputation === 'sem_medalha') {
      reasons.push('Vendedor sem medalha atuando no termo (dado real da conta).');
    } else if (reputation === 'verde') {
      reasons.push('Vendedor com Reputação Verde (sem medalha Gold/Platinum).');
    } else if (reputation === 'mercado_lider') {
      reasons.push('Vendedor MercadoLíder inicial.');
    } else if (reputation === 'mercado_lider_gold' || reputation === 'mercado_lider_platinum') {
      reasons.push('Vendedor MercadoLíder Gold/Platinum (maior barreira competitiva).');
    }

    if (realItem.sellerCity || realItem.sellerState) {
      reasons.push(
        `Localização informada: ${[realItem.sellerCity, realItem.sellerState].filter(Boolean).join(' - ')}.`
      );
    }

    reasons.push(
      `Estimativa de lucro líquido (baseada no seu custo e tarifas ML Clássico): R$ ${estimatedNetProfit.toFixed(2).replace('.', ',')} (~${estimatedMarginPercent}%).`
    );
    reasons.push('Idade do anúncio e vendas mensais específicas do item não são informadas pela API pública do ML.');

    // Transparent score computed only from available real signals (null if seller sales unavailable)
    let opportunityScore: number | null = null;
    if (soldCount !== null && reputation !== 'indisponivel') {
      let computed = 50;
      if (isAccessibleSeller) computed += 25;
      if (hasProvenSales) computed += 15;
      if (estimatedMarginPercent >= 30) computed += 5;
      opportunityScore = Math.max(0, Math.min(95, computed - Math.min(10, idx)));
    }

    const listing: MarketOpportunityListing = {
      id: realItem.itemId,
      title: realItem.title,
      price,
      priceFormatted,
      permalink: realItem.permalink,
      thumbnail: realItem.thumbnail || '',
      sellerNickname: realItem.sellerNickname,
      sellerReputation: reputation,
      sellerReputationBadge: realItem.sellerReputationBadge || 'Reputação indisponível',
      listingAgeDays,
      soldCount,
      soldVelocityMonthly,
      isGoodOpportunity,
      opportunityReasons: reasons,
      opportunityScore,
      estimatedProductionCost: baseUnitCost,
      estimatedNetProfit,
      estimatedMarginPercent,
      suggestedSalePrice,
      freeShipping: Boolean(realItem.freeShipping),
      listingType: 'classico',
      isRealListing: true,
      dataStatus: 'real',
      metricsDataStatus: {
        price: 'real',
        sales: soldCount !== null ? 'real' : 'unavailable',
        reputation: reputation !== 'indisponivel' ? 'real' : 'unavailable',
        listingAge: 'unavailable',
        profitEstimate: 'estimate',
      },
      sellerLocation: [realItem.sellerCity, realItem.sellerState].filter(Boolean).join(' - ') || undefined,
      sellerId: realItem.sellerId,
    };

    if (isGoodOpportunity) {
      opportunities.push(listing);
    } else {
      otherListings.push(listing);
    }
  };

  // 1. Fetch REAL active advertisements and REAL sellers from Mercado Livre API
  try {
    const mlProvider = options?.mlListingsProvider || MercadoLivreService.searchRealMarketplaceListings;
    const realMlItems =
      options?.skipLiveNetwork && !options?.mlListingsProvider
        ? []
        : await mlProvider(cleanQuery, 12);

    if (Array.isArray(realMlItems) && realMlItems.length > 0) {
      realMlItems.forEach((realItem, idx) => mapRealMlItem(realItem, idx));
    }

    // Optional second real query variation if first query returned few real results
    if (opportunities.length + otherListings.length < 3 && !(options?.skipLiveNetwork && !options?.mlListingsProvider)) {
      const variationItems = await mlProvider(`${cleanQuery} 3d`, 6);
      if (Array.isArray(variationItems) && variationItems.length > 0) {
        variationItems.forEach((realItem, idx) => mapRealMlItem(realItem, idx));
      }
    }
  } catch (mlErr: any) {
    mlFetchError = mlErr?.message || 'Erro ao consultar API do Mercado Livre';
    console.warn('[MarketOpportunity] Notice during real ML listings query:', mlFetchError);
  }

  // Sort opportunities by score descending (keeping null scores last)
  opportunities.sort((a, b) => (b.opportunityScore ?? -1) - (a.opportunityScore ?? -1));

  // MakerWorld does not provide a live integrated STL API here — never fabricate STLs!
  const makerworldModels: MakerWorldModelItem[] = [];

  const allListings = [...opportunities, ...otherListings];
  const strategy = buildOpportunityStrategy(cleanQuery, baseUnitCost, allListings, opportunities, preset);

  // Real statistics only (null when unavailable — never fabricate 45.0 / 25.0 / 89.0)
  const prices = allListings.map(l => l.price).filter(p => typeof p === 'number' && p > 0);
  const averagePrice = prices.length
    ? Number((prices.reduce((a, b) => a + b, 0) / prices.length).toFixed(2))
    : null;
  const minPrice = prices.length ? Math.min(...prices) : null;
  const maxPrice = prices.length ? Math.max(...prices) : null;

  const realVelocities = opportunities
    .map(o => o.soldVelocityMonthly)
    .filter((v): v is number => typeof v === 'number' && v > 0);
  const topMonthlySales = realVelocities.length > 0 ? Math.max(...realVelocities) : null;

  const hasAnyRealSales = allListings.some(l => l.soldCount !== null);
  const hasAnyRealReputation = allListings.some(l => l.sellerReputation !== 'indisponivel');

  const dataAvailability: MarketDataAvailability = {
    mercadolivreListings: allListings.length > 0 ? 'real' : 'unavailable',
    mercadolivreReason:
      allListings.length === 0
        ? mlFetchError ||
          'Nenhum anúncio real retornado pela API do Mercado Livre (conecte uma conta ML ativa ou refine o termo).'
        : undefined,
    salesMetrics: allListings.length === 0 ? 'unavailable' : hasAnyRealSales ? 'partial' : 'unavailable',
    reputationMetrics: allListings.length === 0 ? 'unavailable' : hasAnyRealReputation ? 'real' : 'unavailable',
    listingAgeMetrics: 'unavailable',
    makerworldStls: 'unavailable',
    makerworldSearchUrl,
    profitSimulation: 'estimate',
  };

  // Deep Market Intelligence (only real inputs; nulls explicitly preserved)
  let deepAnalysis: MarketOpportunityDeepReport | undefined;
  try {
    const domainDiscovery =
      options?.skipLiveNetwork && !options?.domainDiscoveryProvider
        ? null
        : await (options?.domainDiscoveryProvider || MercadoLivreService.getDomainDiscovery)(cleanQuery);
    const categoryName = domainDiscovery?.categoryName || preset?.category || 'Não identificada via API';
    const categoryId = domainDiscovery?.categoryId;

    const trendsData =
      options?.skipLiveNetwork && !options?.trendsProvider
        ? []
        : await (options?.trendsProvider || MercadoLivreService.getTrends)(categoryId);

    const competitorItemsForPrompt: RawCompetitorItemForPrompt[] = allListings.slice(0, 15).map(item => {
      const hasMedal = ['mercado_lider', 'mercado_lider_gold', 'mercado_lider_platinum'].includes(
        item.sellerReputation
      );

      return {
        id: item.id,
        titulo: item.title,
        preco: item.price,
        vendas_totais_ou_mes: item.soldVelocityMonthly ?? item.soldCount,
        nota_avaliacao: null, // Not returned by ML search endpoint — never fabricate
        vendedor_tipo: item.sellerReputation === 'indisponivel' ? 'indisponivel' : (item.sellerReputation as any),
        vendedor_com_medalha_ou_loja_oficial: hasMedal,
        data_publicacao_estimada: null,
        dias_desde_publicacao: item.listingAgeDays,
        atributos_principais: {
          vendedor: item.sellerNickname,
          reputacao: item.sellerReputationBadge,
          localizacao: item.sellerLocation || 'Não informada',
        },
        permalink: item.permalink,
      };
    });

    deepAnalysis = await generateDeepMarketAnalysis(
      {
        termo_pesquisado: cleanQuery,
        categoria_detectada: categoryName,
        vendas_minimas_mes: 10,
        nota_minima: 4.0,
        dias_max_anuncio: 90,
        dados_trends: trendsData,
        lista_concorrentes: competitorItemsForPrompt,
      },
      { skipAi: options?.skipAiDeepAnalysis || options?.skipLiveNetwork }
    );
  } catch (deepErr: any) {
    console.warn('[MarketOpportunity] Error computing deep market intelligence:', deepErr?.message || deepErr);
  }

  return {
    success: true,
    query: cleanQuery,
    searchedAt: new Date().toISOString(),
    baseUnitCost,
    dataAvailability,
    makerworldSearchUrl,
    stats: {
      totalAnalyzed: allListings.length,
      realListingsCount: allListings.length,
      opportunitiesCount: opportunities.length,
      averagePrice,
      minPrice,
      maxPrice,
      topMonthlySales,
    },
    filterCriteria: {
      maxSellerBadge: 'mercado_lider',
      minAgeDays: 30,
      minSalesCount: 10,
    },
    opportunities,
    otherListings,
    makerworldModels,
    strategy,
    deepAnalysis,
  };
}
