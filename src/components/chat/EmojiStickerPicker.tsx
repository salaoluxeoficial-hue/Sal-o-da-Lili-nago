import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  Clapperboard,
  Clock,
  Coffee,
  Flag,
  Flower2,
  Gem,
  Hand,
  Heart,
  Plane,
  Scissors,
  Search,
  Smile,
  Sparkles,
  Star,
  Sticker,
  Trophy,
  X,
} from 'lucide-react';
import {
  EMOJI_CATALOG,
  EMOJI_CATEGORIES,
  EmojiCategoryId,
  EmojiEntry,
  GIF_FUTURE_CATEGORIES,
  SKIN_TONE_OPTIONS,
  STICKER_CATEGORIES,
  StickerCategoryId,
  StickerItem,
  applySkinTone,
} from '../../data/emojiCatalog';

type PickerMainTab = 'emojis' | 'figurinhas' | 'gifs';

const RECENT_STORAGE_KEY = 'salao_lili_emoji_recents';
const FAVORITES_STORAGE_KEY = 'salao_lili_emoji_favorites';
const SKIN_TONE_STORAGE_KEY = 'salao_lili_emoji_skin_tone';
const MAX_RECENT_EMOJIS = 24;

function normalizeSearch(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function readStoredStringArray(key: string): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((item): item is string => typeof item === 'string' && item.length > 0);
    }
  } catch {
    // Ignore storage read errors
  }
  return [];
}

function writeStoredStringArray(key: string, values: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(values));
  } catch {
    // Ignore storage write errors
  }
}

function getCategoryIcon(id: EmojiCategoryId): React.ReactNode {
  const iconClass = 'w-3.5 h-3.5';
  switch (id) {
    case 'recentes':
      return <Clock className={iconClass} />;
    case 'favoritos':
      return <Star className={iconClass} />;
    case 'carinhas':
      return <Smile className={iconClass} />;
    case 'pessoas':
      return <Hand className={iconClass} />;
    case 'coracoes':
      return <Heart className={iconClass} />;
    case 'beleza':
      return <Sparkles className={iconClass} />;
    case 'cabelos':
      return <Scissors className={iconClass} />;
    case 'natureza':
      return <Flower2 className={iconClass} />;
    case 'comidas':
      return <Coffee className={iconClass} />;
    case 'viagens':
      return <Plane className={iconClass} />;
    case 'atividades':
      return <Trophy className={iconClass} />;
    case 'objetos':
      return <Gem className={iconClass} />;
    case 'simbolos':
      return <Flag className={iconClass} />;
  }
}

export interface EmojiStickerPickerProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectEmoji: (emoji: string) => void;
  stickers?: StickerItem[];
  onSelectSticker?: (sticker: StickerItem) => void;
  isAdmin?: boolean;
  onOpenAdminStickersInfo?: () => void;
}

export const EmojiStickerPicker: React.FC<EmojiStickerPickerProps> = ({
  isOpen,
  onClose,
  onSelectEmoji,
  stickers = [],
  onSelectSticker,
  isAdmin = false,
  onOpenAdminStickersInfo,
}) => {
  const [activeTab, setActiveTab] = useState<PickerMainTab>('emojis');
  const [activeCategory, setActiveCategory] = useState<EmojiCategoryId>('carinhas');
  const [searchQuery, setSearchQuery] = useState('');
  const [favoriteMode, setFavoriteMode] = useState(false);

  const [recentBaseChars, setRecentBaseChars] = useState<string[]>(() =>
    readStoredStringArray(RECENT_STORAGE_KEY)
  );
  const [favoriteBaseChars, setFavoriteBaseChars] = useState<string[]>(() =>
    readStoredStringArray(FAVORITES_STORAGE_KEY)
  );
  const [skinToneModifier, setSkinToneModifier] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    try {
      return window.localStorage.getItem(SKIN_TONE_STORAGE_KEY) ?? '';
    } catch {
      return '';
    }
  });

  const [activeStickerCategory, setActiveStickerCategory] =
    useState<StickerCategoryId>('beleza');
  const [gifExpanded, setGifExpanded] = useState(true);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const emojiByBaseChar = useMemo(() => {
    const map = new Map<string, EmojiEntry>();
    for (const entry of EMOJI_CATALOG) {
      map.set(entry.char, entry);
    }
    return map;
  }, []);

  const favoriteSet = useMemo(() => new Set(favoriteBaseChars), [favoriteBaseChars]);

  const normalizedQuery = normalizeSearch(searchQuery);

  const visibleEmojis = useMemo(() => {
    if (normalizedQuery.length > 0) {
      return EMOJI_CATALOG.filter((entry) => {
        const haystack = normalizeSearch(`${entry.name} ${entry.keywords}`);
        return haystack.includes(normalizedQuery);
      });
    }

    if (activeCategory === 'recentes') {
      return recentBaseChars
        .map((char) => emojiByBaseChar.get(char))
        .filter((entry): entry is EmojiEntry => Boolean(entry));
    }

    if (activeCategory === 'favoritos') {
      return favoriteBaseChars
        .map((char) => emojiByBaseChar.get(char))
        .filter((entry): entry is EmojiEntry => Boolean(entry));
    }

    return EMOJI_CATALOG.filter((entry) => entry.category === activeCategory);
  }, [normalizedQuery, activeCategory, recentBaseChars, favoriteBaseChars, emojiByBaseChar]);

  const activeCategoryMeta = useMemo(
    () => EMOJI_CATEGORIES.find((c) => c.id === activeCategory) ?? EMOJI_CATEGORIES[2],
    [activeCategory]
  );

  const filteredStickers = useMemo(
    () => stickers.filter((item) => item.active && item.category === activeStickerCategory),
    [stickers, activeStickerCategory]
  );

  const activeStickerCategoryMeta = useMemo(
    () =>
      STICKER_CATEGORIES.find((cat) => cat.id === activeStickerCategory) ??
      STICKER_CATEGORIES[0],
    [activeStickerCategory]
  );

  const handleSelectSkinTone = (modifier: string) => {
    setSkinToneModifier(modifier);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(SKIN_TONE_STORAGE_KEY, modifier);
      } catch {
        // Ignore storage write errors
      }
    }
  };

  const toggleFavorite = (baseChar: string) => {
    setFavoriteBaseChars((prev) => {
      const next = prev.includes(baseChar)
        ? prev.filter((item) => item !== baseChar)
        : [baseChar, ...prev];
      writeStoredStringArray(FAVORITES_STORAGE_KEY, next);
      return next;
    });
  };

  const handleEmojiClick = (entry: EmojiEntry) => {
    if (favoriteMode) {
      toggleFavorite(entry.char);
      return;
    }

    const outputChar = entry.supportsSkinTone
      ? applySkinTone(entry.char, skinToneModifier)
      : entry.char;

    onSelectEmoji(outputChar);

    setRecentBaseChars((prev) => {
      const next = [entry.char, ...prev.filter((item) => item !== entry.char)].slice(
        0,
        MAX_RECENT_EMOJIS
      );
      writeStoredStringArray(RECENT_STORAGE_KEY, next);
      return next;
    });
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-label="Seletor de emojis, figurinhas e GIFs"
      className="w-full sm:w-[376px] max-w-full bg-zinc-950/98 backdrop-blur-xl border border-[#e5c484]/35 rounded-2xl shadow-2xl shadow-black/90 overflow-hidden flex flex-col max-h-[min(350px,58dvh)] transition-all duration-150"
    >
      {/* TOP TAB BAR: EMOJIS / FIGURINHAS / GIFS + CLOSE */}
      <div className="px-2.5 pt-2 pb-1.5 border-b border-zinc-800/80 flex items-center justify-between gap-2 bg-black/50 shrink-0">
        <div role="tablist" aria-label="Tipo de expressão" className="flex items-center gap-1">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'emojis'}
            onClick={() => setActiveTab('emojis')}
            className={`px-2.5 py-1.5 rounded-xl text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'emojis'
                ? 'bg-[#e5c484]/18 text-[#e5c484] border border-[#e5c484]/45'
                : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900 border border-transparent'
            }`}
          >
            <Smile className="w-3.5 h-3.5 shrink-0" />
            <span>Emojis</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'figurinhas'}
            onClick={() => setActiveTab('figurinhas')}
            className={`px-2.5 py-1.5 rounded-xl text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'figurinhas'
                ? 'bg-[#e5c484]/18 text-[#e5c484] border border-[#e5c484]/45'
                : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900 border border-transparent'
            }`}
          >
            <Sticker className="w-3.5 h-3.5 shrink-0" />
            <span>Figurinhas</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'gifs'}
            onClick={() => setActiveTab('gifs')}
            className={`px-2.5 py-1.5 rounded-xl text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'gifs'
                ? 'bg-[#e5c484]/18 text-[#e5c484] border border-[#e5c484]/45'
                : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900 border border-transparent'
            }`}
          >
            <Clapperboard className="w-3.5 h-3.5 shrink-0" />
            <span>GIFs</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar painel de emojis"
          className="w-7 h-7 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-900 flex items-center justify-center transition-colors cursor-pointer shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* TAB 1: EMOJIS */}
      {activeTab === 'emojis' && (
        <div className="flex-1 min-h-0 flex flex-col">
          {/* SEARCH + SKIN TONE + FAVORITE MODE */}
          <div className="px-2.5 pt-2 pb-1.5 space-y-1.5 border-b border-zinc-800/70 shrink-0">
            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Pesquisar emoji (ex: cabelo, coração, unha)..."
                aria-label="Pesquisar emojis"
                className="w-full h-8 pl-8 pr-7 bg-zinc-900/90 border border-zinc-800 rounded-xl text-[11px] text-zinc-100 placeholder-zinc-500 focus:border-[#e5c484] outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Limpar pesquisa"
                  className="absolute right-2 text-zinc-400 hover:text-white cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1" role="group" aria-label="Tom de pele">
                <span className="text-[10px] text-[#b8a394] mr-0.5 hidden sm:inline">Tom:</span>
                {SKIN_TONE_OPTIONS.map((tone) => {
                  const selected = skinToneModifier === tone.modifier;
                  return (
                    <button
                      key={tone.id}
                      type="button"
                      onClick={() => handleSelectSkinTone(tone.modifier)}
                      aria-label={tone.label}
                      title={tone.label}
                      aria-pressed={selected}
                      className={`w-4 h-4 rounded-full transition-transform cursor-pointer border ${
                        selected
                          ? 'border-[#e5c484] scale-110 ring-1 ring-[#e5c484]/70'
                          : 'border-zinc-700 hover:scale-105'
                      }`}
                      style={{ backgroundColor: tone.swatchColor }}
                    />
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setFavoriteMode((prev) => !prev)}
                aria-pressed={favoriteMode}
                title="Ativar para adicionar ou remover favoritos ao tocar"
                className={`px-2 py-1 rounded-lg text-[10px] font-medium inline-flex items-center gap-1 border transition-colors cursor-pointer whitespace-nowrap ${
                  favoriteMode
                    ? 'bg-[#e5c484]/20 border-[#e5c484]/55 text-[#e5c484]'
                    : 'bg-zinc-900/80 border-zinc-800 text-zinc-300 hover:border-zinc-700 hover:text-[#e5c484]'
                }`}
              >
                <Star className={`w-3 h-3 ${favoriteMode ? 'fill-current' : ''}`} />
                <span>{favoriteMode ? 'Salvando favoritos' : 'Favoritar'}</span>
              </button>
            </div>
          </div>

          {/* CATEGORY ICON STRIP */}
          {!normalizedQuery && (
            <div
              role="tablist"
              aria-label="Categorias de emojis"
              className="px-2 py-1.5 border-b border-zinc-800/70 flex items-center gap-1 overflow-x-auto bg-zinc-950 shrink-0"
            >
              {EMOJI_CATEGORIES.map((cat) => {
                const active = activeCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    aria-label={cat.label}
                    title={cat.label}
                    onClick={() => setActiveCategory(cat.id)}
                    className={`w-7 h-7 rounded-lg inline-flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#e5c484] text-black shadow-sm'
                        : 'text-zinc-400 hover:text-[#e5c484] hover:bg-zinc-900'
                    }`}
                  >
                    {getCategoryIcon(cat.id)}
                  </button>
                );
              })}
            </div>
          )}

          {/* CATEGORY LABEL + EMOJI GRID */}
          <div className="flex-1 min-h-0 overflow-y-auto px-2.5 py-2 space-y-2">
            <div className="flex items-center justify-between text-[10px] text-[#b8a394]">
              <span className="font-medium text-[#dfd0c3]">
                {normalizedQuery
                  ? `Resultados para "${searchQuery.trim()}" (${visibleEmojis.length})`
                  : activeCategoryMeta.label}
              </span>
              {favoriteMode && (
                <span className="text-[#e5c484]">Toque no emoji para favoritar</span>
              )}
            </div>

            {visibleEmojis.length === 0 ? (
              <div className="py-6 px-3 text-center space-y-1.5">
                <p className="text-xs text-zinc-300 font-medium">
                  {normalizedQuery
                    ? 'Nenhum emoji encontrado para essa busca.'
                    : activeCategory === 'recentes'
                    ? 'Nenhum emoji usado recentemente.'
                    : 'Nenhum emoji favorito salvo.'}
                </p>
                <p className="text-[11px] text-zinc-500">
                  {normalizedQuery
                    ? 'Tente termos como sorriso, coração, cabelo, unhas ou brilho.'
                    : activeCategory === 'recentes'
                    ? 'Selecione qualquer emoji nas categorias para vê-lo aqui.'
                    : 'Clique em "Favoritar" acima ou use o botão direito em um emoji para salvar.'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-7 sm:grid-cols-8 gap-1">
                {visibleEmojis.map((entry) => {
                  const displayedChar = entry.supportsSkinTone
                    ? applySkinTone(entry.char, skinToneModifier)
                    : entry.char;
                  const isFav = favoriteSet.has(entry.char);

                  return (
                    <button
                      key={entry.char}
                      type="button"
                      onClick={() => handleEmojiClick(entry)}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        toggleFavorite(entry.char);
                      }}
                      aria-label={`${entry.name}${isFav ? ' (favorito)' : ''}`}
                      title={`${entry.name}${isFav ? ' · Favorito' : ''}`}
                      className={`relative h-9 sm:h-9 rounded-xl flex items-center justify-center text-xl transition-transform hover:scale-110 active:scale-95 cursor-pointer select-none ${
                        favoriteMode && isFav
                          ? 'bg-[#e5c484]/20 border border-[#e5c484]/50'
                          : 'hover:bg-zinc-900 border border-transparent'
                      }`}
                    >
                      <span>{displayedChar}</span>
                      {isFav && (
                        <span
                          aria-hidden="true"
                          className="absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full bg-[#e5c484]"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: FIGURINHAS PERSONALIZADAS */}
      {activeTab === 'figurinhas' && (
        <div className="flex-1 min-h-0 flex flex-col">
          <div className="px-2.5 py-2 border-b border-zinc-800/70 flex items-center gap-1.5 overflow-x-auto shrink-0">
            {STICKER_CATEGORIES.map((cat) => {
              const selected = cat.id === activeStickerCategory;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveStickerCategory(cat.id)}
                  className={`px-2.5 py-1.5 rounded-xl text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer shrink-0 border ${
                    selected
                      ? 'bg-[#e5c484]/18 border-[#e5c484]/50 text-[#e5c484]'
                      : 'bg-zinc-900/70 border-zinc-800 text-zinc-300 hover:text-white'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-3">
            {filteredStickers.length > 0 ? (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                {filteredStickers.map((sticker) => (
                  <button
                    key={sticker.id}
                    type="button"
                    onClick={() => onSelectSticker?.(sticker)}
                    className="p-2 rounded-xl bg-zinc-900/80 hover:bg-zinc-900 border border-[#e5c484]/25 hover:border-[#e5c484]/60 flex flex-col items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <img
                      src={sticker.imageUrl}
                      alt={sticker.title}
                      className="w-16 h-16 object-contain rounded-lg"
                      referrerPolicy="no-referrer"
                    />
                    <span className="text-[10px] text-zinc-300 truncate w-full text-center">
                      {sticker.title}
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="rounded-2xl border border-[#e5c484]/25 bg-zinc-900/50 p-4 text-center space-y-2">
                <div className="w-9 h-9 rounded-xl bg-[#e5c484]/12 border border-[#e5c484]/30 text-[#e5c484] flex items-center justify-center mx-auto">
                  <Sticker className="w-4 h-4" />
                </div>
                <div className="space-y-1">
                  <h4 className="text-xs font-semibold text-white">
                    {activeStickerCategoryMeta.label}
                  </h4>
                  <p className="text-[11px] text-zinc-400 leading-relaxed">
                    {activeStickerCategoryMeta.description}
                  </p>
                </div>
                <p className="text-[11px] text-[#b8a394] pt-1">
                  Nenhuma figurinha cadastrada nesta coleção no momento.
                </p>
                {isAdmin && (
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => onOpenAdminStickersInfo?.()}
                      className="px-3 py-1.5 rounded-xl bg-zinc-950 border border-[#e5c484]/35 text-[11px] font-medium text-[#e5c484] hover:bg-zinc-900 transition-colors cursor-pointer"
                    >
                      Coleção preparada para cadastro administrativo
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: GIFS (ÁREA EXPANSÍVEL PREPARADA PARA INTEGRAÇÃO FUTURA) */}
      {activeTab === 'gifs' && (
        <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2.5">
          <div className="rounded-2xl border border-[#e5c484]/25 bg-zinc-900/55 overflow-hidden">
            <button
              type="button"
              onClick={() => setGifExpanded((prev) => !prev)}
              aria-expanded={gifExpanded}
              className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-zinc-900/80 transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2 text-xs font-semibold text-white">
                <Clapperboard className="w-4 h-4 text-[#e5c484] shrink-0" />
                <span>Área de GIFs Animados</span>
              </span>
              <ChevronDown
                className={`w-4 h-4 text-[#b8a394] transition-transform ${
                  gifExpanded ? 'rotate-180' : ''
                }`}
              />
            </button>

            {gifExpanded && (
              <div className="px-3.5 pb-3.5 pt-1 space-y-2.5 border-t border-zinc-800/70">
                <p className="text-[11px] text-zinc-300 leading-relaxed">
                  Espaço preparado para futura integração de GIFs no Chat Bella, sem serviços
                  externos ou custos ativos nesta etapa.
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {GIF_FUTURE_CATEGORIES.map((item) => (
                    <div
                      key={item.id}
                      className="p-2.5 rounded-xl bg-zinc-950/80 border border-zinc-800 space-y-0.5"
                    >
                      <p className="text-[11px] font-medium text-[#e5c484]">{item.label}</p>
                      <p className="text-[10px] text-zinc-400">{item.hint}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
