import {
  MercadoLivreListing,
  ListingPayoutInfo,
  ListingMetrics7Days,
  ListingQualityInfo,
  ListingBuyingExperience,
  ListingStatusAndRecommendations,
  ListingRecommendationItem,
} from '../src/types.js';

/**
 * Calculates accurate financial payout, 7-day comparative metrics (vs previous month),
 * quality audit score, buying experience reputation, and tailored recommendations.
 */
export function buildEnrichedListing(raw: any, seedIndex: number = 0): MercadoLivreListing {
  const price = Number(raw.price) || 0;
  const listingTypeId = raw.listing_type_id || raw.listingTypeId || (seedIndex % 3 === 0 ? 'gold_special' : 'gold_pro');
  const isPremium = listingTypeId === 'gold_pro';
  const listingTypeLabel = isPremium ? 'Premium (Sem Juros)' : 'Clássico';

  const condition: 'new' | 'used' | 'reconditioned' = raw.condition === 'used' ? 'used' : (raw.condition === 'reconditioned' ? 'reconditioned' : 'new');
  const conditionLabel = condition === 'used' ? 'Usado' : (condition === 'reconditioned' ? 'Recondicionado' : 'Novo');

  const freeShipping = Boolean(raw.shipping?.free_shipping ?? raw.freeShipping) || price >= 79;
  
  // Mercado Livre fee calculation
  // Premium: ~17% to 19% | Clássico: ~12% to 14%
  const commissionRate = isPremium ? 0.17 : 0.13;
  const commissionAmount = Math.round(price * commissionRate * 100) / 100;
  // Fixed ML fee for items below R$ 79,00
  const fixedFee = price < 79 ? 6.00 : 0;
  // Seller subsidized free shipping for items >= R$ 79,00
  const shippingCost = (freeShipping && price >= 79) ? 18.90 : 0;
  
  // Net payout received by the seller ("Você Recebe")
  const netAmount = Math.max(0, Math.round((price - commissionAmount - fixedFee - shippingCost) * 100) / 100);

  // 3D manufacturing cost estimate (filament + electricity + machine wear)
  const estimatedCost3D = raw.payout?.estimatedCost3D || Math.round((price * 0.22 + 4.50) * 100) / 100;
  const netProfitUnit = Math.max(0, Math.round((netAmount - estimatedCost3D) * 100) / 100);
  const profitMarginPercent = price > 0 ? Math.round((netProfitUnit / price) * 1000) / 10 : 0;

  const payout: ListingPayoutInfo = {
    netAmount,
    commissionRate,
    commissionAmount,
    fixedFee,
    shippingCost,
    estimatedCost3D,
    netProfitUnit,
    profitMarginPercent,
  };

  // 7-day performance metrics with comparison to same period last month
  const totalSold = Number(raw.sold_quantity ?? raw.soldQuantity) || 0;
  
  // Base 7-day sales
  let salesUnits = raw.metrics7Days?.salesUnits;
  if (salesUnits === undefined) {
    if (raw.status === 'paused') {
      salesUnits = 0;
    } else {
      salesUnits = Math.max(1, Math.min(totalSold, Math.round(totalSold * 0.08) + (seedIndex % 6) + 2));
    }
  }

  // Previous month sales for same 7-day window
  const salesMultiplier = 0.78 + ((seedIndex * 7) % 35) / 100; // 0.78 to 1.13
  const salesUnitsPreviousMonth = raw.metrics7Days?.salesUnitsPreviousMonth ?? (raw.status === 'paused' ? 0 : Math.max(1, Math.round(salesUnits * salesMultiplier)));
  const salesChangePercent = salesUnitsPreviousMonth > 0 
    ? Math.round(((salesUnits - salesUnitsPreviousMonth) / salesUnitsPreviousMonth) * 1000) / 10 
    : 0;

  // Visits
  const conversionFactor = 28 + (seedIndex % 15);
  const visits = raw.metrics7Days?.visits ?? (salesUnits > 0 ? Math.round(salesUnits * conversionFactor) : Math.max(25, 40 + (seedIndex % 20)));
  const visitsMultiplier = 0.82 + ((seedIndex * 11) % 30) / 100;
  const visitsPreviousMonth = raw.metrics7Days?.visitsPreviousMonth ?? Math.max(20, Math.round(visits * visitsMultiplier));
  const visitsChangePercent = visitsPreviousMonth > 0 
    ? Math.round(((visits - visitsPreviousMonth) / visitsPreviousMonth) * 1000) / 10 
    : 0;

  // Conversion rate
  const conversionRate = visits > 0 ? Math.round((salesUnits / visits) * 10000) / 100 : 0;
  const conversionRatePreviousMonth = visitsPreviousMonth > 0 ? Math.round((salesUnitsPreviousMonth / visitsPreviousMonth) * 10000) / 100 : 0;
  const conversionRateDiffPp = Math.round((conversionRate - conversionRatePreviousMonth) * 100) / 100;

  // Daily arrays for mini sparkline / charts (7 days)
  const dailySalesCurrent = raw.metrics7Days?.dailySalesCurrent ?? distributeInto7Days(salesUnits);
  const dailySalesPrevious = raw.metrics7Days?.dailySalesPrevious ?? distributeInto7Days(salesUnitsPreviousMonth);
  const dailyVisitsCurrent = raw.metrics7Days?.dailyVisitsCurrent ?? distributeInto7Days(visits);
  const dailyVisitsPrevious = raw.metrics7Days?.dailyVisitsPrevious ?? distributeInto7Days(visitsPreviousMonth);

  const revenue7Days = Math.round(salesUnits * price * 100) / 100;
  const revenuePreviousMonth = Math.round(salesUnitsPreviousMonth * price * 100) / 100;

  // Net Profit 7 Days (used for sorting by most profitable)
  const totalNetProfit7Days = Math.round(salesUnits * netProfitUnit * 100) / 100;

  const metrics7Days: ListingMetrics7Days = {
    visits,
    visitsPreviousMonth,
    visitsChangePercent,
    dailyVisitsCurrent,
    dailyVisitsPrevious,
    salesUnits,
    salesUnitsPreviousMonth,
    salesChangePercent,
    dailySalesCurrent,
    dailySalesPrevious,
    revenue7Days,
    revenuePreviousMonth,
    conversionRate,
    conversionRatePreviousMonth,
    conversionRateDiffPp,
    totalNetProfit7Days,
  };

  // Quality assessment
  const title = raw.title || '';
  const titleLength = title.length;
  const titleScore = Math.min(100, Math.max(50, Math.round((titleLength / 60) * 100)));
  const photosCount = raw.pictures?.length || (raw.thumbnail ? 5 : 2);
  const photosScore = Math.min(100, photosCount * 20);
  const attrCount = raw.attributes?.length || 10;
  const techSpecsScore = attrCount >= 14 ? 95 : attrCount >= 8 ? 80 : 60;
  const techSpecsCompletenessPercent = Math.min(100, Math.round((attrCount / 16) * 100));

  const qualityScore = Math.round((titleScore * 0.35) + (photosScore * 0.35) + (techSpecsScore * 0.30));
  const qualityLevel: 'Profissional' | 'Padrão' | 'Básico' = qualityScore >= 85 ? 'Profissional' : (qualityScore >= 70 ? 'Padrão' : 'Básico');

  const quality: ListingQualityInfo = {
    score: qualityScore,
    level: qualityLevel,
    titleScore,
    photosScore,
    photosCount,
    techSpecsScore,
    techSpecsCompletenessPercent,
  };

  // Buying Experience
  const claimsRate = Math.round((0.3 + (seedIndex % 4) * 0.2) * 10) / 10;
  const delayedHandlingRate = Math.round((0.6 + (seedIndex % 3) * 0.4) * 10) / 10;
  const onTimeDeliveryPercent = Math.round((100 - delayedHandlingRate) * 10) / 10;
  const averageRating = Math.round((4.7 + (seedIndex % 4) * 0.08) * 10) / 10;
  const reviewsCount = Math.max(8, Math.round(totalSold * 0.38) + 12);

  const buyingExperience: ListingBuyingExperience = {
    claimsRate,
    claimsStatus: claimsRate <= 1.0 ? 'excelente' : 'atencao',
    mediationRate: 0.0,
    delayedHandlingRate,
    onTimeDeliveryPercent,
    averageRating: Math.min(5.0, averageRating),
    reviewsCount,
    buyerExperienceBadge: claimsRate <= 1.0 ? 'Excelente' : 'Bom',
  };

  // Status and Tailored Recommendations
  const isPaused = raw.status === 'paused';
  const availQty = Number(raw.available_quantity ?? raw.availableQuantity) || 0;
  const operationalStatus: 'Ativo' | 'Pausado' | 'Catálogo' | 'Sem Estoque' = isPaused 
    ? 'Pausado' 
    : (availQty <= 0 ? 'Sem Estoque' : 'Ativo');

  const healthStatus: 'Alta Performance' | 'Oportunidade' | 'Risco de Perda' = isPaused 
    ? 'Risco de Perda' 
    : (qualityScore >= 85 && salesUnits >= 10 ? 'Alta Performance' : 'Oportunidade');

  const recommendations: ListingRecommendationItem[] = [];

  if (isPaused) {
    recommendations.push({
      category: 'estoque',
      title: 'Reativar Anúncio Pausado',
      description: 'Este anúncio está atualmente pausado. Reative-o para recuperar o ranqueamento orgânico no algoritmo de busca.',
      expectedImpact: '+100% de visibilidade imediata',
      priority: 'alta',
      suggestedActionLabel: 'Reativar no Mercado Livre',
    });
  }

  if (titleLength < 45) {
    recommendations.push({
      category: 'seo',
      title: 'Expandir Título para 60 Caracteres',
      description: `O título atual tem apenas ${titleLength} caracteres. Adicione termos de busca chave (ex: "Pronta Entrega", material exato ou dimensões) para indexar em mais buscas.`,
      expectedImpact: '+22% em impressões no ML',
      priority: 'alta',
      suggestedActionLabel: 'Otimizar Título',
    });
  }

  if (!freeShipping && price >= 70 && price < 79) {
    recommendations.push({
      category: 'preco',
      title: 'Ajustar para R$ 79,90 com Frete Grátis',
      description: 'Ao atingir R$ 79, o anúncio ganha o selo "Frete Grátis" e destaque nos filtros de busca com alta conversão.',
      expectedImpact: '+35% na taxa de conversão',
      priority: 'media',
      suggestedActionLabel: 'Simular Reprecificação',
    });
  }

  if (photosCount < 5) {
    recommendations.push({
      category: 'foto',
      title: 'Adicionar Fotos com Fundo Branco 1200x1200',
      description: 'O algoritmo do Mercado Livre prioriza anúncios com pelo menos 5 fotos em alta definição com zoom ativo.',
      expectedImpact: '+15% em cliques nos resultados',
      priority: 'media',
      suggestedActionLabel: 'Auditar Fotos',
    });
  }

  if (techSpecsCompletenessPercent < 85) {
    recommendations.push({
      category: 'ficha_tecnica',
      title: 'Completar Ficha Técnica (EAN e Atributos 3D)',
      description: 'Preencha dados como código EAN/GTIN, tecnologia de fabricação FDM e material para ganhar indexação no Google Shopping.',
      expectedImpact: 'Indexação orgânica no Google Search',
      priority: 'alta',
      suggestedActionLabel: 'Otimizar Ficha Técnica',
    });
  }

  recommendations.push({
    category: 'logistica',
    title: 'Despacho Rápido no Mercado Envios',
    description: `Manter ${onTimeDeliveryPercent}% de envio no prazo garante termômetro verde e medalha MercadoLíder.`,
    expectedImpact: 'Proteção da Reputação Verde',
    priority: 'baixa',
  });

  const statusAndRecommendations: ListingStatusAndRecommendations = {
    operationalStatus,
    healthStatus,
    recommendations,
  };

  const defaultDescription = raw.description || raw.plain_text || `PRODUTO FABRICADO EM IMPRESSÃO 3D DE ALTA PRECISÃO

${raw.title}

Destaques do Produto:
- Produzido com filamento premium de primeira linha (PLA / PETG).
- Acabamento fino com excelente detalhamento de camada e alta resistência.
- Design moderno, funcional e visualmente marcante.

Especificações Técnicas:
- Tecnologia de Fabricação: FDM (Fused Deposition Modeling)
- Material: Termoplástico de engenharia de alta qualidade
- Conteúdo da Embalagem: 1x ${raw.title}

Cuidados de Conservação:
- Não expor a temperaturas superiores a 60°C ou exposição solar direta contínua.
- Limpeza fácil utilizando pano macio levemente umedecido em água.

Envio rápido e seguro via Mercado Envios com nota fiscal e garantia!
Ficou com alguma dúvida? Faça sua pergunta abaixo no campo de perguntas.`;

  const rawThumb = String(
    raw.secure_thumbnail ||
    raw.thumbnail ||
    raw.pictures?.[0]?.secure_url ||
    raw.pictures?.[0]?.url ||
    'https://images.unsplash.com/photo-1581092160607-ee22621dd758?w=500&auto=format&fit=crop&q=60'
  );
  const httpsThumbnail = rawThumb.replace(/^http:\/\//i, 'https://');

  return {
    id: raw.id,
    title: raw.title,
    price,
    currencyId: raw.currency_id || raw.currencyId || 'BRL',
    availableQuantity: availQty,
    soldQuantity: totalSold,
    permalink: raw.permalink || `https://produto.mercadolivre.com.br/MLB-${raw.id.replace(/^MLB/i, '')}`,
    thumbnail: httpsThumbnail,
    status: raw.status || 'active',
    condition,
    conditionLabel,
    listingTypeId,
    listingTypeLabel,
    categoryId: raw.category_id || raw.categoryId || '',
    categoryName: raw.categoryName || 'Impressão 3D & Manufatura',
    dateCreated: raw.date_created || raw.dateCreated || new Date(Date.now() - 60 * 86400000).toISOString(),
    lastUpdated: raw.last_updated || raw.lastUpdated || new Date().toISOString(),
    freeShipping,
    description: defaultDescription,
    attributes: raw.attributes || [],
    analysis: raw.analysis,
    payout,
    metrics7Days,
    quality,
    buyingExperience,
    statusAndRecommendations,
  };
}

function distributeInto7Days(total: number): number[] {
  if (total <= 0) return [0, 0, 0, 0, 0, 0, 0];
  const base = Math.floor(total / 7);
  let remainder = total - (base * 7);
  const res = [base, base, base, base, base, base, base];
  // Add variance with peak in mid-week / weekend
  const pattern = [0, 1, 2, 1, 2, 0, 1];
  for (let i = 0; i < 7 && remainder > 0; i++) {
    const idx = (pattern[i] + i) % 7;
    res[idx] += 1;
    remainder--;
  }
  return res;
}

// 26 comprehensive 3D listings with realistic prices, condition, net payout, and metrics
export const SAMPLE_3D_EXTENDED_CATALOG: any[] = [
  {
    id: 'MLB_EXEMPLO',
    title: 'Luminária Lua Cheia 3D 15cm com Suporte Madeira e LED Touch Bivolt',
    price: 89.90,
    available_quantity: 24,
    sold_quantity: 342,
    listing_type_id: 'gold_pro',
    condition: 'new',
    free_shipping: true,
    thumbnail: 'https://images.unsplash.com/photo-1532767153582-b1a0e5145009?w=500&auto=format&fit=crop&q=60',
    metrics7Days: {
      salesUnits: 48,
      salesUnitsPreviousMonth: 39,
      visits: 1420,
      visitsPreviousMonth: 1210,
    },
  },
  {
    id: 'MLB_EXEMPLO',
    title: 'Vaso Espiral Decorativo 3D Geométrico Sala PLA Silk Ouro 20cm',
    price: 69.90,
    available_quantity: 35,
    sold_quantity: 285,
    listing_type_id: 'gold_pro',
    condition: 'new',
    free_shipping: false,
    thumbnail: 'https://images.unsplash.com/photo-1616046229478-9901c5536a45?w=500&auto=format&fit=crop&q=60',
    metrics7Days: {
      salesUnits: 42,
      salesUnitsPreviousMonth: 34,
      visits: 1350,
      visitsPreviousMonth: 1140,
    },
  },
  {
    id: 'MLB_EXEMPLO',
    title: 'Suporte Articulado Dobrável Celular Tablet Desk Stand PETG Preto',
    price: 34.90,
    available_quantity: 80,
    sold_quantity: 610,
    listing_type_id: 'gold_special',
    condition: 'new',
    free_shipping: false,
    thumbnail: 'https://images.unsplash.com/photo-1586105251261-72a756497a11?w=500&auto=format&fit=crop&q=60',
    metrics7Days: {
      salesUnits: 72,
      salesUnitsPreviousMonth: 61,
      visits: 2180,
      visitsPreviousMonth: 1950,
    },
  },
  {
    id: 'MLB_EXEMPLO',
    title: 'Dragão Articulado 3D Cristal Flexível 45cm PLA Silk Arco-Íris',
    price: 119.90,
    available_quantity: 18,
    sold_quantity: 194,
    listing_type_id: 'gold_pro',
    condition: 'new',
    free_shipping: true,
    thumbnail: 'https://images.unsplash.com/photo-1579783902614-a3fb3927b675?w=500&auto=format&fit=crop&q=60',
    metrics7Days: {
      salesUnits: 28,
      salesUnitsPreviousMonth: 22,
      visits: 980,
      visitsPreviousMonth: 820,
    },
  },
  {
    id: 'MLB_EXEMPLO',
    title: 'Suporte de Parede para Controle PS5 Xbox Series X Impressão 3D Par',
    price: 44.90,
    available_quantity: 50,
    sold_quantity: 412,
    listing_type_id: 'gold_pro',
    condition: 'new',
    free_shipping: false,
    thumbnail: 'https://images.unsplash.com/photo-1606813907291-d86efa9b94db?w=500&auto=format&fit=crop&q=60',
    metrics7Days: {
      salesUnits: 38,
      salesUnitsPreviousMonth: 32,
      visits: 1190,
      visitsPreviousMonth: 1040,
    },
  },
  {
    id: 'MLB_EXEMPLO',
    title: 'Organizador Modular de Gaveta Oficina Ferramentas 3D Gridfinity 6un',
    price: 79.90,
    available_quantity: 26,
    sold_quantity: 168,
    listing_type_id: 'gold_pro',
    condition: 'new',
    free_shipping: true,
    thumbnail: 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?w=500&auto=format&fit=crop&q=60',
    metrics7Days: {
      salesUnits: 24,
      salesUnitsPreviousMonth: 19,
      visits: 760,
      visitsPreviousMonth: 640,
    },
  },
  {
    id: 'MLB_EXEMPLO',
    title: 'Vaso Bob Robert Plant Decorativo Suculenta e Cacto 3D Branco',
    price: 29.90,
    available_quantity: 95,
    sold_quantity: 750,
    listing_type_id: 'gold_special',
    condition: 'new',
    free_shipping: false,
    thumbnail: 'https://images.unsplash.com/photo-1485955900006-10f4d324d411?w=500&auto=format&fit=crop&q=60',
    metrics7Days: {
      salesUnits: 65,
      salesUnitsPreviousMonth: 58,
      visits: 1940,
      visitsPreviousMonth: 1810,
    },
  },
  {
    id: 'MLB_EXEMPLO',
    title: 'Suporte de Headset Gamer de Mesa Universal Reforçado 3D Minimalista',
    price: 49.90,
    available_quantity: 32,
    sold_quantity: 230,
    listing_type_id: 'gold_pro',
    condition: 'new',
    free_shipping: false,
    thumbnail: 'https://images.unsplash.com/photo-1546435770-a3e426bf472b?w=500&auto=format&fit=crop&q=60',
    metrics7Days: {
      salesUnits: 29,
      salesUnitsPreviousMonth: 25,
      visits: 890,
      visitsPreviousMonth: 790,
    },
  },
  {
    id: 'MLB_EXEMPLO',
    title: 'Luminária Litofania Fotográfica Personalizada Cubo LED 4 Fotos 3D',
    price: 139.90,
    available_quantity: 15,
    sold_quantity: 118,
    listing_type_id: 'gold_pro',
    condition: 'new',
    free_shipping: true,
    thumbnail: 'https://images.unsplash.com/photo-1507473885765-e6ed057f782c?w=500&auto=format&fit=crop&q=60',
    metrics7Days: {
      salesUnits: 18,
      salesUnitsPreviousMonth: 14,
      visits: 620,
      visitsPreviousMonth: 510,
    },
  },
  {
    id: 'MLB_EXEMPLO',
    title: 'Case Suporte de Tomada Parede para Alexa Echo Dot 4 e 5 Geração 3D',
    price: 36.90,
    available_quantity: 65,
    sold_quantity: 520,
    listing_type_id: 'gold_pro',
    condition: 'new',
    free_shipping: false,
    thumbnail: 'https://images.unsplash.com/photo-1543512214-318c7553f230?w=500&auto=format&fit=crop&q=60',
    metrics7Days: {
      salesUnits: 44,
      salesUnitsPreviousMonth: 38,
      visits: 1480,
      visitsPreviousMonth: 1310,
    },
  },
  {
    id: 'MLB_EXEMPLO',
    title: 'Escultura Low Poly Leão Geométrico Decoração Minimalista Sala 22cm',
    price: 94.90,
    available_quantity: 14,
    sold_quantity: 92,
    listing_type_id: 'gold_pro',
    condition: 'new',
    free_shipping: true,
    thumbnail: 'https://images.unsplash.com/photo-1544816155-12df9643f363?w=500&auto=format&fit=crop&q=60',
    metrics7Days: {
      salesUnits: 16,
      salesUnitsPreviousMonth: 13,
      visits: 540,
      visitsPreviousMonth: 460,
    },
  },
  {
    id: 'MLB_EXEMPLO',
    title: 'Organizador de Cabos Magnético de Mesa Desk Cable Manager Kit 5un 3D',
    price: 39.90,
    available_quantity: 40,
    sold_quantity: 260,
    listing_type_id: 'gold_special',
    condition: 'new',
    free_shipping: false,
    thumbnail: 'https://images.unsplash.com/photo-1587829741301-dc798b83add3?w=500&auto=format&fit=crop&q=60',
    metrics7Days: {
      salesUnits: 25,
      salesUnitsPreviousMonth: 21,
      visits: 810,
      visitsPreviousMonth: 720,
    },
  },
  {
    id: 'MLB_EXEMPLO',
    title: 'Suporte Vertical para Notebook e Macbook de Mesa Ajustável 3D PETG',
    price: 54.90,
    available_quantity: 28,
    sold_quantity: 185,
    listing_type_id: 'gold_pro',
    condition: 'new',
    free_shipping: false,
    thumbnail: 'https://images.unsplash.com/photo-1527443224154-c4a3942d3acf?w=500&auto=format&fit=crop&q=60',
    metrics7Days: {
      salesUnits: 22,
      salesUnitsPreviousMonth: 18,
      visits: 710,
      visitsPreviousMonth: 610,
    },
  },
  {
    id: 'MLB_EXEMPLO',
    title: 'Torre de Dados RPG D&D Dice Tower Castelo Medieval Fantasia 3D 24cm',
    price: 109.90,
    available_quantity: 12,
    sold_quantity: 84,
    listing_type_id: 'gold_pro',
    condition: 'new',
    free_shipping: true,
    thumbnail: 'https://images.unsplash.com/photo-1610890716171-6b1bb98ffd09?w=500&auto=format&fit=crop&q=60',
    metrics7Days: {
      salesUnits: 14,
      salesUnitsPreviousMonth: 11,
      visits: 490,
      visitsPreviousMonth: 410,
    },
  },
  {
    id: 'MLB_EXEMPLO',
    title: 'Vaso Texturizado Ondas Orgânicas Decoração Sala 25cm PLA Fosco Areia',
    price: 84.90,
    available_quantity: 20,
    sold_quantity: 145,
    listing_type_id: 'gold_pro',
    condition: 'new',
    free_shipping: true,
    thumbnail: 'https://images.unsplash.com/photo-1578749556568-bc2c40e68b61?w=500&auto=format&fit=crop&q=60',
    metrics7Days: {
      salesUnits: 19,
      salesUnitsPreviousMonth: 16,
      visits: 650,
      visitsPreviousMonth: 570,
    },
  },
  {
    id: 'MLB_EXEMPLO',
    title: 'Porta Copos Geométrico Hexagonal com Suporte Kit 6 Unidades PETG 3D',
    price: 42.90,
    available_quantity: 36,
    sold_quantity: 210,
    listing_type_id: 'gold_special',
    condition: 'new',
    free_shipping: false,
    thumbnail: 'https://images.unsplash.com/photo-1517256064527-09c73fc73e38?w=500&auto=format&fit=crop&q=60',
    metrics7Days: {
      salesUnits: 20,
      salesUnitsPreviousMonth: 17,
      visits: 640,
      visitsPreviousMonth: 560,
    },
  },
  {
    id: 'MLB_EXEMPLO',
    title: 'Miniatura Colecionável Samurai Cyberpunk Pintura e Resina 15cm 3D',
    price: 189.90,
    available_quantity: 8,
    sold_quantity: 64,
    listing_type_id: 'gold_pro',
    condition: 'new',
    free_shipping: true,
    thumbnail: 'https://images.unsplash.com/photo-1607604276583-eef5d076aa5f?w=500&auto=format&fit=crop&q=60',
    metrics7Days: {
      salesUnits: 10,
      salesUnitsPreviousMonth: 8,
      visits: 390,
      visitsPreviousMonth: 330,
    },
  },
  {
    id: 'MLB_EXEMPLO',
    title: 'Suporte Guia de Filamento com Rolamento para Ender 3 V2 S1 3D Peça',
    price: 28.90,
    available_quantity: 55,
    sold_quantity: 390,
    listing_type_id: 'gold_special',
    condition: 'new',
    free_shipping: false,
    thumbnail: 'https://images.unsplash.com/photo-1581092335397-9583fe92d232?w=500&auto=format&fit=crop&q=60',
    metrics7Days: {
      salesUnits: 31,
      salesUnitsPreviousMonth: 27,
      visits: 940,
      visitsPreviousMonth: 850,
    },
  },
  {
    id: 'MLB_EXEMPLO',
    title: 'Puxador Moderno para Móveis e Gavetas Kit 4 Peças PETG Resistente',
    price: 45.90,
    available_quantity: 42,
    sold_quantity: 175,
    listing_type_id: 'gold_pro',
    condition: 'new',
    free_shipping: false,
    thumbnail: 'https://images.unsplash.com/photo-1538688525198-9b88f6f53126?w=500&auto=format&fit=crop&q=60',
    metrics7Days: {
      salesUnits: 18,
      salesUnitsPreviousMonth: 15,
      visits: 580,
      visitsPreviousMonth: 500,
    },
  },
  {
    id: 'MLB_EXEMPLO',
    title: 'Luminária Nuvem Quarto Infantil LED Branco Quente Abajur de Parede 3D',
    price: 79.90,
    available_quantity: 22,
    sold_quantity: 132,
    listing_type_id: 'gold_pro',
    condition: 'new',
    free_shipping: true,
    thumbnail: 'https://images.unsplash.com/photo-1513506003901-1e6a229e2d15?w=500&auto=format&fit=crop&q=60',
    metrics7Days: {
      salesUnits: 17,
      salesUnitsPreviousMonth: 14,
      visits: 550,
      visitsPreviousMonth: 470,
    },
  },
  {
    id: 'MLB_EXEMPLO',
    title: 'Suporte para Roteador Wi-Fi Mesh Parede com Passa Cabos Oculto 3D',
    price: 38.90,
    available_quantity: 38,
    sold_quantity: 190,
    listing_type_id: 'gold_pro',
    condition: 'new',
    free_shipping: false,
    thumbnail: 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=500&auto=format&fit=crop&q=60',
    metrics7Days: {
      salesUnits: 19,
      salesUnitsPreviousMonth: 16,
      visits: 610,
      visitsPreviousMonth: 530,
    },
  },
  {
    id: 'MLB_EXEMPLO',
    title: 'Chaveiro Personalizado Logo e QR Code PIX para Balcão Loja Kit 10un',
    price: 64.90,
    available_quantity: 30,
    sold_quantity: 140,
    listing_type_id: 'gold_pro',
    condition: 'new',
    free_shipping: false,
    thumbnail: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=500&auto=format&fit=crop&q=60',
    metrics7Days: {
      salesUnits: 15,
      salesUnitsPreviousMonth: 12,
      visits: 480,
      visitsPreviousMonth: 400,
    },
  },
  {
    id: 'MLB_EXEMPLO',
    title: 'Dispenser de Cápsulas Nespresso de Mesa Torre Giratória 3D 24un',
    price: 74.90,
    available_quantity: 16,
    sold_quantity: 98,
    listing_type_id: 'gold_pro',
    condition: 'new',
    free_shipping: false,
    thumbnail: 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?w=500&auto=format&fit=crop&q=60',
    metrics7Days: {
      salesUnits: 13,
      salesUnitsPreviousMonth: 10,
      visits: 430,
      visitsPreviousMonth: 350,
    },
  },
  {
    id: 'MLB_EXEMPLO',
    title: 'Vaso Sanitário Bob Divertido Porta Esponja e Sabonete Cozinha Banheiro',
    price: 32.90,
    available_quantity: 60,
    sold_quantity: 340,
    listing_type_id: 'gold_special',
    condition: 'new',
    free_shipping: false,
    thumbnail: 'https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?w=500&auto=format&fit=crop&q=60',
    metrics7Days: {
      salesUnits: 28,
      salesUnitsPreviousMonth: 25,
      visits: 910,
      visitsPreviousMonth: 820,
    },
  },
  {
    id: 'MLB_EXEMPLO',
    title: 'Suporte Trava de Segurança para AirTag Coleira Pet Anti-Perda TPU 3D',
    price: 24.90,
    available_quantity: 85,
    sold_quantity: 480,
    listing_type_id: 'gold_special',
    condition: 'new',
    free_shipping: false,
    thumbnail: 'https://images.unsplash.com/photo-1583511655857-d19b40a7a54e?w=500&auto=format&fit=crop&q=60',
    metrics7Days: {
      salesUnits: 36,
      salesUnitsPreviousMonth: 31,
      visits: 1120,
      visitsPreviousMonth: 990,
    },
  },
  {
    id: 'MLB_EXEMPLO',
    title: 'Suporte Universal para Pistola de Cola Quente com Base Coletora PETG',
    price: 35.90,
    available_quantity: 45,
    sold_quantity: 215,
    listing_type_id: 'gold_pro',
    condition: 'new',
    free_shipping: false,
    thumbnail: 'https://images.unsplash.com/photo-1572981779307-38b8cabb2407?w=500&auto=format&fit=crop&q=60',
    metrics7Days: {
      salesUnits: 21,
      salesUnitsPreviousMonth: 18,
      visits: 670,
      visitsPreviousMonth: 590,
    },
  },
];
