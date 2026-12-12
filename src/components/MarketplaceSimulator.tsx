import React, { useState } from 'react';
import {
  Store,
  DollarSign,
  QrCode,
  BadgeAlert,
  Crown,
  AlertTriangle,
} from 'lucide-react';
import { ProjectInput, CostBreakdownResult, PricingChannelKey, ChannelPricingViability } from '../types';
import { formatCurrency, simulateChannelAtPrice } from '../utils/calculations';

interface MarketplaceSimulatorProps {
  project: ProjectInput;
  results: CostBreakdownResult;
}

export const MarketplaceSimulator: React.FC<MarketplaceSimulatorProps> = ({
  project,
  results,
}) => {
  const defaultInitialPrice =
    results.channelViability.directPix.viable && results.suggestedDirectPixPrice > 0
      ? Math.round(results.suggestedDirectPixPrice * 1.15)
      : 59.90;

  const [testPrice, setTestPrice] = useState<number>(defaultInitialPrice || 59.90);
  const [mlListingType, setMlListingType] = useState<'classico' | 'premium'>(
    project.mlListingType || 'classico'
  );

  // Shared calculation engine so Simulator and Calculator are 100% consistent
  const cost = results.totalUnitCost;
  const taxPercent = Math.max(0, Number(project.taxPercent) || 0);

  const pixSim = simulateChannelAtPrice('directPix', testPrice, cost, taxPercent);
  const shopeeSim = simulateChannelAtPrice('shopee', testPrice, cost, taxPercent);

  const isMLPremium = mlListingType === 'premium';
  const mlChannelKey = isMLPremium ? 'mercadoLivrePremium' : 'mercadoLivreClassico';
  const mlRate = isMLPremium ? 0.19 : 0.14;
  const mlSim = simulateChannelAtPrice(mlChannelKey, testPrice, cost, taxPercent);

  const amazonSim = simulateChannelAtPrice('amazon', testPrice, cost, taxPercent);

  const infeasibleChannels = (
    Object.entries(results.channelViability) as Array<[PricingChannelKey, ChannelPricingViability]>
  ).filter(([, v]) => !v.viable);

  return (
    <div className="space-y-6">
      {/* Intro Header */}
      <div className="bg-white/[0.04] backdrop-blur-xl rounded-3xl p-6 border border-white/10 shadow-2xl shadow-black/30">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1.5 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-orange-500/20 text-orange-300 border border-orange-500/30">
                Taxas & Retenções 2025/2026
              </span>
              <span className="text-xs text-slate-400">
                Custo de Fabricação: <strong className="text-slate-100">{formatCurrency(results.totalUnitCost)}</strong>
              </span>
              <span className="text-xs text-slate-400">
                Imposto ativo: <strong className="text-slate-100">{taxPercent.toFixed(1)}%</strong>
              </span>
            </div>
            <h2 className="text-2xl font-black text-white">
              Simulador de Comissões e Lucro Líquido por Canal
            </h2>
            <p className="text-xs text-slate-400 mt-1 max-w-2xl">
              Descubra exatamente quanto sobra limpo na sua conta bancária ao vender pelo mesmo preço no Mercado Livre, Shopee, Amazon ou Venda Direta.
            </p>
          </div>

          {/* Interactive Test Price Input */}
          <div className="bg-white/[0.03] p-3.5 rounded-2xl border border-white/10 backdrop-blur-md flex items-center gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-300">Preço de Venda a Simular</label>
              <div className="relative mt-1">
                <span className="absolute left-2.5 top-2 text-xs text-slate-400 font-bold">R$</span>
                <input
                  type="number"
                  step="1"
                  min="5"
                  value={testPrice}
                  onChange={e => setTestPrice(parseFloat(e.target.value) || 0)}
                  className="w-32 text-base font-black rounded-xl border border-white/10 bg-white/[0.04] p-1.5 pl-8 text-white focus:border-indigo-400 focus:bg-slate-900/80 focus:outline-none transition"
                />
              </div>
            </div>
            <div className="text-xs text-slate-400 self-end pb-1">
              (Experimente valores diferentes)
            </div>
          </div>
        </div>
      </div>

      {/* Infeasible margin alert inherited from Calculator parameters */}
      {infeasibleChannels.length > 0 && (
        <div className="bg-rose-950/40 backdrop-blur-xl rounded-3xl p-5 border border-rose-500/35 shadow-xl space-y-2">
          <div className="flex items-center gap-2 text-rose-300 font-bold text-sm">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>Atenção: Meta de margem/imposto da Calculadora inviável em {infeasibleChannels.length} canal(is)</span>
          </div>
          <p className="text-xs text-rose-200/85 leading-relaxed">
            A soma de margem alvo, imposto e comissão atingiu ou superou 100% nos canais abaixo. Nenhum preço sugerido enganoso foi gerado nesses canais; a simulação abaixo continua válida para o preço manual de <strong>{formatCurrency(testPrice)}</strong>.
          </p>
          <ul className="space-y-1 pt-1 text-[11px] text-rose-200/90 list-disc pl-5">
            {infeasibleChannels.map(([key, viability]) => (
              <li key={key}>{viability.reason}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Comparative Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
        {/* Channel 1: Venda Direta Pix */}
        <div className="bg-white/[0.04] backdrop-blur-xl rounded-3xl p-5 border border-emerald-500/30 shadow-xl shadow-black/20 space-y-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-bold">
                  <QrCode className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-white text-base">Venda Direta (Pix)</h3>
                  <p className="text-[11px] text-slate-400">WhatsApp / Instagram</p>
                </div>
              </div>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                0% Comissões
              </span>
            </div>

            {!results.channelViability.directPix.viable && (
              <div className="mb-2 p-2 rounded-xl bg-rose-500/15 border border-rose-500/30 text-[10px] text-rose-300 font-semibold">
                Meta da calculadora inviável ({results.channelViability.directPix.totalDeductionsPercent.toFixed(1)}% ≥ 100%).
              </div>
            )}

            <div className="space-y-2 pt-2 text-xs">
              <div className="flex justify-between text-slate-400">
                <span>Preço de Venda:</span>
                <span className="font-bold text-white">{formatCurrency(pixSim.salePrice)}</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Taxa da Plataforma:</span>
                <span className="font-bold text-emerald-400">{formatCurrency(pixSim.totalPlatformFee)} (0%)</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Imposto ({taxPercent}%):</span>
                <span className="text-slate-200">-{formatCurrency(pixSim.taxAmount)}</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Custo de Produção da Peça:</span>
                <span className="text-slate-200">-{formatCurrency(cost)}</span>
              </div>
            </div>
          </div>

          <div className="bg-emerald-950/40 p-3.5 rounded-2xl border border-emerald-500/20 backdrop-blur-md">
            <span className="text-[10px] uppercase font-bold text-emerald-400 block tracking-wider">Sobra Líquida no Bolso</span>
            <div className="flex items-baseline justify-between mt-1">
              <span className={`text-2xl font-black ${pixSim.netProfit > 0 ? 'text-emerald-300' : 'text-rose-400'}`}>
                {formatCurrency(pixSim.netProfit)}
              </span>
              <span className="text-xs font-bold text-emerald-300 bg-emerald-500/20 border border-emerald-500/30 px-2 py-0.5 rounded-full">
                {pixSim.netMarginPercent.toFixed(1)}% margem
              </span>
            </div>
          </div>
        </div>

        {/* Channel 2: Shopee */}
        <div className="bg-white/[0.04] backdrop-blur-xl rounded-3xl p-5 border border-orange-500/30 shadow-xl shadow-black/20 space-y-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-orange-500/20 text-orange-300 border border-orange-500/30 font-bold">
                  <Store className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-white text-base">Shopee Brasil</h3>
                  <p className="text-[11px] text-slate-400">Com Programa Frete Grátis</p>
                </div>
              </div>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-orange-500/20 text-orange-300 border border-orange-500/30">
                20% + R$ 4/item
              </span>
            </div>

            {!results.channelViability.shopee.viable && (
              <div className="mb-2 p-2 rounded-xl bg-rose-500/15 border border-rose-500/30 text-[10px] text-rose-300 font-semibold">
                Meta da calculadora inviável ({results.channelViability.shopee.totalDeductionsPercent.toFixed(1)}% ≥ 100%; máx. &lt; {results.channelViability.shopee.maxFeasibleMarginPercent.toFixed(1)}%).
              </div>
            )}

            <div className="space-y-2 pt-2 text-xs">
              <div className="flex justify-between text-slate-400">
                <span>Preço de Venda:</span>
                <span className="font-bold text-white">{formatCurrency(shopeeSim.salePrice)}</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Comissão Shopee (20%):</span>
                <span className="text-rose-400">-{formatCurrency(shopeeSim.commissionAmount)}</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Taxa Fixa Transação:</span>
                <span className="text-rose-400">-{formatCurrency(shopeeSim.fixedOrShippingFee)}</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Imposto ({taxPercent}%):</span>
                <span className="text-slate-200">-{formatCurrency(shopeeSim.taxAmount)}</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Custo de Produção da Peça:</span>
                <span className="text-slate-200">-{formatCurrency(cost)}</span>
              </div>
            </div>
          </div>

          <div className="bg-orange-950/40 p-3.5 rounded-2xl border border-orange-500/20 backdrop-blur-md">
            <span className="text-[10px] uppercase font-bold text-orange-400 block tracking-wider">Sobra Líquida no Bolso</span>
            <div className="flex items-baseline justify-between mt-1">
              <span className={`text-2xl font-black ${shopeeSim.netProfit > 0 ? 'text-orange-300' : 'text-rose-400'}`}>
                {formatCurrency(shopeeSim.netProfit)}
              </span>
              <span className="text-xs font-bold text-orange-300 bg-orange-500/20 border border-orange-500/30 px-2 py-0.5 rounded-full">
                {shopeeSim.netMarginPercent.toFixed(1)}% margem
              </span>
            </div>
          </div>
        </div>

        {/* Channel 3: Mercado Livre Clássico ou Premium */}
        <div className="bg-white/[0.04] backdrop-blur-xl rounded-3xl p-5 border border-yellow-500/30 shadow-xl shadow-black/20 space-y-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-yellow-500/20 text-yellow-300 border border-yellow-500/30 font-bold">
                  <DollarSign className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-white text-base">
                    Mercado Livre {isMLPremium ? '(Premium)' : '(Clássico)'}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    {(mlRate * 100).toFixed(0)}% + {testPrice < 79 ? 'R$ 6 taxa fixa (< R$79)' : 'Frete Grátis (≥ R$79)'}
                  </p>
                </div>
              </div>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-yellow-500/20 text-yellow-300 border border-yellow-500/30">
                {(mlRate * 100).toFixed(0)}% + Tarifa
              </span>
            </div>

            {/* Toggle Clássico vs Premium */}
            <div className="flex items-center gap-1.5 p-1 bg-slate-950/60 rounded-xl border border-white/10 mb-3">
              <button
                type="button"
                onClick={() => setMlListingType('classico')}
                className={`flex-1 py-1 px-2 rounded-lg text-[10px] font-bold transition flex items-center justify-center gap-1 cursor-pointer ${
                  !isMLPremium
                    ? 'bg-yellow-400 text-slate-950 shadow-sm'
                    : 'text-slate-400 hover:text-white hover:bg-white/5'
                }`}
              >
                <span>Clássico (14%)</span>
              </button>
              <button
                type="button"
                onClick={() => setMlListingType('premium')}
                className={`flex-1 py-1 px-2 rounded-lg text-[10px] font-bold transition flex items-center justify-center gap-1 cursor-pointer ${
                  isMLPremium
                    ? 'bg-yellow-400 text-slate-950 shadow-sm'
                    : 'text-slate-400 hover:text-white hover:bg-white/5'
                }`}
              >
                <Crown className="w-3 h-3" />
                <span>Premium (19%)</span>
              </button>
            </div>

            {!results.channelViability[mlChannelKey].viable && (
              <div className="mb-2 p-2 rounded-xl bg-rose-500/15 border border-rose-500/30 text-[10px] text-rose-300 font-semibold">
                Meta da calculadora inviável ({results.channelViability[mlChannelKey].totalDeductionsPercent.toFixed(1)}% ≥ 100%; máx. &lt; {results.channelViability[mlChannelKey].maxFeasibleMarginPercent.toFixed(1)}%).
              </div>
            )}

            <div className="space-y-2 pt-1 text-xs">
              <div className="flex justify-between text-slate-400">
                <span>Preço de Venda:</span>
                <span className="font-bold text-white">{formatCurrency(mlSim.salePrice)}</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Comissão ML ({(mlRate * 100).toFixed(0)}%):</span>
                <span className="text-rose-400">-{formatCurrency(mlSim.commissionAmount)}</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>{testPrice < 79 ? 'Taxa Fixa (< R$79):' : 'Frete Obrigatório (≥ R$79):'}</span>
                <span className="text-rose-400">-{formatCurrency(mlSim.fixedOrShippingFee)}</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Imposto ({taxPercent}%):</span>
                <span className="text-slate-200">-{formatCurrency(mlSim.taxAmount)}</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Custo de Produção:</span>
                <span className="text-slate-200">-{formatCurrency(cost)}</span>
              </div>
            </div>
          </div>

          <div className="bg-yellow-950/40 p-3.5 rounded-2xl border border-yellow-500/20 backdrop-blur-md">
            <span className="text-[10px] uppercase font-bold text-yellow-400 block tracking-wider">Sobra Líquida no Bolso</span>
            <div className="flex items-baseline justify-between mt-1">
              <span className={`text-2xl font-black ${mlSim.netProfit > 0 ? 'text-yellow-300' : 'text-rose-400'}`}>
                {formatCurrency(mlSim.netProfit)}
              </span>
              <span className="text-xs font-bold text-yellow-300 bg-yellow-500/20 border border-yellow-500/30 px-2 py-0.5 rounded-full">
                {mlSim.netMarginPercent.toFixed(1)}% margem
              </span>
            </div>
          </div>
        </div>

        {/* Channel 4: Amazon Brasil */}
        <div className="bg-white/[0.04] backdrop-blur-xl rounded-3xl p-5 border border-amber-500/30 shadow-xl shadow-black/20 space-y-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-amber-500/20 text-amber-300 border border-amber-500/30 font-bold">
                  <Store className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-white text-base">Amazon Brasil</h3>
                  <p className="text-[11px] text-slate-400">15% + R$ 3,50 taxa fixa</p>
                </div>
              </div>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                15% + FBA
              </span>
            </div>

            {!results.channelViability.amazon.viable && (
              <div className="mb-2 p-2 rounded-xl bg-rose-500/15 border border-rose-500/30 text-[10px] text-rose-300 font-semibold">
                Meta da calculadora inviável ({results.channelViability.amazon.totalDeductionsPercent.toFixed(1)}% ≥ 100%; máx. &lt; {results.channelViability.amazon.maxFeasibleMarginPercent.toFixed(1)}%).
              </div>
            )}

            <div className="space-y-2 pt-2 text-xs">
              <div className="flex justify-between text-slate-400">
                <span>Preço de Venda:</span>
                <span className="font-bold text-white">{formatCurrency(amazonSim.salePrice)}</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Comissão Amazon (15%):</span>
                <span className="text-rose-400">-{formatCurrency(amazonSim.commissionAmount)}</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Taxa Fixa por Item:</span>
                <span className="text-rose-400">-{formatCurrency(amazonSim.fixedOrShippingFee)}</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Imposto ({taxPercent}%):</span>
                <span className="text-slate-200">-{formatCurrency(amazonSim.taxAmount)}</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Custo de Produção:</span>
                <span className="text-slate-200">-{formatCurrency(cost)}</span>
              </div>
            </div>
          </div>

          <div className="bg-amber-950/40 p-3.5 rounded-2xl border border-amber-500/20 backdrop-blur-md">
            <span className="text-[10px] uppercase font-bold text-amber-400 block tracking-wider">Sobra Líquida no Bolso</span>
            <div className="flex items-baseline justify-between mt-1">
              <span className={`text-2xl font-black ${amazonSim.netProfit > 0 ? 'text-amber-300' : 'text-rose-400'}`}>
                {formatCurrency(amazonSim.netProfit)}
              </span>
              <span className="text-xs font-bold text-amber-300 bg-amber-500/20 border border-amber-500/30 px-2 py-0.5 rounded-full">
                {amazonSim.netMarginPercent.toFixed(1)}% margem
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Deep Insight Alert */}
      <div className="bg-white/[0.04] backdrop-blur-xl rounded-3xl p-6 border border-white/10 shadow-xl space-y-3">
        <div className="flex items-center gap-2 text-white font-bold text-sm">
          <BadgeAlert className="w-5 h-5 text-amber-400" />
          <span>A Armadilha dos R$ 79 no Mercado Livre para Vendedores 3D</span>
        </div>
        <p className="text-xs text-slate-400 leading-relaxed">
          No Mercado Livre, em anúncios abaixo de R$ 79,00 (ex.: R$ 78,90), você paga apenas a comissão + R$ 6,00 de taxa fixa. A partir de R$ 79,00 (≥ R$ 79,00), o Mercado Livre já aplica o frete grátis custeado pelo vendedor (estimado em R$ 19,50 neste simulador, variando conforme peso/CEP).
          Portanto, ao vender entre R$ 79,00 e R$ 99,00, <strong className="text-slate-200">você pode lucrar menos do que se vendesse a R$ 75,00</strong>, a menos que monte um kit com 2 ou 3 peças para diluir o frete!
        </p>
      </div>
    </div>
  );
};
