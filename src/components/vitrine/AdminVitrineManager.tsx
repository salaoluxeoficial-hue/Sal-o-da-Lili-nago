import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Edit3,
  Layout,
  Package,
  Plus,
  Power,
  Save,
  Search,
  Sparkles,
  Star,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import {
  AdminVisualSettings,
  ImageAdjustment,
  StorefrontBannerActionType,
  StorefrontBannerConfig,
  StorefrontCommercialInfo,
  StorefrontCommercialTag,
  VitrineBadgeType,
  VitrineItem,
} from '../../types/salon';
import { SALON_HERO_IMAGE } from '../../data/mockSalonData';
import { MediaUploadControl } from '../media/MediaUploadControl';
import { ConfirmModal } from '../modals/ConfirmModal';
import { ImageWithFallback } from '../ImageWithFallback';

interface AdminVitrineManagerProps {
  activeSubTab: 'produtos' | 'banners' | 'faixa';
  items: VitrineItem[];
  adminVisual: AdminVisualSettings;
  onCreateItem: (
    item: Omit<VitrineItem, 'id'>
  ) => Promise<{ ok: boolean; message?: string }>;
  onUpdateItem: (
    itemId: string,
    patch: Partial<VitrineItem>
  ) => Promise<{ ok: boolean; message?: string }>;
  onDeleteItem: (itemId: string) => Promise<{ ok: boolean; message?: string }>;
  onUpdateVisualSettings: (
    patch: Partial<AdminVisualSettings>
  ) => Promise<{ ok: boolean; message?: string }> | void;
}

const ITEM_CATEGORIES: Array<VitrineItem['category']> = [
  'Produtos Home Care',
  'Cabelo',
  'Estética',
  'Unhas',
];

const BADGE_OPTIONS: Array<{ value: '' | VitrineBadgeType; label: string }> = [
  { value: '', label: 'Sem selo' },
  { value: 'Novidade', label: 'Novidade' },
  { value: 'Oferta', label: 'Oferta' },
  { value: 'Destaque', label: 'Destaque' },
];

const COMMERCIAL_TAGS: StorefrontCommercialTag[] = [
  'Novidade',
  'Oferta',
  'Benefício',
  'Destaque',
];

const SECTION_TARGETS = [
  { value: 'carousel', label: 'Carrossel Inteligente de Produtos' },
  { value: 'catalogo', label: 'Catálogo Completo da Vitrine' },
  { value: 'novidades', label: 'Filtro: Novidades' },
  { value: 'ofertas', label: 'Filtro: Ofertas' },
  { value: 'destaques', label: 'Filtro: Destaques' },
];

export const AdminVitrineManager: React.FC<AdminVitrineManagerProps> = ({
  activeSubTab,
  items,
  adminVisual,
  onCreateItem,
  onUpdateItem,
  onDeleteItem,
  onUpdateVisualSettings,
}) => {
  const [search, setSearch] = useState('');
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  // Unified Product Create/Edit Modal
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [prodTitle, setProdTitle] = useState('');
  const [prodBrand, setProdBrand] = useState('Salão da Lili');
  const [prodKind, setProdKind] = useState<VitrineItem['kind']>('Produto');
  const [prodCategory, setProdCategory] =
    useState<VitrineItem['category']>('Produtos Home Care');
  const [prodPrice, setProdPrice] = useState('0');
  const [prodVolume, setProdVolume] = useState('');
  const [prodBadge, setProdBadge] = useState<'' | VitrineBadgeType>('');
  const [prodFeatured, setProdFeatured] = useState(false);
  const [prodHighlightText, setProdHighlightText] = useState('');
  const [prodDescription, setProdDescription] = useState('');
  const [prodImage, setProdImage] = useState('');
  const [prodAdj, setProdAdj] = useState<ImageAdjustment>({
    position: 'center',
    fit: 'cover',
  });
  const [prodActive, setProdActive] = useState(true);
  const [prodError, setProdError] = useState<string | null>(null);

  // Unified Storefront Banner Modal
  const [isBannerModalOpen, setIsBannerModalOpen] = useState(false);
  const [editingBannerId, setEditingBannerId] = useState<string | null>(null);
  const [bannerDraft, setBannerDraft] = useState<StorefrontBannerConfig>({
    id: '',
    title: '',
    subtitle: '',
    description: '',
    buttonLabel: 'Explorar Vitrine',
    actionType: 'section',
    actionTarget: 'carousel',
    image: SALON_HERO_IMAGE,
    imageAdjustment: { position: 'center', fit: 'cover' },
    enabled: true,
    sortOrder: 0,
  });

  // Unified Commercial Highlight Modal
  const [isHighlightModalOpen, setIsHighlightModalOpen] = useState(false);
  const [editingHighlightId, setEditingHighlightId] = useState<string | null>(null);
  const [highlightDraft, setHighlightDraft] = useState<StorefrontCommercialInfo>({
    id: '',
    tag: 'Novidade',
    title: '',
    subtitle: '',
    enabled: true,
    sortOrder: 0,
  });

  // Delete Confirm Modal
  const [deleteConfirm, setDeleteConfirm] = useState<
    | { kind: 'product'; id: string; label: string }
    | { kind: 'banner'; id: string; label: string }
    | { kind: 'highlight'; id: string; label: string }
    | null
  >(null);

  useEffect(() => {
    const anyOpen = isProductModalOpen || isBannerModalOpen || isHighlightModalOpen;
    if (!anyOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsProductModalOpen(false);
        setIsBannerModalOpen(false);
        setIsHighlightModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isProductModalOpen, isBannerModalOpen, isHighlightModalOpen]);

  const orderedItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...items]
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
      .filter((item) => {
        if (!q) return true;
        return (
          item.title.toLowerCase().includes(q) ||
          (item.brand ?? '').toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q)
        );
      });
  }, [items, search]);

  const storefrontBanners = useMemo(
    () =>
      [...(adminVisual.storefrontBanners ?? [])].sort(
        (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)
      ),
    [adminVisual.storefrontBanners]
  );

  const storefrontHighlights = useMemo(
    () =>
      [...(adminVisual.storefrontHighlights ?? [])].sort(
        (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)
      ),
    [adminVisual.storefrontHighlights]
  );

  // ----- PRODUCT CRUD -----
  const openCreateProduct = () => {
    setEditingProductId(null);
    setProdTitle('');
    setProdBrand('Salão da Lili');
    setProdKind('Produto');
    setProdCategory('Produtos Home Care');
    setProdPrice('0');
    setProdVolume('');
    setProdBadge('');
    setProdFeatured(false);
    setProdHighlightText('');
    setProdDescription('');
    setProdImage('');
    setProdAdj({ position: 'center', fit: 'cover' });
    setProdActive(true);
    setProdError(null);
    setIsProductModalOpen(true);
  };

  const openEditProduct = (item: VitrineItem) => {
    setEditingProductId(item.id);
    setProdTitle(item.title);
    setProdBrand(item.brand ?? 'Salão da Lili');
    setProdKind(item.kind);
    setProdCategory(item.category);
    setProdPrice(String(item.price ?? 0));
    setProdVolume(item.durationOrVolume ?? '');
    setProdBadge(item.badgeType ?? '');
    setProdFeatured(Boolean(item.isFeatured));
    setProdHighlightText(item.highlight ?? '');
    setProdDescription(item.description ?? '');
    setProdImage(item.image ?? '');
    setProdAdj(item.imageAdjustment ?? { position: 'center', fit: 'cover' });
    setProdActive(item.active !== false);
    setProdError(null);
    setIsProductModalOpen(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setProdError(null);
    if (!prodTitle.trim()) {
      setProdError('Informe o nome do produto ou ritual.');
      return;
    }

    const parsedPrice = Math.max(0, Number(prodPrice) || 0);
    setIsBusy(true);
    try {
      const payload: Omit<VitrineItem, 'id'> = {
        title: prodTitle.trim(),
        brand: prodBrand.trim() || 'Salão da Lili',
        kind: prodKind,
        category: prodCategory,
        price: parsedPrice,
        durationOrVolume: prodVolume.trim(),
        description: prodDescription.trim(),
        image: prodImage.trim(),
        imageAdjustment: prodAdj,
        badgeType: prodBadge || undefined,
        isFeatured: prodFeatured,
        highlight: prodHighlightText.trim() || prodBadge || undefined,
        active: prodActive,
        sortOrder: editingProductId
          ? items.find((i) => i.id === editingProductId)?.sortOrder ?? 0
          : items.length,
      };

      const res = editingProductId
        ? await onUpdateItem(editingProductId, payload)
        : await onCreateItem(payload);

      if (!res.ok) {
        setProdError(res.message || 'Não foi possível salvar no banco de dados.');
        return;
      }

      setFeedback({
        type: 'success',
        text: res.message || 'Item da vitrine salvo com sucesso.',
      });
      setIsProductModalOpen(false);
    } finally {
      setIsBusy(false);
    }
  };

  const handleReorderProduct = async (index: number, dir: -1 | 1) => {
    const targetIdx = index + dir;
    if (targetIdx < 0 || targetIdx >= orderedItems.length) return;
    const current = orderedItems[index];
    const swapWith = orderedItems[targetIdx];
    const currentOrder = current.sortOrder ?? index;
    const swapOrder = swapWith.sortOrder ?? targetIdx;

    const finalOrderA = currentOrder === swapOrder ? targetIdx : swapOrder;
    const finalOrderB = currentOrder === swapOrder ? index : currentOrder;

    setIsBusy(true);
    try {
      await Promise.all([
        onUpdateItem(current.id, { sortOrder: finalOrderA }),
        onUpdateItem(swapWith.id, { sortOrder: finalOrderB }),
      ]);
      setFeedback({ type: 'success', text: 'Ordem da vitrine atualizada.' });
    } finally {
      setIsBusy(false);
    }
  };

  const handleToggleProductFlag = async (
    item: VitrineItem,
    patch: Partial<VitrineItem>,
    msg: string
  ) => {
    setIsBusy(true);
    try {
      const res = await onUpdateItem(item.id, patch);
      setFeedback({
        type: res.ok ? 'success' : 'error',
        text: res.ok ? msg : res.message || 'Erro ao atualizar item.',
      });
    } finally {
      setIsBusy(false);
    }
  };

  // ----- STOREFRONT BANNER CRUD -----
  const saveBannersList = async (
    nextList: StorefrontBannerConfig[],
    successMsg: string
  ) => {
    setIsBusy(true);
    try {
      const normalized = nextList.map((b, idx) => ({ ...b, sortOrder: idx }));
      const res = await onUpdateVisualSettings({ storefrontBanners: normalized });
      if (res && res.ok === false) {
        setFeedback({
          type: 'error',
          text: res.message || 'Falha ao salvar banner da vitrine.',
        });
        return false;
      }
      setFeedback({ type: 'success', text: successMsg });
      return true;
    } finally {
      setIsBusy(false);
    }
  };

  const openCreateBanner = () => {
    setEditingBannerId(null);
    setBannerDraft({
      id: `sf-banner-${Date.now()}`,
      title: '',
      subtitle: 'Curadoria Salão da Lili',
      description: '',
      buttonLabel: 'Explorar Vitrine',
      actionType: 'section',
      actionTarget: 'carousel',
      image: SALON_HERO_IMAGE,
      imageAdjustment: { position: 'center', fit: 'cover' },
      enabled: true,
      sortOrder: storefrontBanners.length,
    });
    setIsBannerModalOpen(true);
  };

  const openEditBanner = (banner: StorefrontBannerConfig) => {
    setEditingBannerId(banner.id);
    setBannerDraft({ ...banner });
    setIsBannerModalOpen(true);
  };

  const handleSaveBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bannerDraft.title.trim()) return;

    const cleaned: StorefrontBannerConfig = {
      ...bannerDraft,
      title: bannerDraft.title.trim(),
      subtitle: bannerDraft.subtitle.trim(),
      description: bannerDraft.description.trim(),
      buttonLabel: bannerDraft.buttonLabel.trim() || 'Explorar Vitrine',
    };

    const nextList = editingBannerId
      ? storefrontBanners.map((b) => (b.id === editingBannerId ? cleaned : b))
      : [...storefrontBanners, cleaned];

    const ok = await saveBannersList(nextList, 'Banner principal da vitrine salvo.');
    if (ok) setIsBannerModalOpen(false);
  };

  const handleMoveBanner = async (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= storefrontBanners.length) return;
    const copy = [...storefrontBanners];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    await saveBannersList(copy, 'Ordem dos banners atualizada.');
  };

  // ----- COMMERCIAL HIGHLIGHTS CRUD -----
  const saveHighlightsList = async (
    nextList: StorefrontCommercialInfo[],
    successMsg: string
  ) => {
    setIsBusy(true);
    try {
      const normalized = nextList.map((h, idx) => ({ ...h, sortOrder: idx }));
      const res = await onUpdateVisualSettings({ storefrontHighlights: normalized });
      if (res && res.ok === false) {
        setFeedback({
          type: 'error',
          text: res.message || 'Falha ao salvar faixa comercial.',
        });
        return false;
      }
      setFeedback({ type: 'success', text: successMsg });
      return true;
    } finally {
      setIsBusy(false);
    }
  };

  const openCreateHighlight = () => {
    setEditingHighlightId(null);
    setHighlightDraft({
      id: `sf-info-${Date.now()}`,
      tag: 'Novidade',
      title: '',
      subtitle: '',
      enabled: true,
      sortOrder: storefrontHighlights.length,
    });
    setIsHighlightModalOpen(true);
  };

  const openEditHighlight = (info: StorefrontCommercialInfo) => {
    setEditingHighlightId(info.id);
    setHighlightDraft({ ...info });
    setIsHighlightModalOpen(true);
  };

  const handleSaveHighlight = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!highlightDraft.title.trim()) return;

    const cleaned: StorefrontCommercialInfo = {
      ...highlightDraft,
      title: highlightDraft.title.trim(),
      subtitle: highlightDraft.subtitle.trim(),
    };

    const nextList = editingHighlightId
      ? storefrontHighlights.map((h) => (h.id === editingHighlightId ? cleaned : h))
      : [...storefrontHighlights, cleaned];

    const ok = await saveHighlightsList(
      nextList,
      'Informação comercial da vitrine salva.'
    );
    if (ok) setIsHighlightModalOpen(false);
  };

  const handleMoveHighlight = async (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= storefrontHighlights.length) return;
    const copy = [...storefrontHighlights];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    await saveHighlightsList(copy, 'Ordem da faixa comercial atualizada.');
  };

  const handleConfirmDelete = async () => {
    if (!deleteConfirm) return;
    const target = deleteConfirm;
    setDeleteConfirm(null);

    if (target.kind === 'product') {
      setIsBusy(true);
      try {
        const res = await onDeleteItem(target.id);
        setFeedback({
          type: res.ok ? 'success' : 'error',
          text: res.ok
            ? `"${target.label}" removido da vitrine.`
            : res.message || 'Erro ao remover item.',
        });
      } finally {
        setIsBusy(false);
      }
      return;
    }

    if (target.kind === 'banner') {
      const remaining = storefrontBanners.filter((b) => b.id !== target.id);
      await saveBannersList(remaining, 'Banner removido da vitrine.');
      return;
    }

    if (target.kind === 'highlight') {
      const remaining = storefrontHighlights.filter((h) => h.id !== target.id);
      await saveHighlightsList(remaining, 'Informação removida da faixa comercial.');
    }
  };

  return (
    <div className="space-y-5">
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

      {/* SUBTAB 1: PRODUTOS & DESTAQUES */}
      {activeSubTab === 'produtos' && (
        <div className="bg-zinc-900/60 border border-zinc-800/85 rounded-2xl overflow-hidden">
          <div className="p-5 border-b border-zinc-800/80 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-serif text-lg text-white flex items-center gap-2">
                <Package className="w-4 h-4 text-[#e5c484]" />
                <span>Produtos & Itens da Vitrine</span>
              </h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                Cadastre, reordene, destaque ou oculte produtos e rituais sincronizados com o Supabase.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filtrar itens..."
                  className="min-h-[38px] bg-zinc-950 border border-zinc-800 rounded-xl pl-8 pr-3 text-xs text-zinc-200 placeholder-zinc-500 focus:border-[#e5c484] outline-none"
                />
              </div>
              <button
                type="button"
                onClick={openCreateProduct}
                className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[38px] rounded-xl bg-gradient-to-r from-[#e5c484] via-amber-400 to-[#c9a461] text-black text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Novo Item</span>
              </button>
            </div>
          </div>

          {orderedItems.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <p className="text-sm text-zinc-200 font-medium">
                Nenhum item encontrado na vitrine
              </p>
              <p className="text-xs text-zinc-400">
                Adicione produtos reais ou ajuste sua busca atual.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-zinc-800/80">
              {orderedItems.map((item, idx) => (
                <div
                  key={item.id}
                  className="p-4 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-zinc-900/80 transition-colors"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-14 h-14 rounded-xl overflow-hidden bg-black border border-zinc-800 shrink-0">
                      <ImageWithFallback
                        src={item.image}
                        alt={item.title}
                        adjustment={item.imageAdjustment}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-medium text-white truncate">
                          {item.title}
                        </p>
                        {item.badgeType && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-[#e5c484]/15 border border-[#e5c484]/35 text-[#e5c484]">
                            {item.badgeType}
                          </span>
                        )}
                        {item.isFeatured && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-400/35 text-amber-300">
                            <Star className="w-2.5 h-2.5 fill-amber-300" />
                            Destaque
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#b8a394] mt-0.5 truncate">
                        {item.brand || 'Salão da Lili'} · {item.category} ·{' '}
                        {item.price > 0
                          ? `R$ ${item.price.toLocaleString('pt-BR')}`
                          : 'Preço não definido'}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={isBusy || idx === 0}
                      onClick={() => void handleReorderProduct(idx, -1)}
                      aria-label={`Mover ${item.title} para cima`}
                      className="w-9 h-9 rounded-xl bg-zinc-950 border border-zinc-800 text-zinc-400 hover:text-white disabled:opacity-35 flex items-center justify-center cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={isBusy || idx === orderedItems.length - 1}
                      onClick={() => void handleReorderProduct(idx, 1)}
                      aria-label={`Mover ${item.title} para baixo`}
                      className="w-9 h-9 rounded-xl bg-zinc-950 border border-zinc-800 text-zinc-400 hover:text-white disabled:opacity-35 flex items-center justify-center cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        void handleToggleProductFlag(
                          item,
                          { isFeatured: !item.isFeatured },
                          item.isFeatured
                            ? 'Removido dos destaques.'
                            : 'Marcado como destaque no carrossel.'
                        )
                      }
                      className={`inline-flex items-center gap-1 px-3 py-2 min-h-[36px] rounded-xl border text-xs font-medium cursor-pointer ${
                        item.isFeatured
                          ? 'bg-amber-500/15 border-amber-400/40 text-amber-300'
                          : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      <Star className="w-3.5 h-3.5" />
                      <span>Destaque</span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        void handleToggleProductFlag(
                          item,
                          { active: item.active === false },
                          item.active === false
                            ? 'Item ativado na vitrine pública.'
                            : 'Item ocultado da vitrine pública.'
                        )
                      }
                      className={`inline-flex items-center gap-1 px-3 py-2 min-h-[36px] rounded-xl border text-xs font-medium cursor-pointer ${
                        item.active !== false
                          ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-300'
                          : 'bg-zinc-950 border-zinc-800 text-zinc-400'
                      }`}
                    >
                      <Power className="w-3.5 h-3.5" />
                      <span>{item.active !== false ? 'Ativo' : 'Oculto'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => openEditProduct(item)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[36px] rounded-xl bg-zinc-950 border border-[#e5c484]/35 text-xs text-[#e5c484] font-medium cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Editar</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setDeleteConfirm({
                          kind: 'product',
                          id: item.id,
                          label: item.title,
                        })
                      }
                      aria-label={`Excluir ${item.title}`}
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

      {/* SUBTAB 2: BANNER PRINCIPAL DA VITRINE */}
      {activeSubTab === 'banners' && (
        <div className="bg-zinc-900/60 border border-zinc-800/85 rounded-2xl overflow-hidden">
          <div className="p-5 border-b border-zinc-800/80 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-serif text-lg text-white flex items-center gap-2">
                <Layout className="w-4 h-4 text-[#e5c484]" />
                <span>Banner Principal da Vitrine</span>
              </h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                Configure imagem, título, subtítulo, botão de ação e destino (categoria, produto ou seção).
              </p>
            </div>
            <button
              type="button"
              onClick={openCreateBanner}
              className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[38px] rounded-xl bg-gradient-to-r from-[#e5c484] via-amber-400 to-[#c9a461] text-black text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Novo Banner da Vitrine</span>
            </button>
          </div>

          {storefrontBanners.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <p className="text-sm text-zinc-200 font-medium">
                Nenhum banner configurado para a vitrine
              </p>
              <p className="text-xs text-zinc-400">
                Adicione um banner principal para destacar coleções, ofertas ou produtos logo na entrada da loja.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-zinc-800/80">
              {storefrontBanners.map((banner, idx) => (
                <div
                  key={banner.id}
                  className="p-4 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-zinc-900/80 transition-colors"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-24 h-14 rounded-xl overflow-hidden bg-black border border-zinc-800 shrink-0">
                      <ImageWithFallback
                        src={banner.image}
                        alt={banner.title}
                        adjustment={banner.imageAdjustment}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] uppercase tracking-wider text-[#e5c484] font-semibold truncate">
                        {banner.subtitle || 'Banner da Vitrine'}
                      </p>
                      <p className="text-sm font-medium text-white truncate">
                        {banner.title}
                      </p>
                      <p className="text-xs text-zinc-400 truncate mt-0.5">
                        Ação: {banner.buttonLabel} → {banner.actionType}: {banner.actionTarget}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={isBusy || idx === 0}
                      onClick={() => void handleMoveBanner(idx, -1)}
                      aria-label="Mover banner para cima"
                      className="w-9 h-9 rounded-xl bg-zinc-950 border border-zinc-800 text-zinc-400 hover:text-white disabled:opacity-35 flex items-center justify-center cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={isBusy || idx === storefrontBanners.length - 1}
                      onClick={() => void handleMoveBanner(idx, 1)}
                      aria-label="Mover banner para baixo"
                      className="w-9 h-9 rounded-xl bg-zinc-950 border border-zinc-800 text-zinc-400 hover:text-white disabled:opacity-35 flex items-center justify-center cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        const updated = storefrontBanners.map((b) =>
                          b.id === banner.id ? { ...b, enabled: !b.enabled } : b
                        );
                        void saveBannersList(
                          updated,
                          banner.enabled ? 'Banner ocultado.' : 'Banner ativado.'
                        );
                      }}
                      className={`inline-flex items-center gap-1 px-3 py-2 min-h-[36px] rounded-xl border text-xs font-medium cursor-pointer ${
                        banner.enabled
                          ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-300'
                          : 'bg-zinc-950 border-zinc-800 text-zinc-400'
                      }`}
                    >
                      <Power className="w-3.5 h-3.5" />
                      <span>{banner.enabled ? 'Ativo' : 'Oculto'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditBanner(banner)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[36px] rounded-xl bg-zinc-950 border border-[#e5c484]/35 text-xs text-[#e5c484] font-medium cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Editar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setDeleteConfirm({
                          kind: 'banner',
                          id: banner.id,
                          label: banner.title,
                        })
                      }
                      aria-label={`Excluir ${banner.title}`}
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

      {/* SUBTAB 3: FAIXA COMERCIAL */}
      {activeSubTab === 'faixa' && (
        <div className="bg-zinc-900/60 border border-zinc-800/85 rounded-2xl overflow-hidden">
          <div className="p-5 border-b border-zinc-800/80 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-serif text-lg text-white flex items-center gap-2">
                <Tag className="w-4 h-4 text-[#e5c484]" />
                <span>Faixa de Informações Comerciais</span>
              </h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                Destaques, novidades, ofertas e benefícios exibidos em faixa elegante logo abaixo do banner principal.
              </p>
            </div>
            <button
              type="button"
              onClick={openCreateHighlight}
              className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[38px] rounded-xl bg-gradient-to-r from-[#e5c484] via-amber-400 to-[#c9a461] text-black text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Nova Informação</span>
            </button>
          </div>

          {storefrontHighlights.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <p className="text-sm text-zinc-200 font-medium">
                Nenhuma informação comercial configurada
              </p>
              <p className="text-xs text-zinc-400">
                Cadastre novidades, ofertas ou benefícios para exibir na faixa abaixo do banner.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-zinc-800/80">
              {storefrontHighlights.map((info, idx) => (
                <div
                  key={info.id}
                  className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-zinc-900/80 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-md bg-[#e5c484]/15 border border-[#e5c484]/35 text-[#e5c484] font-semibold">
                        {info.tag}
                      </span>
                      <p className="text-sm font-medium text-white truncate">
                        {info.title}
                      </p>
                    </div>
                    <p className="text-xs text-zinc-400 truncate mt-1">
                      {info.subtitle}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={isBusy || idx === 0}
                      onClick={() => void handleMoveHighlight(idx, -1)}
                      aria-label="Mover para cima"
                      className="w-9 h-9 rounded-xl bg-zinc-950 border border-zinc-800 text-zinc-400 hover:text-white disabled:opacity-35 flex items-center justify-center cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={isBusy || idx === storefrontHighlights.length - 1}
                      onClick={() => void handleMoveHighlight(idx, 1)}
                      aria-label="Mover para baixo"
                      className="w-9 h-9 rounded-xl bg-zinc-950 border border-zinc-800 text-zinc-400 hover:text-white disabled:opacity-35 flex items-center justify-center cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        const updated = storefrontHighlights.map((h) =>
                          h.id === info.id ? { ...h, enabled: !h.enabled } : h
                        );
                        void saveHighlightsList(
                          updated,
                          info.enabled ? 'Informação ocultada.' : 'Informação ativada.'
                        );
                      }}
                      className={`inline-flex items-center gap-1 px-3 py-2 min-h-[36px] rounded-xl border text-xs font-medium cursor-pointer ${
                        info.enabled
                          ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-300'
                          : 'bg-zinc-950 border-zinc-800 text-zinc-400'
                      }`}
                    >
                      <Power className="w-3.5 h-3.5" />
                      <span>{info.enabled ? 'Ativa' : 'Oculta'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditHighlight(info)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[36px] rounded-xl bg-zinc-950 border border-[#e5c484]/35 text-xs text-[#e5c484] font-medium cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Editar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setDeleteConfirm({
                          kind: 'highlight',
                          id: info.id,
                          label: info.title,
                        })
                      }
                      aria-label={`Excluir ${info.title}`}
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

      {/* UNIFIED PRODUCT CREATE/EDIT MODAL */}
      {isProductModalOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsProductModalOpen(false);
          }}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl w-full max-w-xl p-6 shadow-2xl relative max-h-[90dvh] overflow-y-auto space-y-4">
            <button
              type="button"
              onClick={() => setIsProductModalOpen(false)}
              aria-label="Fechar formulário de item"
              className="absolute top-4 right-4 p-1.5 rounded-lg bg-zinc-800 text-zinc-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div>
              <p className="text-[11px] uppercase tracking-wider text-[#e5c484] font-semibold">
                Vitrine Salão da Lili
              </p>
              <h3 className="font-serif text-lg text-white mt-0.5">
                {editingProductId ? 'Editar Item da Vitrine' : 'Novo Item da Vitrine'}
              </h3>
            </div>

            <form onSubmit={(e) => void handleSaveProduct(e)} className="space-y-4">
              <MediaUploadControl
                label="Imagem do Produto / Ritual"
                helperText="Armazenada no Supabase Storage e exibida no carrossel e catálogo."
                currentSrc={prodImage}
                adjustment={prodAdj}
                previewAspect="card"
                fallbackAlt={prodTitle || 'Item da Vitrine'}
                storageBucket="public-media"
                storageFolder="vitrine"
                onChangeMedia={({ src }) => setProdImage(src)}
                onChangeAdjustment={setProdAdj}
                onRemoveMedia={() => setProdImage('')}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">
                    Nome do Item
                  </label>
                  <input
                    type="text"
                    required
                    value={prodTitle}
                    onChange={(e) => setProdTitle(e.target.value)}
                    placeholder="Ex: Elixir Capilar Champagne Glow"
                    className="w-full min-h-[40px] bg-zinc-950 border border-zinc-800 rounded-xl px-3 text-xs text-white focus:border-[#e5c484] outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">
                    Marca / Linha
                  </label>
                  <input
                    type="text"
                    value={prodBrand}
                    onChange={(e) => setProdBrand(e.target.value)}
                    className="w-full min-h-[40px] bg-zinc-950 border border-zinc-800 rounded-xl px-3 text-xs text-white focus:border-[#e5c484] outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">
                    Tipo
                  </label>
                  <select
                    value={prodKind}
                    onChange={(e) => setProdKind(e.target.value as VitrineItem['kind'])}
                    className="w-full min-h-[40px] bg-zinc-950 border border-zinc-800 rounded-xl px-3 text-xs text-white focus:border-[#e5c484] outline-none"
                  >
                    <option value="Produto">Produto</option>
                    <option value="Serviço">Serviço</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">
                    Categoria
                  </label>
                  <select
                    value={prodCategory}
                    onChange={(e) =>
                      setProdCategory(e.target.value as VitrineItem['category'])
                    }
                    className="w-full min-h-[40px] bg-zinc-950 border border-zinc-800 rounded-xl px-3 text-xs text-white focus:border-[#e5c484] outline-none"
                  >
                    {ITEM_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">
                    Selo Comercial
                  </label>
                  <select
                    value={prodBadge}
                    onChange={(e) =>
                      setProdBadge(e.target.value as '' | VitrineBadgeType)
                    }
                    className="w-full min-h-[40px] bg-zinc-950 border border-zinc-800 rounded-xl px-3 text-xs text-white focus:border-[#e5c484] outline-none"
                  >
                    {BADGE_OPTIONS.map((opt) => (
                      <option key={opt.label} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">
                    Valor (R$) — 0 oculta preço
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={prodPrice}
                    onChange={(e) => setProdPrice(e.target.value)}
                    className="w-full min-h-[40px] bg-zinc-950 border border-zinc-800 rounded-xl px-3 text-xs text-white focus:border-[#e5c484] outline-none tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">
                    Volume ou Duração
                  </label>
                  <input
                    type="text"
                    value={prodVolume}
                    onChange={(e) => setProdVolume(e.target.value)}
                    placeholder="Ex: 50ml ou 60 min"
                    className="w-full min-h-[40px] bg-zinc-950 border border-zinc-800 rounded-xl px-3 text-xs text-white focus:border-[#e5c484] outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">
                    Etiqueta Curta
                  </label>
                  <input
                    type="text"
                    value={prodHighlightText}
                    onChange={(e) => setProdHighlightText(e.target.value)}
                    placeholder="Ex: Mais procurado"
                    className="w-full min-h-[40px] bg-zinc-950 border border-zinc-800 rounded-xl px-3 text-xs text-white focus:border-[#e5c484] outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  Descrição detalhada
                </label>
                <textarea
                  rows={3}
                  value={prodDescription}
                  onChange={(e) => setProdDescription(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white focus:border-[#e5c484] outline-none resize-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-5 pt-1">
                <label className="flex items-center gap-2 text-xs text-zinc-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={prodFeatured}
                    onChange={(e) => setProdFeatured(e.target.checked)}
                    className="accent-[#e5c484] w-4 h-4"
                  />
                  <span>Destacar no Carrossel Inteligente</span>
                </label>

                <label className="flex items-center gap-2 text-xs text-zinc-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={prodActive}
                    onChange={(e) => setProdActive(e.target.checked)}
                    className="accent-[#e5c484] w-4 h-4"
                  />
                  <span>Visível na vitrine pública</span>
                </label>
              </div>

              {prodError && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/35 flex items-center gap-2 text-xs text-rose-200">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{prodError}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-zinc-800">
                <button
                  type="button"
                  onClick={() => setIsProductModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-zinc-800 text-zinc-300 text-xs font-medium cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isBusy}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#e5c484] text-black text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{isBusy ? 'Salvando...' : 'Salvar Item'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* UNIFIED STOREFRONT BANNER MODAL */}
      {isBannerModalOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsBannerModalOpen(false);
          }}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl w-full max-w-xl p-6 shadow-2xl relative max-h-[90dvh] overflow-y-auto space-y-4">
            <button
              type="button"
              onClick={() => setIsBannerModalOpen(false)}
              aria-label="Fechar banner"
              className="absolute top-4 right-4 p-1.5 rounded-lg bg-zinc-800 text-zinc-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div>
              <p className="text-[11px] uppercase tracking-wider text-[#e5c484] font-semibold">
                Entrada da Vitrine
              </p>
              <h3 className="font-serif text-lg text-white mt-0.5">
                {editingBannerId ? 'Editar Banner Principal' : 'Novo Banner Principal'}
              </h3>
            </div>

            <form onSubmit={(e) => void handleSaveBanner(e)} className="space-y-4">
              <MediaUploadControl
                label="Imagem de Destaque do Banner"
                helperText="Foto grande exibida na entrada da Vitrine."
                currentSrc={bannerDraft.image}
                adjustment={bannerDraft.imageAdjustment}
                previewAspect="banner"
                fallbackAlt={bannerDraft.title || 'Banner da Vitrine'}
                storageBucket="public-media"
                storageFolder="storefront-banners"
                onChangeMedia={({ src }) =>
                  setBannerDraft((prev) => ({ ...prev, image: src }))
                }
                onChangeAdjustment={(adj) =>
                  setBannerDraft((prev) => ({ ...prev, imageAdjustment: adj }))
                }
                onRemoveMedia={() =>
                  setBannerDraft((prev) => ({ ...prev, image: SALON_HERO_IMAGE }))
                }
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">
                    Subtítulo (Acima do Título)
                  </label>
                  <input
                    type="text"
                    value={bannerDraft.subtitle}
                    onChange={(e) =>
                      setBannerDraft((prev) => ({ ...prev, subtitle: e.target.value }))
                    }
                    className="w-full min-h-[40px] bg-zinc-950 border border-zinc-800 rounded-xl px-3 text-xs text-white focus:border-[#e5c484] outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">
                    Texto do Botão de Ação
                  </label>
                  <input
                    type="text"
                    value={bannerDraft.buttonLabel}
                    onChange={(e) =>
                      setBannerDraft((prev) => ({ ...prev, buttonLabel: e.target.value }))
                    }
                    className="w-full min-h-[40px] bg-zinc-950 border border-zinc-800 rounded-xl px-3 text-xs text-white focus:border-[#e5c484] outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  Título Principal
                </label>
                <input
                  type="text"
                  required
                  value={bannerDraft.title}
                  onChange={(e) =>
                    setBannerDraft((prev) => ({ ...prev, title: e.target.value }))
                  }
                  className="w-full min-h-[40px] bg-zinc-950 border border-zinc-800 rounded-xl px-3 text-xs text-white focus:border-[#e5c484] outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  Descrição
                </label>
                <textarea
                  rows={2}
                  value={bannerDraft.description}
                  onChange={(e) =>
                    setBannerDraft((prev) => ({ ...prev, description: e.target.value }))
                  }
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white focus:border-[#e5c484] outline-none resize-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">
                    Direcionar botão para
                  </label>
                  <select
                    value={bannerDraft.actionType}
                    onChange={(e) => {
                      const nextType = e.target.value as StorefrontBannerActionType;
                      let nextTarget = 'carousel';
                      if (nextType === 'category') nextTarget = ITEM_CATEGORIES[0];
                      if (nextType === 'product') nextTarget = items[0]?.id ?? '';
                      setBannerDraft((prev) => ({
                        ...prev,
                        actionType: nextType,
                        actionTarget: nextTarget,
                      }));
                    }}
                    className="w-full min-h-[40px] bg-zinc-950 border border-zinc-800 rounded-xl px-3 text-xs text-white focus:border-[#e5c484] outline-none"
                  >
                    <option value="section">Seção da Vitrine</option>
                    <option value="category">Categoria específica</option>
                    <option value="product">Produto específico</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">
                    Destino do Botão
                  </label>
                  {bannerDraft.actionType === 'category' && (
                    <select
                      value={bannerDraft.actionTarget}
                      onChange={(e) =>
                        setBannerDraft((prev) => ({
                          ...prev,
                          actionTarget: e.target.value,
                        }))
                      }
                      className="w-full min-h-[40px] bg-zinc-950 border border-zinc-800 rounded-xl px-3 text-xs text-white focus:border-[#e5c484] outline-none"
                    >
                      {ITEM_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  )}

                  {bannerDraft.actionType === 'section' && (
                    <select
                      value={bannerDraft.actionTarget}
                      onChange={(e) =>
                        setBannerDraft((prev) => ({
                          ...prev,
                          actionTarget: e.target.value,
                        }))
                      }
                      className="w-full min-h-[40px] bg-zinc-950 border border-zinc-800 rounded-xl px-3 text-xs text-white focus:border-[#e5c484] outline-none"
                    >
                      {SECTION_TARGETS.map((sec) => (
                        <option key={sec.value} value={sec.value}>
                          {sec.label}
                        </option>
                      ))}
                    </select>
                  )}

                  {bannerDraft.actionType === 'product' && (
                    <select
                      value={bannerDraft.actionTarget}
                      onChange={(e) =>
                        setBannerDraft((prev) => ({
                          ...prev,
                          actionTarget: e.target.value,
                        }))
                      }
                      className="w-full min-h-[40px] bg-zinc-950 border border-zinc-800 rounded-xl px-3 text-xs text-white focus:border-[#e5c484] outline-none"
                    >
                      {items.length === 0 ? (
                        <option value="">Nenhum produto cadastrado</option>
                      ) : (
                        items.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.title}
                          </option>
                        ))
                      )}
                    </select>
                  )}
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-zinc-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={bannerDraft.enabled}
                  onChange={(e) =>
                    setBannerDraft((prev) => ({ ...prev, enabled: e.target.checked }))
                  }
                  className="accent-[#e5c484] w-4 h-4"
                />
                <span>Exibir este banner na entrada da Vitrine</span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-zinc-800">
                <button
                  type="button"
                  onClick={() => setIsBannerModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-zinc-800 text-zinc-300 text-xs font-medium cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isBusy}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#e5c484] text-black text-xs font-semibold cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Salvar Banner</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* UNIFIED COMMERCIAL HIGHLIGHT MODAL */}
      {isHighlightModalOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsHighlightModalOpen(false);
          }}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl w-full max-w-md p-6 shadow-2xl relative space-y-4">
            <button
              type="button"
              onClick={() => setIsHighlightModalOpen(false)}
              aria-label="Fechar"
              className="absolute top-4 right-4 p-1.5 rounded-lg bg-zinc-800 text-zinc-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div>
              <p className="text-[11px] uppercase tracking-wider text-[#e5c484] font-semibold">
                Faixa Comercial da Vitrine
              </p>
              <h3 className="font-serif text-lg text-white mt-0.5">
                {editingHighlightId ? 'Editar Informação' : 'Nova Informação'}
              </h3>
            </div>

            <form onSubmit={(e) => void handleSaveHighlight(e)} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  Classificação
                </label>
                <select
                  value={highlightDraft.tag}
                  onChange={(e) =>
                    setHighlightDraft((prev) => ({
                      ...prev,
                      tag: e.target.value as StorefrontCommercialTag,
                    }))
                  }
                  className="w-full min-h-[40px] bg-zinc-950 border border-zinc-800 rounded-xl px-3 text-xs text-white focus:border-[#e5c484] outline-none"
                >
                  {COMMERCIAL_TAGS.map((tag) => (
                    <option key={tag} value={tag}>
                      {tag}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  Título curto
                </label>
                <input
                  type="text"
                  required
                  value={highlightDraft.title}
                  onChange={(e) =>
                    setHighlightDraft((prev) => ({ ...prev, title: e.target.value }))
                  }
                  placeholder="Ex: Condições Exclusivas no Salão"
                  className="w-full min-h-[40px] bg-zinc-950 border border-zinc-800 rounded-xl px-3 text-xs text-white focus:border-[#e5c484] outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  Complemento / Benefício
                </label>
                <input
                  type="text"
                  value={highlightDraft.subtitle}
                  onChange={(e) =>
                    setHighlightDraft((prev) => ({ ...prev, subtitle: e.target.value }))
                  }
                  placeholder="Ex: Retirada rápida na recepção"
                  className="w-full min-h-[40px] bg-zinc-950 border border-zinc-800 rounded-xl px-3 text-xs text-white focus:border-[#e5c484] outline-none"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-zinc-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={highlightDraft.enabled}
                  onChange={(e) =>
                    setHighlightDraft((prev) => ({ ...prev, enabled: e.target.checked }))
                  }
                  className="accent-[#e5c484] w-4 h-4"
                />
                <span>Exibir na faixa abaixo do banner</span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-zinc-800">
                <button
                  type="button"
                  onClick={() => setIsHighlightModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-zinc-800 text-zinc-300 text-xs font-medium cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isBusy}
                  className="px-5 py-2 rounded-xl bg-[#e5c484] text-black text-xs font-semibold cursor-pointer"
                >
                  Salvar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(deleteConfirm)}
        title="Confirmar Exclusão"
        message={
          deleteConfirm
            ? `Tem certeza que deseja excluir "${deleteConfirm.label}"? Essa ação removerá o item permanentemente.`
            : ''
        }
        confirmLabel="EXCLUIR"
        isDestructive
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteConfirm(null)}
      />
    </div>
  );
};
