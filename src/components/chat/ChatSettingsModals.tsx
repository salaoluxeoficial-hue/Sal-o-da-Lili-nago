import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Check,
  Copy,
  Download,
  History,
  Lock,
  Search,
  Trash2,
  X,
} from 'lucide-react';

export type ActiveChatSettingsModal =
  | 'notifications'
  | 'privacy'
  | 'history'
  | 'clear-confirm'
  | null;

export interface ChatPreferencesState {
  soundEnabled: boolean;
  visualAlertsEnabled: boolean;
  appointmentReminders: boolean;
  confirmBeforeShare: boolean;
  hideSensitivePreview: boolean;
  showReadStatus: boolean;
}

export interface ChatHistoryEntry {
  id: string;
  senderLabel: string;
  text: string;
  timestamp: string;
  attachmentLabel?: string;
}

export interface ChatSettingsModalsProps {
  activeModal: ActiveChatSettingsModal;
  onClose: () => void;
  chatTitle: string;
  preferences: ChatPreferencesState;
  onUpdatePreferences: (patch: Partial<ChatPreferencesState>) => void;
  onResetLocalPreferences: () => void;
  historyEntries: ChatHistoryEntry[];
  clearConfirmDescription: string;
  onConfirmClearChat: () => void;
  onRestoreClearedHistory?: () => void;
  hasHiddenHistory?: boolean;
}

export const DEFAULT_CHAT_PREFERENCES: ChatPreferencesState = {
  soundEnabled: true,
  visualAlertsEnabled: true,
  appointmentReminders: true,
  confirmBeforeShare: true,
  hideSensitivePreview: false,
  showReadStatus: true,
};

export const ChatSettingsModals: React.FC<ChatSettingsModalsProps> = ({
  activeModal,
  onClose,
  chatTitle,
  preferences,
  onUpdatePreferences,
  onResetLocalPreferences,
  historyEntries,
  clearConfirmDescription,
  onConfirmClearChat,
  onRestoreClearedHistory,
  hasHiddenHistory = false,
}) => {
  const [historyQuery, setHistoryQuery] = useState('');
  const [historyFilter, setHistoryFilter] = useState<'all' | 'attachments'>('all');
  const [copiedNotice, setCopiedNotice] = useState(false);
  const [prefsResetNotice, setPrefsResetNotice] = useState(false);
  const [browserNotifStatus, setBrowserNotifStatus] = useState<string>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return window.Notification.permission;
  });

  useEffect(() => {
    if (activeModal !== 'notifications') return;
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setBrowserNotifStatus('unsupported');
      return;
    }
    setBrowserNotifStatus(window.Notification.permission);
  }, [activeModal]);

  const filteredHistory = useMemo(() => {
    const q = historyQuery.trim().toLowerCase();
    return historyEntries.filter((entry) => {
      if (historyFilter === 'attachments' && !entry.attachmentLabel) return false;
      if (!q) return true;
      return (
        entry.text.toLowerCase().includes(q) ||
        entry.senderLabel.toLowerCase().includes(q) ||
        (entry.attachmentLabel ?? '').toLowerCase().includes(q)
      );
    });
  }, [historyEntries, historyQuery, historyFilter]);

  if (!activeModal) return null;

  const handleRequestBrowserPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const result = await window.Notification.requestPermission();
      setBrowserNotifStatus(result);
    } catch {
      // Ignore unsupported prompt errors
    }
  };

  const handleCopyTranscript = async () => {
    const content = filteredHistory
      .map(
        (item) =>
          `[${item.timestamp}] ${item.senderLabel}: ${item.text}${
            item.attachmentLabel ? ` (${item.attachmentLabel})` : ''
          }`
      )
      .join('\n');
    try {
      await navigator.clipboard.writeText(content || 'Sem mensagens registradas.');
      setCopiedNotice(true);
      window.setTimeout(() => setCopiedNotice(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleExportTranscript = () => {
    const content = filteredHistory
      .map(
        (item) =>
          `[${item.timestamp}] ${item.senderLabel}: ${item.text}${
            item.attachmentLabel ? ` (${item.attachmentLabel})` : ''
          }`
      )
      .join('\n');
    const blob = new Blob([`${chatTitle}\n\n${content || 'Sem mensagens.'}\n`], {
      type: 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `historico-chat-salao-da-lili.txt`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="bg-zinc-950 border border-[#e5c484]/40 rounded-3xl w-full max-w-md p-5 sm:p-6 shadow-2xl max-h-[88dvh] overflow-y-auto relative space-y-4">
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar configurações"
          className="absolute top-4 right-4 p-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        {activeModal === 'notifications' && (
          <div className="space-y-4">
            <div className="pr-8">
              <h3 className="font-serif text-lg text-[#e5c484] flex items-center gap-2">
                <Bell className="w-4 h-4" />
                <span>Notificações</span>
              </h3>
              <p className="text-xs text-zinc-400 mt-1">
                Gerencie alertas sonoros, avisos visuais e lembretes de {chatTitle}.
              </p>
            </div>

            <div className="space-y-2">
              {[
                {
                  key: 'soundEnabled' as const,
                  title: 'Som de novas mensagens',
                  desc: 'Sinal discreto ao receber resposta no atendimento.',
                },
                {
                  key: 'visualAlertsEnabled' as const,
                  title: 'Alertas visuais no chat',
                  desc: 'Destacar mensagens recém-chegadas na conversa.',
                },
                {
                  key: 'appointmentReminders' as const,
                  title: 'Avisos de agenda e horários',
                  desc: 'Priorizar confirmações e retornos de agendamento.',
                },
              ].map((item) => (
                <label
                  key={item.key}
                  className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-zinc-900/75 border border-zinc-800 cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-white">{item.title}</p>
                    <p className="text-[11px] text-[#b8a394]">{item.desc}</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={preferences[item.key]}
                    onChange={(e) => onUpdatePreferences({ [item.key]: e.target.checked })}
                    className="w-4 h-4 accent-[#e5c484] shrink-0"
                  />
                </label>
              ))}
            </div>

            <div className="p-3 rounded-2xl bg-zinc-900/70 border border-[#e5c484]/25 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-zinc-300">Permissão do navegador</span>
                <span className="font-medium text-[#e5c484]">
                  {browserNotifStatus === 'granted'
                    ? 'Ativada'
                    : browserNotifStatus === 'denied'
                    ? 'Bloqueada'
                    : browserNotifStatus === 'unsupported'
                    ? 'Indisponível'
                    : 'Pendente'}
                </span>
              </div>
              {browserNotifStatus === 'default' && (
                <button
                  type="button"
                  onClick={handleRequestBrowserPermission}
                  className="w-full min-h-[38px] rounded-xl bg-[#e5c484]/15 hover:bg-[#e5c484]/25 border border-[#e5c484]/40 text-xs font-semibold text-[#e5c484] cursor-pointer"
                >
                  Autorizar notificações do navegador
                </button>
              )}
            </div>
          </div>
        )}

        {activeModal === 'privacy' && (
          <div className="space-y-4">
            <div className="pr-8">
              <h3 className="font-serif text-lg text-[#e5c484] flex items-center gap-2">
                <Lock className="w-4 h-4" />
                <span>Privacidade</span>
              </h3>
              <p className="text-xs text-zinc-400 mt-1">
                Controle de permissões, leitura e preferências locais do atendimento.
              </p>
            </div>

            <div className="space-y-2">
              {[
                {
                  key: 'confirmBeforeShare' as const,
                  title: 'Solicitar confirmação para localização e contato',
                  desc: 'Nunca enviar localização ou agenda sem aprovação explícita.',
                },
                {
                  key: 'showReadStatus' as const,
                  title: 'Exibir status online e leitura',
                  desc: 'Manter indicadores de disponibilidade e visualização.',
                },
                {
                  key: 'hideSensitivePreview' as const,
                  title: 'Modo discreto de pré-visualização',
                  desc: 'Reduzir exposição de dados sensíveis ao alternar conversas.',
                },
              ].map((item) => (
                <label
                  key={item.key}
                  className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-zinc-900/75 border border-zinc-800 cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-white">{item.title}</p>
                    <p className="text-[11px] text-[#b8a394]">{item.desc}</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={preferences[item.key]}
                    onChange={(e) => onUpdatePreferences({ [item.key]: e.target.checked })}
                    className="w-4 h-4 accent-[#e5c484] shrink-0"
                  />
                </label>
              ))}
            </div>

            <div className="pt-1 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  onResetLocalPreferences();
                  setPrefsResetNotice(true);
                  window.setTimeout(() => setPrefsResetNotice(false), 2500);
                }}
                className="w-full min-h-[40px] px-4 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-medium text-zinc-200 cursor-pointer"
              >
                {prefsResetNotice
                  ? 'Preferências locais restauradas'
                  : 'Restaurar preferências padrão de privacidade'}
              </button>
            </div>
          </div>
        )}

        {activeModal === 'history' && (
          <div className="space-y-3.5">
            <div className="pr-8">
              <h3 className="font-serif text-lg text-[#e5c484] flex items-center gap-2">
                <History className="w-4 h-4" />
                <span>Histórico de Conversas</span>
              </h3>
              <p className="text-xs text-zinc-400 mt-1">
                {historyEntries.length} registro(s) nesta conversa.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={historyQuery}
                  onChange={(e) => setHistoryQuery(e.target.value)}
                  placeholder="Pesquisar mensagens..."
                  className="w-full h-9 bg-zinc-900 border border-zinc-800 rounded-xl pl-8 pr-3 text-xs text-zinc-100 placeholder-zinc-500 focus:border-[#e5c484] outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() =>
                  setHistoryFilter((prev) => (prev === 'all' ? 'attachments' : 'all'))
                }
                className={`h-9 px-3 rounded-xl border text-[11px] font-medium cursor-pointer shrink-0 ${
                  historyFilter === 'attachments'
                    ? 'bg-[#e5c484]/18 border-[#e5c484]/55 text-[#e5c484]'
                    : 'bg-zinc-900 border-zinc-800 text-zinc-300'
                }`}
              >
                {historyFilter === 'attachments' ? 'Só anexos' : 'Todos'}
              </button>
            </div>

            {hasHiddenHistory && onRestoreClearedHistory && (
              <button
                type="button"
                onClick={onRestoreClearedHistory}
                className="w-full py-2 px-3 rounded-xl bg-[#e5c484]/12 border border-[#e5c484]/35 text-[11px] font-medium text-[#e5c484] cursor-pointer"
              >
                Restaurar mensagens ocultadas na tela
              </button>
            )}

            <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
              {filteredHistory.length === 0 ? (
                <p className="text-xs text-zinc-500 text-center py-6">
                  Nenhuma mensagem encontrada para este filtro.
                </p>
              ) : (
                filteredHistory.map((item) => (
                  <div
                    key={item.id}
                    className="p-2.5 rounded-xl bg-zinc-900/75 border border-zinc-800/90 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2 text-[10px]">
                      <span className="font-semibold text-[#e5c484] truncate">
                        {item.senderLabel}
                      </span>
                      <span className="text-zinc-500 tabular-nums">{item.timestamp}</span>
                    </div>
                    <p className="text-xs text-zinc-200 leading-snug break-words">
                      {item.text}
                    </p>
                    {item.attachmentLabel && (
                      <p className="text-[10px] text-[#b8a394]">{item.attachmentLabel}</p>
                    )}
                  </div>
                ))
              )}
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={handleCopyTranscript}
                className="flex-1 min-h-[38px] px-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-medium text-zinc-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {copiedNotice ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-[#e5c484]" />
                )}
                <span>{copiedNotice ? 'Copiado' : 'Copiar resumo'}</span>
              </button>

              <button
                type="button"
                onClick={handleExportTranscript}
                className="flex-1 min-h-[38px] px-3 rounded-xl bg-[#e5c484]/15 hover:bg-[#e5c484]/25 border border-[#e5c484]/40 text-xs font-semibold text-[#e5c484] inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Exportar .txt</span>
              </button>
            </div>
          </div>
        )}

        {activeModal === 'clear-confirm' && (
          <div className="space-y-4">
            <div className="pr-8">
              <h3 className="font-serif text-lg text-white flex items-center gap-2">
                <Trash2 className="w-4 h-4 text-[#e5c484]" />
                <span>Limpar conversa?</span>
              </h3>
              <p className="text-xs text-zinc-300 mt-2 leading-relaxed">
                {clearConfirmDescription}
              </p>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 min-h-[42px] px-4 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-medium text-zinc-200 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  onConfirmClearChat();
                  onClose();
                }}
                className="flex-1 min-h-[42px] px-4 rounded-xl bg-rose-500/90 hover:bg-rose-500 text-black text-xs font-bold cursor-pointer"
              >
                Confirmar limpeza
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
