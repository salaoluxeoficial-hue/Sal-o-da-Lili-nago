import React, { useCallback, useEffect, useState } from 'react';
import {
  ShieldCheck,
  Fingerprint,
  Smartphone,
  Trash2,
  Plus,
  CheckCircle2,
  AlertCircle,
  KeyRound,
  Copy,
  Edit3,
  Check,
  X,
  Lock,
  Loader2,
  Info,
} from 'lucide-react';
import {
  BiometricCredentialInfo,
  MfaFactorInfo,
  PasskeyInfo,
  WebAuthnEnvironmentInfo,
} from '../../types/salon';
import {
  confirmTotpMfaEnrollment,
  enrollNativePasskey,
  enrollTotpMfaFactor,
  fetchAccountMfaOverview,
  fetchBiometricCredentials,
  fetchNativePasskeys,
  removeBiometricCredentialRecord,
  renameNativePasskey,
  revokeNativePasskey,
  revokeTotpMfaFactor,
  signOutOtherSessions,
  TotpEnrollmentPayload,
} from '../../services/authService';
import { inspectWebAuthnEnvironment } from '../../utils/supabaseAuth';
import { isSupabaseConfigured } from '../../utils/supabaseClient';
import { ConfirmModal } from '../modals/ConfirmModal';
import { StepUpAuthModal } from './StepUpAuthModal';

interface BiometricSecuritySectionProps {
  portalName: string;
  userId?: string;
  userEmail?: string;
  isAdmin?: boolean;
  sessionTimeoutMinutes?: number;
  onLockSessionNow?: () => void;
}

export const BiometricSecuritySection: React.FC<BiometricSecuritySectionProps> = ({
  portalName,
  userId,
  isAdmin = false,
  sessionTimeoutMinutes = 120,
  onLockSessionNow,
}) => {
  // Environment & server capabilities
  const [webAuthnEnv, setWebAuthnEnv] = useState<WebAuthnEnvironmentInfo | null>(null);
  const [passkeysServerEnabled, setPasskeysServerEnabled] = useState<boolean | null>(null);
  const [passkeysServerMessage, setPasskeysServerMessage] = useState<string | null>(null);
  const [passkeys, setPasskeys] = useState<PasskeyInfo[]>([]);
  const [isLoadingPasskeys, setIsLoadingPasskeys] = useState(false);
  const [newPasskeyName, setNewPasskeyName] = useState('');
  const [isRegisteringPasskey, setIsRegisteringPasskey] = useState(false);
  const [editingPasskeyId, setEditingPasskeyId] = useState<string | null>(null);
  const [editingPasskeyName, setEditingPasskeyName] = useState('');

  // MFA TOTP states
  const [isLoadingMfa, setIsLoadingMfa] = useState(false);
  const [currentAal, setCurrentAal] = useState<string | null>(null);
  const [verifiedMfaFactors, setVerifiedMfaFactors] = useState<MfaFactorInfo[]>([]);
  const [totpLabelInput, setTotpLabelInput] = useState('');
  const [isStartingTotp, setIsStartingTotp] = useState(false);
  const [pendingEnrollment, setPendingEnrollment] =
    useState<TotpEnrollmentPayload | null>(null);
  const [totpVerifyCode, setTotpVerifyCode] = useState('');
  const [isConfirmingTotp, setIsConfirmingTotp] = useState(false);
  const [copiedSecret, setCopiedSecret] = useState(false);

  // Legacy biometric_credentials records (shown only when table exists & has entries)
  const [legacyDevices, setLegacyDevices] = useState<BiometricCredentialInfo[]>([]);

  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const [confirmState, setConfirmState] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    confirmLabel: string;
    isDestructive: boolean;
    onConfirm: () => void;
  }>({
    isOpen: false,
    title: '',
    message: '',
    confirmLabel: 'CONFIRMAR',
    isDestructive: false,
    onConfirm: () => {},
  });

  const [stepUpState, setStepUpState] = useState<{
    isOpen: boolean;
    actionTitle: string;
    actionDescription: string;
    onVerified: () => Promise<void> | void;
  }>({
    isOpen: false,
    actionTitle: '',
    actionDescription: '',
    onVerified: () => {},
  });

  const showFeedback = useCallback((type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => setFeedback(null), 5500);
  }, []);

  const loadSecurityData = useCallback(async () => {
    const env = await inspectWebAuthnEnvironment();
    setWebAuthnEnv(env);

    if (!isSupabaseConfigured || !userId) return;

    setIsLoadingMfa(true);
    setIsLoadingPasskeys(true);

    const [mfaRes, passkeysRes, legacyRes] = await Promise.all([
      fetchAccountMfaOverview(),
      fetchNativePasskeys(),
      fetchBiometricCredentials(userId),
    ]);

    if (mfaRes.ok) {
      setCurrentAal(mfaRes.data.currentLevel);
      setVerifiedMfaFactors(mfaRes.data.verifiedFactors);
    }

    if (passkeysRes.ok) {
      setPasskeysServerEnabled(passkeysRes.data.serverEnabled);
      setPasskeysServerMessage(passkeysRes.data.serverMessage ?? null);
      setPasskeys(passkeysRes.data.passkeys);
    } else {
      setPasskeysServerEnabled(false);
      setPasskeysServerMessage(passkeysRes.message);
    }

    if (legacyRes.ok && legacyRes.data) {
      setLegacyDevices(legacyRes.data);
    } else {
      setLegacyDevices([]);
    }

    setIsLoadingMfa(false);
    setIsLoadingPasskeys(false);
  }, [userId]);

  useEffect(() => {
    void loadSecurityData();
  }, [loadSecurityData]);

  // ---------------------------------------------------------------------------
  // MFA TOTP HANDLERS
  // ---------------------------------------------------------------------------
  const handleStartTotpEnrollment = async () => {
    if (!isSupabaseConfigured || !userId) {
      showFeedback(
        'error',
        'Conecte-se com uma conta autenticada no Supabase para configurar MFA.'
      );
      return;
    }
    setIsStartingTotp(true);
    try {
      const res = await enrollTotpMfaFactor(totpLabelInput);
      if (!res.ok) {
        showFeedback('error', res.message);
        return;
      }
      setPendingEnrollment(res.data);
      setTotpVerifyCode('');
      setCopiedSecret(false);
    } finally {
      setIsStartingTotp(false);
    }
  };

  const handleConfirmTotpEnrollment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingEnrollment || isConfirmingTotp) return;
    setIsConfirmingTotp(true);
    try {
      const res = await confirmTotpMfaEnrollment(
        pendingEnrollment.factorId,
        totpVerifyCode
      );
      if (!res.ok) {
        showFeedback('error', res.message);
        return;
      }
      setPendingEnrollment(null);
      setTotpVerifyCode('');
      setTotpLabelInput('');
      showFeedback(
        'success',
        res.message || 'Aplicativo autenticador (MFA TOTP) ativado com sucesso!'
      );
      await loadSecurityData();
    } finally {
      setIsConfirmingTotp(false);
    }
  };

  const handleCopyTotpSecret = async () => {
    if (!pendingEnrollment?.secret) return;
    try {
      await navigator.clipboard.writeText(pendingEnrollment.secret);
      setCopiedSecret(true);
      window.setTimeout(() => setCopiedSecret(false), 2500);
    } catch {
      showFeedback('error', 'Não foi possível copiar a chave automaticamente.');
    }
  };

  const handleRequestRevokeTotp = (factor: MfaFactorInfo) => {
    setStepUpState({
      isOpen: true,
      actionTitle: 'Revogar Aplicativo Autenticador',
      actionDescription: `Confirme um código atual de 6 dígitos (nível AAL2) antes de remover "${factor.friendlyName}".`,
      onVerified: async () => {
        setStepUpState((prev) => ({ ...prev, isOpen: false }));
        const res = await revokeTotpMfaFactor(factor.id);
        if (!res.ok) {
          showFeedback('error', res.message);
          return;
        }
        showFeedback('success', res.message || 'Autenticador removido com segurança.');
        await loadSecurityData();
      },
    });
  };

  // ---------------------------------------------------------------------------
  // PASSKEYS (WEBAUTHN) HANDLERS
  // ---------------------------------------------------------------------------
  const handleRegisterPasskey = async () => {
    if (!isSupabaseConfigured || !userId) {
      showFeedback(
        'error',
        'Faça login autenticado no Supabase para vincular uma Passkey.'
      );
      return;
    }

    setIsRegisteringPasskey(true);
    try {
      const defaultDeviceName =
        newPasskeyName.trim() ||
        (/Android/i.test(navigator.userAgent)
          ? 'Android Passkey'
          : /iPhone|iPad/i.test(navigator.userAgent)
          ? 'iPhone / iPad (Face ID / Touch ID)'
          : 'Dispositivo WebAuthn');

      const res = await enrollNativePasskey(defaultDeviceName);
      if (!res.ok) {
        showFeedback('error', res.message);
        return;
      }
      setNewPasskeyName('');
      showFeedback('success', res.message || 'Passkey vinculada com sucesso.');
      await loadSecurityData();
    } finally {
      setIsRegisteringPasskey(false);
    }
  };

  const handleSaveRenamePasskey = async (passkeyId: string) => {
    const clean = editingPasskeyName.trim();
    if (!clean) return;
    const res = await renameNativePasskey(passkeyId, clean);
    if (!res.ok) {
      showFeedback('error', res.message);
      return;
    }
    setPasskeys((prev) =>
      prev.map((pk) => (pk.id === passkeyId ? res.data : pk))
    );
    setEditingPasskeyId(null);
    setEditingPasskeyName('');
    showFeedback('success', 'Nome do dispositivo Passkey atualizado.');
  };

  const handleRevokePasskey = (pk: PasskeyInfo) => {
    const executeDelete = async () => {
      const res = await revokeNativePasskey(pk.id);
      if (!res.ok) {
        showFeedback('error', res.message);
        return;
      }
      setPasskeys((prev) => prev.filter((item) => item.id !== pk.id));
      showFeedback('success', res.message || 'Passkey revogada.');
    };

    if (isAdmin) {
      setStepUpState({
        isOpen: true,
        actionTitle: 'Revogar Passkey Autorizada',
        actionDescription: `Confirme sua identidade antes de revogar "${pk.friendlyName}".`,
        onVerified: async () => {
          setStepUpState((prev) => ({ ...prev, isOpen: false }));
          await executeDelete();
        },
      });
    } else {
      setConfirmState({
        isOpen: true,
        title: 'Revogar Passkey',
        message: `Deseja remover "${pk.friendlyName}" dos dispositivos autorizados?`,
        confirmLabel: 'REVOGAR',
        isDestructive: true,
        onConfirm: async () => {
          setConfirmState((prev) => ({ ...prev, isOpen: false }));
          await executeDelete();
        },
      });
    }
  };

  const handleRemoveLegacyDevice = (deviceId: string) => {
    setConfirmState({
      isOpen: true,
      title: 'Remover Dispositivo Legado',
      message: 'Deseja revogar este registro biométrico legado?',
      confirmLabel: 'REMOVER',
      isDestructive: true,
      onConfirm: async () => {
        setConfirmState((prev) => ({ ...prev, isOpen: false }));
        const res = await removeBiometricCredentialRecord(deviceId);
        if (!res.ok) {
          showFeedback('error', res.message || 'Erro ao remover dispositivo.');
          return;
        }
        setLegacyDevices((prev) => prev.filter((d) => d.id !== deviceId));
        showFeedback('success', 'Registro removido.');
      },
    });
  };

  const handleRevokeOtherSessions = () => {
    setConfirmState({
      isOpen: true,
      title: 'Encerrar Outras Sessões',
      message:
        'Deseja desconectar todas as demais sessões ativas desta conta em outros navegadores e aparelhos?',
      confirmLabel: 'ENCERRAR SESSÕES',
      isDestructive: true,
      onConfirm: async () => {
        setConfirmState((prev) => ({ ...prev, isOpen: false }));
        const res = await signOutOtherSessions();
        if (!res.ok) {
          showFeedback('error', res.message || 'Não foi possível encerrar as outras sessões.');
          return;
        }
        showFeedback('success', res.message || 'Outras sessões encerradas.');
      },
    });
  };

  const hasVerifiedTotp = verifiedMfaFactors.length > 0;

  return (
    <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-5 sm:p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-zinc-800">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#e5c484]/15 border border-[#e5c484]/35 text-[#e5c484] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-serif text-lg text-white">
              Segurança da Conta, Passkeys & MFA
            </h3>
            <p className="text-xs text-zinc-400">
              Autenticação em duas etapas (TOTP), dispositivos Passkey e controle de sessões ({portalName})
            </p>
          </div>
        </div>

        {isAdmin && (
          <div className="flex items-center gap-2">
            <span
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${
                currentAal === 'aal2'
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  : hasVerifiedTotp
                  ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                  : 'bg-zinc-950 border-zinc-800 text-zinc-400'
              }`}
            >
              {currentAal === 'aal2'
                ? 'Sessão MFA (AAL2)'
                : hasVerifiedTotp
                ? 'MFA Configurado (AAL1)'
                : 'Sessão Padrão (AAL1)'}
            </span>
          </div>
        )}
      </div>

      {/* Feedback toast */}
      {feedback && (
        <div
          role="status"
          className={`flex items-start gap-2 px-4 py-3 rounded-xl border text-xs font-medium ${
            feedback.type === 'success'
              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
              : 'bg-rose-500/15 border-rose-500/40 text-rose-200'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span className="leading-relaxed">{feedback.text}</span>
        </div>
      )}

      {/* Admin MFA priority banner */}
      {isAdmin && (
        <div
          className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            hasVerifiedTotp
              ? 'bg-emerald-950/25 border-emerald-500/35'
              : 'bg-amber-950/35 border-[#e5c484]/45'
          }`}
        >
          <div className="space-y-1">
            <p className="text-xs font-semibold text-white flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#e5c484]" />
              <span>
                {hasVerifiedTotp
                  ? 'Proteção Administrativa MFA Ativa'
                  : 'Recomendado para Administradores: Ative o MFA por Aplicativo Autenticador'}
              </span>
            </p>
            <p className="text-[11px] text-zinc-300 leading-relaxed">
              {hasVerifiedTotp
                ? 'Sua conta administrativa exige verificação de 6 dígitos no login e protege ações críticas com confirmação em duas etapas no servidor Supabase Auth.'
                : 'Para proteger aprovações de equipe, dados de clientes, PIX e estornos financeiros, vincule um aplicativo autenticador TOTP (Google Authenticator, Authy, 1Password).'}
            </p>
          </div>
          {!hasVerifiedTotp && !pendingEnrollment && (
            <button
              type="button"
              disabled={isStartingTotp}
              onClick={() => void handleStartTotpEnrollment()}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#e5c484] to-amber-500 text-black text-xs font-semibold shrink-0 cursor-pointer disabled:opacity-60"
            >
              {isStartingTotp ? 'Gerando QR Code...' : 'Configurar MFA Agora'}
            </button>
          )}
        </div>
      )}

      {/* SECTION 1: MFA TOTP (AUTHENTICATOR APP) */}
      <div className="bg-zinc-950/75 border border-zinc-800 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <KeyRound className="w-4 h-4 text-[#e5c484]" />
            <div>
              <h4 className="text-sm font-semibold text-white">
                Autenticação em Duas Etapas (MFA TOTP)
              </h4>
              <p className="text-[11px] text-zinc-400">
                Códigos temporários de 6 dígitos validados pelo Supabase Auth (Google Authenticator, Authy, Microsoft Authenticator).
              </p>
            </div>
          </div>

          {!pendingEnrollment && (
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={totpLabelInput}
                onChange={(e) => setTotpLabelInput(e.target.value)}
                placeholder="Nome do app (opcional)"
                maxLength={40}
                className="w-40 px-3 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-xs text-white placeholder-zinc-500 focus:border-[#e5c484] outline-none"
              />
              <button
                type="button"
                disabled={isStartingTotp}
                onClick={() => void handleStartTotpEnrollment()}
                className="px-3.5 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-[#e5c484]/40 text-xs font-medium text-[#e5c484] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {isStartingTotp ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Plus className="w-3.5 h-3.5" />
                )}
                <span>Adicionar Autenticador</span>
              </button>
            </div>
          )}
        </div>

        {/* Active TOTP Enrollment Flow (QR + Secret + 6-digit verify) */}
        {pendingEnrollment && (
          <div className="p-4 sm:p-5 rounded-xl bg-zinc-900/90 border border-[#e5c484]/40 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#e5c484]">
                Vincular: {pendingEnrollment.friendlyName}
              </p>
              <button
                type="button"
                onClick={() => {
                  setPendingEnrollment(null);
                  setTotpVerifyCode('');
                }}
                className="text-xs text-zinc-400 hover:text-white inline-flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Cancelar</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-[auto_1fr] gap-4 items-center">
              <div className="bg-white p-2.5 rounded-xl w-40 h-40 mx-auto sm:mx-0 flex items-center justify-center">
                <img
                  src={pendingEnrollment.qrCodeUrl}
                  alt="QR Code para aplicativo autenticador"
                  className="w-full h-full object-contain"
                />
              </div>

              <div className="space-y-3">
                <ol className="text-xs text-zinc-300 space-y-1 list-decimal list-inside">
                  <li>Abra seu aplicativo autenticador (Google Authenticator, Authy, etc.).</li>
                  <li>Escaneie o QR Code ao lado ou copie a chave manual abaixo.</li>
                  <li>Digite o código de 6 dígitos gerado pelo aplicativo para ativar.</li>
                </ol>

                <div className="flex items-center gap-2 bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2">
                  <code className="text-[11px] font-mono text-[#e5c484] break-all flex-1 select-all">
                    {pendingEnrollment.secret}
                  </code>
                  <button
                    type="button"
                    onClick={() => void handleCopyTotpSecret()}
                    className="p-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-300 cursor-pointer shrink-0"
                    title="Copiar chave secreta"
                  >
                    {copiedSecret ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>

                <form
                  onSubmit={handleConfirmTotpEnrollment}
                  className="flex flex-wrap items-center gap-2"
                >
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    required
                    disabled={isConfirmingTotp}
                    value={totpVerifyCode}
                    onChange={(e) =>
                      setTotpVerifyCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                    }
                    placeholder="Código 6 dígitos"
                    className="w-40 px-3 py-2 rounded-xl bg-zinc-950 border border-[#e5c484]/40 text-center font-mono text-sm tracking-[0.25em] text-white placeholder-zinc-600 focus:border-[#e5c484] outline-none"
                  />
                  <button
                    type="submit"
                    disabled={isConfirmingTotp || totpVerifyCode.length !== 6}
                    className="px-4 py-2 rounded-xl bg-[#e5c484] text-black text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {isConfirmingTotp ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    )}
                    <span>Validar e Ativar MFA</span>
                  </button>
                </form>
              </div>
            </div>
          </div>
        )}

        {/* List of verified TOTP factors */}
        {isLoadingMfa ? (
          <p className="text-xs text-zinc-400">Consultando fatores MFA no Supabase Auth...</p>
        ) : verifiedMfaFactors.length > 0 ? (
          <div className="space-y-2">
            {verifiedMfaFactors.map((factor) => (
              <div
                key={factor.id}
                className="bg-zinc-900/70 border border-zinc-800 p-3.5 rounded-xl flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center text-emerald-400">
                    <KeyRound className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs font-medium text-white flex items-center gap-2">
                      <span>{factor.friendlyName}</span>
                      <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px]">
                        Verificado (TOTP)
                      </span>
                    </p>
                    <p className="text-[10px] text-zinc-400">
                      Ativado em {new Date(factor.createdAt).toLocaleDateString('pt-BR')}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleRequestRevokeTotp(factor)}
                  className="px-2.5 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                  title="Revogar autenticador"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Revogar</span>
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-3.5 rounded-xl bg-zinc-900/50 border border-zinc-800 text-xs text-zinc-400">
            Nenhum aplicativo autenticador TOTP vinculado. A entrada por senha permanece ativa normalmente.
          </div>
        )}
      </div>

      {/* SECTION 2: PASSKEYS (WEBAUTHN — BIOMETRIA / PIN / PADRÃO DO DISPOSITIVO) */}
      <div className="bg-zinc-950/75 border border-zinc-800 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Fingerprint className="w-4 h-4 text-[#e5c484]" />
            <div>
              <h4 className="text-sm font-semibold text-white">
                Passkeys (WebAuthn — Digital, Rosto ou PIN/Padrão do Aparelho)
              </h4>
              <p className="text-[11px] text-zinc-400">
                Gerenciado pelo sistema operacional do seu dispositivo. O Salão da Lili nunca coleta ou armazena biometria ou desenho de tela.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={newPasskeyName}
              onChange={(e) => setNewPasskeyName(e.target.value)}
              placeholder="Apelido do aparelho"
              maxLength={40}
              disabled={!passkeysServerEnabled || isRegisteringPasskey}
              className="w-40 px-3 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-xs text-white placeholder-zinc-500 focus:border-[#e5c484] outline-none disabled:opacity-50"
            />
            <button
              type="button"
              disabled={!passkeysServerEnabled || !webAuthnEnv?.canAttemptWebAuthnCeremony || isRegisteringPasskey}
              onClick={() => void handleRegisterPasskey()}
              className="px-3.5 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-[#e5c484]/40 text-xs font-medium text-[#e5c484] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              {isRegisteringPasskey ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Plus className="w-3.5 h-3.5" />
              )}
              <span>Vincular Passkey</span>
            </button>
          </div>
        </div>

        {/* Honest WebAuthn + Supabase Server Diagnostics */}
        {isAdmin && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="bg-zinc-900/70 border border-zinc-800 p-3.5 rounded-xl space-y-1">
              <span className="text-xs font-medium text-white block">
                Compatibilidade do Dispositivo & Contexto HTTPS
              </span>
              <p
                className={`text-[11px] leading-relaxed ${
                  webAuthnEnv?.canAttemptWebAuthnCeremony && webAuthnEnv?.platformAuthAvailable
                    ? 'text-emerald-400'
                    : 'text-amber-300'
                }`}
              >
                {webAuthnEnv
                  ? webAuthnEnv.diagnosticsMessage
                  : 'Verificando suporte WebAuthn...'}
              </p>
              {webAuthnEnv && (
                <p className="text-[10px] text-zinc-500 font-mono">
                  Domínio RP: {webAuthnEnv.hostname || 'n/d'} ·{' '}
                  {webAuthnEnv.isEmbeddedIframe ? 'Iframe incorporado' : 'Contexto principal'}
                  {webAuthnEnv.isStandalonePwa ? ' · PWA instalado' : ''}
                </p>
              )}
            </div>

            <div className="bg-zinc-900/70 border border-zinc-800 p-3.5 rounded-xl space-y-1">
              <span className="text-xs font-medium text-white block">
                Provedor de Passkeys no Supabase Auth
              </span>
              <p
                className={`text-[11px] leading-relaxed ${
                  passkeysServerEnabled ? 'text-emerald-400' : 'text-amber-300'
                }`}
              >
                {isLoadingPasskeys
                  ? 'Consultando configuração remota no Supabase Auth...'
                  : passkeysServerEnabled
                  ? `Ativo no servidor Supabase (${passkeys.length} dispositivo(s) vinculado(s))`
                  : passkeysServerMessage ||
                    'Passkeys desativadas nas configurações do projeto Supabase.'}
              </p>
              {passkeysServerEnabled === false && (
                <p className="text-[10px] text-zinc-400 flex items-center gap-1">
                  <Info className="w-3 h-3 text-amber-300 shrink-0" />
                  <span>
                    Habilite Passkeys no painel do Supabase Auth para registrar e autenticar dispositivos sem senha.
                  </span>
                </p>
              )}
            </div>
          </div>
        )}

        {/* Registered Native Passkeys */}
        {passkeysServerEnabled && (
          passkeys.length > 0 ? (
            <div className="space-y-2">
              {passkeys.map((pk) => (
                <div
                  key={pk.id}
                  className="bg-zinc-900/70 border border-zinc-800 p-3.5 rounded-xl flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-zinc-950 border border-zinc-800 flex items-center justify-center text-[#e5c484] shrink-0">
                      <Smartphone className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      {editingPasskeyId === pk.id ? (
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={editingPasskeyName}
                            onChange={(e) => setEditingPasskeyName(e.target.value)}
                            maxLength={60}
                            className="px-2.5 py-1 rounded-lg bg-zinc-950 border border-[#e5c484] text-xs text-white outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => void handleSaveRenamePasskey(pk.id)}
                            className="p-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 cursor-pointer"
                            title="Salvar nome"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingPasskeyId(null)}
                            className="p-1.5 rounded-lg bg-zinc-800 text-zinc-400 cursor-pointer"
                            title="Cancelar edição"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <p className="text-xs font-medium text-white truncate">
                            {pk.friendlyName}
                          </p>
                          <p className="text-[10px] text-zinc-400">
                            Cadastrado em {new Date(pk.createdAt).toLocaleDateString('pt-BR')}
                            {pk.lastUsedAt
                              ? ` · Último uso em ${new Date(pk.lastUsedAt).toLocaleDateString('pt-BR')}`
                              : ''}
                          </p>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {editingPasskeyId !== pk.id && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPasskeyId(pk.id);
                          setEditingPasskeyName(pk.friendlyName);
                        }}
                        className="p-2 rounded-lg bg-zinc-950 hover:bg-zinc-800 text-zinc-300 transition-colors cursor-pointer"
                        title="Renomear dispositivo"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleRevokePasskey(pk)}
                      className="p-2 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 transition-colors cursor-pointer"
                      title="Revogar Passkey"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-3.5 rounded-xl bg-zinc-900/50 border border-zinc-800 text-xs text-zinc-400">
              Nenhuma Passkey vinculada a esta conta até o momento.
            </div>
          )
        )}

        {/* Legacy rows if present */}
        {legacyDevices.length > 0 && (
          <div className="pt-2 space-y-2">
            <p className="text-[11px] text-zinc-400 font-medium">
              Dispositivos registrados em histórico legado:
            </p>
            {legacyDevices.map((dev) => (
              <div
                key={dev.id}
                className="bg-zinc-900/60 border border-zinc-800 p-3 rounded-xl flex items-center justify-between gap-3"
              >
                <div>
                  <p className="text-xs text-white">{dev.deviceLabel}</p>
                  <p className="text-[10px] text-zinc-500">
                    {new Date(dev.createdAt).toLocaleDateString('pt-BR')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleRemoveLegacyDevice(dev.id)}
                  className="p-2 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* SECTION 3: ACTIVE SESSIONS & INACTIVITY LOCK */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-zinc-800">
        <div className="text-xs text-zinc-400 space-y-0.5">
          <p>
            Bloqueio automático por inatividade ativo:{' '}
            <span className="text-zinc-200 font-medium">{sessionTimeoutMinutes} min</span>
          </p>
          <p className="text-[11px] text-zinc-500">
            Operações sensíveis e desbloqueio exigem confirmação real no Supabase Auth.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {onLockSessionNow && (
            <button
              type="button"
              onClick={onLockSessionNow}
              className="px-3.5 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-[#e5c484]/35 text-xs font-medium text-[#e5c484] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Bloquear Sessão Agora</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleRevokeOtherSessions}
            className="px-4 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-xs font-semibold text-rose-300 transition-all cursor-pointer"
          >
            Encerrar Todas as Outras Sessões
          </button>
        </div>
      </div>

      <ConfirmModal
        isOpen={confirmState.isOpen}
        title={confirmState.title}
        message={confirmState.message}
        confirmLabel={confirmState.confirmLabel}
        isDestructive={confirmState.isDestructive}
        onConfirm={confirmState.onConfirm}
        onCancel={() => setConfirmState((prev) => ({ ...prev, isOpen: false }))}
      />

      <StepUpAuthModal
        isOpen={stepUpState.isOpen}
        actionTitle={stepUpState.actionTitle}
        actionDescription={stepUpState.actionDescription}
        requireTotpIfEnrolled={true}
        onVerified={stepUpState.onVerified}
        onCancel={() => setStepUpState((prev) => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
};
