import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Edit3,
  Image as ImageIcon,
  Layout,
  Plus,
  Power,
  Save,
  Settings,
  Sparkles,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import {
  AdminVisualSettings,
  AuthSession,
  HeroBannerItem,
  ImageAdjustment,
  PromoBannerConfig,
  VerticalVideoItem,
} from '../../types/salon';
import {
  BELLA_DEFAULT_AVATAR,
  INITIAL_ADMIN_VISUAL_SETTINGS,
  SALON_HERO_IMAGE,
} from '../../data/mockSalonData';
import { MediaUploadControl } from '../media/MediaUploadControl';
import { ConfirmModal } from '../modals/ConfirmModal';
import { ImageWithFallback } from '../ImageWithFallback';

interface AdminMediaSettingsViewProps {
  settings: AdminVisualSettings;
  onUpdateSettings: (patch: Partial<AdminVisualSettings>) => void;
  authSession: AuthSession;
}

type MediaWorkspaceTab = 'identidade' | 'banners' | 'videos';

type BannerDraft =
  | {
      group: 'hero';
      index: number | null;
      data: HeroBannerItem;
    }
  | {
      group: 'promo';
      index: number | null;
      data: PromoBannerConfig;
    };

export const AdminMediaSettingsView: React.FC<AdminMediaSettingsViewProps> = ({
  settings,
  onUpdateSettings,
}) => {
  const [activeTab, setActiveTab] = useState<MediaWorkspaceTab>('identidade');
  const [nameInput, setNameInput] = useState(settings.adminName);
  const [roleInput, setRoleInput] = useState(settings.adminRole);
  const [savedFeedback, setSavedFeedback] = useState<string | null>(null);

  // Unified Banner Modal state
  const [bannerDraft, setBannerDraft] = useState<BannerDraft | null>(null);

  // Unified Video Modal state
  const [editingVideoIdx, setEditingVideoIdx] = useState<number | null>(null);
  const [isVideoModalOpen, setIsVideoModalOpen] = useState(false);
  const [videoDraft, setVideoDraft] = useState<VerticalVideoItem>({
    id: '',
    title: '',
    videoSrc: '',
    thumbnailSrc: SALON_HERO_IMAGE,
    enabled: true,
    category: 'Ambiente & Rituais',
  });

  // Delete confirmation state
  const [deleteTarget, setDeleteTarget] = useState<
    | { kind: 'hero'; index: number; label: string }
    | { kind: 'promo'; index: number; label: string }
    | { kind: 'video'; index: number; label: string }
    | null
  >(null);

  useEffect(() => {
    setNameInput(settings.adminName);
    setRoleInput(settings.adminRole);
  }, [settings.adminName, settings.adminRole]);

  useEffect(() => {
    if (!bannerDraft && !isVideoModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setBannerDraft(null);
        setIsVideoModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [bannerDraft, isVideoModalOpen]);

  const showSavedNotice = (text: string) => {
    setSavedFeedback(text);
    window.setTimeout(() => setSavedFeedback(null), 2400);
  };

  const handleSaveIdentity = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateSettings({
      adminName: nameInput.trim() || INITIAL_ADMIN_VISUAL_SETTINGS.adminName,
      adminRole: roleInput.trim() || INITIAL_ADMIN_VISUAL_SETTINGS.adminRole,
    });
    showSavedNotice('Identidade da diretoria atualizada.');
  };

  const heroes = settings.heroBanners || [];
  const promos = settings.promoBanners || [];
  const vids = settings.verticalVideos || [];

  // Hero & Promo unified actions
  const openHeroModal = (index: number | null) => {
    const existing = index !== null ? heroes[index] : null;
    setBannerDraft({
      group: 'hero',
      index,
      data: existing
        ? { ...existing }
        : {
            id: `hero-${Date.now()}`,
            title: '',
            description: '',
            buttonLabel: 'Explorar Vitrine',
            image: SALON_HERO_IMAGE,
            imageAdjustment: { position: 'center', fit: 'cover' },
            enabled: true,
          },
    });
  };

  const openPromoModal = (index: number | null) => {
    const existing = index !== null ? promos[index] : null;
    setBannerDraft({
      group: 'promo',
      index,
      data: existing
        ? { ...existing }
        : {
            id: `promo-${Date.now()}`,
            title: '',
            description: '',
            buttonLabel: 'Explorar',
            image: SALON_HERO_IMAGE,
            imageAdjustment: { position: 'center', fit: 'cover' },
            enabled: true,
          },
    });
  };

  const handleSaveBannerDraft = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bannerDraft) return;
    if (!bannerDraft.data.title.trim()) return;

    if (bannerDraft.group === 'hero') {
      const nextList = [...heroes];
      const cleaned: HeroBannerItem = {
        ...bannerDraft.data,
        title: bannerDraft.data.title.trim(),
        description: bannerDraft.data.description.trim(),
        buttonLabel: bannerDraft.data.buttonLabel.trim() || 'Explorar Vitrine',
      };
      if (bannerDraft.index !== null) {
        nextList[bannerDraft.index] = cleaned;
      } else {
        nextList.push(cleaned);
      }
      onUpdateSettings({ heroBanners: nextList });
      showSavedNotice('Banner do carrossel salvo.');
    } else {
      const nextList = [...promos];
      const cleaned: PromoBannerConfig = {
        ...bannerDraft.data,
        title: bannerDraft.data.title.trim(),
        description: bannerDraft.data.description.trim(),
        buttonLabel: bannerDraft.data.buttonLabel.trim() || 'Explorar',
      };
      if (bannerDraft.index !== null) {
        nextList[bannerDraft.index] = cleaned;
      } else {
        nextList.push(cleaned);
      }
      onUpdateSettings({ promoBanners: nextList });
      showSavedNotice('Banner promocional salvo.');
    }

    setBannerDraft(null);
  };

  const handleMoveHero = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= heroes.length) return;
    const copy = [...heroes];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    onUpdateSettings({ heroBanners: copy });
  };

  const handleToggleHero = (index: number) => {
    const copy = heroes.map((h, i) => (i === index ? { ...h, enabled: !h.enabled } : h));
    onUpdateSettings({ heroBanners: copy });
  };

  const handleTogglePromo = (index: number) => {
    const copy = promos.map((p, i) => (i === index ? { ...p, enabled: !p.enabled } : p));
    onUpdateSettings({ promoBanners: copy });
  };

  // Video unified actions
  const openVideoModal = (index: number | null) => {
    const existing = index !== null ? vids[index] : null;
    setEditingVideoIdx(index);
    setVideoDraft(
      existing
        ? { ...existing }
        : {
            id: `vvid-${Date.now()}`,
            title: '',
            videoSrc: '',
            thumbnailSrc: SALON_HERO_IMAGE,
            thumbnailAdjustment: { position: 'center', fit: 'cover' },
            enabled: true,
            category: 'Ambiente & Rituais',
          }
    );
    setIsVideoModalOpen(true);
  };

  const handleSaveVideoDraft = (e: React.FormEvent) => {
    e.preventDefault();
    if (!videoDraft.title.trim()) return;
    const nextList = [...vids];
    const cleaned: VerticalVideoItem = {
      ...videoDraft,
      title: videoDraft.title.trim(),
      videoSrc: videoDraft.videoSrc.trim(),
      category: videoDraft.category.trim() || 'Ambiente & Rituais',
    };
    if (editingVideoIdx !== null) {
      nextList[editingVideoIdx] = cleaned;
    } else {
      nextList.push(cleaned);
    }
    onUpdateSettings({ verticalVideos: nextList });
    setIsVideoModalOpen(false);
    showSavedNotice('Vídeo vertical salvo.');
  };

  const handleToggleVideo = (index: number) => {
    const copy = vids.map((v, i) => (i === index ? { ...v, enabled: !v.enabled } : v));
    onUpdateSettings({ verticalVideos: copy });
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    if (deleteTarget.kind === 'hero') {
      const next = heroes.filter((_, i) => i !== deleteTarget.index);
      onUpdateSettings({ heroBanners: next });
      showSavedNotice('Banner removido do carrossel.');
    } else if (deleteTarget.kind === 'promo') {
      const next = promos.filter((_, i) => i !== deleteTarget.index);
      onUpdateSettings({ promoBanners: next });
      showSavedNotice('Banner promocional removido.');
    } else {
      const next = vids.filter((_, i) => i !== deleteTarget.index);
      onUpdateSettings({ verticalVideos: next });
      showSavedNotice('Vídeo removido.');
    }
    setDeleteTarget(null);
  };

  return (
    <div className="space-y-6">
      {/* Workspace Navigation Tabs */}
      <div className="bg-zinc-900/70 border border-zinc-800/90 rounded-2xl p-2 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'identidade', label: 'Identidade & Bella', icon: Settings },
              { id: 'banners', label: 'Banners da Home', icon: Layout },
              { id: 'videos', label: 'Vídeos Verticais (9:16)', icon: Video },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 min-h-[40px] rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#e5c484] text-black'
                    : 'text-zinc-300 hover:text-white hover:bg-zinc-800/80'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {savedFeedback && (
          <span className="inline-flex items-center gap-1.5 px-3 text-xs text-emerald-300 font-medium">
            <CheckCircle2 className="w-4 h-4" />
            <span>{savedFeedback}</span>
          </span>
        )}
      </div>

      {/* TAB 1: IDENTIDADE & BELLA */}
      {activeTab === 'identidade' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={handleSaveIdentity}
            className="bg-zinc-900/60 border border-zinc-800/85 rounded-2xl p-6 space-y-5 flex flex-col justify-between"
          >
            <div className="space-y-4">
              <div className="pb-3 border-b border-zinc-800/80">
                <h3 className="font-serif text-lg text-white flex items-center gap-2">
                  <Settings className="w-4 h-4 text-[#e5c484]" />
                  <span>Identidade da Diretoria</span>
                </h3>
                <p className="text-xs text-zinc-400 mt-1">
                  Nome e cargo exibidos no cabeçalho administrativo e nos registros de atendimento.
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Nome da Diretoria / ADM
                </label>
                <input
                  type="text"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  className="w-full min-h-[42px] bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 text-xs text-zinc-100 focus:border-[#e5c484] outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Cargo / Subtítulo
                </label>
                <input
                  type="text"
                  value={roleInput}
                  onChange={(e) => setRoleInput(e.target.value)}
                  className="w-full min-h-[42px] bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 text-xs text-zinc-100 focus:border-[#e5c484] outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end pt-3 border-t border-zinc-800/80">
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[42px] rounded-xl bg-[#e5c484] hover:brightness-110 text-black text-xs font-semibold cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Salvar Identidade</span>
              </button>
            </div>
          </form>

          <div className="bg-zinc-900/60 border border-zinc-800/85 rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-zinc-800/80">
              <div>
                <h3 className="font-serif text-lg text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#e5c484]" />
                  <span>Avatar da Assistente Bella</span>
                </h3>
                <p className="text-xs text-zinc-400 mt-1">
                  Fotografia exibida na Central Bella IA e nos atalhos de consultoria.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onUpdateSettings({
                    bellaAvatar: BELLA_DEFAULT_AVATAR,
                    bellaAvatarAdjustment: { position: 'top', fit: 'cover' },
                  });
                  showSavedNotice('Retrato padrão da Bella restaurado.');
                }}
                className="px-3 py-1.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-[#e5c484]/35 text-[11px] font-medium text-[#e5c484] cursor-pointer"
              >
                Restaurar padrão
              </button>
            </div>

            <MediaUploadControl
              label="Retrato da Bella"
              helperText="Recomendado formato quadrado com rosto centralizado."
              currentSrc={settings.bellaAvatar || BELLA_DEFAULT_AVATAR}
              adjustment={settings.bellaAvatarAdjustment ?? { position: 'top', fit: 'cover' }}
              previewAspect="square"
              fallbackAlt="Avatar da Assistente Bella"
              storageBucket="public-media"
              storageFolder="bella-avatar"
              onChangeMedia={({ src }) => {
                onUpdateSettings({ bellaAvatar: src });
                showSavedNotice('Avatar da Bella atualizado.');
              }}
              onChangeAdjustment={(adj) => onUpdateSettings({ bellaAvatarAdjustment: adj })}
              onRemoveMedia={() =>
                onUpdateSettings({
                  bellaAvatar: BELLA_DEFAULT_AVATAR,
                  bellaAvatarAdjustment: { position: 'top', fit: 'cover' },
                })
              }
            />
          </div>
        </div>
      )}

      {/* TAB 2: BANNERS DA HOME (HERO CAROUSEL + PROMOS IN UNIFIED LISTS) */}
      {activeTab === 'banners' && (
        <div className="space-y-6">
          {/* Hero Carousel List */}
          <div className="bg-zinc-900/60 border border-zinc-800/85 rounded-2xl overflow-hidden">
            <div className="p-5 border-b border-zinc-800/80 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-serif text-lg text-white flex items-center gap-2">
                  <ImageIcon className="w-4 h-4 text-[#e5c484]" />
                  <span>Carrossel Principal da Página Inicial</span>
                </h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Reordene, ative ou edite os slides exibidos no topo do site público.
                </p>
              </div>
              <button
                type="button"
                onClick={() => openHeroModal(null)}
                className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[38px] rounded-xl bg-[#e5c484] hover:brightness-110 text-black text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Novo Slide</span>
              </button>
            </div>

            <div className="divide-y divide-zinc-800/80">
              {heroes.map((hero, idx) => (
                <div
                  key={hero.id || idx}
                  className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-zinc-900/80 transition-colors"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-20 h-12 rounded-xl overflow-hidden bg-black border border-zinc-800 shrink-0">
                      <ImageWithFallback
                        src={hero.image}
                        alt={hero.title}
                        adjustment={hero.imageAdjustment}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-mono text-[#e5c484]">#{idx + 1}</span>
                        <p className="text-sm font-medium text-white truncate">{hero.title}</p>
                      </div>
                      <p className="text-xs text-zinc-400 truncate mt-0.5">
                        Botão: {hero.buttonLabel} · {hero.enabled ? 'Ativo' : 'Oculto'}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => handleMoveHero(idx, -1)}
                      aria-label="Mover para cima"
                      className="w-9 h-9 rounded-xl bg-zinc-950 border border-zinc-800 text-zinc-400 hover:text-white disabled:opacity-35 flex items-center justify-center cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === heroes.length - 1}
                      onClick={() => handleMoveHero(idx, 1)}
                      aria-label="Mover para baixo"
                      className="w-9 h-9 rounded-xl bg-zinc-950 border border-zinc-800 text-zinc-400 hover:text-white disabled:opacity-35 flex items-center justify-center cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleHero(idx)}
                      className={`inline-flex items-center gap-1 px-3 py-2 min-h-[36px] rounded-xl border text-xs font-medium cursor-pointer ${
                        hero.enabled
                          ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-300'
                          : 'bg-zinc-950 border-zinc-800 text-zinc-400'
                      }`}
                    >
                      <Power className="w-3.5 h-3.5" />
                      <span>{hero.enabled ? 'Ativo' : 'Oculto'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openHeroModal(idx)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[36px] rounded-xl bg-zinc-950 border border-[#e5c484]/35 text-xs text-[#e5c484] font-medium cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Editar</span>
                    </button>
                    {heroes.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setDeleteTarget({ kind: 'hero', index: idx, label: hero.title })
                        }
                        aria-label={`Excluir ${hero.title}`}
                        className="w-9 h-9 rounded-xl bg-zinc-950 hover:bg-rose-500/15 border border-zinc-800 hover:border-rose-500/35 text-zinc-400 hover:text-rose-300 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Promo Banners List */}
          <div className="bg-zinc-900/60 border border-zinc-800/85 rounded-2xl overflow-hidden">
            <div className="p-5 border-b border-zinc-800/80 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-serif text-lg text-white flex items-center gap-2">
                  <Layout className="w-4 h-4 text-[#e5c484]" />
                  <span>Destaques Promocionais da Página Inicial</span>
                </h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Cartões promocionais exibidos abaixo do carrossel principal.
                </p>
              </div>
              <button
                type="button"
                onClick={() => openPromoModal(null)}
                className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[38px] rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-[#e5c484]/40 text-[#e5c484] text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Novo Destaque</span>
              </button>
            </div>

            <div className="divide-y divide-zinc-800/80">
              {promos.map((promo, idx) => (
                <div
                  key={promo.id || idx}
                  className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-zinc-900/80 transition-colors"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-20 h-12 rounded-xl overflow-hidden bg-black border border-zinc-800 shrink-0">
                      <ImageWithFallback
                        src={promo.image}
                        alt={promo.title}
                        adjustment={promo.imageAdjustment}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-white truncate">{promo.title}</p>
                      <p className="text-xs text-zinc-400 truncate mt-0.5">
                        {promo.description}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleTogglePromo(idx)}
                      className={`inline-flex items-center gap-1 px-3 py-2 min-h-[36px] rounded-xl border text-xs font-medium cursor-pointer ${
                        promo.enabled
                          ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-300'
                          : 'bg-zinc-950 border-zinc-800 text-zinc-400'
                      }`}
                    >
                      <Power className="w-3.5 h-3.5" />
                      <span>{promo.enabled ? 'Visível' : 'Oculto'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openPromoModal(idx)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[36px] rounded-xl bg-zinc-950 border border-[#e5c484]/35 text-xs text-[#e5c484] font-medium cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Editar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setDeleteTarget({ kind: 'promo', index: idx, label: promo.title })
                      }
                      aria-label={`Excluir ${promo.title}`}
                      className="w-9 h-9 rounded-xl bg-zinc-950 hover:bg-rose-500/15 border border-zinc-800 hover:border-rose-500/35 text-zinc-400 hover:text-rose-300 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: VÍDEOS VERTICAIS 9:16 */}
      {activeTab === 'videos' && (
        <div className="bg-zinc-900/60 border border-zinc-800/85 rounded-2xl overflow-hidden">
          <div className="p-5 border-b border-zinc-800/80 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-serif text-lg text-white flex items-center gap-2">
                <Video className="w-4 h-4 text-[#e5c484]" />
                <span>Vídeos Verticais (9:16)</span>
              </h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                Registros em formato vertical exibidos na página inicial pública.
              </p>
            </div>
            <button
              type="button"
              onClick={() => openVideoModal(null)}
              className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[38px] rounded-xl bg-[#e5c484] hover:brightness-110 text-black text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Adicionar Vídeo 9:16</span>
            </button>
          </div>

          {vids.length === 0 ? (
            <div className="p-10 text-center text-xs text-zinc-400">
              Nenhum vídeo cadastrado no momento.
            </div>
          ) : (
            <div className="divide-y divide-zinc-800/80">
              {vids.map((vid, idx) => (
                <div
                  key={vid.id || idx}
                  className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-zinc-900/80 transition-colors"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-12 h-16 rounded-xl overflow-hidden bg-black border border-zinc-800 shrink-0">
                      <ImageWithFallback
                        src={vid.thumbnailSrc}
                        alt={vid.title}
                        adjustment={vid.thumbnailAdjustment}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-white truncate">{vid.title}</p>
                      <p className="text-xs text-[#b8a394] truncate mt-0.5">
                        {vid.category} · {vid.enabled ? 'Ativo na Home' : 'Oculto'}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggleVideo(idx)}
                      className={`inline-flex items-center gap-1 px-3 py-2 min-h-[36px] rounded-xl border text-xs font-medium cursor-pointer ${
                        vid.enabled
                          ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-300'
                          : 'bg-zinc-950 border-zinc-800 text-zinc-400'
                      }`}
                    >
                      <Power className="w-3.5 h-3.5" />
                      <span>{vid.enabled ? 'Ativo' : 'Oculto'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openVideoModal(idx)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[36px] rounded-xl bg-zinc-950 border border-[#e5c484]/35 text-xs text-[#e5c484] font-medium cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Editar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setDeleteTarget({ kind: 'video', index: idx, label: vid.title })
                      }
                      aria-label={`Excluir ${vid.title}`}
                      className="w-9 h-9 rounded-xl bg-zinc-950 hover:bg-rose-500/15 border border-zinc-800 hover:border-rose-500/35 text-zinc-400 hover:text-rose-300 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* UNIFIED BANNER CREATE/EDIT MODAL */}
      {bannerDraft && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setBannerDraft(null);
          }}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl w-full max-w-lg p-6 shadow-2xl relative max-h-[90dvh] overflow-y-auto space-y-4">
            <button
              type="button"
              onClick={() => setBannerDraft(null)}
              aria-label="Fechar edição de banner"
              className="absolute top-4 right-4 p-1.5 rounded-lg bg-zinc-800 text-zinc-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div>
              <p className="text-[11px] uppercase tracking-wider text-[#e5c484] font-semibold">
                {bannerDraft.group === 'hero'
                  ? 'Carrossel Principal (Home)'
                  : 'Banner Promocional (Home)'}
              </p>
              <h3 className="font-serif text-lg text-white mt-0.5">
                {bannerDraft.index !== null ? 'Editar Banner' : 'Novo Banner'}
              </h3>
            </div>

            <form onSubmit={handleSaveBannerDraft} className="space-y-4">
              <MediaUploadControl
                label="Imagem do Banner"
                helperText="Envie ou selecione uma fotografia em alta resolução."
                currentSrc={bannerDraft.data.image}
                adjustment={bannerDraft.data.imageAdjustment}
                previewAspect="banner"
                fallbackAlt={bannerDraft.data.title || 'Banner Salão da Lili'}
                storageBucket="public-media"
                storageFolder={bannerDraft.group === 'hero' ? 'hero-banners' : 'promo-banners'}
                onChangeMedia={({ src }) =>
                  setBannerDraft((prev) =>
                    prev ? { ...prev, data: { ...prev.data, image: src } } : null
                  )
                }
                onChangeAdjustment={(adj: ImageAdjustment) =>
                  setBannerDraft((prev) =>
                    prev ? { ...prev, data: { ...prev.data, imageAdjustment: adj } } : null
                  )
                }
                onRemoveMedia={() =>
                  setBannerDraft((prev) =>
                    prev ? { ...prev, data: { ...prev.data, image: SALON_HERO_IMAGE } } : null
                  )
                }
              />

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  Título / Slogan
                </label>
                <input
                  type="text"
                  required
                  value={bannerDraft.data.title}
                  onChange={(e) =>
                    setBannerDraft((prev) =>
                      prev ? { ...prev, data: { ...prev.data, title: e.target.value } } : null
                    )
                  }
                  className="w-full min-h-[40px] bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 text-xs text-white focus:border-[#e5c484] outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  Descrição
                </label>
                <textarea
                  rows={2}
                  value={bannerDraft.data.description}
                  onChange={(e) =>
                    setBannerDraft((prev) =>
                      prev
                        ? { ...prev, data: { ...prev.data, description: e.target.value } }
                        : null
                    )
                  }
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2 text-xs text-white focus:border-[#e5c484] outline-none resize-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  Texto do Botão
                </label>
                <input
                  type="text"
                  value={bannerDraft.data.buttonLabel}
                  onChange={(e) =>
                    setBannerDraft((prev) =>
                      prev
                        ? { ...prev, data: { ...prev.data, buttonLabel: e.target.value } }
                        : null
                    )
                  }
                  className="w-full min-h-[40px] bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 text-xs text-white focus:border-[#e5c484] outline-none"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-zinc-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={bannerDraft.data.enabled}
                  onChange={(e) =>
                    setBannerDraft((prev) =>
                      prev ? { ...prev, data: { ...prev.data, enabled: e.target.checked } } : null
                    )
                  }
                  className="accent-[#e5c484] w-4 h-4"
                />
                <span>Exibir publicamente na página inicial</span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-zinc-800">
                <button
                  type="button"
                  onClick={() => setBannerDraft(null)}
                  className="px-4 py-2 rounded-xl bg-zinc-800 text-zinc-300 text-xs font-medium cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#e5c484] text-black text-xs font-semibold cursor-pointer"
                >
                  Salvar Banner
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* UNIFIED VERTICAL VIDEO MODAL */}
      {isVideoModalOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsVideoModalOpen(false);
          }}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl w-full max-w-lg p-6 shadow-2xl relative max-h-[90dvh] overflow-y-auto space-y-4">
            <button
              type="button"
              onClick={() => setIsVideoModalOpen(false)}
              aria-label="Fechar edição de vídeo"
              className="absolute top-4 right-4 p-1.5 rounded-lg bg-zinc-800 text-zinc-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div>
              <p className="text-[11px] uppercase tracking-wider text-[#e5c484] font-semibold">
                Vídeos Verticais (9:16)
              </p>
              <h3 className="font-serif text-lg text-white mt-0.5">
                {editingVideoIdx !== null ? 'Editar Vídeo' : 'Novo Vídeo'}
              </h3>
            </div>

            <form onSubmit={handleSaveVideoDraft} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">
                    Título do Vídeo
                  </label>
                  <input
                    type="text"
                    required
                    value={videoDraft.title}
                    onChange={(e) =>
                      setVideoDraft((prev) => ({ ...prev, title: e.target.value }))
                    }
                    className="w-full min-h-[40px] bg-zinc-950 border border-zinc-800 rounded-xl px-3 text-xs text-white focus:border-[#e5c484] outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">
                    Categoria
                  </label>
                  <input
                    type="text"
                    value={videoDraft.category}
                    onChange={(e) =>
                      setVideoDraft((prev) => ({ ...prev, category: e.target.value }))
                    }
                    className="w-full min-h-[40px] bg-zinc-950 border border-zinc-800 rounded-xl px-3 text-xs text-white focus:border-[#e5c484] outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  Link do Vídeo (MP4 / WEBM)
                </label>
                <input
                  type="url"
                  required
                  value={videoDraft.videoSrc}
                  onChange={(e) =>
                    setVideoDraft((prev) => ({ ...prev, videoSrc: e.target.value }))
                  }
                  placeholder="https://..."
                  className="w-full min-h-[40px] bg-zinc-950 border border-zinc-800 rounded-xl px-3 text-xs text-white font-mono focus:border-[#e5c484] outline-none"
                />
              </div>

              <MediaUploadControl
                label="Capa do Vídeo (Thumbnail 9:16)"
                helperText="Imagem exibida antes de reproduzir o vídeo."
                currentSrc={videoDraft.thumbnailSrc}
                adjustment={videoDraft.thumbnailAdjustment}
                previewAspect="square"
                fallbackAlt={videoDraft.title || 'Capa do vídeo'}
                storageBucket="public-media"
                storageFolder="vertical-videos"
                onChangeMedia={({ src }) =>
                  setVideoDraft((prev) => ({ ...prev, thumbnailSrc: src }))
                }
                onChangeAdjustment={(adj) =>
                  setVideoDraft((prev) => ({ ...prev, thumbnailAdjustment: adj }))
                }
                onRemoveMedia={() =>
                  setVideoDraft((prev) => ({ ...prev, thumbnailSrc: SALON_HERO_IMAGE }))
                }
              />

              <label className="flex items-center gap-2 text-xs text-zinc-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={videoDraft.enabled}
                  onChange={(e) =>
                    setVideoDraft((prev) => ({ ...prev, enabled: e.target.checked }))
                  }
                  className="accent-[#e5c484] w-4 h-4"
                />
                <span>Exibir na página inicial</span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-zinc-800">
                <button
                  type="button"
                  onClick={() => setIsVideoModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-zinc-800 text-zinc-300 text-xs font-medium cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#e5c484] text-black text-xs font-semibold cursor-pointer"
                >
                  Salvar Vídeo
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        title="Confirmar Exclusão"
        message={
          deleteTarget
            ? `Tem certeza que deseja excluir "${deleteTarget.label}"? Esta alteração refletirá imediatamente na página pública.`
            : ''
        }
        confirmLabel="EXCLUIR"
        isDestructive
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
