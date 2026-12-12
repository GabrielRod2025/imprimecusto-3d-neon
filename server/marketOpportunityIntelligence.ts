import { MarketOpportunityDeepReport } from '../src/types.js';
import {
  getActiveGeminiApiKey,
  generateContentWithFallback,
} from './aiModelService.js';

function extractJsonFromText(rawText: string): any {
  let cleaned = (rawText || '').trim();
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  }
  try {
    return JSON.parse(cleaned);
  } catch (err) {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
    }
    throw err;
  }
}

function toFiniteNumberOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

export interface RawCompetitorItemForPrompt {
  id: string;
  titulo: string;
  preco: number;
  vendas_totais_ou_mes: number | null;
  nota_avaliacao: number | null;
  vendedor_tipo:
    | 'sem_medalha'
    | 'verde'
    | 'reputacao_verde'
    | 'amarelo'
    | 'mercado_lider'
    | 'mercado_lider_gold'
    | 'mercado_lider_platinum'
    | 'loja_oficial'
    | 'indisponivel';
  vendedor_com_medalha_ou_loja_oficial: boolean;
  data_publicacao_estimada: string | null;
  dias_desde_publicacao: number | null;
  atributos_principais: Record<string, string>;
  permalink?: string;
}

export interface MarketIntelligenceInput {
  termo_pesquisado: string;
  categoria_detectada: string;
  vendas_minimas_mes: number;
  nota_minima: number;
  dias_max_anuncio: number;
  dados_trends: Array<{ keyword: string; url?: string }>;
  lista_concorrentes: RawCompetitorItemForPrompt[];
}

const SYSTEM_INSTRUCTION = `Você é um analista de inteligência de mercado especializado em identificar oportunidades reais de venda no Mercado Livre.

Regras obrigatórias de honestidade dos dados:
- Nunca invente números, notas, preços, datas de publicação ou percentuais que não estejam presentes na entrada.
- Quando um campo numérico não puder ser calculado a partir da entrada (por exemplo, nota_avaliacao = null, dias_desde_publicacao = null, ou lista_concorrentes vazia), retorne null no campo numérico correspondente e explique explicitamente em "dados_insuficientes" e na leitura do pilar.
- Toda afirmação deve referenciar apenas dados concretos recebidos.
- Responda SOMENTE em JSON válido, seguindo exatamente o schema abaixo.

Schema de saída obrigatório:
{
  "termo_analisado": "",
  "resumo_executivo": "",
  "score_oportunidade": {"nota_0_a_100": null, "classificacao": "Indisponível", "justificativa": ""},
  "demanda": {"tendencia": "indisponível", "explicacao": ""},
  "saturacao_mercado": {"percentual_vendedores_sem_medalha": null, "percentual_vendedores_com_medalha_ou_loja_oficial": null, "leitura": ""},
  "janela_de_entrada": {"percentual_anuncios_recentes_90_dias": null, "leitura": ""},
  "qualidade_concorrencia": {"nota_media_avaliacoes": null, "leitura": ""},
  "precificacao": {"faixa_praticada_min": null, "faixa_praticada_max": null, "preco_sweet_spot_sugerido": null, "observacao": ""},
  "lacunas_identificadas": [],
  "riscos": [],
  "dados_insuficientes": []
}`;

/**
 * Builds an honest deterministic analysis using ONLY available real input data.
 * Never fabricates fallback metrics when real data is absent.
 */
export function buildDeterministicAnalysis(input: MarketIntelligenceInput): MarketOpportunityDeepReport {
  const listings = Array.isArray(input.lista_concorrentes) ? input.lista_concorrentes : [];
  const hasTrends = Array.isArray(input.dados_trends) && input.dados_trends.length > 0;
  const dadosInsuficientes: string[] = [];

  if (listings.length === 0) {
    dadosInsuficientes.push('Nenhum anúncio real foi retornado pela API do Mercado Livre para este termo.');
    if (!hasTrends) {
      dadosInsuficientes.push('Sem dados de tendências (/trends) disponíveis para a categoria.');
    }

    return {
      termo_analisado: input.termo_pesquisado,
      resumo_executivo: `Não há anúncios reais coletados do Mercado Livre para "${input.termo_pesquisado}" no momento. Conecte uma conta ML autorizada ou tente outro termo para obter métricas verificadas.`,
      score_oportunidade: {
        nota_0_a_100: null,
        classificacao: 'Indisponível',
        justificativa: 'Score não calculado porque não houve retorno de anúncios reais para embasar a análise.',
      },
      demanda: {
        tendencia: 'indisponível',
        explicacao: hasTrends
          ? `Foram encontrados ${input.dados_trends.length} termos no /trends da categoria, porém sem anúncios reais coletados para confirmar volume de demanda.`
          : 'Dados de demanda indisponíveis sem anúncios reais e sem retorno de tendências.',
      },
      saturacao_mercado: {
        percentual_vendedores_sem_medalha: null,
        percentual_vendedores_com_medalha_ou_loja_oficial: null,
        leitura: 'Indisponível: nenhum concorrente real coletado para medir participação de vendedores com ou sem medalha.',
      },
      janela_de_entrada: {
        percentual_anuncios_recentes_90_dias: null,
        leitura: 'Indisponível: sem anúncios reais nem data de publicação retornada pela API.',
      },
      qualidade_concorrencia: {
        nota_media_avaliacoes: null,
        leitura: 'Indisponível: sem avaliações reais coletadas para os concorrentes.',
      },
      precificacao: {
        faixa_praticada_min: null,
        faixa_praticada_max: null,
        preco_sweet_spot_sugerido: null,
        observacao: 'Indisponível: sem preços reais coletados no Mercado Livre para este termo.',
      },
      lacunas_identificadas: [],
      riscos: [],
      dados_insuficientes: dadosInsuficientes,
    };
  }

  const total = listings.length;
  const withReputation = listings.filter(c => c.vendedor_tipo && c.vendedor_tipo !== 'indisponivel');
  const semMedalhaCount = withReputation.filter(c => !c.vendedor_com_medalha_ou_loja_oficial).length;
  const pctSemMedalha =
    withReputation.length > 0 ? Math.round((semMedalhaCount / withReputation.length) * 100) : null;
  const pctComMedalha = pctSemMedalha !== null ? 100 - pctSemMedalha : null;

  if (withReputation.length === 0) {
    dadosInsuficientes.push('Reputação dos vendedores não foi informada pela API.');
  }

  const withAge = listings.filter(
    c => typeof c.dias_desde_publicacao === 'number' && Number.isFinite(c.dias_desde_publicacao)
  );
  const pctRecentes =
    withAge.length > 0
      ? Math.round(
          (withAge.filter(c => (c.dias_desde_publicacao as number) <= input.dias_max_anuncio).length /
            withAge.length) *
            100
        )
      : null;

  if (withAge.length === 0) {
    dadosInsuficientes.push('Data/idade de publicação dos anúncios não é fornecida pela busca pública do Mercado Livre.');
  }

  const ratings = listings
    .map(c => c.nota_avaliacao)
    .filter((n): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0);
  const notaMedia =
    ratings.length > 0 ? Number((ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(1)) : null;

  if (ratings.length === 0) {
    dadosInsuficientes.push('Notas de avaliação de produto não são fornecidas pela busca pública do Mercado Livre.');
  }

  const prices = listings.map(c => c.preco).filter(p => typeof p === 'number' && Number.isFinite(p) && p > 0);
  const minPrice = prices.length > 0 ? Number(Math.min(...prices).toFixed(2)) : null;
  const maxPrice = prices.length > 0 ? Number(Math.max(...prices).toFixed(2)) : null;

  let sweetSpot: number | null = null;
  if (prices.length > 0 && minPrice !== null && maxPrice !== null) {
    const sortedPrices = [...prices].sort((a, b) => a - b);
    const midIdx = Math.floor(sortedPrices.length * 0.45);
    sweetSpot = Number((sortedPrices[midIdx] ?? (minPrice + maxPrice) / 2).toFixed(2));
  }

  const matchedTrends = hasTrends
    ? input.dados_trends.filter(t =>
        t.keyword.toLowerCase().includes(input.termo_pesquisado.toLowerCase().split(' ')[0])
      )
    : [];

  let score: number | null = null;
  let classificacao = 'Indisponível';
  if (pctSemMedalha !== null) {
    let computed = 55;
    if (pctSemMedalha >= 40) computed += 20;
    else if (pctSemMedalha >= 20) computed += 10;
    if (pctRecentes !== null && pctRecentes >= 35) computed += 10;
    if (matchedTrends.length > 0) computed += 5;
    score = Math.min(95, Math.max(25, computed));
    classificacao = score >= 75 ? 'Alta' : score >= 55 ? 'Média' : 'Baixa';
  }

  const tendenciaDemanda = hasTrends
    ? matchedTrends.length > 0
      ? 'crescente'
      : 'estável'
    : 'indisponível';

  return {
    termo_analisado: input.termo_pesquisado,
    resumo_executivo: `Foram analisados ${total} anúncio(s) real(is) no Mercado Livre para "${input.termo_pesquisado}" (${input.categoria_detectada}). ${
      pctSemMedalha !== null
        ? `${pctSemMedalha}% dos vendedores identificados não possuem medalha MercadoLíder.`
        : 'Não foi possível determinar a proporção de medalhas.'
    }`,
    score_oportunidade: {
      nota_0_a_100: score,
      classificacao,
      justificativa:
        score !== null
          ? `Estimativa calculada sobre ${total} anúncio(s) real(is) coletado(s), considerando abertura de vendedores (${pctSemMedalha}% sem medalha). Métricas ausentes na API não foram inventadas.`
          : 'Dados insuficientes para compor um score confiável.',
    },
    demanda: {
      tendencia: tendenciaDemanda,
      explicacao: hasTrends
        ? `Foram identificados ${input.dados_trends.length} termo(s) em /trends da categoria e ${total} anúncio(s) real(is) ativo(s).`
        : `${total} anúncio(s) real(is) coletado(s), porém o endpoint /trends não retornou série de tendência para confirmar direção da demanda.`,
    },
    saturacao_mercado: {
      percentual_vendedores_sem_medalha: pctSemMedalha,
      percentual_vendedores_com_medalha_ou_loja_oficial: pctComMedalha,
      leitura:
        pctSemMedalha !== null
          ? pctSemMedalha >= 40
            ? `${pctSemMedalha}% dos concorrentes coletados são vendedores sem medalha MercadoLíder, indicando barreira de entrada mais acessível.`
            : `${pctComMedalha}% dos concorrentes coletados possuem medalha MercadoLíder, exigindo diferenciação clara de produto e preço.`
          : 'Proporção indisponível por falta de dados de reputação.',
    },
    janela_de_entrada: {
      percentual_anuncios_recentes_90_dias: pctRecentes,
      leitura:
        pctRecentes !== null
          ? `${pctRecentes}% dos anúncios com data disponível foram publicados nos últimos ${input.dias_max_anuncio} dias.`
          : 'Indisponível: a busca pública do Mercado Livre não retornou a data de publicação dos anúncios.',
    },
    qualidade_concorrencia: {
      nota_media_avaliacoes: notaMedia,
      leitura:
        notaMedia !== null
          ? `Nota média observada de ${notaMedia.toFixed(1)}/5.0 entre os concorrentes com avaliação disponível.`
          : 'Indisponível: a busca pública do Mercado Livre não retornou notas de avaliação dos anúncios.',
    },
    precificacao: {
      faixa_praticada_min: minPrice,
      faixa_praticada_max: maxPrice,
      preco_sweet_spot_sugerido: sweetSpot,
      observacao:
        sweetSpot !== null && minPrice !== null && maxPrice !== null
          ? `Faixa real observada de R$ ${minPrice.toFixed(2).replace('.', ',')} a R$ ${maxPrice.toFixed(2).replace('.', ',')}. Preço intermediário estimado (percentil 45): R$ ${sweetSpot.toFixed(2).replace('.', ',')}.`
          : 'Preços reais indisponíveis para estimar faixa.',
    },
    lacunas_identificadas: [
      'Valide variações de cor, kits com múltiplas unidades e especificações de dimensões diretamente nos anúncios reais listados abaixo.',
    ],
    riscos: [
      'Verifique custos de frete obrigatório a partir de R$ 79,00 e comissão do canal na Calculadora antes de definir seu preço final.',
    ],
    dados_insuficientes: dadosInsuficientes,
  };
}

/**
 * Executes the deep market opportunity intelligence.
 * Never fabricates missing numbers in AI output or deterministic fallback.
 */
export async function generateDeepMarketAnalysis(
  input: MarketIntelligenceInput,
  options?: { skipAi?: boolean }
): Promise<MarketOpportunityDeepReport> {
  if (!input.lista_concorrentes || input.lista_concorrentes.length === 0) {
    return buildDeterministicAnalysis(input);
  }

  const aiReady = options?.skipAi ? false : Boolean(getActiveGeminiApiKey());

  const userPrompt = `Analise a oportunidade de venda para o produto/termo abaixo usando EXCLUSIVAMENTE os dados reais fornecidos. Campos nulos representam dados indisponíveis e NÃO devem ser inventados.

TERMO PESQUISADO: ${input.termo_pesquisado}
CATEGORIA (via domain_discovery): ${input.categoria_detectada}

CRITÉRIOS DE FILTRO DO USUÁRIO:
- Vendas mensais mínimas para considerar concorrente relevante: ${input.vendas_minimas_mes}
- Nota de avaliação mínima: ${input.nota_minima}
- Janela de entrada (dias): ${input.dias_max_anuncio}

DADOS DE TENDÊNCIA DE BUSCA (via /trends):
${JSON.stringify(input.dados_trends, null, 2)}

LISTA DE ANÚNCIOS CONCORRENTES REAIS COLETADOS:
${JSON.stringify(input.lista_concorrentes, null, 2)}
`;

  if (aiReady) {
    try {
      const res = await generateContentWithFallback({
        contents: userPrompt,
        systemInstruction: SYSTEM_INSTRUCTION,
        responseMimeType: 'application/json',
      });
      const text = res.text?.trim() || '';

      if (text) {
        const parsed = extractJsonFromText(text) as MarketOpportunityDeepReport;
        if (parsed && parsed.score_oportunidade && parsed.demanda && parsed.saturacao_mercado) {
          const deterministic = buildDeterministicAnalysis(input);
          const hasAgeData = input.lista_concorrentes.some(c => c.dias_desde_publicacao !== null);
          const hasRatingData = input.lista_concorrentes.some(c => c.nota_avaliacao !== null);

          return {
            termo_analisado: parsed.termo_analisado || input.termo_pesquisado,
            resumo_executivo: parsed.resumo_executivo || deterministic.resumo_executivo,
            score_oportunidade: {
              nota_0_a_100: toFiniteNumberOrNull(parsed.score_oportunidade.nota_0_a_100),
              classificacao: parsed.score_oportunidade.classificacao || deterministic.score_oportunidade.classificacao,
              justificativa: parsed.score_oportunidade.justificativa || deterministic.score_oportunidade.justificativa,
            },
            demanda: {
              tendencia: parsed.demanda.tendencia || deterministic.demanda.tendencia,
              explicacao: parsed.demanda.explicacao || deterministic.demanda.explicacao,
            },
            saturacao_mercado: {
              percentual_vendedores_sem_medalha:
                toFiniteNumberOrNull(parsed.saturacao_mercado.percentual_vendedores_sem_medalha) ??
                deterministic.saturacao_mercado.percentual_vendedores_sem_medalha,
              percentual_vendedores_com_medalha_ou_loja_oficial:
                toFiniteNumberOrNull(parsed.saturacao_mercado.percentual_vendedores_com_medalha_ou_loja_oficial) ??
                deterministic.saturacao_mercado.percentual_vendedores_com_medalha_ou_loja_oficial,
              leitura: parsed.saturacao_mercado.leitura || deterministic.saturacao_mercado.leitura,
            },
            janela_de_entrada: {
              percentual_anuncios_recentes_90_dias: hasAgeData
                ? toFiniteNumberOrNull(parsed.janela_de_entrada?.percentual_anuncios_recentes_90_dias)
                : null,
              leitura: hasAgeData
                ? parsed.janela_de_entrada?.leitura || deterministic.janela_de_entrada.leitura
                : deterministic.janela_de_entrada.leitura,
            },
            qualidade_concorrencia: {
              nota_media_avaliacoes: hasRatingData
                ? toFiniteNumberOrNull(parsed.qualidade_concorrencia?.nota_media_avaliacoes)
                : null,
              leitura: hasRatingData
                ? parsed.qualidade_concorrencia?.leitura || deterministic.qualidade_concorrencia.leitura
                : deterministic.qualidade_concorrencia.leitura,
            },
            precificacao: {
              faixa_praticada_min:
                toFiniteNumberOrNull(parsed.precificacao?.faixa_praticada_min) ??
                deterministic.precificacao.faixa_praticada_min,
              faixa_praticada_max:
                toFiniteNumberOrNull(parsed.precificacao?.faixa_praticada_max) ??
                deterministic.precificacao.faixa_praticada_max,
              preco_sweet_spot_sugerido:
                toFiniteNumberOrNull(parsed.precificacao?.preco_sweet_spot_sugerido) ??
                deterministic.precificacao.preco_sweet_spot_sugerido,
              observacao: parsed.precificacao?.observacao || deterministic.precificacao.observacao,
            },
            lacunas_identificadas: Array.isArray(parsed.lacunas_identificadas)
              ? parsed.lacunas_identificadas
              : deterministic.lacunas_identificadas,
            riscos: Array.isArray(parsed.riscos) ? parsed.riscos : deterministic.riscos,
            dados_insuficientes: Array.from(
              new Set([
                ...(Array.isArray(parsed.dados_insuficientes) ? parsed.dados_insuficientes : []),
                ...deterministic.dados_insuficientes,
              ])
            ),
          };
        }
      }
    } catch (err: any) {
      console.warn('[MarketOpportunityIntelligence] Gemini call failed, falling back to deterministic intelligence:', err?.message || err);
    }
  }

  return buildDeterministicAnalysis(input);
}
