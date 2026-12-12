/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import confetti from 'canvas-confetti';
import { Header } from './components/Header';
import { CostCalculator } from './components/CostCalculator';
import { CompetitorAnalysis } from './components/CompetitorAnalysis';
import { MarketplaceSimulator } from './components/MarketplaceSimulator';
import { SavedQuotesView } from './components/SavedQuotesView';
import { SettingsView } from './components/SettingsView';
import { ClientQuoteModal } from './components/ClientQuoteModal';
import { AuthView } from './components/AuthView';
import { PaywallView } from './components/PaywallView';
import { AdminPanelModal } from './components/AdminPanelModal';
import { UserProfileView } from './components/UserProfileView';
import { LockedFeatureView } from './components/LockedFeatureView';
import { IntegrationsView } from './components/IntegrationsView';
import { MarketAnalysisView } from './components/MarketAnalysisView';
import { AdminMercadoLivreIntegrationTab } from './components/AdminMercadoLivreIntegrationTab';
import { InventoryDashboard } from './components/InventoryDashboard';

import {
  ProjectInput,
  Printer,
  Filament,
  CompetitorItem,
  SavedQuote,
  CostBreakdownResult,
  UserAccount,
  PaymentTransaction,
  MercadoPagoConfig,
  InventoryProduct,
  StockMovement
} from './types';
import {
  DEFAULT_PRINTERS,
  DEFAULT_FILAMENTS,
  INITIAL_PROJECT,
  DEFAULT_MERCADOPAGO_CONFIG,
  DEFAULT_INVENTORY_PRODUCTS,
  DEFAULT_STOCK_MOVEMENTS
} from './data/defaults';
import { calculateCosts } from './utils/calculations';
import {
  EmailAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
  signOut,
  updatePassword
} from 'firebase/auth';
import { auth } from './lib/firebase';
import {
  loadUserCloudData,
  saveUserProfile,
  saveUserProject,
  saveUserPrinter,
  saveUserFilament,
  saveUserCompetitor,
  saveUserQuote,
  saveUserTransaction,
  saveSystemMpConfig,
  fetchSystemMpConfig,
  onFirestorePermissionStatus,
  saveUserInventoryProduct,
  saveUserStockMovement,
  deleteUserInventoryProduct,
  isMasterAdminEmail,
  sanitizeUserProfileForStorage
} from './services/firestoreService';
import {
  readUserScopedCache,
  writeUserScopedCache,
  buildResilientAccountFromFirebaseAuth
} from './utils/userCache';
import { Loader2, Cloud } from 'lucide-react';

function deduplicateInventoryList(list: InventoryProduct[]): InventoryProduct[] {
  const byKey = new Map<string, InventoryProduct>();
  for (const item of list) {
    if (!item) continue;
    const key = item.mlbId
      ? `ml::${String(item.mlAccountId || 'default').trim()}::${String(item.mlbId).trim().toUpperCase()}`
      : `id::${item.id}`;
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, item);
    } else {
      const existingTime = Date.parse(existing.updatedAt || existing.createdAt || '') || 0;
      const incomingTime = Date.parse(item.updatedAt || item.createdAt || '') || 0;
      byKey.set(key, incomingTime >= existingTime ? { ...existing, ...item } : existing);
    }
  }
  return Array.from(byKey.values());
}

export default function App() {
  // Authentication State (never share user lists, configs or cached data globally across accounts)
  const [users, setUsers] = useState<UserAccount[]>([]);

  // Only set currentUser after Firebase Auth verifies an active session
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);

  // Per-account transactions & in-memory system MP config (never persisted globally across accounts)
  const [transactions, setTransactions] = useState<PaymentTransaction[]>([]);
  const [mpConfig, setMpConfig] = useState<MercadoPagoConfig>(DEFAULT_MERCADOPAGO_CONFIG);

  const [isAdminPanelOpen, setIsAdminPanelOpen] = useState(false);
  const [isCloudLoading, setIsCloudLoading] = useState(true);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<'synced' | 'saving' | 'offline'>('offline');
  const [cloudSyncError, setCloudSyncError] = useState<string | null>(null);
  const [firestorePermissionPending, setFirestorePermissionPending] = useState(false);
  const [isDismissedPermissionBanner, setIsDismissedPermissionBanner] = useState(false);

  const hasHydratedCloudRef = useRef(false);
  const isUserEditedProjectRef = useRef(false);
  const activeCacheUidRef = useRef<string | null>(null);

  const hydrateLocalCacheForUid = useCallback((uid: string) => {
    const cachedProject = readUserScopedCache<ProjectInput | null>(uid, 'project', null);
    if (
      cachedProject &&
      cachedProject.pieceName !== 'Suporte Articulado para Headset Gamer' &&
      cachedProject.selectedPrinterId
    ) {
      setProject({
        ...INITIAL_PROJECT,
        ...cachedProject,
        selectedPrinterId: cachedProject.selectedPrinterId || 'printer-bambu-a1',
        energyState: cachedProject.energyState || 'SP',
        energyCostKwh: cachedProject.energyCostKwh || 0.86,
      });
    } else {
      setProject(INITIAL_PROJECT);
    }

    const cachedPrinters = readUserScopedCache<Printer[] | null>(uid, 'printers', null);
    if (Array.isArray(cachedPrinters) && cachedPrinters.length > 0) {
      const existingIds = new Set(cachedPrinters.map(p => p.id));
      const missing = DEFAULT_PRINTERS.filter(p => !existingIds.has(p.id));
      setPrinters(missing.length > 0 ? [...cachedPrinters, ...missing] : cachedPrinters);
    } else {
      setPrinters(DEFAULT_PRINTERS);
    }

    const cachedFilaments = readUserScopedCache<Filament[] | null>(uid, 'filaments', null);
    if (Array.isArray(cachedFilaments) && cachedFilaments.length > 0) {
      const existingIds = new Set(cachedFilaments.map(f => f.id));
      const missing = DEFAULT_FILAMENTS.filter(f => !existingIds.has(f.id));
      setFilaments(missing.length > 0 ? [...cachedFilaments, ...missing] : cachedFilaments);
    } else {
      setFilaments(DEFAULT_FILAMENTS);
    }

    const cachedCompetitors = readUserScopedCache<CompetitorItem[]>(uid, 'competitors', []);
    setCompetitors(Array.isArray(cachedCompetitors) ? cachedCompetitors : []);

    const cachedQuotes = readUserScopedCache<SavedQuote[]>(uid, 'saved_quotes', []);
    setSavedQuotes(
      Array.isArray(cachedQuotes)
        ? cachedQuotes.filter(q => q && !q.id?.startsWith('quote-sample'))
        : []
    );

    const cachedInventory = readUserScopedCache<InventoryProduct[] | null>(uid, 'inventory_products', null);
    if (Array.isArray(cachedInventory)) {
      const fakeMlbIds = new Set([
        'MLB_EXEMPLO',
        'MLB_EXEMPLO',
        'MLB_EXEMPLO',
        'MLB_EXEMPLO',
        'MLB_EXEMPLO',
      ]);
      const filtered = cachedInventory.filter(
        p =>
          p &&
          !p.id?.startsWith('prod-ml-0') &&
          !fakeMlbIds.has(p.mlbId || '') &&
          !String(p.mlbId || '').startsWith('MLB498210') &&
          !String(p.mlbId || '').startsWith('MLB384920')
      );
      setInventoryProducts(deduplicateInventoryList(filtered));
    } else {
      setInventoryProducts(DEFAULT_INVENTORY_PRODUCTS);
    }

    const cachedMovements = readUserScopedCache<StockMovement[] | null>(uid, 'stock_movements', null);
    if (Array.isArray(cachedMovements)) {
      setStockMovements(cachedMovements.filter(m => m && !m.id?.startsWith('mov-00')));
    } else {
      setStockMovements(DEFAULT_STOCK_MOVEMENTS);
    }

    const cachedTx = readUserScopedCache<PaymentTransaction[]>(uid, 'transactions', []);
    setTransactions(Array.isArray(cachedTx) ? cachedTx : []);

    activeCacheUidRef.current = uid;
  }, []);

  const resetAccountScopedState = useCallback(() => {
    activeCacheUidRef.current = null;
    setUsers([]);
    setProject(INITIAL_PROJECT);
    setPrinters(DEFAULT_PRINTERS);
    setFilaments(DEFAULT_FILAMENTS);
    setCompetitors([]);
    setSavedQuotes([]);
    setInventoryProducts(DEFAULT_INVENTORY_PRODUCTS);
    setStockMovements(DEFAULT_STOCK_MOVEMENTS);
    setTransactions([]);
    setMpConfig(DEFAULT_MERCADOPAGO_CONFIG);
  }, []);

  // Listen to Firestore permission status
  useEffect(() => {
    const unsubscribe = onFirestorePermissionStatus((denied) => {
      setFirestorePermissionPending(denied);
      if (denied) {
        setCloudSyncStatus('offline');
        setCloudSyncError(
          'Sincronização na nuvem indisponível por permissão no Firestore. Seus dados continuam isolados em cache local por conta.'
        );
      }
    });
    return () => unsubscribe();
  }, []);

  // Listen strictly to genuine Firebase Auth state and perform read-only Cloud Firestore hydration.
  // Guarantees a valid Firebase login opens the Calculator even if Firestore fails, without extra privileges.
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      hasHydratedCloudRef.current = false;
      isUserEditedProjectRef.current = false;

      if (fbUser) {
        const cleanEmail = (fbUser.email || '').trim().toLowerCase();
        const masterAdmin = Boolean(fbUser.emailVerified) && isMasterAdminEmail(cleanEmail);

        // Immediately hydrate account from verified Firebase identity (zero extra privileges if Firestore fails)
        const fallbackAccount = sanitizeUserProfileForStorage(
          buildResilientAccountFromFirebaseAuth(
            {
              uid: fbUser.uid,
              email: fbUser.email,
              emailVerified: fbUser.emailVerified,
              displayName: fbUser.displayName,
              photoURL: fbUser.photoURL,
              creationTime: fbUser.metadata.creationTime,
            },
            masterAdmin
          )
        );

        // Isolate local cache strictly to this UID before attempting Firestore hydration
        hydrateLocalCacheForUid(fbUser.uid);
        setCurrentUser(fallbackAccount);
        setUsers([fallbackAccount]);
        setMpConfig(DEFAULT_MERCADOPAGO_CONFIG);
        setIsDismissedPermissionBanner(false);
        setCloudSyncError(null);
        if (!masterAdmin) {
          setActiveTab(prev => (prev === 'integrations' ? 'calculator' : prev));
        }

        setCloudSyncStatus('saving');
        try {
          const cloudData = await loadUserCloudData(fbUser.uid);

          if (cloudData?.profile) {
            const safeProfile = sanitizeUserProfileForStorage({
              ...cloudData.profile,
              id: fbUser.uid,
              email: cleanEmail || cloudData.profile.email,
              avatarUrl: fbUser.photoURL || cloudData.profile.avatarUrl,
              role: masterAdmin ? 'admin' : cloudData.profile.role,
              subscriptionStatus: masterAdmin ? 'active' : cloudData.profile.subscriptionStatus,
            });
            setCurrentUser(safeProfile);
            setUsers([safeProfile]);
          }

          if (cloudData) {
            if (cloudData.project && cloudData.project !== INITIAL_PROJECT) {
              setProject(cloudData.project);
            }
            if (cloudData.printers && cloudData.printers.length > 0) {
              setPrinters(cloudData.printers);
            }
            if (cloudData.filaments && cloudData.filaments.length > 0) {
              setFilaments(cloudData.filaments);
            }
            if (cloudData.competitors && cloudData.competitors.length > 0) {
              setCompetitors(cloudData.competitors);
            }
            if (cloudData.savedQuotes && cloudData.savedQuotes.length > 0) {
              setSavedQuotes(cloudData.savedQuotes.filter(q => !q.id?.startsWith('quote-sample')));
            }
            if (cloudData.transactions && cloudData.transactions.length > 0) {
              setTransactions(cloudData.transactions);
            }
            if (cloudData.mpConfig) {
              setMpConfig(cloudData.mpConfig);
            }
            if (cloudData.inventoryProducts && cloudData.inventoryProducts.length > 0) {
              setInventoryProducts(deduplicateInventoryList(cloudData.inventoryProducts));
            }
            if (cloudData.stockMovements && cloudData.stockMovements.length > 0) {
              setStockMovements(cloudData.stockMovements);
            }
          }

          // Read-only fetch of system MP config only for validated admins (never auto-writes on startup)
          const validatedAdmin = masterAdmin || cloudData?.profile?.role === 'admin';
          if (validatedAdmin && !cloudData?.mpConfig) {
            const sysMp = await fetchSystemMpConfig({ isAdmin: true });
            if (sysMp) {
              setMpConfig(sysMp);
            }
          }

          if (cloudData?.hadPermissionError || (cloudData?.errors && cloudData.errors.length > 0)) {
            setCloudSyncStatus('offline');
            setCloudSyncError(
              cloudData.hadPermissionError
                ? 'Permissão negada ao sincronizar com o Firestore. Você pode usar a Calculadora normalmente com cache local isolado desta conta.'
                : `Falha parcial ao sincronizar com a nuvem (${cloudData.errors[0]}). Usando cache local isolado desta conta.`
            );
          } else {
            setCloudSyncStatus('synced');
            setCloudSyncError(null);
          }
          hasHydratedCloudRef.current = true;
        } catch (err) {
          console.error('Error loading Firestore data:', err);
          // Keep currentUser authenticated with fallbackAccount (zero elevated privileges) so Calculator opens
          setCloudSyncStatus('offline');
          setCloudSyncError(
            'Não foi possível conectar ao Firestore neste momento. Você está autenticado e pode usar a Calculadora normalmente com cache local isolado por conta.'
          );
          hasHydratedCloudRef.current = true;
        } finally {
          setIsCloudLoading(false);
        }
      } else {
        // No authenticated Firebase session: clear in-memory slices and never hit Firestore
        setCurrentUser(null);
        resetAccountScopedState();
        setCloudSyncStatus('offline');
        setCloudSyncError(null);
        setIsCloudLoading(false);
      }
    });

    return () => unsubscribe();
  }, [hydrateLocalCacheForUid, resetAccountScopedState]);

  // Persist transactions strictly scoped to the authenticated user's UID
  useEffect(() => {
    if (!currentUser?.id || activeCacheUidRef.current !== currentUser.id) return;
    writeUserScopedCache(currentUser.id, 'transactions', transactions);
  }, [transactions, currentUser?.id]);

  const handleRecordTransaction = async (newTx: PaymentTransaction) => {
    setTransactions(prev => [newTx, ...prev]);
    if (!currentUser?.id) return;
    setCloudSyncStatus('saving');
    const res = await saveUserTransaction(currentUser.id, newTx, { isAdmin });
    if (res.ok) {
      setCloudSyncStatus('synced');
    } else {
      setCloudSyncStatus('offline');
      if (!res.skipped) {
        triggerToast(`Não foi possível gravar a transação na nuvem: ${res.error || 'Permissão negada.'}`);
      }
    }
  };

  const handleSaveAdminTransaction = async (tx: PaymentTransaction): Promise<boolean> => {
    if (!currentUser?.id) return false;
    setCloudSyncStatus('saving');
    const targetUid = tx.userId || currentUser.id;
    const res = await saveUserTransaction(targetUid, tx, { isAdmin });
    if (res.ok) {
      setCloudSyncStatus('synced');
      return true;
    }
    setCloudSyncStatus('offline');
    triggerToast(`Falha ao salvar transação no Firestore: ${res.error || 'Permissão insuficiente.'}`);
    return false;
  };

  const handleSaveMpConfig = async (nextConfig: MercadoPagoConfig): Promise<boolean> => {
    if (!isAdmin) {
      triggerToast('Apenas o administrador autenticado pode salvar configurações do Mercado Pago.');
      return false;
    }
    setCloudSyncStatus('saving');
    const res = await saveSystemMpConfig(nextConfig, { isAdmin });
    if (res.ok) {
      setMpConfig(nextConfig);
      setCloudSyncStatus('synced');
      return true;
    }
    setCloudSyncStatus('offline');
    triggerToast(`Falha ao salvar configuração Mercado Pago na nuvem: ${res.error || 'Permissão negada.'}`);
    return false;
  };

  const handleLogin = async (user: UserAccount) => {
    const fbUid = auth.currentUser?.uid;
    if (!fbUid || fbUid !== user.id) {
      triggerToast('Autenticação Firebase obrigatória para acessar sua conta.');
      return;
    }

    const updatedUser = sanitizeUserProfileForStorage({
      ...user,
      lastLogin: new Date().toISOString(),
    });

    hydrateLocalCacheForUid(fbUid);
    setCurrentUser(updatedUser);
    setUsers([updatedUser]);
    setActiveTab('calculator');
    setCloudSyncStatus('saving');
    setCloudSyncError(null);

    try {
      const saveRes = await saveUserProfile(updatedUser);
      const cloudData = await loadUserCloudData(fbUid);

      if (cloudData) {
        if (cloudData.project && cloudData.project !== INITIAL_PROJECT) setProject(cloudData.project);
        if (cloudData.printers && cloudData.printers.length > 0) setPrinters(cloudData.printers);
        if (cloudData.filaments && cloudData.filaments.length > 0) setFilaments(cloudData.filaments);
        if (cloudData.competitors) setCompetitors(cloudData.competitors);
        if (cloudData.savedQuotes) {
          setSavedQuotes(cloudData.savedQuotes.filter(q => !q.id?.startsWith('quote-sample')));
        }
        if (cloudData.transactions && cloudData.transactions.length > 0) setTransactions(cloudData.transactions);
        if (cloudData.mpConfig) setMpConfig(cloudData.mpConfig);
        if (cloudData.inventoryProducts && cloudData.inventoryProducts.length > 0) {
          setInventoryProducts(deduplicateInventoryList(cloudData.inventoryProducts));
        }
        if (cloudData.stockMovements && cloudData.stockMovements.length > 0) setStockMovements(cloudData.stockMovements);
      }

      hasHydratedCloudRef.current = true;
      isUserEditedProjectRef.current = false;

      if (!saveRes.ok || cloudData?.hadPermissionError) {
        setCloudSyncStatus('offline');
        setCloudSyncError(
          `Sincronização com o Firestore indisponível (${saveRes.error || 'permissão negada'}). Você pode usar a Calculadora normalmente com cache local isolado desta conta.`
        );
        triggerToast(`Bem-vindo, ${updatedUser.name.split(' ')[0]}! Aviso: sincronização com Firestore indisponível.`);
      } else {
        setCloudSyncStatus('synced');
        setCloudSyncError(null);
        triggerToast(`Bem-vindo, ${updatedUser.name.split(' ')[0]}! Dados carregados da nuvem.`);
      }
    } catch (e) {
      console.warn('Login cloud sync:', e);
      setCloudSyncStatus('offline');
      setCloudSyncError(
        'Não foi possível sincronizar com o Firestore ao entrar. Você pode usar a Calculadora normalmente com cache local isolado desta conta.'
      );
      triggerToast(`Bem-vindo, ${updatedUser.name.split(' ')[0]}! Falha ao sincronizar com a nuvem.`);
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
    } catch (e) {
      console.warn('SignOut warning:', e);
    }
    hasHydratedCloudRef.current = false;
    isUserEditedProjectRef.current = false;
    setCurrentUser(null);
    resetAccountScopedState();
    setCloudSyncStatus('offline');
    setCloudSyncError(null);
    triggerToast('Você saiu da sua conta com sucesso.');
  };

  const handleRegister = async (newUser: UserAccount) => {
    const fbUid = auth.currentUser?.uid;
    if (!fbUid || fbUid !== newUser.id) {
      triggerToast('Não foi possível confirmar sua sessão no Firebase Auth.');
      return;
    }

    const safeUser = sanitizeUserProfileForStorage(newUser);
    resetAccountScopedState();
    activeCacheUidRef.current = fbUid;
    setUsers([safeUser]);
    setCurrentUser(safeUser);
    setActiveTab('calculator');
    setCloudSyncStatus('saving');
    setCloudSyncError(null);

    const profRes = await saveUserProfile(safeUser);
    hasHydratedCloudRef.current = true;
    isUserEditedProjectRef.current = false;

    if (profRes.ok) {
      setCloudSyncStatus('synced');
      triggerToast(`Conta criada com sucesso! Seja bem-vindo, ${safeUser.name.split(' ')[0]}!`);
    } else {
      setCloudSyncStatus('offline');
      setCloudSyncError(
        `Conta autenticada, mas o perfil não pôde ser salvo no Firestore (${profRes.error || 'permissão negada'}). Usando cache local isolado desta conta.`
      );
      triggerToast(`Conta criada no Firebase Auth, mas o perfil não pôde ser gravado no Firestore.`);
    }
  };

  // User Profile & Password Updates from Profile Page
  const handleUpdateCurrentUser = async (updatedUser: UserAccount) => {
    const sanitized = sanitizeUserProfileForStorage(updatedUser);
    setCurrentUser(sanitized);
    setUsers(prev => {
      const exists = prev.some(u => u.id === sanitized.id);
      return exists ? prev.map(u => (u.id === sanitized.id ? sanitized : u)) : [sanitized];
    });
    if (sanitized.id) {
      setCloudSyncStatus('saving');
      const res = await saveUserProfile(sanitized);
      if (res.ok) {
        setCloudSyncStatus('synced');
        setCloudSyncError(null);
      } else {
        setCloudSyncStatus('offline');
        setCloudSyncError(
          `Falha ao salvar alterações na nuvem (${res.error || 'permissão negada'}).`
        );
        triggerToast(`Alteração mantida na sessão, mas bloqueada no Firestore: ${res.error || 'Permissão negada.'}`);
      }
    }
  };

  const handleChangeUserPassword = async (
    currentPass: string,
    newPass: string
  ): Promise<{ success: boolean; message: string }> => {
    const fbUser = auth.currentUser;
    if (!currentUser || !fbUser || !fbUser.email) {
      return { success: false, message: 'Sessão Firebase Auth ativa não encontrada. Faça login novamente.' };
    }
    const hasPasswordProvider = fbUser.providerData.some(p => p.providerId === 'password');
    if (!hasPasswordProvider) {
      return {
        success: false,
        message: 'Esta conta usa login via Google. Gerencie sua senha diretamente na sua Conta Google.',
      };
    }
    try {
      const credential = EmailAuthProvider.credential(fbUser.email, currentPass);
      await reauthenticateWithCredential(fbUser, credential);
      await updatePassword(fbUser, newPass);
      return { success: true, message: 'Senha alterada com sucesso no Firebase Auth!' };
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
        return { success: false, message: 'A senha atual digitada está incorreta.' };
      }
      if (code === 'auth/weak-password') {
        return { success: false, message: 'A nova senha deve ter no mínimo 6 caracteres.' };
      }
      if (code === 'auth/requires-recent-login') {
        return { success: false, message: 'Por segurança, saia e entre novamente antes de trocar a senha.' };
      }
      return { success: false, message: 'Não foi possível alterar a senha agora. Tente novamente.' };
    }
  };

  // Subscription Management & Paywall State
  const [isPaywallOpen, setIsPaywallOpen] = useState(false);
  const [restrictedFeatureNotice, setRestrictedFeatureNotice] = useState<string | null>(null);

  const isAdmin =
    currentUser?.role === 'admin' ||
    (Boolean(auth.currentUser?.emailVerified) && isMasterAdminEmail(currentUser?.email));

  // Only users with an active monthly/annual plan (or admin) have access to advanced features
  const hasActivePlan = Boolean(
    currentUser && (
      isAdmin ||
      (currentUser.subscriptionStatus === 'active' &&
        (currentUser.subscriptionPlan === 'monthly' || currentUser.subscriptionPlan === 'annual'))
    )
  );

  const handleOpenRestrictedFeature = (featureName: string) => {
    setRestrictedFeatureNotice(featureName);
    setIsPaywallOpen(true);
    triggerToast(`A funcionalidade "${featureName}" é exclusiva para usuários com plano ativo (Mensal ou Anual).`);
  };

  const handleTabSelect = (tab: 'calculator' | 'mercadolivre-optimizations' | 'inventory' | 'competitors' | 'market-analysis' | 'marketplaces' | 'saved' | 'settings' | 'profile' | 'admin' | 'integrations') => {
    if (tab === 'integrations' && !isAdmin) {
      triggerToast('A aba de Integrações é restrita exclusivamente ao Administrador Master.');
      setActiveTab('calculator');
      return;
    }

    // Direct access tabs (calculator, ML optimizer, ERP inventory, market analysis, profile)
    if (tab === 'calculator' || tab === 'profile' || tab === 'market-analysis' || tab === 'mercadolivre-optimizations' || tab === 'inventory') {
      setActiveTab(tab);
      return;
    }

    if (!hasActivePlan) {
      const featureNames: Record<string, string> = {
        'mercadolivre-optimizations': 'Otimização Mercado Livre',
        inventory: 'Dashboard de Estoque & ERP',
        competitors: 'Análise de Concorrentes',
        marketplaces: 'Marketplaces e Taxas',
        saved: 'Orçamentos Salvos',
        settings: 'Configuração de Impressoras e Filamentos',
        integrations: 'Integrações (Mercado Livre & Mercado Pago)',
      };
      handleOpenRestrictedFeature(featureNames[tab] || 'Recurso Exclusivo');
      return;
    }

    setActiveTab(tab);
  };

  const handleActivateSubscription = async (plan: 'monthly' | 'annual') => {
    if (!currentUser) return;
    const now = Date.now();
    const durationDays = plan === 'annual' ? 365 : 30;
    const endsAt = new Date(now + durationDays * 24 * 60 * 60 * 1000).toISOString();

    const updatedUser: UserAccount = {
      ...currentUser,
      subscriptionStatus: 'active',
      subscriptionPlan: plan,
      subscriptionEndsAt: endsAt,
    };

    await handleUpdateCurrentUser(updatedUser);
    setIsPaywallOpen(false);
    setRestrictedFeatureNotice(null);
    triggerToast(`Assinatura do Plano ${plan === 'annual' ? 'Anual (R$ 166,80)' : 'Mensal (R$ 19,90)'} ativada com sucesso! Acesso liberado.`);
  };

  const handleExtendTrial = async () => {
    if (!currentUser) return;
    const now = Date.now();
    const newTrialEnds = new Date(now + 24 * 60 * 60 * 1000).toISOString();
    const updatedUser: UserAccount = {
      ...currentUser,
      subscriptionStatus: 'trial',
      trialEndsAt: newTrialEnds,
    };
    await handleUpdateCurrentUser(updatedUser);
    triggerToast('Período de teste de 1 dia (24h) renovado com sucesso!');
  };

  const handleExpireTrial = async () => {
    if (!currentUser) return;
    const updatedUser: UserAccount = {
      ...currentUser,
      subscriptionStatus: 'expired',
      trialEndsAt: new Date(Date.now() - 60000).toISOString(),
    };
    await handleUpdateCurrentUser(updatedUser);
    triggerToast('Simulação: Período de teste expirado. Recursos avançados bloqueados.');
  };

  // Navigation
  const [activeTab, setActiveTab] = useState<'calculator' | 'mercadolivre-optimizations' | 'inventory' | 'competitors' | 'market-analysis' | 'marketplaces' | 'saved' | 'settings' | 'profile' | 'admin' | 'integrations'>(() => {
    if (typeof window !== 'undefined') {
      const p = new URLSearchParams(window.location.search);
      if (p.get('tab') === 'inventory' || p.get('tab') === 'estoque') {
        return 'inventory';
      }
      if (p.get('tab') === 'mercadolivre' || p.get('tab') === 'mercadolivre-optimizations') {
        return 'mercadolivre-optimizations';
      }
      if (p.get('tab') === 'integrations' || p.get('ml_status') || p.get('mp_status')) {
        return 'integrations';
      }
      if (p.get('tab') === 'market-analysis') {
        return 'market-analysis';
      }
    }
    return 'calculator';
  });

  // Core Data — initialized cleanly to defaults and hydrated strictly per authenticated Firebase UID
  const [project, setProject] = useState<ProjectInput>(INITIAL_PROJECT);
  const [printers, setPrinters] = useState<Printer[]>(DEFAULT_PRINTERS);
  const [filaments, setFilaments] = useState<Filament[]>(DEFAULT_FILAMENTS);
  const [competitors, setCompetitors] = useState<CompetitorItem[]>([]);
  const [savedQuotes, setSavedQuotes] = useState<SavedQuote[]>([]);

  // ERP & Inventory State (strictly isolated per UID cache)
  const [inventoryProducts, setInventoryProducts] = useState<InventoryProduct[]>(DEFAULT_INVENTORY_PRODUCTS);
  const [stockMovements, setStockMovements] = useState<StockMovement[]>(DEFAULT_STOCK_MOVEMENTS);

  // Save Inventory to UID-scoped LocalStorage
  useEffect(() => {
    if (!currentUser?.id || activeCacheUidRef.current !== currentUser.id) return;
    writeUserScopedCache(currentUser.id, 'inventory_products', inventoryProducts);
  }, [inventoryProducts, currentUser?.id]);

  useEffect(() => {
    if (!currentUser?.id || activeCacheUidRef.current !== currentUser.id) return;
    writeUserScopedCache(currentUser.id, 'stock_movements', stockMovements);
  }, [stockMovements, currentUser?.id]);

  // Modal & Toast states
  const [isClientQuoteOpen, setIsClientQuoteOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Explicit user-driven setters (sync to Firestore only on real user edits, never on initial hydration)
  const handleSetProject: React.Dispatch<React.SetStateAction<ProjectInput>> = useCallback((value) => {
    isUserEditedProjectRef.current = true;
    setProject(value);
  }, []);

  const handleSetPrinters: React.Dispatch<React.SetStateAction<Printer[]>> = useCallback((value) => {
    setPrinters(prev => {
      const next = typeof value === 'function' ? value(prev) : value;
      const uid = auth.currentUser?.uid;
      if (uid && currentUser?.id === uid) {
        const prevMap = new Map(prev.map(p => [p.id, JSON.stringify(p)]));
        const changed = next.filter(p => prevMap.get(p.id) !== JSON.stringify(p));
        if (changed.length > 0) {
          setCloudSyncStatus('saving');
          Promise.all(changed.map(p => saveUserPrinter(uid, p))).then(results => {
            const failed = results.find(r => !r.ok);
            if (failed) {
              setCloudSyncStatus('offline');
              if (!failed.skipped) {
                triggerToast(`Falha ao salvar impressora na nuvem: ${failed.error || 'Permissão negada.'}`);
              }
            } else {
              setCloudSyncStatus('synced');
            }
          });
        }
      }
      return next;
    });
  }, [currentUser?.id]);

  const handleSetFilaments: React.Dispatch<React.SetStateAction<Filament[]>> = useCallback((value) => {
    setFilaments(prev => {
      const next = typeof value === 'function' ? value(prev) : value;
      const uid = auth.currentUser?.uid;
      if (uid && currentUser?.id === uid) {
        const prevMap = new Map(prev.map(f => [f.id, JSON.stringify(f)]));
        const changed = next.filter(f => prevMap.get(f.id) !== JSON.stringify(f));
        if (changed.length > 0) {
          setCloudSyncStatus('saving');
          Promise.all(changed.map(f => saveUserFilament(uid, f))).then(results => {
            const failed = results.find(r => !r.ok);
            if (failed) {
              setCloudSyncStatus('offline');
              if (!failed.skipped) {
                triggerToast(`Falha ao salvar filamento na nuvem: ${failed.error || 'Permissão negada.'}`);
              }
            } else {
              setCloudSyncStatus('synced');
            }
          });
        }
      }
      return next;
    });
  }, [currentUser?.id]);

  const handleSetCompetitors: React.Dispatch<React.SetStateAction<CompetitorItem[]>> = useCallback((value) => {
    setCompetitors(prev => {
      const next = typeof value === 'function' ? value(prev) : value;
      const uid = auth.currentUser?.uid;
      if (uid && currentUser?.id === uid) {
        const prevMap = new Map(prev.map(c => [c.id, JSON.stringify(c)]));
        const changed = next.filter(c => prevMap.get(c.id) !== JSON.stringify(c));
        if (changed.length > 0) {
          setCloudSyncStatus('saving');
          Promise.all(changed.map(c => saveUserCompetitor(uid, c))).then(results => {
            const failed = results.find(r => !r.ok);
            if (failed) {
              setCloudSyncStatus('offline');
            } else {
              setCloudSyncStatus('synced');
            }
          });
        }
      }
      return next;
    });
  }, [currentUser?.id]);

  const handleSetSavedQuotes: React.Dispatch<React.SetStateAction<SavedQuote[]>> = useCallback((value) => {
    setSavedQuotes(prev => {
      const next = typeof value === 'function' ? value(prev) : value;
      const uid = auth.currentUser?.uid;
      if (uid && currentUser?.id === uid) {
        const prevMap = new Map(prev.map(q => [q.id, JSON.stringify(q)]));
        const changed = next.filter(q => prevMap.get(q.id) !== JSON.stringify(q));
        if (changed.length > 0) {
          setCloudSyncStatus('saving');
          Promise.all(changed.map(q => saveUserQuote(uid, q))).then(results => {
            const failed = results.find(r => !r.ok);
            if (failed) {
              setCloudSyncStatus('offline');
              if (!failed.skipped) {
                triggerToast(`Falha ao salvar orçamento na nuvem: ${failed.error || 'Permissão negada.'}`);
              }
            } else {
              setCloudSyncStatus('synced');
            }
          });
        }
      }
      return next;
    });
  }, [currentUser?.id]);

  // Persist project strictly under authenticated UID; only save to Firestore after genuine user edit
  useEffect(() => {
    if (currentUser?.id && activeCacheUidRef.current === currentUser.id) {
      writeUserScopedCache(currentUser.id, 'project', project);
    }
    if (
      hasHydratedCloudRef.current &&
      isUserEditedProjectRef.current &&
      currentUser?.id &&
      auth.currentUser?.uid === currentUser.id
    ) {
      const timer = setTimeout(async () => {
        setCloudSyncStatus('saving');
        const res = await saveUserProject(currentUser.id, project);
        if (res.ok) {
          setCloudSyncStatus('synced');
          setCloudSyncError(null);
        } else {
          setCloudSyncStatus('offline');
          if (!res.skipped) {
            setCloudSyncError(
              `Falha ao salvar projeto no Firestore (${res.error || 'permissão negada'}). Alterações mantidas no cache local desta conta.`
            );
          }
        }
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [project, currentUser?.id]);

  // UID-scoped LocalStorage mirrors only (never cross-account, no automatic Firestore seeding loops)
  useEffect(() => {
    if (!currentUser?.id || activeCacheUidRef.current !== currentUser.id) return;
    writeUserScopedCache(currentUser.id, 'printers', printers);
  }, [printers, currentUser?.id]);

  useEffect(() => {
    if (!currentUser?.id || activeCacheUidRef.current !== currentUser.id) return;
    writeUserScopedCache(currentUser.id, 'filaments', filaments);
  }, [filaments, currentUser?.id]);

  useEffect(() => {
    if (!currentUser?.id || activeCacheUidRef.current !== currentUser.id) return;
    writeUserScopedCache(currentUser.id, 'competitors', competitors);
  }, [competitors, currentUser?.id]);

  useEffect(() => {
    if (!currentUser?.id || activeCacheUidRef.current !== currentUser.id) return;
    writeUserScopedCache(currentUser.id, 'saved_quotes', savedQuotes);
  }, [savedQuotes, currentUser?.id]);

  // Active printer & filament
  const currentPrinter = useMemo(
    () => printers.find(p => p.id === project.selectedPrinterId) || printers[0],
    [printers, project.selectedPrinterId]
  );

  const currentFilament = useMemo(
    () => filaments.find(f => f.id === project.selectedFilamentId) || filaments[0],
    [filaments, project.selectedFilamentId]
  );

  // Real-time calculation
  const results: CostBreakdownResult = useMemo(
    () => calculateCosts(project, currentPrinter, currentFilament),
    [project, currentPrinter, currentFilament]
  );

  const triggerToast = (msg: string) => {
    // Safely defer toast update to avoid React's "Cannot update a component while rendering a different component"
    setTimeout(() => {
      setToastMessage(msg);
      setTimeout(() => {
        setToastMessage(null);
      }, 3500);
    }, 0);
  };

  // Save current project as a quote
  const handleSaveCurrentQuote = () => {
    if (!hasActivePlan) {
      handleOpenRestrictedFeature('Orçamentos Salvos');
      return;
    }

    const newQuote: SavedQuote = {
      id: `quote-${Date.now()}`,
      title: project.pieceName || 'Peça Sem Título',
      date: new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date()),
      project: { ...project },
      calculatedCostTotal: results.totalUnitCost,
      calculatedFilamentCost: results.filamentCost,
      calculatedEnergyCost: results.energyCost,
      calculatedMachineWearCost: results.machineTotalCost,
      calculatedLaborCost: results.totalLaborCost,
      calculatedExtraCosts: results.extraCostsTotal,
      suggestedPrices: {
        directPix: results.suggestedDirectPixPrice,
        directCard: results.suggestedDirectCardPrice,
        shopee: results.suggestedShopeePrice,
        mercadoLivre: results.suggestedMercadoLivrePrice,
      },
    };

    handleSetSavedQuotes(prev => [newQuote, ...prev]);
    try {
      confetti({
        particleCount: 50,
        spread: 60,
        origin: { y: 0.8 },
      });
    } catch {
      // safe fallback if confetti fails
    }
    triggerToast(`Orçamento "${newQuote.title}" salvo com sucesso!`);
  };

  const handleLoadQuote = (quote: SavedQuote) => {
    handleSetProject({ ...quote.project });
    setActiveTab('calculator');
    triggerToast(`Peça "${quote.title}" carregada no calculador!`);
  };

  const handleOpenClientQuoteWithItem = (quote: SavedQuote) => {
    handleSetProject({ ...quote.project });
    setIsClientQuoteOpen(true);
  };

  // Loading splash while checking Firebase Auth and Firestore data
  if (isCloudLoading) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-slate-100 p-4">
        <div className="flex flex-col items-center max-w-sm text-center space-y-4 animate-in fade-in duration-500">
          <div className="relative">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-indigo-500 via-indigo-600 to-purple-500 flex items-center justify-center shadow-xl shadow-indigo-500/25 border border-white/20">
              <Cloud className="w-7 h-7 text-white animate-pulse" />
            </div>
            <span className="absolute -bottom-1 -right-1 flex h-4 w-4">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-4 w-4 bg-emerald-500"></span>
            </span>
          </div>
          <div>
            <h2 className="text-lg font-bold text-white tracking-tight">ImprimeCusto 3D</h2>
            <p className="text-xs text-indigo-300 font-medium flex items-center justify-center gap-1.5 mt-1">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Sincronizando com Google Firebase Firestore...
            </p>
          </div>
          <p className="text-[11px] text-slate-500">
            Conectando ao banco de dados na nuvem para manter seus dados seguros em qualquer dispositivo.
          </p>
        </div>
      </div>
    );
  }

  // If user is not logged in, show registration/login interface
  if (!currentUser) {
    return (
      <div className="min-h-screen bg-black text-white">
        <AuthView
          users={users}
          onLogin={handleLogin}
          onRegister={handleRegister}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-black text-white flex flex-col font-sans relative overflow-x-hidden selection:bg-indigo-500 selection:text-white">
      {/* Sleek Ambient Lighting Effects on True Black */}
      <div className="fixed inset-0 z-0 bg-[radial-gradient(circle_at_50%_-20%,_#3b82f61a,_transparent)] pointer-events-none" />
      <div className="fixed top-12 left-10 w-96 h-96 bg-indigo-600/5 blur-[140px] rounded-full pointer-events-none -z-0" />
      <div className="fixed bottom-10 right-10 w-[500px] h-[500px] bg-purple-600/5 blur-[150px] rounded-full pointer-events-none -z-0" />
      <div className="fixed top-1/2 -right-20 w-80 h-80 bg-blue-600/5 blur-[130px] rounded-full pointer-events-none -z-0" />

      {/* App Header */}
      <Header
        activeTab={activeTab}
        setActiveTab={handleTabSelect}
        results={results}
        savedCount={savedQuotes.length}
        competitorsCount={competitors.length}
        inventoryCount={inventoryProducts.length}
        lowStockCount={inventoryProducts.filter(p => p.currentStock <= p.minStockAlert).length}
        cloudSyncStatus={cloudSyncStatus}
        onOpenClientQuote={() => {
          if (!hasActivePlan) {
            handleOpenRestrictedFeature('Orçamentos Salvos');
          } else {
            setIsClientQuoteOpen(true);
          }
        }}
        onSaveCurrentQuote={handleSaveCurrentQuote}
        currentUser={currentUser}
        onLogout={handleLogout}
        onOpenSubscription={(featureName?: string) => {
          setRestrictedFeatureNotice(featureName || null);
          setIsPaywallOpen(true);
        }}
        onOpenAdmin={isAdmin ? () => setIsAdminPanelOpen(true) : undefined}
        hasActivePlan={hasActivePlan}
        onOpenRestrictedFeature={handleOpenRestrictedFeature}
      />

      {/* Non-blocking Firestore Sync Failure Banner — visible to any authenticated user */}
      {(firestorePermissionPending || Boolean(cloudSyncError)) && !isDismissedPermissionBanner && (
        <div className="bg-amber-950/70 border-b border-amber-500/30 px-4 py-3 text-amber-200 relative z-20 backdrop-blur-md">
          <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-start md:items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2 py-0.5 rounded bg-amber-500/30 text-amber-300 font-bold tracking-wide uppercase text-[10px]">
                Sincronização Firestore Offline
              </span>
              <span>
                {cloudSyncError ||
                  'Sincronização na nuvem indisponível no momento. A Calculadora segue operacional com cache local isolado para a sua conta.'}
                {isAdmin && firestorePermissionPending && (
                  <>
                    {' '}
                    (Admin: revise <code className="font-mono text-amber-100">firestore.rules</code> antes de publicar no Console do Firebase.)
                  </>
                )}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0 w-full md:w-auto justify-end">
              <button
                type="button"
                onClick={() => setIsDismissedPermissionBanner(true)}
                className="p-1 hover:bg-white/10 rounded text-amber-300/70 hover:text-amber-100 transition ml-1"
                title="Dispensar aviso"
              >
                ✕
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main View Body */}
      <main className="flex-1 max-w-[1560px] w-full mx-auto px-3 sm:px-5 lg:px-6 py-5 sm:py-6 relative z-10 overflow-x-hidden">
        {activeTab === 'calculator' && (
          <CostCalculator
            project={project}
            setProject={handleSetProject}
            printers={printers}
            filaments={filaments}
            results={results}
            onSaveQuote={handleSaveCurrentQuote}
            onGoToCompetitors={() => handleTabSelect('competitors')}
            onGoToMarketplaces={() => handleTabSelect('marketplaces')}
            onGoToSettings={() => handleTabSelect('settings')}
            onOpenMarketAnalysis={() => handleTabSelect('market-analysis')}
            onGoToMercadoLivreOptimizations={() => handleTabSelect('mercadolivre-optimizations')}
            hasActivePlan={hasActivePlan}
            onOpenRestrictedFeature={handleOpenRestrictedFeature}
          />
        )}

        {/* Ferramenta Oficial de Otimização do Mercado Livre na Página Principal */}
        {activeTab === 'mercadolivre-optimizations' && (
          <div className="space-y-6">
            <AdminMercadoLivreIntegrationTab
              safeToast={triggerToast}
              hasActivePlan={hasActivePlan}
              onOpenSubscription={(featureName) => handleOpenRestrictedFeature(featureName || 'Otimizador Mercado Livre')}
            />
          </div>
        )}

        {/* ERP & Dashboard de Estoque de Produtos Vinculados ao Mercado Livre */}
        {activeTab === 'inventory' && (
          <InventoryDashboard
            products={inventoryProducts}
            setProducts={(val) => {
              setInventoryProducts(prev => {
                const next = typeof val === 'function' ? val(prev) : val;
                return deduplicateInventoryList(next);
              });
            }}
            stockMovements={stockMovements}
            setStockMovements={setStockMovements}
            onSaveProductCloud={currentUser?.id ? (prod) => {
              saveUserInventoryProduct(currentUser.id, prod).then(res => {
                if (!res.ok) setCloudSyncStatus('offline');
              });
            } : undefined}
            onSaveMovementCloud={currentUser?.id ? (mov) => {
              saveUserStockMovement(currentUser.id, mov).then(res => {
                if (!res.ok) setCloudSyncStatus('offline');
              });
            } : undefined}
            onDeleteProductCloud={currentUser?.id ? (prodId) => {
              deleteUserInventoryProduct(currentUser.id, prodId).then(res => {
                if (!res.ok) setCloudSyncStatus('offline');
              });
            } : undefined}
            onShowToast={triggerToast}
            hasActivePlan={hasActivePlan}
            onOpenSubscription={(featureName) => handleOpenRestrictedFeature(featureName || 'Dashboard de Estoque & ERP')}
            onGoToMercadoLivreTab={() => handleTabSelect('mercadolivre-optimizations')}
            currentUserEmail={currentUser?.email}
          />
        )}

        {activeTab === 'market-analysis' && (
          <MarketAnalysisView
            project={project}
            setProject={handleSetProject}
            results={results}
            onGoToCalculator={() => setActiveTab('calculator')}
            onShowToast={triggerToast}
          />
        )}

        {activeTab === 'competitors' && (
          hasActivePlan ? (
            <CompetitorAnalysis
              competitors={competitors}
              setCompetitors={handleSetCompetitors}
              project={project}
              results={results}
              onBackToCalculator={() => setActiveTab('calculator')}
              onGoToMarketAnalysis={() => setActiveTab('market-analysis')}
            />
          ) : (
            <LockedFeatureView
              featureName="Análise de Concorrentes"
              description="Monitore e compare preços de anúncios concorrentes no Mercado Livre, Shopee e marketplaces para precificar suas peças 3D com a máxima margem de lucro."
              onOpenSubscription={() => handleOpenRestrictedFeature('Análise de Concorrentes')}
              onBackToCalculator={() => setActiveTab('calculator')}
            />
          )
        )}

        {activeTab === 'marketplaces' && (
          hasActivePlan ? (
            <MarketplaceSimulator
              project={project}
              results={results}
            />
          ) : (
            <LockedFeatureView
              featureName="Marketplaces e Taxas"
              description="Simulação inteligente de taxas de comissão, frete grátis, taxas fixas e margem de lucro líquido para Mercado Livre Clássico/Premium, Shopee e venda direta via Pix."
              onOpenSubscription={() => handleOpenRestrictedFeature('Marketplaces e Taxas')}
              onBackToCalculator={() => setActiveTab('calculator')}
            />
          )
        )}

        {activeTab === 'saved' && (
          hasActivePlan ? (
            <SavedQuotesView
              savedQuotes={savedQuotes}
              setSavedQuotes={handleSetSavedQuotes}
              onLoadQuote={handleLoadQuote}
              onOpenClientQuoteWithItem={handleOpenClientQuoteWithItem}
              onGoToCalculator={() => setActiveTab('calculator')}
            />
          ) : (
            <LockedFeatureView
              featureName="Orçamentos Salvos"
              description="Armazene todo o histórico de cotações da sua oficina 3D, gere links de aprovação para clientes e envie propostas profissionais no WhatsApp."
              onOpenSubscription={() => handleOpenRestrictedFeature('Orçamentos Salvos')}
              onBackToCalculator={() => setActiveTab('calculator')}
            />
          )
        )}

        {activeTab === 'settings' && (
          hasActivePlan ? (
            <SettingsView
              printers={printers}
              setPrinters={handleSetPrinters}
              filaments={filaments}
              setFilaments={handleSetFilaments}
              currentUser={currentUser}
              onOpenSubscription={() => {
                setRestrictedFeatureNotice(null);
                setIsPaywallOpen(true);
              }}
              onExpireTrial={handleExpireTrial}
              onExtendTrial={handleExtendTrial}
              onOpenAdmin={isAdmin ? () => setIsAdminPanelOpen(true) : undefined}
              onGoToProfile={() => setActiveTab('profile')}
              onGoToIntegrations={isAdmin ? () => setActiveTab('integrations') : undefined}
            />
          ) : (
            <LockedFeatureView
              featureName="Configuração de Impressoras e Filamentos"
              description="Cadastre seu parque de impressoras 3D com potências em Watts, custos de depreciação e sua cartela de filamentos (PLA, ABS, PETG, TPU)."
              onOpenSubscription={() => handleOpenRestrictedFeature('Configuração de Impressoras e Filamentos')}
              onBackToCalculator={() => setActiveTab('calculator')}
            />
          )
        )}

        {activeTab === 'profile' && currentUser && (
          <UserProfileView
            currentUser={currentUser}
            onUpdateUser={handleUpdateCurrentUser}
            onChangePassword={handleChangeUserPassword}
            onOpenSubscription={() => {
              setRestrictedFeatureNotice(null);
              setIsPaywallOpen(true);
            }}
            onOpenAdmin={isAdmin ? () => setIsAdminPanelOpen(true) : undefined}
            onTriggerToast={triggerToast}
          />
        )}

        {activeTab === 'integrations' && (
          isAdmin ? (
            <IntegrationsView
              currentUser={currentUser}
              onTriggerToast={triggerToast}
              onOpenSubscription={() => {
                setRestrictedFeatureNotice(null);
                setIsPaywallOpen(true);
              }}
              hasActivePlan={hasActivePlan}
            />
          ) : (
            <LockedFeatureView
              featureName="Acesso Restrito ao Administrador Master"
              description="O módulo de Integrações e chaves de API é de uso exclusivo do Administrador Master."
              onOpenSubscription={() => setActiveTab('calculator')}
              onBackToCalculator={() => setActiveTab('calculator')}
            />
          )
        )}
      </main>

      {/* Floating Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900/90 backdrop-blur-2xl text-white px-4 py-3 rounded-2xl shadow-2xl border border-white/15 flex items-center gap-3 text-xs font-semibold animate-in fade-in slide-in-from-bottom-5">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Subscription Paywall Modal (when voluntarily opened or clicking restricted features) */}
      {isPaywallOpen && (
        <PaywallView
          currentUser={currentUser}
          onActivateSubscription={handleActivateSubscription}
          onExtendTrial={handleExtendTrial}
          onLogout={handleLogout}
          onClose={() => {
            setIsPaywallOpen(false);
            setRestrictedFeatureNotice(null);
          }}
          canDismiss={true}
          mpConfig={mpConfig}
          onRecordTransaction={handleRecordTransaction}
          restrictedFeatureNotice={restrictedFeatureNotice}
        />
      )}

      {/* Admin Panel Modal */}
      {isAdminPanelOpen && isAdmin && (
        <AdminPanelModal
          isOpen={isAdminPanelOpen}
          onClose={() => {
            setIsAdminPanelOpen(false);
            setActiveTab('calculator');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          currentUser={currentUser}
          users={users}
          setUsers={setUsers}
          transactions={transactions}
          setTransactions={setTransactions}
          mpConfig={mpConfig}
          setMpConfig={setMpConfig}
          onSaveMpConfig={handleSaveMpConfig}
          onSaveTransaction={handleSaveAdminTransaction}
          cloudSyncStatus={cloudSyncStatus}
          onTriggerToast={triggerToast}
        />
      )}

      {/* Client Quote Modal */}
      <ClientQuoteModal
        isOpen={isClientQuoteOpen}
        onClose={() => setIsClientQuoteOpen(false)}
        project={project}
        results={results}
        selectedFilament={currentFilament}
      />

      {/* Footer */}
      <footer className="relative z-10 border-t border-white/10 bg-slate-950/60 backdrop-blur-2xl py-6 text-center text-xs text-slate-400">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <p>
            <strong className="text-slate-200">ImprimeCusto 3D</strong> — Plataforma para precificação de impressão 3D e análise de concorrência.
          </p>
          <p className="text-slate-500">
            Adaptado para o mercado brasileiro (Mercado Livre, Shopee, Venda Direta Pix).
          </p>
        </div>
      </footer>
    </div>
  );
}
