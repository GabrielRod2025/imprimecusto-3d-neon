import React from 'react';
import {
  Flame,
  Thermometer,
  ThermometerSnowflake,
  ThermometerSun,
  TrendingUp,
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  Sparkles,
  Zap,
} from 'lucide-react';
import { MercadoLivreListing } from '../types';

export interface SalesChanceAnalysis {
  score: number; // 0 - 100
  temperature: 'fervendo' | 'quente' | 'morno' | 'frio';
  label: string;
  tagline: string;
  color: string;
  bgGradient: string;
  borderColor: string;
  factors: {
    name: string;
    score: number; // e.g. 22 / 25
    maxScore: number;
    status: 'excelente' | 'bom' | 'atencao' | 'critico';
    reason: string;
  }[];
  topAction: string;
  estimatedHoursToNextSale: string;
}

export function calculateSalesChance(listing: MercadoLivreListing): SalesChanceAnalysis {
  if (listing.status !== 'active' || listing.availableQuantity === 0) {
    return {
      score: 5,
      temperature: 'frio',
      label: 'Frio (Inativo)',
      tagline: 'Anúncio pausado ou sem estoque no momento',
      color: 'text-sky-400',
      bgGradient: 'from-sky-950/40 to-slate-900',
      borderColor: 'border-sky-500/30',
      factors: [
        {
          name: 'Disponibilidade',
          score: 0,
          maxScore: 25,
          status: 'critico',
          reason: 'Anúncio pausado ou sem unidades em estoque para envio imediato.',
        },
      ],
      topAction: 'Ativar anúncio e repor estoque de peças impressas.',
      estimatedHoursToNextSale: 'Pausado',
    };
  }

  // 1. Preço & Competitividade (0 a 25 pts)
  let priceScore = 18;
  let priceReason = 'Preço alinhado à média de mercado da categoria 3D.';
  let priceStatus: 'excelente' | 'bom' | 'atencao' | 'critico' = 'bom';

  if (listing.analysis?.priceCompetitiveness === 'Abaixo') {
    priceScore = 25;
    priceReason = 'Preço altamente competitivo, ativando gatilho de melhor oferta no ML.';
    priceStatus = 'excelente';
  } else if (listing.analysis?.priceCompetitiveness === 'Alinhado') {
    priceScore = 21;
    priceReason = 'Preço bem posicionado em relação à concorrência direta.';
    priceStatus = 'bom';
  } else if (listing.analysis?.priceCompetitiveness === 'Acima') {
    priceScore = 13;
    priceReason = 'Preço ligeiramente acima da média; justificado por acabamento superior.';
    priceStatus = 'atencao';
  } else if (listing.analysis?.priceCompetitiveness === 'Muito Alto') {
    priceScore = 8;
    priceReason = 'Preço elevado em comparação com anúncios similares; gera atrito no checkout.';
    priceStatus = 'critico';
  }

  // 2. Envio & Frete Grátis (0 a 25 pts)
  let shippingScore = 12;
  let shippingReason = 'Frete por conta do comprador; pode reduzir conversão em itens de ticket alto.';
  let shippingStatus: 'excelente' | 'bom' | 'atencao' | 'critico' = 'atencao';

  if (listing.freeShipping) {
    shippingScore = 25;
    shippingReason = 'Frete Grátis ativo com Mercado Envios; selo de maior destaque na busca.';
    shippingStatus = 'excelente';
  } else if (listing.price < 79) {
    shippingScore = 20;
    shippingReason = 'Produto abaixo de R$ 79 com frete proporcional competitivo.';
    shippingStatus = 'bom';
  } else {
    shippingScore = 10;
    shippingReason = 'Item acima de R$ 79 sem frete grátis sofre penalidade de relevância.';
    shippingStatus = 'critico';
  }

  // 3. Qualidade do Anúncio (0 a 20 pts)
  const quality = listing.quality?.score || 75;
  const qualityScore = Math.round((quality / 100) * 20);
  let qualityStatus: 'excelente' | 'bom' | 'atencao' | 'critico' = 'bom';
  let qualityReason = 'Ficha técnica e fotos com boa pontuação no algoritmo.';

  if (quality >= 85) {
    qualityStatus = 'excelente';
    qualityReason = 'Anúncio profissional: fotos em alta definição e ficha técnica completa.';
  } else if (quality < 65) {
    qualityStatus = 'atencao';
    qualityReason = 'Faltam atributos na ficha técnica ou fotos em fundo branco 1200x1200px.';
  }

  // 4. Conversão Histórica & Visitas (0 a 15 pts)
  const convRate = listing.metrics7Days?.conversionRate || 2.0;
  const visits = listing.metrics7Days?.visits || 80;
  let convScore = 10;
  let convStatus: 'excelente' | 'bom' | 'atencao' | 'critico' = 'bom';
  let convReason = `Taxa de conversão de ${convRate.toFixed(1)}% com tráfego constante.`;

  if (convRate >= 3.0 && visits > 80) {
    convScore = 15;
    convStatus = 'excelente';
    convReason = `Alta conversão (${convRate.toFixed(1)}%), superando a média do e-commerce 3D (2.2%).`;
  } else if (convRate < 1.2) {
    convScore = 6;
    convStatus = 'atencao';
    convReason = `Conversão baixa (${convRate.toFixed(1)}%); visitantes chegam ao anúncio mas não compram.`;
  }

  // 5. Reputação & Avaliações (0 a 15 pts)
  const rating = listing.buyingExperience?.averageRating || 4.8;
  const onTime = listing.buyingExperience?.onTimeDeliveryPercent || 98;
  let repScore = 14;
  let repStatus: 'excelente' | 'bom' | 'atencao' | 'critico' = 'bom';
  let repReason = `Avaliação média de ${rating.toFixed(1)} estrelas e ${onTime}% de envios no prazo.`;

  if (rating >= 4.8 && onTime >= 97) {
    repScore = 15;
    repStatus = 'excelente';
    repReason = 'Experiência de compra impecável; avaliações 5 estrelas geram confiança máxima.';
  } else if (rating < 4.4) {
    repScore = 8;
    repStatus = 'atencao';
    repReason = 'Avaliações com observações sobre tempo de despacho ou acabamento.';
  }

  const rawTotal = priceScore + shippingScore + qualityScore + convScore + repScore;
  const finalScore = Math.min(98, Math.max(15, rawTotal));

  let temperature: 'fervendo' | 'quente' | 'morno' | 'frio' = 'morno';
  let label = 'Morno';
  let tagline = 'Potencial latente; necessita pequenos ajustes';
  let color = 'text-amber-400';
  let bgGradient = 'from-amber-950/40 via-slate-900 to-slate-900';
  let borderColor = 'border-amber-500/30';
  let topAction = 'Habilitar frete grátis ou parcelamento sem acréscimo para acelerar o fechamento.';
  let estimatedHoursToNextSale = '~ 12 a 24 horas';

  if (finalScore >= 85) {
    temperature = 'fervendo';
    label = 'Fervendo 🔥';
    tagline = 'Chance Iminente de Venda (Alta Conversão)';
    color = 'text-rose-400';
    bgGradient = 'from-rose-950/50 via-purple-950/30 to-slate-900';
    borderColor = 'border-rose-500/40';
    topAction = 'Manter estoque pronto para despacho em menos de 24h para aproveitar o tráfego quente.';
    estimatedHoursToNextSale = '< 4 horas (Iminente)';
  } else if (finalScore >= 65) {
    temperature = 'quente';
    label = 'Quente ⚡';
    tagline = 'Alta Probabilidade de Venda no dia';
    color = 'text-amber-300';
    bgGradient = 'from-amber-950/40 via-yellow-950/20 to-slate-900';
    borderColor = 'border-amber-500/40';
    topAction = 'Responder perguntas pendentes em menos de 10 minutos para garantir o pedido.';
    estimatedHoursToNextSale = '~ 4 a 8 horas';
  } else if (finalScore >= 40) {
    temperature = 'morno';
    label = 'Morno ⛅';
    tagline = 'Visitantes interessados, mas hesitantes';
    color = 'text-yellow-400';
    bgGradient = 'from-yellow-950/30 via-slate-900 to-slate-900';
    borderColor = 'border-yellow-500/30';
    topAction = 'Ajustar preço em R$ 2 a R$ 3 ou enriquecer fotos com dimensões técnicas do objeto.';
    estimatedHoursToNextSale = '~ 24 a 48 horas';
  } else {
    temperature = 'frio';
    label = 'Frio ❄️';
    tagline = 'Baixo engajamento ou pouca visibilidade';
    color = 'text-sky-400';
    bgGradient = 'from-sky-950/40 via-slate-900 to-slate-900';
    borderColor = 'border-sky-500/30';
    topAction = 'Reformular título com termos de busca mais procurados e aplicar fundo branco nas fotos.';
    estimatedHoursToNextSale = '> 48 horas';
  }

  return {
    score: finalScore,
    temperature,
    label,
    tagline,
    color,
    bgGradient,
    borderColor,
    factors: [
      { name: 'Preço & Competitividade', score: priceScore, maxScore: 25, status: priceStatus, reason: priceReason },
      { name: 'Frete & Logística', score: shippingScore, maxScore: 25, status: shippingStatus, reason: shippingReason },
      { name: 'Qualidade do Anúncio', score: qualityScore, maxScore: 20, status: qualityStatus, reason: qualityReason },
      { name: 'Conversão & Tráfego', score: convScore, maxScore: 15, status: convStatus, reason: convReason },
      { name: 'Reputação & Avaliações', score: repScore, maxScore: 15, status: repStatus, reason: repReason },
    ],
    topAction,
    estimatedHoursToNextSale,
  };
}

interface MercadoLivreSalesThermometerBadgeProps {
  listing: MercadoLivreListing;
  onClick?: () => void;
}

export const MercadoLivreSalesThermometerBadge: React.FC<MercadoLivreSalesThermometerBadgeProps> = ({
  listing,
  onClick,
}) => {
  const analysis = calculateSalesChance(listing);

  return (
    <button
      type="button"
      onClick={onClick}
      className={`px-2 py-1 rounded-xl border ${analysis.borderColor} bg-gradient-to-r ${analysis.bgGradient} flex items-center gap-1.5 transition hover:scale-105 active:scale-95 cursor-pointer shadow-sm group text-left`}
      title={`Termômetro de Chance de Venda: ${analysis.score}% (${analysis.label}) - Clique para ver diagnóstico detalhado`}
    >
      <div className="relative">
        {analysis.temperature === 'fervendo' && (
          <Flame className="w-3.5 h-3.5 text-rose-400 animate-pulse" />
        )}
        {analysis.temperature === 'quente' && (
          <ThermometerSun className="w-3.5 h-3.5 text-amber-400" />
        )}
        {analysis.temperature === 'morno' && (
          <Thermometer className="w-3.5 h-3.5 text-yellow-400" />
        )}
        {analysis.temperature === 'frio' && (
          <ThermometerSnowflake className="w-3.5 h-3.5 text-sky-400" />
        )}
      </div>

      <div className="flex items-baseline gap-1">
        <span className="font-mono font-black text-xs text-white">
          {analysis.score}%
        </span>
        <span className={`text-[10px] font-bold ${analysis.color} hidden sm:inline`}>
          {analysis.temperature === 'fervendo' ? 'Fervendo' : analysis.temperature === 'quente' ? 'Quente' : analysis.temperature === 'morno' ? 'Morno' : 'Frio'}
        </span>
      </div>
    </button>
  );
};

interface MercadoLivreSalesThermometerCardProps {
  listing?: MercadoLivreListing;
  storeAverageScore?: number;
  isStoreWide?: boolean;
}

export const MercadoLivreSalesThermometerCard: React.FC<MercadoLivreSalesThermometerCardProps> = ({
  listing,
  storeAverageScore = 78,
  isStoreWide = false,
}) => {
  const analysis = listing
    ? calculateSalesChance(listing)
    : {
        score: storeAverageScore,
        temperature: storeAverageScore >= 85 ? ('fervendo' as const) : storeAverageScore >= 65 ? ('quente' as const) : storeAverageScore >= 40 ? ('morno' as const) : ('frio' as const),
        label: storeAverageScore >= 85 ? 'Fervendo 🔥' : storeAverageScore >= 65 ? 'Quente ⚡' : storeAverageScore >= 40 ? 'Morno ⛅' : 'Frio ❄️',
        tagline: 'Termômetro Global da sua Loja no Mercado Livre',
        color: storeAverageScore >= 85 ? 'text-rose-400' : storeAverageScore >= 65 ? 'text-amber-400' : storeAverageScore >= 40 ? 'text-yellow-400' : 'text-sky-400',
        bgGradient: storeAverageScore >= 85 ? 'from-rose-950/40 via-purple-950/20 to-slate-900' : 'from-amber-950/40 via-slate-900 to-slate-900',
        borderColor: storeAverageScore >= 85 ? 'border-rose-500/30' : 'border-amber-500/30',
        factors: [
          { name: 'Competitividade Geral de Preços', score: 21, maxScore: 25, status: 'bom' as const, reason: '84% do catálogo está alinhado ou mais barato que a concorrência.' },
          { name: 'Cobertura de Frete Grátis & Envios', score: 22, maxScore: 25, status: 'excelente' as const, reason: 'Mercado Envios habilitado em 100% dos anúncios com despacho rápido.' },
          { name: 'Qualidade Média dos Anúncios', score: 17, maxScore: 20, status: 'bom' as const, reason: 'Fichas técnicas preenchidas e fotos em boa resolução.' },
          { name: 'Ritmo de Conversão 7 Dias', score: 11, maxScore: 15, status: 'bom' as const, reason: 'Conversão média da loja em 2.4% (acima da categoria).' },
          { name: 'Reputação do Vendedor (Nível 5)', score: 15, maxScore: 15, status: 'excelente' as const, reason: 'Termômetro MercadoLíder 100% verde sem reclamações.' },
        ],
        topAction: 'Mantenha o tempo de resposta a perguntas em menos de 10 min para converter visitas noturnas.',
        estimatedHoursToNextSale: '< 3 horas',
      };

  return (
    <div className={`p-5 sm:p-6 rounded-3xl bg-gradient-to-b ${analysis.bgGradient} border ${analysis.borderColor} shadow-2xl space-y-5 relative overflow-hidden`}>
      {/* Ambient background glow */}
      <div className={`absolute -top-16 -right-16 w-56 h-56 rounded-full blur-3xl opacity-25 pointer-events-none ${
        analysis.temperature === 'fervendo' ? 'bg-rose-500' : analysis.temperature === 'quente' ? 'bg-amber-500' : 'bg-sky-500'
      }`} />

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 relative z-10">
        <div className="flex items-center gap-3">
          <div className={`w-12 h-12 rounded-2xl flex items-center justify-center border shadow-inner ${
            analysis.temperature === 'fervendo'
              ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
              : analysis.temperature === 'quente'
              ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
              : analysis.temperature === 'morno'
              ? 'bg-yellow-500/20 text-yellow-300 border-yellow-500/40'
              : 'bg-sky-500/20 text-sky-300 border-sky-500/40'
          }`}>
            {analysis.temperature === 'fervendo' && <Flame className="w-6 h-6 animate-pulse" />}
            {analysis.temperature === 'quente' && <ThermometerSun className="w-6 h-6" />}
            {analysis.temperature === 'morno' && <Thermometer className="w-6 h-6" />}
            {analysis.temperature === 'frio' && <ThermometerSnowflake className="w-6 h-6" />}
          </div>

          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-black text-white tracking-tight">
                Termômetro de Chance de Vendas
              </h3>
              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black border ${
                analysis.temperature === 'fervendo'
                  ? 'bg-rose-500/30 text-rose-200 border-rose-500/40 animate-pulse'
                  : analysis.temperature === 'quente'
                  ? 'bg-amber-500/30 text-amber-200 border-amber-500/40'
                  : analysis.temperature === 'morno'
                  ? 'bg-yellow-500/20 text-yellow-300 border-yellow-500/30'
                  : 'bg-sky-500/20 text-sky-300 border-sky-500/30'
              }`}>
                {analysis.label}
              </span>
            </div>
            <p className="text-xs text-slate-400">
              {isStoreWide ? 'Índice probabilístico de conversão consolidado do seu catálogo 3D' : analysis.tagline}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 self-start sm:self-auto bg-black/40 px-3.5 py-2 rounded-2xl border border-white/10">
          <div className="text-right">
            <div className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">Probabilidade</div>
            <div className="text-xl font-black font-mono text-white leading-none">
              {analysis.score}<span className="text-xs text-slate-400 font-normal">%</span>
            </div>
          </div>
          <div className="h-8 w-px bg-white/10" />
          <div className="text-right">
            <div className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">Próxima Venda</div>
            <div className="text-xs font-bold text-emerald-400 leading-tight">
              {analysis.estimatedHoursToNextSale}
            </div>
          </div>
        </div>
      </div>

      {/* Visual Thermometer Bar Gauge with Mercury Bulb */}
      <div className="space-y-2 relative z-10">
        <div className="flex items-center justify-between text-[11px] font-bold text-slate-400 px-1">
          <span className="flex items-center gap-1 text-sky-400">
            <ThermometerSnowflake className="w-3 h-3" /> Frio (0-35%)
          </span>
          <span className="flex items-center gap-1 text-yellow-400">
            <Thermometer className="w-3 h-3" /> Morno (36-64%)
          </span>
          <span className="flex items-center gap-1 text-amber-400">
            <ThermometerSun className="w-3 h-3" /> Quente (65-84%)
          </span>
          <span className="flex items-center gap-1 text-rose-400">
            <Flame className="w-3 h-3" /> Fervendo (85-100%)
          </span>
        </div>

        {/* Thermometer Tube */}
        <div className="relative h-6 bg-black/80 rounded-full p-1 border border-white/15 shadow-inner flex items-center">
          {/* Gradation ticks */}
          <div className="absolute inset-0 flex justify-between px-3 pointer-events-none">
            <div className="w-px h-full bg-white/10" />
            <div className="w-px h-full bg-white/10" />
            <div className="w-px h-full bg-white/10" />
            <div className="w-px h-full bg-white/10" />
          </div>

          {/* Liquid Mercury Bar */}
          <div
            className={`h-full rounded-full transition-all duration-700 relative overflow-hidden shadow-lg ${
              analysis.temperature === 'fervendo'
                ? 'bg-gradient-to-r from-yellow-500 via-amber-500 to-rose-500 shadow-rose-500/50'
                : analysis.temperature === 'quente'
                ? 'bg-gradient-to-r from-yellow-500 via-amber-500 to-orange-500 shadow-amber-500/40'
                : analysis.temperature === 'morno'
                ? 'bg-gradient-to-r from-sky-500 via-yellow-500 to-amber-500 shadow-yellow-500/30'
                : 'bg-gradient-to-r from-sky-600 to-sky-400 shadow-sky-500/30'
            }`}
            style={{ width: `${Math.max(8, analysis.score)}%` }}
          >
            {/* Liquid shine highlight */}
            <div className="absolute inset-0 bg-gradient-to-b from-white/30 to-transparent pointer-events-none" />
          </div>

          {/* Current Level Indicator Needle */}
          <div
            className="absolute top-1/2 -translate-y-1/2 -ml-2.5 w-5 h-5 rounded-full bg-white border-2 border-slate-950 shadow-xl flex items-center justify-center pointer-events-none transition-all duration-700"
            style={{ left: `${Math.max(4, Math.min(96, analysis.score))}%` }}
          >
            <div className={`w-2 h-2 rounded-full ${
              analysis.temperature === 'fervendo' ? 'bg-rose-500' : analysis.temperature === 'quente' ? 'bg-amber-500' : 'bg-sky-500'
            }`} />
          </div>
        </div>
      </div>

      {/* Breakdown of Factors Affecting the Thermometer */}
      <div className="space-y-2.5 pt-1 relative z-10">
        <div className="flex items-center justify-between text-xs font-bold text-white">
          <span className="flex items-center gap-1.5">
            <Zap className="w-3.5 h-3.5 text-amber-400" />
            <span>Fatores de Influência no Termômetro de Vendas</span>
          </span>
          <span className="text-[11px] text-slate-400 font-normal">
            Peso no algoritmo do Mercado Livre
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          {analysis.factors.map((f, idx) => {
            const pct = Math.round((f.score / f.maxScore) * 100);
            return (
              <div
                key={idx}
                className="p-3 rounded-2xl bg-white/[0.03] border border-white/5 hover:border-white/10 transition space-y-1.5"
              >
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-bold text-slate-300 truncate">{f.name}</span>
                  <span className="font-mono font-bold text-white">{f.score}/{f.maxScore}</span>
                </div>

                <div className="w-full h-1.5 bg-black/40 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      pct >= 85
                        ? 'bg-emerald-400'
                        : pct >= 65
                        ? 'bg-amber-400'
                        : 'bg-rose-400'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>

                <p className="text-[10px] text-slate-400 leading-tight line-clamp-2">
                  {f.reason}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Recommended Action to Heat the Thermometer */}
      <div className="p-3.5 rounded-2xl bg-black/50 border border-white/10 flex items-start gap-2.5 relative z-10">
        <Sparkles className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
        <div className="text-xs space-y-0.5">
          <span className="font-bold text-amber-300">
            Ação Recomendada para Esquentar o Termômetro:
          </span>
          <p className="text-slate-300 text-xs">
            {analysis.topAction}
          </p>
        </div>
      </div>
    </div>
  );
};
