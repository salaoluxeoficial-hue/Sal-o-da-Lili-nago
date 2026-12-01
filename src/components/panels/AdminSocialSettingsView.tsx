import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Info,
  Plus,
  Power,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { SocialNetworkConfig, SocialPlatformId } from '../../types/salon';
import { normalizeExternalUrl } from '../../utils/contactLinks';
import { SocialPlatformIcon } from '../icons/BrandIcons';
import { ConfirmModal } from '../modals/ConfirmModal';

interface AdminSocialSettingsViewProps {
  socialNetworks: SocialNetworkConfig[];
  onSaveSocialNetworks: (
    next: SocialNetworkConfig[]
  ) => Promise<{ ok: boolean; message?: string }> | void;
  onDeleteSocialNetwork?: (
    id: string
  ) => Promise<{ ok: boolean; message?: string }> | void;
}

const PLATFORM_OPTIONS: Array<{ id: SocialPlatformId; label: string }> = [
  { id: 'instagram', label: 'Instagram' },
  { id: 'youtube', label: 'YouTube' },
  { id: 'tiktok', label: 'TikTok' },
  { id: 'facebook', label: 'Facebook' },
  { id: 'x', label: 'X (Twitter)' },
  { id: 'whatsapp', label: 'WhatsApp' },
  { id: 'outro', label: 'Outro canal' },
];

const PLATFORM_ACCENT: Record<SocialPlatformId, string> = {
  instagram: 'text-[#e5c484] bg-[#e5c484]/12 border-[#e5c484]/35',
  youtube: 'text-rose-400 bg-rose-500/12 border-rose-500/35',
  tiktok: 'text-zinc-100 bg-zinc-800/80 border-zinc-600/60',
  facebook: 'text-sky-400 bg-sky-500/12 border-sky-500/35',
  x: 'text-zinc-100 bg-zinc-800/80 border-zinc-600/60',
  whatsapp: 'text-emerald-400 bg-emerald-500/12 border-emerald-500/35',
  outro: 'text-[#dfd0c3] bg-zinc-800/80 border-zinc-700',
};

export const AdminSocialSettingsView: React.FC<AdminSocialSettingsViewProps> = ({
  socialNetworks,
  onSaveSocialNetworks,
  onDeleteSocialNetwork,
}) => {
  const [items, setItems] = useState<SocialNetworkConfig[]>(socialNetworks);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Unified modal state (create or edit)
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formPlatform, setFormPlatform] = useState<SocialPlatformId>('instagram');
  const [formLabel, setFormLabel] = useState('Instagram');
  const [formHandle, setFormHandle] = useState('');
  const [formUrl, setFormUrl] = useState('');
  const [formEnabled, setFormEnabled] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Delete confirmation modal
  const [networkToDelete, setNetworkToDelete] = useState<SocialNetworkConfig | null>(null);

  useEffect(() => {
    setItems(socialNetworks);
  }, [socialNetworks]);

  useEffect(() => {
    if (!isModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isModalOpen]);

  const openCreateModal = () => {
    setEditingId(null);
    setFormPlatform('instagram');
    setFormLabel('Instagram');
    setFormHandle('');
    setFormUrl('');
    setFormEnabled(true);
    setFormError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (net: SocialNetworkConfig) => {
    const resolvedPlatform = (net.platform ??
      (PLATFORM_OPTIONS.some((p) => p.id === net.id)
        ? net.id
        : 'outro')) as SocialPlatformId;

    setEditingId(net.id);
    setFormPlatform(resolvedPlatform);
    setFormLabel(net.label);
    setFormHandle(net.handleOrSubtitle);
    setFormUrl(net.url);
    setFormEnabled(net.enabled);
    setFormError(null);
    setIsModalOpen(true);
  };

  const persistList = async (
    nextList: SocialNetworkConfig[],
    successMsg: string
  ): Promise<boolean> => {
    setItems(nextList);
    setIsSaving(true);
    try {
      const res = await onSaveSocialNetworks(nextList);
      if (res && res.ok === false) {
        setFeedback({
          type: 'error',
          text: res.message || 'Erro ao salvar redes sociais no banco de dados.',
        });
        return false;
      }
      setFeedback({ type: 'success', text: successMsg });
      return true;
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleEnabled = async (net: SocialNetworkConfig) => {
    if (!net.enabled && !normalizeExternalUrl(net.url)) {
      openEditModal(net);
      setFormError('Informe um link válido (https://...) antes de ativar esta rede.');
      return;
    }

    const updated = items.map((item) =>
      item.id === net.id ? { ...item, enabled: !item.enabled } : item
    );
    await persistList(
      updated,
      `${net.label} ${!net.enabled ? 'ativada' : 'desativada'} na área pública.`
    );
  };

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmedLabel = formLabel.trim();
    if (!trimmedLabel) {
      setFormError('Informe o nome de exibição da rede social.');
      return;
    }

    const normalizedUrl = normalizeExternalUrl(formUrl);
    if (formUrl.trim() && !normalizedUrl) {
      setFormError('URL inválida. Utilize um endereço http:// ou https:// válido.');
      return;
    }

    if (formEnabled && !normalizedUrl) {
      setFormError('Redes ativas precisam de um link válido configurado.');
      return;
    }

    const cleanHandle = formHandle.trim() || trimmedLabel;
    let updated: SocialNetworkConfig[];

    if (editingId) {
      updated = items.map((item) =>
        item.id === editingId
          ? {
              ...item,
              platform: formPlatform,
              label: trimmedLabel,
              handleOrSubtitle: cleanHandle,
              url: normalizedUrl ?? '',
              enabled: formEnabled,
            }
          : item
      );
    } else {
      const newEntry: SocialNetworkConfig = {
        id: `social-${Date.now()}`,
        platform: formPlatform,
        label: trimmedLabel,
        handleOrSubtitle: cleanHandle,
        url: normalizedUrl ?? '',
        enabled: formEnabled,
        sortOrder: items.length,
      };
      updated = [...items, newEntry];
    }

    const ok = await persistList(
      updated,
      `${trimmedLabel} salvo e sincronizado com a área pública.`
    );
    if (ok) {
      setIsModalOpen(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!networkToDelete) return;
    const target = networkToDelete;
    setNetworkToDelete(null);

    const remaining = items
      .filter((n) => n.id !== target.id)
      .map((n, idx) => ({ ...n, sortOrder: idx }));
    setItems(remaining);

    if (onDeleteSocialNetwork) {
      const res = await onDeleteSocialNetwork(target.id);
      if (res && res.ok === false) {
        setFeedback({
          type: 'error',
          text: res.message || 'Erro ao remover rede social do banco de dados.',
        });
        return;
      }
      setFeedback({ type: 'success', text: `${target.label} removida com sucesso.` });
    } else {
      await persistList(remaining, `${target.label} removida com sucesso.`);
    }
  };

  const activePreviewList = items.filter(
    (n) => n.enabled && Boolean(normalizeExternalUrl(n.url))
  );

  return (
    <div className="space-y-6">
      {/* Unified Header & Action */}
      <div className="bg-zinc-900/70 border border-zinc-800/90 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3 max-w-2xl">
          <Info className="w-4 h-4 text-[#e5c484] shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <h3 className="font-serif text-lg text-white">
              Canais Oficiais do Salão
            </h3>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Gerencie todas as redes sociais em uma lista única. Apenas redes ativas com link válido aparecem no acesso &ldquo;Redes sociais&rdquo; do menu público.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl bg-gradient-to-r from-[#e5c484] via-amber-400 to-[#c9a461] hover:brightness-110 text-black text-xs font-semibold shadow-md cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Adicionar Rede Social</span>
        </button>
      </div>

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`px-4 py-3 rounded-xl border text-xs flex items-center justify-between gap-3 ${
            feedback.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
              : 'bg-rose-500/10 border-rose-500/35 text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-zinc-400 hover:text-white cursor-pointer"
            aria-label="Fechar aviso"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Structured Unified Table / List */}
      <div className="bg-zinc-900/60 border border-zinc-800/85 rounded-2xl overflow-hidden">
        {items.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm text-zinc-200 font-medium">
              Nenhuma rede social cadastrada
            </p>
            <p className="text-xs text-zinc-400">
              Clique em &ldquo;Adicionar Rede Social&rdquo; para publicar seus perfis oficiais.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-zinc-800/80">
            {items.map((network) => {
              const platformKey = (network.platform ??
                (PLATFORM_OPTIONS.some((p) => p.id === network.id)
                  ? network.id
                  : 'outro')) as SocialPlatformId;
              const validPreviewUrl = normalizeExternalUrl(network.url);

              return (
                <div
                  key={network.id}
                  className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-zinc-900/70 transition-colors"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                        PLATFORM_ACCENT[platformKey] ?? PLATFORM_ACCENT.outro
                      }`}
                    >
                      <SocialPlatformIcon platform={platformKey} className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="font-serif text-sm sm:text-base text-white truncate">
                          {network.label}
                        </p>
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-md border ${
                            network.enabled
                              ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-300'
                              : 'bg-zinc-950 border-zinc-800 text-zinc-500'
                          }`}
                        >
                          {network.enabled ? 'Ativa' : 'Oculta'}
                        </span>
                      </div>
                      <p className="text-xs text-[#b8a394] truncate mt-0.5">
                        {network.handleOrSubtitle || network.label}
                        {!validPreviewUrl && ' · Sem link válido configurado'}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => void handleToggleEnabled(network)}
                      className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl border text-xs font-medium cursor-pointer transition-colors ${
                        network.enabled
                          ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-300 hover:bg-emerald-500/20'
                          : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      <Power className="w-3.5 h-3.5" />
                      <span>{network.enabled ? 'Desativar' : 'Ativar'}</span>
                    </button>

                    {validPreviewUrl && (
                      <a
                        href={validPreviewUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-xs text-zinc-300 hover:text-[#e5c484] transition-colors"
                        title="Testar abertura do link"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span className="hidden md:inline">Testar</span>
                      </a>
                    )}

                    <button
                      type="button"
                      onClick={() => openEditModal(network)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-[#e5c484]/35 text-xs text-[#e5c484] font-medium cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Editar</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setNetworkToDelete(network)}
                      aria-label={`Excluir ${network.label}`}
                      className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-zinc-950 hover:bg-rose-500/15 border border-zinc-800 hover:border-rose-500/40 text-zinc-400 hover:text-rose-300 cursor-pointer transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Live Public Preview */}
      <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h4 className="font-serif text-base text-white">
            Prévia na Tela &ldquo;Redes sociais&rdquo;
          </h4>
          <span className="text-[11px] text-[#b8a394] tabular-nums">
            {activePreviewList.length} {activePreviewList.length === 1 ? 'canal ativo' : 'canais ativos'}
          </span>
        </div>

        {activePreviewList.length === 0 ? (
          <p className="text-xs text-zinc-400">
            Nenhuma rede ativa no momento. Os visitantes verão o aviso informativo de lista vazia.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2.5">
            {activePreviewList.map((net) => {
              const safeHref = normalizeExternalUrl(net.url);
              if (!safeHref) return null;
              const platformKey = net.platform ?? net.id;
              return (
                <a
                  key={net.id}
                  href={safeHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] rounded-xl bg-zinc-950 hover:bg-zinc-900 border border-[#e5c484]/30 hover:border-[#e5c484]/60 text-xs text-zinc-100 transition-all"
                >
                  <SocialPlatformIcon platform={platformKey} className="w-4 h-4 text-[#e5c484]" />
                  <span className="font-medium">{net.label}</span>
                  <span className="text-[11px] text-[#b8a394]">{net.handleOrSubtitle}</span>
                  <ExternalLink className="w-3 h-3 text-zinc-500" />
                </a>
              );
            })}
          </div>
        )}
      </div>

      {/* UNIFIED ADD / EDIT SOCIAL MODAL */}
      {isModalOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsModalOpen(false);
          }}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl w-full max-w-md p-6 shadow-2xl relative space-y-5">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              aria-label="Fechar formulário"
              className="absolute top-4 right-4 p-1.5 rounded-lg bg-zinc-800 text-zinc-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div>
              <p className="text-[11px] uppercase tracking-wider text-[#e5c484] font-semibold">
                Gerenciamento Unificado
              </p>
              <h3 className="font-serif text-lg text-white mt-0.5">
                {editingId ? 'Editar Rede Social' : 'Nova Rede Social'}
              </h3>
            </div>

            <form onSubmit={(e) => void handleSaveModal(e)} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Plataforma / Ícone
                </label>
                <select
                  value={formPlatform}
                  onChange={(e) => {
                    const nextPlat = e.target.value as SocialPlatformId;
                    setFormPlatform(nextPlat);
                    if (!editingId) {
                      const match = PLATFORM_OPTIONS.find((p) => p.id === nextPlat);
                      if (match) setFormLabel(match.label);
                    }
                  }}
                  className="w-full min-h-[42px] bg-zinc-950 border border-zinc-800 rounded-xl px-3 text-xs text-zinc-100 focus:border-[#e5c484] outline-none"
                >
                  {PLATFORM_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Nome da Rede
                </label>
                <input
                  type="text"
                  required
                  value={formLabel}
                  onChange={(e) => setFormLabel(e.target.value)}
                  placeholder="Ex: Instagram Oficial"
                  className="w-full min-h-[42px] bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 text-xs text-zinc-100 focus:border-[#e5c484] outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Identificação (@arroba ou subtítulo)
                </label>
                <input
                  type="text"
                  value={formHandle}
                  onChange={(e) => setFormHandle(e.target.value)}
                  placeholder="Ex: @salaodalili.oficial"
                  className="w-full min-h-[42px] bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 text-xs text-zinc-100 focus:border-[#e5c484] outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Link do Perfil (oculto visualmente para o visitante)
                </label>
                <input
                  type="url"
                  value={formUrl}
                  onChange={(e) => setFormUrl(e.target.value)}
                  placeholder="https://www.instagram.com/salaodalili"
                  className="w-full min-h-[42px] bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 text-xs text-zinc-100 font-mono focus:border-[#e5c484] outline-none"
                />
              </div>

              <label className="flex items-center gap-2.5 text-xs text-zinc-200 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={formEnabled}
                  onChange={(e) => setFormEnabled(e.target.checked)}
                  className="accent-[#e5c484] w-4 h-4"
                />
                <span>Exibir na área pública (Redes sociais)</span>
              </label>

              {formError && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/35 flex items-center gap-2 text-xs text-rose-200">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-zinc-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-zinc-800 text-zinc-300 text-xs font-medium cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#e5c484] hover:brightness-110 text-black text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{isSaving ? 'Salvando...' : 'Salvar Rede'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(networkToDelete)}
        title="Excluir Rede Social"
        message={
          networkToDelete
            ? `Tem certeza que deseja remover "${networkToDelete.label}" dos canais oficiais do salão?`
            : ''
        }
        confirmLabel="EXCLUIR REDE"
        isDestructive
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setNetworkToDelete(null)}
      />
    </div>
  );
};
