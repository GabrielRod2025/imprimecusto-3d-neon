import { apiFetch } from '../lib/apiFetch';
import React, { useState, useEffect } from 'react';
import { 
  Check, 
  Sparkles, 
  ShieldCheck, 
  Zap, 
  QrCode, 
  Copy, 
  CheckCircle2, 
  Clock, 
  AlertTriangle, 
  LogOut, 
  Lock, 
  Percent, 
  Store,
  RefreshCw,
  Loader2,
  ExternalLink,
  Crown,
  FileText,
  Calendar,
  ArrowRight,
  HelpCircle,
  Download,
  Users,
  ChevronRight
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { UserAccount, PaymentTransaction, MercadoPagoConfig, PaymentOrder } from '../types';

interface PaywallViewProps {
  currentUser: UserAccount;
  onActivateSubscription: (plan: 'monthly' | 'annual') => void;
  onExtendTrial?: () => void;
  onLogout: () => void;
  onClose?: () => void; // If opened as voluntary modal
  canDismiss?: boolean; // True if trial is still active
  mpConfig?: MercadoPagoConfig;
  onRecordTransaction?: (tx: PaymentTransaction) => void;
  restrictedFeatureNotice?: string | null;
}

export const PaywallView: React.FC<PaywallViewProps> = ({
  currentUser,
  onActivateSubscription,
  onExtendTrial,
  onLogout,
  onClose,
  canDismiss = false,
  onRecordTransaction,
  restrictedFeatureNotice,
}) => {
  const isAdmin = currentUser.role === 'admin';
  const isSubActive = currentUser.subscriptionStatus === 'active';
  const isMonthlyPlanActive = isSubActive && currentUser.subscriptionPlan === 'monthly';
  const isAnnualPlanActive = isSubActive && currentUser.subscriptionPlan === 'annual';

  // If user already has an active subscription, start in management mode.
  // Otherwise, start in checkout mode.
  const [viewMode, setViewMode] = useState<'manage' | 'checkout'>(isSubActive ? 'manage' : 'checkout');

  // If monthly is already active, force annual as the only upgrade target
  const [selectedPlan, setSelectedPlan] = useState<'monthly' | 'annual'>('annual');
  const [paymentMethod, setPaymentMethod] = useState<'pix' | 'mercadolivre'>('pix');
  const [copiedPix, setCopiedPix] = useState(false);

  // API Payment Order state
  const [activeOrder, setActiveOrder] = useState<PaymentOrder | null>(null);
  const [isLoadingOrder, setIsLoadingOrder] = useState(false);
  const [pixError, setPixError] = useState<string | null>(null);
  const [isApproved, setIsApproved] = useState(false);
  const [isPolling, setIsPolling] = useState(false);

  // Checkout Pro state
  const [isGeneratingPreference, setIsGeneratingPreference] = useState(false);
  const [checkoutInitPoint, setCheckoutInitPoint] = useState<string | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  // Prices
  const monthlyPrice = 19.90;
  const annualPrice = 166.80;
  const annualEquivalentMonthly = (annualPrice / 12).toFixed(2);
  const annualSavings = (monthlyPrice * 12 - annualPrice).toFixed(2);

  // Calculate remaining trial time
  const getTrialRemaining = () => {
    if (!currentUser.trialEndsAt) return null;
    const diff = new Date(currentUser.trialEndsAt).getTime() - Date.now();
    if (diff <= 0) return { expired: true, hours: 0, minutes: 0 };
    const hours = Math.floor(diff / (1000 * 60 * 60));
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    return { expired: false, hours, minutes };
  };

  const trialInfo = getTrialRemaining();
  const isTrialActive = currentUser.subscriptionStatus === 'trial' && trialInfo && !trialInfo.expired;

  // Calculate subscription remaining days
  const getSubscriptionDaysRemaining = () => {
    if (!currentUser.subscriptionEndsAt) return 30;
    const diff = new Date(currentUser.subscriptionEndsAt).getTime() - Date.now();
    if (diff <= 0) return 0;
    return Math.ceil(diff / (1000 * 60 * 60 * 24));
  };
  const daysRemaining = getSubscriptionDaysRemaining();

  // 1. Generate dynamic Pix order from Mercado Pago API whenever plan changes (only in checkout mode)
  useEffect(() => {
    if (viewMode !== 'checkout') return;

    // Protection: User with active monthly plan CANNOT generate orders for monthly plan
    if (isMonthlyPlanActive && selectedPlan === 'monthly') {
      setSelectedPlan('annual');
      return;
    }

    let isCancelled = false;

    const createPixOrder = async () => {
      setIsLoadingOrder(true);
      setPixError(null);
      setActiveOrder(null);
      try {
        const res = await apiFetch('/api/payments/create-pix', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: currentUser.id,
            userEmail: currentUser.email,
            userName: currentUser.name,
            plan: selectedPlan,
          }),
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data?.success || !data?.order?.qrCode) {
          if (!isCancelled) {
            setActiveOrder(null);
            setPixError(
              data?.error ||
                'Gateway Mercado Pago indisponível ou não configurado neste ambiente. Nenhum QR Code ou pedido foi gerado.'
            );
          }
          return;
        }

        if (!isCancelled) {
          setActiveOrder(data.order);
          setPixError(null);
        }
      } catch {
        if (!isCancelled) {
          setActiveOrder(null);
          setPixError(
            'Não foi possível comunicar com o servidor de pagamentos para gerar o PIX real. Nenhum pedido foi criado.'
          );
        }
      } finally {
        if (!isCancelled) {
          setIsLoadingOrder(false);
        }
      }
    };

    createPixOrder();

    return () => {
      isCancelled = true;
    };
  }, [viewMode, selectedPlan, currentUser.id, currentUser.email, currentUser.name, isMonthlyPlanActive]);

  // 2. Real-time Payment Polling: only runs when a real gateway order exists and ONLY unlocks on verifiedWithGateway === true
  useEffect(() => {
    if (viewMode !== 'checkout' || !activeOrder?.id || isApproved) return;

    setIsPolling(true);
    const interval = setInterval(async () => {
      try {
        const res = await apiFetch(
          `/api/payments/check-status/${activeOrder.id}?userId=${encodeURIComponent(currentUser.id)}`
        );
        if (res.ok) {
          const data = await res.json();
          if (data.verifiedWithGateway === true && data.status === 'approved') {
            clearInterval(interval);
            setIsPolling(false);
            handlePaymentSuccess(data.order || activeOrder);
          }
        }
      } catch {
        // network polling resilience
      }
    }, 3000);

    return () => {
      clearInterval(interval);
      setIsPolling(false);
    };
  }, [viewMode, activeOrder?.id, isApproved, currentUser.id]);

  const handlePaymentSuccess = (order?: PaymentOrder) => {
    if (isApproved) return;
    setIsApproved(true);

    try {
      confetti({ particleCount: 150, spread: 80, origin: { y: 0.6 } });
    } catch {
      // confetti fallback
    }

    if (onRecordTransaction) {
      const newTx: PaymentTransaction = {
        id: `tx-mp-${order?.mercadoPagoPaymentId || Date.now().toString().slice(-6)}`,
        userId: currentUser.id,
        userEmail: currentUser.email,
        userName: currentUser.name,
        amount: selectedPlan === 'annual' ? annualPrice : monthlyPrice,
        plan: selectedPlan,
        paymentMethod: paymentMethod === 'pix' ? 'pix' : 'mercadolivre',
        gateway: 'mercadopago',
        status: 'approved',
        createdAt: new Date().toISOString(),
        gatewayPaymentId: order?.mercadoPagoPaymentId,
        qrCode: order?.qrCode,
        notes: `Pagamento aprovado automaticamente via Mercado Pago API (${paymentMethod === 'pix' ? 'Pix Instantâneo' : 'Mercado Pago Checkout Pro'}).`,
      };
      onRecordTransaction(newTx);
    }

    // Activate subscription automatically
    onActivateSubscription(selectedPlan);

    // Switch to management view after celebration
    setTimeout(() => {
      setViewMode('manage');
    }, 2500);
  };

  const handleCopyPix = () => {
    if (!activeOrder?.qrCode) return;
    navigator.clipboard.writeText(activeOrder.qrCode);
    setCopiedPix(true);
    setTimeout(() => setCopiedPix(false), 3000);
  };

  // Checkout Pro preference generation (never opens fake URLs)
  const handleOpenMercadoPagoCheckout = async () => {
    if (isMonthlyPlanActive && selectedPlan === 'monthly') {
      setSelectedPlan('annual');
      return;
    }

    setIsGeneratingPreference(true);
    setCheckoutError(null);
    setCheckoutInitPoint(null);
    try {
      const res = await apiFetch('/api/payments/create-preference', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUser.id,
          userEmail: currentUser.email,
          userName: currentUser.name,
          plan: selectedPlan,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success || !data?.initPoint) {
        setCheckoutError(
          data?.error ||
            'Não foi possível criar o link oficial do Checkout Pro no Mercado Pago. Nenhum pedido foi gerado.'
        );
        return;
      }

      setActiveOrder(data.order);
      setCheckoutInitPoint(data.initPoint);
    } catch {
      setCheckoutError(
        'Erro de comunicação ao tentar gerar o Checkout Pro do Mercado Pago. Nenhum pedido foi gerado.'
      );
    } finally {
      setIsGeneratingPreference(false);
    }
  };

  // Download receipt for active subscriber
  const handleDownloadReceipt = () => {
    const planLabel = currentUser.subscriptionPlan === 'annual' ? 'Plano Anual Oficina Pro' : 'Plano Mensal Pro';
    const amount = currentUser.subscriptionPlan === 'annual' ? 'R$ 166,80' : 'R$ 19,90';
    const receiptContent = `========================================================
RECIBO DE ASSINATURA - IMPRIME CUSTO 3D
========================================================
Titular: ${currentUser.name}
E-mail: ${currentUser.email}
ID do Cliente: ${currentUser.id}
Data de Emissão: ${new Date().toLocaleDateString('pt-BR')} ${new Date().toLocaleTimeString('pt-BR')}
Plano Contratado: ${planLabel}
Valor: ${amount}
Status: Aprovado e Ativo
Gateway de Processamento: Mercado Pago Oficial
Vigência até: ${currentUser.subscriptionEndsAt ? new Date(currentUser.subscriptionEndsAt).toLocaleDateString('pt-BR') : '365 dias'}
Recursos Inclusos: Acesso irrestrito a todos os módulos
========================================================
Obrigado por utilizar o ImprimeCusto 3D!
Para dúvidas ou suporte: suporte@imprimecusto3d.com
========================================================`;

    const blob = new Blob([receiptContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `comprovante-assinatura-${currentUser.id}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-950/85 backdrop-blur-2xl overflow-y-auto animate-in fade-in">
      <div className="w-full max-w-4xl bg-white/[0.04] backdrop-blur-2xl rounded-3xl border border-white/10 shadow-2xl shadow-black/80 my-auto p-6 sm:p-8 space-y-6 relative overflow-hidden">
        
        {/* Glow ambient decoration */}
        <div className="absolute top-0 right-1/4 w-80 h-80 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-1/4 w-80 h-80 bg-purple-500/10 rounded-full blur-3xl pointer-events-none" />

        {/* Top Header & Status Banner */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-5">
          <div>
            <div className="flex items-center gap-2 mb-1.5 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                <span>Assinatura ImprimeCusto 3D</span>
              </span>

              {isSubActive && (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center gap-1.5 shadow-sm">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  <Crown className="w-3.5 h-3.5 text-amber-400" />
                  <span>Assinante PRO ({currentUser.subscriptionPlan === 'annual' ? 'Anual' : 'Mensal'})</span>
                </span>
              )}

              {!isSubActive && (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/30 flex items-center gap-1">
                  <Lock className="w-3 h-3" />
                  <span>Plano Básico</span>
                </span>
              )}

              {/* Admin Badge if Master */}
              {isAdmin && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-purple-500/20 text-purple-300 border border-purple-500/40 uppercase tracking-wider">
                  Admin Master
                </span>
              )}
            </div>

            <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
              {viewMode === 'manage' && isSubActive 
                ? 'Gerenciamento da sua Assinatura Pro'
                : 'Desbloqueie Todo o Poder da sua Oficina 3D'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              {viewMode === 'manage' && isSubActive
                ? 'Acompanhe a vigência do seu plano, consulte recibos e gerencie seus benefícios profissionais.'
                : 'A confirmação é 100% automática via API do Mercado Pago assim que o banco processar a transferência.'}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {canDismiss && onClose && (
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 text-xs font-bold rounded-xl transition"
              >
                Voltar à Ferramenta
              </button>
            )}

            <button
              type="button"
              onClick={onLogout}
              className="px-3.5 py-2 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 text-rose-300 text-xs font-bold rounded-xl flex items-center gap-1.5 transition"
              title="Trocar de Conta"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sair</span>
            </button>
          </div>
        </div>

        {/* ---------------------------------------------------- */}
        {/* VIEW 1: DEDICATED SUBSCRIPTION MANAGEMENT FOR PAID USERS */}
        {/* ---------------------------------------------------- */}
        {viewMode === 'manage' && isSubActive ? (
          <div className="space-y-6 animate-in fade-in">
            
            {/* Active Subscription Hero Card */}
            <div className="p-6 bg-gradient-to-br from-indigo-950/60 via-purple-950/40 to-slate-900 border border-indigo-500/30 rounded-3xl shadow-xl relative overflow-hidden">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Status: Ativa & Regular</span>
                    </span>
                    <span className="text-xs text-slate-400">
                      Gateway Mercado Pago
                    </span>
                  </div>

                  <h3 className="text-2xl sm:text-3xl font-black text-white">
                    {currentUser.subscriptionPlan === 'annual'
                      ? 'Plano Anual Oficina Pro'
                      : 'Plano Mensal ImprimeCusto Pro'}
                  </h3>

                  <p className="text-xs sm:text-sm text-slate-300 max-w-xl leading-relaxed">
                    Sua assinatura está ativa com acesso irrestrito a todos os cálculos, radar de concorrência, simulador de marketplaces, catálogo de peças e integrações.
                  </p>
                </div>

                {/* Days remaining badge & price */}
                <div className="p-5 bg-white/[0.04] border border-white/10 rounded-2xl flex flex-col items-center justify-center text-center shrink-0 min-w-[200px]">
                  <span className="text-[11px] uppercase font-bold text-slate-400 tracking-wider">
                    Período Restante
                  </span>
                  <div className="flex items-baseline gap-1 my-1">
                    <span className="text-3xl font-black text-emerald-400">{daysRemaining}</span>
                    <span className="text-xs text-slate-400">dias de acesso</span>
                  </div>
                  <span className="text-[11px] text-indigo-300 font-medium">
                    Válido até {currentUser.subscriptionEndsAt ? new Date(currentUser.subscriptionEndsAt).toLocaleDateString('pt-BR') : '30 dias'}
                  </span>
                </div>
              </div>

              {/* Progress bar of current period */}
              <div className="mt-5 pt-4 border-t border-white/10">
                <div className="flex items-center justify-between text-xs text-slate-400 mb-1.5">
                  <span>Ciclo de Cobrança Atual</span>
                  <span className="text-emerald-400 font-semibold">{daysRemaining} dias restantes</span>
                </div>
                <div className="w-full bg-slate-800 rounded-full h-2 overflow-hidden">
                  <div 
                    className="bg-gradient-to-r from-indigo-500 to-emerald-400 h-2 rounded-full" 
                    style={{ width: `${Math.min(100, Math.max(10, (daysRemaining / (currentUser.subscriptionPlan === 'annual' ? 365 : 30)) * 100))}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Unlocked Features & Value Delivery Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-5 bg-white/[0.03] border border-white/10 rounded-2xl space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-indigo-300 flex items-center gap-1.5">
                  <Check className="w-4 h-4 text-emerald-400" />
                  <span>Benefícios 100% Desbloqueados na sua Conta</span>
                </h4>
                <ul className="space-y-2 text-xs text-slate-200">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>Calculadora completa de filamento, energia e depreciação</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>Radar de concorrentes com preços médios (Shopee e Mercado Livre)</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>Simulador de retenção líquida e margem real por canal de venda</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>Orçamentos e propostas comerciais formatadas para WhatsApp</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>Histórico em nuvem e exportação de orçamentos para WhatsApp</span>
                  </li>
                </ul>
              </div>

              {/* Subscription Actions & Tools */}
              <div className="p-5 bg-white/[0.03] border border-white/10 rounded-2xl space-y-3 flex flex-col justify-between">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <Crown className="w-4 h-4 text-amber-400" />
                    <span>Ações da Assinatura</span>
                  </h4>
                  <p className="text-xs text-slate-300 mt-1">
                    Precisa migrar de plano, emitir comprovante ou renovar antecipadamente?
                  </p>
                </div>

                <div className="space-y-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setViewMode('checkout')}
                    className="w-full py-2.5 px-4 bg-gradient-to-r from-indigo-500 to-purple-500 hover:from-indigo-400 hover:to-purple-400 text-white font-bold rounded-xl text-xs transition shadow-lg shadow-indigo-500/25 flex items-center justify-center gap-2"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>
                      {currentUser.subscriptionPlan === 'monthly'
                        ? 'Fazer Upgrade para o Plano Anual (Economize 30%)'
                        : 'Renovar ou Alterar Forma de Pagamento'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={handleDownloadReceipt}
                    className="w-full py-2.5 px-4 bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10 rounded-xl text-xs font-semibold transition flex items-center justify-center gap-2"
                  >
                    <Download className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Baixar Comprovante de Assinatura</span>
                  </button>
                </div>

                <div className="pt-2 border-t border-white/5 text-[11px] text-slate-400 flex items-center justify-between">
                  <span>Cancelamento sem taxas a qualquer momento</span>
                  <span className="text-emerald-400 font-medium">Garantia Ativa</span>
                </div>
              </div>
            </div>

            {/* Support & Transparency Box */}
            <div className="p-4 bg-slate-900/60 border border-white/10 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-400">
              <div className="flex items-center gap-2.5 text-center sm:text-left">
                <HelpCircle className="w-4 h-4 text-indigo-400 shrink-0" />
                <span>
                  Dúvidas sobre sua assinatura ou precisa de suporte prioritário? Fale diretamente com nossa equipe.
                </span>
              </div>
              <a
                href="mailto:suporte@imprimecusto3d.com"
                className="px-4 py-2 bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-300 border border-indigo-500/30 rounded-xl font-bold text-xs shrink-0 transition"
              >
                Suporte do Assinante
              </a>
            </div>

          </div>
        ) : (
          /* ---------------------------------------------------- */
          /* VIEW 2: CHECKOUT & UPGRADE / PAYMENT SELECTION FLOW   */
          /* ---------------------------------------------------- */
          <div className="space-y-6">
            
            {/* Switch back to management view if user already has an active sub */}
            {isSubActive && (
              <div className="flex items-center justify-between p-3 bg-indigo-500/10 border border-indigo-500/30 rounded-2xl text-xs">
                <span className="text-indigo-300">
                  Você já possui uma assinatura ativa ({currentUser.subscriptionPlan === 'annual' ? 'Anual' : 'Mensal'}).
                </span>
                <button
                  type="button"
                  onClick={() => setViewMode('manage')}
                  className="font-bold text-white underline hover:text-indigo-200"
                >
                  ← Voltar ao Gerenciamento
                </button>
              </div>
            )}

            {/* Restricted Feature Alert Banner */}
            {restrictedFeatureNotice && (
              <div className="p-4 sm:p-5 bg-gradient-to-r from-amber-500/15 via-orange-500/10 to-slate-900 border border-amber-500/30 rounded-2xl flex items-start gap-3.5 text-amber-200 text-xs sm:text-sm animate-in fade-in shadow-lg">
                <div className="p-2.5 bg-amber-500/20 text-amber-300 rounded-xl border border-amber-500/30 shrink-0 mt-0.5">
                  <Lock className="w-5 h-5" />
                </div>
                <div className="space-y-1 flex-1">
                  <div className="font-extrabold text-white text-sm sm:text-base flex items-center gap-2 flex-wrap">
                    <span>Recurso Exclusivo: {restrictedFeatureNotice}</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-400 text-slate-950 uppercase tracking-wider">
                      Requer Plano Ativo
                    </span>
                  </div>
                  <p className="text-slate-300 leading-relaxed text-xs">
                    Para liberar <strong>{restrictedFeatureNotice}</strong> e todas as ferramentas profissionais de cálculo e precificação, ative seu plano abaixo. O reconhecimento do pagamento é automático via API.
                  </p>
                </div>
              </div>
            )}

            {/* Success Banner if Approved */}
            {isApproved && (
              <div className="p-5 bg-emerald-500/20 border border-emerald-500/40 rounded-3xl flex flex-col sm:flex-row items-center justify-between gap-4 animate-in zoom-in shadow-xl shadow-emerald-950/40">
                <div className="flex items-center gap-3.5 text-center sm:text-left">
                  <div className="p-3 bg-emerald-500/30 rounded-2xl border border-emerald-400/40 text-emerald-300">
                    <CheckCircle2 className="w-8 h-8" />
                  </div>
                  <div>
                    <h3 className="text-base sm:text-lg font-black text-white">
                      Pagamento Confirmado pelo Mercado Pago!
                    </h3>
                    <p className="text-xs sm:text-sm text-emerald-200 mt-0.5">
                      Sua assinatura <strong>{selectedPlan === 'annual' ? 'Oficina Pro Anual' : 'Pro Mensal'}</strong> foi ativada com sucesso.
                    </p>
                  </div>
                </div>

                {onClose && (
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-6 py-3 bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-black text-xs sm:text-sm rounded-xl transition shadow-lg shadow-emerald-500/30"
                  >
                    Acessar Ferramenta Agora
                  </button>
                )}
              </div>
            )}

            {/* Active Monthly Plan Alert Banner */}
            {isMonthlyPlanActive && (
              <div className="p-4 sm:p-5 bg-gradient-to-r from-amber-500/15 via-orange-500/10 to-slate-900 border border-amber-500/30 rounded-2xl flex items-start gap-3.5 text-amber-200 text-xs sm:text-sm animate-in fade-in shadow-lg">
                <div className="p-2.5 bg-amber-500/20 text-amber-300 rounded-xl border border-amber-500/30 shrink-0 mt-0.5">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div className="space-y-1.5 flex-1">
                  <div className="font-extrabold text-white text-sm sm:text-base flex items-center gap-2 flex-wrap">
                    <span>Você já possui o Plano Mensal (R$ 19,90) Ativo!</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-400 text-slate-950 uppercase tracking-wider">
                      Assinatura Ativa
                    </span>
                  </div>
                  <p className="text-slate-300 leading-relaxed text-xs">
                    Sua conta já possui acesso regular ao plano de R$ 19,90. O pagamento repetido deste plano está bloqueado para evitar cobranças em duplicidade.
                  </p>
                  <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-amber-500/20 mt-1">
                    <span className="text-amber-300 font-semibold flex items-center gap-1.5 text-xs">
                      <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
                      <span>Sugestão: Deseja mais economia? Faça o upgrade para o <strong>Plano Anual</strong> e economize 30%!</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedPlan('annual')}
                      className="px-3.5 py-1.5 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black rounded-xl text-xs shrink-0 self-start sm:self-auto transition shadow-sm"
                    >
                      Selecionar Plano Anual
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Plan Cards Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              
              {/* PLAN 1: MENSAL (R$ 19,90) */}
              <div
                onClick={() => {
                  if (isMonthlyPlanActive) return;
                  setSelectedPlan('monthly');
                }}
                className={`rounded-3xl p-6 border transition-all relative flex flex-col justify-between ${
                  isMonthlyPlanActive
                    ? 'bg-slate-900/60 border-emerald-500/30 ring-1 ring-emerald-500/20 cursor-default'
                    : selectedPlan === 'monthly'
                    ? 'cursor-pointer bg-indigo-600/15 border-indigo-500 shadow-xl shadow-indigo-500/20 ring-1 ring-indigo-500'
                    : 'cursor-pointer bg-white/[0.03] border-white/10 hover:border-white/20'
                }`}
              >
                {/* Active Plan Badge if user is subscribed to monthly */}
                {isMonthlyPlanActive && (
                  <div className="absolute -top-3 left-6 px-3 py-1 bg-emerald-500 text-slate-950 font-black text-[11px] rounded-full shadow-lg flex items-center gap-1 uppercase tracking-wider">
                    <Check className="w-3.5 h-3.5" />
                    <span>Plano Atual Ativo</span>
                  </div>
                )}

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                      Plano Mensal
                    </span>
                    <div className={`w-5 h-5 rounded-full flex items-center justify-center border ${
                      isMonthlyPlanActive
                        ? 'border-emerald-400 bg-emerald-500 text-slate-950'
                        : selectedPlan === 'monthly'
                        ? 'border-indigo-400 bg-indigo-500 text-white'
                        : 'border-white/20'
                    }`}>
                      {(isMonthlyPlanActive || selectedPlan === 'monthly') && <Check className="w-3 h-3" />}
                    </div>
                  </div>

                  <div className="my-3">
                    <div className="flex items-baseline gap-1">
                      <span className="text-3xl font-black text-white">R$ 19,90</span>
                      <span className="text-xs text-slate-400">/ mês</span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1">
                      Sem fidelidade, renove todo mês e cancele quando desejar.
                    </p>
                  </div>

                  {/* If user already has this monthly plan active */}
                  {isMonthlyPlanActive ? (
                    <div className="my-4 p-4 bg-amber-500/10 border border-amber-500/30 rounded-2xl space-y-2.5 text-xs">
                      <div className="flex items-start gap-2 text-amber-300">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
                        <div>
                          <span className="font-bold text-white block">Plano de R$ 19,90 já está ativo!</span>
                          <p className="text-slate-300 text-[11px] leading-relaxed mt-0.5">
                            Você já possui este plano ativo em sua conta. Não é possível realizar um novo pagamento para evitar cobrança duplicada.
                          </p>
                        </div>
                      </div>

                      <div className="pt-2.5 border-t border-amber-500/20">
                        <span className="font-bold text-amber-300 flex items-center gap-1 text-[11px]">
                          <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                          <span>Sugestão de Economia:</span>
                        </span>
                        <p className="text-slate-300 text-[11px] mt-1 leading-relaxed">
                          Migre para o <strong>Plano Anual Oficina Pro</strong> por R$ 166,80 (equivalente a <strong>R$ 13,90/mês</strong>) e economize <strong>30%</strong> no ano todo!
                        </p>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedPlan('annual');
                          }}
                          className="w-full mt-3 py-2 px-3 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black rounded-xl text-xs transition shadow-md flex items-center justify-center gap-1.5"
                        >
                          <span>Migrar para o Plano Anual (30% OFF)</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <ul className="space-y-2.5 text-xs text-slate-300 border-t border-white/10 pt-4 my-4">
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span>Calculadora completa de filamento, energia e desgaste</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span>Radar de concorrência e preços médios</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span>Simulador de retenção Shopee & Mercado Livre</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span>Catálogo de peças & gerador de propostas para WhatsApp</span>
                      </li>
                    </ul>
                  )}
                </div>

                <div className="text-[11px] text-slate-400 text-center pt-2">
                  {isMonthlyPlanActive ? (
                    <span className="text-emerald-400 font-semibold">Assinatura ativa e vigente</span>
                  ) : (
                    'Cobrança recorrente mensal de R$ 19,90'
                  )}
                </div>
              </div>

              {/* PLAN 2: ANUAL (R$ 166,80 - DESTAQUE) */}
              <div
                onClick={() => setSelectedPlan('annual')}
                className={`cursor-pointer rounded-3xl p-6 border transition-all relative flex flex-col justify-between ${
                  selectedPlan === 'annual'
                    ? 'bg-gradient-to-b from-indigo-500/20 via-purple-500/10 to-transparent border-indigo-400 shadow-2xl shadow-indigo-500/25 ring-2 ring-indigo-400/50'
                    : 'bg-white/[0.03] border-white/10 hover:border-white/20'
                }`}
              >
                {/* Best Value / Migration Badge */}
                <div className="absolute -top-3 right-6 px-3 py-1 bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-black text-[11px] rounded-full shadow-lg flex items-center gap-1 uppercase tracking-wider">
                  <Percent className="w-3.5 h-3.5" />
                  <span>{isMonthlyPlanActive ? 'Recomendado para Upgrade (Economize 30%)' : 'Mais Vantajoso (Economize 30%)'}</span>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <div>
                      <span className="text-xs font-black text-indigo-300 uppercase tracking-wider">
                        Plano Anual Oficina Pro
                      </span>
                      <span className="ml-2 text-[10px] text-emerald-400 font-bold bg-emerald-500/20 px-2 py-0.5 rounded-full border border-emerald-500/30">
                        Economize R$ {annualSavings}
                      </span>
                    </div>
                    <div className={`w-5 h-5 rounded-full flex items-center justify-center border ${
                      selectedPlan === 'annual'
                        ? 'border-indigo-400 bg-indigo-500 text-white'
                        : 'border-white/20'
                    }`}>
                      {selectedPlan === 'annual' && <Check className="w-3 h-3" />}
                    </div>
                  </div>

                  <div className="my-3">
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-3xl sm:text-4xl font-black text-white">R$ 166,80</span>
                      <span className="text-xs text-slate-400">/ ano</span>
                    </div>
                    <p className="text-xs text-indigo-300 font-semibold mt-1 flex items-center gap-1">
                      <Zap className="w-3.5 h-3.5 text-amber-400" />
                      <span>Equivalente a apenas R$ {annualEquivalentMonthly} / mês</span>
                    </p>
                  </div>

                  <ul className="space-y-2.5 text-xs text-slate-200 border-t border-white/10 pt-4 my-4">
                    <li className="flex items-center gap-2 font-semibold text-white">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>Acesso irrestrito por 1 ano completo (365 dias)</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>Todos os recursos do plano mensal inclusos</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>Atualizações automáticas de taxas Shopee/ML 2025-2026</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>Suporte prioritário e novos módulos em primeira mão</span>
                    </li>
                  </ul>
                </div>

                <div className="text-[11px] text-indigo-300/80 text-center pt-2 font-medium">
                  Pagamento via Pix instantâneo ou Mercado Pago (R$ 166,80/ano)
                </div>
              </div>
            </div>

            {/* Payment Methods Section (Pix and Mercado Pago only - Credit Card removed) */}
            <div className="bg-white/[0.03] rounded-3xl p-5 sm:p-6 border border-white/10 space-y-4">
              <div className="flex items-center justify-between border-b border-white/10 pb-3 flex-wrap gap-2">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Lock className="w-4 h-4 text-emerald-400" />
                  <span>Forma de Pagamento Oficial</span>
                </h3>

                {/* Toggle Pix vs Mercado Pago */}
                <div className="flex flex-wrap p-1 bg-white/[0.04] rounded-xl border border-white/10 gap-1">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('pix')}
                    className={`px-3.5 py-1.5 text-xs font-bold rounded-lg flex items-center gap-1.5 transition ${
                      paymentMethod === 'pix'
                        ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    <span>Pix Instantâneo (API)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('mercadolivre')}
                    className={`px-3.5 py-1.5 text-xs font-bold rounded-lg flex items-center gap-1.5 transition ${
                      paymentMethod === 'mercadolivre'
                        ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Store className="w-3.5 h-3.5" />
                    <span>Mercado Pago</span>
                  </button>
                </div>
              </div>

              {/* METHOD 1: PIX WITH AUTOMATIC API VERIFICATION (NO MANUAL CONFIRM BUTTON) */}
              {paymentMethod === 'pix' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 items-center">
                    
                    {/* Dynamic QR Code from Mercado Pago API */}
                    <div className="flex flex-col items-center justify-center p-4 bg-white/[0.04] rounded-2xl border border-white/10 text-center">
                      <div className="w-36 h-36 bg-white p-2 rounded-xl shadow-inner flex items-center justify-center relative overflow-hidden">
                        {isLoadingOrder ? (
                          <div className="flex flex-col items-center justify-center gap-2 text-slate-700">
                            <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
                            <span className="text-[10px] font-bold">Gerando Pix...</span>
                          </div>
                        ) : activeOrder?.qrCodeBase64 ? (
                          <img 
                            src={activeOrder.qrCodeBase64} 
                            alt="QR Code Pix Mercado Pago" 
                            className="w-full h-full object-contain"
                          />
                        ) : (
                          <div className="flex flex-col items-center justify-center text-slate-600 p-2 text-center">
                            <AlertTriangle className="w-7 h-7 text-amber-500 mb-1" />
                            <span className="text-[9px] font-bold leading-tight">PIX indisponível</span>
                          </div>
                        )}
                      </div>
                      <span className="text-[11px] text-slate-400 mt-2 font-medium">
                        {activeOrder?.qrCodeBase64
                          ? 'Aponte a câmera do app do seu banco'
                          : 'Requer gateway Mercado Pago configurado'}
                      </span>
                    </div>

                    {/* Pix Copia e Cola and Live API Listener */}
                    <div className="sm:col-span-2 space-y-3.5">
                      {pixError ? (
                        <div className="p-4 bg-rose-950/50 border border-rose-500/40 rounded-2xl space-y-1.5">
                          <div className="flex items-center gap-2 text-rose-300 text-xs font-bold">
                            <AlertTriangle className="w-4 h-4 shrink-0" />
                            <span>Cobrança PIX indisponível no momento</span>
                          </div>
                          <p className="text-[11px] text-rose-200/90 leading-relaxed">
                            {pixError}
                          </p>
                        </div>
                      ) : (
                        <>
                          <div>
                            <label className="block text-xs font-semibold text-slate-300 mb-1 flex items-center justify-between">
                              <span>Código Pix Copia e Cola ({selectedPlan === 'monthly' ? 'R$ 19,90' : 'R$ 166,80'})</span>
                              <span className="text-[10px] text-slate-400 font-mono">Válido por 30 min</span>
                            </label>
                            <div className="flex items-center gap-2">
                              <input
                                type="text"
                                readOnly
                                value={isLoadingOrder ? 'Gerando código Pix dinâmico...' : (activeOrder?.qrCode || '')}
                                className="w-full text-xs font-mono bg-black/40 text-slate-300 border border-white/10 rounded-xl p-2.5 truncate select-all focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={handleCopyPix}
                                disabled={isLoadingOrder || !activeOrder?.qrCode}
                                className="px-3.5 py-2.5 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/30 rounded-xl text-xs font-bold flex items-center gap-1.5 transition shrink-0 disabled:opacity-50"
                              >
                                {copiedPix ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                                <span>{copiedPix ? 'Copiado!' : 'Copiar Pix'}</span>
                              </button>
                            </div>
                          </div>

                          {activeOrder?.id && (
                            <div className="p-4 bg-slate-900/90 border border-emerald-500/30 rounded-2xl space-y-2 shadow-lg shadow-emerald-950/20">
                              <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2.5">
                                  <span className="relative flex h-3 w-3">
                                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                                    <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
                                  </span>
                                  <span className="text-xs font-bold text-emerald-300">
                                    Aguardando confirmação real do Mercado Pago...
                                  </span>
                                </div>

                                <span className="text-[10px] font-mono text-emerald-400/80 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20 flex items-center gap-1">
                                  <RefreshCw className={`w-3 h-3 ${isPolling ? 'animate-spin' : ''}`} />
                                  <span>Verificação via API</span>
                                </span>
                              </div>

                              <p className="text-[11px] text-slate-300 leading-relaxed">
                                Assim que o pagamento for confirmado pela <strong>API oficial do Mercado Pago</strong>, o plano é liberado automaticamente.
                              </p>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* METHOD 2: MERCADO LIVRE / MERCADO PAGO (CHECKOUT PRO) */}
              {paymentMethod === 'mercadolivre' && (
                <div className="p-5 bg-gradient-to-r from-amber-950/20 via-slate-900 to-indigo-950/20 border border-amber-500/30 rounded-2xl space-y-4">
                  <div className="flex items-start gap-3">
                    <div className="p-3 bg-amber-500/20 text-amber-300 rounded-xl border border-amber-500/30 shrink-0">
                      <Store className="w-6 h-6" />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-white">
                        Pague com Saldo Mercado Livre ou Mercado Pago
                      </h4>
                      <p className="text-xs text-slate-300 mt-1">
                        Utilize o <strong>saldo em conta</strong>, limite do <strong>Mercado Crédito</strong> ou os cartões já salvos na sua conta Mercado Livre no ambiente oficial do Checkout Pro.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div className="p-3 bg-white/[0.03] rounded-xl border border-white/5 flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span className="text-slate-200">Saldo Mercado Pago</span>
                    </div>
                    <div className="p-3 bg-white/[0.03] rounded-xl border border-white/5 flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span className="text-slate-200">Mercado Crédito</span>
                    </div>
                    <div className="p-3 bg-white/[0.03] rounded-xl border border-white/5 flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span className="text-slate-200">Cartões Salvos no ML</span>
                    </div>
                  </div>

                  {checkoutError && (
                    <div className="p-3.5 bg-rose-950/50 border border-rose-500/40 rounded-xl text-xs text-rose-200 flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                      <span>{checkoutError}</span>
                    </div>
                  )}

                  {checkoutInitPoint && (
                    <div className="p-3.5 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-xs text-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <span>Link oficial de pagamento gerado pelo Mercado Pago.</span>
                      <a
                        href={checkoutInitPoint}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 font-bold border border-emerald-500/40 transition shrink-0"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Abrir Checkout Oficial</span>
                      </a>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={isGeneratingPreference || isApproved}
                    onClick={handleOpenMercadoPagoCheckout}
                    className="w-full py-3.5 px-4 bg-gradient-to-r from-amber-500 via-amber-400 to-yellow-400 hover:from-amber-400 hover:to-yellow-300 text-slate-950 font-black rounded-xl text-xs sm:text-sm transition shadow-lg shadow-amber-500/20 flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {isGeneratingPreference ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-slate-950" />
                        <span>Conectando ao Checkout Pro Mercado Pago...</span>
                      </>
                    ) : (
                      <>
                        <ExternalLink className="w-4 h-4" />
                        <span>
                          {checkoutInitPoint
                            ? 'Gerar Novo Link Checkout Pro'
                            : `Gerar Checkout Pro Mercado Pago (${selectedPlan === 'monthly' ? 'R$ 19,90' : 'R$ 166,80'})`}
                        </span>
                      </>
                    )}
                  </button>
                </div>
              )}

              <div className="text-center pt-1">
                <span className="text-[11px] text-slate-400 flex items-center justify-center gap-1.5">
                  <Lock className="w-3 h-3 text-emerald-400" />
                  <span>Transação protegida por criptografia de ponta a ponta e gateway oficial Mercado Pago.</span>
                </span>
              </div>
            </div>

          </div>
        )}

        {/* Footer */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 text-xs text-slate-400 border-t border-white/10">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>Garantia incondicional de 7 dias ou cancelamento sem taxas</span>
          </div>
          {void onExtendTrial}
        </div>

      </div>
    </div>
  );
};
