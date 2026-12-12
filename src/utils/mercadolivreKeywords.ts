import { MercadoLivreListingAttribute } from '../types.js';

/**
 * Portuguese stop-words to discard when analyzing ad titles and product names.
 */
const STOP_WORDS = new Set([
  'de', 'da', 'do', 'das', 'dos', 'em', 'no', 'na', 'nos', 'nas',
  'para', 'pra', 'com', 'sem', 'por', 'pelo', 'pela', 'pelos', 'pelas',
  'a', 'o', 'as', 'os', 'um', 'uma', 'uns', 'umas', 'e', 'ou', 'se',
  'ao', 'aos', 'à', 'às', 'que', 'qual', 'sob', 'sobre', 'entre'
]);

function capitalizeWord(word: string): string {
  const upper = word.toUpperCase();
  if (['3D', 'PLA', 'PETG', 'ABS', 'LED', 'USB', 'RGB', 'EAN', 'GTIN', 'FDM', 'RESINA', 'BIVOLT', 'PRO', 'MAX'].includes(upper)) {
    return upper;
  }
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}

export function formatKeywordTitleCase(phrase: string): string {
  return phrase
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map(capitalizeWord)
    .join(' ');
}

/**
 * Extracts the primary product name from attributes or from the core noun phrase of the ad title.
 */
export function extractProductNameFromListing(
  title: string,
  attributes?: MercadoLivreListingAttribute[]
): string {
  // 1. Look in attributes: MODEL or BRAND or PRODUCT
  const modelAttr = attributes?.find(
    (a) => a.id === 'MODEL' || a.name?.toLowerCase().includes('modelo')
  )?.valueName;

  if (modelAttr && modelAttr.trim().length >= 3) {
    // Remove trailing dimensions like "20cm" or pure numbers
    const cleanedModel = modelAttr.replace(/\b\d+\s*(cm|mm|m)\b/gi, '').trim();
    if (cleanedModel.length >= 3) {
      return formatKeywordTitleCase(cleanedModel);
    }
  }

  // 2. Extract leading noun-phrase from ad title
  const cleanTokens = (title || '')
    .replace(/[^\w\sáéíóúâêîôûãõçÁÉÍÓÚÂÊÎÔÛÃÕÇ-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 0);

  const nonStop = cleanTokens.filter((w) => !STOP_WORDS.has(w.toLowerCase()));

  if (nonStop.length >= 2) {
    return formatKeywordTitleCase(`${nonStop[0]} ${nonStop[1]}`);
  } else if (nonStop.length === 1) {
    return formatKeywordTitleCase(nonStop[0]);
  }

  return 'Produto 3D';
}

/**
 * Extracts incorporated keywords that are strictly related to the ad title itself
 * and the product name.
 */
export function extractIncorporatedKeywordsFromListing(
  title: string,
  optimizedTitle?: string,
  attributes?: MercadoLivreListingAttribute[]
): string[] {
  const rawTitle = (title || '').trim();
  const optTitle = (optimizedTitle || '').trim();
  const combinedTitles = `${rawTitle} ${optTitle}`.trim();

  if (!rawTitle) return [];

  const productName = extractProductNameFromListing(rawTitle, attributes);
  const titleTokens = rawTitle
    .replace(/[^\w\sáéíóúâêîôûãõçÁÉÍÓÚÂÊÎÔÛÃÕÇ-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 0);

  const nonStopTitleWords = titleTokens.filter(
    (w) => !STOP_WORDS.has(w.toLowerCase()) && w.length > 1
  );

  const keywordsMap = new Map<string, number>();

  const addKw = (phrase: string, weight: number) => {
    const formatted = formatKeywordTitleCase(phrase);
    if (!formatted || formatted.length < 3) return;
    const key = formatted.toLowerCase();
    const existing = keywordsMap.get(key) || 0;
    if (weight > existing) {
      keywordsMap.set(key, weight);
    }
  };

  // 1. Core Product Name (highest priority)
  if (productName && productName.length >= 3) {
    addKw(productName, 100);
  }

  // 2. Product Name + 3D / Material (if present in ad title or attributes)
  const has3D = /\b3d\b/i.test(combinedTitles);
  const materialMatch = combinedTitles.match(/\b(pla|petg|abs|resina|silk|led|bivolt|articulado|ergon[oô]mico)\b/gi);
  const uniqueMaterials = Array.from(new Set((materialMatch || []).map((m) => m.toLowerCase())));

  if (has3D && productName) {
    addKw(`${productName} 3D`, 95);
  }

  for (const mat of uniqueMaterials) {
    if (productName) {
      addKw(`${productName} ${mat.toUpperCase()}`, 90);
    }
  }

  // 3. Significant 2-word combinations directly extracted from the ad title
  for (let i = 0; i < nonStopTitleWords.length - 1; i++) {
    const w1 = nonStopTitleWords[i];
    const w2 = nonStopTitleWords[i + 1];
    if (w1.length >= 3 && w2.length >= 3) {
      const bigram = `${w1} ${w2}`;
      if (bigram.toLowerCase() !== productName.toLowerCase()) {
        addKw(bigram, 85);
      }
    }
  }

  // 4. Meaningful phrases linking Product Name with subsequent modifiers from the title
  if (nonStopTitleWords.length >= 3) {
    const mainNoun = nonStopTitleWords[0];
    for (let i = 2; i < Math.min(nonStopTitleWords.length, 5); i++) {
      const modifier = nonStopTitleWords[i];
      if (modifier.length >= 3 && !modifier.match(/^(3d|pla|petg|abs)$/i)) {
        addKw(`${mainNoun} ${modifier}`, 80);
      }
    }
  }

  // 5. If optimizedTitle is provided, incorporate any newly introduced relevant terms that fit the ad
  if (optTitle && optTitle.toLowerCase() !== rawTitle.toLowerCase()) {
    const optTokens = optTitle
      .replace(/[^\w\sáéíóúâêîôûãõçÁÉÍÓÚÂÊÎÔÛÃÕÇ-]/g, ' ')
      .split(/\s+/)
      .filter((w) => !STOP_WORDS.has(w.toLowerCase()) && w.length > 2);

    for (let i = 0; i < optTokens.length - 1; i++) {
      const optBigram = `${optTokens[i]} ${optTokens[i + 1]}`;
      // Ensure at least one word relates back to the original title or product
      if (
        rawTitle.toLowerCase().includes(optTokens[i].toLowerCase()) ||
        rawTitle.toLowerCase().includes(optTokens[i + 1].toLowerCase())
      ) {
        addKw(optBigram, 75);
      }
    }
  }

  // Sort by relevance weight and return the top keywords
  const sorted = Array.from(keywordsMap.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([k]) => formatKeywordTitleCase(k));

  return sorted.slice(0, 6);
}
