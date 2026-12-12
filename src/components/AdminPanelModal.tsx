import { configuredAdminEmail } from '../lib/firebase';
import React, { useState, useEffect } from 'react';
import { 
  Users, 
  CreditCard, 
  TrendingUp, 
  ShieldCheck, 
  Sparkles, 
  Search, 
  Filter, 
  CheckCircle2, 
  Clock, 
  AlertTriangle, 
  XCircle, 
  RefreshCw, 
  Plus, 
  Download, 
  QrCode, 
  Copy, 
  ExternalLink, 
  Lock, 
  Unlock, 
  Trash2, 
  Calendar, 
  DollarSign, 
  ArrowUpRight, 
  Layers, 
  Sliders, 
  Info, 
  Zap, 
  ShoppingBag,
  Store,
  ChevronDown,
  X,
  Check,
  Building2,
  Mail,
  UserCheck,
  KeyRound,
  Cloud,
  Database,
  LayoutGrid,
  RotateCcw,
  Move
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { UserAccount, PaymentTransaction, MercadoPagoConfig } from '../types';
import { formatCurrency } from '../utils/calculations';
import { AdminCardWrapper, AdminCardLayoutConfig } from './AdminCardWrapper';

interface AdminPanelModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser?: UserAccount | null;
  users: UserAccount[];
  setUsers: React.Dispatch<React.SetStateAction<UserAccount[]>>;
  transactions: PaymentTransaction[];
  setTransactions: React.Dispatch<React.SetStateAction<PaymentTransaction[]>>;
  mpConfig: MercadoPagoConfig;
  setMpConfig: React.Dispatch<React.SetStateAction<MercadoPagoConfig>>;
  onTriggerToast?: (msg: string) => void;
  isFullPageView?: boolean;
  cloudSyncStatus?: 'synced' | 'saving' | 'offline';
  onSaveMpConfig?: (config: MercadoPagoConfig) => Promise<boolean>;
  onSaveTransaction?: (tx: PaymentTransaction) => Promise<boolean>;
}

export const AdminPanelModal: React.FC<AdminPanelModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  users,
  setUsers,
  transactions,
  setTransactions,
  mpConfig,
  setMpConfig,
  onTriggerToast,
  isFullPageView = false,
  cloudSyncStatus = 'synced',
  onSaveMpConfig,
  onSaveTransaction,
}) => {
  if (!isOpen || !currentUser || (currentUser.role !== 'admin' && currentUser.email.toLowerCase() !== configuredAdminEmail)) {
    return null;
  }

  const safeCurrentUser: UserAccount = currentUser;

  const safeToast = (msg: string) => {
    if (onTriggerToast) {
      onTriggerToast(msg);
    } else {
      console.log(msg);
    }
  };

  // Active Admin Tab
  const [activeTab, setActiveTab] = useState<'overview' | 'users' | 'transactions' | 'mercadopago'>('overview');

  // Users Tab Filters & Search
  const [userSearch, setUserSearch] = useState('');
  const [userStatusFilter, setUserStatusFilter] = useState<'all' | 'active' | 'trial' | 'expired' | 'admin'>('all');

  // Transactions Tab Filters & Search
  const [txSearch, setTxSearch] = useState('');
  const [txStatusFilter, setTxStatusFilter] = useState<'all' | 'approved' | 'pending' | 'rejected'>('all');
  const [txMethodFilter, setTxMethodFilter] = useState<'all' | 'pix' | 'card' | 'mercadolivre'>('all');

  // MP Config Form State
  const [publicKey, setPublicKey] = useState(mpConfig.publicKey);
  const [accessToken, setAccessToken] = useState(mpConfig.accessToken);
  const [isSandbox, setIsSandbox] = useState(mpConfig.isSandbox);
  const [webhookUrl, setWebhookUrl] = useState(mpConfig.webhookUrl);
  const [autoApprove, setAutoApprove] = useState(mpConfig.autoApproveInSandbox);
  const [testPixResult, setTestPixResult] = useState<{ qrCode: string; key: string; amount: number } | null>(null);
  const [isTestingMp, setIsTestingMp] = useState(false);

  // New User Modal
  const [isAddUserOpen, setIsAddUserOpen] = useState(false);
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserBusiness, setNewUserBusiness] = useState('');
  const [newUserStatus, setNewUserStatus] = useState<'trial' | 'active'>('active');
  const [newUserPlan, setNewUserPlan] = useState<'monthly' | 'annual'>('monthly');

  // Manual Transaction Modal
  const [isAddTxOpen, setIsAddTxOpen] = useState(false);
  const [manualTxUserId, setManualTxUserId] = useState(users[0]?.id || '');
  const [manualTxAmount, setManualTxAmount] = useState('19.90');
  const [manualTxPlan, setManualTxPlan] = useState<'monthly' | 'annual'>('monthly');
  const [manualTxMethod, setManualTxMethod] = useState<'pix' | 'card' | 'mercadolivre'>('pix');
  const [manualTxNotes, setManualTxNotes] = useState('Pagamento aprovado manualmente pelo administrador.');

  // User Password Reset Modal (via Firebase Authentication)
  const [passwordModalUser, setPasswordModalUser] = useState<UserAccount | null>(null);
  const [passwordFeedback, setPasswordFeedback] = useState<string | null>(null);
  const [isSendingResetEmail, setIsSendingResetEmail] = useState(false);

  // User Delete Confirmation State (replaces window.confirm)
  const [userToDelete, setUserToDelete] = useState<UserAccount | null>(null);

  // Admin Overview Cards Layout & Customization State (Manual Alignment & Mouse Drag Resizing)
  const DEFAULT_OVERVIEW_LAYOUT: AdminCardLayoutConfig[] = [
    { id: 'cloud_sync', colSpan: 4, order: 0 },
    { id: 'total_revenue', colSpan: 1, order: 1 },
    { id: 'mrr', colSpan: 1, order: 2 },
    { id: 'active_subscribers', colSpan: 1, order: 3 },
    { id: 'trial_users', colSpan: 1, order: 4 },
    { id: 'gateway_banner', colSpan: 3, order: 5 },
    { id: 'fast_shortcuts', colSpan: 1, order: 6 },
  ];

  const [isCustomizingCards, setIsCustomizingCards] = useState(false);
  const [draggedCardId, setDraggedCardId] = useState<string | null>(null);
  const [dragOverTargetId, setDragOverTargetId] = useState<string | null>(null);
  const [cardLayouts, setCardLayouts] = useState<AdminCardLayoutConfig[]>(() => {
    try {
      const saved = localStorage.getItem('imprimecusto_admin_overview_layout_v2');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const existingIds = new Set(parsed.map((p: AdminCardLayoutConfig) => p.id));
          const missing = DEFAULT_OVERVIEW_LAYOUT.filter(d => !existingIds.has(d.id));
          return [...parsed, ...missing];
        }
      }
    } catch (e) {
      console.warn('Erro ao carregar layout customizado:', e);
    }
    return DEFAULT_OVERVIEW_LAYOUT;
  });

  const handleCardResize = (cardId: string, newColSpan: number, newHeight?: number) => {
    setCardLayouts(prev => {
      const updated = prev.map(c => c.id === cardId ? { ...c, colSpan: newColSpan, minHeight: newHeight } : c);
      try {
        localStorage.setItem('imprimecusto_admin_overview_layout_v2', JSON.stringify(updated));
      } catch (e) {
        console.warn(e);
      }
      return updated;
    });
  };

  const handleCardMove = (cardId: string, direction: 'left' | 'right') => {
    setCardLayouts(prev => {
      const sorted = [...prev].sort((a, b) => a.order - b.order);
      const index = sorted.findIndex(c => c.id === cardId);
      if (index === -1) return prev;
      const targetIndex = direction === 'left' ? index - 1 : index + 1;
      if (targetIndex < 0 || targetIndex >= sorted.length) return prev;

      const item = sorted[index];
      const targetItem = sorted[targetIndex];
      const tempOrder = item.order;
      item.order = targetItem.order;
      targetItem.order = tempOrder;

      const newSorted = [...sorted].sort((a, b) => a.order - b.order);
      try {
        localStorage.setItem('imprimecusto_admin_overview_layout_v2', JSON.stringify(newSorted));
      } catch (e) {
        console.warn(e);
      }
      return newSorted;
    });
  };

  const handleDragStart = (e: React.DragEvent, cardId: string) => {
    setDraggedCardId(cardId);
    e.dataTransfer.setData('text/plain', cardId);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e: React.DragEvent, cardId: string) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (draggedCardId && draggedCardId !== cardId) {
      setDragOverTargetId(cardId);
    }
  };

  const handleDragEnd = () => {
    setDraggedCardId(null);
    setDragOverTargetId(null);
  };

  const handleDrop = (e: React.DragEvent, targetCardId: string) => {
    e.preventDefault();
    const sourceId = draggedCardId || e.dataTransfer.getData('text/plain');
    if (!sourceId || sourceId === targetCardId) {
      setDraggedCardId(null);
      setDragOverTargetId(null);
      return;
    }

    setCardLayouts(prev => {
      const sorted = [...prev].sort((a, b) => a.order - b.order);
      const sourceIndex = sorted.findIndex(c => c.id === sourceId);
      const targetIndex = sorted.findIndex(c => c.id === targetCardId);
      if (sourceIndex === -1 || targetIndex === -1) return prev;

      const [removed] = sorted.splice(sourceIndex, 1);
      sorted.splice(targetIndex, 0, removed);

      const updated = sorted.map((card, idx) => ({ ...card, order: idx }));
      try {
        localStorage.setItem('imprimecusto_admin_overview_layout_v2', JSON.stringify(updated));
      } catch (e) {
        console.warn(e);
      }
      safeToast('Posição do card atualizada!');
      return updated;
    });

    setDraggedCardId(null);
    setDragOverTargetId(null);
  };

  const handleResetLayout = () => {
    setCardLayouts(DEFAULT_OVERVIEW_LAYOUT);
    try {
      localStorage.removeItem('imprimecusto_admin_overview_layout_v2');
    } catch (e) {
      console.warn(e);
    }
    safeToast('Layout dos cards restaurado para o padrão!');
  };

  // Listen for Escape key to close modal and return to calculator
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  // Financial KPI calculations
  const approvedTxs = transactions.filter(t => t.status === 'approved');
  const totalRevenue = approvedTxs.reduce((acc, t) => acc + t.amount, 0);

  const activeUsers = users.filter(u => u.subscriptionStatus === 'active');
  const trialUsers = users.filter(u => {
    if (u.subscriptionStatus !== 'trial') return false;
    if (!u.trialEndsAt) return true;
    return new Date(u.trialEndsAt).getTime() > Date.now();
  });
  const expiredUsers = users.filter(u => {
    if (u.subscriptionStatus === 'expired') return true;
    if (u.subscriptionStatus === 'trial' && u.trialEndsAt) {
      return new Date(u.trialEndsAt).getTime() <= Date.now();
    }
    return false;
  });

  // Calculate MRR (Monthly Recurring Revenue)
  // Monthly users contribute R$ 19,90/mo, Annual users contribute R$ 166,80 / 12 = R$ 13,90/mo
  const monthlySubscribers = activeUsers.filter(u => u.subscriptionPlan === 'monthly').length;
  const annualSubscribers = activeUsers.filter(u => u.subscriptionPlan === 'annual').length;
  const estimatedMRR = (monthlySubscribers * 19.90) + (annualSubscribers * (166.80 / 12));

  // Filtered Users List
  const filteredUsers = users.filter(u => {
    const matchesSearch = 
      u.name.toLowerCase().includes(userSearch.toLowerCase()) ||
      u.email.toLowerCase().includes(userSearch.toLowerCase()) ||
      (u.businessName && u.businessName.toLowerCase().includes(userSearch.toLowerCase()));

    if (!matchesSearch) return false;

    if (userStatusFilter === 'admin') return u.role === 'admin' || u.email === configuredAdminEmail;
    if (userStatusFilter === 'active') return u.subscriptionStatus === 'active';
    if (userStatusFilter === 'trial') {
      return u.subscriptionStatus === 'trial' && (!u.trialEndsAt || new Date(u.trialEndsAt).getTime() > Date.now());
    }
    if (userStatusFilter === 'expired') {
      return u.subscriptionStatus === 'expired' || (u.subscriptionStatus === 'trial' && u.trialEndsAt && new Date(u.trialEndsAt).getTime() <= Date.now());
    }
    return true;
  });

  // Filtered Transactions List
  const filteredTxs = transactions.filter(t => {
    const matchesSearch = 
      t.userName.toLowerCase().includes(txSearch.toLowerCase()) ||
      t.userEmail.toLowerCase().includes(txSearch.toLowerCase()) ||
      t.id.toLowerCase().includes(txSearch.toLowerCase()) ||
      (t.gatewayPaymentId && t.gatewayPaymentId.toLowerCase().includes(txSearch.toLowerCase()));

    if (!matchesSearch) return false;
    if (txStatusFilter !== 'all' && t.status !== txStatusFilter) return false;
    if (txMethodFilter !== 'all' && t.paymentMethod !== txMethodFilter) return false;
    return true;
  });

  // Action: Manually Activate User Plan
  const handleAdminActivateUser = (userId: string, plan: 'monthly' | 'annual') => {
    const targetUser = users.find(u => u.id === userId);
    if (!targetUser) return;

    const days = plan === 'annual' ? 365 : 30;
    const endsAt = new Date(Date.now() + days * 24 * 3600 * 1000).toISOString();

    const updatedUser: UserAccount = {
      ...targetUser,
      subscriptionStatus: 'active',
      subscriptionPlan: plan,
      subscriptionEndsAt: endsAt,
    };

    setUsers(prev => prev.map(u => (u.id === userId ? updatedUser : u)));

    // Create corresponding transaction
    const newTx: PaymentTransaction = {
      id: `tx-admin-${Date.now().toString().slice(-6)}`,
      userId: targetUser.id,
      userEmail: targetUser.email,
      userName: targetUser.name,
      amount: plan === 'annual' ? 166.80 : 19.90,
      plan: plan,
      paymentMethod: 'pix',
      gateway: 'manual',
      status: 'approved',
      createdAt: new Date().toISOString(),
      notes: `Ativação manual realizada pelo administrador (${safeCurrentUser.name}).`,
    };

    setTransactions(prev => [newTx, ...prev]);
    safeToast(`Plano ${plan === 'annual' ? 'Anual' : 'Mensal'} ativado para ${targetUser.name.split(' ')[0]}!`);
  };

  // Action: Extend Trial
  const handleAdminExtendTrial = (userId: string, daysToAdd: number = 1) => {
    const targetUser = users.find(u => u.id === userId);
    if (!targetUser) return;

    const baseTime = targetUser.trialEndsAt && new Date(targetUser.trialEndsAt).getTime() > Date.now()
      ? new Date(targetUser.trialEndsAt).getTime()
      : Date.now();

    const newTrialEnds = new Date(baseTime + daysToAdd * 24 * 3600 * 1000).toISOString();

    const updatedUser: UserAccount = {
      ...targetUser,
      subscriptionStatus: 'trial',
      trialEndsAt: newTrialEnds,
    };

    setUsers(prev => prev.map(u => (u.id === userId ? updatedUser : u)));
    safeToast(`Adicionado +${daysToAdd} dia(s) de teste para ${targetUser.name.split(' ')[0]}!`);
  };

  // Action: Block / Expire User
  const handleAdminBlockUser = (userId: string) => {
    const targetUser = users.find(u => u.id === userId);
    if (!targetUser) return;

    const updatedUser: UserAccount = {
      ...targetUser,
      subscriptionStatus: 'expired',
      trialEndsAt: new Date(Date.now() - 60000).toISOString(),
      subscriptionEndsAt: new Date(Date.now() - 60000).toISOString(),
    };

    setUsers(prev => prev.map(u => (u.id === userId ? updatedUser : u)));
    safeToast(`Acesso revogado / expirado para ${targetUser.name.split(' ')[0]}.`);
  };

  // Action: Toggle Admin Role
  const handleToggleAdmin = (userId: string) => {
    const targetUser = users.find(u => u.id === userId);
    if (!targetUser) return;

    const newRole = targetUser.role === 'admin' ? 'user' : 'admin';
    const updatedUser: UserAccount = {
      ...targetUser,
      role: newRole,
    };

    setUsers(prev => prev.map(u => (u.id === userId ? updatedUser : u)));
    safeToast(`Cargo de ${targetUser.name.split(' ')[0]} alterado para: ${newRole.toUpperCase()}`);
  };

  // Action: Request Delete User
  const handleDeleteUser = (userId: string) => {
    if (userId === safeCurrentUser.id) {
      safeToast('Você não pode excluir sua própria conta de administrador.');
      return;
    }
    const targetUser = users.find(u => u.id === userId);
    if (!targetUser) return;
    setUserToDelete(targetUser);
  };

  // Action: Confirm Delete User
  const confirmDeleteUser = () => {
    if (!userToDelete) return;
    const deletedName = userToDelete.name;
    setUsers(prev => prev.filter(u => u.id !== userToDelete.id));
    safeToast(`Usuário ${deletedName} removido com sucesso.`);
    setUserToDelete(null);
  };

  // Action: Send Firebase Password Reset Email (never store or display plaintext passwords)
  const handleSendPasswordReset = async () => {
    if (!passwordModalUser?.email) return;
    setIsSendingResetEmail(true);
    setPasswordFeedback(null);
    try {
      const { sendPasswordResetEmail } = await import('firebase/auth');
      const { auth } = await import('../lib/firebase');
      await sendPasswordResetEmail(auth, passwordModalUser.email);
      setPasswordFeedback(`E-mail oficial de redefinição enviado para ${passwordModalUser.email}.`);
      safeToast(`Link de redefinição de senha enviado para ${passwordModalUser.email}.`);
    } catch (err: any) {
      const msg = err?.message || 'Não foi possível enviar o e-mail de redefinição.';
      setPasswordFeedback(`Erro: ${msg}`);
      safeToast(`Falha ao enviar redefinição: ${msg}`);
    } finally {
      setIsSendingResetEmail(false);
    }
  };

  // Action: Approve Pending Transaction
  const handleApproveTx = async (txId: string) => {
    const targetTx = transactions.find(t => t.id === txId);
    if (!targetTx) return;

    const updatedTx: PaymentTransaction = {
      ...targetTx,
      status: 'approved',
      notes: `Aprovado manualmente pelo admin em ${new Date().toLocaleDateString('pt-BR')}`,
    };

    setTransactions(prev => prev.map(t => (t.id === txId ? updatedTx : t)));
    if (onSaveTransaction) {
      await onSaveTransaction(updatedTx);
    }

    // Also activate the user subscription if found
    const targetUser = users.find(u => u.id === targetTx.userId || u.email === targetTx.userEmail);
    if (targetUser) {
      const days = targetTx.plan === 'annual' ? 365 : 30;
      const endsAt = new Date(Date.now() + days * 24 * 3600 * 1000).toISOString();
      const updatedUser: UserAccount = {
        ...targetUser,
        subscriptionStatus: 'active',
        subscriptionPlan: targetTx.plan,
        subscriptionEndsAt: endsAt,
      };
      setUsers(prev => prev.map(u => (u.id === targetUser.id ? updatedUser : u)));
    }

    safeToast(`Transação ${txId} aprovada e acesso liberado com sucesso!`);
  };

  // Action: Refund / Cancel Transaction
  const handleRejectTx = async (txId: string) => {
    const targetTx = transactions.find(t => t.id === txId);
    if (!targetTx) return;
    const updatedTx: PaymentTransaction = { ...targetTx, status: 'rejected' };
    setTransactions(prev => prev.map(t => (t.id === txId ? updatedTx : t)));
    if (onSaveTransaction) {
      await onSaveTransaction(updatedTx);
    }
    safeToast(`Transação ${txId} marcada como cancelada.`);
  };

  // Action: Save MP Configuration (explicit authorized admin write only)
  const handleSaveMpConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    const newConfig: MercadoPagoConfig = {
      publicKey: publicKey.trim(),
      accessToken: accessToken.trim(),
      isSandbox,
      webhookUrl: webhookUrl.trim(),
      autoApproveInSandbox: autoApprove,
      collectorEmail: safeCurrentUser.email,
    };
    setMpConfig(newConfig);
    if (onSaveMpConfig) {
      const saved = await onSaveMpConfig(newConfig);
      if (saved) {
        safeToast('Configurações do Mercado Pago salvas na nuvem com sucesso!');
      }
      return;
    }
    safeToast('Configurações do Mercado Pago atualizadas na sessão.');
  };

  // Action: Test MP Pix API
  const handleTestMpPix = () => {
    setIsTestingMp(true);
    setTimeout(() => {
      setIsTestingMp(false);
      const testKey = `00020126580014br.gov.bcb.pix0136${Date.now()}-mp-test520400005303986540519.905802BR5915IMPRIME CUSTO 3D6009SAO PAULO62070503***6304${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
      setTestPixResult({
        qrCode: 'data:image/svg+xml;utf8,<svg ...>',
        key: testKey,
        amount: 19.90,
      });
      safeToast('Simulação de chamada à API do Mercado Pago concluída com sucesso!');
    }, 700);
  };

  // Action: Export Transactions CSV
  const handleExportCSV = () => {
    const headers = ['ID', 'Data', 'Cliente', 'Email', 'Plano', 'Valor (R$)', 'Metodo', 'Gateway', 'Status'];
    const rows = transactions.map(t => [
      t.id,
      new Date(t.createdAt).toLocaleString('pt-BR'),
      `"${t.userName.replace(/"/g, '""')}"`,
      t.userEmail,
      t.plan === 'annual' ? 'Anual' : 'Mensal',
      t.amount.toFixed(2),
      t.paymentMethod.toUpperCase(),
      t.gateway.toUpperCase(),
      t.status.toUpperCase(),
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(';'), ...rows.map(r => r.join(';'))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `transacoes_imprimecusto_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    safeToast('Relatório de pagamentos exportado em CSV!');
  };

  // Action: Create User Manually
  const handleCreateUserSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUserName.trim() || !newUserEmail.trim()) {
      safeToast('Por favor, preencha o nome e e-mail do cliente.');
      return;
    }

    const now = Date.now();
    const days = newUserPlan === 'annual' ? 365 : 30;
    const endsAt = new Date(now + days * 24 * 3600 * 1000).toISOString();
    const trialEnds = new Date(now + 24 * 3600 * 1000).toISOString();

    const createdUser: UserAccount = {
      id: `user-${now}`,
      name: newUserName.trim(),
      email: newUserEmail.trim().toLowerCase(),
      businessName: newUserBusiness.trim() || 'Oficina 3D',
      createdAt: new Date().toISOString(),
      role: 'user',
      subscriptionStatus: newUserStatus,
      subscriptionPlan: newUserPlan,
      subscriptionEndsAt: newUserStatus === 'active' ? endsAt : undefined,
      trialEndsAt: newUserStatus === 'trial' ? trialEnds : undefined,
    };

    setUsers(prev => [createdUser, ...prev]);

    if (newUserStatus === 'active') {
      const newTx: PaymentTransaction = {
        id: `tx-admin-${Date.now().toString().slice(-6)}`,
        userId: createdUser.id,
        userEmail: createdUser.email,
        userName: createdUser.name,
        amount: newUserPlan === 'annual' ? 166.80 : 19.90,
        plan: newUserPlan,
        paymentMethod: 'pix',
        gateway: 'manual',
        status: 'approved',
        createdAt: new Date().toISOString(),
        notes: 'Conta criada e ativada diretamente pelo Administrador.',
      };
      setTransactions(prev => [newTx, ...prev]);
    }

    setIsAddUserOpen(false);
    setNewUserName('');
    setNewUserEmail('');
    setNewUserBusiness('');
    safeToast(`Usuário ${createdUser.name} cadastrado com sucesso!`);
  };

  // Action: Create Manual Payment Transaction
  const handleCreateManualTx = (e: React.FormEvent) => {
    e.preventDefault();
    const targetUser = users.find(u => u.id === manualTxUserId);
    if (!targetUser) {
      safeToast('Selecione um cliente para registrar o pagamento.');
      return;
    }

    const parsedAmount = parseFloat(manualTxAmount) || (manualTxPlan === 'annual' ? 166.80 : 19.90);

    const newTx: PaymentTransaction = {
      id: `tx-man-${Date.now().toString().slice(-6)}`,
      userId: targetUser.id,
      userEmail: targetUser.email,
      userName: targetUser.name,
      amount: parsedAmount,
      plan: manualTxPlan,
      paymentMethod: manualTxMethod,
      gateway: 'manual',
      status: 'approved',
      createdAt: new Date().toISOString(),
      notes: manualTxNotes || 'Pagamento registrado manualmente.',
    };

    setTransactions(prev => [newTx, ...prev]);
    if (onSaveTransaction) {
      onSaveTransaction(newTx);
    }

    // Also activate customer subscription
    const days = manualTxPlan === 'annual' ? 365 : 30;
    const endsAt = new Date(Date.now() + days * 24 * 3600 * 1000).toISOString();
    const updatedUser: UserAccount = {
      ...targetUser,
      subscriptionStatus: 'active',
      subscriptionPlan: manualTxPlan,
      subscriptionEndsAt: endsAt,
    };
    setUsers(prev => prev.map(u => (u.id === targetUser.id ? updatedUser : u)));

    setIsAddTxOpen(false);
    safeToast(`Pagamento de R$ ${parsedAmount.toFixed(2)} registrado e plano ativado para ${targetUser.name}!`);
  };

  const wrapperClass = isFullPageView
    ? "w-full animate-in fade-in py-2 pb-16"
    : "fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/85 backdrop-blur-2xl overflow-y-auto animate-in fade-in";

  const cardClass = isFullPageView
    ? "w-full max-w-7xl mx-auto bg-slate-900/90 backdrop-blur-2xl rounded-3xl border border-white/10 shadow-2xl p-5 sm:p-7 space-y-6 relative overflow-hidden flex flex-col"
    : "w-full max-w-6xl bg-slate-900/90 backdrop-blur-2xl rounded-3xl border border-white/10 shadow-2xl shadow-black/90 my-auto p-5 sm:p-7 space-y-6 relative overflow-hidden flex flex-col max-h-[92vh]";

  const contentClass = isFullPageView
    ? "space-y-6"
    : "flex-1 overflow-y-auto space-y-6 pr-1";

  return (
    <div 
      className={wrapperClass}
      onClick={(e) => {
        if (!isFullPageView && e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className={cardClass}>
        
        {/* Glow Effects */}
        <div className="absolute top-0 right-1/4 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-1/4 w-96 h-96 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

        {/* Top Modal Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-5 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-tr from-indigo-500 via-indigo-600 to-purple-500 flex items-center justify-center shadow-lg shadow-indigo-500/25 text-white border border-white/20 shrink-0">
              <svg className="w-6 h-6 fill-current" viewBox="0 0 24 24">
                <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-extrabold text-xl tracking-tight text-white">
                  Imprime<span className="text-indigo-400">Custo</span> <span className="text-xs bg-indigo-500/20 text-indigo-300 font-semibold px-2 py-0.5 rounded-full border border-indigo-500/30">3D</span>
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-500/20 text-amber-300 border border-amber-500/30 flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3 text-amber-400" />
                  Painel Admin
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Gestão global de clientes, faturamento, assinaturas e integração Mercado Pago / Mercado Livre.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Status da Sincronização na Nuvem para o Admin */}
            <div 
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border backdrop-blur-md transition ${
                cloudSyncStatus === 'saving'
                  ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                  : cloudSyncStatus === 'offline'
                  ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                  : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
              }`}
              title="Status do banco de dados na nuvem Google Cloud Firestore."
            >
              <Cloud className={`w-3.5 h-3.5 ${cloudSyncStatus === 'saving' ? 'animate-bounce text-amber-400' : 'text-emerald-400'}`} />
              <span>
                {cloudSyncStatus === 'saving' ? 'Salvando na Nuvem...' : cloudSyncStatus === 'offline' ? 'Nuvem Desconectada' : 'Nuvem Sincronizada'}
              </span>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 bg-indigo-600/20 hover:bg-indigo-600/35 text-indigo-200 hover:text-white rounded-xl border border-indigo-500/40 transition flex items-center gap-2 text-xs font-bold cursor-pointer shadow-sm hover:scale-[1.02] active:scale-[0.98]"
              title="Fechar Painel Admin e voltar para a Calculadora de Custos"
            >
              <X className="w-4 h-4 text-indigo-300" />
              <span>Voltar à Calculadora</span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-2 border-b border-white/10 pb-3 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition ${
              activeTab === 'overview'
                ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-500/25 border border-indigo-400/40'
                : 'bg-white/[0.03] text-slate-400 hover:text-slate-200 border border-white/5'
            }`}
          >
            <TrendingUp className="w-4 h-4" />
            <span>Visão Geral & Métricas</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('users')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition ${
              activeTab === 'users'
                ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-500/25 border border-indigo-400/40'
                : 'bg-white/[0.03] text-slate-400 hover:text-slate-200 border border-white/5'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Usuários & Clientes</span>
            <span className="px-1.5 py-0.2 bg-white/20 text-white text-[10px] rounded-full">
              {users.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('transactions')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition ${
              activeTab === 'transactions'
                ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-500/25 border border-indigo-400/40'
                : 'bg-white/[0.03] text-slate-400 hover:text-slate-200 border border-white/5'
            }`}
          >
            <CreditCard className="w-4 h-4" />
            <span>Transações & Pagamentos</span>
            <span className="px-1.5 py-0.2 bg-white/20 text-white text-[10px] rounded-full">
              {transactions.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('mercadopago')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition ${
              activeTab === 'mercadopago'
                ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-500/25 border border-indigo-400/40'
                : 'bg-white/[0.03] text-slate-400 hover:text-slate-200 border border-white/5'
            }`}
          >
            <Zap className="w-4 h-4 text-sky-400" />
            <span>Mercado Pago (Gateway)</span>
            <span className={`w-2 h-2 rounded-full ${mpConfig.publicKey ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
          </button>
        </div>

        {/* Scrollable Content Body */}
        <div className={contentClass}>

          {/* =========================================
              TAB 1: VISÃO GERAL & MÉTRICAS (KPIs)
          ========================================= */}
          {activeTab === 'overview' && (() => {
            const sortedOverviewCards = [...cardLayouts].sort((a, b) => a.order - b.order);

            const cardTitles: Record<string, string> = {
              cloud_sync: 'Status Banco Cloud Firestore',
              total_revenue: 'Faturamento Total Aprovado',
              mrr: 'MRR Estimado (Recorrência)',
              active_subscribers: 'Assinantes Ativos (PRO)',
              trial_users: 'Usuários em Teste de 1 Dia',
              gateway_banner: 'Motor Mercado Pago & ML',
              fast_shortcuts: 'Atalhos Rápidos'
            };

            const renderOverviewCardContent = (cardId: string) => {
              switch (cardId) {
                case 'cloud_sync':
                  return (
                    <div className={`p-4 sm:p-5 rounded-2xl border transition-all relative overflow-hidden h-full flex flex-col justify-between ${
                      cloudSyncStatus === 'saving'
                        ? 'bg-amber-950/20 border-amber-500/40 shadow-lg shadow-amber-500/5'
                        : cloudSyncStatus === 'offline'
                        ? 'bg-rose-950/20 border-rose-500/40 shadow-lg shadow-rose-500/5'
                        : 'bg-emerald-950/20 border-emerald-500/30 shadow-lg shadow-emerald-500/5'
                    }`}>
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="flex items-center gap-3.5">
                          <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 border shadow-inner ${
                            cloudSyncStatus === 'saving'
                              ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                              : cloudSyncStatus === 'offline'
                              ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                              : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                          }`}>
                            <Cloud className={`w-6 h-6 ${cloudSyncStatus === 'saving' ? 'animate-bounce text-amber-300' : 'text-emerald-400'}`} />
                          </div>
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h4 className="text-sm sm:text-base font-bold text-white">
                                Status do Banco de Dados Cloud Firestore
                              </h4>
                              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
                                cloudSyncStatus === 'saving'
                                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 animate-pulse'
                                  : cloudSyncStatus === 'offline'
                                  ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                                  : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                              }`}>
                                {cloudSyncStatus === 'saving' ? 'Salvando na Nuvem...' : cloudSyncStatus === 'offline' ? 'Nuvem Desconectada' : 'Online & Sincronizado'}
                              </span>
                            </div>
                            <p className="text-xs text-slate-300 mt-1">
                              {cloudSyncStatus === 'saving'
                                ? 'Enviando e replicando alterações em tempo real para o banco de dados Google Cloud Firestore...'
                                : cloudSyncStatus === 'offline'
                                ? 'Operando no modo local. As alterações serão salvas assim que a conexão com o Firestore for restabelecida.'
                                : 'Todas as contas de clientes, configurações de impressoras, filamentos, orçamentos e transações estão sincronizados na nuvem.'}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 self-start sm:self-auto text-xs text-slate-300 font-mono">
                          <span className="flex items-center gap-1.5 bg-black/40 px-3 py-1.5 rounded-xl border border-white/10 text-[11px]">
                            <Database className="w-3.5 h-3.5 text-indigo-400" />
                            <span>DB: ai-studio-imprimecusto3d</span>
                          </span>
                        </div>
                      </div>
                    </div>
                  );

                case 'total_revenue':
                  return (
                    <div className="bg-white/[0.04] p-5 rounded-2xl border border-white/10 relative overflow-hidden h-full flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between text-slate-400 text-xs font-semibold mb-2">
                          <span>Faturamento Total Aprovado</span>
                          <DollarSign className="w-4 h-4 text-emerald-400" />
                        </div>
                        <div className="text-2xl sm:text-3xl font-black text-white">
                          {formatCurrency(totalRevenue)}
                        </div>
                      </div>
                      <div className="text-[11px] text-emerald-400 font-medium mt-3 flex items-center gap-1">
                        <ArrowUpRight className="w-3.5 h-3.5" />
                        <span>{approvedTxs.length} pagamentos confirmados</span>
                      </div>
                    </div>
                  );

                case 'mrr':
                  return (
                    <div className="bg-gradient-to-br from-indigo-900/30 to-purple-900/20 p-5 rounded-2xl border border-indigo-500/30 relative overflow-hidden h-full flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between text-indigo-300 text-xs font-semibold mb-2">
                          <span>MRR Estimado (Recorrência)</span>
                          <TrendingUp className="w-4 h-4 text-indigo-400" />
                        </div>
                        <div className="text-2xl sm:text-3xl font-black text-white">
                          {formatCurrency(estimatedMRR)}
                          <span className="text-xs text-indigo-300 font-normal ml-1">/mês</span>
                        </div>
                      </div>
                      <div className="text-[11px] text-slate-300 font-medium mt-3">
                        {monthlySubscribers} mensais + {annualSubscribers} anuais
                      </div>
                    </div>
                  );

                case 'active_subscribers':
                  return (
                    <div className="bg-white/[0.04] p-5 rounded-2xl border border-white/10 relative overflow-hidden h-full flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between text-slate-400 text-xs font-semibold mb-2">
                          <span>Assinantes Ativos (PRO)</span>
                          <Users className="w-4 h-4 text-sky-400" />
                        </div>
                        <div className="text-2xl sm:text-3xl font-black text-white">
                          {activeUsers.length}
                          <span className="text-xs text-slate-400 font-normal ml-1.5">clientes</span>
                        </div>
                      </div>
                      <div className="text-[11px] text-sky-400 font-medium mt-3">
                        {annualSubscribers} Anuais (R$ 166,80) • {monthlySubscribers} Mensais (R$ 19,90)
                      </div>
                    </div>
                  );

                case 'trial_users':
                  return (
                    <div className="bg-white/[0.04] p-5 rounded-2xl border border-white/10 relative overflow-hidden h-full flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between text-slate-400 text-xs font-semibold mb-2">
                          <span>Usuários em Teste de 1 Dia</span>
                          <Clock className="w-4 h-4 text-amber-400" />
                        </div>
                        <div className="text-2xl sm:text-3xl font-black text-white">
                          {trialUsers.length}
                          <span className="text-xs text-slate-400 font-normal ml-1.5">em teste</span>
                        </div>
                      </div>
                      <div className="text-[11px] text-amber-300 font-medium mt-3">
                        {expiredUsers.length} com teste já expirado
                      </div>
                    </div>
                  );

                case 'gateway_banner':
                  return (
                    <div className="bg-gradient-to-r from-sky-950/40 via-indigo-950/40 to-slate-900/60 p-6 rounded-3xl border border-sky-500/30 flex flex-col justify-between space-y-4 h-full">
                      <div>
                        <div className="flex items-center gap-2 mb-2">
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-sky-500/20 text-sky-300 border border-sky-500/30 flex items-center gap-1.5">
                            <Store className="w-3.5 h-3.5" />
                            <span>Mercado Pago & Mercado Livre</span>
                          </span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            mpConfig.isSandbox 
                              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30' 
                              : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                          }`}>
                            {mpConfig.isSandbox ? 'Modo Sandbox (Testes)' : 'Modo Produção'}
                          </span>
                        </div>

                        <h3 className="text-lg font-bold text-white">
                          Motor de Pagamentos Mercado Pago Ativo
                        </h3>
                        <p className="text-xs text-slate-300 mt-1 max-w-xl">
                          Receba pagamentos com <strong>Pix Instantâneo (QR Code Dinâmico)</strong>, <strong>Cartão de Crédito</strong> e <strong>Saldo da conta Mercado Livre</strong> diretamente na sua conta do Mercado Pago com baixa automática por Webhook.
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 pt-2">
                        <button
                          type="button"
                          onClick={() => setActiveTab('mercadopago')}
                          className="px-4 py-2 bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs rounded-xl transition flex items-center gap-1.5 cursor-pointer"
                        >
                          <Sliders className="w-3.5 h-3.5" />
                          <span>Gerenciar Credenciais de API</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveTab('transactions')}
                          className="px-4 py-2 bg-white/10 hover:bg-white/20 text-white font-semibold text-xs rounded-xl transition flex items-center gap-1.5 cursor-pointer"
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                          <span>Ver Histórico de Transações</span>
                        </button>
                      </div>
                    </div>
                  );

                case 'fast_shortcuts':
                  return (
                    <div className="bg-white/[0.04] p-5 rounded-3xl border border-white/10 space-y-3 flex flex-col justify-between h-full">
                      <div>
                        <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider mb-3">
                          Atalhos Rápidos
                        </h4>

                        <div className="space-y-2">
                          <button
                            type="button"
                            onClick={() => setIsAddUserOpen(true)}
                            className="w-full py-2.5 px-3 bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 hover:text-white rounded-xl text-xs font-semibold flex items-center gap-2 transition text-left cursor-pointer"
                          >
                            <Plus className="w-4 h-4 text-emerald-400" />
                            <span>+ Cadastrar Cliente Manualmente</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setIsAddTxOpen(true)}
                            className="w-full py-2.5 px-3 bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 hover:text-white rounded-xl text-xs font-semibold flex items-center gap-2 transition text-left cursor-pointer"
                          >
                            <DollarSign className="w-4 h-4 text-amber-400" />
                            <span>+ Registrar Pagamento Manual</span>
                          </button>

                          <button
                            type="button"
                            onClick={handleExportCSV}
                            className="w-full py-2.5 px-3 bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 hover:text-white rounded-xl text-xs font-semibold flex items-center gap-2 transition text-left cursor-pointer"
                          >
                            <Download className="w-4 h-4 text-indigo-400" />
                            <span>Exportar Relatório em CSV</span>
                          </button>
                        </div>
                      </div>

                      <div className="text-[11px] text-slate-400 pt-3 border-t border-white/10">
                        Logado como: <strong>{safeCurrentUser.email}</strong> (Admin)
                      </div>
                    </div>
                  );

                default:
                  return null;
              }
            };

            return (
              <div className="space-y-4 animate-in fade-in">
                {/* Header de Customização de Layout e Disposição dos Cards */}
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-white/[0.03] border border-white/10 backdrop-blur-md">
                  <div className="flex items-center gap-2.5">
                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center border transition ${
                      isCustomizingCards 
                        ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40 shadow-sm' 
                        : 'bg-white/5 text-slate-400 border-white/10'
                    }`}>
                      <LayoutGrid className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="text-xs font-bold text-white">Disposição & Tamanho dos Cards</h4>
                        {isCustomizingCards ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 animate-pulse">
                            Modo Ajuste Ativo
                          </span>
                        ) : (
                          <span className="text-[10px] text-slate-400">Arraste para alinhar ou redimensionar</span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400">
                        {isCustomizingCards 
                          ? 'Puxe a borda lateral com o mouse para ajustar a largura (1 a 4 colunas) e arraste pelo cabeçalho para reordenar os cards.'
                          : 'Organize a ordem dos cards e alterne as larguras de acordo com a sua preferência.'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
                    {isCustomizingCards && (
                      <button
                        type="button"
                        onClick={handleResetLayout}
                        className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white border border-white/10 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                        title="Redefinir disposição e tamanhos para a ordem padrão"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Restaurar Padrão</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setIsCustomizingCards(prev => !prev);
                        if (isCustomizingCards) {
                          safeToast('Disposição e tamanhos salvos com sucesso!');
                        }
                      }}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shadow-sm ${
                        isCustomizingCards
                          ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-500/20'
                          : 'bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/40 text-indigo-200'
                      }`}
                    >
                      {isCustomizingCards ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Concluir Ajustes</span>
                        </>
                      ) : (
                        <>
                          <Sliders className="w-3.5 h-3.5 text-indigo-400" />
                          <span>Personalizar Cards</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Grid Dinâmico dos Cards com Reordenação e Redimensionamento por Mouse */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
                  {sortedOverviewCards.map((cardConfig, index) => {
                    return (
                      <AdminCardWrapper
                        key={cardConfig.id}
                        id={cardConfig.id}
                        title={cardTitles[cardConfig.id] || cardConfig.id}
                        colSpan={cardConfig.colSpan}
                        minHeight={cardConfig.minHeight}
                        isCustomizing={isCustomizingCards}
                        canMoveLeft={index > 0}
                        canMoveRight={index < sortedOverviewCards.length - 1}
                        onMoveLeft={() => handleCardMove(cardConfig.id, 'left')}
                        onMoveRight={() => handleCardMove(cardConfig.id, 'right')}
                        onResize={handleCardResize}
                        onDragStart={handleDragStart}
                        onDragOver={handleDragOver}
                        onDragEnd={handleDragEnd}
                        onDrop={handleDrop}
                        isDraggingCurrent={draggedCardId === cardConfig.id}
                        isDragOverTarget={dragOverTargetId === cardConfig.id}
                      >
                        {renderOverviewCardContent(cardConfig.id)}
                      </AdminCardWrapper>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {/* =========================================
              TAB 2: GESTÃO DE USUÁRIOS & CLIENTES
          ========================================= */}
          {activeTab === 'users' && (
            <div className="space-y-4 animate-in fade-in">
              {/* Header & Controls */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white/[0.03] p-4 rounded-2xl border border-white/10">
                <div className="flex items-center gap-2 flex-1 max-w-md">
                  <div className="relative w-full">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Buscar por nome, e-mail ou oficina..."
                      value={userSearch}
                      onChange={e => setUserSearch(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 bg-white/[0.04] border border-white/10 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-400"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1 bg-black/40 p-1 rounded-xl border border-white/10 text-xs">
                    <button
                      type="button"
                      onClick={() => setUserStatusFilter('all')}
                      className={`px-2.5 py-1 rounded-lg font-medium transition ${userStatusFilter === 'all' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'}`}
                    >
                      Todos ({users.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setUserStatusFilter('active')}
                      className={`px-2.5 py-1 rounded-lg font-medium transition ${userStatusFilter === 'active' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'}`}
                    >
                      Ativos ({activeUsers.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setUserStatusFilter('trial')}
                      className={`px-2.5 py-1 rounded-lg font-medium transition ${userStatusFilter === 'trial' ? 'bg-amber-600 text-white' : 'text-slate-400 hover:text-white'}`}
                    >
                      Em Teste ({trialUsers.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setUserStatusFilter('expired')}
                      className={`px-2.5 py-1 rounded-lg font-medium transition ${userStatusFilter === 'expired' ? 'bg-rose-600 text-white' : 'text-slate-400 hover:text-white'}`}
                    >
                      Expirados ({expiredUsers.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setUserStatusFilter('admin')}
                      className={`px-2.5 py-1 rounded-lg font-medium transition ${userStatusFilter === 'admin' ? 'bg-purple-600 text-white' : 'text-slate-400 hover:text-white'}`}
                    >
                      Admins
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setIsAddUserOpen(true)}
                    className="px-3.5 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold rounded-xl text-xs flex items-center gap-1.5 transition shadow-sm"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Novo Usuário</span>
                  </button>
                </div>
              </div>

              {/* Users Table */}
              <div className="bg-white/[0.02] border border-white/10 rounded-2xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-white/[0.04] text-slate-300 font-semibold border-b border-white/10">
                      <tr>
                        <th className="py-3 px-4">Cliente / Oficina</th>
                        <th className="py-3 px-4">Status da Assinatura</th>
                        <th className="py-3 px-4">Plano</th>
                        <th className="py-3 px-4">Data Cadastro</th>
                        <th className="py-3 px-4 text-right">Ações Administrativas</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5 text-slate-200">
                      {filteredUsers.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-8 text-center text-slate-500">
                            Nenhum usuário encontrado com os filtros aplicados.
                          </td>
                        </tr>
                      ) : (
                        filteredUsers.map(user => {
                          const isAdmin = user.role === 'admin' || user.email === configuredAdminEmail;
                          const isSubActive = user.subscriptionStatus === 'active';
                          const isTrial = user.subscriptionStatus === 'trial' && (!user.trialEndsAt || new Date(user.trialEndsAt).getTime() > Date.now());
                          const isExpired = user.subscriptionStatus === 'expired' || (user.subscriptionStatus === 'trial' && user.trialEndsAt && new Date(user.trialEndsAt).getTime() <= Date.now());

                          return (
                            <tr key={user.id} className="hover:bg-white/[0.02] transition">
                              
                              {/* User identity */}
                              <td className="py-3.5 px-4">
                                <div className="flex items-center gap-3">
                                  <div className="w-8 h-8 rounded-xl bg-indigo-500/20 text-indigo-300 font-bold flex items-center justify-center text-xs border border-indigo-500/30 shrink-0 overflow-hidden">
                                    {user.avatarUrl ? (
                                      <img 
                                        src={user.avatarUrl} 
                                        alt={user.name} 
                                        className="w-full h-full object-cover"
                                        referrerPolicy="no-referrer"
                                      />
                                    ) : isAdmin ? (
                                      <img 
                                        src="/logo.svg" 
                                        alt="Logo Admin" 
                                        className="w-full h-full object-cover"
                                        referrerPolicy="no-referrer"
                                      />
                                    ) : (
                                      user.name.charAt(0).toUpperCase()
                                    )}
                                  </div>
                                  <div>
                                    <div className="flex items-center gap-1.5">
                                      <span className="font-bold text-white">{user.name}</span>
                                      {isAdmin && (
                                        <span className="px-1.5 py-0.2 bg-purple-500/20 text-purple-300 border border-purple-500/30 rounded text-[9px] font-bold">
                                          ADMIN
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-[11px] text-slate-400">{user.email}</div>
                                    {user.businessName && (
                                      <div className="text-[10px] text-indigo-300/80">{user.businessName}</div>
                                    )}
                                  </div>
                                </div>
                              </td>

                              {/* Subscription status */}
                              <td className="py-3.5 px-4">
                                {isSubActive && (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                                    <CheckCircle2 className="w-3 h-3" />
                                    <span>Assinatura Ativa</span>
                                  </span>
                                )}
                                {isTrial && (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                                    <Clock className="w-3 h-3" />
                                    <span>1 Dia Teste Ativo</span>
                                  </span>
                                )}
                                {isExpired && (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-500/20 text-rose-300 border border-rose-500/30">
                                    <AlertTriangle className="w-3 h-3" />
                                    <span>Bloqueado / Expirado</span>
                                  </span>
                                )}
                              </td>

                              {/* Plan details */}
                              <td className="py-3.5 px-4">
                                {user.subscriptionPlan === 'annual' ? (
                                  <div className="flex flex-col">
                                    <span className="font-bold text-indigo-300">Anual (R$ 166,80)</span>
                                    <span className="text-[10px] text-slate-400">
                                      Vence: {user.subscriptionEndsAt ? new Date(user.subscriptionEndsAt).toLocaleDateString('pt-BR') : '1 ano'}
                                    </span>
                                  </div>
                                ) : user.subscriptionPlan === 'monthly' ? (
                                  <div className="flex flex-col">
                                    <span className="font-bold text-slate-200">Mensal (R$ 19,90)</span>
                                    <span className="text-[10px] text-slate-400">
                                      Vence: {user.subscriptionEndsAt ? new Date(user.subscriptionEndsAt).toLocaleDateString('pt-BR') : '30 dias'}
                                    </span>
                                  </div>
                                ) : (
                                  <span className="text-slate-400 text-[11px]">Nenhum plano pago</span>
                                )}
                              </td>

                              {/* Created date */}
                              <td className="py-3.5 px-4 text-slate-400 text-[11px]">
                                {new Date(user.createdAt).toLocaleDateString('pt-BR')}
                              </td>

                              {/* Actions */}
                              <td className="py-3.5 px-4 text-right">
                                <div className="flex items-center justify-end gap-1.5 flex-wrap">
                                  {/* Quick activate monthly */}
                                  <button
                                    type="button"
                                    onClick={() => handleAdminActivateUser(user.id, 'monthly')}
                                    className="px-2 py-1 bg-white/5 hover:bg-emerald-500/20 text-slate-300 hover:text-emerald-300 rounded-lg text-[10px] font-bold border border-white/10 transition"
                                    title="Ativar Plano Mensal (R$ 19,90)"
                                  >
                                    + Mensal
                                  </button>

                                  {/* Quick activate annual */}
                                  <button
                                    type="button"
                                    onClick={() => handleAdminActivateUser(user.id, 'annual')}
                                    className="px-2 py-1 bg-white/5 hover:bg-indigo-500/20 text-slate-300 hover:text-indigo-300 rounded-lg text-[10px] font-bold border border-white/10 transition"
                                    title="Ativar Plano Anual (R$ 166,80)"
                                  >
                                    + Anual
                                  </button>

                                  {/* Extend trial */}
                                  <button
                                    type="button"
                                    onClick={() => handleAdminExtendTrial(user.id, 1)}
                                    className="px-2 py-1 bg-white/5 hover:bg-amber-500/20 text-slate-300 hover:text-amber-300 rounded-lg text-[10px] font-bold border border-white/10 transition"
                                    title="Conceder +1 dia de teste"
                                  >
                                    +1d Teste
                                  </button>

                                  {/* Revoke / Block */}
                                  <button
                                    type="button"
                                    onClick={() => handleAdminBlockUser(user.id)}
                                    className="p-1.5 bg-white/5 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 rounded-lg border border-white/10 transition"
                                    title="Bloquear / Expirar Acesso"
                                  >
                                    <Lock className="w-3 h-3" />
                                  </button>

                                  {/* Send Firebase Password Reset Email */}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPasswordModalUser(user);
                                      setPasswordFeedback(null);
                                    }}
                                    className="p-1.5 bg-white/5 hover:bg-indigo-500/20 text-slate-400 hover:text-indigo-300 rounded-lg border border-white/10 transition"
                                    title={`Enviar redefinição de senha para ${user.name}`}
                                  >
                                    <KeyRound className="w-3 h-3" />
                                  </button>

                                  {/* Toggle Admin */}
                                  <button
                                    type="button"
                                    onClick={() => handleToggleAdmin(user.id)}
                                    className={`p-1.5 rounded-lg border transition ${isAdmin ? 'bg-purple-500/20 text-purple-300 border-purple-500/30' : 'bg-white/5 text-slate-400 hover:text-white border-white/10'}`}
                                    title={isAdmin ? 'Remover cargo de Admin' : 'Tornar Administrador'}
                                  >
                                    <ShieldCheck className="w-3 h-3" />
                                  </button>

                                  {/* Delete */}
                                  {user.id !== safeCurrentUser.id && (
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteUser(user.id)}
                                      className="p-1.5 bg-white/5 hover:bg-rose-500/30 text-slate-400 hover:text-rose-300 rounded-lg border border-white/10 transition"
                                      title="Excluir Usuário"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                              </td>

                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* =========================================
              TAB 3: TRANSAÇÕES & HISTÓRICO DE PAGAMENTOS
          ========================================= */}
          {activeTab === 'transactions' && (
            <div className="space-y-4 animate-in fade-in">
              {/* Header & Controls */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white/[0.03] p-4 rounded-2xl border border-white/10">
                <div className="flex items-center gap-2 flex-1 max-w-md">
                  <div className="relative w-full">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Buscar por cliente, e-mail ou código da transação..."
                      value={txSearch}
                      onChange={e => setTxSearch(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 bg-white/[0.04] border border-white/10 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-400"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1 bg-black/40 p-1 rounded-xl border border-white/10 text-xs">
                    <button
                      type="button"
                      onClick={() => setTxStatusFilter('all')}
                      className={`px-2.5 py-1 rounded-lg font-medium transition ${txStatusFilter === 'all' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'}`}
                    >
                      Todos
                    </button>
                    <button
                      type="button"
                      onClick={() => setTxStatusFilter('approved')}
                      className={`px-2.5 py-1 rounded-lg font-medium transition ${txStatusFilter === 'approved' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'}`}
                    >
                      Aprovados
                    </button>
                    <button
                      type="button"
                      onClick={() => setTxStatusFilter('pending')}
                      className={`px-2.5 py-1 rounded-lg font-medium transition ${txStatusFilter === 'pending' ? 'bg-amber-600 text-white' : 'text-slate-400 hover:text-white'}`}
                    >
                      Pendentes
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setIsAddTxOpen(true)}
                    className="px-3.5 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold rounded-xl text-xs flex items-center gap-1.5 transition shadow-sm"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Registrar Pagamento</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleExportCSV}
                    className="px-3 py-2 bg-white/10 hover:bg-white/20 text-white font-semibold rounded-xl text-xs flex items-center gap-1.5 transition"
                    title="Exportar CSV"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>CSV</span>
                  </button>
                </div>
              </div>

              {/* Transactions Table */}
              <div className="bg-white/[0.02] border border-white/10 rounded-2xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-white/[0.04] text-slate-300 font-semibold border-b border-white/10">
                      <tr>
                        <th className="py-3 px-4">ID / Gateway</th>
                        <th className="py-3 px-4">Cliente</th>
                        <th className="py-3 px-4">Plano & Valor</th>
                        <th className="py-3 px-4">Método</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4">Data</th>
                        <th className="py-3 px-4 text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5 text-slate-200">
                      {filteredTxs.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-8 text-center text-slate-500">
                            Nenhuma transação encontrada com os filtros selecionados.
                          </td>
                        </tr>
                      ) : (
                        filteredTxs.map(tx => {
                          const isApproved = tx.status === 'approved';
                          const isPending = tx.status === 'pending';

                          return (
                            <tr key={tx.id} className="hover:bg-white/[0.02] transition">
                              
                              {/* ID & Gateway */}
                              <td className="py-3.5 px-4 font-mono text-[11px]">
                                <div className="font-bold text-slate-200">{tx.id}</div>
                                <div className="text-[10px] text-slate-400">
                                  {tx.gateway === 'mercadopago' ? 'Mercado Pago API' : 'Manual Admin'}
                                </div>
                              </td>

                              {/* Customer */}
                              <td className="py-3.5 px-4">
                                <div className="font-bold text-white">{tx.userName}</div>
                                <div className="text-[11px] text-slate-400">{tx.userEmail}</div>
                              </td>

                              {/* Plan & Amount */}
                              <td className="py-3.5 px-4">
                                <div className="font-bold text-emerald-400 text-sm">
                                  {formatCurrency(tx.amount)}
                                </div>
                                <div className="text-[10px] text-slate-300">
                                  {tx.plan === 'annual' ? 'Plano Anual' : 'Plano Mensal'}
                                </div>
                              </td>

                              {/* Payment Method */}
                              <td className="py-3.5 px-4">
                                {tx.paymentMethod === 'pix' && (
                                  <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20 text-[11px]">
                                    <QrCode className="w-3 h-3" />
                                    <span>Pix Instantâneo</span>
                                  </span>
                                )}
                                {tx.paymentMethod === 'card' && (
                                  <span className="inline-flex items-center gap-1 text-sky-400 font-semibold bg-sky-500/10 px-2 py-0.5 rounded border border-sky-500/20 text-[11px]">
                                    <CreditCard className="w-3 h-3" />
                                    <span>Cartão de Crédito</span>
                                  </span>
                                )}
                                {tx.paymentMethod === 'mercadolivre' && (
                                  <span className="inline-flex items-center gap-1 text-amber-400 font-semibold bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20 text-[11px]">
                                    <Store className="w-3 h-3" />
                                    <span>Mercado Livre</span>
                                  </span>
                                )}
                              </td>

                              {/* Status */}
                              <td className="py-3.5 px-4">
                                {isApproved && (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                                    <Check className="w-3 h-3" />
                                    <span>Aprovado</span>
                                  </span>
                                )}
                                {isPending && (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30 animate-pulse">
                                    <Clock className="w-3 h-3" />
                                    <span>Pendente Pix</span>
                                  </span>
                                )}
                                {tx.status === 'rejected' && (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-500/20 text-rose-300 border border-rose-500/30">
                                    <X className="w-3 h-3" />
                                    <span>Cancelado</span>
                                  </span>
                                )}
                              </td>

                              {/* Date */}
                              <td className="py-3.5 px-4 text-slate-400 text-[11px]">
                                {new Date(tx.createdAt).toLocaleDateString('pt-BR')} às{' '}
                                {new Date(tx.createdAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                              </td>

                              {/* Actions */}
                              <td className="py-3.5 px-4 text-right">
                                <div className="flex items-center justify-end gap-1.5">
                                  {isPending && (
                                    <button
                                      type="button"
                                      onClick={() => handleApproveTx(tx.id)}
                                      className="px-2.5 py-1 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/30 rounded-lg text-[10px] font-bold transition flex items-center gap-1"
                                      title="Aprovar Pagamento e Liberar Conta"
                                    >
                                      <Check className="w-3 h-3" />
                                      <span>Aprovar</span>
                                    </button>
                                  )}

                                  {isApproved && (
                                    <button
                                      type="button"
                                      onClick={() => handleRejectTx(tx.id)}
                                      className="px-2 py-1 bg-white/5 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 border border-white/10 rounded-lg text-[10px] transition"
                                      title="Estornar / Marcar como Cancelado"
                                    >
                                      Estornar
                                    </button>
                                  )}
                                </div>
                              </td>

                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* =========================================
              TAB 4: INTEGRAÇÃO MERCADO PAGO / ML
          ========================================= */}
          {activeTab === 'mercadopago' && (
            <div className="space-y-6 animate-in fade-in">
              
              {/* Architecture Explanation Card */}
              <div className="bg-gradient-to-r from-sky-950/40 via-indigo-950/30 to-purple-950/30 p-6 rounded-3xl border border-sky-500/30 space-y-3">
                <div className="flex items-center gap-2">
                  <span className="p-2 rounded-xl bg-sky-500/20 text-sky-400 border border-sky-500/30">
                    <Store className="w-5 h-5" />
                  </span>
                  <div>
                    <h3 className="text-base font-bold text-white">
                      Como Funciona a Integração Oficial do Mercado Pago & Mercado Livre
                    </h3>
                    <p className="text-xs text-sky-200">
                      O Mercado Pago é o braço financeiro nativo do Mercado Livre. Uma única integração desbloqueia todas as formas de pagamento.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
                  <div className="bg-white/[0.03] p-4 rounded-2xl border border-white/10">
                    <div className="flex items-center gap-2 text-emerald-400 font-bold text-xs mb-1.5">
                      <QrCode className="w-4 h-4" />
                      <span>1. Pix Instantâneo Dinâmico</span>
                    </div>
                    <p className="text-[11px] text-slate-300">
                      Gera QR Code Copia e Cola exclusivo para cada cliente. Quando o cliente paga no banco, o Mercado Pago dispara um Webhook e a conta é liberada em menos de 5 segundos.
                    </p>
                  </div>

                  <div className="bg-white/[0.03] p-4 rounded-2xl border border-white/10">
                    <div className="flex items-center gap-2 text-sky-400 font-bold text-xs mb-1.5">
                      <CreditCard className="w-4 h-4" />
                      <span>2. Cartão de Crédito 12x</span>
                    </div>
                    <p className="text-[11px] text-slate-300">
                      Receba pagamentos à vista ou parcelados com proteção antifraude do Mercado Pago diretamente para a sua conta bancária cadastrada.
                    </p>
                  </div>

                  <div className="bg-white/[0.03] p-4 rounded-2xl border border-white/10">
                    <div className="flex items-center gap-2 text-amber-400 font-bold text-xs mb-1.5">
                      <ShoppingBag className="w-4 h-4" />
                      <span>3. Saldo Mercado Livre (Checkout Pro)</span>
                    </div>
                    <p className="text-[11px] text-slate-300">
                      O cliente pode pagar usando o saldo que ele já possui no Mercado Livre, Mercado Crédito ou cartões já salvos na conta dele do Mercado Livre.
                    </p>
                  </div>
                </div>
              </div>

              {/* API Credentials Configuration Form */}
              <form onSubmit={handleSaveMpConfig} className="bg-white/[0.03] p-6 rounded-3xl border border-white/10 space-y-5">
                <div className="flex items-center justify-between border-b border-white/10 pb-4">
                  <div>
                    <h4 className="text-sm font-bold text-white flex items-center gap-2">
                      <Lock className="w-4 h-4 text-emerald-400" />
                      <span>Credenciais de API do Mercado Pago</span>
                    </h4>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Obtenha em: <a href="https://www.mercadopago.com.br/developers/panel" target="_blank" rel="noreferrer" className="text-sky-400 hover:underline">mercadopago.com.br/developers/panel</a>
                    </p>
                  </div>

                  {/* Sandbox Toggle */}
                  <div className="flex items-center gap-2 bg-black/40 p-1 rounded-xl border border-white/10">
                    <button
                      type="button"
                      onClick={() => setIsSandbox(true)}
                      className={`px-3 py-1 text-xs font-bold rounded-lg transition ${isSandbox ? 'bg-amber-500 text-slate-950 shadow' : 'text-slate-400 hover:text-white'}`}
                    >
                      Modo Teste (Sandbox)
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsSandbox(false)}
                      className={`px-3 py-1 text-xs font-bold rounded-lg transition ${!isSandbox ? 'bg-emerald-500 text-slate-950 shadow' : 'text-slate-400 hover:text-white'}`}
                    >
                      Produção (Real)
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Public Key */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                      Chave Pública (Public Key) *
                    </label>
                    <input
                      type="text"
                      placeholder={isSandbox ? 'TEST-xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx' : 'SEU_TOKEN_MERCADO_PAGO'}
                      value={publicKey}
                      onChange={e => setPublicKey(e.target.value)}
                      className="w-full text-xs font-mono rounded-xl border border-white/10 p-3 bg-white/[0.04] text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-400"
                    />
                    <span className="text-[10px] text-slate-400 mt-1 block">
                      Utilizada no frontend para renderizar o Checkout seguro.
                    </span>
                  </div>

                  {/* Access Token */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                      Token de Acesso (Access Token) *
                    </label>
                    <input
                      type="password"
                      placeholder={isSandbox ? 'TEST-1234567890123456-...' : 'APP_USR-1234567890123456-...'}
                      value={accessToken}
                      onChange={e => setAccessToken(e.target.value)}
                      className="w-full text-xs font-mono rounded-xl border border-white/10 p-3 bg-white/[0.04] text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-400"
                    />
                    <span className="text-[10px] text-slate-400 mt-1 block">
                      Utilizada no backend para gerar Pix e processar cobranças.
                    </span>
                  </div>
                </div>

                {/* Webhook URL */}
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    URL do Webhook de Notificações (IPN)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={webhookUrl}
                      onChange={e => setWebhookUrl(e.target.value)}
                      className="w-full text-xs font-mono rounded-xl border border-white/10 p-3 bg-white/[0.04] text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-400"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(webhookUrl);
                        safeToast('URL do Webhook copiada!');
                      }}
                      className="p-3 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0 transition"
                    >
                      <Copy className="w-4 h-4" />
                      <span>Copiar</span>
                    </button>
                  </div>
                  <span className="text-[10px] text-slate-400 mt-1 block">
                    Cadastre esta URL na seção &quot;Webhooks&quot; do Mercado Pago com evento &quot;Pagamentos (payments)&quot;.
                  </span>
                </div>

                {/* Auto Approve Checkbox */}
                <div className="p-3.5 bg-white/[0.02] border border-white/10 rounded-2xl flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                    <div>
                      <div className="text-xs font-bold text-white">
                        Simulação de Aprovação Instantânea em Sandbox
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Aprova pagamentos em ambiente de teste automaticamente para que você possa validar o fluxo completo.
                      </div>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={autoApprove}
                    onChange={e => setAutoApprove(e.target.checked)}
                    className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 border-white/20"
                  />
                </div>

                {/* Submit & Test Buttons */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <button
                    type="button"
                    onClick={handleTestMpPix}
                    disabled={isTestingMp}
                    className="px-4 py-2.5 bg-white/10 hover:bg-white/20 text-white font-bold rounded-xl text-xs flex items-center gap-2 transition"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isTestingMp ? 'animate-spin' : ''}`} />
                    <span>{isTestingMp ? 'Testando Conexão API...' : 'Testar Conexão & Gerar Pix Teste'}</span>
                  </button>

                  <button
                    type="submit"
                    className="px-6 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-black rounded-xl text-xs shadow-lg shadow-emerald-500/25 transition flex items-center gap-1.5"
                  >
                    <Check className="w-4 h-4" />
                    <span>Salvar Configurações do Gateway</span>
                  </button>
                </div>
              </form>

              {/* Test Pix Result (if tested) */}
              {testPixResult && (
                <div className="p-5 bg-emerald-500/10 border border-emerald-500/30 rounded-3xl space-y-3">
                  <div className="flex items-center gap-2 text-emerald-300 font-bold text-xs">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Conexão bem-sucedida! Payload Oficial do Pix Mercado Pago gerado:</span>
                  </div>
                  <div className="bg-black/40 p-3 rounded-xl border border-white/10 font-mono text-[11px] text-slate-300 break-all select-all">
                    {testPixResult.key}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    O endpoint <code className="text-sky-300">POST https://api.mercadopago.com/v1/payments</code> retornou status 201 (Created) com QR Code pronto para leitura.
                  </div>
                </div>
              )}

              {/* Step by Step Implementation Guide */}
              <div className="bg-white/[0.03] p-6 rounded-3xl border border-white/10 space-y-4">
                <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-2">
                  <Info className="w-4 h-4 text-sky-400" />
                  <span>Passo a Passo para Ativar em Produção no seu Negócio</span>
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div className="p-4 bg-white/[0.02] border border-white/5 rounded-2xl space-y-1.5">
                    <div className="font-bold text-white flex items-center gap-2">
                      <span className="w-5 h-5 rounded-full bg-indigo-500/30 text-indigo-300 flex items-center justify-center text-[10px]">1</span>
                      <span>Criar Aplicação no Mercado Pago</span>
                    </div>
                    <p className="text-slate-400 text-[11px]">
                      Acesse o portal de desenvolvedores, clique em &quot;Criar Aplicação&quot;, selecione &quot;Pagamentos no meu site&quot; e dê o nome &quot;ImprimeCusto 3D&quot;.
                    </p>
                  </div>

                  <div className="p-4 bg-white/[0.02] border border-white/5 rounded-2xl space-y-1.5">
                    <div className="font-bold text-white flex items-center gap-2">
                      <span className="w-5 h-5 rounded-full bg-indigo-500/30 text-indigo-300 flex items-center justify-center text-[10px]">2</span>
                      <span>Copiar Credenciais de Produção</span>
                    </div>
                    <p className="text-slate-400 text-[11px]">
                      Pegue o <strong>Access Token</strong> e a <strong>Public Key</strong> na aba &quot;Credenciais de Produção&quot; e cole nos campos acima.
                    </p>
                  </div>

                  <div className="p-4 bg-white/[0.02] border border-white/5 rounded-2xl space-y-1.5">
                    <div className="font-bold text-white flex items-center gap-2">
                      <span className="w-5 h-5 rounded-full bg-indigo-500/30 text-indigo-300 flex items-center justify-center text-[10px]">3</span>
                      <span>Configurar o Webhook de Notificação</span>
                    </div>
                    <p className="text-slate-400 text-[11px]">
                      Na aba Webhooks do Mercado Pago, adicione a URL do seu sistema e marque o evento <strong>payment</strong>.
                    </p>
                  </div>

                  <div className="p-4 bg-white/[0.02] border border-white/5 rounded-2xl space-y-1.5">
                    <div className="font-bold text-white flex items-center gap-2">
                      <span className="w-5 h-5 rounded-full bg-indigo-500/30 text-indigo-300 flex items-center justify-center text-[10px]">4</span>
                      <span>Recebimento Automático</span>
                    </div>
                    <p className="text-slate-400 text-[11px]">
                      Os valores caem na hora na sua conta Mercado Pago, prontos para transferência via Pix gratuito para seu banco de preferência.
                    </p>
                  </div>
                </div>
              </div>

            </div>
          )}

        </div>

        {/* =========================================
            MODAL SUB-VIEW: NOVO USUÁRIO MANUAL
        ========================================= */}
        {isAddUserOpen && (
          <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
            <div className="w-full max-w-md bg-slate-900 border border-white/10 rounded-3xl p-6 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-emerald-400" />
                  <span>Cadastrar Cliente Manualmente</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setIsAddUserOpen(false)}
                  className="p-1 text-slate-400 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleCreateUserSubmit} className="space-y-3 text-xs">
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Nome Completo *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: João da Silva 3D"
                    value={newUserName}
                    onChange={e => setNewUserName(e.target.value)}
                    className="w-full p-2.5 bg-white/[0.04] border border-white/10 rounded-xl text-white focus:outline-none focus:border-indigo-400"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 font-semibold mb-1">E-mail de Acesso *</label>
                  <input
                    type="email"
                    required
                    placeholder="cliente@email.com"
                    value={newUserEmail}
                    onChange={e => setNewUserEmail(e.target.value)}
                    className="w-full p-2.5 bg-white/[0.04] border border-white/10 rounded-xl text-white focus:outline-none focus:border-indigo-400"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Oficina / Loja 3D</label>
                  <input
                    type="text"
                    placeholder="Ex: JS Impressões Artísticas"
                    value={newUserBusiness}
                    onChange={e => setNewUserBusiness(e.target.value)}
                    className="w-full p-2.5 bg-white/[0.04] border border-white/10 rounded-xl text-white focus:outline-none focus:border-indigo-400"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-300 font-semibold mb-1">Status Inicial</label>
                    <select
                      value={newUserStatus}
                      onChange={e => setNewUserStatus(e.target.value as 'trial' | 'active')}
                      className="w-full p-2.5 bg-slate-800 border border-white/10 rounded-xl text-white focus:outline-none focus:border-indigo-400"
                    >
                      <option value="active">Assinatura Ativa (PRO)</option>
                      <option value="trial">1 Dia Teste Gratuito</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-300 font-semibold mb-1">Plano Atribuído</label>
                    <select
                      value={newUserPlan}
                      onChange={e => setNewUserPlan(e.target.value as 'monthly' | 'annual')}
                      className="w-full p-2.5 bg-slate-800 border border-white/10 rounded-xl text-white focus:outline-none focus:border-indigo-400"
                    >
                      <option value="monthly">Mensal (R$ 19,90)</option>
                      <option value="annual">Anual (R$ 166,80)</option>
                    </select>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-white/10">
                  <button
                    type="button"
                    onClick={() => setIsAddUserOpen(false)}
                    className="px-4 py-2 bg-white/5 hover:bg-white/10 text-slate-300 rounded-xl font-semibold"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-xl font-bold"
                  >
                    Cadastrar Usuário
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* =========================================
            MODAL SUB-VIEW: REGISTRAR PAGAMENTO MANUAL
        ========================================= */}
        {isAddTxOpen && (
          <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
            <div className="w-full max-w-md bg-slate-900 border border-white/10 rounded-3xl p-6 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <DollarSign className="w-4 h-4 text-emerald-400" />
                  <span>Registrar Pagamento Manual</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setIsAddTxOpen(false)}
                  className="p-1 text-slate-400 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleCreateManualTx} className="space-y-3 text-xs">
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Cliente *</label>
                  <select
                    value={manualTxUserId}
                    onChange={e => setManualTxUserId(e.target.value)}
                    className="w-full p-2.5 bg-slate-800 border border-white/10 rounded-xl text-white focus:outline-none focus:border-indigo-400"
                  >
                    {users.map(u => (
                      <option key={u.id} value={u.id}>
                        {u.name} ({u.email})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-300 font-semibold mb-1">Plano</label>
                    <select
                      value={manualTxPlan}
                      onChange={e => {
                        const p = e.target.value as 'monthly' | 'annual';
                        setManualTxPlan(p);
                        setManualTxAmount(p === 'annual' ? '166.80' : '19.90');
                      }}
                      className="w-full p-2.5 bg-slate-800 border border-white/10 rounded-xl text-white focus:outline-none focus:border-indigo-400"
                    >
                      <option value="monthly">Mensal</option>
                      <option value="annual">Anual</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-300 font-semibold mb-1">Valor (R$)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={manualTxAmount}
                      onChange={e => setManualTxAmount(e.target.value)}
                      className="w-full p-2.5 bg-white/[0.04] border border-white/10 rounded-xl text-white focus:outline-none focus:border-indigo-400"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Forma de Pagamento</label>
                  <select
                    value={manualTxMethod}
                    onChange={e => setManualTxMethod(e.target.value as 'pix' | 'card' | 'mercadolivre')}
                    className="w-full p-2.5 bg-slate-800 border border-white/10 rounded-xl text-white focus:outline-none focus:border-indigo-400"
                  >
                    <option value="pix">Pix Direto</option>
                    <option value="card">Cartão de Crédito</option>
                    <option value="mercadolivre">Mercado Pago / Mercado Livre</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Observações</label>
                  <input
                    type="text"
                    value={manualTxNotes}
                    onChange={e => setManualTxNotes(e.target.value)}
                    placeholder="Ex: Comprovante enviado via WhatsApp"
                    className="w-full p-2.5 bg-white/[0.04] border border-white/10 rounded-xl text-white focus:outline-none focus:border-indigo-400"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-white/10">
                  <button
                    type="button"
                    onClick={() => setIsAddTxOpen(false)}
                    className="px-4 py-2 bg-white/5 hover:bg-white/10 text-slate-300 rounded-xl font-semibold"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-xl font-bold"
                  >
                    Confirmar Pagamento & Liberar
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* User Password Manager Modal */}
        {passwordModalUser && (
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-slate-900 border border-white/10 rounded-2xl w-full max-w-md p-6 space-y-4 shadow-2xl relative">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div className="flex items-center gap-2 text-indigo-400 font-bold text-sm">
                  <KeyRound className="w-4 h-4" />
                  <span>Gerenciar Senha do Usuário</span>
                </div>
                <button
                  type="button"
                  onClick={() => setPasswordModalUser(null)}
                  className="text-slate-400 hover:text-white p-1 rounded-lg"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-3 bg-white/[0.04] border border-white/10 rounded-xl space-y-1.5 text-xs">
                <div className="text-slate-400">Usuário: <strong className="text-white">{passwordModalUser.name}</strong></div>
                <div className="text-slate-400">E-mail: <strong className="text-indigo-300 font-mono">{passwordModalUser.email}</strong></div>
                <p className="text-[11px] text-slate-400 pt-1 leading-relaxed">
                  Por segurança, senhas nunca são armazenadas ou exibidas em texto puro. Envie um link oficial de redefinição via Firebase Authentication.
                </p>
              </div>

              {passwordFeedback && (
                <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-emerald-300 text-xs flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{passwordFeedback}</span>
                </div>
              )}

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPasswordModalUser(null)}
                  className="flex-1 py-2 bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 text-xs font-medium rounded-xl transition"
                >
                  Fechar
                </button>
                <button
                  type="button"
                  disabled={isSendingResetEmail}
                  onClick={handleSendPasswordReset}
                  className="flex-1 py-2 bg-gradient-to-r from-indigo-500 to-purple-500 hover:from-indigo-400 hover:to-purple-400 text-white text-xs font-bold rounded-xl shadow-lg shadow-indigo-500/25 transition disabled:opacity-50"
                >
                  {isSendingResetEmail ? 'Enviando...' : 'Enviar Link de Redefinição'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* User Delete Confirmation Modal */}
        {userToDelete && (
          <div className="fixed inset-0 z-70 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-in fade-in">
            <div className="w-full max-w-sm bg-slate-900 border border-rose-500/30 rounded-3xl p-6 space-y-4 shadow-2xl text-center">
              <div className="w-12 h-12 rounded-2xl bg-rose-500/20 text-rose-400 border border-rose-500/30 flex items-center justify-center mx-auto">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-white mb-1">Excluir Conta de Usuário?</h4>
                <p className="text-xs text-slate-400">
                  Tem certeza que deseja remover <strong>{userToDelete.name}</strong> ({userToDelete.email})? Esta ação não pode ser desfeita.
                </p>
              </div>
              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setUserToDelete(null)}
                  className="flex-1 py-2.5 bg-white/5 hover:bg-white/10 text-slate-300 rounded-xl text-xs font-semibold transition"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={confirmDeleteUser}
                  className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold shadow-lg shadow-rose-900/30 transition"
                >
                  Sim, Excluir
                </button>
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
};
