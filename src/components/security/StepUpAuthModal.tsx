import React, { useEffect, useState } from 'react';
import {
  ShieldAlert,
  KeyRound,
  Fingerprint,
  Lock,
  Loader2,
  AlertTriangle,
  X,
  Eye,
  EyeOff,
} from 'lucide-react';
import { MfaFactorInfo } from '../../types/salon';
import {
  fetchRemoteAuthCapabilities,
  inspectCurrentSessionMfaState,
  inspectWebAuthnEnvironment,
  verifyCurrentUserStepUp,
} from '../../utils/supabaseAuth';

interface StepUpAuthModalProps {
  isOpen: boolean;
  actionTitle: string;
  actionDescription?: string;
  requireTotpIfEnrolled?: boolean;
  onVerified: (info: { method: 'totp' | 'password' | 'passkey' }) => void | Promise<void>;
  onCancel: () => void;
}

export const StepUpAuthModal: React.FC<StepUpAuthModalProps> = ({
  isOpen,
  actionTitle,
  actionDescription,
  requireTotpIfEnrolled = true,
  onVerified,
  onCancel,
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
    if (!isOpen) return;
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

      if (factors.length > 0) {
        setMethod('totp');
      } else {
        setMethod('password');
      }
      setIsLoadingOptions(false);
    });

    return () => {
      active = false;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isVerifying) {
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isVerifying, onCancel]);

  if (!isOpen) return null;

  const hasTotp = totpFactors.length > 0;
  const allowPasswordFallback = !hasTotp || !requireTotpIfEnrolled;

  const handleConfirm = async (e: React.FormEvent) => {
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

      await onVerified({ method });
    } finally {
      setIsVerifying(false);
    }
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget && !isVerifying) {
          onCancel();
        }
      }}
      className="fixed inset-0 z-[105] bg-black/85 backdrop-blur-md flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="stepup-modal-title"
    >
      <div className="bg-zinc-950 border border-[#e5c484]/40 rounded-3xl w-full max-w-md p-6 shadow-2xl space-y-5 relative">
        <button
          type="button"
          disabled={isVerifying}
          onClick={onCancel}
          className="absolute top-4 right-4 p-1.5 rounded-lg bg-zinc-900 text-zinc-400 hover:text-white cursor-pointer disabled:opacity-50"
          aria-label="Cancelar confirmação"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-start gap-3 pr-8">
          <div className="w-11 h-11 rounded-2xl bg-amber-500/15 border border-[#e5c484]/40 text-[#e5c484] flex items-center justify-center shrink-0">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-widest text-[#e5c484] font-semibold">
              Confirmação de Segurança Obrigatória
            </p>
            <h3 id="stepup-modal-title" className="font-serif text-lg text-white mt-0.5">
              {actionTitle}
            </h3>
            {actionDescription && (
              <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                {actionDescription}
              </p>
            )}
          </div>
        </div>

        {isLoadingOptions ? (
          <div className="py-8 flex flex-col items-center justify-center gap-2 text-xs text-zinc-400">
            <Loader2 className="w-5 h-5 text-[#e5c484] animate-spin" />
            <span>Verificando métodos de autenticação disponíveis...</span>
          </div>
        ) : (
          <form onSubmit={handleConfirm} className="space-y-4">
            {(hasTotp || passkeyAvailable) && (allowPasswordFallback || passkeyAvailable) && (
              <div className="flex flex-wrap gap-1.5 p-1 bg-zinc-900 rounded-xl border border-zinc-800">
                {hasTotp && (
                  <button
                    type="button"
                    onClick={() => {
                      setMethod('totp');
                      setErrorMsg(null);
                    }}
                    className={`flex-1 py-2 px-3 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                      method === 'totp'
                        ? 'bg-[#e5c484] text-black font-semibold'
                        : 'text-zinc-300 hover:text-white'
                    }`}
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>Autenticador (MFA)</span>
                  </button>
                )}

                {passkeyAvailable && (
                  <button
                    type="button"
                    onClick={() => {
                      setMethod('passkey');
                      setErrorMsg(null);
                    }}
                    className={`flex-1 py-2 px-3 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                      method === 'passkey'
                        ? 'bg-[#e5c484] text-black font-semibold'
                        : 'text-zinc-300 hover:text-white'
                    }`}
                  >
                    <Fingerprint className="w-3.5 h-3.5" />
                    <span>Passkey</span>
                  </button>
                )}

                {allowPasswordFallback && (
                  <button
                    type="button"
                    onClick={() => {
                      setMethod('password');
                      setErrorMsg(null);
                    }}
                    className={`flex-1 py-2 px-3 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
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
              <div className="space-y-3">
                {totpFactors.length > 1 && (
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                      Dispositivo Autenticador
                    </label>
                    <select
                      value={selectedFactorId}
                      onChange={(e) => setSelectedFactorId(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white focus:border-[#e5c484] outline-none"
                    >
                      {totpFactors.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.friendlyName}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                    Código de 6 dígitos do aplicativo autenticador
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
                    className="w-full min-h-[46px] px-4 rounded-xl bg-zinc-900 border border-[#e5c484]/35 text-center font-mono text-lg tracking-[0.4em] text-white placeholder-zinc-600 focus:border-[#e5c484] outline-none"
                  />
                  <p className="text-[11px] text-zinc-400 mt-1.5">
                    Validado diretamente no servidor Supabase Auth antes de executar esta operação sensível.
                  </p>
                </div>
              </div>
            )}

            {method === 'password' && (
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Confirme sua senha atual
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
                    placeholder="Digite sua senha atual"
                    className="w-full min-h-[44px] bg-zinc-900 border border-zinc-800 rounded-xl pl-3.5 pr-11 text-sm text-white placeholder-zinc-600 focus:border-[#e5c484] outline-none"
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
              <div className="p-4 rounded-2xl bg-zinc-900/90 border border-[#e5c484]/25 text-xs text-zinc-300 space-y-1.5">
                <p className="font-medium text-white flex items-center gap-2">
                  <Fingerprint className="w-4 h-4 text-[#e5c484]" />
                  <span>Validação por Passkey do dispositivo</span>
                </p>
                <p className="text-zinc-400 leading-relaxed">
                  Ao confirmar, seu sistema operacional solicitará impressão digital, reconhecimento facial ou PIN/padrão local sem expor dados ao aplicativo.
                </p>
              </div>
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

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-zinc-800">
              <button
                type="button"
                disabled={isVerifying}
                onClick={onCancel}
                className="px-4 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-medium text-zinc-300 cursor-pointer disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isVerifying}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#e5c484] to-amber-500 text-black text-xs font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {isVerifying ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Validando...</span>
                  </>
                ) : (
                  <span>Confirmar e Prosseguir</span>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
