import React, { useState } from 'react';
import { Lock, CheckCircle2, AlertTriangle, Loader2, Eye, EyeOff, ArrowLeft } from 'lucide-react';
import { completePasswordRecovery } from '../../services/authService';
import { LoginCinematicBackdrop } from './LoginCinematicBackdrop';

interface PasswordRecoveryViewProps {
  onSuccess: () => void;
  onBackPublic: () => void;
}

export const PasswordRecoveryView: React.FC<PasswordRecoveryViewProps> = ({
  onSuccess,
  onBackPublic,
}) => {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    if (newPassword.length < 8) {
      setErrorMsg('A nova senha deve ter no mínimo 8 caracteres.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('As senhas digitadas não conferem.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await completePasswordRecovery(newPassword);
      if (!res.ok) {
        setErrorMsg(res.message || 'Não foi possível redefinir a senha.');
        return;
      }
      setSuccessMsg(res.message || 'Senha atualizada com sucesso!');
      window.setTimeout(() => onSuccess(), 1200);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-[calc(100dvh-11rem)] flex flex-col items-center justify-center py-6 px-4">
      <LoginCinematicBackdrop />
      <div className="relative z-20 w-full max-w-sm bg-zinc-950/65 backdrop-blur-xl border border-[#e5c484]/40 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-5">
        <div className="flex flex-col items-center text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#e5c484] via-amber-400 to-[#b6914e] flex items-center justify-center text-black shadow-lg">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="font-serif text-2xl text-[#e5c484]">Salão da Lili</h1>
          <p className="text-xs text-[#dfd0c3] uppercase tracking-wider">
            Redefinição de Senha
          </p>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-500/40 text-xs text-rose-200 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="p-3 rounded-xl bg-emerald-950/70 border border-emerald-500/40 text-xs text-emerald-200 flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <span>{successMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#f2e5d5] mb-1.5">
              Nova senha (mínimo 8 caracteres)
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                disabled={isSubmitting}
                placeholder="Digite a nova senha"
                className="w-full min-h-[44px] bg-black/50 border border-[#e5c484]/25 rounded-xl pl-3.5 pr-11 text-sm text-zinc-100 focus:border-[#e5c484] outline-none"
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

          <div>
            <label className="block text-xs font-medium text-[#f2e5d5] mb-1.5">
              Confirmar nova senha
            </label>
            <input
              type={showPassword ? 'text' : 'password'}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
              disabled={isSubmitting}
              placeholder="Repita a nova senha"
              className="w-full min-h-[44px] bg-black/50 border border-[#e5c484]/25 rounded-xl px-3.5 text-sm text-zinc-100 focus:border-[#e5c484] outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full min-h-[44px] rounded-xl bg-gradient-to-r from-[#e5c484] via-amber-400 to-[#c9a461] text-black text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            <span>{isSubmitting ? 'Salvando...' : 'Salvar Nova Senha'}</span>
          </button>
        </form>

        <div className="pt-2 border-t border-[#e5c484]/15 flex justify-center">
          <button
            type="button"
            onClick={onBackPublic}
            className="inline-flex items-center gap-1.5 text-xs text-zinc-300 hover:text-[#e5c484] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Voltar ao Início</span>
          </button>
        </div>
      </div>
    </div>
  );
};
