import { CompetitorItem, MarketplacePlatform, PlatformSearchLink } from '../src/types.js';
import { MercadoLivreService } from './mercadolivre.js';

interface CacheEntry {
  timestamp: number;
  results: CompetitorItem[];
  platformSearchLinks: PlatformSearchLink[];
}

const searchCache = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes cache

export function clearCompetitorSearchCache(): void {
  searchCache.clear();
}

/**
 * Normalizes title string by removing extra whitespace and HTML entities
 */
function normalizeTitle(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/<[^>]+>/g, '')
    .replace(/&atilde;/gi, 'ã')
    .replace(/&otilde;/gi, 'õ')
    .replace(/&eacute;/gi, 'é')
    .replace(/&oacute;/gi, 'ó')
    .replace(/&aacute;/gi, 'á')
    .replace(/&iacute;/gi, 'í')
    .replace(/&uacute;/gi, 'ú')
    .replace(/&ccedil;/gi, 'ç')
    .replace(/&acirc;/gi, 'â')
    .replace(/&ecirc;/gi, 'ê')
    .replace(/&ocirc;/gi, 'ô')
    .replace(/&ndash;/gi, '-')
    .replace(/&mdash;/gi, '—')
    .replace(/&amp;/gi, '&')
    .replace(/&#39;/gi, "'")
    .replace(/&quot;/gi, '"')
    .trim();
}

/**
 * Evaluates how relevant a scraped product title is to the user's searched product query.
 * Strictly rejects items that do not match the exact product being searched.
 */
function evaluateTitleRelevance(
  query: string,
  productTitle: string
): { isRelevant: boolean; score: number } {
  const stopWords = new Set([
    'de', 'da', 'do', 'das', 'dos', 'em', 'para', 'com', 'e', 'um', 'uma',
    'o', 'a', 'os', 'as', '3d', 'por', 'na', 'no', 'nas', 'nos'
  ]);
  const cleanQ = query.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  const cleanT = productTitle.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

  if (cleanT.includes(cleanQ)) {
    return { isRelevant: true, score: 100 };
  }

  const qTokens = cleanQ.split(/\s+/).filter(w => w.length > 1 && !stopWords.has(w));
  if (qTokens.length === 0) return { isRelevant: true, score: 50 };

  if (qTokens.includes('suporte') && !cleanT.includes('suporte') && !cleanT.includes('apoio') && !cleanT.includes('stand') && !cleanT.includes('dock') && !cleanT.includes('base')) {
    return { isRelevant: false, score: 0 };
  }
  if (qTokens.includes('vaso') && !cleanT.includes('vaso') && !cleanT.includes('cachepot') && !cleanT.includes('cachepo') && !cleanT.includes('floreira')) {
    return { isRelevant: false, score: 0 };
  }
  if (qTokens.includes('cortador') && !cleanT.includes('cortador') && !cleanT.includes('molde')) {
    return { isRelevant: false, score: 0 };
  }
  if (qTokens.includes('chaveiro') && !cleanT.includes('chaveiro')) {
    return { isRelevant: false, score: 0 };
  }
  if ((qTokens.includes('luminaria') || qTokens.includes('abajur')) && !cleanT.includes('luminaria') && !cleanT.includes('abajur')) {
    return { isRelevant: false, score: 0 };
  }
  if (qTokens.includes('dragao') && !cleanT.includes('dragao') && !cleanT.includes('dragon')) {
    return { isRelevant: false, score: 0 };
  }

  let matchedTokens = 0;
  for (const token of qTokens) {
    if (cleanT.includes(token)) matchedTokens++;
  }

  const tokenRatio = matchedTokens / qTokens.length;
  if (qTokens.length === 1) {
    return { isRelevant: matchedTokens === 1, score: matchedTokens === 1 ? 85 : 0 };
  }

  const isRelevant = tokenRatio >= 0.4 || (qTokens.length >= 2 && matchedTokens >= 2);
  return {
    isRelevant,
    score: Math.round(tokenRatio * 90),
  };
}

/**
 * Builds manual marketplace search URLs explicitly marked as unverified search links
 * (never mixed with real listing results or price statistics).
 */
export function buildPlatformSearchLinks(cleanQuery: string): PlatformSearchLink[] {
  const encoded = encodeURIComponent(cleanQuery);
  return [
    {
      platform: 'Mercado Livre',
      label: `Buscar "${cleanQuery}" no Mercado Livre`,
      searchUrl: `https://lista.mercadolivre.com.br/${encoded}`,
      note: 'Link de busca manual — não representa anúncio verificado nem entra nas estatísticas.',
      isVerifiedListing: false,
    },
    {
      platform: 'Shopee',
      label: `Buscar "${cleanQuery}" na Shopee`,
      searchUrl: `https://shopee.com.br/search?keyword=${encoded}`,
      note: 'Link de busca manual — não representa anúncio verificado nem entra nas estatísticas.',
      isVerifiedListing: false,
    },
    {
      platform: 'Amazon',
      label: `Buscar "${cleanQuery}" na Amazon Brasil`,
      searchUrl: `https://www.amazon.com.br/s?k=${encoded}`,
      note: 'Link de busca manual — não representa anúncio verificado nem entra nas estatísticas.',
      isVerifiedListing: false,
    },
  ];
}

/**
 * Searches ONLY real advertisements from connected sources (Mercado Livre API and Brazilian aggregators).
 * Never injects synthetic/generated listings and never labels search links as verified ads.
 */
export async function searchRealMarketplaceAds(
  query: string,
  _baseUnitCost: number = 25.0,
  options?: {
    skipLiveNetwork?: boolean;
    mlListingsProvider?: (query: string, limit: number) => Promise<Awaited<ReturnType<typeof MercadoLivreService.searchRealMarketplaceListings>>>;
  }
): Promise<{
  success: boolean;
  query: string;
  source: 'live_search' | 'cache' | 'no_results';
  items: CompetitorItem[];
  platformSearchLinks: PlatformSearchLink[];
}> {
  const cleanQuery = query.trim() || 'Peça em Impressão 3D';
  const cacheKey = cleanQuery.toLowerCase();
  const platformSearchLinks = buildPlatformSearchLinks(cleanQuery);

  if (!options?.skipLiveNetwork && !options?.mlListingsProvider) {
    const cached = searchCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
      return {
        success: true,
        query: cleanQuery,
        source: cached.results.length > 0 ? 'cache' : 'no_results',
        items: cached.results,
        platformSearchLinks: cached.platformSearchLinks,
      };
    }
  }

  const allItems: (CompetitorItem & { relevanceScore: number })[] = [];
  const seenTitles = new Set<string>();

  // 1. Real Mercado Livre API search
  try {
    const mlProvider = options?.mlListingsProvider || MercadoLivreService.searchRealMarketplaceListings;
    const realMlListings = options?.skipLiveNetwork && !options?.mlListingsProvider
      ? []
      : await mlProvider(cleanQuery, 10);

    if (Array.isArray(realMlListings) && realMlListings.length > 0) {
      realMlListings.forEach((realItem) => {
        const title = normalizeTitle(realItem.title || '');
        if (!title || title.length < 3 || !realItem.permalink || !(realItem.price > 0)) return;

        const titleKey = title.toLowerCase().slice(0, 35);
        if (seenTitles.has(titleKey)) return;
        seenTitles.add(titleKey);

        const price = Number(realItem.price);
        const priceFormatted = `R$ ${price.toFixed(2).replace('.', ',')}`;
        const rank = allItems.length + 1;

        allItems.push({
          id: `ml-real-${realItem.itemId}`,
          sellerName: realItem.sellerReputationBadge
            ? `${realItem.sellerNickname} (${realItem.sellerReputationBadge})`
            : realItem.sellerNickname,
          productTitle: title,
          platform: 'Mercado Livre',
          priceR$: price,
          priceFormatted,
          shippingType: realItem.freeShipping ? 'gratis' : 'comprador',
          // Never fabricate ratings; leave undefined unless genuinely returned by source
          rating: undefined,
          // Only report seller historical sales if genuinely returned (> 0)
          salesCountEstimate: realItem.sellerTotalSales > 0 ? realItem.sellerTotalSales : undefined,
          productUrl: realItem.permalink,
          imageUrl: realItem.thumbnail || undefined,
          materialsAndQualityNotes: `Anúncio real coletado no Mercado Livre (${realItem.itemId}). Vendedor: ${realItem.sellerNickname}${realItem.sellerCity ? ` (${realItem.sellerCity})` : ''}.`,
          tags: ['Anúncio Real ML', realItem.sellerNickname, ...(realItem.sellerReputationBadge ? [realItem.sellerReputationBadge] : [])],
          ranking: rank,
          badge: 'ANÚNCIO REAL ML',
          highlightText: `Vendedor: ${realItem.sellerNickname}`,
          isRealAd: true,
          dataOrigin: 'real',
          relevanceScore: 95,
        });
      });
    }
  } catch (mlErr: any) {
    console.warn('[CompetitorSearch] Notice querying Mercado Livre API:', mlErr?.message || mlErr);
  }

  // 2. Public price aggregators (Zoom & Buscapé) — strictly real scraped listings only
  if (!options?.skipLiveNetwork) {
    const searchUrls = [
      `https://www.zoom.com.br/search?q=${encodeURIComponent(cleanQuery)}`,
      `https://www.buscape.com.br/search?q=${encodeURIComponent(cleanQuery)}`,
    ];

    for (const url of searchUrls) {
      try {
        const res = await fetch(url, {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36',
            'Accept-Language': 'pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7',
            Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9',
          },
        });

        if (!res.ok) continue;

        const html = await res.text();
        const cardBlocks = html.split('data-testid="product-card::card"');

        for (let i = 1; i < cardBlocks.length; i++) {
          const block = cardBlocks[i];

          const titleMatch = block.match(/data-testid="product-card::name"[^>]*>([\s\S]*?)<\/h2>/i);
          const title = normalizeTitle(titleMatch ? titleMatch[1] : '');
          if (!title || title.length < 5) continue;

          const rel = evaluateTitleRelevance(cleanQuery, title);
          if (!rel.isRelevant) continue;

          const titleKey = title.toLowerCase().slice(0, 35);
          if (seenTitles.has(titleKey)) continue;

          const priceMatch = block.match(/data-testid="product-card::price"[^>]*>[\s\S]*?<strong>([\s\S]*?)<\/strong>/i);
          const priceStr = priceMatch ? priceMatch[1].replace(/<[^>]+>/g, '').trim() : '';
          if (!priceStr) continue;

          const cleanPrice = parseFloat(
            priceStr.replace('R$', '').replace(/\s+/g, '').replace('.', '').replace(',', '.')
          );
          if (!cleanPrice || isNaN(cleanPrice) || cleanPrice <= 0) continue;

          const merchantMatch = block.match(
            /class="MerchantLink_OrqProductCard_MerchantLink_Label[^"]*"[^>]*>([\s\S]*?)<\/span>/i
          );
          const rawMerchant = merchantMatch ? merchantMatch[1].replace(/<[^>]+>/g, '').trim() : 'Marketplace';

          const imgMatch = block.match(/src="(https:\/\/i\.zst\.com\.br\/[^"]+)"/i);
          const imageUrl = imgMatch ? imgMatch[1] : undefined;

          const pre = cardBlocks[i - 1];
          const hrefMatch = pre.match(/href="([^"]+)"[^>]*$/i);
          let productUrl = hrefMatch ? hrefMatch[1] : '';
          if (productUrl && productUrl.startsWith('/')) {
            const origin = new URL(url).origin;
            productUrl = origin + productUrl;
          }
          // Skip entries without a direct product link so search URLs are never disguised as verified ads
          if (!productUrl) continue;

          let platform: MarketplacePlatform = 'Outro';
          const merchantLower = rawMerchant.toLowerCase();
          if (merchantLower.includes('amazon')) {
            platform = 'Amazon';
          } else if (merchantLower.includes('mercado')) {
            platform = 'Mercado Livre';
          } else if (merchantLower.includes('shopee')) {
            platform = 'Shopee';
          }

          const rank = allItems.length + 1;
          seenTitles.add(titleKey);

          allItems.push({
            id: `real-exact-${rank}-${Date.now()}`,
            sellerName: rawMerchant,
            productTitle: title,
            platform,
            priceR$: Number(cleanPrice.toFixed(2)),
            priceFormatted: priceStr,
            shippingType: cleanPrice >= 79 ? 'gratis' : 'comprador',
            // Aggregator cards do not expose verified rating/sales counts — never fabricate them
            rating: undefined,
            salesCountEstimate: undefined,
            productUrl,
            imageUrl,
            materialsAndQualityNotes: `Preço real coletado no agregador (${rawMerchant}): ${priceStr}. Avaliação e volume de vendas não informados pela fonte.`,
            tags: ['Preço Real Coletado', rawMerchant],
            ranking: rank,
            badge: 'PREÇO REAL',
            highlightText: `Preço Coletado: ${priceStr}`,
            isRealAd: true,
            dataOrigin: 'real',
            relevanceScore: rel.score,
          });

          if (allItems.length >= 20) break;
        }

        if (allItems.length >= 15) break;
      } catch (err: any) {
        console.warn(`[CompetitorSearch] Error scraping exact prices from ${url}:`, err?.message || err);
      }
    }
  }

  allItems.sort((a, b) => b.relevanceScore - a.relevanceScore);

  const realItemsOnly: CompetitorItem[] = allItems.map(({ relevanceScore, ...rest }, idx) => ({
    ...rest,
    ranking: idx + 1,
  }));

  if (!options?.skipLiveNetwork && !options?.mlListingsProvider) {
    searchCache.set(cacheKey, {
      timestamp: Date.now(),
      results: realItemsOnly,
      platformSearchLinks,
    });
  }

  return {
    success: true,
    query: cleanQuery,
    source: realItemsOnly.length > 0 ? 'live_search' : 'no_results',
    items: realItemsOnly,
    platformSearchLinks,
  };
}
