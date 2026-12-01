import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  Layout,
  Loader2,
  Minus,
  Package,
  Plus,
  RefreshCw,
  Search,
  ShoppingBag,
  Sparkles,
  Star,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import {
  AdminVisualSettings,
  StorefrontBannerConfig,
  StorefrontCommercialInfo,
  VitrineBagItem,
  VitrineCategory,
  VitrineItem,
} from '../types/salon';
import { INITIAL_ADMIN_VISUAL_SETTINGS } from '../data/mockSalonData';
import { ImageWithFallback } from './ImageWithFallback';
import { AdminVitrineManager } from './vitrine/AdminVitrineManager';

type SegmentFilter = 'todos' | 'destaques' | 'novidades' | 'ofertas';
type AdminVitrineTab = 'produtos' | 'banners' | 'faixa' | 'preview';

interface VitrineViewProps {
  items: VitrineItem[];
  mode?: 'public' | 'admin';
  isLoading?: boolean;
  loadError?: string | null;
  onRetryLoad?: () => void;
  adminVisual?: AdminVisualSettings;
  onUpdateVisualSettings?: (
    patch: Partial<AdminVisualSettings>
  ) => Promise<{ ok: boolean; message?: string }> | void;
  onAskBellaAboutItem: (item: VitrineItem) => void;
  onBookService?: (serviceLabel: string, professionalHint?: string) => void;
  onRequestClientAccess?: (item: VitrineItem) => void;
  onCreateItem?: (
    item: Omit<VitrineItem, 'id'>
  ) => Promise<{ ok: boolean; message?: string }>;
  onUpdateItem?: (
    itemId: string,
    patch: Partial<VitrineItem>
  ) => Promise<{ ok: boolean; message?: string }> | void;
  onDeleteItem?: (itemId: string) => Promise<{ ok: boolean; message?: string }>;
  globalSearch?: string;
  bagItems?: VitrineBagItem[];
  onAddToBag?: (item: VitrineItem) => void;
  onUpdateBagQty?: (itemId: string, delta: number) => void;
  onRemoveFromBag?: (itemId: string) => void;
  onClearBag?: () => void;
}

const CATEGORIES: VitrineCategory[] = [
  'Todos',
  'Cabelo',
  'Estética',
  'Unhas',
  'Produtos Home Care',
];

const SEGMENT_FILTERS: Array<{ id: SegmentFilter; label: string }> = [
  { id: 'todos', label: 'Todos' },
  { id: 'destaques', label: 'Destaques' },
  { id: 'novidades', label: 'Novidades' },
  { id: 'ofertas', label: 'Ofertas' },
];

export const VitrineView: React.FC<VitrineViewProps> = ({
  items,
  mode = 'public',
  isLoading = false,
  loadError = null,
  onRetryLoad,
  adminVisual,
  onUpdateVisualSettings,
  onAskBellaAboutItem,
  onBookService,
  onRequestClientAccess,
  onCreateItem,
  onUpdateItem,
  onDeleteItem,
  globalSearch = '',
  bagItems: controlledBagItems,
  onAddToBag: controlledAddToBag,
  onUpdateBagQty: controlledUpdateBagQty,
  onRemoveFromBag: controlledRemoveFromBag,
  onClearBag: controlledClearBag,
}) => {
  const [adminTab, setAdminTab] = useState<AdminVitrineTab>('produtos');

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<VitrineCategory>('Todos');
  const [segmentFilter, setSegmentFilter] = useState<SegmentFilter>('todos');

  // Bag state (session-lifted props from App.tsx when available, with local fallback)
  const [localBagItems, setLocalBagItems] = useState<VitrineBagItem[]>([]);
  const bagItems = controlledBagItems ?? localBagItems;
  const [bagExpanded, setBagExpanded] = useState(false);
  const [bagNotice, setBagNotice] = useState<string | null>(null);
  const bagContainerRef = useRef<HTMLDivElement | null>(null);

  // Main Hero Banner slide state
  const [heroBannerIndex, setHeroBannerIndex] = useState(0);
  const [isBannerPaused, setIsBannerPaused] = useState(false);

  // Smart horizontal product carousel state
  const carouselTrackRef = useRef<HTMLDivElement | null>(null);
  const scrollAccumulatorRef = useRef<number>(0);
  const pauseTimeoutRef = useRef<number | null>(null);
  const [isCarouselPaused, setIsCarouselPaused] = useState(false);
  const [activeCarouselDot, setActiveCarouselDot] = useState(0);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  // Product Details Modal
  const [detailItem, setDetailItem] = useState<VitrineItem | null>(null);

  // Section refs for banner action routing
  const carouselSectionRef = useRef<HTMLElement | null>(null);
  const catalogSectionRef = useRef<HTMLElement | null>(null);

  // Detect prefers-reduced-motion
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Sanitize valid items (never render blank/invalid records; respect active flag in public mode)
  const validItems = useMemo(() => {
    return items
      .filter((item) => Boolean(item && item.id && item.title && item.title.trim().length > 0))
      .filter((item) => (mode === 'public' ? item.active !== false : true))
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  }, [items, mode]);

  // Active storefront hero banners
  const activeStorefrontBanners = useMemo<StorefrontBannerConfig[]>(() => {
    const source =
      adminVisual?.storefrontBanners !== undefined
        ? adminVisual.storefrontBanners
        : INITIAL_ADMIN_VISUAL_SETTINGS.storefrontBanners ?? [];
    return [...source]
      .filter((b) => b.enabled !== false && Boolean(b.title?.trim()))
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  }, [adminVisual?.storefrontBanners]);

  // Active commercial highlights strip
  const activeCommercialStrip = useMemo<StorefrontCommercialInfo[]>(() => {
    const source =
      adminVisual?.storefrontHighlights !== undefined
        ? adminVisual.storefrontHighlights
        : INITIAL_ADMIN_VISUAL_SETTINGS.storefrontHighlights ?? [];
    return [...source]
      .filter((h) => h.enabled !== false && Boolean(h.title?.trim()))
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  }, [adminVisual?.storefrontHighlights]);

  // Keep banner index in bounds
  useEffect(() => {
    if (
      activeStorefrontBanners.length > 0 &&
      heroBannerIndex >= activeStorefrontBanners.length
    ) {
      setHeroBannerIndex(0);
    }
  }, [activeStorefrontBanners.length, heroBannerIndex]);

  // Auto-advance storefront hero banner when >1 slide
  useEffect(() => {
    if (
      activeStorefrontBanners.length <= 1 ||
      isBannerPaused ||
      prefersReducedMotion
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      setHeroBannerIndex((prev) => (prev + 1) % activeStorefrontBanners.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [activeStorefrontBanners.length, isBannerPaused, prefersReducedMotion]);

  // Smart horizontal carousel products (featured / badged items first, fallback to valid items)
  const carouselItems = useMemo(() => {
    const featured = validItems.filter(
      (i) =>
        i.isFeatured ||
        i.badgeType === 'Destaque' ||
        i.badgeType === 'Novidade' ||
        i.badgeType === 'Oferta'
    );
    if (featured.length >= 3) return featured;
    if (featured.length > 0) {
      const rest = validItems.filter((i) => !featured.some((f) => f.id === i.id));
      return [...featured, ...rest];
    }
    return validItems;
  }, [validItems]);

  // Gentle continuous auto-scroll via requestAnimationFrame
  useEffect(() => {
    if (
      mode === 'admin' &&
      adminTab !== 'preview'
    ) {
      return;
    }
    if (
      prefersReducedMotion ||
      isCarouselPaused ||
      carouselItems.length <= 1 ||
      detailItem !== null
    ) {
      return;
    }

    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(48, now - lastTime);
      lastTime = now;

      const el = carouselTrackRef.current;
      if (el) {
        const maxScroll = el.scrollWidth - el.clientWidth;
        if (maxScroll > 16) {
          // Gentle ~28px/sec movement
          scrollAccumulatorRef.current += (dt / 1000) * 28;
          if (scrollAccumulatorRef.current >= 1) {
            const step = Math.floor(scrollAccumulatorRef.current);
            scrollAccumulatorRef.current -= step;
            if (el.scrollLeft + step >= maxScroll - 1) {
              el.scrollLeft = 0;
            } else {
              el.scrollLeft += step;
            }
          }
        }
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [
    mode,
    adminTab,
    prefersReducedMotion,
    isCarouselPaused,
    carouselItems.length,
    detailItem,
  ]);

  // Cleanup manual pause timer
  useEffect(() => {
    return () => {
      if (pauseTimeoutRef.current) window.clearTimeout(pauseTimeoutRef.current);
    };
  }, []);

  // Close Detail Modal on ESC
  useEffect(() => {
    if (!detailItem) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDetailItem(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [detailItem]);

  // Close Smart Bag on outside pointerdown or ESC
  useEffect(() => {
    if (!bagExpanded) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setBagExpanded(false);
    };
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (bagContainerRef.current && !bagContainerRef.current.contains(target)) {
        setBagExpanded(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [bagExpanded]);

  const effectiveSearch = (searchQuery || globalSearch).trim().toLowerCase();

  const filteredItems = useMemo(() => {
    return validItems.filter((item) => {
      if (selectedCategory !== 'Todos' && item.category !== selectedCategory) {
        return false;
      }

      if (segmentFilter === 'destaques') {
        const isDest =
          item.isFeatured ||
          item.badgeType === 'Destaque' ||
          item.highlight?.toLowerCase().includes('destaque');
        if (!isDest) return false;
      } else if (segmentFilter === 'novidades') {
        const isNov =
          item.badgeType === 'Novidade' ||
          item.highlight?.toLowerCase().includes('novidade');
        if (!isNov) return false;
      } else if (segmentFilter === 'ofertas') {
        const isOferta =
          item.badgeType === 'Oferta' ||
          item.highlight?.toLowerCase().includes('oferta');
        if (!isOferta) return false;
      }

      if (!effectiveSearch) return true;
      return (
        item.title.toLowerCase().includes(effectiveSearch) ||
        (item.brand ?? '').toLowerCase().includes(effectiveSearch) ||
        item.description.toLowerCase().includes(effectiveSearch) ||
        item.category.toLowerCase().includes(effectiveSearch)
      );
    });
  }, [validItems, selectedCategory, segmentFilter, effectiveSearch]);

  const totalBagCount = useMemo(
    () => bagItems.reduce((sum, entry) => sum + entry.quantity, 0),
    [bagItems]
  );

  const totalBagPrice = useMemo(
    () =>
      bagItems.reduce(
        (sum, entry) =>
          sum + (entry.item.price > 0 ? entry.item.price * entry.quantity : 0),
        0
      ),
    [bagItems]
  );

  const handleAddToBag = (item: VitrineItem, showFeedback = true) => {
    if (controlledAddToBag) {
      controlledAddToBag(item);
    } else {
      setLocalBagItems((prev) => {
        const existing = prev.find((entry) => entry.item.id === item.id);
        if (existing) {
          return prev.map((entry) =>
            entry.item.id === item.id ? { ...entry, quantity: entry.quantity + 1 } : entry
          );
        }
        return [...prev, { item, quantity: 1 }];
      });
    }
    if (showFeedback) {
      setBagNotice(`${item.title} adicionado à sacola.`);
      window.setTimeout(() => setBagNotice(null), 2200);
    }
  };

  const handleUpdateQty = (itemId: string, delta: number) => {
    if (controlledUpdateBagQty) {
      controlledUpdateBagQty(itemId, delta);
      return;
    }
    setLocalBagItems((prev) =>
      prev
        .map((entry) =>
          entry.item.id === itemId
            ? { ...entry, quantity: entry.quantity + delta }
            : entry
        )
        .filter((entry) => entry.quantity > 0)
    );
  };

  const handleRemoveFromBag = (itemId: string) => {
    if (controlledRemoveFromBag) {
      controlledRemoveFromBag(itemId);
      return;
    }
    setLocalBagItems((prev) => prev.filter((entry) => entry.item.id !== itemId));
  };

  const handleClearBag = () => {
    if (controlledClearBag) {
      controlledClearBag();
      return;
    }
    setLocalBagItems([]);
  };

  const handleBuyItem = (item: VitrineItem) => {
    const alreadyInBag = bagItems.some((entry) => entry.item.id === item.id);
    if (!alreadyInBag) {
      handleAddToBag(item, false);
    }
    setDetailItem(null);
    setBagExpanded(true);
    bagContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  const handleContinueWithBag = () => {
    if (bagItems.length === 0) return;
    const summary = bagItems.map((b) => `${b.quantity}x ${b.item.title}`).join(', ');
    setBagExpanded(false);

    if (mode === 'admin' && onBookService) {
      const priceLabel =
        totalBagPrice > 0 ? ` (Total R$ ${totalBagPrice.toLocaleString('pt-BR')})` : '';
      onBookService(
        `${bagItems[0].item.title}${priceLabel}`,
        bagItems[0].item.professionalHint
      );
    } else if (onRequestClientAccess) {
      onRequestClientAccess(bagItems[0].item);
    } else {
      onAskBellaAboutItem({
        ...bagItems[0].item,
        title: `Sacola (${summary})`,
      });
    }
  };

  const handleBannerAction = useCallback(
    (banner: StorefrontBannerConfig) => {
      if (banner.actionType === 'category') {
        const targetCategory = CATEGORIES.find((c) => c === banner.actionTarget);
        setSegmentFilter('todos');
        setSelectedCategory(targetCategory ?? 'Todos');
        catalogSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }

      if (banner.actionType === 'product') {
        const targetProd =
          validItems.find((i) => i.id === banner.actionTarget) ?? validItems[0];
        if (targetProd) {
          setDetailItem(targetProd);
        } else {
          catalogSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
        return;
      }

      // actionType === 'section'
      if (banner.actionTarget === 'carousel') {
        carouselSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
      if (
        banner.actionTarget === 'novidades' ||
        banner.actionTarget === 'ofertas' ||
        banner.actionTarget === 'destaques'
      ) {
        setSegmentFilter(banner.actionTarget);
        setSelectedCategory('Todos');
      } else {
        setSegmentFilter('todos');
        setSelectedCategory('Todos');
      }
      catalogSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },
    [validItems]
  );

  const temporarilyPauseCarousel = useCallback(() => {
    setIsCarouselPaused(true);
    if (pauseTimeoutRef.current) window.clearTimeout(pauseTimeoutRef.current);
    pauseTimeoutRef.current = window.setTimeout(() => {
      setIsCarouselPaused(false);
    }, 4500);
  }, []);

  const stepCarousel = (dir: -1 | 1) => {
    const el = carouselTrackRef.current;
    if (!el) return;
    temporarilyPauseCarousel();
    const step = Math.max(260, Math.round(el.clientWidth * 0.65));
    const maxScroll = el.scrollWidth - el.clientWidth;
    if (dir > 0 && el.scrollLeft >= maxScroll - 8) {
      el.scrollTo({ left: 0, behavior: 'smooth' });
    } else if (dir < 0 && el.scrollLeft <= 8) {
      el.scrollTo({ left: maxScroll, behavior: 'smooth' });
    } else {
      el.scrollBy({ left: dir * step, behavior: 'smooth' });
    }
  };

  const dotCount = Math.min(6, Math.max(1, carouselItems.length));

  const handleCarouselScroll = () => {
    const el = carouselTrackRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= 0 || dotCount <= 1) {
      setActiveCarouselDot(0);
      return;
    }
    const ratio = el.scrollLeft / maxScroll;
    setActiveCarouselDot(Math.min(dotCount - 1, Math.round(ratio * (dotCount - 1))));
  };

  const jumpToCarouselDot = (dotIndex: number) => {
    const el = carouselTrackRef.current;
    if (!el) return;
    temporarilyPauseCarousel();
    const maxScroll = el.scrollWidth - el.clientWidth;
    if (dotCount <= 1 || maxScroll <= 0) return;
    const targetLeft = (dotIndex / (dotCount - 1)) * maxScroll;
    el.scrollTo({ left: targetLeft, behavior: 'smooth' });
  };

  const activeBanner = activeStorefrontBanners[heroBannerIndex] ?? null;

  const renderStorefrontExperience = () => (
    <div className="space-y-6 pb-8">
      {/* 1. MAIN STOREFRONT HERO BANNER */}
      {activeBanner && (
        <section
          aria-label="Banner Principal da Vitrine Salão da Lili"
          onMouseEnter={() => setIsBannerPaused(true)}
          onMouseLeave={() => setIsBannerPaused(false)}
          className="relative w-full rounded-3xl overflow-hidden border border-[#e5c484]/35 bg-zinc-950 shadow-2xl shadow-black/70 min-h-[290px] sm:min-h-[360px] lg:min-h-[400px] flex items-end"
        >
          <div className="absolute inset-0">
            <ImageWithFallback
              src={activeBanner.image}
              alt={activeBanner.title}
              adjustment={activeBanner.imageAdjustment}
              className="w-full h-full object-cover transition-transform duration-700"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-black/95 via-black/75 to-black/25" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent" />
          </div>

          <div className="relative z-10 w-full p-6 sm:p-9 lg:p-12 flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="max-w-2xl space-y-3">
              {activeBanner.subtitle && (
                <p className="inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.24em] text-[#e5c484] font-semibold">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{activeBanner.subtitle}</span>
                </p>
              )}

              <h1 className="font-serif text-2xl sm:text-4xl lg:text-[2.6rem] text-white leading-tight font-normal">
                {activeBanner.title}
              </h1>

              {activeBanner.description && (
                <p className="text-xs sm:text-sm text-[#dfd0c3] leading-relaxed max-w-xl">
                  {activeBanner.description}
                </p>
              )}

              <div className="pt-2 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => handleBannerAction(activeBanner)}
                  className="inline-flex items-center gap-2 px-5 py-3 min-h-[44px] rounded-xl bg-gradient-to-r from-[#e5c484] via-amber-400 to-[#c9a461] hover:brightness-110 text-black text-xs sm:text-sm font-semibold shadow-lg shadow-[#e5c484]/15 transition-all cursor-pointer"
                >
                  <span>{activeBanner.buttonLabel || 'Explorar Vitrine'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {activeStorefrontBanners.length > 1 && (
              <div className="flex items-center gap-3 self-start md:self-end shrink-0">
                <div className="flex items-center gap-1.5">
                  {activeStorefrontBanners.map((b, idx) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setHeroBannerIndex(idx)}
                      aria-label={`Slide ${idx + 1}: ${b.title}`}
                      className={`h-1.5 rounded-full transition-all cursor-pointer ${
                        idx === heroBannerIndex
                          ? 'w-7 bg-[#e5c484]'
                          : 'w-2 bg-zinc-600 hover:bg-zinc-400'
                      }`}
                    />
                  ))}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setHeroBannerIndex(
                        (prev) =>
                          (prev - 1 + activeStorefrontBanners.length) %
                          activeStorefrontBanners.length
                      )
                    }
                    aria-label="Banner anterior"
                    className="w-9 h-9 rounded-xl bg-black/75 border border-zinc-700/80 hover:border-[#e5c484]/60 text-zinc-200 hover:text-[#e5c484] flex items-center justify-center backdrop-blur-sm cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setHeroBannerIndex(
                        (prev) => (prev + 1) % activeStorefrontBanners.length
                      )
                    }
                    aria-label="Próximo banner"
                    className="w-9 h-9 rounded-xl bg-black/75 border border-zinc-700/80 hover:border-[#e5c484]/60 text-zinc-200 hover:text-[#e5c484] flex items-center justify-center backdrop-blur-sm cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* 2. SLEEK COMMERCIAL INFORMATION STRIP (NO CARD BLOAT) */}
      {activeCommercialStrip.length > 0 && (
        <section
          aria-label="Destaques comerciais do Salão da Lili"
          className="rounded-2xl border border-[#e5c484]/25 bg-zinc-950/90 overflow-hidden"
        >
          <div
            className={`grid grid-cols-1 sm:grid-cols-2 ${
              activeCommercialStrip.length >= 4
                ? 'lg:grid-cols-4'
                : activeCommercialStrip.length === 3
                ? 'lg:grid-cols-3'
                : 'lg:grid-cols-2'
            } divide-y sm:divide-y-0 sm:divide-x divide-zinc-800/80`}
          >
            {activeCommercialStrip.map((info) => (
              <div key={info.id} className="px-4 py-3.5 flex items-start gap-3">
                <span className="mt-0.5 shrink-0 px-2 py-0.5 rounded-md bg-[#e5c484]/12 border border-[#e5c484]/35 text-[10px] font-semibold uppercase tracking-wider text-[#e5c484]">
                  {info.tag}
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white leading-snug">
                    {info.title}
                  </p>
                  {info.subtitle && (
                    <p className="text-[11px] text-[#b8a394] mt-0.5 leading-snug">
                      {info.subtitle}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 3. SMART HORIZONTAL PRODUCT CAROUSEL */}
      {carouselItems.length > 0 && (
        <section
          ref={carouselSectionRef}
          id="vitrine-carrossel"
          aria-label="Carrossel de Produtos da Vitrine"
          onMouseEnter={() => setIsCarouselPaused(true)}
          onMouseLeave={() => setIsCarouselPaused(false)}
          onFocusCapture={() => setIsCarouselPaused(true)}
          onBlurCapture={() => setIsCarouselPaused(false)}
          className="rounded-3xl border border-zinc-800/90 bg-gradient-to-b from-zinc-900/80 to-zinc-950/90 p-4 sm:p-6 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[10px] uppercase tracking-[0.22em] text-[#e5c484] font-semibold">
                Seleção Contínua
              </p>
              <h2 className="font-serif text-lg sm:text-xl text-white">
                Carrossel de Produtos &amp; Rituais
              </h2>
            </div>

            {carouselItems.length > 1 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => stepCarousel(-1)}
                  aria-label="Produtos anteriores no carrossel"
                  className="w-9 h-9 rounded-xl bg-zinc-950 border border-zinc-800 hover:border-[#e5c484]/50 text-zinc-200 hover:text-[#e5c484] flex items-center justify-center transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => stepCarousel(1)}
                  aria-label="Próximos produtos no carrossel"
                  className="w-9 h-9 rounded-xl bg-zinc-950 border border-zinc-800 hover:border-[#e5c484]/50 text-zinc-200 hover:text-[#e5c484] flex items-center justify-center transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          <div
            ref={carouselTrackRef}
            onScroll={handleCarouselScroll}
            onTouchStart={() => temporarilyPauseCarousel()}
            onPointerDown={() => temporarilyPauseCarousel()}
            className="flex gap-3.5 sm:gap-4 overflow-x-auto touch-pan-x pb-1 [&::-webkit-scrollbar]:hidden [scrollbar-width:none]"
          >
            {carouselItems.map((item) => {
              const badgeLabel = item.badgeType || item.highlight;
              return (
                <article
                  key={`carousel-${item.id}`}
                  className="w-[74vw] sm:w-[250px] md:w-[265px] shrink-0 rounded-2xl border border-zinc-800/90 hover:border-[#e5c484]/45 bg-zinc-950 overflow-hidden flex flex-col justify-between transition-colors"
                >
                  <div>
                    <div className="aspect-[4/3] w-full bg-black relative overflow-hidden">
                      <ImageWithFallback
                        src={item.image}
                        alt={item.title}
                        adjustment={item.imageAdjustment}
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                      {badgeLabel && (
                        <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-black/80 border border-[#e5c484]/40 text-[10px] font-semibold text-[#e5c484] backdrop-blur-sm">
                          <Sparkles className="w-2.5 h-2.5" />
                          <span>{badgeLabel}</span>
                        </span>
                      )}
                    </div>

                    <div className="p-3.5 space-y-1.5">
                      <p className="text-[10px] uppercase tracking-wider text-[#b8a394] truncate">
                        {item.brand || item.category}
                      </p>
                      <h3 className="font-serif text-sm sm:text-base text-white leading-snug line-clamp-2 min-h-[2.4rem]">
                        {item.title}
                      </h3>
                      {item.price > 0 && (
                        <p className="font-mono text-sm font-bold text-[#e5c484] tabular-nums pt-0.5">
                          R$ {item.price.toLocaleString('pt-BR')}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="px-3.5 pb-3.5 pt-2 border-t border-zinc-800/70 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setDetailItem(item)}
                      className="flex-1 min-h-[36px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#e5c484] hover:brightness-110 text-black text-xs font-semibold transition-all cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Ver detalhes</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAddToBag(item)}
                      aria-label={`Adicionar ${item.title} à sacola`}
                      title="Adicionar à sacola"
                      className="min-h-[36px] w-9 shrink-0 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-[#e5c484]/35 text-[#e5c484] flex items-center justify-center cursor-pointer"
                    >
                      <ShoppingBag className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          {dotCount > 1 && (
            <div className="flex items-center justify-center gap-1.5 pt-1">
              {Array.from({ length: dotCount }).map((_, idx) => (
                <button
                  key={`dot-${idx}`}
                  type="button"
                  onClick={() => jumpToCarouselDot(idx)}
                  aria-label={`Posição ${idx + 1} do carrossel`}
                  className={`h-1.5 rounded-full transition-all cursor-pointer ${
                    idx === activeCarouselDot
                      ? 'w-6 bg-[#e5c484]'
                      : 'w-2 bg-zinc-700 hover:bg-zinc-500'
                  }`}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {/* 4. SEARCH, SMART BAG, SEGMENT & CATEGORY FILTERS */}
      <section ref={catalogSectionRef} id="vitrine-catalogo" className="space-y-4">
        <div className="bg-zinc-900/75 border border-zinc-800/90 rounded-2xl p-3 sm:p-4 space-y-3 relative z-30">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar produtos, marcas ou rituais..."
                className="w-full min-h-[42px] bg-zinc-950 border border-zinc-800 rounded-xl pl-10 pr-4 text-xs text-zinc-200 placeholder-zinc-500 focus:border-[#e5c484]/60 outline-none"
              />
            </div>

            {/* SMART BAG POPOVER */}
            <div ref={bagContainerRef} className="relative shrink-0">
              <button
                type="button"
                onClick={() => setBagExpanded((prev) => !prev)}
                aria-expanded={bagExpanded}
                aria-label="Abrir sacola da vitrine"
                className={`inline-flex items-center gap-2 px-3.5 py-2 min-h-[42px] rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                  bagExpanded || totalBagCount > 0
                    ? 'bg-zinc-950 border-[#e5c484]/55 text-white hover:border-[#e5c484]'
                    : 'bg-zinc-950 border-zinc-800 text-zinc-200 hover:border-[#e5c484]/40'
                }`}
              >
                <ShoppingBag className="w-4 h-4 text-[#e5c484]" />
                <span>Sacola</span>
                <span className="px-1.5 py-0.5 rounded-md bg-[#e5c484] text-black font-mono text-[11px] font-bold tabular-nums">
                  {totalBagCount}
                </span>
                {totalBagPrice > 0 && (
                  <span className="hidden sm:inline font-mono text-[11px] text-[#e5c484] tabular-nums">
                    · R$ {totalBagPrice.toLocaleString('pt-BR')}
                  </span>
                )}
                <ChevronDown
                  className={`w-3.5 h-3.5 text-zinc-400 transition-transform ${
                    bagExpanded ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {bagExpanded && (
                <div
                  role="region"
                  aria-label="Sacola inteligente da vitrine"
                  className="absolute right-0 top-full mt-2 w-[min(90vw,23rem)] sm:w-96 bg-zinc-950/95 backdrop-blur-md border border-[#e5c484]/45 rounded-2xl shadow-2xl overflow-hidden z-50"
                >
                  <div className="px-4 py-3 border-b border-zinc-800 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <ShoppingBag className="w-4 h-4 text-[#e5c484]" />
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-white">
                        Sacola da Vitrine
                      </h3>
                      <span className="text-[11px] text-[#b8a394] tabular-nums">
                        ({totalBagCount} {totalBagCount === 1 ? 'item' : 'itens'})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setBagExpanded(false)}
                      className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-900 cursor-pointer"
                      aria-label="Fechar sacola"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="max-h-64 overflow-y-auto divide-y divide-zinc-800/70 px-4">
                    {bagItems.length === 0 ? (
                      <div className="py-8 text-center text-xs text-zinc-400">
                        Sua sacola está vazia. Toque em &ldquo;Adicionar à sacola&rdquo; em qualquer produto.
                      </div>
                    ) : (
                      bagItems.map((entry) => (
                        <div
                          key={entry.item.id}
                          className="py-3 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0 flex-1">
                            {entry.item.brand && (
                              <p className="text-[10px] uppercase tracking-wider text-[#b8a394] truncate">
                                {entry.item.brand}
                              </p>
                            )}
                            <p className="text-xs font-semibold text-white truncate">
                              {entry.item.title}
                            </p>
                            {entry.item.price > 0 && (
                              <p className="text-[11px] text-[#e5c484] font-mono tabular-nums mt-0.5">
                                R$ {(entry.item.price * entry.quantity).toLocaleString('pt-BR')}
                              </p>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleUpdateQty(entry.item.id, -1)}
                              className="w-7 h-7 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-white flex items-center justify-center cursor-pointer"
                              aria-label={`Diminuir ${entry.item.title}`}
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="w-6 text-center text-xs font-mono text-white tabular-nums">
                              {entry.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleUpdateQty(entry.item.id, 1)}
                              className="w-7 h-7 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-white flex items-center justify-center cursor-pointer"
                              aria-label={`Aumentar ${entry.item.title}`}
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveFromBag(entry.item.id)}
                              className="w-7 h-7 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-rose-400 flex items-center justify-center cursor-pointer"
                              aria-label={`Remover ${entry.item.title}`}
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  {bagItems.length > 0 && (
                    <div className="p-4 border-t border-zinc-800 bg-zinc-900/80 space-y-3">
                      {totalBagPrice > 0 && (
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-zinc-400">Subtotal da seleção</span>
                          <span className="font-mono text-sm font-semibold text-[#e5c484] tabular-nums">
                            R$ {totalBagPrice.toLocaleString('pt-BR')}
                          </span>
                        </div>
                      )}
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleClearBag}
                          className="px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-zinc-400 hover:text-white cursor-pointer"
                        >
                          Limpar
                        </button>
                        <button
                          type="button"
                          onClick={handleContinueWithBag}
                          className="flex-1 py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#e5c484] via-amber-400 to-[#c9a461] text-black text-xs font-semibold hover:brightness-110 cursor-pointer"
                        >
                          {mode === 'admin' ? 'Agendar seleção' : 'Finalizar no Portal'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Commercial Segments & Categories */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
            <div className="flex items-center gap-1 bg-zinc-950 p-1 rounded-xl border border-zinc-800 overflow-x-auto">
              {SEGMENT_FILTERS.map((seg) => (
                <button
                  key={seg.id}
                  type="button"
                  onClick={() => setSegmentFilter(seg.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    segmentFilter === seg.id
                      ? 'bg-[#e5c484] text-black font-semibold'
                      : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  {seg.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 bg-zinc-950 p-1 rounded-xl border border-zinc-800 overflow-x-auto">
              {CATEGORIES.map((category) => (
                <button
                  key={category}
                  type="button"
                  onClick={() => setSelectedCategory(category)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    selectedCategory === category
                      ? 'bg-zinc-800 text-[#e5c484] border border-[#e5c484]/35 font-semibold'
                      : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  {category}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Bag Confirmation Notice */}
        {bagNotice && (
          <div className="px-4 py-2.5 rounded-xl bg-zinc-900 border border-[#e5c484]/40 text-xs text-[#e5c484] flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2">
              <Check className="w-3.5 h-3.5" />
              {bagNotice}
            </span>
            <button
              type="button"
              onClick={() => {
                setBagExpanded(true);
                bagContainerRef.current?.scrollIntoView({
                  behavior: 'smooth',
                  block: 'nearest',
                });
              }}
              className="underline font-semibold cursor-pointer shrink-0"
            >
              Abrir sacola
            </button>
          </div>
        )}

        {/* Catalog Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#b8a394] px-1">
          <span>
            Catálogo Salão da Lili · {selectedCategory}
            {segmentFilter !== 'todos' ? ` · ${segmentFilter}` : ''}
          </span>
          <span className="tabular-nums">{filteredItems.length} itens exibidos</span>
        </div>

        {/* Loading, Error, Empty, or Grid */}
        {isLoading ? (
          <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl py-16 px-6 flex flex-col items-center justify-center gap-3 text-center">
            <Loader2 className="w-7 h-7 text-[#e5c484] animate-spin" />
            <p className="text-xs text-[#dfd0c3]">
              Carregando catálogo real da vitrine...
            </p>
          </div>
        ) : loadError ? (
          <div className="bg-rose-500/10 border border-rose-500/30 rounded-2xl py-12 px-6 text-center space-y-3">
            <AlertCircle className="w-7 h-7 text-rose-300 mx-auto" />
            <div>
              <p className="text-sm font-medium text-white">
                Não foi possível carregar os itens da vitrine
              </p>
              <p className="text-xs text-rose-200/85 mt-1">{loadError}</p>
            </div>
            {onRetryLoad && (
              <button
                type="button"
                onClick={onRetryLoad}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-zinc-900 border border-zinc-700 text-xs text-[#e5c484] font-medium cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Tentar novamente</span>
              </button>
            )}
          </div>
        ) : validItems.length === 0 ? (
          <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl py-14 px-6 text-center space-y-2">
            <Package className="w-8 h-8 text-[#e5c484]/70 mx-auto" />
            <p className="text-sm text-zinc-200 font-medium">
              Nenhum produto publicado na vitrine no momento
            </p>
            <p className="text-xs text-zinc-400 max-w-md mx-auto">
              Em breve novos produtos e rituais serão disponibilizados pela administração. Você também pode explorar as categorias ou conversar com a Bella.
            </p>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl py-14 px-6 text-center space-y-3">
            <p className="text-sm text-zinc-200 font-medium">
              Nenhum item encontrado com os filtros selecionados
            </p>
            <p className="text-xs text-zinc-400">
              Explore outras categorias ou limpe o filtro atual para visualizar todo o catálogo disponível.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory('Todos');
                setSegmentFilter('todos');
              }}
              className="px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-[#e5c484] text-xs font-medium cursor-pointer"
            >
              Explorar todas as categorias
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
            {filteredItems.map((item) => {
              const inBagQty =
                bagItems.find((entry) => entry.item.id === item.id)?.quantity ?? 0;
              const badgeLabel = item.badgeType || item.highlight;

              return (
                <article
                  key={item.id}
                  className="bg-zinc-900/65 border border-zinc-800/85 hover:border-[#e5c484]/45 rounded-2xl overflow-hidden flex flex-col justify-between transition-colors"
                >
                  <div>
                    <div className="aspect-[4/3] w-full overflow-hidden bg-zinc-950 relative">
                      <ImageWithFallback
                        src={item.image}
                        alt={item.title}
                        adjustment={item.imageAdjustment}
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                      <div className="absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between gap-1 text-[10px]">
                        <span className="text-[#dfd0c3] font-medium truncate">
                          {item.kind}
                        </span>
                        {badgeLabel && (
                          <span className="px-1.5 py-0.5 rounded bg-black/75 border border-[#e5c484]/35 text-[#e5c484] font-semibold inline-flex items-center gap-0.5 shrink-0">
                            <Sparkles className="w-2.5 h-2.5" />
                            <span>{badgeLabel}</span>
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="p-3 sm:p-3.5 space-y-1.5">
                      <p className="text-[10px] uppercase tracking-wider text-[#b8a394] truncate">
                        {item.brand ?? 'Salão da Lili'}
                      </p>
                      <h3 className="font-serif text-sm sm:text-base text-white leading-snug line-clamp-2 min-h-[2.4rem]">
                        {item.title}
                      </h3>
                      {item.description && (
                        <p className="text-[11px] text-zinc-400 leading-snug line-clamp-2 min-h-[1.9rem]">
                          {item.description}
                        </p>
                      )}
                      {(item.price > 0 || item.durationOrVolume) && (
                        <div className="pt-1 flex items-center justify-between gap-1">
                          {item.price > 0 ? (
                            <span className="font-mono text-xs sm:text-sm font-bold text-[#e5c484] tabular-nums">
                              R$ {item.price.toLocaleString('pt-BR')}
                            </span>
                          ) : (
                            <span className="text-[11px] text-[#b8a394]">
                              Sob consulta
                            </span>
                          )}
                          {item.durationOrVolume && (
                            <span className="text-[10px] text-zinc-500 truncate">
                              {item.durationOrVolume}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="px-3 pb-3 pt-2 border-t border-zinc-800/70 space-y-1.5">
                    <button
                      type="button"
                      onClick={() => setDetailItem(item)}
                      className="w-full min-h-[36px] inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-xl bg-[#e5c484] hover:brightness-110 text-black text-[11px] sm:text-xs font-semibold transition-all cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Ver detalhes</span>
                    </button>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleAddToBag(item)}
                        className="flex-1 min-h-[34px] inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-[#e5c484]/35 text-[#e5c484] text-[10px] sm:text-[11px] font-medium transition-colors cursor-pointer"
                      >
                        <ShoppingBag className="w-3 h-3 shrink-0" />
                        <span className="truncate">
                          {inBagQty > 0 ? `Na sacola (${inBagQty})` : 'Adicionar'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onAskBellaAboutItem(item)}
                        aria-label={`Consultar Bella sobre ${item.title}`}
                        title="Consultar Bella · Salão da Lili"
                        className="min-h-[34px] w-9 shrink-0 inline-flex items-center justify-center rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-[#e5c484]/25 text-[#e5c484] hover:border-[#e5c484]/60 transition-colors cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );

  return (
    <div className="space-y-6">
      {/* ADMIN MODE ORGANIZED WORKSPACE TABS */}
      {mode === 'admin' && (
        <div className="flex flex-wrap items-center justify-between gap-3 bg-zinc-900/75 border border-zinc-800/85 rounded-2xl p-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'produtos', label: 'Produtos & Destaques', icon: Package },
              { id: 'banners', label: 'Banner Principal', icon: Layout },
              { id: 'faixa', label: 'Faixa Comercial', icon: Tag },
              { id: 'preview', label: 'Prévia da Vitrine', icon: Eye },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = adminTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setAdminTab(tab.id as AdminVitrineTab)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#e5c484] text-black font-semibold'
                      : 'text-zinc-300 hover:text-white hover:bg-zinc-800/70'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {mode === 'admin' && adminTab !== 'preview' ? (
        <AdminVitrineManager
          activeSubTab={adminTab}
          items={items}
          adminVisual={adminVisual ?? INITIAL_ADMIN_VISUAL_SETTINGS}
          onCreateItem={
            onCreateItem ??
            (async () => ({
              ok: false,
              message: 'Ação de criação indisponível.',
            }))
          }
          onUpdateItem={async (id, patch) => {
            if (!onUpdateItem) {
              return { ok: false, message: 'Ação de atualização indisponível.' };
            }
            const res = await onUpdateItem(id, patch);
            return res ?? { ok: true };
          }}
          onDeleteItem={
            onDeleteItem ??
            (async () => ({
              ok: false,
              message: 'Ação de exclusão indisponível.',
            }))
          }
          onUpdateVisualSettings={onUpdateVisualSettings ?? (() => undefined)}
        />
      ) : (
        renderStorefrontExperience()
      )}

      {/* PRODUCT DETAILS MODAL */}
      {detailItem && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setDetailItem(null);
          }}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-zinc-900 border border-[#e5c484]/30 rounded-3xl w-full max-w-2xl overflow-hidden shadow-2xl relative max-h-[90dvh] flex flex-col">
            <button
              type="button"
              onClick={() => setDetailItem(null)}
              aria-label="Fechar detalhes do produto"
              className="absolute top-4 right-4 z-20 p-2 rounded-xl bg-black/75 border border-zinc-700 text-zinc-300 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="overflow-y-auto grid grid-cols-1 md:grid-cols-12">
              <div className="md:col-span-5 aspect-[4/3] md:aspect-auto md:min-h-[320px] bg-black relative">
                <ImageWithFallback
                  src={detailItem.image}
                  alt={detailItem.title}
                  adjustment={detailItem.imageAdjustment}
                  className="w-full h-full object-cover"
                />
                {(detailItem.badgeType || detailItem.highlight) && (
                  <span className="absolute top-3 left-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-black/80 border border-[#e5c484]/40 text-[10px] font-semibold text-[#e5c484]">
                    <Star className="w-3 h-3" />
                    <span>{detailItem.badgeType || detailItem.highlight}</span>
                  </span>
                )}
              </div>

              <div className="md:col-span-7 p-5 sm:p-6 flex flex-col justify-between gap-5">
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2 text-[10px] uppercase tracking-wider text-[#b8a394]">
                    <span className="text-[#e5c484] font-semibold">
                      {detailItem.brand || 'Salão da Lili'}
                    </span>
                    <span>·</span>
                    <span>{detailItem.category}</span>
                    {detailItem.durationOrVolume && (
                      <>
                        <span>·</span>
                        <span>{detailItem.durationOrVolume}</span>
                      </>
                    )}
                  </div>

                  <h3 className="font-serif text-xl sm:text-2xl text-white leading-snug">
                    {detailItem.title}
                  </h3>

                  {detailItem.description && (
                    <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
                      {detailItem.description}
                    </p>
                  )}

                  {detailItem.price > 0 && (
                    <div className="pt-2 border-t border-zinc-800/80 flex items-baseline justify-between gap-2">
                      <span className="text-xs text-zinc-400">Valor cadastrado</span>
                      <span className="font-mono text-xl font-bold text-[#e5c484] tabular-nums">
                        R$ {detailItem.price.toLocaleString('pt-BR')}
                      </span>
                    </div>
                  )}
                </div>

                <div className="space-y-2.5 pt-2 border-t border-zinc-800/80">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleBuyItem(detailItem)}
                      className="flex-1 min-h-[42px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#e5c484] via-amber-400 to-[#c9a461] hover:brightness-110 text-black text-xs font-semibold cursor-pointer"
                    >
                      Comprar / Selecionar
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAddToBag(detailItem)}
                      className="min-h-[42px] px-3.5 py-2.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-[#e5c484]/35 text-[#e5c484] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <ShoppingBag className="w-3.5 h-3.5" />
                      <span>Sacola</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      const chosen = detailItem;
                      setDetailItem(null);
                      onAskBellaAboutItem(chosen);
                    }}
                    className="w-full min-h-[38px] px-3 py-2 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-xs text-[#dfd0c3] hover:text-[#e5c484] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#e5c484]" />
                    <span>Consultar Bella sobre este item</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
