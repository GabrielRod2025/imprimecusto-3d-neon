import { configuredAdminEmail } from '../lib/firebase';
import React, { useState, useEffect, useRef } from 'react';
import {
  User as UserIcon,
  KeyRound,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  Save,
  Phone,
  Mail,
  Building2,
  Sparkles,
  Crown,
  Clock,
  AtSign,
  FileText,
  Lock,
  RotateCcw,
  Calendar,
  ExternalLink,
  Check,
  Camera,
  Loader2,
  Upload,
  Trash2
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { UserAccount } from '../types';
import { auth } from '../lib/firebase';

interface UserProfileViewProps {
  currentUser: UserAccount;
  onUpdateUser: (updatedUser: UserAccount) => void;
  onChangePassword: (currentPass: string, newPass: string) => Promise<{ success: boolean; message: string }> | { success: boolean; message: string };
  onOpenSubscription?: () => void;
  onOpenAdmin?: () => void;
  onTriggerToast: (msg: string) => void;
}

export const UserProfileView: React.FC<UserProfileViewProps> = ({
  currentUser,
  onUpdateUser,
  onChangePassword,
  onOpenSubscription,
  onOpenAdmin,
  onTriggerToast
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'personal' | 'password' | 'subscription'>('personal');

  const isAdmin = currentUser.role === 'admin' || currentUser.email === configuredAdminEmail;

  const isImageAvatar = (url?: string): boolean => {
    if (!url) return false;
    return url.startsWith('data:') || url.startsWith('http://') || url.startsWith('https://') || url.startsWith('/');
  };

  const initialAvatar = isImageAvatar(currentUser.avatarUrl)
    ? currentUser.avatarUrl!
    : (isAdmin ? '/logo.svg' : '');

  // Personal data form states
  const [name, setName] = useState(currentUser.name || '');
  const [username, setUsername] = useState(currentUser.username || currentUser.email.split('@')[0]);
  const [email, setEmail] = useState(currentUser.email || '');
  const [businessName, setBusinessName] = useState(currentUser.businessName || '');
  const [phone, setPhone] = useState(currentUser.phone || '');
  const [bio, setBio] = useState(currentUser.bio || '');
  const [avatarImage, setAvatarImage] = useState<string>(initialAvatar);
  const [avatarColor, setAvatarColor] = useState(isImageAvatar(currentUser.avatarUrl) ? 'indigo' : (currentUser.avatarUrl || 'indigo'));

  // Sync state if currentUser changes from Google login or cloud sync
  useEffect(() => {
    if (currentUser.avatarUrl) {
      if (isImageAvatar(currentUser.avatarUrl)) {
        setAvatarImage(currentUser.avatarUrl);
      } else {
        setAvatarColor(currentUser.avatarUrl);
      }
    }
  }, [currentUser.avatarUrl]);

  const [personalSuccessMsg, setPersonalSuccessMsg] = useState<string | null>(null);
  const [personalErrorMsg, setPersonalErrorMsg] = useState<string | null>(null);

  // Password change form states
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPass, setShowCurrentPass] = useState(false);
  const [showNewPass, setShowNewPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);
  const [passwordSuccessMsg, setPasswordSuccessMsg] = useState<string | null>(null);
  const [passwordErrorMsg, setPasswordErrorMsg] = useState<string | null>(null);

  // Avatar color palettes for initial/fallback
  const AVATAR_COLORS = [
    { id: 'indigo', label: 'Índigo', bg: 'from-indigo-600 to-purple-600', border: 'border-indigo-400' },
    { id: 'emerald', label: 'Esmeralda', bg: 'from-emerald-600 to-teal-600', border: 'border-emerald-400' },
    { id: 'amber', label: 'Âmbar', bg: 'from-amber-500 to-orange-600', border: 'border-amber-400' },
    { id: 'rose', label: 'Rubi', bg: 'from-rose-600 to-pink-600', border: 'border-rose-400' },
    { id: 'cyan', label: 'Ciano', bg: 'from-cyan-600 to-blue-600', border: 'border-cyan-400' },
  ];

  const currentAvatarBg = AVATAR_COLORS.find(c => c.id === avatarColor)?.bg || 'from-indigo-600 to-purple-600';

  // Google Profile Picture detection
  const googlePhotoAvailable = auth.currentUser?.photoURL || (currentUser.avatarUrl?.includes('googleusercontent.com') ? currentUser.avatarUrl : null);
  const isGooglePhoto = !!(avatarImage && (avatarImage.includes('googleusercontent.com') || (auth.currentUser?.photoURL && avatarImage === auth.currentUser.photoURL)));

  const handleUseGooglePhoto = () => {
    if (googlePhotoAvailable) {
      setAvatarImage(googlePhotoAvailable);
      onTriggerToast('Foto oficial da conta Google aplicada ao seu perfil!');
    }
  };

  const handleSetAppLogo = () => {
    setAvatarImage('/logo.svg');
    onTriggerToast('Logo oficial do ImprimeCusto 3D definida como imagem de perfil!');
  };

  const handleRemovePhoto = () => {
    setAvatarImage('');
    onTriggerToast('Foto removida. O perfil utilizará as iniciais coloridas.');
  };

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isProcessingImg, setIsProcessingImg] = useState(false);

  const handleProcessFile = (file: File) => {
    if (!file.type.startsWith('image/')) {
      onTriggerToast('O arquivo selecionado não é uma imagem válida.');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      onTriggerToast('A imagem deve ter no máximo 8MB.');
      return;
    }

    setIsProcessingImg(true);
    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target?.result as string;
      if (!dataUrl) {
        setIsProcessingImg(false);
        return;
      }

      if (file.type === 'image/svg+xml') {
        setAvatarImage(dataUrl);
        setIsProcessingImg(false);
        onTriggerToast('Imagem atualizada com sucesso!');
        return;
      }

      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          const size = 256;
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            setAvatarImage(dataUrl);
            setIsProcessingImg(false);
            return;
          }

          const minDim = Math.min(img.width, img.height);
          const startX = (img.width - minDim) / 2;
          const startY = (img.height - minDim) / 2;

          ctx.drawImage(img, startX, startY, minDim, minDim, 0, 0, size, size);
          const optimized = canvas.toDataURL('image/webp', 0.85);
          setAvatarImage(optimized);
          setIsProcessingImg(false);
          onTriggerToast('Foto de perfil alterada com sucesso!');
        } catch {
          setAvatarImage(dataUrl);
          setIsProcessingImg(false);
          onTriggerToast('Foto de perfil alterada com sucesso!');
        }
      };
      img.onerror = () => {
        setIsProcessingImg(false);
        onTriggerToast('Não foi possível carregar a imagem. Tente outro formato.');
      };
      img.src = dataUrl;
    };
    reader.onerror = () => {
      setIsProcessingImg(false);
      onTriggerToast('Falha ao ler o arquivo selecionado.');
    };
    reader.readAsDataURL(file);
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      handleProcessFile(e.target.files[0]);
    }
  };

  // Password strength calculation
  const getPasswordStrength = (pass: string) => {
    if (!pass) return { score: 0, label: 'Muito fraca', color: 'bg-slate-700', textColor: 'text-slate-400' };
    let score = 0;
    if (pass.length >= 6) score++;
    if (pass.length >= 10) score++;
    if (/[A-Z]/.test(pass) && /[a-z]/.test(pass)) score++;
    if (/\d/.test(pass)) score++;
    if (/[^A-Za-z0-9]/.test(pass)) score++;

    if (score <= 1) return { score: 1, label: 'Fraca', color: 'bg-rose-500', textColor: 'text-rose-400' };
    if (score <= 2) return { score: 2, label: 'Razoável', color: 'bg-amber-500', textColor: 'text-amber-400' };
    if (score <= 3) return { score: 3, label: 'Boa', color: 'bg-indigo-400', textColor: 'text-indigo-400' };
    return { score: 4, label: 'Excelente & Segura', color: 'bg-emerald-400', textColor: 'text-emerald-400' };
  };

  const strength = getPasswordStrength(newPassword);

  // Format username (remove spaces, symbols)
  const handleUsernameChange = (val: string) => {
    const sanitized = val.toLowerCase().replace(/[^a-z0-9_.]/g, '');
    setUsername(sanitized);
  };

  // Submit personal info
  const handleSavePersonal = (e: React.FormEvent) => {
    e.preventDefault();
    setPersonalErrorMsg(null);
    setPersonalSuccessMsg(null);

    if (!name.trim()) {
      setPersonalErrorMsg('O nome não pode ficar em branco.');
      return;
    }

    if (!email.trim() || !email.includes('@')) {
      setPersonalErrorMsg('Insira um endereço de e-mail válido.');
      return;
    }

    const finalAvatar = avatarImage ? avatarImage : avatarColor;

    const updatedUser: UserAccount = {
      ...currentUser,
      name: name.trim(),
      username: username.trim() || undefined,
      email: email.trim().toLowerCase(),
      businessName: businessName.trim() || undefined,
      phone: phone.trim() || undefined,
      bio: bio.trim() || undefined,
      avatarUrl: finalAvatar
    };

    onUpdateUser(updatedUser);
    confetti({ particleCount: 50, spread: 60, origin: { y: 0.8 } });
    setPersonalSuccessMsg('Dados pessoais atualizados com sucesso!');
    onTriggerToast('Perfil atualizado com sucesso!');

    setTimeout(() => {
      setPersonalSuccessMsg(null);
    }, 4000);
  };

  // Submit password change
  const handleChangePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordErrorMsg(null);
    setPasswordSuccessMsg(null);

    if (!currentPassword) {
      setPasswordErrorMsg('Por favor, informe sua senha atual.');
      return;
    }

    if (!newPassword || newPassword.length < 6) {
      setPasswordErrorMsg('A nova senha deve ter no mínimo 6 caracteres.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordErrorMsg('A nova senha e a confirmação não coincidem.');
      return;
    }

    if (currentPassword === newPassword) {
      setPasswordErrorMsg('A nova senha deve ser diferente da senha atual.');
      return;
    }

    const result = await onChangePassword(currentPassword, newPassword);
    if (result.success) {
      confetti({ particleCount: 80, spread: 70, origin: { y: 0.7 } });
      setPasswordSuccessMsg(result.message || 'Sua senha foi alterada com sucesso!');
      onTriggerToast('Senha alterada com sucesso!');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setTimeout(() => {
        setPasswordSuccessMsg(null);
      }, 5000);
    } else {
      setPasswordErrorMsg(result.message || 'Erro ao alterar a senha. Verifique a senha atual.');
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6 animate-in fade-in duration-300">
      {/* Top Banner / User Header */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-slate-900 via-indigo-950/40 to-slate-900 border border-white/10 p-6 sm:p-8 shadow-2xl">
        <div className="absolute top-0 right-0 -mt-12 -mr-12 w-64 h-64 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="relative flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="flex items-center gap-5">
            {/* Avatar with image or dynamic initials */}
            <div className="relative shrink-0 group">
              <div className={`w-20 h-20 sm:w-24 sm:h-24 rounded-2xl ${avatarImage ? 'bg-slate-900 border-2 border-indigo-500/50' : `bg-gradient-to-tr ${currentAvatarBg} border-2 border-white/20`} flex items-center justify-center text-white text-2xl sm:text-3xl font-black shadow-xl shadow-indigo-500/20 overflow-hidden shrink-0 transition-all`}>
                {avatarImage ? (
                  <img 
                    src={avatarImage} 
                    alt={currentUser.name} 
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  currentUser.name ? currentUser.name.charAt(0).toUpperCase() : 'U'
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setActiveSubTab('personal');
                  setTimeout(() => fileInputRef.current?.click(), 80);
                }}
                className="absolute inset-0 bg-black/60 rounded-2xl opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center text-[10px] font-bold text-white gap-1 backdrop-blur-xs cursor-pointer"
                title="Clique para alterar a foto de perfil"
              >
                <Camera className="w-5 h-5 text-indigo-300" />
                <span>Alterar</span>
              </button>

              {isGooglePhoto && (
                <div 
                  className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-slate-900 border border-white/20 flex items-center justify-center shadow-md z-10"
                  title="Foto sincronizada com a Conta Google"
                >
                  <svg className="w-3.5 h-3.5" viewBox="0 0 24 24">
                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/>
                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/>
                  </svg>
                </div>
              )}
            </div>

            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                  {currentUser.name}
                </h1>
                {isAdmin ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Admin Master
                  </span>
                ) : currentUser.subscriptionStatus === 'active' ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                    <Crown className="w-3.5 h-3.5 text-amber-400" />
                    Assinante PRO
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                    <Clock className="w-3.5 h-3.5" />
                    Período de Teste
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400">
                <span className="text-indigo-400 font-mono font-medium">
                  @{currentUser.username || currentUser.email.split('@')[0]}
                </span>
                <span>•</span>
                <span>{currentUser.email}</span>
                {currentUser.businessName && (
                  <>
                    <span>•</span>
                    <span className="text-slate-300 font-medium">{currentUser.businessName}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Quick Actions / Role Badges */}
          <div className="flex items-center gap-2 self-stretch sm:self-auto justify-end">
            {isAdmin && onOpenAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="px-3.5 py-2 rounded-xl bg-purple-500/20 hover:bg-purple-500/30 text-purple-200 border border-purple-500/40 text-xs font-bold transition flex items-center gap-1.5"
              >
                <ShieldCheck className="w-4 h-4 text-amber-300" />
                <span>Painel Admin</span>
              </button>
            )}

            {onOpenSubscription && (
              <button
                type="button"
                onClick={onOpenSubscription}
                className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-indigo-500 to-purple-500 hover:from-indigo-400 hover:to-purple-400 text-white text-xs font-bold shadow-lg shadow-indigo-500/25 transition flex items-center gap-1.5"
              >
                <Crown className="w-3.5 h-3.5 text-amber-300" />
                <span>Gerenciar Plano</span>
              </button>
            )}
          </div>
        </div>

        {/* Sub Navigation Tabs */}
        <div className="flex items-center gap-2 mt-8 pt-4 border-t border-white/10 overflow-x-auto scrollbar-none">
          <button
            type="button"
            onClick={() => setActiveSubTab('personal')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
              activeSubTab === 'personal'
                ? 'bg-indigo-500 text-white shadow-lg shadow-indigo-500/30'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <UserIcon className="w-4 h-4" />
            <span>Dados Pessoais & Perfil</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('password')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
              activeSubTab === 'password'
                ? 'bg-indigo-500 text-white shadow-lg shadow-indigo-500/30'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <KeyRound className="w-4 h-4" />
            <span>Alterar Minha Senha</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('subscription')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
              activeSubTab === 'subscription'
                ? 'bg-indigo-500 text-white shadow-lg shadow-indigo-500/30'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <Crown className="w-4 h-4" />
            <span>Minha Assinatura & Acesso</span>
          </button>
        </div>
      </div>

      {/* SUB-TAB 1: DADOS PESSOAIS */}
      {activeSubTab === 'personal' && (
        <div className="bg-slate-900/70 backdrop-blur-xl border border-white/10 rounded-3xl p-6 sm:p-8 space-y-6 shadow-xl animate-in fade-in">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <UserIcon className="w-5 h-5 text-indigo-400" />
              <span>Informações Cadastrais & Negócio 3D</span>
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Mantenha seus dados pessoais e de sua oficina de impressão 3D sempre atualizados.
            </p>
          </div>

          {personalSuccessMsg && (
            <div className="p-4 bg-emerald-500/10 border border-emerald-500/30 rounded-2xl text-emerald-300 text-xs font-medium flex items-center gap-2.5 animate-in fade-in">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
              <span>{personalSuccessMsg}</span>
            </div>
          )}

          {personalErrorMsg && (
            <div className="p-4 bg-rose-500/10 border border-rose-500/30 rounded-2xl text-rose-300 text-xs font-medium flex items-center gap-2.5 animate-in fade-in">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
              <span>{personalErrorMsg}</span>
            </div>
          )}

          <form onSubmit={handleSavePersonal} className="space-y-6">
            {/* Foto de Perfil da Conta Google */}
            <div className="p-5 rounded-2xl bg-white/[0.03] border border-white/10 space-y-4">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif"
                onChange={handleFileInputChange}
                className="hidden"
              />

              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className={`w-16 h-16 rounded-2xl border-2 overflow-hidden flex items-center justify-center shadow-md relative shrink-0 ${
                    avatarImage 
                      ? 'border-indigo-500/60 bg-slate-950 shadow-indigo-500/20' 
                      : `bg-gradient-to-tr ${currentAvatarBg} border-white/20 text-white font-black text-xl`
                  }`}>
                    {avatarImage ? (
                      <img
                        src={avatarImage}
                        alt="Foto de perfil"
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      currentUser.name ? currentUser.name.charAt(0).toUpperCase() : 'U'
                    )}

                    {/* Small button to change image directly on thumbnail */}
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={isProcessingImg}
                      className="absolute inset-0 bg-black/50 opacity-0 hover:opacity-100 transition-opacity flex items-center justify-center text-white cursor-pointer"
                      title="Clique para alterar a imagem"
                    >
                      {isProcessingImg ? (
                        <Loader2 className="w-5 h-5 animate-spin" />
                      ) : (
                        <Camera className="w-5 h-5" />
                      )}
                    </button>
                  </div>

                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-white">Foto de Perfil</span>
                      {isGooglePhoto ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-500/15 text-blue-300 border border-blue-500/30">
                          <svg className="w-3.5 h-3.5" viewBox="0 0 24 24">
                            <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                            <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                            <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/>
                            <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/>
                          </svg>
                          Conta Google Sincronizada
                        </span>
                      ) : avatarImage === '/logo.svg' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-purple-500/15 text-purple-300 border border-purple-500/30">
                          <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                          Logo ImprimeCusto 3D
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                          Iniciais do Nome
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400 max-w-md">
                      {isGooglePhoto 
                        ? 'Sua foto do Google está sincronizada. Se desejar, você pode alterá-la para outra imagem a qualquer momento.' 
                        : 'Sincronizada automaticamente com a conta Google, ou você pode carregar uma imagem personalizada do seu dispositivo.'}
                    </p>
                  </div>
                </div>

                {/* Small compact actions row */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isProcessingImg}
                    className="px-3 py-1.5 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/40 text-indigo-200 text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer shadow-xs"
                    title="Carregar uma nova imagem do computador ou celular"
                  >
                    {isProcessingImg ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-400" />
                    ) : (
                      <Camera className="w-3.5 h-3.5 text-indigo-400" />
                    )}
                    <span>Alterar Imagem</span>
                  </button>

                  {googlePhotoAvailable && avatarImage !== googlePhotoAvailable && (
                    <button
                      type="button"
                      onClick={handleUseGooglePhoto}
                      className="px-3 py-1.5 rounded-xl bg-blue-500/15 hover:bg-blue-500/25 border border-blue-500/30 text-blue-200 text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer"
                    >
                      <svg className="w-3.5 h-3.5" viewBox="0 0 24 24">
                        <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                        <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                        <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/>
                        <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/>
                      </svg>
                      <span>Usar Foto do Google</span>
                    </button>
                  )}

                  {isAdmin && (
                    <button
                      type="button"
                      onClick={handleSetAppLogo}
                      className="px-3 py-1.5 rounded-xl bg-purple-500/15 hover:bg-purple-500/25 border border-purple-500/30 text-purple-200 text-xs font-semibold transition flex items-center gap-1.5"
                      title="Definir a Logo oficial do ImprimeCusto 3D"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                      <span>Usar Logo Oficial</span>
                    </button>
                  )}

                  {avatarImage && (
                    <button
                      type="button"
                      onClick={handleRemovePhoto}
                      className="px-3 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 text-xs font-semibold transition flex items-center gap-1.5"
                      title="Utilizar iniciais com cor"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Usar Iniciais</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Avatar Color Chooser (para quando usar iniciais) */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2.5">
                Cor de Destaque para Iniciais / Tema
              </label>
              <div className="flex flex-wrap items-center gap-3">
                {AVATAR_COLORS.map(c => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setAvatarColor(c.id)}
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-bold transition-all ${
                      avatarColor === c.id
                        ? `${c.border} bg-white/10 text-white shadow-sm ring-2 ring-indigo-500/40`
                        : 'border-white/10 text-slate-400 hover:text-slate-200 hover:bg-white/5'
                    }`}
                  >
                    <span className={`w-3.5 h-3.5 rounded-full bg-gradient-to-tr ${c.bg}`} />
                    <span>{c.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              {/* Full Name */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                  Nome Completo <span className="text-rose-400">*</span>
                </label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={e => setName(e.target.value)}
                    placeholder="Ex: Administrador"
                    className="w-full text-xs font-medium rounded-xl border border-white/10 pl-10 pr-3.5 py-3 bg-white/[0.04] text-slate-100 placeholder-slate-500 focus:bg-slate-900 focus:border-indigo-400 focus:outline-none transition"
                  />
                </div>
              </div>

              {/* Username */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                  Nome de Usuário (Username) <span className="text-rose-400">*</span>
                </label>
                <div className="relative">
                  <AtSign className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={e => handleUsernameChange(e.target.value)}
                    placeholder="oficina_3d"
                    className="w-full text-xs font-mono font-medium rounded-xl border border-white/10 pl-10 pr-3.5 py-3 bg-white/[0.04] text-slate-100 placeholder-slate-500 focus:bg-slate-900 focus:border-indigo-400 focus:outline-none transition"
                  />
                </div>
                <span className="text-[10px] text-slate-500 mt-1 block">
                  Identificador único: @{username || 'seu_usuario'} (somente letras minúsculas, números, ponto e underline)
                </span>
              </div>

              {/* Email */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                  E-mail de Acesso <span className="text-rose-400">*</span>
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    placeholder="usuario@example.invalid"
                    className="w-full text-xs font-medium rounded-xl border border-white/10 pl-10 pr-3.5 py-3 bg-white/[0.04] text-slate-100 placeholder-slate-500 focus:bg-slate-900 focus:border-indigo-400 focus:outline-none transition"
                  />
                </div>
              </div>

              {/* Business Name */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                  Nome do Negócio / Marca 3D
                </label>
                <div className="relative">
                  <Building2 className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={businessName}
                    onChange={e => setBusinessName(e.target.value)}
                    placeholder="Ex: GS Print 3D Studio"
                    className="w-full text-xs font-medium rounded-xl border border-white/10 pl-10 pr-3.5 py-3 bg-white/[0.04] text-slate-100 placeholder-slate-500 focus:bg-slate-900 focus:border-indigo-400 focus:outline-none transition"
                  />
                </div>
              </div>

              {/* Phone / WhatsApp */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                  WhatsApp / Telefone de Contato
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    value={phone}
                    onChange={e => setPhone(e.target.value)}
                    placeholder="(11) 98765-4321"
                    className="w-full text-xs font-medium rounded-xl border border-white/10 pl-10 pr-3.5 py-3 bg-white/[0.04] text-slate-100 placeholder-slate-500 focus:bg-slate-900 focus:border-indigo-400 focus:outline-none transition"
                  />
                </div>
                <span className="text-[10px] text-slate-500 mt-1 block">
                  Usado para preenchimento rápido ao gerar propostas comerciais para clientes.
                </span>
              </div>

              {/* Account Role / Creation Date */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                  Nível de Acesso & Registro
                </label>
                <div className="p-3 bg-white/[0.02] border border-white/10 rounded-xl flex items-center justify-between text-xs">
                  <div>
                    <span className="text-slate-400 block text-[11px]">Tipo de Conta</span>
                    <span className="font-bold text-white">
                      {isAdmin ? 'Administrador Master' : 'Usuário Padrão'}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-slate-400 block text-[11px]">Membro Desde</span>
                    <span className="font-mono text-slate-300">
                      {new Date(currentUser.createdAt).toLocaleDateString('pt-BR')}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Bio / Description */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Bio / Descrição do Ateliê 3D
              </label>
              <div className="relative">
                <FileText className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                <textarea
                  rows={3}
                  value={bio}
                  onChange={e => setBio(e.target.value)}
                  placeholder="Conte um pouco sobre suas especialidades (action figures, peças técnicas, prototipagem rápida, etc.)"
                  className="w-full text-xs font-medium rounded-xl border border-white/10 pl-10 pr-3.5 py-2.5 bg-white/[0.04] text-slate-100 placeholder-slate-500 focus:bg-slate-900 focus:border-indigo-400 focus:outline-none transition"
                />
              </div>
            </div>

            {/* Submit Button */}
            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                className="px-6 py-3 bg-gradient-to-r from-indigo-500 to-purple-500 hover:from-indigo-400 hover:to-purple-400 text-white font-bold rounded-xl text-xs shadow-lg shadow-indigo-500/25 transition flex items-center gap-2"
              >
                <Save className="w-4 h-4" />
                <span>Salvar Alterações Pessoais</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* SUB-TAB 2: ALTERAÇÃO DE SENHA */}
      {activeSubTab === 'password' && (
        <div className="bg-slate-900/70 backdrop-blur-xl border border-white/10 rounded-3xl p-6 sm:p-8 space-y-6 shadow-xl animate-in fade-in">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-indigo-400" />
              <span>Alteração de Senha de Acesso</span>
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Defina uma nova senha forte para manter sua conta e seus orçamentos seguros.
            </p>
          </div>

          {passwordSuccessMsg && (
            <div className="p-4 bg-emerald-500/10 border border-emerald-500/30 rounded-2xl text-emerald-300 text-xs font-medium flex items-center gap-2.5 animate-in fade-in">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
              <span>{passwordSuccessMsg}</span>
            </div>
          )}

          {passwordErrorMsg && (
            <div className="p-4 bg-rose-500/10 border border-rose-500/30 rounded-2xl text-rose-300 text-xs font-medium flex items-center gap-2.5 animate-in fade-in">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
              <span>{passwordErrorMsg}</span>
            </div>
          )}

          <form onSubmit={handleChangePasswordSubmit} className="space-y-5 max-w-xl">
            {/* Current Password */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Senha Atual <span className="text-rose-400">*</span>
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showCurrentPass ? 'text' : 'password'}
                  required
                  value={currentPassword}
                  onChange={e => setCurrentPassword(e.target.value)}
                  placeholder="Digite sua senha atual"
                  className="w-full text-xs font-medium rounded-xl border border-white/10 pl-10 pr-10 py-3 bg-white/[0.04] text-slate-100 placeholder-slate-500 focus:bg-slate-900 focus:border-indigo-400 focus:outline-none transition"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrentPass(!showCurrentPass)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 p-1"
                >
                  {showCurrentPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <span className="text-[10px] text-slate-500 mt-1 block">
                Contas criadas via Google podem gerenciar a senha diretamente nas configurações da conta Google.
              </span>
            </div>

            {/* New Password */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Nova Senha <span className="text-rose-400">*</span>
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showNewPass ? 'text' : 'password'}
                  required
                  value={newPassword}
                  onChange={e => setNewPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  className="w-full text-xs font-medium rounded-xl border border-white/10 pl-10 pr-10 py-3 bg-white/[0.04] text-slate-100 placeholder-slate-500 focus:bg-slate-900 focus:border-indigo-400 focus:outline-none transition"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPass(!showNewPass)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 p-1"
                >
                  {showNewPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              {/* Password Strength Meter */}
              {newPassword && (
                <div className="mt-2 space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-400">Força da nova senha:</span>
                    <span className={`font-bold ${strength.textColor}`}>{strength.label}</span>
                  </div>
                  <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full ${strength.color} transition-all duration-300`}
                      style={{ width: `${(strength.score / 4) * 100}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Confirm New Password */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Confirmar Nova Senha <span className="text-rose-400">*</span>
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showConfirmPass ? 'text' : 'password'}
                  required
                  value={confirmPassword}
                  onChange={e => setConfirmPassword(e.target.value)}
                  placeholder="Repita a nova senha exatamente"
                  className="w-full text-xs font-medium rounded-xl border border-white/10 pl-10 pr-10 py-3 bg-white/[0.04] text-slate-100 placeholder-slate-500 focus:bg-slate-900 focus:border-indigo-400 focus:outline-none transition"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPass(!showConfirmPass)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 p-1"
                >
                  {showConfirmPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {confirmPassword && newPassword !== confirmPassword && (
                <span className="text-[10px] text-rose-400 mt-1 block">
                  As senhas não coincidem ainda.
                </span>
              )}
            </div>

            {/* Security Tips */}
            <div className="p-4 bg-white/[0.02] border border-white/10 rounded-2xl space-y-1.5 text-xs text-slate-400">
              <span className="font-bold text-slate-300 block">Recomendações para uma senha forte:</span>
              <ul className="list-disc list-inside space-y-0.5 text-[11px]">
                <li>Pelo menos 6 a 12 caracteres</li>
                <li>Misture letras maiúsculas, minúsculas e números</li>
                <li>Evite usar sequências fáceis como "123456" ou datas de nascimento</li>
              </ul>
            </div>

            <div className="pt-2 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  setCurrentPassword('');
                  setNewPassword('');
                  setConfirmPassword('');
                  setPasswordErrorMsg(null);
                  setPasswordSuccessMsg(null);
                }}
                className="px-4 py-2.5 bg-white/5 hover:bg-white/10 text-slate-400 hover:text-slate-200 text-xs font-medium rounded-xl transition"
              >
                Limpar Campos
              </button>

              <button
                type="submit"
                className="px-6 py-3 bg-gradient-to-r from-indigo-500 to-purple-500 hover:from-indigo-400 hover:to-purple-400 text-white font-bold rounded-xl text-xs shadow-lg shadow-indigo-500/25 transition flex items-center gap-2"
              >
                <KeyRound className="w-4 h-4" />
                <span>Confirmar & Alterar Senha</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* SUB-TAB 3: MINHA ASSINATURA & PLANO */}
      {activeSubTab === 'subscription' && (
        <div className="bg-slate-900/70 backdrop-blur-xl border border-white/10 rounded-3xl p-6 sm:p-8 space-y-6 shadow-xl animate-in fade-in">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Crown className="w-5 h-5 text-amber-400" />
              <span>{currentUser.subscriptionStatus === 'active' ? 'Gerenciamento da Assinatura Pro' : 'Status da Assinatura & Plano de Acesso'}</span>
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              {currentUser.subscriptionStatus === 'active'
                ? 'Consulte o status da sua assinatura, data de renovação, emita comprovantes e gerencie seu plano.'
                : 'Visualize os detalhes do seu plano contratado ou período de experimentação ativa.'}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Status Card */}
            <div className="p-5 bg-gradient-to-br from-indigo-950/40 via-purple-950/20 to-slate-900 border border-indigo-500/30 rounded-2xl space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs uppercase font-bold text-indigo-400 tracking-wider">Situação Atual</span>
                {currentUser.subscriptionStatus === 'active' ? (
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Plano Ativo & Regular
                  </span>
                ) : currentUser.subscriptionStatus === 'trial' ? (
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    Período de Teste
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-500/20 text-rose-300 border border-rose-500/30">
                    Acesso Expirado
                  </span>
                )}
              </div>

              <div className="text-2xl font-black text-white">
                {currentUser.subscriptionStatus === 'active'
                  ? `ImprimeCusto PRO (${currentUser.subscriptionPlan === 'annual' ? 'Plano Anual' : 'Plano Mensal'})`
                  : 'Plano Básico (Calculadora Liberada)'}
              </div>

              <p className="text-xs text-slate-300 leading-relaxed">
                {currentUser.subscriptionStatus === 'active'
                  ? 'Você possui acesso irrestrito a todas as ferramentas: precificação, cálculo de desgaste, custos de energia, propostas em PDF e WhatsApp e comparador de marketplaces.'
                  : 'Você está no período de teste com acesso liberado à Calculadora de Custos. Para desbloquear Análise de Concorrentes, Simulador de Marketplaces, Orçamentos Salvos e Configuração de Máquinas/Filamentos, ative o seu plano PRO.'}
              </p>

              {currentUser.subscriptionStatus === 'active' && currentUser.subscriptionEndsAt && (
                <div className="p-3 bg-black/40 rounded-xl border border-white/10 text-xs flex items-center justify-between">
                  <div>
                    <span className="text-slate-400 block text-[11px]">Vigência do Plano até:</span>
                    <span className="text-emerald-400 font-mono font-bold">
                      {new Date(currentUser.subscriptionEndsAt).toLocaleDateString('pt-BR')}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-slate-400 block text-[11px]">Gateway:</span>
                    <span className="text-slate-200 font-medium">Mercado Pago Oficial</span>
                  </div>
                </div>
              )}

              {currentUser.trialEndsAt && currentUser.subscriptionStatus === 'trial' && (
                <div className="p-3 bg-black/40 rounded-xl border border-white/10 text-xs">
                  <span className="text-slate-400 block text-[11px]">Expiração do Teste:</span>
                  <span className="text-amber-300 font-mono font-bold">
                    {new Date(currentUser.trialEndsAt).toLocaleString('pt-BR')}
                  </span>
                </div>
              )}
            </div>

            {/* Upgrade & Plan Features */}
            <div className="p-5 bg-white/[0.02] border border-white/10 rounded-2xl space-y-4 flex flex-col justify-between">
              <div className="space-y-3">
                <span className="text-xs uppercase font-bold text-slate-400 tracking-wider">Recursos Desbloqueados</span>
                <ul className="space-y-2 text-xs text-slate-300">
                  <li className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>Cálculo exato de gramatura, energia e desgaste</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>Taxas e comissões automáticas (Mercado Livre, Shopee, Pix)</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>Gerador de propostas comerciais para WhatsApp</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>Radar de concorrentes e histórico de orçamentos</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>Backup em nuvem e exportação de orçamentos</span>
                  </li>
                </ul>
              </div>

              {onOpenSubscription && (
                <button
                  type="button"
                  onClick={onOpenSubscription}
                  className="w-full py-3 bg-gradient-to-r from-indigo-500 to-purple-500 hover:from-indigo-400 hover:to-purple-400 text-white font-bold rounded-xl text-xs shadow-lg shadow-indigo-500/25 transition flex items-center justify-center gap-2"
                >
                  <Crown className="w-4 h-4 text-amber-300" />
                  <span>{currentUser.subscriptionStatus === 'active' ? 'Abrir Painel de Gerenciamento do Plano' : 'Fazer Upgrade para o Plano PRO'}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
