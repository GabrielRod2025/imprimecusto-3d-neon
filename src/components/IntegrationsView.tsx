import { apiFetch } from '../lib/apiFetch';
import React, { useState, useEffect } from 'react';
import { 
  CheckCircle2, 
  AlertCircle, 
  RotateCcw, 
  ExternalLink, 
  Unlink, 
  Link as LinkIcon, 
  Copy, 
  Check, 
  RefreshCw, 
  ShieldCheck, 
  HelpCircle, 
  Sparkles, 
  Layers, 
  ChevronRight, 
  ChevronDown, 
  ShoppingBag, 
  Wallet, 
  ArrowUpRight, 
  Tag, 
  TrendingUp, 
  Info,
  KeyRound,
  Bell,
  Eye,
  Activity,
  Zap,
  Lock
} from 'lucide-react';
import { 
  UserAccount, 
  IntegrationStatusResponse, 
  MercadoLivreListing, 
  MercadoPagoWebhookEvent, 
  IntegrationsSummary 
} from '../types';
import { formatCurrency } from '../utils/calculations';

interface IntegrationsViewProps {
  currentUser: UserAccount | null;
  onTriggerToast?: (message: string) => void;
  onOpenSubscription?: () => void;
  hasActivePlan?: boolean;
}

export const IntegrationsView: React.FC<IntegrationsViewProps> = ({
  currentUser,
  onTriggerToast,
  onOpenSubscription,
  hasActivePlan = true,
}) => {
  const userId = currentUser?.id || 'default-user';

  // State for integration statuses
  const [integrations, setIntegrations] = useState<IntegrationsSummary>({
    mercadolivre: { platform: 'mercadolivre', status: 'disconnected' },
    mercadopago: { platform: 'mercadopago', status: 'disconnected' },
  });

  const [isLoading, setIsLoading] = useState(true);
  const [isSyncingML, setIsSyncingML] = useState(false);
  const [isRefreshingML, setIsRefreshingML] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  // Mercado Livre listings & selected listing for detailed analysis
  const [mlListings, setMlListings] = useState<MercadoLivreListing[]>([]);
  const [selectedListing, setSelectedListing] = useState<MercadoLivreListing | null>(null);
  const [showMlListingsDrawer, setShowMlListingsDrawer] = useState(false);

  // Mercado Pago webhook logs
  const [mpWebhooks, setMpWebhooks] = useState<MercadoPagoWebhookEvent[]>([]);
  const [showMpWebhooksDrawer, setShowMpWebhooksDrawer] = useState(false);

  // Direct credentials modal for Mercado Pago
  const [showDirectCredentialsModal, setShowDirectCredentialsModal] = useState(false);
  const [directAccessToken, setDirectAccessToken] = useState('');
  const [directPublicKey, setDirectPublicKey] = useState('');
  const [isSavingDirectCredentials, setIsSavingDirectCredentials] = useState(false);

  // Help / Guide modal
  const [showHelpModal, setShowHelpModal] = useState(false);

  // Copied states
  const [copiedWebhookUrl, setCopiedWebhookUrl] = useState(false);
  const [copiedRedirectUri, setCopiedRedirectUri] = useState(false);

  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const webhookUrl = `${currentOrigin}/api/integrations/mercadopago/webhook`;
  const mlRedirectUri = `${currentOrigin}/api/ml/oauth-callback`;

  // Fetch integration statuses
  const fetchStatus = async () => {
    try {
      setIsLoading(true);
      const res = await apiFetch(`/api/integrations/status?userId=${encodeURIComponent(userId)}`);
      if (res.ok) {
        const data: IntegrationsSummary = await res.json();
        setIntegrations(data);

        // If Mercado Livre is connected, fetch its listings
        if (data.mercadolivre.status === 'connected') {
          fetchMlListings();
        }

        // If Mercado Pago is connected, fetch its webhooks
        if (data.mercadopago.status === 'connected') {
          fetchMpWebhooks();
        }
      }
    } catch (err) {
      console.error('Failed to fetch integrations status:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchMlListings = async () => {
    try {
      const res = await apiFetch(`/api/integrations/mercadolivre/listings?userId=${encodeURIComponent(userId)}`);
      if (res.ok) {
        const data = await res.json();
        setMlListings(data.items || []);
        if (data.items?.length > 0 && !selectedListing) {
          setSelectedListing(data.items[0]);
        }
      }
    } catch (err) {
      console.error('Failed to fetch ML listings:', err);
    }
  };

  const fetchMpWebhooks = async () => {
    try {
      const res = await apiFetch(`/api/integrations/mercadopago/webhooks?userId=${encodeURIComponent(userId)}`);
      if (res.ok) {
        const data = await res.json();
        setMpWebhooks(data.events || []);
      }
    } catch (err) {
      console.error('Failed to fetch MP webhooks:', err);
    }
  };

  useEffect(() => {
    fetchStatus();

    // Check for query parameters returned from OAuth callback
    const params = new URLSearchParams(window.location.search);
    const mlStatus = params.get('ml_status');
    const mlError = params.get('ml_error');
    const mpStatus = params.get('mp_status');
    const mpError = params.get('mp_error');

    if (mlStatus === 'success') {
      onTriggerToast?.('✅ Mercado Livre conectado com sucesso!');
      // Clean query params
      window.history.replaceState({}, document.title, window.location.pathname);
      fetchStatus();
    } else if (mlStatus === 'error') {
      setActionError(mlError || 'Erro ao autorizar conexão com Mercado Livre.');
      window.history.replaceState({}, document.title, window.location.pathname);
    }

    if (mpStatus === 'success') {
      onTriggerToast?.('✅ Mercado Pago conectado com sucesso!');
      window.history.replaceState({}, document.title, window.location.pathname);
      fetchStatus();
    } else if (mpStatus === 'error') {
      setActionError(mpError || 'Erro ao autorizar conexão com Mercado Pago.');
      window.history.replaceState({}, document.title, window.location.pathname);
    }
    // Listen for OAuth popup completion via postMessage, BroadcastChannel, and localStorage
    const handleOAuthData = (data: any) => {
      if (!data || typeof data !== 'object') return;
      if (data.type === 'OAUTH_AUTH_SUCCESS' && data.platform === 'mercadolivre') {
        const nick = data.account?.nickname || data.nickname || 'Mercado Livre';
        onTriggerToast?.(`✅ Loja "${nick}" conectada via OAuth com sucesso!`);
        fetchStatus();
      } else if (data.type === 'OAUTH_AUTH_ERROR' && data.platform === 'mercadolivre') {
        setActionError(data.error || 'Erro ao autorizar conexão com Mercado Livre.');
      }
    };

    const handleMessage = (event: MessageEvent) => handleOAuthData(event.data);
    const handleStorage = (event: StorageEvent) => {
      if (event.key === 'imprimecusto_ml_oauth_event' && event.newValue) {
        try {
          handleOAuthData(JSON.parse(event.newValue));
        } catch {}
      }
    };

    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        bc = new BroadcastChannel('mercadolivre_oauth_channel');
        bc.onmessage = event => handleOAuthData(event.data);
      } catch {}
    }

    window.addEventListener('message', handleMessage);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('message', handleMessage);
      window.removeEventListener('storage', handleStorage);
      if (bc) bc.close();
    };
  }, [userId]);

  // Connect with Mercado Livre via OAuth Popup Window (synchronous open to prevent popup blocker)
  const handleConnectMercadoLivre = async () => {
    try {
      setActionError(null);
      const width = 560;
      const height = 720;
      const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - width) / 2));
      const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - height) / 2));
      const popup = window.open('about:blank',
        'MercadoLivreOAuthPopup',
        `width=${width},height=${height},left=${left},top=${top},resizable=yes,scrollbars=yes,status=yes`
      );
      try {
        const response = await apiFetch('/api/integrations/mercadolivre/auth-url');
        if (!response.ok) throw new Error('Não foi possível iniciar a conexão.');
        const data = await response.json();
        if (popup) popup.location.href = data.url;
        else window.location.assign(data.url);
      } catch (error) { popup?.close(); throw error; }
    } catch (err: any) {
      setActionError(err.message || 'Falha ao iniciar autenticação.');
    }
  };

  // Sync Mercado Livre listings
  const handleSyncMercadoLivre = async () => {
    try {
      setIsSyncingML(true);
      setActionError(null);
      const res = await apiFetch('/api/integrations/mercadolivre/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId }),
      });
      const data = await res.json();
      if (data.success) {
        onTriggerToast?.(`✅ ${data.itemCount} anúncios sincronizados com sucesso!`);
        setMlListings(data.items || []);
        if (data.items?.length > 0) {
          setSelectedListing(data.items[0]);
        }
        fetchStatus();
      } else {
        throw new Error(data.error || 'Erro na sincronização.');
      }
    } catch (err: any) {
      setActionError(err.message);
    } finally {
      setIsSyncingML(false);
    }
  };

  // Refresh Mercado Livre Token
  const handleRefreshMercadoLivreToken = async () => {
    try {
      setIsRefreshingML(true);
      setActionError(null);
      const res = await apiFetch('/api/integrations/mercadolivre/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId }),
      });
      const data = await res.json();
      if (data.success) {
        onTriggerToast?.('🔄 Token do Mercado Livre renovado com sucesso!');
        fetchStatus();
      } else {
        throw new Error(data.error || 'Falha ao renovar token.');
      }
    } catch (err: any) {
      setActionError(err.message);
    } finally {
      setIsRefreshingML(false);
    }
  };

  // Disconnect Mercado Livre
  const handleDisconnectMercadoLivre = async () => {
    if (!window.confirm('Deseja realmente desconectar sua conta do Mercado Livre? Seus anúncios e tokens salvos serão removidos.')) {
      return;
    }
    try {
      const res = await apiFetch('/api/integrations/mercadolivre/disconnect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId }),
      });
      if (res.ok) {
        onTriggerToast?.('Mercado Livre desconectado com sucesso.');
        setMlListings([]);
        setSelectedListing(null);
        fetchStatus();
      }
    } catch (err: any) {
      setActionError(err.message);
    }
  };

  // Connect Mercado Pago OAuth
  const handleConnectMercadoPago = async () => {
    try {
      setActionError(null);
      const res = await apiFetch(`/api/integrations/mercadopago/auth-url?userId=${encodeURIComponent(userId)}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.url) {
        throw new Error(
          data?.error || 'Mercado Pago OAuth não está configurado neste ambiente.'
        );
      }
      window.location.href = data.url;
    } catch (err: any) {
      setActionError(err.message || 'Falha ao iniciar autenticação com Mercado Pago.');
    }
  };

  // Save Direct Mercado Pago Credentials
  const handleSaveDirectCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!directAccessToken.trim()) return;

    try {
      setIsSavingDirectCredentials(true);
      setActionError(null);
      const res = await apiFetch('/api/integrations/mercadopago/save-credentials', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId,
          accessToken: directAccessToken.trim(),
          publicKey: directPublicKey.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (data.success) {
        onTriggerToast?.('✅ Credenciais do Mercado Pago salvas e validadas!');
        setShowDirectCredentialsModal(false);
        setDirectAccessToken('');
        setDirectPublicKey('');
        fetchStatus();
      } else {
        throw new Error(data.error || 'Falha ao validar credenciais.');
      }
    } catch (err: any) {
      setActionError(err.message);
    } finally {
      setIsSavingDirectCredentials(false);
    }
  };

  // Disconnect Mercado Pago
  const handleDisconnectMercadoPago = async () => {
    if (!window.confirm('Deseja realmente desconectar sua conta do Mercado Pago? As credenciais serão removidas.')) {
      return;
    }
    try {
      const res = await apiFetch('/api/integrations/mercadopago/disconnect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId }),
      });
      if (res.ok) {
        onTriggerToast?.('Mercado Pago desconectado com sucesso.');
        setMpWebhooks([]);
        fetchStatus();
      }
    } catch (err: any) {
      setActionError(err.message);
    }
  };

  const copyToClipboard = (text: string, isWebhook = true) => {
    navigator.clipboard.writeText(text);
    if (isWebhook) {
      setCopiedWebhookUrl(true);
      setTimeout(() => setCopiedWebhookUrl(false), 2000);
    } else {
      setCopiedRedirectUri(true);
      setTimeout(() => setCopiedRedirectUri(false), 2000);
    }
    onTriggerToast?.('Copiado para a área de transferência!');
  };

  const formatDate = (isoString?: string) => {
    if (!isoString) return 'Nunca sincronizado';
    try {
      const date = new Date(isoString);
      return date.toLocaleString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return isoString;
    }
  };

  const ml = integrations.mercadolivre;
  const mp = integrations.mercadopago;

  return (
    <div className="max-w-7xl mx-auto space-y-6 animate-in fade-in pb-12">
      {/* Top Banner / Introduction */}
      <div className="bg-gradient-to-r from-slate-900/90 via-indigo-950/40 to-slate-900/90 border border-white/10 rounded-3xl p-6 sm:p-8 backdrop-blur-2xl relative overflow-hidden shadow-2xl">
        <div className="absolute top-0 right-0 -mr-16 -mt-16 w-64 h-64 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-1/3 -mb-20 w-80 h-80 bg-purple-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 bg-indigo-500/20 text-indigo-300 rounded-full text-xs font-semibold border border-indigo-500/30">
              <Zap className="w-3.5 h-3.5 text-amber-400" />
              <span>Conexões Oficiais & Automações</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
              Integrações de Mercado & Pagamentos
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              Conecte sua conta do <strong>Mercado Livre</strong> para importar anúncios ativos de impressão 3D, analisar métricas e comparar preços com a concorrência, e o <strong>Mercado Pago</strong> para automatizar o recebimento de assinaturas e vendas via Pix e Cartão.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() => setShowHelpModal(true)}
              className="px-4 py-2.5 bg-white/5 hover:bg-white/10 text-slate-200 border border-white/15 rounded-xl text-xs font-bold transition flex items-center gap-2"
            >
              <HelpCircle className="w-4 h-4 text-indigo-400" />
              <span>Como Obter as Chaves API</span>
            </button>

            <button
              onClick={fetchStatus}
              disabled={isLoading}
              className="p-2.5 bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-300 border border-indigo-500/40 rounded-xl text-xs font-bold transition"
              title="Atualizar Status das Conexões"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-amber-400' : ''}`} />
            </button>
          </div>
        </div>

        {/* Global Action Error Notice */}
        {actionError && (
          <div className="mt-4 p-4 bg-rose-500/15 border border-rose-500/30 rounded-2xl flex items-start justify-between gap-3 text-rose-200 text-xs animate-in fade-in">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <div>
                <strong className="font-bold">Aviso de Integração: </strong>
                <span>{actionError}</span>
              </div>
            </div>
            <button
              onClick={() => setActionError(null)}
              className="text-rose-400 hover:text-white text-xs font-bold shrink-0"
            >
              Fechar
            </button>
          </div>
        )}
      </div>

      {/* ======================================================= */}
      {/* 2 Main Platform Cards Grid */}
      {/* ======================================================= */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

        {/* ======================================================= */}
        {/* CARD 1: MERCADO LIVRE */}
        {/* ======================================================= */}
        <div className="bg-slate-900/80 border border-white/10 rounded-3xl p-6 backdrop-blur-xl flex flex-col justify-between relative overflow-hidden shadow-xl hover:border-yellow-500/30 transition-all duration-300">
          <div className="space-y-5">
            {/* Header / Brand */}
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3.5">
                {/* Mercado Livre Official Yellow Icon */}
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-yellow-500 to-amber-400 p-0.5 shadow-lg shadow-yellow-500/20 flex items-center justify-center">
                  <div className="w-full h-full bg-slate-950 rounded-[14px] flex items-center justify-center">
                    <ShoppingBag className="w-7 h-7 text-yellow-400" />
                  </div>
                </div>

                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg font-black text-white">Mercado Livre</h2>
                    <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 bg-yellow-500/20 text-yellow-300 border border-yellow-500/30 rounded-full">
                      OAuth 2.0
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Importação de anúncios ativos e análise comparativa de concorrência
                  </p>
                </div>
              </div>

              {/* Status Badge */}
              <div>
                {ml.status === 'connected' && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 rounded-full text-xs font-bold shadow-sm">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                    Conectado
                  </span>
                )}
                {ml.status === 'expired' && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-amber-500/15 border border-amber-500/30 text-amber-300 rounded-full text-xs font-bold">
                    <AlertCircle className="w-3.5 h-3.5 text-amber-400" />
                    Token Expirado
                  </span>
                )}
                {ml.status === 'error' && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-rose-500/15 border border-rose-500/30 text-rose-300 rounded-full text-xs font-bold">
                    <AlertCircle className="w-3.5 h-3.5 text-rose-400" />
                    Falha de Conexão
                  </span>
                )}
                {ml.status === 'disconnected' && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-white/5 border border-white/10 text-slate-400 rounded-full text-xs font-medium">
                    <span className="w-2 h-2 rounded-full bg-slate-500" />
                    Não conectado
                  </span>
                )}
              </div>
            </div>

            {/* Account Details & Status Info */}
            <div className="p-4 bg-white/[0.03] border border-white/10 rounded-2xl space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Conta Vinculada:</span>
                <span className="font-bold text-slate-200">
                  {ml.account?.nickname || (ml.status === 'connected' ? 'Vendedor Mercado Livre' : 'Nenhuma')}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-slate-400">Última Sincronização:</span>
                <span className="font-mono text-slate-300">
                  {formatDate(ml.lastSync)}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-slate-400">Anúncios na Conta Ativa:</span>
                <div className="flex items-center gap-2 flex-wrap justify-end">
                  <span className="px-2 py-0.5 bg-emerald-500/15 text-emerald-300 font-bold rounded-lg border border-emerald-500/30">
                    {ml.activeItemCount ?? mlListings.filter(i => i.status === 'active').length} ativos
                  </span>
                  <span className="px-2 py-0.5 bg-yellow-500/20 text-yellow-300 font-bold rounded-lg border border-yellow-500/30">
                    {ml.totalItemCount ?? ml.itemCount ?? mlListings.length ?? 0} total
                  </span>
                  {mlListings.length > 0 && (
                    <button
                      onClick={() => setShowMlListingsDrawer(!showMlListingsDrawer)}
                      className="text-indigo-400 hover:text-indigo-300 underline font-semibold"
                    >
                      {showMlListingsDrawer ? 'Ocultar' : 'Ver Anúncios'}
                    </button>
                  )}
                </div>
              </div>

              {ml.connectedAccounts && ml.connectedAccounts.length > 0 && (
                <div className="pt-2.5 border-t border-white/10 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400 font-semibold">Contas Registradas ({ml.connectedAccounts.length}):</span>
                    <button
                      type="button"
                      onClick={handleConnectMercadoLivre}
                      className="text-[11px] font-extrabold text-amber-400 hover:text-amber-300 transition cursor-pointer"
                    >
                      + Conectar outra conta (OAuth)
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-1.5">
                    {ml.connectedAccounts.map(acc => {
                      const isAccConnected = acc.status === 'connected';
                      const activeCount = acc.activeItemCount ?? 0;
                      const totalCount = acc.totalItemCount ?? acc.itemCount ?? 0;
                      const pausedCount = acc.pausedItemCount ?? Math.max(0, totalCount - activeCount);
                      return (
                        <div
                          key={acc.accountId}
                          className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-950/90 border border-slate-800 text-[11px]"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`w-2 h-2 rounded-full shrink-0 ${
                                isAccConnected
                                  ? 'bg-emerald-400'
                                  : acc.status === 'expired'
                                  ? 'bg-amber-400'
                                  : 'bg-rose-400'
                              }`}
                            />
                            <span className="font-extrabold text-white truncate">{acc.nickname}</span>
                            <span className="font-mono text-[10px] text-slate-400">#{acc.accountId}</span>
                            {!isAccConnected && (
                              <span className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-300 border border-rose-500/30 text-[9px] font-bold uppercase">
                                {acc.status === 'expired' ? 'Expirada' : 'Desconectada'}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-bold">
                              {activeCount} ativos
                            </span>
                            <span
                              className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-300 border border-amber-500/30 font-bold"
                              title={pausedCount > 0 ? `${pausedCount} pausado(s)` : undefined}
                            >
                              {totalCount} total
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="pt-2 border-t border-white/10 flex items-center justify-between text-[11px] text-emerald-300">
                <span>Ambiente:</span>
                <span className="font-semibold bg-emerald-500/15 px-2 py-0.5 rounded border border-emerald-500/30">
                  Produção Real (API Oficial OAuth 2.0 + PKCE)
                </span>
              </div>
            </div>

            {/* Error banner if token expired or error */}
            {(ml.status === 'expired' || ml.status === 'error' || ml.errorMessage) && (
              <div className="p-3.5 bg-rose-950/40 border border-rose-500/30 rounded-2xl text-xs text-rose-200 space-y-2">
                <div className="flex items-center gap-2 font-bold text-rose-300">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>Atenção: Necessário Renovar a Conexão</span>
                </div>
                <p className="text-[11px] text-rose-300/80">
                  {ml.errorMessage || 'O token de acesso da sua conta do Mercado Livre expirou ou foi revogado.'}
                </p>
                <div className="pt-1 flex items-center gap-2">
                  {ml.hasRefreshToken && (
                    <button
                      type="button"
                      onClick={handleRefreshMercadoLivreToken}
                      disabled={isRefreshingML}
                      className="px-3 py-1.5 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 rounded-xl text-xs font-bold transition flex items-center gap-1.5"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingML ? 'animate-spin' : ''}`} />
                      <span>Renovar Token Automaticamente</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleConnectMercadoLivre}
                    className="px-3 py-1.5 bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 border border-rose-500/40 rounded-xl text-xs font-bold transition"
                  >
                    Reconectar Conta
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Action Buttons */}
          <div className="pt-6 mt-6 border-t border-white/10 space-y-2.5">
            {ml.status === 'connected' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleSyncMercadoLivre}
                  disabled={isSyncingML}
                  className="w-full py-2.5 px-4 bg-yellow-500/20 hover:bg-yellow-500/30 text-yellow-300 border border-yellow-500/40 font-bold rounded-xl text-xs transition flex items-center justify-center gap-2 shadow-sm"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncingML ? 'animate-spin text-yellow-400' : ''}`} />
                  <span>{isSyncingML ? 'Sincronizando...' : 'Sincronizar Anúncios Reais'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleDisconnectMercadoLivre}
                  className="w-full py-2.5 px-4 bg-white/5 hover:bg-rose-500/20 text-slate-300 hover:text-rose-300 border border-white/10 hover:border-rose-500/30 font-semibold rounded-xl text-xs transition flex items-center justify-center gap-2"
                >
                  <Unlink className="w-3.5 h-3.5" />
                  <span>Desconectar</span>
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={handleConnectMercadoLivre}
                  className="w-full py-3 px-4 bg-gradient-to-r from-yellow-500 to-amber-500 hover:from-yellow-400 hover:to-amber-400 text-slate-950 font-black rounded-xl text-xs transition flex items-center justify-center gap-2 shadow-lg shadow-yellow-500/20"
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span>Conectar com Mercado Livre em Produção (OAuth 2.0 + PKCE)</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* ======================================================= */}
        {/* CARD 2: MERCADO PAGO */}
        {/* ======================================================= */}
        <div className="bg-slate-900/80 border border-white/10 rounded-3xl p-6 backdrop-blur-xl flex flex-col justify-between relative overflow-hidden shadow-xl hover:border-cyan-500/30 transition-all duration-300">
          <div className="space-y-5">
            {/* Header / Brand */}
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3.5">
                {/* Mercado Pago Official Cyan Icon */}
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-cyan-500 to-blue-500 p-0.5 shadow-lg shadow-cyan-500/20 flex items-center justify-center">
                  <div className="w-full h-full bg-slate-950 rounded-[14px] flex items-center justify-center">
                    <Wallet className="w-7 h-7 text-cyan-400" />
                  </div>
                </div>

                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg font-black text-white">Mercado Pago</h2>
                    <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 rounded-full">
                      Pagamentos
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Cobranças via Pix/Cartão, split de pagamentos e notificações Webhook
                  </p>
                </div>
              </div>

              {/* Status Badge */}
              <div>
                {mp.status === 'connected' && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 rounded-full text-xs font-bold shadow-sm">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                    Conectado
                  </span>
                )}
                {mp.status === 'expired' && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-amber-500/15 border border-amber-500/30 text-amber-300 rounded-full text-xs font-bold">
                    <AlertCircle className="w-3.5 h-3.5 text-amber-400" />
                    Token Expirado
                  </span>
                )}
                {mp.status === 'error' && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-rose-500/15 border border-rose-500/30 text-rose-300 rounded-full text-xs font-bold">
                    <AlertCircle className="w-3.5 h-3.5 text-rose-400" />
                    Falha de Conexão
                  </span>
                )}
                {mp.status === 'disconnected' && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-white/5 border border-white/10 text-slate-400 rounded-full text-xs font-medium">
                    <span className="w-2 h-2 rounded-full bg-slate-500" />
                    Não conectado
                  </span>
                )}
              </div>
            </div>

            {/* Account Details & Status Info */}
            <div className="p-4 bg-white/[0.03] border border-white/10 rounded-2xl space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Conta Conectada:</span>
                <span className="font-bold text-slate-200">
                  {mp.account?.nickname || (mp.status === 'connected' ? 'Conta Mercado Pago' : 'Nenhuma')}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-slate-400">Modalidade:</span>
                <span className={`px-2 py-0.5 rounded-md font-bold text-[10px] border ${
                  mp.account?.isSandbox 
                    ? 'bg-amber-500/15 text-amber-300 border-amber-500/30' 
                    : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                }`}>
                  {mp.account?.isSandbox ? 'Sandbox (Testes)' : 'Produção (Ao Vivo)'}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-slate-400">Webhook IPN:</span>
                <div className="flex items-center gap-2">
                  <span className="text-slate-300 font-mono text-[11px] truncate max-w-[140px]" title={webhookUrl}>
                    /api/integrations/mercadopago/webhook
                  </span>
                  <button
                    onClick={() => copyToClipboard(webhookUrl, true)}
                    className="p-1 bg-white/5 hover:bg-white/10 text-slate-300 rounded border border-white/10"
                    title="Copiar URL completa do Webhook"
                  >
                    {copiedWebhookUrl ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-slate-400">Notificações Registradas:</span>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 bg-cyan-500/20 text-cyan-300 font-bold rounded-lg border border-cyan-500/30">
                    {mpWebhooks.length} eventos
                  </span>
                  {mpWebhooks.length > 0 && (
                    <button
                      onClick={() => setShowMpWebhooksDrawer(!showMpWebhooksDrawer)}
                      className="text-cyan-400 hover:text-cyan-300 underline font-semibold"
                    >
                      {showMpWebhooksDrawer ? 'Ocultar' : 'Ver Logs'}
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Error notice */}
            {(mp.status === 'expired' || mp.status === 'error' || mp.errorMessage) && (
              <div className="p-3.5 bg-rose-950/40 border border-rose-500/30 rounded-2xl text-xs text-rose-200 space-y-2">
                <div className="flex items-center gap-2 font-bold text-rose-300">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>Falha nas Credenciais do Mercado Pago</span>
                </div>
                <p className="text-[11px] text-rose-300/80">
                  {mp.errorMessage || 'As credenciais configuradas não puderam ser validadas.'}
                </p>
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => setShowDirectCredentialsModal(true)}
                    className="px-3 py-1.5 bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 border border-rose-500/40 rounded-xl text-xs font-bold transition"
                  >
                    Reconfigurar Chaves
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Action Buttons */}
          <div className="pt-6 mt-6 border-t border-white/10 space-y-2.5">
            {mp.status === 'connected' ? (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={handleDisconnectMercadoPago}
                  className="w-full py-2.5 px-4 bg-white/5 hover:bg-rose-500/20 text-slate-300 hover:text-rose-300 border border-white/10 hover:border-rose-500/30 font-semibold rounded-xl text-xs transition flex items-center justify-center gap-2"
                >
                  <Unlink className="w-3.5 h-3.5" />
                  <span>Desconectar</span>
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={handleConnectMercadoPago}
                  className="w-full py-3 px-4 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-black rounded-xl text-xs transition flex items-center justify-center gap-2 shadow-lg shadow-cyan-500/20"
                >
                  <Wallet className="w-4 h-4" />
                  <span>Conectar com Mercado Pago (OAuth Connect)</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowDirectCredentialsModal(true)}
                  className="w-full py-2 px-3 bg-white/5 hover:bg-white/10 text-slate-200 border border-white/10 rounded-xl text-xs font-semibold transition flex items-center justify-center gap-1.5"
                >
                  <KeyRound className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Conectar com Chaves Diretas (Access Token Validado)</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ======================================================= */}
      {/* SECTION: MERCADO LIVRE LISTINGS & COMPETITOR ANALYSIS */}
      {/* ======================================================= */}
      {(ml.status === 'connected' || showMlListingsDrawer) && mlListings.length > 0 && (
        <div className="bg-slate-900/90 border border-white/10 rounded-3xl p-6 backdrop-blur-2xl shadow-2xl space-y-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-white/10">
            <div>
              <div className="flex items-center gap-2">
                <ShoppingBag className="w-5 h-5 text-yellow-400" />
                <h3 className="text-lg font-extrabold text-white">
                  Anúncios Importados & Comparativo com Concorrentes
                </h3>
              </div>
              <p className="text-xs text-slate-400 mt-1">
                Análise automática de títulos, qualidade das fotos, ficha técnica e comparação de preços com anúncios líderes na categoria.
              </p>
            </div>

            <button
              onClick={handleSyncMercadoLivre}
              disabled={isSyncingML}
              className="px-3.5 py-2 bg-yellow-500/15 hover:bg-yellow-500/25 border border-yellow-500/30 text-yellow-300 rounded-xl text-xs font-bold transition flex items-center gap-2 shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncingML ? 'animate-spin' : ''}`} />
              <span>Atualizar Anúncios</span>
            </button>
          </div>

          {/* Listings Table / Selector */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Left Col: List of Items */}
            <div className="md:col-span-1 space-y-2.5 max-h-[500px] overflow-y-auto pr-1">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                Seus Anúncios Ativos ({mlListings.length})
              </span>

              {mlListings.map(item => {
                const isSelected = selectedListing?.id === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => setSelectedListing(item)}
                    className={`w-full p-3 rounded-2xl border text-left transition flex items-start gap-3 ${
                      isSelected
                        ? 'bg-yellow-500/10 border-yellow-500/40 shadow-sm shadow-yellow-500/10 ring-1 ring-yellow-500/20'
                        : 'bg-white/[0.02] hover:bg-white/[0.05] border-white/10'
                    }`}
                  >
                    <img
                      src={item.thumbnail}
                      alt={item.title}
                      className="w-12 h-12 rounded-xl object-cover bg-slate-950 border border-white/10 shrink-0"
                      referrerPolicy="no-referrer"
                    />
                    <div className="flex-1 min-w-0">
                      <h4 className="text-xs font-bold text-slate-200 line-clamp-2 leading-snug">
                        {item.title}
                      </h4>
                      <div className="flex items-center justify-between mt-1.5 text-[11px]">
                        <span className="font-extrabold text-yellow-300">
                          {formatCurrency(item.price)}
                        </span>
                        <span className="text-slate-400 text-[10px]">
                          {item.soldQuantity} vendidos
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Right Col: Detailed Analysis & Competitor Benchmark */}
            <div className="md:col-span-2 bg-black/40 border border-white/10 rounded-2xl p-5 space-y-5">
              {selectedListing ? (
                <>
                  {/* Selected Listing Header */}
                  <div className="flex flex-col sm:flex-row items-start justify-between gap-4 pb-4 border-b border-white/10">
                    <div className="flex items-start gap-3.5">
                      <img
                        src={selectedListing.thumbnail}
                        alt={selectedListing.title}
                        className="w-16 h-16 rounded-xl object-cover border border-white/10 shrink-0"
                        referrerPolicy="no-referrer"
                      />
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-mono font-bold bg-white/10 text-slate-300 px-2 py-0.5 rounded">
                            {selectedListing.id}
                          </span>
                          <span className="text-[10px] font-bold bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded border border-emerald-500/30">
                            Ativo
                          </span>
                        </div>
                        <h3 className="text-sm font-bold text-white mt-1">
                          {selectedListing.title}
                        </h3>
                        <p className="text-xs text-slate-400 mt-0.5">
                          Categoria: {selectedListing.categoryName || 'Decoração & Acessórios 3D'}
                        </p>
                      </div>
                    </div>

                    <div className="text-right sm:shrink-0">
                      <div className="text-xs text-slate-400">Preço Atual</div>
                      <div className="text-xl font-black text-yellow-400">
                        {formatCurrency(selectedListing.price)}
                      </div>
                      <a
                        href={selectedListing.permalink}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] text-indigo-400 hover:text-indigo-300 mt-1"
                      >
                        <span>Abrir no Mercado Livre</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>

                  {/* Quality Scores */}
                  {selectedListing.analysis && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-3 gap-3">
                        <div className="p-3 bg-white/[0.03] border border-white/10 rounded-xl text-center">
                          <div className="text-[10px] text-slate-400 uppercase font-semibold">Qualidade do Título</div>
                          <div className="text-lg font-black text-indigo-300 mt-0.5">
                            {selectedListing.analysis.titleScore}/100
                          </div>
                        </div>

                        <div className="p-3 bg-white/[0.03] border border-white/10 rounded-xl text-center">
                          <div className="text-[10px] text-slate-400 uppercase font-semibold">Avaliação das Fotos</div>
                          <div className="text-lg font-black text-purple-300 mt-0.5">
                            {selectedListing.analysis.photosScore}/100
                          </div>
                        </div>

                        <div className="p-3 bg-white/[0.03] border border-white/10 rounded-xl text-center">
                          <div className="text-[10px] text-slate-400 uppercase font-semibold">Ficha Técnica</div>
                          <div className="text-lg font-black text-teal-300 mt-0.5">
                            {selectedListing.analysis.techSpecsScore}/100
                          </div>
                        </div>
                      </div>

                      {/* AI Optimization Tips */}
                      <div className="p-4 bg-indigo-950/30 border border-indigo-500/25 rounded-xl space-y-2">
                        <div className="flex items-center gap-2 text-indigo-300 text-xs font-bold">
                          <Sparkles className="w-4 h-4 text-amber-400" />
                          <span>Recomendações de Melhoria para este Anúncio</span>
                        </div>
                        <ul className="text-xs text-slate-300 space-y-1.5 list-disc list-inside">
                          {selectedListing.analysis.titleTips.map((tip, idx) => (
                            <li key={idx}><strong className="text-slate-200">Título:</strong> {tip}</li>
                          ))}
                          {selectedListing.analysis.photosTips.map((tip, idx) => (
                            <li key={idx}><strong className="text-slate-200">Fotos:</strong> {tip}</li>
                          ))}
                          {selectedListing.analysis.techSpecsTips.map((tip, idx) => (
                            <li key={idx}><strong className="text-slate-200">Ficha:</strong> {tip}</li>
                          ))}
                        </ul>
                      </div>

                      {/* Competitor Benchmark Table */}
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2 text-xs font-bold text-slate-200">
                            <TrendingUp className="w-4 h-4 text-emerald-400" />
                            <span>Concorrentes Mais Relevantes na Mesma Categoria</span>
                          </div>
                          <span className="text-[11px] text-slate-400">
                            Preço sugerido: <strong className="text-emerald-400">{formatCurrency(selectedListing.analysis.suggestedPrice)}</strong>
                          </span>
                        </div>

                        <div className="overflow-x-auto rounded-xl border border-white/10">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-white/5 text-slate-400 text-[10px] uppercase font-semibold">
                              <tr>
                                <th className="p-2.5">Anúncio Concorrente</th>
                                <th className="p-2.5">Vendedor</th>
                                <th className="p-2.5">Preço</th>
                                <th className="p-2.5">Vendas Est.</th>
                                <th className="p-2.5">Comparativo</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-white/5 text-slate-300">
                              {selectedListing.analysis.competitors.map(comp => (
                                <tr key={comp.id} className="hover:bg-white/[0.02]">
                                  <td className="p-2.5 max-w-[200px] truncate font-medium text-slate-200">
                                    {comp.title}
                                  </td>
                                  <td className="p-2.5 text-slate-400">
                                    {comp.seller}
                                  </td>
                                  <td className="p-2.5 font-bold text-yellow-300">
                                    {formatCurrency(comp.price)}
                                  </td>
                                  <td className="p-2.5 text-slate-300">
                                    {comp.salesEstimate} un.
                                  </td>
                                  <td className="p-2.5">
                                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                      comp.diffPercent < 0 
                                        ? 'bg-rose-500/20 text-rose-300' 
                                        : 'bg-emerald-500/20 text-emerald-300'
                                    }`}>
                                      {comp.diffPercent > 0 ? `+${comp.diffPercent}%` : `${comp.diffPercent}%`}
                                    </span>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div className="py-12 text-center text-slate-400 text-xs">
                  Selecione um anúncio à esquerda para ver os detalhes e a análise de concorrência.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ======================================================= */}
      {/* SECTION: MERCADO PAGO WEBHOOK LOGS */}
      {/* ======================================================= */}
      {(mp.status === 'connected' || showMpWebhooksDrawer) && mpWebhooks.length > 0 && (
        <div className="bg-slate-900/90 border border-white/10 rounded-3xl p-6 backdrop-blur-2xl shadow-2xl space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-white/10">
            <div className="flex items-center gap-2">
              <Bell className="w-5 h-5 text-cyan-400" />
              <h3 className="text-base font-extrabold text-white">
                Histórico de Notificações Webhook (Mercado Pago IPN)
              </h3>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-slate-400">
                Somente notificações reais verificadas na API do Mercado Pago
              </span>
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-white/10">
            <table className="w-full text-left text-xs">
              <thead className="bg-white/5 text-slate-400 text-[10px] uppercase font-semibold">
                <tr>
                  <th className="p-3">Horário</th>
                  <th className="p-3">Ação / Evento</th>
                  <th className="p-3">ID do Recurso</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Valor</th>
                  <th className="p-3">Pagador</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-slate-300">
                {mpWebhooks.map(ev => (
                  <tr key={ev.id} className="hover:bg-white/[0.02]">
                    <td className="p-3 font-mono text-[11px] text-slate-400">
                      {formatDate(ev.receivedAt)}
                    </td>
                    <td className="p-3 font-semibold text-slate-200">
                      {ev.action}
                    </td>
                    <td className="p-3 font-mono text-[11px] text-cyan-300">
                      {ev.dataId}
                    </td>
                    <td className="p-3">
                      <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${
                        ev.status === 'approved'
                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                          : ev.status === 'pending'
                          ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                          : 'bg-rose-500/20 text-rose-300 border-rose-500/30'
                      }`}>
                        {ev.status === 'approved' ? 'Aprovado' : ev.status}
                      </span>
                    </td>
                    <td className="p-3 font-bold text-slate-200">
                      {ev.amount ? formatCurrency(ev.amount) : 'R$ 19,90'}
                    </td>
                    <td className="p-3 text-slate-400 text-[11px]">
                      {ev.payerEmail || 'cliente@oficina3d.com'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ======================================================= */}
      {/* MODAL: DIRECT MERCADO PAGO CREDENTIALS */}
      {/* ======================================================= */}
      {showDirectCredentialsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in">
          <div className="bg-slate-900 border border-white/15 rounded-3xl p-6 max-w-lg w-full shadow-2xl space-y-5">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-cyan-500/20 text-cyan-300 flex items-center justify-center border border-cyan-500/30">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">Configurar Chaves do Mercado Pago</h3>
                  <p className="text-xs text-slate-400">Insira suas credenciais da conta Mercado Pago Developers</p>
                </div>
              </div>
              <button
                onClick={() => setShowDirectCredentialsModal(false)}
                className="text-slate-400 hover:text-white text-sm p-1"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveDirectCredentials} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Access Token (Produção ou Sandbox) <span className="text-rose-400">*</span>
                </label>
                <input
                  type="password"
                  value={directAccessToken}
                  onChange={e => setDirectAccessToken(e.target.value)}
                  placeholder="APP_USR-... ou TEST-..."
                  required
                  className="w-full px-3.5 py-2.5 bg-black/50 border border-white/15 rounded-xl text-white text-xs font-mono focus:outline-none focus:border-cyan-400"
                />
                <span className="text-[10px] text-slate-500 mt-1 block">
                  Chaves que iniciam com "TEST-" ativam automaticamente o modo Sandbox.
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Public Key (Opcional)
                </label>
                <input
                  type="text"
                  value={directPublicKey}
                  onChange={e => setDirectPublicKey(e.target.value)}
                  placeholder="APP_USR-... ou TEST-..."
                  className="w-full px-3.5 py-2.5 bg-black/50 border border-white/15 rounded-xl text-white text-xs font-mono focus:outline-none focus:border-cyan-400"
                />
              </div>

              <div className="p-3 bg-cyan-950/30 border border-cyan-500/30 rounded-xl text-[11px] text-cyan-200 flex items-start gap-2">
                <Lock className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                <span>
                  Seu token é criptografado com <strong>AES-256-GCM</strong> antes de ser gravado e nunca é enviado para o navegador de clientes finais.
                </span>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowDirectCredentialsModal(false)}
                  className="px-4 py-2 bg-white/5 hover:bg-white/10 text-slate-300 rounded-xl text-xs font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSavingDirectCredentials}
                  className="px-5 py-2 bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold rounded-xl text-xs transition flex items-center gap-1.5"
                >
                  {isSavingDirectCredentials ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                  <span>Salvar e Validar</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================= */}
      {/* MODAL: API CREDENTIALS GUIDE */}
      {/* ======================================================= */}
      {showHelpModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in">
          <div className="bg-slate-900 border border-white/15 rounded-3xl p-6 sm:p-7 max-w-2xl w-full shadow-2xl space-y-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-lg font-black text-white">Como Configurar suas Integrações</h3>
                <p className="text-xs text-slate-400">Instruções para obter credenciais oficiais no Mercado Livre e Mercado Pago</p>
              </div>
              <button
                onClick={() => setShowHelpModal(false)}
                className="text-slate-400 hover:text-white text-sm p-1"
              >
                ✕
              </button>
            </div>

            {/* Mercado Livre Guide */}
            <div className="p-4 bg-yellow-500/5 border border-yellow-500/20 rounded-2xl space-y-2.5 text-xs">
              <div className="flex items-center gap-2 text-yellow-400 font-bold">
                <ShoppingBag className="w-4 h-4" />
                <span>1. Mercado Livre DevCenter (OAuth 2.0)</span>
              </div>
              <ol className="list-decimal list-inside space-y-1.5 text-slate-300 text-[11px] leading-relaxed">
                <li>Acesse o <a href="https://developers.mercadolivre.com.br/devcenter" target="_blank" rel="noreferrer" className="text-yellow-300 underline font-bold">DevCenter do Mercado Livre</a> e clique em <strong>Criar Nova Aplicação</strong>.</li>
                <li>Defina o escopo com permissões de leitura (e escrita para anúncios caso deseje atualizar preços).</li>
                <li>Configure a <strong>Redirect URI (URL de Retorno)</strong> com o seguinte endereço:</li>
              </ol>
              <div className="flex items-center justify-between p-2.5 bg-black/60 rounded-xl border border-white/10 font-mono text-[11px] text-yellow-200">
                <span className="truncate">{mlRedirectUri}</span>
                <button
                  onClick={() => copyToClipboard(mlRedirectUri, false)}
                  className="px-2 py-1 bg-yellow-500/20 text-yellow-300 rounded text-[10px] font-bold shrink-0 ml-2"
                >
                  {copiedRedirectUri ? 'Copiado!' : 'Copiar URI'}
                </button>
              </div>
              <p className="text-[11px] text-slate-400">
                Após criar, copie seu <strong>Client ID</strong> e <strong>Client Secret</strong> para as variáveis de ambiente <code className="text-yellow-300">MERCADOLIVRE_CLIENT_ID</code> e <code className="text-yellow-300">MERCADOLIVRE_CLIENT_SECRET</code>.
              </p>
            </div>

            {/* Mercado Pago Guide */}
            <div className="p-4 bg-cyan-500/5 border border-cyan-500/20 rounded-2xl space-y-2.5 text-xs">
              <div className="flex items-center gap-2 text-cyan-400 font-bold">
                <Wallet className="w-4 h-4" />
                <span>2. Mercado Pago Developers (Pagamentos & Webhook)</span>
              </div>
              <ol className="list-decimal list-inside space-y-1.5 text-slate-300 text-[11px] leading-relaxed">
                <li>Acesse o portal <a href="https://www.mercadopago.com.br/developers" target="_blank" rel="noreferrer" className="text-cyan-300 underline font-bold">Mercado Pago Developers</a> e crie ou selecione sua aplicação.</li>
                <li>Na aba <strong>Credenciais</strong>, você encontra o <strong>Access Token</strong> (de Produção ou Teste) e a <strong>Public Key</strong>.</li>
                <li>Na seção <strong>Webhooks (Notificações IPN)</strong>, adicione a URL de notificação:</li>
              </ol>
              <div className="flex items-center justify-between p-2.5 bg-black/60 rounded-xl border border-white/10 font-mono text-[11px] text-cyan-200">
                <span className="truncate">{webhookUrl}</span>
                <button
                  onClick={() => copyToClipboard(webhookUrl, true)}
                  className="px-2 py-1 bg-cyan-500/20 text-cyan-300 rounded text-[10px] font-bold shrink-0 ml-2"
                >
                  {copiedWebhookUrl ? 'Copiado!' : 'Copiar Webhook'}
                </button>
              </div>
              <p className="text-[11px] text-slate-400">
                Selecione os eventos de <code className="text-cyan-300">Pagamentos (payment)</code> e <code className="text-cyan-300">Ordens de Venda (merchant_order)</code> para receber atualizações automáticas de status.
              </p>
            </div>

            <div className="flex justify-end pt-2">
              <button
                onClick={() => setShowHelpModal(false)}
                className="px-5 py-2.5 bg-indigo-500 hover:bg-indigo-400 text-white font-bold rounded-xl text-xs"
              >
                Entendi
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
