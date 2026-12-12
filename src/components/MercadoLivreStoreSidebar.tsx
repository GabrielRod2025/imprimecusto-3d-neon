import { apiFetch } from '../lib/apiFetch';
import React, { useState, useEffect } from 'react';
import {
  Store,
  Plus,
  CheckCircle2,
  ShieldCheck,
  RefreshCw,
  Unlink,
  Layers,
  Award,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Sparkles,
  Box,
  X,
  KeyRound,
  Link2,
  Copy,
  Check,
  AlertCircle,
  Lock,
} from 'lucide-react';
import { MercadoLivreConnectedAccount } from '../types';

interface MercadoLivreStoreSidebarProps {
  accounts: MercadoLivreConnectedAccount[];
  activeAccountId?: string;
  selectedAccountId?: string;
  onSelectAccount: (accountId: string) => void;
  onAccountsUpdated?: (accounts: MercadoLivreConnectedAccount[], newActiveAccountId?: string) => void;
  onAccountsChanged?: () => void;
  onShowToast: (msg: string) => void;
  userId?: string;
  allowAllOption?: boolean;
  allOptionLabel?: string;
  totalSharedSkusCount?: number;
  productCountsByAccount?: Record<string, number>;
  contextLabel?: string;
}

export const MercadoLivreStoreSidebar: React.FC<MercadoLivreStoreSidebarProps> = ({
  accounts,
  activeAccountId,
  selectedAccountId,
  onSelectAccount,
  onAccountsUpdated,
  onAccountsChanged,
  onShowToast,
  userId = 'default-user',
  allowAllOption = false,
  allOptionLabel = 'Todas as Lojas (Estoque Físico Unificado)',
  productCountsByAccount,
  contextLabel = 'Menu de Lojas Conectadas',
}) => {
  const effectiveActiveId = activeAccountId ?? selectedAccountId ?? accounts[0]?.accountId ?? '';

  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isConnectingOAuth, setIsConnectingOAuth] = useState(false);
  const [syncingAccountId, setSyncingAccountId] = useState<string | null>(null);
  const [disconnectingAccountId, setDisconnectingAccountId] = useState<string | null>(null);

  // In-App OAuth 2.0 Multi-Account Modal State (Production + PKCE S256)
  const [isOAuthModalOpen, setIsOAuthModalOpen] = useState(false);
  const [oauthTab, setOauthTab] = useState<'official_popup' | 'credentials' | 'quick_oauth'>('official_popup');
  const [storeIdentifier, setStoreIdentifier] = useState('');
  const [customNickname, setCustomNickname] = useState('');
  const [secondClientId, setSecondClientId] = useState('');
  const [secondClientSecret, setSecondClientSecret] = useState('');
  const [secondAccessToken, setSecondAccessToken] = useState('');
  const [secondRefreshToken, setSecondRefreshToken] = useState('');
  const [oauthCodeOrUrl, setOauthCodeOrUrl] = useState('');
  const [activeCodeVerifier, setActiveCodeVerifier] = useState('');
  const [activeRedirectUriUsed, setActiveRedirectUriUsed] = useState('');
  const [modalError, setModalError] = useState<string | null>(null);
  const [preloadedAuthUrls, setPreloadedAuthUrls] = useState<{
    url?: string;
    officialAuthUrl?: string;
    registeredRedirectAuthUrl?: string;
    registeredCodeVerifier?: string;
    codeVerifier?: string;
    redirectUri?: string;
    devCallbackUrl?: string;
    sharedCallbackUrl?: string;
    registeredCallbackUrls?: string[];
    isRedirectUriRegistered?: boolean;
    appId?: string;
    usePkce?: boolean;
  } | null>(null);
  const [copiedRedirect, setCopiedRedirect] = useState(false);

  const notifyAccountsUpdated = (
    updatedList: MercadoLivreConnectedAccount[],
    newSelectedId?: string
  ) => {
    if (typeof onAccountsUpdated === 'function') {
      onAccountsUpdated(updatedList, newSelectedId);
    }
    if (typeof onAccountsChanged === 'function') {
      onAccountsChanged();
    }
    if (newSelectedId) {
      onSelectAccount(newSelectedId);
    }
  };

  const fetchConnectedAccounts = async (selectIdAfter?: string) => {
    try {
      const res = await apiFetch(
        `/api/integrations/mercadolivre/accounts?userId=${encodeURIComponent(userId)}`
      );
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json.accounts)) {
          notifyAccountsUpdated(json.accounts, selectIdAfter);
        }
      }
    } catch (err) {
      console.error('Error fetching connected ML accounts:', err);
    }
  };

  // Listen for OAuth popup window completion via postMessage, BroadcastChannel, and localStorage
  useEffect(() => {
    const handleOAuthPayload = (data: any) => {
      if (!data || typeof data !== 'object') return;
      if (data.type === 'OAUTH_AUTH_SUCCESS' && data.platform === 'mercadolivre') {
        setIsConnectingOAuth(false);
        setIsOAuthModalOpen(false);
        const newAccId = data.accountId ? String(data.accountId) : undefined;
        const nick = data.account?.nickname || data.nickname || 'Nova Loja ML';
        onShowToast(`✅ Loja Real "${nick}" (#${newAccId}) autenticada em Produção via OAuth 2.0!`);
        if (Array.isArray(data.connectedAccounts) && data.connectedAccounts.length > 0) {
          notifyAccountsUpdated(data.connectedAccounts, newAccId);
        } else {
          fetchConnectedAccounts(newAccId);
        }
      } else if (data.type === 'OAUTH_AUTH_ERROR' && data.platform === 'mercadolivre') {
        setIsConnectingOAuth(false);
        setModalError(data.error || 'Permissão não concedida na janela do Mercado Livre.');
        onShowToast(`⚠️ Erro na autenticação OAuth: ${data.error || 'Permissão não concedida.'}`);
      }
    };

    const handleMessage = (event: MessageEvent) => {
      handleOAuthPayload(event.data);
    };

    const handleStorage = (event: StorageEvent) => {
      if (event.key === 'imprimecusto_ml_oauth_event' && event.newValue) {
        try {
          const parsed = JSON.parse(event.newValue);
          handleOAuthPayload(parsed);
        } catch {
          // ignore parse error
        }
      }
    };

    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        bc = new BroadcastChannel('mercadolivre_oauth_channel');
        bc.onmessage = event => handleOAuthPayload(event.data);
      } catch {
        // ignore if unsupported
      }
    }

    window.addEventListener('message', handleMessage);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('message', handleMessage);
      window.removeEventListener('storage', handleStorage);
      if (bc) bc.close();
    };
  }, [userId]);

  // Preload OAuth URLs on mount and whenever the modal opens so synchronous window.open never gets blocked
  useEffect(() => {
    setModalError(null);
    apiFetch(
      `/api/integrations/mercadolivre/auth-url?userId=${encodeURIComponent(userId)}&popup=true&origin=${encodeURIComponent(window.location.origin)}`
    )
      .then(r => r.json())
      .then(data => {
        setPreloadedAuthUrls(data);
        if (data?.registeredCodeVerifier || data?.codeVerifier) {
          setActiveCodeVerifier(data.registeredCodeVerifier || data.codeVerifier);
        }
        if (data?.registeredRedirectUri || data?.redirectUri) {
          setActiveRedirectUriUsed(data.registeredRedirectUri || data.redirectUri);
        }
      })
      .catch(() => {});
  }, [isOAuthModalOpen, userId]);

  const handleOpenConnectModal = () => {
    setModalError(null);
    setIsOAuthModalOpen(true);
  };

  // Connect 2nd Account in Production via Real OAuth 2.0 Code (with PKCE), Real Token/Credentials, or Real MLB Item/Seller ID
  const handleConnectSecondAccountSubmit = async (e?: React.FormEvent, overrideCode?: string) => {
    if (e) e.preventDefault();
    setModalError(null);
    setIsConnectingOAuth(true);

    try {
      const payload: Record<string, any> = {
        userId,
        codeVerifier: activeCodeVerifier || preloadedAuthUrls?.codeVerifier || undefined,
        redirectUri: activeRedirectUriUsed || preloadedAuthUrls?.redirectUri || undefined,
      };

      const effectiveCode = (overrideCode !== undefined ? overrideCode : oauthCodeOrUrl).trim();

      if (oauthTab === 'official_popup') {
        if (!effectiveCode) {
          setModalError(
            'No Passo 1 acima, clique em "Abrir com URI já Salva no DevCenter", autorize no Mercado Livre e cole no Passo 2 abaixo a URL da barra de endereços (que contém code=TG-...).'
          );
          setIsConnectingOAuth(false);
          return;
        }
        payload.code = effectiveCode;
        payload.nickname = customNickname.trim() || undefined;
      } else if (oauthTab === 'credentials') {
        if (
          !secondAccessToken.trim() &&
          !secondRefreshToken.trim() &&
          !(secondClientId.trim() && secondClientSecret.trim()) &&
          !oauthCodeOrUrl.trim()
        ) {
          setModalError(
            'Preencha o Access Token (APP_USR-...), Refresh Token (TG-...), ou o Client ID + Client Secret da 2ª conta.'
          );
          setIsConnectingOAuth(false);
          return;
        }
        payload.accessToken = secondAccessToken.trim() || undefined;
        payload.refreshToken = secondRefreshToken.trim() || undefined;
        payload.clientId = secondClientId.trim() || undefined;
        payload.clientSecret = secondClientSecret.trim() || undefined;
        payload.code = oauthCodeOrUrl.trim() || undefined;
        payload.nickname = customNickname.trim() || undefined;
      } else if (oauthTab === 'quick_oauth') {
        const trimmedId = storeIdentifier.trim();
        if (!trimmedId) {
          setModalError('Informe o Link de um anúncio real (MLB...) da 2ª loja ou o Seller ID numérico real.');
          setIsConnectingOAuth(false);
          return;
        }
        payload.identifier = trimmedId;
        payload.sellerIdOrUrl = trimmedId;
        payload.nickname = customNickname.trim() || undefined;
      }

      const res = await apiFetch('/api/integrations/mercadolivre/connect-account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Não foi possível conectar a segunda conta do Mercado Livre em Produção.');
      }

      const newAccId = String(json.accountId || json.account?.accountId || '');
      const connectedNick = json.account?.nickname || 'Segunda Loja ML';

      onShowToast(
        `🎉 Loja Real "${connectedNick}" (#${newAccId}) conectada em Produção! (${json.itemCount ?? 0} anúncios reais sincronizados)`
      );

      if (Array.isArray(json.connectedAccounts)) {
        notifyAccountsUpdated(json.connectedAccounts, newAccId);
      } else {
        await fetchConnectedAccounts(newAccId);
      }

      setStoreIdentifier('');
      setCustomNickname('');
      setSecondAccessToken('');
      setSecondRefreshToken('');
      setSecondClientId('');
      setSecondClientSecret('');
      setOauthCodeOrUrl('');
      setIsOAuthModalOpen(false);
    } catch (err: any) {
      setModalError(err.message || 'Falha ao conectar a nova conta em Produção.');
    } finally {
      setIsConnectingOAuth(false);
    }
  };

  // Synchronous popup opener directly to official Mercado Livre Production OAuth URL (https://auth.mercadolivre.com.br/authorization)
  const handleLaunchPopupWindowSync = (useRegisteredDevCenterUri = true) => {
    const targetUrl = useRegisteredDevCenterUri
      ? preloadedAuthUrls?.registeredRedirectAuthUrl ||
        preloadedAuthUrls?.url ||
        `/api/integrations/mercadolivre/oauth-authorize?userId=${encodeURIComponent(userId)}&useRegistered=true`
      : preloadedAuthUrls?.officialAuthUrl ||
        `/api/integrations/mercadolivre/oauth-authorize?userId=${encodeURIComponent(userId)}&useCurrentOrigin=true`;

    if (!preloadedAuthUrls?.url) {
      setModalError('Aguarde o endereço de autorização e tente novamente.');
      return;
    }
    if (useRegisteredDevCenterUri) {
      if (preloadedAuthUrls?.registeredCodeVerifier || preloadedAuthUrls?.codeVerifier) {
        setActiveCodeVerifier(preloadedAuthUrls.registeredCodeVerifier || preloadedAuthUrls.codeVerifier || '');
      }
      if (preloadedAuthUrls?.registeredCallbackUrls?.[0] || preloadedAuthUrls?.redirectUri) {
        setActiveRedirectUriUsed(preloadedAuthUrls.registeredCallbackUrls?.[0] || preloadedAuthUrls.redirectUri || '');
      }
    } else {
      if (preloadedAuthUrls?.codeVerifier) {
        setActiveCodeVerifier(preloadedAuthUrls.codeVerifier);
      }
      if (preloadedAuthUrls?.devCallbackUrl) {
        setActiveRedirectUriUsed(preloadedAuthUrls.devCallbackUrl);
      }
    }

    const width = 620;
    const height = 760;
    const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - width) / 2));
    const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - height) / 2));

    const authWindow = window.open(
      targetUrl,
      'mercadolivre_oauth_popup',
      `width=${width},height=${height},left=${left},top=${top},resizable=yes,scrollbars=yes`
    );

    if (!authWindow) {
      setModalError(
        'Se a janela pop-up foi bloqueada pelo navegador, clique no botão "Abrir em Nova Guia" logo abaixo.'
      );
    } else {
      onShowToast('Janela Oficial do Mercado Livre aberta com a URI salva no DevCenter! Autorize a 2ª conta e cole a URL gerada.');
    }
  };

  const handleSyncSingleAccount = async (e: React.MouseEvent, acc: MercadoLivreConnectedAccount) => {
    e.stopPropagation();
    try {
      setSyncingAccountId(acc.accountId);
      const res = await apiFetch('/api/integrations/mercadolivre/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, accountId: acc.accountId }),
      });
      const json = await res.json();
      if (json.success) {
        onShowToast(`🔄 Catálogo real da loja "${acc.nickname}" sincronizado (${json.itemCount ?? 0} anúncios)!`);
        if (Array.isArray(json.connectedAccounts)) {
          notifyAccountsUpdated(json.connectedAccounts, acc.accountId);
        } else {
          fetchConnectedAccounts(acc.accountId);
        }
      } else {
        onShowToast(`⚠️ Aviso ao sincronizar ${acc.nickname}: ${json.error || 'Verifique o token da conta.'}`);
      }
    } catch (err: any) {
      onShowToast(`Erro ao sincronizar ${acc.nickname}: ${err.message}`);
    } finally {
      setSyncingAccountId(null);
    }
  };

  const handleDisconnectSingleAccount = async (e: React.MouseEvent, acc: MercadoLivreConnectedAccount) => {
    e.stopPropagation();
    if (accounts.length <= 1) {
      onShowToast('Mantenha pelo menos uma loja ativa ou adicione outra antes de remover a principal.');
      return;
    }

    try {
      setDisconnectingAccountId(acc.accountId);
      const res = await apiFetch('/api/integrations/mercadolivre/disconnect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, accountId: acc.accountId }),
      });
      const json = await res.json();
      if (json.success) {
        onShowToast(`Loja "${acc.nickname}" desconectada.`);
        const remaining = Array.isArray(json.connectedAccounts)
          ? json.connectedAccounts
          : accounts.filter(a => a.accountId !== acc.accountId);
        const nextActive =
          effectiveActiveId === acc.accountId
            ? remaining[0]?.accountId || ''
            : effectiveActiveId;
        notifyAccountsUpdated(remaining, nextActive);
      }
    } catch (err: any) {
      onShowToast(`Erro ao desconectar: ${err.message}`);
    } finally {
      setDisconnectingAccountId(null);
    }
  };

  const devCallbackToDisplay =
    preloadedAuthUrls?.devCallbackUrl || `${window.location.origin}/api/ml/oauth-callback`;

  return (
    <>
      <aside
        className={`shrink-0 transition-all duration-300 max-w-full ${
          isCollapsed ? 'w-full lg:w-20' : 'w-full lg:w-64 xl:w-72'
        }`}
      >
        <div className="sticky top-24 rounded-3xl bg-slate-900/95 border border-slate-800 shadow-2xl overflow-hidden backdrop-blur-xl text-white">
          {/* Sidebar Header */}
          <div className="p-4 border-b border-slate-800 bg-gradient-to-r from-amber-500/10 via-slate-900 to-slate-900 flex items-center justify-between gap-2">
            {!isCollapsed && (
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center font-black shadow-md shadow-amber-500/20 shrink-0">
                  <Store className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 block">
                    Produção Real • Multi-Contas ({accounts.length})
                  </span>
                  <h3 className="text-xs font-extrabold text-white truncate">
                    {contextLabel}
                  </h3>
                </div>
              </div>
            )}

            {isCollapsed && (
              <div className="w-9 h-9 mx-auto rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center font-black">
                <Store className="w-5 h-5" />
              </div>
            )}

            <button
              type="button"
              onClick={() => setIsCollapsed(prev => !prev)}
              className="hidden lg:flex w-7 h-7 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-300 items-center justify-center transition cursor-pointer shrink-0"
              title={isCollapsed ? 'Expandir Menu de Lojas' : 'Recolher Menu de Lojas'}
            >
              {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            </button>
          </div>

          {/* Store List */}
          <div className="p-3 space-y-2 max-h-[65vh] overflow-y-auto">
            {/* Optional Unified SKU View (in Inventory/ERP) */}
            {allowAllOption && (
              <button
                type="button"
                onClick={() => onSelectAccount('ALL')}
                className={`w-full text-left rounded-2xl p-3 transition-all flex items-center gap-3 cursor-pointer border ${
                  effectiveActiveId === 'ALL'
                    ? 'bg-gradient-to-r from-indigo-600/30 to-purple-600/20 border-indigo-400/50 shadow-lg shadow-indigo-500/10'
                    : 'bg-slate-950/60 hover:bg-slate-800/70 border-slate-800/80 text-slate-300'
                }`}
                title={allOptionLabel}
              >
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 font-bold text-xs ${
                    effectiveActiveId === 'ALL'
                      ? 'bg-indigo-500 text-white shadow-md shadow-indigo-500/30'
                      : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  <Layers className="w-4 h-4" />
                </div>

                {!isCollapsed && (
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-extrabold text-white truncate">
                        Visão Geral (SKUs)
                      </span>
                      <span className="px-1.5 py-0.5 rounded-md bg-indigo-500/20 text-indigo-300 text-[10px] font-bold">
                        {accounts.length} {accounts.length === 1 ? 'loja' : 'lojas'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 truncate mt-0.5">
                      Estoque físico unificado por SKU
                    </p>
                  </div>
                )}
              </button>
            )}

            {/* Individual Stores (Connected & Preserved Disconnected) */}
            {accounts.length === 0 && !isCollapsed && (
              <div className="p-3 rounded-2xl bg-slate-950/70 border border-slate-800 text-[11px] text-slate-400 space-y-1">
                <p className="font-bold text-slate-300">Nenhuma loja conectada</p>
                <p>Use o botão abaixo para conectar sua conta real do Mercado Livre via OAuth.</p>
              </div>
            )}
            {accounts.map((acc, index) => {
              const isSelected = String(effectiveActiveId) === String(acc.accountId);
              const isConnected = acc.status === 'connected';
              const totalMlCount = acc.totalItemCount ?? acc.itemCount ?? 0;
              const activeMlCount = acc.activeItemCount ?? 0;
              const pausedMlCount = acc.pausedItemCount ?? 0;
              const erpLocalCount =
                productCountsByAccount && productCountsByAccount[acc.accountId] !== undefined
                  ? productCountsByAccount[acc.accountId]
                  : undefined;

              const colors = [
                'from-amber-400 to-yellow-500 text-slate-950',
                'from-emerald-400 to-teal-500 text-slate-950',
                'from-sky-400 to-indigo-500 text-white',
                'from-purple-400 to-pink-500 text-white',
              ];
              const avatarGradient = isConnected
                ? colors[index % colors.length]
                : 'from-slate-700 to-slate-800 text-slate-300';

              return (
                <div
                  key={acc.accountId}
                  onClick={() => onSelectAccount(acc.accountId)}
                  className={`group relative rounded-2xl p-3 transition-all cursor-pointer border ${
                    isSelected
                      ? 'bg-gradient-to-br from-amber-500/20 via-slate-900 to-slate-900 border-amber-400/60 shadow-lg shadow-amber-500/10'
                      : 'bg-slate-950/60 hover:bg-slate-800/70 border-slate-800/80'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    {/* Store Badge Avatar */}
                    <div
                      className={`w-10 h-10 rounded-xl bg-gradient-to-br ${avatarGradient} flex flex-col items-center justify-center shrink-0 font-black text-xs shadow-md`}
                    >
                      <span>{(acc.nickname || 'ML').slice(0, 2).toUpperCase()}</span>
                    </div>

                    {!isCollapsed && (
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-extrabold text-white truncate">
                            {acc.nickname}
                          </span>
                          {isConnected ? (
                            isSelected && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-amber-400/20 border border-amber-400/40 text-amber-300 text-[9px] font-extrabold uppercase">
                                Selecionada
                              </span>
                            )
                          ) : (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-rose-500/15 border border-rose-500/30 text-rose-300 text-[9px] font-extrabold uppercase">
                              {acc.status === 'expired' ? 'Expirada' : 'Desconectada'}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 mt-1 text-[10px] text-slate-400">
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                              isConnected
                                ? 'bg-emerald-400'
                                : acc.status === 'expired'
                                ? 'bg-amber-400'
                                : 'bg-rose-400'
                            }`}
                          />
                          <span className="truncate">ID #{acc.accountId}</span>
                        </div>

                        {/* Reputation & Listing Counts (distinguishing Active ML, Total ML, and Local ERP Stock) */}
                        {(() => {
                          const rawLevel = String(acc.reputationLevel || '').toLowerCase();
                          const rawBadge = acc.reputationBadge?.split('(')[0]?.trim() || (isConnected ? 'Sem Medalha' : 'Desconectada');
                          const hasRep =
                            isConnected &&
                            ['1_red', '2_orange', '3_yellow', '4_light_green', '5_green'].includes(rawLevel) &&
                            !rawBadge.toLowerCase().includes('sem medalha');

                          let activeIdx = -1;
                          let repTextClass = 'text-slate-400';

                          if (hasRep) {
                            if (rawLevel === '1_red') {
                              activeIdx = 0;
                              repTextClass = 'text-rose-400';
                            } else if (rawLevel === '2_orange') {
                              activeIdx = 1;
                              repTextClass = 'text-orange-400';
                            } else if (rawLevel === '3_yellow') {
                              activeIdx = 2;
                              repTextClass = 'text-yellow-400';
                            } else if (rawLevel === '4_light_green') {
                              activeIdx = 3;
                              repTextClass = 'text-lime-400';
                            } else {
                              activeIdx = 4;
                              repTextClass = 'text-emerald-400';
                            }
                          }

                          return (
                            <div className="mt-2 pt-2 border-t border-slate-800/80 space-y-1.5">
                              <div className="flex items-center justify-between gap-1 text-[10px]">
                                <span className={`inline-flex items-center gap-1 font-semibold truncate ${repTextClass}`}>
                                  <Award className="w-3 h-3 shrink-0" />
                                  <span className="truncate">{rawBadge}</span>
                                </span>
                              </div>

                              <div className="flex flex-wrap items-center gap-1 text-[9px] font-bold">
                                <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/25">
                                  {activeMlCount} ativos ML
                                </span>
                                <span
                                  className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-200"
                                  title={`${activeMlCount} ativos, ${pausedMlCount} pausados`}
                                >
                                  {totalMlCount} total ML
                                </span>
                                {erpLocalCount !== undefined && (
                                  <span className="px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-300 border border-indigo-500/25">
                                    {erpLocalCount} ERP local
                                  </span>
                                )}
                              </div>

                              {/* Mini 5-bar ML Thermometer */}
                              <div
                                className="grid grid-cols-5 items-center gap-1 h-2.5 rounded-full px-0.5 bg-slate-950/90 border border-slate-800"
                                title={
                                  hasRep
                                    ? `Termômetro Mercado Livre Ativo: ${rawBadge}`
                                    : 'Termômetro indisponível (conta desconectada ou sem medalha)'
                                }
                              >
                                {[
                                  {
                                    dim: 'bg-rose-500/25 opacity-35 h-1',
                                    strong: 'bg-rose-500 h-2 shadow-sm shadow-rose-500/60 ring-1 ring-rose-300',
                                  },
                                  {
                                    dim: 'bg-orange-500/25 opacity-35 h-1',
                                    strong: 'bg-orange-500 h-2 shadow-sm shadow-orange-500/60 ring-1 ring-orange-300',
                                  },
                                  {
                                    dim: 'bg-yellow-400/25 opacity-35 h-1',
                                    strong: 'bg-yellow-400 h-2 shadow-sm shadow-yellow-400/60 ring-1 ring-yellow-200',
                                  },
                                  {
                                    dim: 'bg-lime-400/25 opacity-35 h-1',
                                    strong: 'bg-lime-400 h-2 shadow-sm shadow-lime-400/60 ring-1 ring-lime-200',
                                  },
                                  {
                                    dim: 'bg-emerald-500/25 opacity-35 h-1',
                                    strong: 'bg-emerald-500 h-2 shadow-sm shadow-emerald-500/60 ring-1 ring-emerald-200',
                                  },
                                ].map((segStyle, seg) => {
                                  const isSegActive = hasRep && seg === activeIdx;
                                  const segClass = !hasRep
                                    ? 'bg-slate-800/80 opacity-45 h-1'
                                    : isSegActive
                                    ? segStyle.strong
                                    : segStyle.dim;
                                  return (
                                    <div
                                      key={seg}
                                      className={`rounded-sm transition-all ${segClass}`}
                                    />
                                  );
                                })}
                              </div>

                              {/* Cancellation Rate Badge only when real connected data is available */}
                              {isConnected && acc.cancellationsRate !== undefined && (() => {
                                const cancRate = acc.cancellationsRate;
                                const cancLimit = acc.cancellationsLimitPercent ?? 2;
                                const isAboveLimit = cancRate > cancLimit;
                                return (
                                  <div
                                    className={`flex items-center justify-between gap-1 px-2 py-1 rounded-lg border text-[9px] font-bold ${
                                      isAboveLimit
                                        ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                                        : 'bg-amber-500/15 border-amber-400/40 text-amber-300'
                                    }`}
                                    title={
                                      isAboveLimit
                                        ? `Cancelamentos acima do limite (${cancRate}% > ${cancLimit}%)`
                                        : `Cancelamentos até o limite (${cancRate}% ≤ ${cancLimit}%)`
                                    }
                                  >
                                    <span>Cancelamentos: {cancRate}%</span>
                                    <span className="uppercase">
                                      {isAboveLimit ? 'Acima do limite' : `Até ${cancLimit}%`}
                                    </span>
                                  </div>
                                );
                              })()}
                            </div>
                          );
                        })()}

                        {/* Quick Store Actions (Sync / Disconnect) */}
                        <div className="mt-2 flex items-center justify-between gap-1.5">
                          <button
                            type="button"
                            onClick={e => handleSyncSingleAccount(e, acc)}
                            disabled={syncingAccountId === acc.accountId}
                            className="flex-1 inline-flex items-center justify-center gap-1 py-1 px-2 rounded-lg bg-slate-800/90 hover:bg-slate-700 text-slate-300 text-[10px] font-semibold transition cursor-pointer"
                            title="Sincronizar anúncios reais desta loja na API de Produção"
                          >
                            <RefreshCw
                              className={`w-3 h-3 ${
                                syncingAccountId === acc.accountId ? 'animate-spin text-amber-400' : ''
                              }`}
                            />
                            <span>Sincronizar</span>
                          </button>

                          {accounts.length > 1 && (
                            <button
                              type="button"
                              onClick={e => handleDisconnectSingleAccount(e, acc)}
                              disabled={disconnectingAccountId === acc.accountId}
                              className="inline-flex items-center justify-center p-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/20 transition cursor-pointer"
                              title={`Desconectar loja ${acc.nickname}`}
                            >
                              <Unlink className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Connect New Account via OAuth Button */}
          <div className="p-3 border-t border-slate-800 bg-slate-950/80 space-y-2">
            <button
              type="button"
              onClick={handleOpenConnectModal}
              disabled={isConnectingOAuth}
              className="w-full py-2.5 px-3 rounded-2xl bg-gradient-to-r from-amber-400 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 text-slate-950 font-extrabold text-xs shadow-lg shadow-amber-500/20 flex items-center justify-center gap-2 transition active:scale-95 cursor-pointer disabled:opacity-60"
              title="Conectar nova conta real do Mercado Livre em Ambiente de Produção (OAuth 2.0 + PKCE)"
            >
              {isConnectingOAuth ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  {!isCollapsed && <span>Conectando 2ª Conta...</span>}
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4 stroke-[2.5]" />
                  {!isCollapsed && <span>Conectar Nova Conta (OAuth Real)</span>}
                </>
              )}
            </button>

            {!isCollapsed && (
              <div className="px-2 py-1.5 rounded-xl bg-slate-900/90 border border-slate-800/80 text-[10px] text-slate-400 leading-relaxed flex items-start gap-2">
                <Box className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  <strong className="text-emerald-300">Ambiente de Produção Real:</strong> sem contas fictícias ou sandbox. Cada loja exibe seus anúncios reais e compartilha estoque físico por <strong>SKU</strong>.
                </span>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* In-App Production OAuth 2.0 + PKCE Multi-Account Connection Modal */}
      {isOAuthModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="relative w-full max-w-xl rounded-3xl bg-slate-900 border border-slate-700/80 shadow-2xl overflow-hidden text-white">
            {/* Modal Top Header */}
            <div className="p-5 bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-500 text-slate-950 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-slate-950 text-amber-400 flex items-center justify-center font-black text-base shadow-lg">
                  ML
                </div>
                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-950/15 text-slate-950">
                    Ambiente de Produção Real • OAuth 2.0 + PKCE S256
                  </span>
                  <h3 className="text-base font-extrabold text-slate-950 mt-0.5">
                    Conectar 2ª Conta Real do Mercado Livre
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsOAuthModalOpen(false)}
                className="w-8 h-8 rounded-xl bg-slate-950/15 hover:bg-slate-950/25 text-slate-950 flex items-center justify-center transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Connection Mode Tabs */}
            <div className="px-5 pt-4 border-b border-slate-800 flex gap-2 overflow-x-auto">
              <button
                type="button"
                onClick={() => {
                  setOauthTab('official_popup');
                  setModalError(null);
                }}
                className={`px-3.5 py-2 rounded-t-xl text-xs font-extrabold transition cursor-pointer border-b-2 whitespace-nowrap ${
                  oauthTab === 'official_popup'
                    ? 'border-amber-400 text-amber-400 bg-amber-400/10'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                1. Login Oficial OAuth 2.0 (Produção)
              </button>
              <button
                type="button"
                onClick={() => {
                  setOauthTab('credentials');
                  setModalError(null);
                }}
                className={`px-3.5 py-2 rounded-t-xl text-xs font-extrabold transition cursor-pointer border-b-2 whitespace-nowrap ${
                  oauthTab === 'credentials'
                    ? 'border-amber-400 text-amber-400 bg-amber-400/10'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                2. Token / Client ID da 2ª Conta
              </button>
              <button
                type="button"
                onClick={() => {
                  setOauthTab('quick_oauth');
                  setModalError(null);
                }}
                className={`px-3.5 py-2 rounded-t-xl text-xs font-extrabold transition cursor-pointer border-b-2 whitespace-nowrap ${
                  oauthTab === 'quick_oauth'
                    ? 'border-amber-400 text-amber-400 bg-amber-400/10'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                3. Link de Anúncio MLB / Seller ID Real
              </button>
            </div>

            {/* Modal Body */}
            <form onSubmit={e => handleConnectSecondAccountSubmit(e)} className="p-5 space-y-4">
              {modalError && (
                <div className="p-3.5 rounded-2xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{modalError}</span>
                </div>
              )}

              {oauthTab === 'official_popup' && (
                <div className="space-y-3.5">
                  <div className="p-4 rounded-2xl bg-slate-950/90 border border-amber-400/30 space-y-3">
                    <div className="text-xs font-bold text-amber-300 flex items-center justify-between gap-1.5">
                      <span className="flex items-center gap-1.5">
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Passo 1: Autorizar 2ª Conta com URI já Salva no DevCenter</span>
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px]">
                        PKCE S256 Ativo
                      </span>
                    </div>

                    <p className="text-[11px] text-slate-300 leading-relaxed">
                      Usa automaticamente a Redirect URI já cadastrada no seu App do Mercado Livre (<code className="text-emerald-300">{preloadedAuthUrls?.registeredCallbackUrls?.[0] || devCallbackToDisplay}</code>) para abrir o login oficial sem erro de URI:
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => handleLaunchPopupWindowSync(true)}
                        className="py-3 px-3.5 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-2 transition cursor-pointer shadow-lg shadow-amber-500/20"
                      >
                        <ExternalLink className="w-4 h-4 shrink-0" />
                        <span>Abrir com URI já Salva no DevCenter</span>
                      </button>

                      <a
                        href={
                          preloadedAuthUrls?.registeredRedirectAuthUrl ||
                          `/api/integrations/mercadolivre/oauth-authorize?userId=${encodeURIComponent(userId)}&useRegistered=true`
                        }
                        target="_blank"
                        rel="noopener noreferrer"
                        className="py-3 px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-400/30 font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer text-center"
                      >
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                        <span>Abrir em Nova Guia (Direto)</span>
                      </a>
                    </div>

                    <details className="pt-1 text-[10px] text-slate-400">
                      <summary className="cursor-pointer hover:text-slate-200 font-semibold">
                        Opcional: Ver Redirect URI deste container atual para cadastrar no DevCenter
                      </summary>
                      <div className="mt-2 flex items-center gap-2 bg-slate-900 p-2 rounded-xl border border-slate-800">
                        <code className="text-[10px] text-emerald-300 font-mono truncate flex-1">
                          {devCallbackToDisplay}
                        </code>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(devCallbackToDisplay);
                            setCopiedRedirect(true);
                            setTimeout(() => setCopiedRedirect(false), 2000);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[10px] font-bold text-slate-200 flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          {copiedRedirect ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                          <span>{copiedRedirect ? 'Copiado!' : 'Copiar URI'}</span>
                        </button>
                      </div>
                    </details>
                  </div>

                  <div className="p-4 rounded-2xl bg-slate-950/90 border border-slate-800 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-amber-300">
                        Passo 2: Cole a URL da barra de endereços (ou código <code className="text-emerald-300">TG-...</code>) após autorizar:
                      </label>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const text = await navigator.clipboard.readText();
                            if (text && text.trim()) {
                              const cleaned = text.trim();
                              setOauthCodeOrUrl(cleaned);
                              if (cleaned.includes('TG-')) {
                                handleConnectSecondAccountSubmit(undefined, cleaned);
                              }
                            }
                          } catch {
                            const inputEl = document.getElementById('ml-oauth-paste-input');
                            if (inputEl) inputEl.focus();
                            setModalError(
                              'Clique no campo do Passo 2 abaixo e pressione Ctrl+V (ou Cmd+V) para colar a URL copiada da janela do Mercado Livre.'
                            );
                          }
                        }}
                        className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[10px] font-bold text-amber-300 border border-amber-400/30 cursor-pointer shrink-0"
                      >
                        Colar da Área de Transferência
                      </button>
                    </div>
                    <input
                      id="ml-oauth-paste-input"
                      type="text"
                      value={oauthCodeOrUrl}
                      onChange={e => {
                        const val = e.target.value;
                        setOauthCodeOrUrl(val);
                        if (val.includes('TG-') && (val.startsWith('http') || val.trim().length >= 24) && !isConnectingOAuth) {
                          handleConnectSecondAccountSubmit(undefined, val);
                        }
                      }}
                      placeholder="Clique aqui e aperte Ctrl+V para colar a URL da barra de endereços (contendo TG-...)..."
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-amber-400/50 text-xs font-mono text-white placeholder-slate-400 focus:outline-none focus:border-amber-400"
                    />
                    {oauthCodeOrUrl.includes('TG-') && (
                      <div className="text-[11px] text-emerald-400 font-bold flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>Código de autorização real (TG-...) identificado! Validando na API de Produção...</span>
                      </div>
                    )}
                    <p className="text-[10px] text-slate-400">
                      Assim que você colar (<kbd className="px-1 py-0.5 bg-slate-800 rounded text-slate-200">Ctrl+V</kbd>) o link da barra de endereços da janela que abriu após autorizar no Mercado Livre, a conta conecta automaticamente.
                    </p>
                  </div>
                </div>
              )}

              {oauthTab === 'credentials' && (
                <div className="space-y-3.5">
                  <div className="p-3 rounded-2xl bg-slate-950/90 border border-slate-800 text-xs text-slate-300 leading-relaxed">
                    Conecte diretamente em <strong>Produção</strong> informando o <strong>Access Token (APP_USR-...)</strong>, <strong>Refresh Token (TG-...)</strong> ou o <strong>Client ID + Client Secret</strong> da 2ª conta no Mercado Livre:
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-300 mb-1">
                      Access Token de Produção da 2ª Conta (APP_USR-...)
                    </label>
                    <input
                      type="text"
                      value={secondAccessToken}
                      onChange={e => setSecondAccessToken(e.target.value)}
                      placeholder="APP_USR--..."
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs font-mono text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-300 mb-1">
                      Refresh Token da 2ª Conta (Opcional — para renovação automática)
                    </label>
                    <input
                      type="text"
                      value={secondRefreshToken}
                      onChange={e => setSecondRefreshToken(e.target.value)}
                      placeholder="TG-69d51ca083ac9c00018a971f-..."
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs font-mono text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-300 mb-1">
                        Client ID (App ID da 2ª Conta)
                      </label>
                      <input
                        type="text"
                        value={secondClientId}
                        onChange={e => setSecondClientId(e.target.value)}
                        placeholder="Ex: "
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs font-mono text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-300 mb-1">
                        Client Secret da 2ª Conta
                      </label>
                      <input
                        type="password"
                        value={secondClientSecret}
                        onChange={e => setSecondClientSecret(e.target.value)}
                        placeholder="••••••••••••••••••••"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs font-mono text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                      />
                    </div>
                  </div>
                </div>
              )}

              {oauthTab === 'quick_oauth' && (
                <div className="space-y-4">
                  <div className="p-3.5 rounded-2xl bg-slate-950/90 border border-slate-800 text-xs text-slate-300 leading-relaxed">
                    Informe o <strong className="text-amber-300">Link de qualquer anúncio real (MLB...)</strong> da sua segunda conta no Mercado Livre ou o <strong className="text-amber-300">Seller ID numérico real</strong>. O sistema consulta a API Oficial de Produção (<code className="text-emerald-300">api.mercadolibre.com</code>) e importa apenas os dados reais da conta.
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                      Link de Anúncio Real (MLB...) ou Seller ID Numérico da 2ª Conta *
                    </label>
                    <input
                      type="text"
                      value={storeIdentifier}
                      onChange={e => setStoreIdentifier(e.target.value)}
                      placeholder="Ex: https://produto.mercadolivre.com.br/MLB-... ou ID numérico do vendedor"
                      className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                      Nome de Exibição Opcional (deixe em branco para usar o Nickname oficial do ML)
                    </label>
                    <input
                      type="text"
                      value={customNickname}
                      onChange={e => setCustomNickname(e.target.value)}
                      placeholder="Opcional"
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                    />
                  </div>
                </div>
              )}

              {/* Modal Footer */}
              <div className="pt-3 border-t border-slate-800 flex items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                  <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>100% Ambiente de Produção Real (Zero dados fictícios).</span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsOAuthModalOpen(false)}
                    className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={isConnectingOAuth}
                    className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 text-slate-950 font-extrabold text-xs shadow-lg shadow-amber-500/20 flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                  >
                    {isConnectingOAuth ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        <span>Validando na API...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Conectar Conta Real</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};
