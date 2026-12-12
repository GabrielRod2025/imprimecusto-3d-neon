import {
  ProjectInput,
  Printer,
  Filament,
  CostBreakdownResult,
  PricingChannelKey,
  ChannelPricingViability,
} from '../types';

export const MARKETPLACE_FEE_RULES = {
  directPix: { commissionRate: 0, fixedFee: 0, label: 'Venda Direta (Pix)' },
  directCard: { commissionRate: 0.035, fixedFee: 0, label: 'Venda Direta (Cartão)' },
  shopee: { commissionRate: 0.20, fixedFee: 4.00, label: 'Shopee Brasil' },
  mercadoLivreClassico: {
    commissionRate: 0.14,
    fixedFeeBelow79: 6.00,
    freeShippingFeeAtOrAbove79: 19.50,
    freeShippingThreshold: 79.0,
    label: 'Mercado Livre (Clássico)',
  },
  mercadoLivrePremium: {
    commissionRate: 0.19,
    fixedFeeBelow79: 6.00,
    freeShippingFeeAtOrAbove79: 19.50,
    freeShippingThreshold: 79.0,
    label: 'Mercado Livre (Premium)',
  },
  amazon: { commissionRate: 0.15, fixedFee: 3.50, label: 'Amazon Brasil' },
} as const;

export function getMercadoLivreFixedOrShippingFee(salePrice: number): number {
  return salePrice < MARKETPLACE_FEE_RULES.mercadoLivreClassico.freeShippingThreshold
    ? MARKETPLACE_FEE_RULES.mercadoLivreClassico.fixedFeeBelow79
    : MARKETPLACE_FEE_RULES.mercadoLivreClassico.freeShippingFeeAtOrAbove79;
}

export interface SimulatedChannelResult {
  salePrice: number;
  commissionAmount: number;
  fixedOrShippingFee: number;
  totalPlatformFee: number;
  taxAmount: number;
  netPayout: number;
  netProfit: number;
  netMarginPercent: number;
}

/**
 * Shared simulation math used by MarketplaceSimulator and tests so it matches calculateCosts 1:1.
 */
export function simulateChannelAtPrice(
  channel: PricingChannelKey,
  salePrice: number,
  totalUnitCost: number,
  taxPercent: number
): SimulatedChannelResult {
  const safePrice = Math.max(0, Number(salePrice) || 0);
  const safeCost = Math.max(0, Number(totalUnitCost) || 0);
  const safeTaxRate = Math.max(0, Number(taxPercent) || 0) / 100;

  let commissionRate = 0;
  let fixedOrShippingFee = 0;

  switch (channel) {
    case 'directPix':
      commissionRate = MARKETPLACE_FEE_RULES.directPix.commissionRate;
      fixedOrShippingFee = MARKETPLACE_FEE_RULES.directPix.fixedFee;
      break;
    case 'directCard':
      commissionRate = MARKETPLACE_FEE_RULES.directCard.commissionRate;
      fixedOrShippingFee = MARKETPLACE_FEE_RULES.directCard.fixedFee;
      break;
    case 'shopee':
      commissionRate = MARKETPLACE_FEE_RULES.shopee.commissionRate;
      fixedOrShippingFee = MARKETPLACE_FEE_RULES.shopee.fixedFee;
      break;
    case 'mercadoLivreClassico':
      commissionRate = MARKETPLACE_FEE_RULES.mercadoLivreClassico.commissionRate;
      fixedOrShippingFee = getMercadoLivreFixedOrShippingFee(safePrice);
      break;
    case 'mercadoLivrePremium':
      commissionRate = MARKETPLACE_FEE_RULES.mercadoLivrePremium.commissionRate;
      fixedOrShippingFee = getMercadoLivreFixedOrShippingFee(safePrice);
      break;
    case 'amazon':
      commissionRate = MARKETPLACE_FEE_RULES.amazon.commissionRate;
      fixedOrShippingFee = MARKETPLACE_FEE_RULES.amazon.fixedFee;
      break;
  }

  const commissionAmount = safePrice * commissionRate;
  const totalPlatformFee = commissionAmount + fixedOrShippingFee;
  const taxAmount = safePrice * safeTaxRate;
  const netPayout = safePrice - totalPlatformFee - taxAmount;
  const netProfit = netPayout - safeCost;
  const netMarginPercent = safePrice > 0 ? (netProfit / safePrice) * 100 : 0;

  return {
    salePrice: safePrice,
    commissionAmount,
    fixedOrShippingFee,
    totalPlatformFee,
    taxAmount,
    netPayout,
    netProfit,
    netMarginPercent,
  };
}

function evaluateChannelViability(
  channelLabel: string,
  pricingModel: 'markup' | 'margin',
  marginPercent: number,
  taxPercent: number,
  commissionPercent: number
): ChannelPricingViability {
  const effectiveMarginPct = pricingModel === 'margin' ? marginPercent : 0;
  const totalDeductionsPercent = Number((effectiveMarginPct + taxPercent + commissionPercent).toFixed(6));
  const divisor = Number(((100 - totalDeductionsPercent) / 100).toFixed(8));
  const maxFeasibleMarginPercent = Math.max(0, Number((100 - taxPercent - commissionPercent).toFixed(2)));
  const viable = divisor > 0;

  if (!viable) {
    const breakdown =
      pricingModel === 'margin'
        ? `margem alvo (${marginPercent.toFixed(1)}%) + imposto (${taxPercent.toFixed(1)}%) + comissão (${commissionPercent.toFixed(1)}%) = ${totalDeductionsPercent.toFixed(1)}% (≥ 100%)`
        : `imposto (${taxPercent.toFixed(1)}%) + comissão (${commissionPercent.toFixed(1)}%) = ${totalDeductionsPercent.toFixed(1)}% (≥ 100%)`;

    const maxHint =
      pricingModel === 'margin'
        ? maxFeasibleMarginPercent > 0
          ? ` Reduza a margem alvo para menos de ${maxFeasibleMarginPercent.toFixed(1)}%.`
          : ' Imposto + comissão já atingem ou superam 100%.'
        : ' Reduza o imposto informado.';

    return {
      viable: false,
      divisor,
      totalDeductionsPercent,
      maxFeasibleMarginPercent,
      reason: `Inviável em ${channelLabel}: ${breakdown}.${maxHint}`,
    };
  }

  return {
    viable: true,
    divisor,
    totalDeductionsPercent,
    maxFeasibleMarginPercent,
  };
}

export function calculateCosts(
  project: ProjectInput,
  printer?: Printer,
  filament?: Filament
): CostBreakdownResult {
  // Safe fallbacks
  const safePrinter: Printer = printer || {
    id: 'default',
    name: 'Impressora Padrão',
    powerWatts: 200,
    purchasePriceR$: 2000,
    lifespanHours: 4000,
    maintenanceCostPerHourR$: 0.70,
  };

  const safeFilament: Filament = filament || {
    id: 'default',
    name: 'Filamento Padrão',
    type: 'PLA',
    spoolWeightG: 1000,
    spoolPriceR$: 100,
  };

  const piecesPerBed = Math.max(1, project.piecesPerBed || 1);

  // Slicer total inputs for the entire print bed
  const bedPrintTimeHours = Math.max(0, project.printTimeHours + (project.printTimeMinutes / 60));
  const failureMultiplier = 1 + (Math.max(0, project.failureRatePercent) / 100);
  const bedEffectiveFilamentWeightG = Math.max(0, project.filamentUsedGrams) * failureMultiplier;

  // 1. Filament cost (total da mesa fatiada)
  const spoolPrice = (project.customFilamentPriceR$ !== undefined && project.customFilamentPriceR$ !== null && project.customFilamentPriceR$ >= 0)
    ? Number(project.customFilamentPriceR$)
    : safeFilament.spoolPriceR$;
  const spoolWeight = (project.customSpoolWeightG !== undefined && project.customSpoolWeightG !== null && project.customSpoolWeightG > 0)
    ? Number(project.customSpoolWeightG)
    : (safeFilament.spoolWeightG || 1000);

  const bedFilamentCost = (bedEffectiveFilamentWeightG / Math.max(1, spoolWeight)) * spoolPrice;

  // 2. Energy cost (total da mesa fatiada)
  const bedEnergyKwhConsumed = (safePrinter.powerWatts / 1000) * bedPrintTimeHours;
  const bedEnergyCost = bedEnergyKwhConsumed * Math.max(0, project.energyCostKwh);
  const energyCostPerHour = (safePrinter.powerWatts / 1000) * Math.max(0, project.energyCostKwh);

  // 3. Machine wear & depreciation (inserido manualmente pelo usuário por peça impressa)
  const depreciationCost = (project.customDepreciationCostR$ !== undefined && project.customDepreciationCostR$ !== null && project.customDepreciationCostR$ >= 0)
    ? Number(project.customDepreciationCostR$)
    : 0;
  const depreciationCostTotal = depreciationCost * piecesPerBed;
  const bedMachineTotalCost = depreciationCostTotal;
  const bedProductionCost = bedFilamentCost + bedEnergyCost + bedMachineTotalCost;

  // =========================================================================
  // VALORES UNITÁRIOS (Valor total utilizado no fatiador DIVIDIDO por peça impressa)
  // =========================================================================
  const totalPrintTimeHours = bedPrintTimeHours / piecesPerBed;
  const effectiveFilamentWeightG = bedEffectiveFilamentWeightG / piecesPerBed;
  const filamentCost = bedFilamentCost / piecesPerBed;
  const energyCost = bedEnergyCost / piecesPerBed;
  const energyKwhConsumed = bedEnergyKwhConsumed / piecesPerBed;
  const maintenanceCost = 0;
  const machineTotalCost = depreciationCost;
  const rawProductionCost = bedProductionCost / piecesPerBed;

  // 4. Labor cost
  const prepHours = Math.max(0, project.prepTimeMinutes) / 60;
  const postHours = Math.max(0, project.postProcessTimeMinutes) / 60;
  const prepLaborCost = prepHours * Math.max(0, project.hourlyLaborRateR$);
  const postProcessLaborCost = postHours * Math.max(0, project.hourlyLaborRateR$);
  const totalLaborCost = prepLaborCost + postProcessLaborCost;

  // 5. Extra materials & packaging
  const extraCostsTotal = (project.extraCosts || []).reduce((acc, item) => acc + (Number(item.costR$) || 0), 0);

  // Totals
  const totalUnitCost = rawProductionCost + totalLaborCost + extraCostsTotal;
  const batchQty = Math.max(1, project.batchQuantity || 1);
  const batchTotalCost = totalUnitCost * batchQty;

  // Pricing calculations (sem clamps artificiais que mascarem margem inviável ou distorçam divisor < 0.05)
  const pricingModel: 'markup' | 'margin' = (project.pricingModel || 'markup') === 'markup' ? 'markup' : 'margin';
  const isMarkup = pricingModel === 'markup';
  const markupPercent = Math.max(0, Number(project.markupPercent ?? 100) || 0);
  const markupMultiplier = 1 + (markupPercent / 100);
  const rawDesiredMarginPercent =
    project.desiredProfitMarginPercent !== undefined && project.desiredProfitMarginPercent !== null
      ? Number(project.desiredProfitMarginPercent)
      : 45;
  const marginPercent = Math.max(0, isFinite(rawDesiredMarginPercent) ? rawDesiredMarginPercent : 0);
  const marginFraction = marginPercent / 100;

  const rawTaxPercent =
    project.taxPercent !== undefined && project.taxPercent !== null
      ? Number(project.taxPercent)
      : 0;
  const taxPercent = Math.max(0, isFinite(rawTaxPercent) ? rawTaxPercent : 0);
  const taxFraction = taxPercent / 100;

  // Evaluate mathematical viability per channel strictly without masking divisor <= 0 or clamping 0 < divisor < 0.05
  const channelViability: Record<PricingChannelKey, ChannelPricingViability> = {
    directPix: evaluateChannelViability(
      MARKETPLACE_FEE_RULES.directPix.label,
      pricingModel,
      marginPercent,
      taxPercent,
      MARKETPLACE_FEE_RULES.directPix.commissionRate * 100
    ),
    directCard: evaluateChannelViability(
      MARKETPLACE_FEE_RULES.directCard.label,
      pricingModel,
      marginPercent,
      taxPercent,
      MARKETPLACE_FEE_RULES.directCard.commissionRate * 100
    ),
    shopee: evaluateChannelViability(
      MARKETPLACE_FEE_RULES.shopee.label,
      pricingModel,
      marginPercent,
      taxPercent,
      MARKETPLACE_FEE_RULES.shopee.commissionRate * 100
    ),
    mercadoLivreClassico: evaluateChannelViability(
      MARKETPLACE_FEE_RULES.mercadoLivreClassico.label,
      pricingModel,
      marginPercent,
      taxPercent,
      MARKETPLACE_FEE_RULES.mercadoLivreClassico.commissionRate * 100
    ),
    mercadoLivrePremium: evaluateChannelViability(
      MARKETPLACE_FEE_RULES.mercadoLivrePremium.label,
      pricingModel,
      marginPercent,
      taxPercent,
      MARKETPLACE_FEE_RULES.mercadoLivrePremium.commissionRate * 100
    ),
    amazon: evaluateChannelViability(
      MARKETPLACE_FEE_RULES.amazon.label,
      pricingModel,
      marginPercent,
      taxPercent,
      MARKETPLACE_FEE_RULES.amazon.commissionRate * 100
    ),
  };

  const hasAnyInfeasibleChannel = Object.values(channelViability).some((v) => !v.viable);

  const mlListingType = project.mlListingType || 'classico';
  const numeratorBase = isMarkup ? totalUnitCost * markupMultiplier : totalUnitCost;

  const targetNetProfitDirect = isMarkup
    ? numeratorBase - totalUnitCost
    : marginFraction < 1
    ? totalUnitCost * (marginFraction / (1 - marginFraction))
    : 0;

  // 1. Direct PIX (0% comissão, apenas imposto)
  const suggestedDirectPixPrice = channelViability.directPix.viable
    ? numeratorBase / channelViability.directPix.divisor
    : 0;
  const profitInDirectPix = channelViability.directPix.viable
    ? suggestedDirectPixPrice * (1 - taxFraction) - totalUnitCost
    : 0;

  // 2. Direct Card / Link de Pagamento (3.5% gateway)
  const suggestedDirectCardPrice = channelViability.directCard.viable
    ? numeratorBase / channelViability.directCard.divisor
    : 0;

  // 3. Shopee (20% comissão + R$ 4,00 taxa fixa)
  const shopeeCommission = MARKETPLACE_FEE_RULES.shopee.commissionRate;
  const shopeeFixed = MARKETPLACE_FEE_RULES.shopee.fixedFee;
  const suggestedShopeePrice = channelViability.shopee.viable
    ? (numeratorBase + shopeeFixed) / channelViability.shopee.divisor
    : 0;
  const profitInShopee = channelViability.shopee.viable
    ? suggestedShopeePrice * (1 - shopeeCommission - taxFraction) - shopeeFixed - totalUnitCost
    : 0;

  // 4. Mercado Livre (Clássico 14% vs Premium 19% + R$ 6,00 se < R$ 79 ou R$ 19,50 frete grátis se >= R$ 79)
  // 4.1 Clássico
  const mlCommissionClassico = MARKETPLACE_FEE_RULES.mercadoLivreClassico.commissionRate;
  let suggestedMercadoLivreClassicoPrice = 0;
  let profitInMercadoLivreClassico = 0;
  if (channelViability.mercadoLivreClassico.viable) {
    let mlFixedClassico: number = MARKETPLACE_FEE_RULES.mercadoLivreClassico.fixedFeeBelow79;
    let estMLClassico = (numeratorBase + mlFixedClassico) / channelViability.mercadoLivreClassico.divisor;
    if (estMLClassico >= MARKETPLACE_FEE_RULES.mercadoLivreClassico.freeShippingThreshold) {
      mlFixedClassico = MARKETPLACE_FEE_RULES.mercadoLivreClassico.freeShippingFeeAtOrAbove79;
      estMLClassico = (numeratorBase + mlFixedClassico) / channelViability.mercadoLivreClassico.divisor;
    }
    suggestedMercadoLivreClassicoPrice = estMLClassico;
    profitInMercadoLivreClassico =
      suggestedMercadoLivreClassicoPrice * (1 - mlCommissionClassico - taxFraction) -
      mlFixedClassico -
      totalUnitCost;
  }

  // 4.2 Premium
  const mlCommissionPremium = MARKETPLACE_FEE_RULES.mercadoLivrePremium.commissionRate;
  let suggestedMercadoLivrePremiumPrice = 0;
  let profitInMercadoLivrePremium = 0;
  if (channelViability.mercadoLivrePremium.viable) {
    let mlFixedPremium: number = MARKETPLACE_FEE_RULES.mercadoLivrePremium.fixedFeeBelow79;
    let estMLPremium = (numeratorBase + mlFixedPremium) / channelViability.mercadoLivrePremium.divisor;
    if (estMLPremium >= MARKETPLACE_FEE_RULES.mercadoLivrePremium.freeShippingThreshold) {
      mlFixedPremium = MARKETPLACE_FEE_RULES.mercadoLivrePremium.freeShippingFeeAtOrAbove79;
      estMLPremium = (numeratorBase + mlFixedPremium) / channelViability.mercadoLivrePremium.divisor;
    }
    suggestedMercadoLivrePremiumPrice = estMLPremium;
    profitInMercadoLivrePremium =
      suggestedMercadoLivrePremiumPrice * (1 - mlCommissionPremium - taxFraction) -
      mlFixedPremium -
      totalUnitCost;
  }

  const suggestedMercadoLivrePrice =
    mlListingType === 'premium' ? suggestedMercadoLivrePremiumPrice : suggestedMercadoLivreClassicoPrice;
  const profitInMercadoLivre =
    mlListingType === 'premium' ? profitInMercadoLivrePremium : profitInMercadoLivreClassico;

  // 5. Amazon (15% comissão + R$ 3,50 taxa fixa)
  const amazonCommission = MARKETPLACE_FEE_RULES.amazon.commissionRate;
  const amazonFixed = MARKETPLACE_FEE_RULES.amazon.fixedFee;
  const suggestedAmazonPrice = channelViability.amazon.viable
    ? (numeratorBase + amazonFixed) / channelViability.amazon.divisor
    : 0;
  const profitInAmazon = channelViability.amazon.viable
    ? suggestedAmazonPrice * (1 - amazonCommission - taxFraction) - amazonFixed - totalUnitCost
    : 0;

  const markupAmount = isMarkup ? totalUnitCost * (markupPercent / 100) : targetNetProfitDirect;
  const basePriceWithMarkup = totalUnitCost + markupAmount;

  return {
    piecesPerBed,
    bedPrintTimeHours,
    bedEffectiveFilamentWeightG,
    bedFilamentCost,
    bedEnergyCost,
    bedMachineTotalCost,
    bedProductionCost,
    totalPrintTimeHours,
    effectiveFilamentWeightG,
    filamentCost,
    energyCost,
    energyKwhConsumed,
    energyCostPerHour,
    depreciationCost,
    maintenanceCost,
    machineTotalCost,
    prepLaborCost,
    postProcessLaborCost,
    totalLaborCost,
    extraCostsTotal,
    rawProductionCost,
    totalUnitCost,
    batchTotalCost,
    pricingModel,
    markupPercent,
    markupMultiplier,
    markupAmount,
    basePriceWithMarkup,
    targetNetProfitDirect,
    suggestedDirectPixPrice,
    suggestedDirectCardPrice,
    suggestedShopeePrice,
    suggestedMercadoLivrePrice,
    mlListingType,
    suggestedMercadoLivreClassicoPrice,
    suggestedMercadoLivrePremiumPrice,
    suggestedAmazonPrice,
    profitInDirectPix,
    profitInShopee,
    profitInMercadoLivre,
    profitInMercadoLivreClassico,
    profitInMercadoLivrePremium,
    profitInAmazon,
    channelViability,
    hasAnyInfeasibleChannel,
  };
}

export function formatCurrency(value: number): string {
  if (isNaN(value) || !isFinite(value)) return 'R$ 0,00';
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
  }).format(value);
}

export function formatPercent(value: number): string {
  return `${(value || 0).toFixed(1)}%`;
}

export function formatHoursMinutes(decimalHours: number): string {
  if (isNaN(decimalHours) || decimalHours <= 0) return '0 min';
  const totalMinutes = Math.round(decimalHours * 60);
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  if (h === 0) return `${m}min`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}min`;
}
