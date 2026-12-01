import React, { useEffect, useState } from 'react';
import {
  Lock,
  KeyRound,
  Fingerprint,
  LogOut,
  Loader2,
  AlertTriangle,
  Eye,
  EyeOff,
  ShieldCheck,
} from 'lucide-react';
import { AuthSession, MfaFactorInfo } from '../../types/salon';
import {
  fetchRemoteAuthCapabilities,
  inspectCurrentSessionMfaState,
  inspectWebAuthnEnvironment,
  verifyCurrentUserStepUp,
} from '../../utils/supabaseAuth';

interface SessionLockOverlayProps {
  isLocked: boolean;
  lockReason: 'inactivity' | 'manual';
  inactivityMinutes: number;
  authSession: AuthSession;
  onUnlock: (info: { method: 'totp' | 'password' | 'passkey' }) => void;
  onSignOut: () => void;
}

export const SessionLockOverlay: React.FC<SessionLockOverlayProps> = ({
  isLocked,
  lockReason,
  inactivityMinutes,
  authSession,
  onUnlock,
  onSignOut,
}) => {
  const [isLoadingOptions, setIsLoadingOptions] = useState(true);
  const [totpFactors, setTotpFactors] = useState<MfaFactorInfo[]>([]);
  const [selectedFactorId, setSelectedFactorId] = useState('');
  const [passkeyAvailable, setPasskeyAvailable] = useState(false);

  const [method, setMethod] = useState<'totp' | 'password' | 'passkey'>('password');
  const [totpCode, setTotpCode] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isLocked) return;
    let active = true;
    setIsLoadingOptions(true);
    setTotpCode('');
    setPassword('');
    setShowPassword(false);
    setErrorMsg(null);
    setIsVerifying(false);

    void Promise.all([
      inspectCurrentSessionMfaState(),
      fetchRemoteAuthCapabilities(),
      inspectWebAuthnEnvironment(),
    ]).then(([mfaState, caps, webAuthnEnv]) => {
      if (!active) return;
      const factors = mfaState.verifiedTotpFactors;
      setTotpFactors(factors);
      setSelectedFactorId(factors[0]?.id ?? '');
      const canUsePasskey = caps.passkeysEnabled && webAuthnEnv.canAttemptWebAuthnCeremony;
      setPasskeyAvailable(canUsePasskey);
      setMethod(factors.length > 0 ? 'totp' : 'password');
      setIsLoadingOptions(false);
    });

    return () => {
      active = false;
    };
  }, [isLocked]);

  if (!isLocked) return null;

  const hasTotp = totpFactors.length > 0;

  const roleLabel =
    authSession.role === 'master_admin' || authSession.role === 'admin'
      ? 'Administração'
      : authSession.role === 'professional'
      ? 'Profissional'
      : 'Cliente';

  const handleUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isVerifying) return;
    setErrorMsg(null);
    setIsVerifying(true);

    try {
      const res = await verifyCurrentUserStepUp({
        method,
        factorId: selectedFactorId,
        code: totpCode,
        password,
      });

      if (!res.ok) {
        setErrorMsg(res.message);
        return;
      }

      onUnlock({ method });
    } finally {
      setIsVerifying(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[120] bg-zinc-950/98 backdrop-blur-2xl flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="session-lock-title"
    >
      <div className="w-full max-w-sm bg-zinc-900/90 border border-[#e5c484]/40 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-5">
        <div className="flex flex-col items-center text-center space-y-2.5">
          <div className="w-12 h-12 rounded-2xl bg-[#e5c484]/15 border border-[#e5c484]/40 text-[#e5c484] flex items-center justify-center">
            <Lock className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <p className="text-[10px] uppercase tracking-widest text-[#e5c484] font-semibold">
              Salão da Lili · {roleLabel}
            </p>
            <h2 id="session-lock-title" className="font-serif text-xl text-white">
              Sessão Bloqueada
            </h2>
            <p className="text-xs text-zinc-400 leading-relaxed">
              {lockReason === 'inactivity'
                ? `Bloqueio automático após ${inactivityMinutes} min de inatividade.`
                : 'Bloqueio de segurança ativado manualmente.'}{' '}
              Confirme sua identidade para continuar como{' '}
              <span className="text-zinc-200 font-medium">
                {authSession.displayName || authSession.username || authSession.email || 'usuário'}
              </span>.
            </p>
          </div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-950 border border-zinc-800 text-[10px] text-zinc-300">
            <ShieldCheck className="w-3.5 h-3.5 text-[#e5c484]" />
            <span>Reautenticação validada pelo Supabase Auth</span>
          </div>
        </div>

        {isLoadingOptions ? (
          <div className="py-6 flex flex-col items-center gap-2 text-xs text-zinc-400">
            <Loader2 className="w-5 h-5 text-[#e5c484] animate-spin" />
            <span>Carregando métodos de desbloqueio...</span>
          </div>
        ) : (
          <form onSubmit={handleUnlockSubmit} className="space-y-4">
            {(hasTotp || passkeyAvailable) && (
              <div className="flex flex-wrap gap-1.5 p-1 bg-zinc-950 rounded-xl border border-zinc-800">
                {hasTotp && (
                  <button
                    type="button"
                    onClick={() => {
                      setMethod('totp');
                      setErrorMsg(null);
                    }}
                    className={`flex-1 py-2 px-3 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                      method === 'totp'
                        ? 'bg-[#e5c484] text-black font-semibold'
                        : 'text-zinc-300 hover:text-white'
                    }`}
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>Autenticador</span>
                  </button>
                )}

                {passkeyAvailable && (
                  <button
                    type="button"
                    onClick={() => {
                      setMethod('passkey');
                      setErrorMsg(null);
                    }}
                    className={`flex-1 py-2 px-3 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                      method === 'passkey'
                        ? 'bg-[#e5c484] text-black font-semibold'
                        : 'text-zinc-300 hover:text-white'
                    }`}
                  >
                    <Fingerprint className="w-3.5 h-3.5" />
                    <span>Passkey</span>
                  </button>
                )}

                {!hasTotp && (
                  <button
                    type="button"
                    onClick={() => {
                      setMethod('password');
                      setErrorMsg(null);
                    }}
                    className={`flex-1 py-2 px-3 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                      method === 'password'
                        ? 'bg-[#e5c484] text-black font-semibold'
                        : 'text-zinc-300 hover:text-white'
                    }`}
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>Senha</span>
                  </button>
                )}
              </div>
            )}

            {method === 'totp' && hasTotp && (
              <div className="space-y-2.5">
                {totpFactors.length > 1 && (
                  <select
                    value={selectedFactorId}
                    onChange={(e) => setSelectedFactorId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white focus:border-[#e5c484] outline-none"
                  >
                    {totpFactors.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.friendlyName}
                      </option>
                    ))}
                  </select>
                )}
                <label className="block text-xs font-medium text-zinc-300">
                  Código de 6 dígitos (Aplicativo Autenticador)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  required
                  autoFocus
                  disabled={isVerifying}
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="w-full min-h-[46px] px-4 rounded-xl bg-zinc-950 border border-[#e5c484]/35 text-center font-mono text-lg tracking-[0.4em] text-white placeholder-zinc-600 focus:border-[#e5c484] outline-none"
                />
              </div>
            )}

            {method === 'password' && (
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Senha da conta
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    autoFocus
                    disabled={isVerifying}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Digite sua senha de acesso"
                    className="w-full min-h-[44px] bg-zinc-950 border border-zinc-800 rounded-xl pl-3.5 pr-11 text-sm text-white placeholder-zinc-600 focus:border-[#e5c484] outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-zinc-400 hover:text-[#e5c484] cursor-pointer"
                    aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            {method === 'passkey' && (
              <p className="text-xs text-zinc-400 text-center bg-zinc-950/80 border border-zinc-800 rounded-xl p-3">
                Use sua impressão digital, reconhecimento facial ou PIN/padrão do aparelho via Passkey.
              </p>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-rose-950/60 border border-rose-500/40 text-xs text-rose-200 flex items-start gap-2"
              >
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isVerifying}
              className="w-full min-h-[44px] rounded-xl bg-gradient-to-r from-[#e5c484] to-amber-500 text-black text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {isVerifying ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Verificando...</span>
                </>
              ) : (
                <span>Desbloquear Sessão</span>
              )}
            </button>
          </form>
        )}

        <div className="pt-3 border-t border-zinc-800 flex justify-center">
          <button
            type="button"
            disabled={isVerifying}
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-rose-300 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Encerrar Sessão e Sair</span>
          </button>
        </div>
      </div>
    </div>
  );
};
