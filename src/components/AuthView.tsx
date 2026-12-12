import { configuredAdminEmail } from '../lib/firebase';
import React, { useState } from 'react';
import { 
  Lock, 
  Mail, 
  User, 
  Eye, 
  EyeOff, 
  ArrowRight, 
  CheckCircle2, 
  AlertCircle, 
  Sparkles, 
  Layers, 
  KeyRound, 
  Store,
  ExternalLink,
  ChevronLeft,
  Copy,
  Check,
  Info,
  Loader2,
  Crown
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { UserAccount } from '../types';
import { 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  signInWithPopup, 
  sendPasswordResetEmail 
} from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import { saveUserProfile, fetchUserProfile } from '../services/firestoreService';

interface AuthViewProps {
  users: UserAccount[];
  onLogin: (user: UserAccount) => void;
  onRegister: (newUser: UserAccount) => void;
}

type AuthMode = 'login' | 'register' | 'forgot';

export const AuthView: React.FC<AuthViewProps> = ({
  onLogin,
  onRegister,
}) => {
  const [mode, setMode] = useState<AuthMode>('login');

  // Form Fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [name, setName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // States
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [resetSentEmail, setResetSentEmail] = useState<string | null>(null);
  const [unauthorizedDomain, setUnauthorizedDomain] = useState<string | null>(null);
  const [copiedDomain, setCopiedDomain] = useState(false);

  // Password strength calculation
  const getPasswordStrength = (pass: string) => {
    if (!pass) return { score: 0, label: '', color: 'bg-slate-700' };
    let score = 0;
    if (pass.length >= 6) score += 1;
    if (pass.length >= 8) score += 1;
    if (/[A-Z]/.test(pass) && /[a-z]/.test(pass)) score += 1;
    if (/[0-9]/.test(pass) || /[^A-Za-z0-9]/.test(pass)) score += 1;

    switch (score) {
      case 1:
        return { score: 1, label: 'Muito fraca', color: 'bg-rose-500' };
      case 2:
        return { score: 2, label: 'Fraca', color: 'bg-amber-500' };
      case 3:
        return { score: 3, label: 'Boa', color: 'bg-blue-500' };
      case 4:
      default:
        return { score: 4, label: 'Excelente e segura', color: 'bg-emerald-500' };
    }
  };

  const strength = getPasswordStrength(password);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      setError('Por favor, preencha todos os campos.');
      return;
    }

    setIsSubmitting(true);
    try {
      const userCred = await signInWithEmailAndPassword(auth, cleanEmail, password);
      const fbUser = userCred.user;
      const uid = fbUser.uid;

      let profile: UserAccount | null = null;
      try {
        profile = await fetchUserProfile(uid);
      } catch (profileErr) {
        console.warn('fetchUserProfile notice:', profileErr);
      }

      if (!profile) {
        const isMaster = fbUser.emailVerified === true && cleanEmail === configuredAdminEmail;
        profile = {
          id: uid,
          name: fbUser.displayName || cleanEmail.split('@')[0],
          email: cleanEmail,
          avatarUrl: fbUser.photoURL || undefined,
          createdAt: new Date().toISOString(),
          lastLogin: new Date().toISOString(),
          subscriptionStatus: isMaster ? 'active' : 'trial',
          role: isMaster ? 'admin' : 'user',
          trialEndsAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
        };
      } else {
        profile.lastLogin = new Date().toISOString();
      }

      const saveRes = await saveUserProfile(profile);
      if (!saveRes.ok && !saveRes.skipped) {
        console.warn('saveUserProfile notice on login:', saveRes.error);
      }

      confetti({ particleCount: 60, spread: 60, origin: { y: 0.8 } });
      onLogin(profile);
    } catch (fbAuthErr: any) {
      const code = String(fbAuthErr?.code || '');
      if (code === 'auth/user-not-found' || code === 'auth/invalid-credential') {
        setError('E-mail ou senha incorretos. Verifique suas credenciais.');
      } else if (code === 'auth/wrong-password') {
        setError('Senha incorreta. Tente novamente ou redefina sua senha.');
      } else if (code === 'auth/too-many-requests') {
        setError('Muitas tentativas. Aguarde alguns instantes e tente novamente.');
      } else if (code === 'auth/operation-not-allowed') {
        setError('O método de login por E-mail/Senha precisa estar ativado no Firebase Authentication ou utilize o login com o Google.');
      } else {
        setError('Erro ao autenticar no Firebase: ' + (fbAuthErr?.message || 'Verifique seus dados.'));
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!name.trim() || !cleanEmail || !password) {
      setError('Por favor, preencha todos os campos obrigatórios.');
      return;
    }

    if (password.length < 6) {
      setError('A senha deve conter no mínimo 6 caracteres.');
      return;
    }

    if (password !== confirmPassword) {
      setError('As senhas digitadas não coincidem. Verifique e tente novamente.');
      return;
    }

    setIsSubmitting(true);
    try {
      const userCred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
      const fbUser = userCred.user;
      const uid = fbUser.uid;
      const now = Date.now();
      const trialEndsAt = new Date(now + 24 * 60 * 60 * 1000).toISOString();
      const isMaster = fbUser.emailVerified === true && cleanEmail === configuredAdminEmail;

      const newUser: UserAccount = {
        id: uid,
        name: name.trim(),
        email: cleanEmail,
        businessName: businessName.trim() || undefined,
        createdAt: new Date(now).toISOString(),
        lastLogin: new Date(now).toISOString(),
        subscriptionStatus: isMaster ? 'active' : 'trial',
        role: isMaster ? 'admin' : 'user',
        trialEndsAt,
      };

      const saveRes = await saveUserProfile(newUser);
      if (!saveRes.ok && !saveRes.skipped) {
        console.warn('Persistência Firestore no cadastro:', saveRes.error);
      }

      confetti({ particleCount: 100, spread: 70, origin: { y: 0.7 } });
      onRegister(newUser);
    } catch (fbErr: any) {
      const code = String(fbErr?.code || '');
      if (code === 'auth/email-already-in-use') {
        setError('Já existe uma conta registrada com este e-mail. Faça login ou utilize a recuperação de senha.');
      } else if (code === 'auth/weak-password') {
        setError('A senha é muito fraca. Utilize pelo menos 6 caracteres.');
      } else if (code === 'auth/operation-not-allowed') {
        setError('Cadastro por E-mail/Senha não está habilitado no Firebase Authentication. Utilize "Continuar com Google" ou habilite o provedor no Console.');
      } else {
        setError('Erro ao criar conta no Firebase: ' + (fbErr?.message || 'Tente novamente.'));
      }
    } finally {
      setIsSubmitting(false);
    }
  };


  const handleGoogleSignIn = async () => {
    setError(null);
    setUnauthorizedDomain(null);
    setIsSubmitting(true);
    try {
      const result = await signInWithPopup(auth, googleAuthProvider);
      const fbUser = result.user;
      const uid = fbUser.uid;
      const cleanEmail = (fbUser.email || '').toLowerCase();
      const googlePhoto = fbUser.photoURL || undefined;

      let profile: UserAccount | null = null;
      try {
        profile = await fetchUserProfile(uid);
      } catch (profileErr) {
        console.warn('Aviso ao carregar perfil remoto do Google User:', profileErr);
      }

      if (!profile) {
        const isMaster = fbUser.emailVerified === true && cleanEmail === configuredAdminEmail;
        profile = {
          id: uid,
          name: fbUser.displayName || cleanEmail.split('@')[0] || 'Usuário 3D',
          email: cleanEmail,
          avatarUrl: googlePhoto,
          createdAt: new Date().toISOString(),
          lastLogin: new Date().toISOString(),
          subscriptionStatus: isMaster ? 'active' : 'trial',
          role: isMaster ? 'admin' : 'user',
          trialEndsAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
        };
      } else {
        // Se o usuário já possui perfil, atualiza foto do Google se disponível
        if (googlePhoto) {
          profile.avatarUrl = googlePhoto;
        }
        if (fbUser.displayName && (!profile.name || profile.name === 'Usuário 3D')) {
          profile.name = fbUser.displayName;
        }
      }
      profile.lastLogin = new Date().toISOString();
      try {
        await saveUserProfile(profile);
      } catch (saveErr) {
        console.warn('Aviso ao persistir perfil na nuvem:', saveErr);
      }

      confetti({ particleCount: 70, spread: 60, origin: { y: 0.8 } });
      onLogin(profile);
    } catch (err: any) {
      console.warn('Google Sign-In Notice:', err);
      const code = String(err.code || '');
      const msg = String(err.message || '');

      if (code === 'auth/unauthorized-domain' || msg.includes('unauthorized domain') || msg.includes('not authorized')) {
        const host = window.location.hostname;
        setUnauthorizedDomain(host);
        setError(`O domínio "${host}" precisa ser cadastrado em 'Domínios Autorizados' no Firebase Console.`);
      } else if (code === 'auth/popup-blocked') {
        setError('A janela pop-up do Google foi bloqueada pelo navegador. Permita pop-ups para esta página ou acesse com seu e-mail e senha.');
      } else if (code === 'auth/operation-not-allowed') {
        setError('O provedor de login do Google precisa ser ativado no Firebase Console (Authentication > Sign-in method > Google).');
      } else if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setError('A janela de login do Google foi fechada antes de concluir.');
      } else {
        setError('Falha no login com Google: ' + (err.message || 'Tente novamente.'));
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setError('Informe seu e-mail cadastrado.');
      return;
    }

    setIsSubmitting(true);
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      setResetSentEmail(cleanEmail);
      setSuccessMessage('Se o e-mail estiver cadastrado no Firebase Authentication, um link oficial de redefinição foi enviado. Verifique sua caixa de entrada e spam.');
    } catch (err: any) {
      const code = String(err?.code || '');
      if (code === 'auth/invalid-email') {
        setError('Endereço de e-mail inválido.');
      } else if (code === 'auth/too-many-requests') {
        setError('Muitas solicitações recentes. Aguarde alguns minutos e tente novamente.');
      } else {
        setError('Não foi possível enviar o e-mail de redefinição: ' + (err?.message || 'Verifique a configuração do Firebase Authentication.'));
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-black text-white flex flex-col justify-center items-center px-4 py-8 relative overflow-hidden">
      {/* Ambient background glow orbs */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-indigo-600/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-10 right-10 w-80 h-80 bg-purple-600/5 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute top-10 left-10 w-72 h-72 bg-blue-600/5 rounded-full blur-3xl pointer-events-none" />

      {/* Main Container */}
      <div className="w-full max-w-md relative z-10 space-y-6">
        
        {/* Brand Header */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-tr from-indigo-500 via-indigo-600 to-purple-500 shadow-xl shadow-indigo-500/25 border border-white/20 mb-1">
            <svg className="w-8 h-8 text-white fill-current" viewBox="0 0 24 24">
              <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </div>
          <h1 className="text-3xl font-black tracking-tight text-white">
            Imprime<span className="text-indigo-400">Custo</span> <span className="text-xs bg-indigo-500/20 text-indigo-300 font-semibold px-2.5 py-0.5 rounded-full border border-indigo-500/30">3D</span>
          </h1>
          <p className="text-xs text-slate-400 max-w-xs mx-auto">
            Plataforma de Precificação Estratégica & Inteligência de Mercado para Impressão 3D
          </p>
        </div>

        {/* Frosted Glass Auth Card */}
        <div className="bg-white/[0.04] backdrop-blur-2xl rounded-3xl p-6 sm:p-8 border border-white/10 shadow-2xl shadow-black/60 relative">
          
          {/* Top Mode Selector (only show for login & register) */}
          {(mode === 'login' || mode === 'register') && (
            <div className="grid grid-cols-2 p-1 bg-white/[0.03] rounded-2xl border border-white/10 mb-6 backdrop-blur-md">
              <button
                type="button"
                onClick={() => { setMode('login'); setError(null); }}
                className={`py-2 text-xs font-bold rounded-xl transition-all ${
                  mode === 'login'
                    ? 'bg-gradient-to-r from-indigo-500 to-purple-500 text-white shadow-md shadow-indigo-500/20'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Acessar Conta
              </button>
              <button
                type="button"
                onClick={() => { setMode('register'); setError(null); }}
                className={`py-2 text-xs font-bold rounded-xl transition-all ${
                  mode === 'register'
                    ? 'bg-gradient-to-r from-indigo-500 to-purple-500 text-white shadow-md shadow-indigo-500/20'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Criar Nova Conta
              </button>
            </div>
          )}

          {/* Domain Authorization Guidance Alert */}
          {unauthorizedDomain && (
            <div className="mb-4 p-4 bg-amber-500/10 border border-amber-500/30 rounded-2xl space-y-3 text-xs text-amber-200 animate-in fade-in">
              <div className="flex items-center gap-2 font-bold text-amber-300">
                <AlertCircle className="w-4 h-4 shrink-0 text-amber-400" />
                <span>Por que o login com o Google falhou neste domínio?</span>
              </div>
              <p className="text-[11px] leading-relaxed text-amber-200/90">
                Por política de segurança do Google (OAuth), qualquer domínio novo (como este endereço direto do Cloud Run) <strong>precisa ser autorizado manualmente</strong> no Firebase Console antes que o Google permita o login via pop-up.
              </p>
              
              <div className="space-y-2 pt-1">
                <div className="text-[10px] font-bold text-amber-400 uppercase tracking-wider">
                  Copie o domínio atual para adicionar ao Firebase:
                </div>
                <div className="flex items-center gap-2 bg-black/80 p-2 rounded-xl border border-amber-500/30">
                  <span className="font-mono text-[11px] text-amber-300 truncate flex-1">{unauthorizedDomain}</span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(unauthorizedDomain);
                      setCopiedDomain(true);
                      setTimeout(() => setCopiedDomain(false), 3000);
                    }}
                    className="px-2.5 py-1 bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 font-bold rounded-lg text-[10px] transition shrink-0"
                  >
                    {copiedDomain ? '✓ Copiado!' : 'Copiar Domínio'}
                  </button>
                </div>
              </div>

              <div className="pt-2 flex flex-col sm:flex-row gap-2 items-stretch sm:items-center justify-between border-t border-amber-500/20">
                <a
                  href="https://console.firebase.google.com/project/SEU-PROJETO/authentication/settings"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold text-[11px] transition shadow-xs w-full"
                >
                  <span>Abrir Domínios Autorizados no Firebase Console ↗</span>
                </a>
              </div>
            </div>
          )}

          {/* Feedback Messages */}
          {error && (
            <div className="mb-4 p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl text-rose-300 text-xs flex items-center gap-2 animate-in fade-in">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          {successMessage && (
            <div className="mb-4 p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-emerald-300 text-xs flex items-center gap-2 animate-in fade-in">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
              <span>{successMessage}</span>
            </div>
          )}

          {/* MODE 1: LOGIN */}
          {mode === 'login' && (
            <div className="space-y-4">
              {/* Google 1-Click Login */}
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={isSubmitting}
                className="w-full py-2.5 px-4 bg-white hover:bg-slate-100 text-slate-800 text-xs font-bold rounded-xl transition shadow flex items-center justify-center gap-2.5 border border-slate-200 cursor-pointer disabled:opacity-50"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                </svg>
                <span>Entrar com o Google</span>
              </button>


              <div className="flex items-center gap-3 my-2">
                <div className="flex-1 h-px bg-white/10" />
                <span className="text-[11px] font-medium text-slate-400">ou com e-mail e senha</span>
                <div className="flex-1 h-px bg-white/10" />
              </div>

              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">E-mail Cadastrado</label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={e => setEmail(e.target.value)}
                      placeholder="seu.email@exemplo.com"
                      className="w-full text-xs font-medium rounded-xl border border-white/10 pl-10 pr-3.5 py-3 bg-white/[0.04] text-slate-100 placeholder-slate-500 focus:bg-slate-900/90 focus:border-indigo-400 focus:outline-none transition"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-slate-300">Sua Senha</label>
                    <button
                      type="button"
                      onClick={() => { setMode('forgot'); setError(null); setSuccessMessage(null); }}
                      className="text-[11px] font-semibold text-indigo-400 hover:text-indigo-300 hover:underline transition"
                    >
                      Esqueceu a senha?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={e => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full text-xs font-medium rounded-xl border border-white/10 pl-10 pr-10 py-3 bg-white/[0.04] text-slate-100 placeholder-slate-500 focus:bg-slate-900/90 focus:border-indigo-400 focus:outline-none transition"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-3 text-slate-400 hover:text-slate-200"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-3 px-4 bg-gradient-to-r from-indigo-500 to-purple-500 hover:from-indigo-400 hover:to-purple-400 disabled:opacity-50 text-white text-xs font-bold rounded-xl shadow-lg shadow-indigo-500/25 transition-all flex items-center justify-center gap-2 mt-2"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-white" />
                      <span>Conectando ao Firebase...</span>
                    </>
                  ) : (
                    <>
                      <span>Acessar Ferramenta</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>
            </div>
          )}

          {/* MODE 2: REGISTER */}
          {mode === 'register' && (
            <div className="space-y-3.5">
              {/* Google 1-Click Login / Register */}
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={isSubmitting}
                className="w-full py-2.5 px-4 bg-white hover:bg-slate-100 text-slate-800 text-xs font-bold rounded-xl transition shadow flex items-center justify-center gap-2.5 border border-slate-200 cursor-pointer disabled:opacity-50"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                </svg>
                <span>Cadastrar com o Google</span>
              </button>

              <div className="flex items-center gap-3 my-1">
                <div className="flex-1 h-px bg-white/10" />
                <span className="text-[11px] font-medium text-slate-400">ou preencha os dados</span>
                <div className="flex-1 h-px bg-white/10" />
              </div>

              <form onSubmit={handleRegisterSubmit} className="space-y-3.5">

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Nome Completo *</label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={e => setName(e.target.value)}
                      placeholder="Ex: Administrador"
                      className="w-full text-xs font-medium rounded-xl border border-white/10 pl-10 pr-3.5 py-2.5 bg-white/[0.04] text-slate-100 placeholder-slate-500 focus:bg-slate-900/90 focus:border-indigo-400 focus:outline-none transition"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Nome da Oficina / Loja 3D (opcional)</label>
                  <div className="relative">
                    <Store className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                    <input
                      type="text"
                      value={businessName}
                      onChange={e => setBusinessName(e.target.value)}
                      placeholder="Ex: GS Print 3D"
                      className="w-full text-xs font-medium rounded-xl border border-white/10 pl-10 pr-3.5 py-2.5 bg-white/[0.04] text-slate-100 placeholder-slate-500 focus:bg-slate-900/90 focus:border-indigo-400 focus:outline-none transition"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">E-mail *</label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={e => setEmail(e.target.value)}
                      placeholder="seu.email@exemplo.com"
                      className="w-full text-xs font-medium rounded-xl border border-white/10 pl-10 pr-3.5 py-2.5 bg-white/[0.04] text-slate-100 placeholder-slate-500 focus:bg-slate-900/90 focus:border-indigo-400 focus:outline-none transition"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Definir Senha *</label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={e => setPassword(e.target.value)}
                      placeholder="Mínimo 6 caracteres"
                      className="w-full text-xs font-medium rounded-xl border border-white/10 pl-10 pr-10 py-2.5 bg-white/[0.04] text-slate-100 placeholder-slate-500 focus:bg-slate-900/90 focus:border-indigo-400 focus:outline-none transition"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-200"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {/* Password Strength Indicator */}
                  {password && (
                    <div className="mt-1.5 space-y-1">
                      <div className="flex gap-1 h-1">
                        {[1, 2, 3, 4].map(idx => (
                          <div
                            key={idx}
                            className={`flex-1 rounded-full transition-all ${
                              idx <= strength.score ? strength.color : 'bg-white/10'
                            }`}
                          />
                        ))}
                      </div>
                      <span className="text-[10px] text-slate-400">
                        Força: <strong className="text-slate-200">{strength.label}</strong>
                      </span>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Confirmar Senha *</label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      required
                      value={confirmPassword}
                      onChange={e => setConfirmPassword(e.target.value)}
                      placeholder="Repita a senha"
                      className="w-full text-xs font-medium rounded-xl border border-white/10 pl-10 pr-10 py-2.5 bg-white/[0.04] text-slate-100 placeholder-slate-500 focus:bg-slate-900/90 focus:border-indigo-400 focus:outline-none transition"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-200"
                    >
                      {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-3 px-4 bg-gradient-to-r from-indigo-500 to-purple-500 hover:from-indigo-400 hover:to-purple-400 disabled:opacity-50 text-white text-xs font-bold rounded-xl shadow-lg shadow-indigo-500/25 transition-all flex items-center justify-center gap-2 mt-3"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-white" />
                      <span>Criando conta no Firebase...</span>
                    </>
                  ) : (
                    <>
                      <span>Cadastrar & Acessar Ferramenta</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>
            </div>
          )}

          {/* MODE 3: FORGOT PASSWORD */}
          {mode === 'forgot' && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-indigo-300 mb-1">
                <button
                  type="button"
                  onClick={() => { setMode('login'); setError(null); setResetSentEmail(null); }}
                  className="p-1 hover:bg-white/10 rounded-lg text-slate-400 hover:text-white transition"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <h3 className="font-bold text-sm text-white">Recuperação de Acesso & Senha</h3>
              </div>

              {/* Informative explanation banner */}
              <div className="p-3.5 bg-indigo-500/10 border border-indigo-500/30 rounded-2xl space-y-1.5">
                <div className="flex items-center gap-2 text-indigo-300 text-xs font-bold">
                  <Info className="w-4 h-4 shrink-0 text-indigo-400" />
                  <span>Redefinição Segura via Firebase Authentication</span>
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  Informe o e-mail da sua conta para receber o link oficial de redefinição de senha diretamente pelo Firebase. Caso acesse com conta Google, utilize o botão &quot;Continuar com Google&quot;.
                </p>
              </div>

              {!resetSentEmail ? (
                <form onSubmit={handleForgotSubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">E-mail Cadastrado</label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={e => setEmail(e.target.value)}
                        placeholder="seu.email@exemplo.com"
                        className="w-full text-xs font-medium rounded-xl border border-white/10 pl-10 pr-3.5 py-3 bg-white/[0.04] text-slate-100 placeholder-slate-500 focus:bg-slate-900/90 focus:border-indigo-400 focus:outline-none transition"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full py-3 px-4 bg-gradient-to-r from-indigo-500 to-purple-500 hover:from-indigo-400 hover:to-purple-400 text-white text-xs font-bold rounded-xl shadow-lg shadow-indigo-500/25 transition-all flex items-center justify-center gap-2 disabled:opacity-60"
                  >
                    {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
                    <span>{isSubmitting ? 'Enviando link...' : 'Enviar Link de Redefinição'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => { setMode('login'); setError(null); }}
                    className="w-full text-center text-xs text-slate-400 hover:text-white py-1"
                  >
                    Voltar para tela de login
                  </button>
                </form>
              ) : (
                <div className="space-y-4 animate-in fade-in">
                  <div className="p-4 bg-emerald-950/40 border border-emerald-500/30 rounded-2xl backdrop-blur-md space-y-2.5">
                    <div className="flex items-center gap-2 text-emerald-300 text-xs font-bold">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      <span>Solicitação enviada</span>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      Verifique a caixa de entrada e a pasta de spam de <strong className="text-white font-mono">{resetSentEmail}</strong> para redefinir sua senha pelo link oficial do Firebase.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => { setResetSentEmail(null); setMode('login'); setError(null); }}
                    className="w-full py-2.5 bg-white/10 hover:bg-white/15 text-white font-bold rounded-xl text-xs transition"
                  >
                    Voltar para Login
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Benefits ribbon */}
        <div className="grid grid-cols-3 gap-3 text-center text-[11px] text-slate-400 pt-2">
          <div className="flex flex-col items-center gap-1">
            <Sparkles className="w-4 h-4 text-amber-400" />
            <span>Precificação Precisa</span>
          </div>
          <div className="flex flex-col items-center gap-1">
            <Layers className="w-4 h-4 text-indigo-400" />
            <span>Catálogo em Nuvem</span>
          </div>
          <div className="flex flex-col items-center gap-1">
            <Store className="w-4 h-4 text-indigo-400" />
            <span>Shopee & ML 2026</span>
          </div>
        </div>

      </div>
    </div>
  );
};
