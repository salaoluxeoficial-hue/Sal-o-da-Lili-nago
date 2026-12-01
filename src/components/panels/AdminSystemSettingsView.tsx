import React, { useEffect, useState } from 'react';
import {
  Settings,
  ShieldCheck,
  Database,
  Lock,
  Mail,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Save,
  Building2,
} from 'lucide-react';
import { AuthSession, SystemSettings } from '../../types/salon';
import { isSupabaseConfigured, supabase } from '../../utils/supabaseClient';
import { updateEmailWithReauth, updatePasswordWithReauth } from '../../services/authService';
import { ConfirmModal } from '../modals/ConfirmModal';
import { BiometricSecuritySection } from '../security/BiometricSecuritySection';

interface AdminSystemSettingsViewProps {
  authSession: AuthSession;
  systemSettings?: SystemSettings;
  onSaveSystemSettings?: (
    next: SystemSettings
  ) => Promise<{ ok: boolean; message: string }> | void;
  onLockSessionNow?: () => void;
}

const DEFAULT_SALON_SYSTEM_SETTINGS: SystemSettings = {
  salonName: 'Salão da Lili',
  address: 'Alameda Champanhe, 420 · Jardins, São Paulo - SP',
  openingHoursWeekdays: '09:00 – 20:00',
  openingHoursSaturday: '09:00 – 18:00',
  openingHoursSunday: 'Fechado',
  cancellationPolicy:
    'Cancelamentos e remarcações podem ser solicitados com antecedência pelo Portal do Cliente.',
  defaultDepositPercentage: 50,
  sessionTimeoutMinutes: 120,
};

export const AdminSystemSettingsView: React.FC<AdminSystemSettingsViewProps> = ({
  authSession,
  systemSettings,
  onSaveSystemSettings,
  onLockSessionNow,
}) => {
  const [dbStatus, setDbStatus] = useState<'online' | 'offline'>(
    isSupabaseConfigured ? 'online' : 'offline'
  );
  const [lastCheck, setLastCheck] = useState<string>(new Date().toLocaleTimeString('pt-BR'));
  const [checkingDb, setCheckingDb] = useState(false);

  // Salon institutional settings state
  const [salonForm, setSalonForm] = useState<SystemSettings>(
    systemSettings ?? DEFAULT_SALON_SYSTEM_SETTINGS
  );
  const [savingSalon, setSavingSalon] = useState(false);

  useEffect(() => {
    if (systemSettings) {
      setSalonForm(systemSettings);
    }
  }, [systemSettings]);

  // Password change state (requires currentPassword re-authentication)
  const [currentPasswordForPass, setCurrentPasswordForPass] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  // Email change state (requires currentPassword re-authentication)
  const [currentPasswordForEmail, setCurrentPasswordForEmail] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [savingEmail, setSavingEmail] = useState(false);

  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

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

  const showFeedback = (msg: string) => {
    setErrorMsg(null);
    setFeedback(msg);
    window.setTimeout(() => setFeedback(null), 4000);
  };

  const showError = (msg: string) => {
    setFeedback(null);
    setErrorMsg(msg);
  };

  const handleTestDatabaseConnection = async () => {
    setCheckingDb(true);
    setErrorMsg(null);
    try {
      if (isSupabaseConfigured && supabase) {
        const { error } = await supabase.from('profiles').select('id').limit(1);
        setDbStatus(error ? 'offline' : 'online');
      } else {
        setDbStatus('offline');
      }
    } catch {
      setDbStatus('offline');
    } finally {
      setCheckingDb(false);
      setLastCheck(new Date().toLocaleTimeString('pt-BR'));
      showFeedback('Verificação de conectividade concluída.');
    }
  };

  const handleSaveSalonSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSavingSalon(true);
    try {
      const payload: SystemSettings = {
        ...salonForm,
        salonName: salonForm.salonName.trim() || 'Salão da Lili',
        address: salonForm.address.trim(),
        openingHoursWeekdays: salonForm.openingHoursWeekdays.trim() || '09:00 – 20:00',
        openingHoursSaturday: salonForm.openingHoursSaturday.trim() || '09:00 – 18:00',
        openingHoursSunday: salonForm.openingHoursSunday.trim() || 'Fechado',
        cancellationPolicy: salonForm.cancellationPolicy.trim(),
        defaultDepositPercentage: Math.min(
          100,
          Math.max(0, Number(salonForm.defaultDepositPercentage) || 50)
        ),
        sessionTimeoutMinutes: Math.min(
          480,
          Math.max(5, Number(salonForm.sessionTimeoutMinutes) || 120)
        ),
      };

      const res = await onSaveSystemSettings?.(payload);
      if (res && !res.ok) {
        showError(res.message);
        return;
      }
      showFeedback(res?.message || 'Configurações do salão salvas com sucesso.');
    } finally {
      setSavingSalon(false);
    }
  };

  const handleChangePassword = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!currentPasswordForPass) {
      showError('Informe sua senha atual para confirmar a alteração.');
      return;
    }
    if (newPassword.length < 8) {
      showError('A nova senha deve ter pelo menos 8 caracteres.');
      return;
    }
    if (newPassword !== confirmPassword) {
      showError('A confirmação da nova senha não coincide.');
      return;
    }

    setConfirmState({
      isOpen: true,
      title: 'Confirmação de Alteração de Senha',
      message: 'Confirma a atualização da sua senha de acesso administrativo?',
      confirmLabel: 'CONFIRMAR',
      isDestructive: false,
      onConfirm: async () => {
        setConfirmState((prev) => ({ ...prev, isOpen: false }));
        setSavingPassword(true);
        try {
          const res = await updatePasswordWithReauth({
            currentEmail: authSession.email ?? '',
            currentPassword: currentPasswordForPass,
            newPassword,
          });
          if (!res.ok) {
            showError(res.message);
            return;
          }
          setCurrentPasswordForPass('');
          setNewPassword('');
          setConfirmPassword('');
          showFeedback(res.message || 'Senha alterada com sucesso.');
        } finally {
          setSavingPassword(false);
        }
      },
    });
  };

  const handleChangeEmail = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!currentPasswordForEmail) {
      showError('Informe sua senha atual para autorizar a troca de e-mail.');
      return;
    }
    if (!newEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail.trim())) {
      showError('Informe um endereço de e-mail válido.');
      return;
    }

    setConfirmState({
      isOpen: true,
      title: 'Confirmação de Alteração de E-mail',
      message: `Deseja solicitar a alteração do e-mail administrativo para ${newEmail.trim()}?`,
      confirmLabel: 'CONFIRMAR',
      isDestructive: false,
      onConfirm: async () => {
        setConfirmState((prev) => ({ ...prev, isOpen: false }));
        setSavingEmail(true);
        try {
          const res = await updateEmailWithReauth({
            currentEmail: authSession.email ?? '',
            currentPassword: currentPasswordForEmail,
            newEmail,
          });
          if (!res.ok) {
            showError(res.message);
            return;
          }
          setCurrentPasswordForEmail('');
          setNewEmail('');
          showFeedback(
            res.message ||
              'Solicitação de alteração de e-mail enviada. Confirme na caixa de entrada.'
          );
        } finally {
          setSavingEmail(false);
        }
      },
    });
  };

  return (
    <div className="space-y-8 animate-fadeIn">
      {/* Header */}
      <div className="bg-gradient-to-r from-zinc-900/90 via-zinc-900/50 to-zinc-950 p-6 rounded-2xl border border-[#e5c484]/30 shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#e5c484]/10 border border-[#e5c484]/30 text-[#e5c484] text-xs font-semibold uppercase tracking-wider mb-2">
            <Settings className="w-3.5 h-3.5" />
            <span>Configurações & Segurança</span>
          </div>
          <h2 className="font-serif text-2xl text-white tracking-wide">
            Configurações do Salão & Segurança da Conta
          </h2>
          <p className="text-sm text-zinc-400 mt-1 max-w-2xl">
            Dados institucionais públicos, regras de agendamento, credenciais autenticadas e proteção biométrica.
          </p>
        </div>
        {feedback && (
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-medium">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{feedback}</span>
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/35 text-xs text-rose-300 flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Institutional & Operating Rules Settings */}
      <form
        onSubmit={handleSaveSalonSettings}
        className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-6 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-zinc-800">
          <div>
            <h3 className="font-serif text-lg text-white flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#e5c484]" />
              <span>Configurações Gerais do Salão</span>
            </h3>
            <p className="text-xs text-zinc-400">
              Informações exibidas na página pública e regras padrão de sinal e política de atendimento.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">
              Nome do Salão
            </label>
            <input
              type="text"
              value={salonForm.salonName}
              onChange={(e) => setSalonForm((p) => ({ ...p, salonName: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white focus:border-[#e5c484] outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">
              Endereço Oficial
            </label>
            <input
              type="text"
              value={salonForm.address}
              onChange={(e) => setSalonForm((p) => ({ ...p, address: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white focus:border-[#e5c484] outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">
              Horário (Segunda a Sexta)
            </label>
            <input
              type="text"
              value={salonForm.openingHoursWeekdays}
              onChange={(e) =>
                setSalonForm((p) => ({ ...p, openingHoursWeekdays: e.target.value }))
              }
              className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white focus:border-[#e5c484] outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">
              Horário (Sábado)
            </label>
            <input
              type="text"
              value={salonForm.openingHoursSaturday}
              onChange={(e) =>
                setSalonForm((p) => ({ ...p, openingHoursSaturday: e.target.value }))
              }
              className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white focus:border-[#e5c484] outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">
              Horário (Domingo e Feriados)
            </label>
            <input
              type="text"
              value={salonForm.openingHoursSunday}
              onChange={(e) =>
                setSalonForm((p) => ({ ...p, openingHoursSunday: e.target.value }))
              }
              className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white focus:border-[#e5c484] outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Sinal Padrão (%)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={salonForm.defaultDepositPercentage}
                onChange={(e) =>
                  setSalonForm((p) => ({
                    ...p,
                    defaultDepositPercentage: Number(e.target.value) || 0,
                  }))
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white focus:border-[#e5c484] outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Tempo Sessão (min)
              </label>
              <input
                type="number"
                min={5}
                max={480}
                value={salonForm.sessionTimeoutMinutes}
                onChange={(e) =>
                  setSalonForm((p) => ({
                    ...p,
                    sessionTimeoutMinutes: Number(e.target.value) || 120,
                  }))
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white focus:border-[#e5c484] outline-none"
              />
            </div>
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">
              Política de Cancelamento e Reagendamento
            </label>
            <textarea
              rows={2}
              value={salonForm.cancellationPolicy}
              onChange={(e) =>
                setSalonForm((p) => ({ ...p, cancellationPolicy: e.target.value }))
              }
              className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white focus:border-[#e5c484] outline-none resize-none"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingSalon}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#e5c484] to-amber-500 text-black text-xs font-semibold flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            <span>{savingSalon ? 'Salvando...' : 'SALVAR CONFIGURAÇÕES DO SALÃO'}</span>
          </button>
        </div>
      </form>

      {/* Database Connection Status Section */}
      <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-zinc-800">
          <div>
            <h3 className="font-serif text-lg text-white flex items-center gap-2">
              <Database className="w-4 h-4 text-[#e5c484]" />
              <span>Conectividade do Sistema</span>
            </h3>
            <p className="text-xs text-zinc-400">
              Monitoramento do serviço de armazenamento e sincronização em nuvem
            </p>
          </div>
          <button
            type="button"
            onClick={handleTestDatabaseConnection}
            disabled={checkingDb}
            className="px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-semibold text-zinc-200 flex items-center gap-2 transition-all cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#e5c484] ${checkingDb ? 'animate-spin' : ''}`} />
            <span>Testar Conexão</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="bg-zinc-950/80 border border-zinc-800 p-4 rounded-xl flex items-center justify-between">
            <div>
              <span className="text-xs text-zinc-400">Estado da Conexão</span>
              <p className="font-serif text-base font-semibold text-white mt-0.5">
                {dbStatus === 'online' ? 'Serviço Conectado' : 'Serviço Indisponível'}
              </p>
            </div>
            <span
              className={`w-3 h-3 rounded-full ${
                dbStatus === 'online'
                  ? 'bg-emerald-500 shadow-lg shadow-emerald-500/50'
                  : 'bg-rose-500'
              }`}
            />
          </div>

          <div className="bg-zinc-950/80 border border-zinc-800 p-4 rounded-xl flex items-center justify-between">
            <div>
              <span className="text-xs text-zinc-400">Última Verificação</span>
              <p className="font-mono text-sm text-[#e5c484] mt-0.5">{lastCheck}</p>
            </div>
            <ShieldCheck className="w-5 h-5 text-[#e5c484]" />
          </div>
        </div>
      </div>

      {/* Account Security Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Change Password */}
        <form
          onSubmit={handleChangePassword}
          className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-6 space-y-4"
        >
          <h3 className="font-serif text-lg text-white flex items-center gap-2 pb-3 border-b border-zinc-800">
            <Lock className="w-4 h-4 text-[#e5c484]" />
            <span>Alterar Senha de Acesso</span>
          </h3>
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">
              Senha Atual (reautenticação)
            </label>
            <input
              type="password"
              value={currentPasswordForPass}
              onChange={(e) => setCurrentPasswordForPass(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white focus:border-[#e5c484] outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">
              Nova Senha (mín. 8 caracteres)
            </label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white focus:border-[#e5c484] outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">
              Confirmar Nova Senha
            </label>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white focus:border-[#e5c484] outline-none"
            />
          </div>
          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={savingPassword}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#e5c484] to-amber-500 text-black text-xs font-semibold flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              <span>{savingPassword ? 'Atualizando...' : 'ATUALIZAR SENHA'}</span>
            </button>
          </div>
        </form>

        {/* Change Email */}
        <form
          onSubmit={handleChangeEmail}
          className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-6 space-y-4"
        >
          <h3 className="font-serif text-lg text-white flex items-center gap-2 pb-3 border-b border-zinc-800">
            <Mail className="w-4 h-4 text-[#e5c484]" />
            <span>Alterar E-mail Administrativo</span>
          </h3>
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">
              Senha Atual (reautenticação)
            </label>
            <input
              type="password"
              value={currentPasswordForEmail}
              onChange={(e) => setCurrentPasswordForEmail(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white focus:border-[#e5c484] outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">
              Novo Endereço de E-mail
            </label>
            <input
              type="email"
              placeholder="diretoria@salaodalili.com.br"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white focus:border-[#e5c484] outline-none"
            />
            <p className="text-[11px] text-zinc-500 mt-1">
              Uma confirmação será enviada para validar o novo endereço.
            </p>
          </div>
          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={savingEmail}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#e5c484] to-amber-500 text-black text-xs font-semibold flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              <span>{savingEmail ? 'Enviando...' : 'SOLICITAR ALTERAÇÃO DE E-MAIL'}</span>
            </button>
          </div>
        </form>
      </div>

      <BiometricSecuritySection
        portalName="Painel Administrativo"
        userId={authSession.userId}
        userEmail={authSession.email}
        isAdmin={true}
        sessionTimeoutMinutes={salonForm.sessionTimeoutMinutes}
        onLockSessionNow={onLockSessionNow}
      />

      <ConfirmModal
        isOpen={confirmState.isOpen}
        title={confirmState.title}
        message={confirmState.message}
        confirmLabel={confirmState.confirmLabel}
        isDestructive={confirmState.isDestructive}
        onConfirm={confirmState.onConfirm}
        onCancel={() => setConfirmState((prev) => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
};
