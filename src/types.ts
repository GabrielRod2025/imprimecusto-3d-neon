export type FilamentCategory = 
  | 'Básicos'
  | 'Intermediários'
  | 'Avançados'
  | 'Compósitos com Fibra de Vidro (GF)'
  | 'Compósitos com Fibra de Carbono (CF)'
  | 'Outros Compósitos Estéticos'
  | 'Engenharia de Alta Performance'
  | 'Resinas (SLA/DLP)'
  | 'Outro';

export type FilamentType = string;

export interface Filament {
  id: string;
  name: string;
  type: FilamentType;
  category?: FilamentCategory;
  color?: string;
  spoolWeightG: number;
  spoolPriceR$: number;
  densityGPerCm3?: number;
}

export interface Printer {
  id: string;
  name: string;
  powerWatts: number;
  purchasePriceR$: number;
  lifespanHours: number;
  maintenanceCostPerHourR$: number;
}

export interface ExtraCostItem {
  id: string;
  name: string;
  costR$: number;
}

export interface ProjectInput {
  pieceName: string;
  category: string;
  printTimeHours: number;
  printTimeMinutes: number;
  filamentUsedGrams: number;
  failureRatePercent: number; // e.g. 5-10%
  selectedPrinterId: string;
  selectedFilamentId: string;
  customFilamentPriceR$?: number; // Preço do carretel inserido manualmente
  customSpoolWeightG?: number; // Peso do carretel em gramas (padrão 1000g)
  customDepreciationCostR$?: number; // Depreciação da máquina inserida manualmente pelo usuário (R$)
  energyState?: string; // Estado de consumo de energia (padrão 'SP' - São Paulo)
  energyCostKwh: number; // e.g. 0.86 (São Paulo)
  prepTimeMinutes: number; // slicing, bed cleaning
  postProcessTimeMinutes: number; // support removal, sanding, assembly
  hourlyLaborRateR$: number; // e.g. 25.00
  extraCosts: ExtraCostItem[];
  pricingModel?: 'markup' | 'margin'; // 'markup' (padrão realista) ou 'margin' (margem por dentro)
  markupPercent?: number; // Markup sobre o custo (ex: 50% = 1.5x, 100% = 2x, 150% = 2.5x, 200% = 3x custo)
  mlListingType?: 'classico' | 'premium'; // 'classico' (14% comissão) ou 'premium' (19% comissão com parcelamento sem juros)
  desiredProfitMarginPercent: number; // e.g. 40%
  taxPercent: number; // e.g. 4%
  batchQuantity: number; // e.g. 1 (multi-piece batch)
  piecesPerBed?: number; // Quantidade de peças impressas por mesa no fatiador (padrão: 1)
}

export type MarketplacePlatform = 'Mercado Livre' | 'Shopee' | 'Amazon' | 'Outro';

export interface CompetitorItem {
  id: string;
  sellerName: string;
  productTitle: string;
  platform: MarketplacePlatform;
  priceR$: number;
  shippingType: 'gratis' | 'comprador';
  rating?: number; // 1 to 5 (undefined when unavailable in real source)
  salesCountEstimate?: number;
  productUrl?: string;
  materialsAndQualityNotes?: string;
  tags?: string[];
  ranking?: number;
  badge?: string;
  highlightText?: string;
  isRealAd?: boolean;
  dataOrigin?: 'real' | 'manual';
  imageUrl?: string;
  priceFormatted?: string;
}

export interface PlatformSearchLink {
  platform: MarketplacePlatform;
  label: string;
  searchUrl: string;
  note: string;
  isVerifiedListing: false;
}

export type SellerReputationLevel = 
  | 'sem_medalha' 
  | 'verde' 
  | 'amarelo' 
  | 'mercado_lider' 
  | 'mercado_lider_gold' 
  | 'mercado_lider_platinum';

export interface MarketOpportunityListing {
  id: string;
  title: string;
  price: number;
  priceFormatted: string;
  permalink: string;
  thumbnail: string;
  sellerNickname: string;
  sellerReputation: SellerReputationLevel | 'indisponivel';
  sellerReputationBadge: string;
  listingAgeDays: number | null;
  soldCount: number | null;
  soldVelocityMonthly: number | null;
  isGoodOpportunity: boolean;
  opportunityReasons: string[];
  opportunityScore: number | null; // 0 - 100, null when metrics unavailable
  estimatedProductionCost?: number;
  estimatedNetProfit?: number;
  estimatedMarginPercent?: number;
  suggestedSalePrice?: number;
  freeShipping: boolean;
  listingType: 'classico' | 'premium';
  isRealListing?: boolean;
  dataStatus?: 'real' | 'unavailable';
  metricsDataStatus?: {
    price: 'real';
    sales: 'real' | 'unavailable';
    reputation: 'real' | 'unavailable';
    listingAge: 'real' | 'unavailable';
    profitEstimate: 'estimate';
  };
  sellerLocation?: string;
  sellerId?: number;
}

export interface MakerWorldModelItem {
  id: string;
  title: string;
  designer: string;
  thumbnail: string;
  modelUrl: string;
  downloadUrl?: string;
  downloadsCount: number | null;
  likesCount: number | null;
  estimatedPrintTimeHours: number;
  estimatedPrintTimeMinutes: number;
  estimatedFilamentGrams: number;
  recommendedMaterial: string;
  difficulty: 'Fácil' | 'Médio' | 'Avançado';
  tags: string[];
  description: string;
  isVerifiedStl?: boolean;
  isEstimateOnly?: boolean;
}

export interface MarketOpportunityDeepReport {
  termo_analisado: string;
  resumo_executivo: string;
  score_oportunidade: {
    nota_0_a_100: number | null;
    classificacao: 'Alta' | 'Média' | 'Baixa' | 'Indisponível' | string;
    justificativa: string;
  };
  demanda: {
    tendencia: 'crescente' | 'estável' | 'em queda' | 'indisponível' | string;
    explicacao: string;
  };
  saturacao_mercado: {
    percentual_vendedores_sem_medalha: number | null;
    percentual_vendedores_com_medalha_ou_loja_oficial: number | null;
    leitura: string;
  };
  janela_de_entrada: {
    percentual_anuncios_recentes_90_dias: number | null;
    leitura: string;
  };
  qualidade_concorrencia: {
    nota_media_avaliacoes: number | null;
    leitura: string;
  };
  precificacao: {
    faixa_praticada_min: number | null;
    faixa_praticada_max: number | null;
    preco_sweet_spot_sugerido: number | null;
    observacao: string;
  };
  lacunas_identificadas: string[];
  riscos: string[];
  dados_insuficientes: string[];
}

export interface MarketOpportunityStrategy {
  title: string;
  summary: string;
  targetPriceR$: number | null;
  targetNetMarginPercent: number | null;
  differentiationTips: string[];
  recommendedBundleOrColors: string[];
  estimatedMonthlySales: number | null;
  estimatedMonthlyRevenueR$: number | null;
  estimatedMonthlyProfitR$: number | null;
  isEstimate?: boolean;
  unavailableReason?: string;
}

export interface MarketDataAvailability {
  mercadolivreListings: 'real' | 'unavailable';
  mercadolivreReason?: string;
  salesMetrics: 'real' | 'partial' | 'unavailable';
  reputationMetrics: 'real' | 'partial' | 'unavailable';
  listingAgeMetrics: 'real' | 'partial' | 'unavailable';
  makerworldStls: 'unavailable';
  makerworldSearchUrl: string;
  profitSimulation: 'estimate';
}

export interface MarketAnalysisResponse {
  success: boolean;
  query: string;
  searchedAt: string;
  baseUnitCost: number;
  dataAvailability?: MarketDataAvailability;
  makerworldSearchUrl?: string;
  stats: {
    totalAnalyzed: number;
    realListingsCount?: number;
    opportunitiesCount: number;
    averagePrice: number | null;
    minPrice: number | null;
    maxPrice: number | null;
    topMonthlySales: number | null;
  };
  filterCriteria: {
    maxSellerBadge: 'mercado_lider';
    minAgeDays: 30;
    minSalesCount: 10;
  };
  opportunities: MarketOpportunityListing[];
  otherListings: MarketOpportunityListing[];
  makerworldModels: MakerWorldModelItem[];
  strategy: MarketOpportunityStrategy;
  deepAnalysis?: MarketOpportunityDeepReport;
}

export interface SavedQuote {
  id: string;
  title: string;
  clientName?: string;
  clientContact?: string;
  date: string;
  project: ProjectInput;
  calculatedCostTotal: number;
  calculatedFilamentCost: number;
  calculatedEnergyCost: number;
  calculatedMachineWearCost: number;
  calculatedLaborCost: number;
  calculatedExtraCosts: number;
  suggestedPrices: {
    directPix: number;
    directCard: number;
    shopee: number;
    mercadoLivre: number;
  };
  notes?: string;
}

export type PricingChannelKey =
  | 'directPix'
  | 'directCard'
  | 'shopee'
  | 'mercadoLivreClassico'
  | 'mercadoLivrePremium'
  | 'amazon';

export interface ChannelPricingViability {
  viable: boolean;
  divisor: number;
  totalDeductionsPercent: number; // Soma de margem alvo (no modelo margem) + imposto + comissão do canal (%)
  maxFeasibleMarginPercent: number; // Máxima margem líquida possível (< 100% - imposto - comissão)
  reason?: string;
}

export interface CostBreakdownResult {
  piecesPerBed: number;
  bedPrintTimeHours: number;
  bedEffectiveFilamentWeightG: number;
  bedFilamentCost: number;
  bedEnergyCost: number;
  bedMachineTotalCost: number;
  bedProductionCost: number;
  totalPrintTimeHours: number;
  effectiveFilamentWeightG: number;
  filamentCost: number;
  energyCost: number;
  energyKwhConsumed: number;
  energyCostPerHour: number;
  depreciationCost: number;
  maintenanceCost: number;
  machineTotalCost: number;
  prepLaborCost: number;
  postProcessLaborCost: number;
  totalLaborCost: number;
  extraCostsTotal: number;
  rawProductionCost: number;
  totalUnitCost: number;
  batchTotalCost: number;
  pricingModel: 'markup' | 'margin';
  markupPercent: number;
  markupMultiplier: number;
  markupAmount: number;
  basePriceWithMarkup: number;
  targetNetProfitDirect: number;
  suggestedDirectPixPrice: number;
  suggestedDirectCardPrice: number;
  suggestedShopeePrice: number;
  suggestedMercadoLivrePrice: number;
  mlListingType: 'classico' | 'premium';
  suggestedMercadoLivreClassicoPrice: number;
  suggestedMercadoLivrePremiumPrice: number;
  suggestedAmazonPrice?: number;
  profitInDirectPix: number;
  profitInShopee: number;
  profitInMercadoLivre: number;
  profitInMercadoLivreClassico: number;
  profitInMercadoLivrePremium: number;
  profitInAmazon?: number;
  channelViability: Record<PricingChannelKey, ChannelPricingViability>;
  hasAnyInfeasibleChannel: boolean;
}

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  password?: string;
  businessName?: string;
  username?: string;
  phone?: string;
  avatarUrl?: string;
  bio?: string;
  createdAt: string;
  lastLogin?: string;
  subscriptionStatus?: 'trial' | 'active' | 'expired';
  subscriptionPlan?: 'monthly' | 'annual';
  trialEndsAt?: string;
  subscriptionEndsAt?: string;
  role?: 'admin' | 'user';
}

export interface PaymentTransaction {
  id: string;
  userId: string;
  userEmail: string;
  userName: string;
  amount: number;
  plan: 'monthly' | 'annual';
  paymentMethod: 'pix' | 'card' | 'mercadolivre';
  gateway: 'mercadopago' | 'manual';
  status: 'approved' | 'pending' | 'rejected' | 'refunded';
  createdAt: string;
  gatewayPaymentId?: string;
  qrCode?: string;
  notes?: string;
}

export interface PaymentOrder {
  id: string;
  userId: string;
  userEmail: string;
  userName?: string;
  plan: 'monthly' | 'annual';
  amount: number;
  paymentMethod: 'pix' | 'card' | 'mercadopago_checkout_pro';
  status: 'pending' | 'approved' | 'rejected' | 'refunded' | 'cancelled';
  qrCode?: string;
  qrCodeBase64?: string;
  ticketUrl?: string;
  initPoint?: string;
  mercadoPagoPaymentId?: string;
  mercadoPagoPreferenceId?: string;
  createdAt: string;
  updatedAt: string;
  approvedAt?: string;
  failureReason?: string;
  isSandbox?: boolean;
}

export interface MercadoPagoConfig {
  publicKey: string;
  accessToken: string;
  isSandbox: boolean;
  webhookUrl: string;
  autoApproveInSandbox: boolean;
  collectorEmail?: string;
}

export type IntegrationPlatform = 'mercadolivre' | 'mercadopago';
export type IntegrationConnectionStatus = 'connected' | 'disconnected' | 'error' | 'expired';

export interface MercadoLivreCompetitorBenchmark {
  id: string;
  title: string;
  price: number;
  seller: string;
  permalink: string;
  salesEstimate: number;
  shippingFree: boolean;
  diffPercent: number; // e.g. +12% or -8%
}

export interface MercadoLivreListingAttribute {
  id: string;
  name: string;
  valueId?: string | null;
  valueName?: string | null;
  status?: 'complete' | 'missing' | 'warning';
  required?: boolean;
  recommendation?: string;
}

export interface SeoKeywordSuggestion {
  id?: string;
  keyword: string;
  target?: 'both' | 'ficha_tecnica' | 'titulo';
  searchVolume: 'Muito Alto' | 'Alto' | 'Médio' | 'Em Alta';
  competition: 'Baixa' | 'Média' | 'Alta';
  source?: 'Mercado Livre' | 'Google Search' | 'Ambos';
  indexingTarget?: 'mercadolivre' | 'google' | 'both';
  relevanceScore?: number; // 0 - 100
  recommendedPlacement: string;
  suggestedAction?: string;
  impact?: string;
  suggestedAttributeField?: string;
  suggestedAttributeValue?: string;
}

export interface MercadoLivreListingTechSpecsAnalysis {
  completenessPercent: number;
  filledCount: number;
  totalCount: number;
  requiredMissingCount: number;
  attributes: MercadoLivreListingAttribute[];
  seoKeywords: SeoKeywordSuggestion[];
  seoTitleProposal?: string;
  seoDescriptionKeywords?: string[];
  googleIndexingTips?: string[];
  mercadoLivreIndexingTips?: string[];
  proposedAttributes?: {
    fieldId: string;
    fieldName: string;
    currentValue: string;
    suggestedValue: string;
    reason: string;
  }[];
}

export interface MercadoLivreListingAnalysis {
  itemId: string;
  titleScore: number; // 0 - 100
  titleTips: string[];
  photosScore: number; // 0 - 100
  photosTips: string[];
  techSpecsScore: number; // 0 - 100
  techSpecsTips: string[];
  priceCompetitiveness: 'Abaixo' | 'Alinhado' | 'Acima' | 'Muito Alto';
  suggestedPrice: number;
  estimatedMarginPercent: number;
  competitors: MercadoLivreCompetitorBenchmark[];
  techSpecsAnalysis?: MercadoLivreListingTechSpecsAnalysis;
}

export interface ListingPayoutInfo {
  netAmount: number; // Valor líquido que você recebe por venda
  commissionRate: number; // % comissão do tipo de anúncio (ex: 0.17 = 17%)
  commissionAmount: number; // R$ valor retido pelo ML
  fixedFee: number; // R$ 6,00 fixa para produtos < R$ 79
  shippingCost: number; // R$ frete grátis pago pelo vendedor (quando >= R$ 79)
  estimatedCost3D: number; // Custo estimado de filamento, energia e depreciação 3D
  netProfitUnit: number; // Lucro líquido unitário (Você Recebe - Custo 3D)
  profitMarginPercent: number; // Margem líquida percentual sobre o preço
}

export interface ListingMetrics7Days {
  // Visitas
  visits: number;
  visitsPreviousMonth: number;
  visitsChangePercent: number;
  dailyVisitsCurrent: number[]; // 7 dias atuais
  dailyVisitsPrevious: number[]; // 7 dias mês anterior

  // Vendas
  salesUnits: number;
  salesUnitsPreviousMonth: number;
  salesChangePercent: number;
  dailySalesCurrent: number[]; // 7 dias atuais
  dailySalesPrevious: number[]; // 7 dias mês anterior
  revenue7Days: number;
  revenuePreviousMonth: number;

  // Conversão
  conversionRate: number; // % (vendas / visitas)
  conversionRatePreviousMonth: number; // %
  conversionRateDiffPp: number; // Diferença em pontos percentuais

  // Rentabilidade total do período (usada para ordenação do mais rentável para o menos)
  totalNetProfit7Days: number; // netProfitUnit * salesUnits
}

export interface ListingQualityInfo {
  score: number; // 0 - 100
  level: 'Profissional' | 'Padrão' | 'Básico';
  titleScore: number;
  photosScore: number;
  photosCount: number;
  techSpecsScore: number;
  techSpecsCompletenessPercent: number;
}

export interface ListingBuyingExperience {
  claimsRate: number; // % reclamações
  claimsStatus: 'excelente' | 'atencao' | 'critico';
  mediationRate: number; // % mediações
  delayedHandlingRate: number; // % atrasos no envio
  onTimeDeliveryPercent: number; // % envios no prazo
  averageRating: number; // ex: 4.9
  reviewsCount: number; // ex: 85
  buyerExperienceBadge: 'Excelente' | 'Bom' | 'Atenção Necessária';
}

export interface ListingRecommendationItem {
  category: 'seo' | 'preco' | 'ficha_tecnica' | 'foto' | 'logistica' | 'estoque';
  title: string;
  description: string;
  expectedImpact: string;
  priority: 'alta' | 'media' | 'baixa';
  suggestedActionLabel?: string;
}

export interface ListingStatusAndRecommendations {
  operationalStatus: 'Ativo' | 'Pausado' | 'Catálogo' | 'Sem Estoque';
  healthStatus: 'Alta Performance' | 'Oportunidade' | 'Risco de Perda';
  recommendations: ListingRecommendationItem[];
}

export interface MercadoLivreListing {
  id: string;
  title: string;
  price: number;
  currencyId: string;
  availableQuantity: number;
  soldQuantity: number;
  permalink: string;
  thumbnail: string;
  status: 'active' | 'paused' | 'closed';
  condition: 'new' | 'used' | 'reconditioned' | 'not_specified';
  conditionLabel: string; // "Novo", "Recondicionado", "Usado"
  listingTypeId: string;
  listingTypeLabel: string; // "Premium (Sem Juros)" ou "Clássico"
  categoryId: string;
  categoryName?: string;
  dateCreated: string;
  lastUpdated: string;
  freeShipping: boolean;
  description?: string;
  attributes?: MercadoLivreListingAttribute[];
  analysis?: MercadoLivreListingAnalysis;
  payout?: ListingPayoutInfo;
  metrics7Days?: ListingMetrics7Days;
  quality?: ListingQualityInfo;
  buyingExperience?: ListingBuyingExperience;
  statusAndRecommendations?: ListingStatusAndRecommendations;
  mlAccountId?: string;
  mlAccountNickname?: string;
  sku?: string;
}

export interface MercadoLivreConnectedAccount {
  accountId: string;
  nickname: string;
  email?: string;
  companyName?: string;
  cnpj?: string;
  city?: string;
  state?: string;
  siteId?: string;
  status: 'connected' | 'disconnected' | 'error' | 'expired';
  connectedAt: string;
  lastSync?: string;
  expiresAt?: string;
  itemCount: number; // Total de anúncios da conta no ML (ativos + pausados + encerrados)
  activeItemCount?: number;
  pausedItemCount?: number;
  closedItemCount?: number;
  totalItemCount?: number;
  authError?: string;
  reputationBadge?: string;
  reputationLevel?: string;
  completedSales?: number;
  claimsRate?: number;
  delayedRate?: number;
  cancellationsRate?: number;
  cancellationsValue?: number;
  canceledTransactions?: number;
  cancellationsLimitPercent?: number;
  isDefault?: boolean;
}

export interface IntegrationAccountInfo {
  id?: string | number;
  nickname?: string;
  email?: string;
  companyName?: string;
  cnpj?: string;
  city?: string;
  state?: string;
  reputationBadge?: string;
  reputationLevel?: string;
  completedSales?: number;
  claimsRate?: number;
  delayedRate?: number;
  cancellationsRate?: number;
  cancellationsValue?: number;
  canceledTransactions?: number;
  cancellationsLimitPercent?: number;
  siteId?: string;
  country?: string;
  isSandbox?: boolean;
  collectorId?: string | number;
  liveMode?: boolean;
}

export interface IntegrationStatusResponse {
  platform: IntegrationPlatform;
  status: IntegrationConnectionStatus;
  connectedAt?: string;
  lastSync?: string;
  expiresAt?: string;
  account?: IntegrationAccountInfo;
  errorMessage?: string;
  itemCount?: number;
  activeItemCount?: number;
  pausedItemCount?: number;
  totalItemCount?: number;
  hasRefreshToken?: boolean;
  isConfiguredInEnv?: boolean;
  connectedAccounts?: MercadoLivreConnectedAccount[];
  activeAccountId?: string;
}

export interface IntegrationsSummary {
  mercadolivre: IntegrationStatusResponse;
  mercadopago: IntegrationStatusResponse;
}

export interface MercadoLivreSellerReputation {
  levelId: string; // e.g. '5_green', '4_light_green', '3_yellow', '2_orange', '1_red'
  powerSellerStatus?: string | null; // e.g. 'platinum', 'gold', 'silver', null
  badge: string; // e.g. 'MercadoLíder Platinum', 'Reputação Verde'
  transactions: {
    total: number;
    completed: number;
    canceled: number;
    ratingsPositive?: number;
    ratingsNeutral?: number;
    ratingsNegative?: number;
  };
  metrics?: {
    salesSpeed?: string;
    claimsRate?: number;
    claimsValue?: number;
    delayedRate?: number;
    delayedValue?: number;
    cancellationsRate?: number;
    cancellationsValue?: number;
    cancellationsLimitPercent?: number;
  };
}

export interface MercadoLivreAccountOverview {
  id: number | string;
  nickname: string;
  email: string;
  companyName?: string;
  cnpj?: string;
  city?: string;
  state?: string;
  permalink?: string;
  sellerExperience?: string;
  userType?: string;
  registrationDate?: string;
  reputation: MercadoLivreSellerReputation;
  status: {
    siteStatus: string;
    canSell: boolean;
    canBuy: boolean;
    billingActive: boolean;
  };
}

export interface MercadoLivreOptimizationChange {
  listingId: string;
  listingTitle: string;
  thumbnail: string;
  field: 'title' | 'status' | 'price' | 'freeShipping' | 'attributes' | 'photos';
  fieldName: string;
  currentValue: any;
  suggestedValue: any;
  userValue: any; // User can edit before applying!
  reason: string;
  applied?: boolean;
}

export interface MercadoLivreImprovementAction {
  id: string;
  category: 'reputacao' | 'fotos' | 'titulos' | 'ficha_tecnica' | 'precos' | 'envios';
  priority: 'alta' | 'media' | 'baixa';
  title: string;
  description: string;
  impact: string;
  affectedListingsCount?: number;
  canAutoOptimize: boolean;
  changesPreview?: MercadoLivreOptimizationChange[];
}

export interface MercadoLivreAdminDashboardData {
  integrationStatus: {
    connected: boolean;
    status?: 'connected' | 'disconnected' | 'expired' | 'error';
    appTokenValid: boolean;
    lastChecked: string;
    mode: 'producao' | 'sandbox';
    clientId: string;
    reason?: string;
  };
  isDisconnected?: boolean;
  syncWarning?: string;
  account: MercadoLivreAccountOverview;
  activeAccountId?: string;
  connectedAccounts?: MercadoLivreConnectedAccount[];
  listingsSummary: {
    total: number;
    active: number;
    paused: number;
    closed: number;
    freeShippingCount: number;
    averagePrice: number;
    totalStockUnits: number;
    totalSoldHistorical: number;
    totalVisits?: number;
  };
  listings: MercadoLivreListing[];
  improvements: MercadoLivreImprovementAction[];
}

export interface MercadoPagoWebhookEvent {
  id: string;
  action: string;
  type: string;
  dataId: string;
  status: 'approved' | 'pending' | 'rejected' | 'refunded' | 'received';
  amount?: number;
  payerEmail?: string;
  receivedAt: string;
  rawPayload?: any;
}

export interface ListingPhotoAiAnalysis {
  analyzedImageUrl?: string;
  identifiedProduct: string;
  visualFeatures: string[];
  colorPalette: string[];
  perceivedQuality: string;
  detectedMaterial: string;
  backgroundCompliance: {
    isPureWhite: boolean;
    recommendation: string;
  };
  visualSeoKeywords: string[];
  photoImprovementTips: string[];
}

export interface GroundingCitationSource {
  title: string;
  url: string;
}

export interface GoogleLiveKeywordAudit {
  searchedTerms: string[];
  totalGoogleQueriesFound: number;
  bestSeoKeywords: Array<{
    keyword: string;
    source: 'Google Search Brasil' | 'Google Shopping' | 'Mercado Livre';
    relevanceToProduct: string;
    suggestedPlacement: 'Título' | 'Ficha Técnica' | 'Descrição';
    rankPosition: number;
  }>;
  googleSearchUrl?: string;
  groundingSources?: GroundingCitationSource[];
  groundingQueries?: string[];
}

export interface StructuredSeoKeywordItem {
  termo: string;
  intencao_busca: string;
  justificativa: string;
}

export interface StructuredSeoWeakAttributeItem {
  atributo: string;
  sugestao: string;
}

export interface StructuredSeoRulesAudit {
  palavras_chave_primarias: StructuredSeoKeywordItem[];
  palavras_chave_secundarias: StructuredSeoKeywordItem[];
  palavras_chave_cauda_longa: StructuredSeoKeywordItem[];
  titulo_otimizado_ml: string;
  descricao_otimizada_ml: string;
  atributos_faltando_ou_fracos: StructuredSeoWeakAttributeItem[];
  recomendacoes_ranqueamento_ml: string[];
  recomendacoes_ranqueamento_google: string[];
  resumo_score_seo: {
    nota_0_a_100: number;
    principais_gargalos: string[];
  };
}

export interface MercadoLivreRawCandidateItem {
  item_id: string;
  titulo: string;
  category_id?: string;
  atributos?: Array<{ id: string; name: string; value_name?: string }>;
  preco: number;
  condition?: string;
  sold_quantity?: number;
  reputacao_vendedor?: string;
  seller_nickname?: string;
  permalink?: string;
  thumbnail?: string;
  search_variation?: string;
}

export interface BuyerSearchVariationsResult {
  variacoes_busca: string[];
  candidatos_brutos?: MercadoLivreRawCandidateItem[];
  titulos_concorrentes?: string[];
  palavras_concorrentes?: string[];
}

export interface CompetitorValidationFilterParams {
  condition_aceito?: string;
  sold_quantity_minimo?: number;
  reputacao_minima?: string;
  limiar_similaridade?: number;
}

export interface ApprovedCompetitorItem {
  item_id: string;
  titulo: string;
  similaridade_score: number;
  nota_final: number;
  motivo_inclusao: string;
  preco?: number;
  sold_quantity?: number;
  category_id?: string;
  permalink?: string;
  thumbnail?: string;
  reputacao_vendedor?: any;
}

export interface DiscardedCompetitorItem {
  item_id: string;
  titulo: string;
  motivo_descarte: 'categoria_incompativel' | 'abaixo_do_criterio_qualidade' | 'baixa_similaridade_semantica' | string;
  detalhe_descarte?: string;
}

export interface CompetitorValidationResult {
  categoria_do_produto_alvo_validada: boolean;
  concorrentes_aprovados: ApprovedCompetitorItem[];
  concorrentes_descartados: DiscardedCompetitorItem[];
}

export interface MercadoLivreAiListingAudit {
  overallScore: number;
  scoreLabel: 'Excelente' | 'Bom' | 'Oportunidade Alta' | 'Crítico';
  executiveSummary: string;
  isAiGenerated?: boolean;
  aiEngine?: string;
  strengths: string[];
  criticalWeaknesses: string[];
  photoAnalysis?: ListingPhotoAiAnalysis;
  googleLiveKeywordAudit?: GoogleLiveKeywordAudit;
  seoRulesAudit?: StructuredSeoRulesAudit;
  buyerSearchVariations?: string[];
  candidateCompetitors?: MercadoLivreRawCandidateItem[];
  competitorValidation?: CompetitorValidationResult;
  competitorContext?: {
    titulos_concorrentes: string[];
    palavras_concorrentes: string[];
  };
  titleOptimization: {
    currentTitle: string;
    optimizedTitle: string;
    whyBetter: string;
    characterCount: number;
    recommendedKeywords: string[];
  };
  descriptionOptimization: {
    suggestedDescription: string;
    keySellingPoints: string[];
    technicalHighlights: string[];
    careInstructions: string;
  };
  highImpactKeywords: Array<{
    keyword: string;
    intent: string;
    volume: 'Alto' | 'Médio' | 'Muito Alto';
    whereToUse: 'Título' | 'Ficha Técnica' | 'Descrição' | 'Geral';
    estimatedImpact: string;
  }>;
  techSpecsRecommendations: Array<{
    attributeName: string;
    suggestedValue: string;
    reason: string;
    priority: 'alta' | 'media';
  }>;
  photoStrategy: Array<{
    stepNumber: number;
    title: string;
    recommendation: string;
    importance: string;
  }>;
  pricingAndProfitStrategy: {
    currentPrice: number;
    suggestedPriceAction: string;
    bundleOpportunity: string;
    marginAdvice: string;
  };
  actionableChecklist: Array<{
    id: string;
    title: string;
    category: string;
    impact: string;
    priority: 'alta' | 'media' | 'baixa';
    isApplied?: boolean;
  }>;
  estimatedImpact: {
    visitsIncreasePercent: number;
    conversionRateIncreasePp: number;
    revenueGrowthPotential: string;
  };
}

// ==========================================
// ERP / INVENTORY DASHBOARD TYPES (MERCADO LIVRE LINKED)
// ==========================================
export type StockMovementType = 'entry_production' | 'sale_ml' | 'manual_adjustment' | 'loss_defect';

export interface StockMovement {
  id: string;
  productId: string;
  sku?: string;
  productSku?: string;
  type: StockMovementType;
  quantity: number; // positive for entries, negative for sales/losses
  previousStock: number;
  newStock: number;
  reason: string;
  orderIdMl?: string;
  mlAccountId?: string;
  mlAccountNickname?: string;
  unitCostR$?: number;
  salePriceR$?: number;
  mlFeeR$?: number;
  netProfitR$?: number;
  createdAt: string; // ISO string
}

export interface InventoryProduct {
  id: string;
  title: string;
  mlbId?: string; // Mercado Livre Item ID (e.g. MLB_EXEMPLO)
  sku: string;
  mlAccountId?: string; // ID of the Mercado Livre account (e.g. '')
  mlAccountNickname?: string; // Nickname of the Mercado Livre store (e.g. 'Loja')
  thumbnail?: string;
  permalink?: string;
  variation?: string; // e.g. "Preto Fosco", "Branco Silk"
  currentStock: number;
  minStockAlert: number;
  reservedStock?: number; // In separation or waiting dispatch
  unitCostR$: number; // Estimated 3D printing cost + packaging
  mlSalePriceR$: number; // Current selling price on Mercado Livre
  listingType?: 'classico' | 'premium';
  sales30Days?: number; // Sales velocity
  status: 'active' | 'paused' | 'archived';
  category?: string;
  notes?: string;

  // Mercado Livre Equivalent Editable Fields
  condition?: 'new' | 'used' | 'reconditioned' | 'not_specified';
  freeShipping?: boolean;
  description?: string;
  brand?: string;
  model?: string;
  material?: string;
  manufacturingLeadDays?: number; // Prazo de disponibilidade de estoque (0 = pronta entrega)
  warrantyType?: string; // 'Garantia do vendedor' | 'Garantia de fábrica' | 'Sem garantia'
  warrantyTime?: string; // '30 dias', '90 dias', '1 ano'
  dimensions?: string; // e.g. '15 x 10 x 8 cm'
  weightGrams?: number; // e.g. 180 (em gramas)
  gtin?: string; // Código de barras universal / EAN / GTIN

  createdAt: string;
  updatedAt: string;
}

export interface InventoryNotificationSettings {
  emailNotificationsEnabled: boolean;
  notificationEmail: string;
  alertOnOutOfStock: boolean;
  alertOnLowStock: boolean;
  frequency: 'immediate' | 'daily_summary';
  lastAlertSentAt?: string;
}

export interface StockAlertLog {
  id: string;
  productId: string;
  productSku: string;
  productTitle: string;
  stockLevel: number;
  minStockAlert: number;
  recipientEmail: string;
  status: 'sent' | 'simulated' | 'failed';
  message: string;
  timestamp: string;
}

export interface MercadoLivreBotCategoryField {
  id: string;
  name: string;
  visibility: 'aparente' | 'oculto';
  isHidden: boolean;
  required: boolean;
  catalogRequired: boolean;
  readOnly: boolean;
  variationAttribute: boolean;
  multivalued: boolean;
  valueType: string;
  defaultUnit?: string;
  allowedUnits?: string[];
  allowedValues?: { id: string; name: string }[];
  groupId?: string;
  groupName?: string;
  currentValue: string;
  isFilled: boolean;
  botSuggestedValue: string;
  semanticSuggestions?: string[];
  semanticReason?: string;
  indexingPriority: 'critica' | 'alta' | 'media' | 'informativa';
  whatIsMissingExplanation: string;
  indexingImpact: string;
}

export interface MercadoLivreBotListingAudit {
  listingId: string;
  accountId: string;
  accountNickname: string;
  thumbnail: string;
  pictures?: string[];
  permalink: string;
  price: number;
  sku: string;
  title: string;
  botSuggestedTitle: string;
  titleCharCount: number;
  titleMissingKeywords: string[];
  titleDiagnostic: string;
  titleSemanticProfile?: {
    coreProduct: string;
    detectedBrand: string;
    detectedModel: string;
    detectedSpecsAndMeasures: string[];
    semanticKeywordsFromTitle: string[];
    marketSearchBestWords: string[];
  };
  videoCommercialDefaultBrief?: {
    productName: string;
    realFeatures: string;
    provenBenefits: string;
    productUsage: string;
    realPurpose: string;
    singleFeatureHighlight: string;
    singleBenefitHighlight: string;
  };
  description: string;
  botSuggestedDescription: string;
  hasDescription: boolean;
  descriptionCharCount: number;
  descriptionDiagnostic: string;
  categoryId: string;
  categoryName: string;
  categoryPath: string;
  totalCategoryFields: number;
  filledTotalCount: number;
  missingTotalCount: number;
  apparentFieldsCount: number;
  apparentFilledCount: number;
  apparentMissingCount: number;
  hiddenFieldsCount: number;
  hiddenFilledCount: number;
  hiddenMissingCount: number;
  actionableMissingCount: number;
  indexingScore: number;
  missingFieldsSummary: Array<{
    fieldId: string;
    fieldName: string;
    visibility: 'aparente' | 'oculto';
    priority: 'critica' | 'alta' | 'media';
    whatIsMissing: string;
    suggestedValue: string;
    semanticSuggestions?: string[];
    impact: string;
  }>;
  fields: MercadoLivreBotCategoryField[];
}

export interface MercadoLivreBotStoreScanItem {
  listingId: string;
  title: string;
  thumbnail: string;
  sku: string;
  price: number;
  status: string;
  categoryId: string;
  categoryName: string;
  indexingScore: number;
  totalCategoryFields: number;
  filledTotalCount: number;
  missingTotalCount: number;
  apparentFieldsCount: number;
  apparentFilledCount: number;
  apparentMissingCount: number;
  hiddenFieldsCount: number;
  hiddenFilledCount: number;
  hiddenMissingCount: number;
  hasDescription: boolean;
  descriptionCharCount: number;
  titleCharCount: number;
  topMissingFields: Array<{
    id: string;
    name: string;
    visibility: 'aparente' | 'oculto';
    suggestedValue: string;
  }>;
}
