import React from 'react';
import { MarketOpportunityDeepReport } from '../types';
import {
  TrendingUp,
  TrendingDown,
  Minus,
  Users,
  Clock,
  Star,
  DollarSign,
  Zap,
  AlertTriangle,
  CheckCircle2,
  Sparkles,
  Info,
} from 'lucide-react';

interface MarketOpportunityDeepReportViewProps {
  report: MarketOpportunityDeepReport;
}

export const MarketOpportunityDeepReportView: React.FC<MarketOpportunityDeepReportViewProps> = ({ report }) => {
  const score = report.score_oportunidade.nota_0_a_100;
  const isScoreUnavailable = score === null || score === undefined;
  const isHigh = !isScoreUnavailable && (report.score_oportunidade.classificacao.toLowerCase().includes('alta') || score >= 75);
  const isMedium = !isScoreUnavailable && (report.score_oportunidade.classificacao.toLowerCase().includes('média') || (score >= 50 && score < 75));

  const demandaTendencia = (report.demanda.tendencia || '').toLowerCase();
  const isDemandaCrescente = demandaTendencia.includes('crescente') || demandaTendencia.includes('alta');
  const isDemandaQueda = demandaTendencia.includes('queda') || demandaTendencia.includes('baixa');

  const pctSemMedalha = report.saturacao_mercado.percentual_vendedores_sem_medalha;
  const pctComMedalha = report.saturacao_mercado.percentual_vendedores_com_medalha_ou_loja_oficial;
  const pctRecentes = report.janela_de_entrada.percentual_anuncios_recentes_90_dias;
  const notaMedia = report.qualidade_concorrencia.nota_media_avaliacoes;
  const faixaMin = report.precificacao.faixa_praticada_min;
  const faixaMax = report.precificacao.faixa_praticada_max;
  const sweetSpot = report.precificacao.preco_sweet_spot_sugerido;

  return (
    <div className="rounded-3xl bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950/40 border border-indigo-500/30 p-6 sm:p-8 shadow-2xl space-y-6">
      {/* Top Banner: Score & Executive Decision */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pb-6 border-b border-white/10">
        <div className="space-y-2.5 max-w-3xl">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 text-xs font-extrabold uppercase tracking-wider">
              <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
              Diagnóstico de Mercado
            </span>
            <span
              className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider border ${
                isScoreUnavailable
                  ? 'bg-slate-800 text-slate-300 border-white/15'
                  : isHigh
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                  : isMedium
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                  : 'bg-rose-500/20 text-rose-300 border-rose-500/40'
              }`}
            >
              {report.score_oportunidade.classificacao}
            </span>
          </div>

          <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight">
            Diagnóstico de Viabilidade: <span className="text-indigo-300 capitalize">{report.termo_analisado}</span>
          </h2>

          <p className="text-sm text-slate-300 leading-relaxed font-medium">
            {report.resumo_executivo}
          </p>

          <div className="p-3.5 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 text-xs text-indigo-200 leading-relaxed flex items-start gap-2.5">
            <Info className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
            <div>
              <strong className="text-white font-bold block mb-0.5">Leitura Baseada na Coleta Real:</strong>
              <span>{report.score_oportunidade.justificativa}</span>
            </div>
          </div>
        </div>

        {/* Big Score Gauge Card */}
        <div className="shrink-0 flex items-center justify-center">
          <div className="relative w-36 h-36 rounded-3xl bg-slate-950/80 border border-indigo-500/40 flex flex-col items-center justify-center p-4 shadow-xl text-center">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Score (Est.)</span>
            <div className="flex items-baseline justify-center gap-0.5 my-1">
              {isScoreUnavailable ? (
                <span className="text-xl font-black text-slate-400">Indisponível</span>
              ) : (
                <>
                  <span
                    className={`text-4xl font-black tracking-tighter ${
                      isHigh ? 'text-emerald-400' : isMedium ? 'text-amber-400' : 'text-rose-400'
                    }`}
                  >
                    {score}
                  </span>
                  <span className="text-xs font-bold text-slate-400">/100</span>
                </>
              )}
            </div>
            <span
              className={`text-[11px] font-extrabold px-2 py-0.5 rounded-md ${
                isScoreUnavailable
                  ? 'bg-slate-800 text-slate-300'
                  : isHigh
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : isMedium
                  ? 'bg-amber-500/20 text-amber-300'
                  : 'bg-rose-500/20 text-rose-300'
              }`}
            >
              {report.score_oportunidade.classificacao}
            </span>
          </div>
        </div>
      </div>

      {/* 5 Deep Intelligence Pillars Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* Pillar 1: Demand */}
        <div className="p-5 rounded-2xl bg-white/[0.03] border border-white/10 hover:border-indigo-500/30 transition shadow-sm space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4 text-indigo-400" />
              1. Nível de Demanda
            </span>
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold capitalize ${
                isDemandaCrescente
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                  : isDemandaQueda
                  ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                  : 'bg-slate-800 text-slate-300 border border-white/15'
              }`}
            >
              {isDemandaCrescente ? <TrendingUp className="w-3 h-3" /> : isDemandaQueda ? <TrendingDown className="w-3 h-3" /> : <Minus className="w-3 h-3" />}
              {report.demanda.tendencia || 'indisponível'}
            </span>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            {report.demanda.explicacao}
          </p>
        </div>

        {/* Pillar 2: Market Saturation & Openness */}
        <div className="p-5 rounded-2xl bg-white/[0.03] border border-white/10 hover:border-indigo-500/30 transition shadow-sm space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
              <Users className="w-4 h-4 text-emerald-400" />
              2. Saturação & Abertura
            </span>
            <span className="text-xs font-black text-emerald-300">
              {pctSemMedalha !== null ? `${pctSemMedalha}% sem medalha` : 'Indisponível'}
            </span>
          </div>

          {pctSemMedalha !== null && pctComMedalha !== null ? (
            <div className="space-y-1.5">
              <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden flex">
                <div
                  className="bg-emerald-500 h-full transition-all duration-500"
                  style={{ width: `${pctSemMedalha}%` }}
                />
                <div
                  className="bg-indigo-500 h-full transition-all duration-500"
                  style={{ width: `${pctComMedalha}%` }}
                />
              </div>
              <div className="flex justify-between text-[10px] text-slate-400 font-semibold">
                <span className="text-emerald-400">● {pctSemMedalha}% Vendedores Comuns</span>
                <span className="text-indigo-400">● {pctComMedalha}% Medalhas</span>
              </div>
            </div>
          ) : (
            <div className="text-xs font-semibold text-slate-400">Sem dados reais de reputação suficientes</div>
          )}

          <p className="text-xs text-slate-300 leading-relaxed">
            {report.saturacao_mercado.leitura}
          </p>
        </div>

        {/* Pillar 3: Window of Opportunity (Freshness) */}
        <div className="p-5 rounded-2xl bg-white/[0.03] border border-white/10 hover:border-indigo-500/30 transition shadow-sm space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-cyan-400" />
              3. Janela de Entrada (90 dias)
            </span>
            <span className="text-xs font-black text-cyan-300">
              {pctRecentes !== null ? `${pctRecentes}% recentes` : 'Indisponível'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <div className="text-2xl font-black text-white">
              {pctRecentes !== null ? `${pctRecentes}%` : '—'}
            </div>
            <span className="text-[11px] text-slate-400 leading-tight">
              {pctRecentes !== null
                ? 'dos anúncios com data disponível foram publicados recentemente'
                : 'data de publicação não retornada pela API'}
            </span>
          </div>

          <p className="text-xs text-slate-300 leading-relaxed">
            {report.janela_de_entrada.leitura}
          </p>
        </div>

        {/* Pillar 4: Quality of Competition */}
        <div className="p-5 rounded-2xl bg-white/[0.03] border border-white/10 hover:border-indigo-500/30 transition shadow-sm space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
              <Star className="w-4 h-4 text-amber-400" />
              4. Qualidade da Concorrência
            </span>
            <div className="flex items-center gap-1 text-xs font-black text-amber-400">
              {notaMedia !== null ? (
                <>
                  <span>{notaMedia.toFixed(1)}</span>
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                </>
              ) : (
                <span className="text-slate-400">Indisponível</span>
              )}
            </div>
          </div>

          {notaMedia !== null ? (
            <div className="flex items-center gap-1 text-amber-400">
              {[1, 2, 3, 4, 5].map((starIdx) => (
                <Star
                  key={starIdx}
                  className={`w-4 h-4 ${
                    starIdx <= Math.round(notaMedia)
                      ? 'fill-amber-400 text-amber-400'
                      : 'text-slate-600'
                  }`}
                />
              ))}
              <span className="text-xs font-bold text-slate-300 ml-2">Média observada</span>
            </div>
          ) : (
            <div className="text-xs font-semibold text-slate-400">Avaliações de produto indisponíveis na fonte</div>
          )}

          <p className="text-xs text-slate-300 leading-relaxed">
            {report.qualidade_concorrencia.leitura}
          </p>
        </div>

        {/* Pillar 5: Price Sweet Spot */}
        <div className="p-5 rounded-2xl bg-white/[0.03] border border-emerald-500/30 bg-emerald-950/10 hover:border-emerald-500/50 transition shadow-sm space-y-3 md:col-span-2 lg:col-span-2">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span className="text-xs font-bold text-emerald-400 uppercase tracking-wider flex items-center gap-1.5">
              <DollarSign className="w-4 h-4 text-emerald-400" />
              5. Faixa de Preço Observada & Referência (Estimativa)
            </span>
            <span className="text-xs text-slate-400">
              {faixaMin !== null && faixaMax !== null
                ? `Praticado (real): R$ ${faixaMin.toFixed(2).replace('.', ',')} a R$ ${faixaMax.toFixed(2).replace('.', ',')}`
                : 'Faixa real indisponível'}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-emerald-500/15 border border-emerald-500/30">
            <div>
              <span className="text-[11px] font-extrabold uppercase text-emerald-300 block tracking-wider">
                Preço Intermediário (Estimativa):
              </span>
              <span className="text-2xl sm:text-3xl font-black text-emerald-400">
                {sweetSpot !== null ? `R$ ${sweetSpot.toFixed(2).replace('.', ',')}` : 'Indisponível'}
              </span>
            </div>
            <div className="text-xs text-slate-200 sm:text-right max-w-md leading-relaxed font-medium">
              {report.precificacao.observacao}
            </div>
          </div>
        </div>
      </div>

      {/* Unmet Gaps & Operational Risks */}
      {(report.lacunas_identificadas.length > 0 || report.riscos.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2">
          {report.lacunas_identificadas.length > 0 && (
            <div className="p-5 rounded-2xl bg-indigo-950/20 border border-indigo-500/30 space-y-3">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-indigo-300 flex items-center gap-2">
                <Zap className="w-4 h-4 text-amber-400" />
                6. Pontos de Diferenciação a Validar
              </h4>
              <ul className="space-y-2 pt-1">
                {report.lacunas_identificadas.map((gap, idx) => (
                  <li key={idx} className="flex items-start gap-2.5 text-xs text-slate-200 leading-relaxed">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>{gap}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {report.riscos.length > 0 && (
            <div className="p-5 rounded-2xl bg-amber-950/15 border border-amber-500/30 space-y-3">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-amber-300 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400" />
                7. Pontos de Atenção Operacional
              </h4>
              <ul className="space-y-2 pt-1">
                {report.riscos.map((risk, idx) => (
                  <li key={idx} className="flex items-start gap-2.5 text-xs text-slate-200 leading-relaxed">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0 mt-1.5" />
                    <span>{risk}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Insufficient Data Warning (Transparency) */}
      {report.dados_insuficientes && report.dados_insuficientes.length > 0 && (
        <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 flex items-start gap-2.5">
          <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <span>
            <strong>Dados não disponíveis nesta coleta:</strong> {report.dados_insuficientes.join(' • ')}
          </span>
        </div>
      )}
    </div>
  );
};
