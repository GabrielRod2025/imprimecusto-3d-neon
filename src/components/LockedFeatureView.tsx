import React from 'react';
import { Lock, Crown, ArrowRight, Calculator, CheckCircle2, ShieldCheck, Sparkles } from 'lucide-react';

interface LockedFeatureViewProps {
  featureName: string;
  description: string;
  onOpenSubscription: () => void;
  onBackToCalculator: () => void;
}

export const LockedFeatureView: React.FC<LockedFeatureViewProps> = ({
  featureName,
  description,
  onOpenSubscription,
  onBackToCalculator,
}) => {
  return (
    <div className="max-w-4xl mx-auto py-8 px-4 sm:px-6">
      <div className="bg-white/[0.03] backdrop-blur-2xl border border-white/10 rounded-3xl p-6 sm:p-10 text-center shadow-2xl relative overflow-hidden space-y-6">
        {/* Glow ambient background */}
        <div className="absolute top-0 right-1/4 w-72 h-72 bg-indigo-500/15 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-1/4 w-72 h-72 bg-purple-500/15 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col items-center justify-center space-y-4">
          <div className="w-16 h-16 rounded-3xl bg-gradient-to-tr from-amber-500/20 to-orange-500/20 border border-amber-500/40 text-amber-300 flex items-center justify-center shadow-xl shadow-amber-500/10">
            <Lock className="w-8 h-8" />
          </div>

          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-bold">
            <Crown className="w-3.5 h-3.5" />
            <span>Exclusivo para Usuários com Plano Ativo</span>
          </div>

          <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
            {featureName} está bloqueada no teste
          </h2>

          <p className="text-sm sm:text-base text-slate-300 max-w-xl mx-auto leading-relaxed">
            {description}
          </p>

          <p className="text-xs text-slate-400 max-w-md mx-auto">
            Novos usuários em período de teste têm acesso livre à <strong>Calculadora de Custos</strong>. Esta funcionalidade é liberada imediatamente mediante ativação do <strong>Plano Mensal</strong> ou <strong>Plano Anual</strong>.
          </p>
        </div>

        {/* Feature Comparison Mini-Box */}
        <div className="bg-black/30 border border-white/10 rounded-2xl p-5 max-w-lg mx-auto text-left space-y-2.5 text-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
            Disponibilidade de Recursos
          </div>
          <div className="flex items-center justify-between text-slate-200 py-1 border-b border-white/5">
            <span className="flex items-center gap-2">
              <Calculator className="w-4 h-4 text-emerald-400" />
              <span>Calculadora de Custos de Impressão 3D</span>
            </span>
            <span className="text-emerald-400 font-bold bg-emerald-500/15 px-2 py-0.5 rounded-md text-[10px]">
              Liberado no Teste
            </span>
          </div>
          <div className="flex items-center justify-between text-slate-200 py-1 border-b border-white/5">
            <span className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-indigo-400" />
              <span>Análise de Concorrentes (ML, Shopee, Amazon)</span>
            </span>
            <span className="text-amber-400 font-bold bg-amber-500/15 px-2 py-0.5 rounded-md text-[10px] flex items-center gap-1">
              <Lock className="w-2.5 h-2.5" /> Plano Ativo
            </span>
          </div>
          <div className="flex items-center justify-between text-slate-200 py-1 border-b border-white/5">
            <span className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-indigo-400" />
              <span>Simulador de Marketplaces & Margens</span>
            </span>
            <span className="text-amber-400 font-bold bg-amber-500/15 px-2 py-0.5 rounded-md text-[10px] flex items-center gap-1">
              <Lock className="w-2.5 h-2.5" /> Plano Ativo
            </span>
          </div>
          <div className="flex items-center justify-between text-slate-200 py-1 border-b border-white/5">
            <span className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-indigo-400" />
              <span>Histórico de Orçamentos Salvos</span>
            </span>
            <span className="text-amber-400 font-bold bg-amber-500/15 px-2 py-0.5 rounded-md text-[10px] flex items-center gap-1">
              <Lock className="w-2.5 h-2.5" /> Plano Ativo
            </span>
          </div>
          <div className="flex items-center justify-between text-slate-200 py-1">
            <span className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-indigo-400" />
              <span>Configuração de Impressoras & Filamentos</span>
            </span>
            <span className="text-amber-400 font-bold bg-amber-500/15 px-2 py-0.5 rounded-md text-[10px] flex items-center gap-1">
              <Lock className="w-2.5 h-2.5" /> Plano Ativo
            </span>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={onOpenSubscription}
            className="w-full sm:w-auto px-6 py-3.5 bg-gradient-to-r from-amber-500 via-amber-400 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black rounded-xl text-sm transition shadow-xl shadow-amber-500/25 flex items-center justify-center gap-2"
          >
            <Crown className="w-4 h-4 fill-current" />
            <span>Ir para Gerenciamento de Assinatura</span>
            <ArrowRight className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onBackToCalculator}
            className="w-full sm:w-auto px-5 py-3.5 bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white border border-white/10 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2"
          >
            <Calculator className="w-4 h-4 text-indigo-400" />
            <span>Voltar à Calculadora de Custos</span>
          </button>
        </div>

        <div className="pt-2 flex items-center justify-center gap-2 text-xs text-slate-400">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <span>Planos a partir de R$ 19,90/mês ou R$ 166,80/ano com liberação instantânea via Pix ou Cartão.</span>
        </div>
      </div>
    </div>
  );
};
