import React, { useEffect, useRef, useState } from 'react';
import {
  Sparkles,
  Eye,
  EyeOff,
  ArrowRight,
  ArrowLeft,
  AlertTriangle,
  Loader2,
  ShieldCheck,
  CheckCircle2,
  User,
  AtSign,
  Phone,
  Lock,
  KeyRound,
  Fingerprint,
} from 'lucide-react';
import { AuthSession, MfaPendingChallenge, PublicRoute } from '../../types/salon';
import {
  PortalArea,
  completeMfaTotpChallenge,
  formatWhatsAppNumber,
  normalizeUsername,
  requestPasswordResetWithSupabase,
  requestProfessionalSignupWithSupabase,
  signInPortalWithSupabase,
  signInWithPasskeyPortal,
  signOutSupabaseSession,
  signUpClientWithSupabase,
} from '../../utils/supabaseAuth';
import { LoginCinematicBackdrop } from './LoginCinematicBackdrop';

interface PortalAuthViewProps {
  mode: 'entrar-cliente' | 'entrar-profissional' | 'entrar-admin';
  denialReason: string | null;
  pendingMfaChallenge?: MfaPendingChallenge | null;
  onClearPendingMfa?: () => void;
  onClearDenial: () => void;
  onAuthenticate: (session: AuthSession) => void;
  onBackPublic: (route?: PublicRoute) => void;
}

type AuthSubMode = 'entrar' | 'cadastrar' | 'esqueci';

const PANEL_LABELS: Record<PortalAuthViewProps['mode'], string> = {
  'entrar-cliente': 'Área do Cliente',
  'entrar-profissional': 'Área Profissional',
  'entrar-admin': 'Área Administrativa',
};

const MODE_TO_AREA: Record<PortalAuthViewProps['mode'], PortalArea> = {
  'entrar-cliente': 'client',
  'entrar-profissional': 'professional',
  'entrar-admin': 'admin',
};

export const PortalAuthView: React.FC<PortalAuthViewProps> = ({
  mode,
  denialReason,
  pendingMfaChallenge = null,
  onClearPendingMfa,
  onClearDenial,
  onAuthenticate,
  onBackPublic,
}) => {
  const isClient = mode === 'entrar-cliente';
  const isProfessional = mode === 'entrar-profissional';

  const [subMode, setSubMode] = useState<AuthSubMode>('entrar');

  // Client-specific simplified state
  const [username, setUsername] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // General / Professional / Admin state
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // MFA TOTP challenge state
  const [mfaChallenge, setMfaChallenge] = useState<MfaPendingChallenge | null>(
    pendingMfaChallenge
  );
  const [selectedMfaFactorId, setSelectedMfaFactorId] = useState(
    pendingMfaChallenge?.factors[0]?.id ?? ''
  );
  const [totpCode, setTotpCode] = useState('');

  // Passkey trigger state
  const [isPasskeyBusy, setIsPasskeyBusy] = useState(false);

  // Optional Cloudflare Turnstile widget when VITE_TURNSTILE_SITE_KEY is configured
  const turnstileSiteKey =
    (typeof window !== 'undefined' && (window as unknown as Record<string, string>).__TURNSTILE_SITE_KEY__) ||
    (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined) ||
    '';
  const [turnstileToken, setTurnstileToken] = useState('');
  const turnstileContainerRef = useRef<HTMLDivElement | null>(null);
  const turnstileWidgetIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (pendingMfaChallenge) {
      setMfaChallenge(pendingMfaChallenge);
      setSelectedMfaFactorId(pendingMfaChallenge.factors[0]?.id ?? '');
      setTotpCode('');
      setAuthError(null);
    }
  }, [pendingMfaChallenge]);

  useEffect(() => {
    setUsername('');
    setWhatsapp('');
    setConfirmPassword('');
    setShowConfirmPassword(false);
    setLoginIdentifier('');
    setEmail('');
    setPassword('');
    setFullName('');
    setSpecialty('');
    setShowPassword(false);
    setAuthError(null);
    setSuccessNotice(null);
    setTurnstileToken('');
    setIsSubmitting(false);
    setSubMode('entrar');
    if (!pendingMfaChallenge) {
      setMfaChallenge(null);
      setSelectedMfaFactorId('');
      setTotpCode('');
    }
  }, [mode, pendingMfaChallenge]);

  useEffect(() => {
    if (!turnstileSiteKey || !isClient || subMode !== 'cadastrar') {
      setTurnstileToken('');
      return;
    }

    let cancelled = false;
    const renderWidget = () => {
      if (cancelled || !turnstileContainerRef.current) return;
      const win = window as unknown as {
        turnstile?: {
          render: (
            el: HTMLElement,
            opts: {
              sitekey: string;
              theme?: 'dark' | 'light' | 'auto';
              callback: (token: string) => void;
              'expired-callback': () => void;
              'error-callback': () => void;
            }
          ) => string;
          remove?: (id: string) => void;
        };
      };
      if (!win.turnstile) return;
      if (turnstileWidgetIdRef.current && win.turnstile.remove) {
        try {
          win.turnstile.remove(turnstileWidgetIdRef.current);
        } catch {
          // ignore
        }
      }
      turnstileWidgetIdRef.current = win.turnstile.render(turnstileContainerRef.current, {
        sitekey: turnstileSiteKey,
        theme: 'dark',
        callback: (token: string) => setTurnstileToken(token),
        'expired-callback': () => setTurnstileToken(''),
        'error-callback': () => setTurnstileToken(''),
      });
    };

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[data-turnstile-api="true"]'
    );
    if ((window as unknown as { turnstile?: unknown }).turnstile) {
      renderWidget();
    } else if (existingScript) {
      existingScript.addEventListener('load', renderWidget, { once: true });
    } else {
      const script = document.createElement('script');
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.async = true;
      script.defer = true;
      script.setAttribute('data-turnstile-api', 'true');
      script.addEventListener('load', renderWidget, { once: true });
      document.head.appendChild(script);
    }

    return () => {
      cancelled = true;
      const win = window as unknown as { turnstile?: { remove?: (id: string) => void } };
      if (turnstileWidgetIdRef.current && win.turnstile?.remove) {
        try {
          win.turnstile.remove(turnstileWidgetIdRef.current);
        } catch {
          // ignore
        }
        turnstileWidgetIdRef.current = null;
      }
    };
  }, [turnstileSiteKey, isClient, subMode]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    setAuthError(null);
    setSuccessNotice(null);
    onClearDenial();
    setIsSubmitting(true);

    try {
      const targetArea = MODE_TO_AREA[mode];

      // -------------------------------------------------------------
      // 1. LOGIN
      // -------------------------------------------------------------
      if (subMode === 'entrar') {
        const identifier = isClient ? (loginIdentifier || username).trim() : email.trim();
        const result = await signInPortalWithSupabase(targetArea, identifier, password);

        if (!result.ok) {
          if (result.code === 'MFA_REQUIRED') {
            setMfaChallenge(result.mfaContext);
            setSelectedMfaFactorId(result.mfaContext.factors[0]?.id ?? '');
            setTotpCode('');
            setAuthError(null);
            return;
          }
          setAuthError(result.message);
          return;
        }

        onAuthenticate(result.session);
        return;
      }

      // -------------------------------------------------------------
      // 2. CADASTRO
      // -------------------------------------------------------------
      if (subMode === 'cadastrar') {
        // CLIENTE: Nome completo, Usuário, WhatsApp, Senha, Confirmação de Senha
        if (isClient) {
          if (turnstileSiteKey && !turnstileToken) {
            setAuthError('Conclua a verificação de segurança antes de criar sua conta.');
            return;
          }

          const result = await signUpClientWithSupabase({
            fullName,
            username,
            whatsapp,
            password,
            confirmPassword,
            turnstileToken: turnstileToken || undefined,
          });

          if (!result.ok) {
            setAuthError(result.message);
            const win = window as unknown as { turnstile?: { reset?: (id: string) => void } };
            if (turnstileWidgetIdRef.current && win.turnstile?.reset) {
              try {
                win.turnstile.reset(turnstileWidgetIdRef.current);
              } catch {
                // ignore
              }
              setTurnstileToken('');
            }
            return;
          }

          onAuthenticate(result.session);
          return;
        }

        // PROFISSIONAL: Solicitação de cadastro com validação diretiva
        if (isProfessional) {
          const res = await requestProfessionalSignupWithSupabase(
            email,
            password,
            fullName,
            specialty
          );
          if (!res.ok) {
            setAuthError(res.message);
            return;
          }
          setSuccessNotice(res.message);
          setSubMode('entrar');
          setPassword('');
          return;
        }
      }

      // -------------------------------------------------------------
      // 3. RECUPERAR SENHA
      // -------------------------------------------------------------
      if (subMode === 'esqueci') {
        const identifier = isClient ? (loginIdentifier || username).trim() : email.trim();
        const res = await requestPasswordResetWithSupabase(identifier);
        setSuccessNotice(res.message);
        setSubMode('entrar');
        return;
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyMfaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mfaChallenge || isSubmitting) return;
    setAuthError(null);
    onClearDenial();
    setIsSubmitting(true);

    try {
      const targetArea = mfaChallenge.targetArea || MODE_TO_AREA[mode];
      const factorId = selectedMfaFactorId || mfaChallenge.factors[0]?.id || '';
      const result = await completeMfaTotpChallenge(factorId, totpCode, targetArea);

      if (!result.ok) {
        setAuthError(result.message);
        return;
      }

      setMfaChallenge(null);
      setTotpCode('');
      onClearPendingMfa?.();
      onAuthenticate(result.session);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCancelMfaChallenge = async () => {
    setIsSubmitting(true);
    try {
      await signOutSupabaseSession();
      setMfaChallenge(null);
      setSelectedMfaFactorId('');
      setTotpCode('');
      setAuthError(null);
      onClearPendingMfa?.();
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePasskeySignIn = async () => {
    if (isSubmitting || isPasskeyBusy) return;
    setAuthError(null);
    setSuccessNotice(null);
    onClearDenial();
    setIsPasskeyBusy(true);

    try {
      const targetArea = MODE_TO_AREA[mode];
      const result = await signInWithPasskeyPortal(targetArea);
      if (!result.ok) {
        if (result.code === 'MFA_REQUIRED') {
          setMfaChallenge(result.mfaContext);
          setSelectedMfaFactorId(result.mfaContext.factors[0]?.id ?? '');
          setTotpCode('');
          return;
        }
        setAuthError(result.message);
        return;
      }
      onAuthenticate(result.session);
    } finally {
      setIsPasskeyBusy(false);
    }
  };

  return (
    <div className="relative min-h-[calc(100dvh-11rem)] flex flex-col items-center justify-center py-4 px-2 sm:px-4">
      <LoginCinematicBackdrop />
      <div className="relative z-20 w-full max-w-sm space-y-4">
        {denialReason && (
          <div className="p-3.5 rounded-2xl bg-rose-950/60 backdrop-blur-md border border-rose-500/45 flex items-start gap-2.5 text-xs text-rose-200">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <p className="leading-relaxed">{denialReason}</p>
          </div>
        )}

        {successNotice && (
          <div className="p-3.5 rounded-2xl bg-emerald-950/70 backdrop-blur-md border border-emerald-500/45 flex items-start gap-2.5 text-xs text-emerald-200">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <p className="leading-relaxed">{successNotice}</p>
          </div>
        )}

        <div className="bg-zinc-950/50 backdrop-blur-xl border border-[#e5c484]/40 rounded-3xl p-6 sm:p-8 shadow-[0_24px_80px_rgba(0,0,0,0.62),inset_0_1px_0_rgba(247,225,181,0.18)] space-y-6">
          {/* Brand Header */}
          <div className="flex flex-col items-center text-center space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#e5c484] via-amber-400 to-[#b6914e] flex items-center justify-center text-black shadow-lg shadow-amber-500/20">
              <Sparkles className="w-6 h-6 fill-black" />
            </div>
            <div className="space-y-0.5">
              <h1 className="font-serif text-2xl tracking-wide text-[#e5c484] drop-shadow-[0_2px_10px_rgba(0,0,0,0.7)]">
                Salão da Lili
              </h1>
              <p className="text-xs text-[#dfd0c3]/90 tracking-wider uppercase">
                {PANEL_LABELS[mode]}
              </p>
            </div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#e5c484]/15 backdrop-blur-sm border border-[#e5c484]/35 text-[10px] font-medium text-[#f3d99e]">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Ambiente Seguro & Protegido</span>
            </div>
          </div>

          {/* SubMode Tabs (Entrar / Cadastrar) */}
          {!mfaChallenge && (isClient || isProfessional) && (
            <div className="grid grid-cols-2 gap-1 bg-black/50 p-1 rounded-xl border border-[#e5c484]/20">
              <button
                type="button"
                onClick={() => {
                  setSubMode('entrar');
                  setAuthError(null);
                  setSuccessNotice(null);
                }}
                className={`py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                  subMode === 'entrar'
                    ? 'bg-[#e5c484] text-black font-semibold'
                    : 'text-zinc-300 hover:text-white'
                }`}
              >
                Entrar na conta
              </button>
              <button
                type="button"
                onClick={() => {
                  setSubMode('cadastrar');
                  setAuthError(null);
                  setSuccessNotice(null);
                }}
                className={`py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                  subMode === 'cadastrar'
                    ? 'bg-[#e5c484] text-black font-semibold'
                    : 'text-zinc-300 hover:text-white'
                }`}
              >
                {isClient ? 'Criar minha conta' : 'Solicitar cadastro'}
              </button>
            </div>
          )}

          {mfaChallenge ? (
            <form onSubmit={handleVerifyMfaSubmit} className="space-y-4" noValidate>
              <div className="p-4 rounded-2xl bg-black/45 border border-[#e5c484]/35 space-y-2 text-center">
                <div className="w-10 h-10 rounded-xl bg-[#e5c484]/15 border border-[#e5c484]/35 text-[#e5c484] flex items-center justify-center mx-auto">
                  <KeyRound className="w-5 h-5" />
                </div>
                <p className="text-sm font-semibold text-white">
                  Verificação em Duas Etapas (MFA)
                </p>
                <p className="text-xs text-[#dfd0c3]/85 leading-relaxed">
                  Olá, <span className="text-[#e5c484] font-medium">{mfaChallenge.displayName}</span>. Informe o código de 6 dígitos exibido no seu aplicativo autenticador.
                </p>
              </div>

              {mfaChallenge.factors.length > 1 && (
                <div>
                  <label className="block text-xs font-medium text-[#f2e5d5] mb-1.5">
                    Aplicativo Autenticador
                  </label>
                  <select
                    value={selectedMfaFactorId}
                    onChange={(e) => setSelectedMfaFactorId(e.target.value)}
                    disabled={isSubmitting}
                    className="w-full min-h-[42px] bg-black/50 border border-[#e5c484]/25 rounded-xl px-3 text-xs text-zinc-100 focus:border-[#e5c484] outline-none"
                  >
                    {mfaChallenge.factors.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.friendlyName}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#f2e5d5] mb-1.5">
                  Código do Autenticador (6 dígitos)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  required
                  autoFocus
                  disabled={isSubmitting}
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="w-full min-h-[48px] bg-black/50 border border-[#e5c484]/35 rounded-xl px-4 text-center font-mono text-lg tracking-[0.45em] text-zinc-50 placeholder-zinc-500 focus:border-[#e5c484] outline-none"
                />
              </div>

              {authError && (
                <div
                  className="p-3 rounded-xl bg-rose-950/60 backdrop-blur-sm border border-rose-500/40 flex items-start gap-2 text-xs text-rose-200"
                  role="alert"
                >
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span className="leading-relaxed">{authError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting || totpCode.length !== 6}
                className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#e5c484] via-amber-400 to-[#c9a461] hover:brightness-110 text-black text-sm font-semibold shadow-lg shadow-amber-500/20 transition-all cursor-pointer disabled:opacity-60"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Validando no servidor...</span>
                  </>
                ) : (
                  <>
                    <span>Confirmar Código e Entrar</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => void handleCancelMfaChallenge()}
                className="w-full py-2.5 rounded-xl bg-black/40 hover:bg-black/60 border border-zinc-800 text-xs text-zinc-300 cursor-pointer"
              >
                Cancelar e usar outra conta
              </button>
            </form>
          ) : (
            <>
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {/* ------------------------------------------------------------- */}
            {/* FLUXO CLIENTE: CADASTRO SIMPLIFICADO                          */}
            {/* ------------------------------------------------------------- */}
            {isClient && subMode === 'cadastrar' && (
              <>
                {/* 1. Nome Completo */}
                <div>
                  <label className="block text-xs font-medium text-[#f2e5d5] mb-1.5">
                    Nome completo
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      autoComplete="name"
                      required
                      disabled={isSubmitting}
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Ex: Maria Eduarda Silva"
                      className="w-full min-h-[44px] bg-black/45 backdrop-blur-md border border-[#e5c484]/25 rounded-xl pl-9 pr-3.5 text-sm text-zinc-50 placeholder-zinc-400/80 focus:border-[#e5c484] outline-none"
                    />
                    <User className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  </div>
                </div>

                {/* 2. Nome de Usuário Exclusivo */}
                <div>
                  <label className="block text-xs font-medium text-[#f2e5d5] mb-1.5">
                    Nome de usuário exclusivo
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      required
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck="false"
                      disabled={isSubmitting}
                      value={username}
                      onChange={(e) => setUsername(normalizeUsername(e.target.value))}
                      placeholder="Ex: maria.silva"
                      className="w-full min-h-[44px] bg-black/45 backdrop-blur-md border border-[#e5c484]/25 rounded-xl pl-9 pr-3.5 text-sm text-zinc-50 placeholder-zinc-400/80 focus:border-[#e5c484] outline-none font-mono"
                    />
                    <AtSign className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  </div>
                  <p className="mt-1 text-[11px] text-[#dfd0c3]/70">
                    Apenas letras, números, ponto ou traço. Você usará para entrar.
                  </p>
                </div>

                {/* 3. WhatsApp com DDD */}
                <div>
                  <label className="block text-xs font-medium text-[#f2e5d5] mb-1.5">
                    Número de WhatsApp
                  </label>
                  <div className="relative">
                    <input
                      type="tel"
                      autoComplete="tel"
                      required
                      disabled={isSubmitting}
                      value={whatsapp}
                      onChange={(e) => setWhatsapp(formatWhatsAppNumber(e.target.value))}
                      placeholder="(11) 99999-9999"
                      maxLength={15}
                      className="w-full min-h-[44px] bg-black/45 backdrop-blur-md border border-[#e5c484]/25 rounded-xl pl-9 pr-3.5 text-sm text-zinc-50 placeholder-zinc-400/80 focus:border-[#e5c484] outline-none font-mono"
                    />
                    <Phone className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  </div>
                  <p className="mt-1 text-[11px] text-[#dfd0c3]/70">
                    Para confirmação e lembretes dos seus agendamentos.
                  </p>
                </div>

                {/* 4. Senha */}
                <div>
                  <label className="block text-xs font-medium text-[#f2e5d5] mb-1.5">
                    Senha
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      disabled={isSubmitting}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Mínimo 6 caracteres"
                      className="w-full min-h-[44px] bg-black/45 backdrop-blur-md border border-[#e5c484]/25 rounded-xl pl-9 pr-11 text-sm text-zinc-50 placeholder-zinc-400/80 focus:border-[#e5c484] outline-none transition-colors"
                    />
                    <Lock className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Ocultar senha' : 'Visualizar senha'}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-zinc-300 hover:text-[#e5c484] cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* 5. Confirmação de Senha */}
                <div>
                  <label className="block text-xs font-medium text-[#f2e5d5] mb-1.5">
                    Confirmação de senha
                  </label>
                  <div className="relative">
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      disabled={isSubmitting}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repita a senha escolhida"
                      className="w-full min-h-[44px] bg-black/45 backdrop-blur-md border border-[#e5c484]/25 rounded-xl pl-9 pr-11 text-sm text-zinc-50 placeholder-zinc-400/80 focus:border-[#e5c484] outline-none transition-colors"
                    />
                    <Lock className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      aria-label={showConfirmPassword ? 'Ocultar senha' : 'Visualizar senha'}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-zinc-300 hover:text-[#e5c484] cursor-pointer"
                    >
                      {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {turnstileSiteKey && (
                  <div className="pt-1 flex justify-center">
                    <div ref={turnstileContainerRef} />
                  </div>
                )}
              </>
            )}

            {/* ------------------------------------------------------------- */}
            {/* FLUXO CLIENTE: LOGIN SIMPLIFICADO                             */}
            {/* ------------------------------------------------------------- */}
            {isClient && subMode === 'entrar' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-[#f2e5d5] mb-1.5">
                    Nome de usuário
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      autoComplete="username"
                      required
                      disabled={isSubmitting}
                      value={loginIdentifier}
                      onChange={(e) => setLoginIdentifier(e.target.value)}
                      placeholder="Seu usuário ou e-mail"
                      className="w-full min-h-[44px] bg-black/45 backdrop-blur-md border border-[#e5c484]/25 rounded-xl pl-9 pr-3.5 text-sm text-zinc-50 placeholder-zinc-400/80 focus:border-[#e5c484] outline-none"
                    />
                    <AtSign className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-medium text-[#f2e5d5]">Senha</label>
                    <button
                      type="button"
                      onClick={() => {
                        setSubMode('esqueci');
                        setAuthError(null);
                        setSuccessNotice(null);
                      }}
                      className="text-[11px] text-[#e5c484] hover:underline cursor-pointer"
                    >
                      Esqueci minha senha
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      required
                      disabled={isSubmitting}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Sua senha de acesso"
                      className="w-full min-h-[44px] bg-black/45 backdrop-blur-md border border-[#e5c484]/25 rounded-xl pl-9 pr-11 text-sm text-zinc-50 placeholder-zinc-400/80 focus:border-[#e5c484] outline-none transition-colors"
                    />
                    <Lock className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Ocultar senha' : 'Visualizar senha'}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-zinc-300 hover:text-[#e5c484] cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </>
            )}

            {/* ------------------------------------------------------------- */}
            {/* FLUXO PROFISSIONAL / ADMIN (OU ESQUECI A SENHA CLIENTE)       */}
            {/* ------------------------------------------------------------- */}
            {!isClient && (
              <>
                {subMode === 'cadastrar' && isProfessional && (
                  <>
                    <div>
                      <label className="block text-xs font-medium text-[#f2e5d5] mb-1.5">
                        Nome completo
                      </label>
                      <input
                        type="text"
                        required
                        disabled={isSubmitting}
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Seu nome profissional"
                        className="w-full min-h-[44px] bg-black/45 backdrop-blur-md border border-[#e5c484]/25 rounded-xl px-3.5 text-sm text-zinc-50 placeholder-zinc-400/80 focus:border-[#e5c484] outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#f2e5d5] mb-1.5">
                        Especialidade principal
                      </label>
                      <input
                        type="text"
                        required
                        disabled={isSubmitting}
                        value={specialty}
                        onChange={(e) => setSpecialty(e.target.value)}
                        placeholder="Ex: Colorimetria, Estética, Manicure..."
                        className="w-full min-h-[44px] bg-black/45 backdrop-blur-md border border-[#e5c484]/25 rounded-xl px-3.5 text-sm text-zinc-50 placeholder-zinc-400/80 focus:border-[#e5c484] outline-none"
                      />
                    </div>
                  </>
                )}

                <div>
                  <label className="block text-xs font-medium text-[#f2e5d5] mb-1.5">
                    E-mail de acesso
                  </label>
                  <input
                    type="email"
                    autoComplete="email"
                    required
                    disabled={isSubmitting}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="seu.email@exemplo.com"
                    className="w-full min-h-[44px] bg-black/45 backdrop-blur-md border border-[#e5c484]/25 rounded-xl px-3.5 text-sm text-zinc-50 placeholder-zinc-400/80 focus:border-[#e5c484] outline-none transition-colors"
                  />
                </div>

                {subMode !== 'esqueci' && (
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-medium text-[#f2e5d5]">Senha</label>
                      {subMode === 'entrar' && (
                        <button
                          type="button"
                          onClick={() => {
                            setSubMode('esqueci');
                            setAuthError(null);
                            setSuccessNotice(null);
                          }}
                          className="text-[11px] text-[#e5c484] hover:underline cursor-pointer"
                        >
                          Esqueci minha senha
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        autoComplete={subMode === 'entrar' ? 'current-password' : 'new-password'}
                        required
                        disabled={isSubmitting}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Mínimo 6 caracteres"
                        className="w-full min-h-[44px] bg-black/45 backdrop-blur-md border border-[#e5c484]/25 rounded-xl pl-3.5 pr-11 text-sm text-zinc-50 placeholder-zinc-400/80 focus:border-[#e5c484] outline-none transition-colors"
                      />
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Ocultar senha' : 'Visualizar senha'}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-zinc-300 hover:text-[#e5c484] cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}

            {/* ESQUECI MINHA SENHA (CLIENTE) */}
            {isClient && subMode === 'esqueci' && (
              <div>
                <label className="block text-xs font-medium text-[#f2e5d5] mb-1.5">
                  Nome de usuário ou E-mail cadastrado
                </label>
                <div className="relative">
                  <input
                    type="text"
                    required
                    disabled={isSubmitting}
                    value={loginIdentifier}
                    onChange={(e) => setLoginIdentifier(e.target.value)}
                    placeholder="Seu usuário ou e-mail"
                    className="w-full min-h-[44px] bg-black/45 backdrop-blur-md border border-[#e5c484]/25 rounded-xl pl-9 pr-3.5 text-sm text-zinc-50 placeholder-zinc-400/80 focus:border-[#e5c484] outline-none"
                  />
                  <AtSign className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                </div>
                <p className="mt-1.5 text-[11px] text-[#dfd0c3]/75 leading-relaxed">
                  Contas com e-mail cadastrado recebem o link de redefinição por e-mail. Para contas criadas apenas com nome de usuário, solicite a recuperação assistida pela recepção do Salão da Lili.
                </p>
              </div>
            )}

            {authError && (
              <div
                className="p-3 rounded-xl bg-rose-950/60 backdrop-blur-sm border border-rose-500/40 flex items-start gap-2 text-xs text-rose-200"
                role="alert"
              >
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span className="leading-relaxed">{authError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting || isPasskeyBusy}
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#e5c484] via-amber-400 to-[#c9a461] hover:brightness-110 active:scale-[0.99] text-black text-sm font-semibold shadow-lg shadow-amber-500/20 transition-all cursor-pointer disabled:opacity-70 disabled:cursor-not-allowed"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Processando...</span>
                </>
              ) : (
                <>
                  <span>
                    {subMode === 'entrar'
                      ? 'Entrar'
                      : subMode === 'cadastrar'
                        ? isClient
                          ? 'Criar Minha Conta'
                          : 'Solicitar Cadastro'
                        : 'Enviar Instruções'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          {subMode === 'entrar' && (
            <div className="space-y-2">
              <button
                type="button"
                disabled={isSubmitting || isPasskeyBusy}
                onClick={() => void handlePasskeySignIn()}
                className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl bg-black/50 hover:bg-black/70 border border-[#e5c484]/35 text-xs font-medium text-[#f2e5d5] transition-colors cursor-pointer disabled:opacity-60"
              >
                {isPasskeyBusy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-[#e5c484]" />
                    <span>Validando Passkey...</span>
                  </>
                ) : (
                  <>
                    <Fingerprint className="w-4 h-4 text-[#e5c484]" />
                    <span>Entrar com Passkey (Digital / Face / PIN)</span>
                  </>
                )}
              </button>
            </div>
          )}
          </>
          )}

          {!mfaChallenge && isProfessional && subMode === 'cadastrar' && (
            <p className="text-[11px] text-center text-[#dfd0c3]/80 leading-relaxed">
              Cadastros de profissionais passam por análise e aprovação da diretoria do salão.
            </p>
          )}

          <div className="pt-2 border-t border-[#e5c484]/15 flex justify-center">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => onBackPublic('inicio')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs text-zinc-300 hover:text-[#e5c484] transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Voltar ao Início</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
