import React, { useEffect, useMemo, useState } from 'react';
import {
  Eye,
  EyeOff,
  Pencil,
  Trash2,
  X,
  AlertCircle,
  AlertTriangle,
  Plus,
  Check,
} from 'lucide-react';
import {
  GalleryCategory,
  GalleryMediaItem,
  GalleryMediaType,
  ImageAdjustment,
} from '../../types/salon';
import { ImageWithFallback } from '../ImageWithFallback';
import { MediaUploadControl } from '../media/MediaUploadControl';
import { formatISODateBR, getTodayISODate } from '../../utils/bookingUtils';
import { isSupabaseConfigured } from '../../utils/supabaseClient';

const CATEGORIES: Array<'Todas' | GalleryCategory> = [
  'Todas',
  'Cabelo & Cor',
  'Estética',
  'Unhas',
  'Ambiente & Rituais',
];

/* ============================================================================
 * 1. PUBLIC GALLERY VIEW (Read-only, strictly published === true)
 * ============================================================================ */
interface PublicGalleryViewProps {
  items: GalleryMediaItem[];
}

export const PublicGalleryView: React.FC<PublicGalleryViewProps> = ({ items }) => {
  const [selectedCategory, setSelectedCategory] = useState<'Todas' | GalleryCategory>('Todas');
  const [mediaFilter, setMediaFilter] = useState<'todos' | GalleryMediaType>('todos');
  const [lightboxItem, setLightboxItem] = useState<GalleryMediaItem | null>(null);

  useEffect(() => {
    if (!lightboxItem) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxItem(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxItem]);

  // Mandatory rule: public area only displays published items
  const publishedItems = useMemo(() => {
    return items.filter((item) => {
      if (!item.published) return false;
      const catOk = selectedCategory === 'Todas' || item.category === selectedCategory;
      const typeOk = mediaFilter === 'todos' || item.mediaType === mediaFilter;
      return catOk && typeOk;
    });
  }, [items, selectedCategory, mediaFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h2 className="font-serif text-2xl sm:text-3xl text-white">Galeria de Fotos & Vídeos</h2>
          <p className="text-xs text-zinc-400 mt-1">
            Inspirações, produções e momentos publicados pela curadoria do Salão da Lili.
          </p>
        </div>
        <span className="text-[11px] text-[#b8a394] tabular-nums">
          {publishedItems.length} {publishedItems.length === 1 ? 'conteúdo publicado' : 'conteúdos publicados'}
        </span>
      </div>

      {/* Filters */}
      <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1 bg-zinc-950 p-1 rounded-xl border border-zinc-800 overflow-x-auto">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                selectedCategory === cat
                  ? 'bg-[#e5c484] text-black font-semibold'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 bg-zinc-950 p-1 rounded-xl border border-zinc-800 self-start lg:self-auto">
          {(
            [
              { id: 'todos', label: 'Todos' },
              { id: 'image', label: 'Fotos' },
              { id: 'video', label: 'Vídeos' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMediaFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                mediaFilter === tab.id
                  ? 'bg-[#e5c484] text-black font-semibold'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {publishedItems.length === 0 ? (
        <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl py-14 px-6 text-center">
          <p className="text-sm text-zinc-300 font-medium">Nenhum conteúdo publicado nesta categoria</p>
          <p className="text-xs text-zinc-500 mt-1">
            Selecione outra categoria ou filtro de mídia para explorar a galeria do salão.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {publishedItems.map((item) => (
            <article
              key={item.id}
              onClick={() => setLightboxItem(item)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setLightboxItem(item);
                }
              }}
              className="bg-zinc-900/60 border border-zinc-800/80 hover:border-[#e5c484]/45 rounded-2xl overflow-hidden cursor-pointer transition-colors group"
            >
              <div className="aspect-[4/3] w-full bg-zinc-950 relative overflow-hidden">
                {item.mediaType === 'video' ? (
                  <video
                    src={item.src}
                    controls
                    onClick={(e) => e.stopPropagation()}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <ImageWithFallback
                    src={item.src}
                    alt={item.title}
                    adjustment={item.imageAdjustment}
                    className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                  />
                )}
              </div>

              <div className="p-5 space-y-1.5">
                <div className="flex items-center gap-2 text-[11px] text-[#b8a394]">
                  <span>{item.category}</span>
                  <span aria-hidden="true">·</span>
                  <span>{item.mediaType === 'video' ? 'Vídeo' : 'Fotografia'}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{item.createdAt}</span>
                </div>
                <h3 className="font-serif text-lg text-white">{item.title}</h3>
                <p className="text-xs text-zinc-400 leading-relaxed line-clamp-2">{item.description}</p>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Lightbox Modal */}
      {lightboxItem && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setLightboxItem(null);
          }}
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl w-full max-w-2xl overflow-hidden shadow-2xl relative">
            <button
              type="button"
              onClick={() => setLightboxItem(null)}
              aria-label="Fechar visualização"
              className="absolute top-4 right-4 z-10 p-2 rounded-xl bg-black/70 text-zinc-200 hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="bg-black max-h-[60vh] overflow-hidden flex items-center justify-center">
              {lightboxItem.mediaType === 'video' ? (
                <video src={lightboxItem.src} controls className="w-full max-h-[60vh]" />
              ) : (
                <ImageWithFallback
                  src={lightboxItem.src}
                  alt={lightboxItem.title}
                  adjustment={lightboxItem.imageAdjustment}
                  className="w-full max-h-[60vh] object-contain"
                />
              )}
            </div>

            <div className="p-6 space-y-2">
              <p className="text-xs text-[#e5c484]">
                {lightboxItem.category} · {lightboxItem.createdAt}
              </p>
              <h3 className="font-serif text-xl text-white">{lightboxItem.title}</h3>
              <p className="text-xs text-zinc-300 leading-relaxed">{lightboxItem.description}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * 2. ADMIN GALLERY VIEW (Upload, Edit, Publish/Unpublish, Remove)
 * ============================================================================ */
interface AdminGalleryViewProps {
  items: GalleryMediaItem[];
  onAddItem: (item: GalleryMediaItem) => void;
  onUpdateItem: (item: GalleryMediaItem) => void;
  onTogglePublish: (itemId: string) => void;
  onDeleteItem: (itemId: string) => void;
}

export const AdminGalleryView: React.FC<AdminGalleryViewProps> = ({
  items,
  onAddItem,
  onUpdateItem,
  onTogglePublish,
  onDeleteItem,
}) => {
  const [filterStatus, setFilterStatus] = useState<'todos' | 'publicados' | 'ocultos'>('todos');
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<GalleryMediaItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<GalleryMediaItem | null>(null);

  // Form states
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<GalleryCategory>('Cabelo & Cor');
  const [mediaType, setMediaType] = useState<GalleryMediaType>('image');
  const [previewSrc, setPreviewSrc] = useState('');
  const [imageAdjustment, setImageAdjustment] = useState<ImageAdjustment>({
    position: 'center',
    fit: 'cover',
  });
  const [published, setPublished] = useState(true);
  const [uploadError, setUploadError] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (deleteTarget) setDeleteTarget(null);
        else if (isFormModalOpen) setIsFormModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [deleteTarget, isFormModalOpen]);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (filterStatus === 'publicados') return item.published;
      if (filterStatus === 'ocultos') return !item.published;
      return true;
    });
  }, [items, filterStatus]);

  const publishedCount = items.filter((i) => i.published).length;
  const hiddenCount = items.length - publishedCount;

  const openCreateModal = () => {
    setEditingItem(null);
    setTitle('');
    setDescription('');
    setCategory('Cabelo & Cor');
    setMediaType('image');
    setPreviewSrc('');
    setImageAdjustment({ position: 'center', fit: 'cover' });
    setPublished(true);
    setUploadError(null);
    setIsFormModalOpen(true);
  };

  const openEditModal = (item: GalleryMediaItem) => {
    setEditingItem(item);
    setTitle(item.title);
    setDescription(item.description);
    setCategory(item.category);
    setMediaType(item.mediaType);
    setPreviewSrc(item.src);
    setImageAdjustment(item.imageAdjustment ?? { position: 'center', fit: 'cover' });
    setPublished(item.published);
    setUploadError(null);
    setIsFormModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setUploadError('Informe um título para a mídia.');
      return;
    }
    if (!previewSrc) {
      setUploadError('Selecione uma foto ou vídeo do dispositivo antes de salvar.');
      return;
    }

    const today = formatISODateBR(getTodayISODate());

    if (editingItem) {
      onUpdateItem({
        ...editingItem,
        title: title.trim(),
        description: description.trim() || 'Registro atualizado pela administração.',
        category,
        mediaType,
        src: previewSrc,
        imageAdjustment,
        published,
        updatedAt: today,
      });
    } else {
      onAddItem({
        id: `gal-${Date.now()}`,
        title: title.trim(),
        description: description.trim() || 'Conteúdo adicionado pela administração.',
        category,
        mediaType,
        src: previewSrc,
        imageAdjustment,
        published,
        createdAt: today,
        updatedAt: today,
        storageTarget: isSupabaseConfigured ? 'supabase-storage' : 'local-demo',
      });
    }

    setIsFormModalOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Admin Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-5">
          <span className="text-xs text-zinc-400">Total na Galeria ADM</span>
          <p className="font-serif text-2xl font-semibold text-white mt-2 tabular-nums">{items.length}</p>
        </div>
        <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-5">
          <span className="text-xs text-zinc-400">Publicados na Área Pública</span>
          <p className="font-serif text-2xl font-semibold text-emerald-400 mt-2 tabular-nums">{publishedCount}</p>
        </div>
        <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-5">
          <span className="text-xs text-zinc-400">Ocultos / Rascunho</span>
          <p className="font-serif text-2xl font-semibold text-[#e5c484] mt-2 tabular-nums">{hiddenCount}</p>
        </div>
      </div>

      {/* Notice & Toolbar */}
      <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-medium text-[#dfd0c3]">
            Controle exclusivo administrativo · Somente itens publicados aparecem na Galeria Pública
          </p>
          <p className="text-[11px] text-zinc-500">
            Envie fotografias ou vídeos em alta qualidade e gerencie a visibilidade para os clientes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 bg-zinc-950 p-1 rounded-xl border border-zinc-800">
            {(
              [
                { id: 'todos', label: 'Todos' },
                { id: 'publicados', label: 'Publicados' },
                { id: 'ocultos', label: 'Ocultos' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterStatus(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  filterStatus === tab.id
                    ? 'bg-[#e5c484] text-black font-semibold'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 bg-gradient-to-r from-[#e5c484] via-amber-400 to-[#c9a461] hover:brightness-110 text-black font-semibold text-xs px-4 py-2.5 rounded-xl transition-all cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Adicionar Foto / Vídeo</span>
          </button>
        </div>
      </div>

      {/* Gallery Management Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
        {filteredItems.map((item) => (
          <div
            key={item.id}
            className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl overflow-hidden flex flex-col justify-between"
          >
            <div>
              <div className="aspect-[4/3] bg-zinc-950 relative overflow-hidden">
                {item.mediaType === 'video' ? (
                  <video src={item.src} controls className="w-full h-full object-cover" />
                ) : (
                  <ImageWithFallback
                    src={item.src}
                    alt={item.title}
                    adjustment={item.imageAdjustment}
                    className="w-full h-full object-cover"
                  />
                )}
              </div>

              <div className="p-5 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-[#b8a394]">
                    {item.category} · {item.mediaType === 'video' ? 'Vídeo' : 'Foto'}
                  </span>
                  <span
                    className={`font-semibold ${
                      item.published ? 'text-emerald-400' : 'text-amber-300'
                    }`}
                  >
                    {item.published ? 'Publicado' : 'Oculto (Rascunho)'}
                  </span>
                </div>
                <h3 className="font-serif text-lg text-white">{item.title}</h3>
                <p className="text-xs text-zinc-400 leading-relaxed">{item.description}</p>
              </div>
            </div>

            <div className="px-5 pb-5 pt-3 border-t border-zinc-800/70 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => onTogglePublish(item.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                  item.published
                    ? 'bg-amber-500/15 border-amber-500/30 text-amber-300 hover:bg-amber-500/25'
                    : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/25'
                }`}
              >
                {item.published ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>{item.published ? 'Ocultar' : 'Publicar'}</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => openEditModal(item)}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-xs text-zinc-200 cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5 text-[#e5c484]" />
                  <span>Editar</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(item)}
                  aria-label={`Remover ${item.title}`}
                  className="p-2 rounded-xl bg-zinc-950 hover:bg-rose-500/15 border border-zinc-800 hover:border-rose-500/35 text-zinc-400 hover:text-rose-300 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Add / Edit Modal */}
      {isFormModalOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsFormModalOpen(false);
          }}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl w-full max-w-xl p-6 shadow-2xl relative max-h-[92vh] overflow-y-auto">
            <button
              type="button"
              onClick={() => setIsFormModalOpen(false)}
              aria-label="Fechar modal"
              className="absolute top-5 right-5 p-1.5 rounded-lg bg-zinc-800/60 text-zinc-400 hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="font-serif text-lg text-white mb-1">
              {editingItem ? 'Editar Mídia da Galeria' : 'Adicionar Foto ou Vídeo (ADM)'}
            </h3>
            <p className="text-xs text-zinc-400 mb-5">
              Selecione uma imagem ou vídeo oficial do Salão da Lili para publicar no portfólio.
            </p>

            {uploadError && (
              <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{uploadError}</span>
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-4">
              <MediaUploadControl
                label="Arquivo de foto ou vídeo"
                helperText="Formatos aceitos: JPG, PNG, WEBP, GIF, MP4 ou WEBM."
                currentSrc={previewSrc}
                currentMediaType={mediaType}
                adjustment={imageAdjustment}
                acceptVideo
                previewAspect="card"
                fallbackAlt={title || 'Prévia da galeria'}
                storageBucket="public-media"
                storageFolder="gallery"
                onChangeMedia={({ src, mediaType: nextType }) => {
                  setPreviewSrc(src);
                  setMediaType(nextType);
                  setUploadError(null);
                }}
                onChangeAdjustment={setImageAdjustment}
                onRemoveMedia={() => setPreviewSrc('')}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">Título *</label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Ex: Iluminação Dourada Editorial"
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2.5 text-xs text-zinc-200 focus:border-[#e5c484] outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">Categoria</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as GalleryCategory)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-xs text-zinc-200 focus:border-[#e5c484] outline-none"
                  >
                    <option value="Cabelo & Cor">Cabelo & Cor</option>
                    <option value="Estética">Estética</option>
                    <option value="Unhas">Unhas</option>
                    <option value="Ambiente & Rituais">Ambiente & Rituais</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">Descrição</label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Descrição pública exibida abaixo da foto ou vídeo..."
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2.5 text-xs text-zinc-200 focus:border-[#e5c484] outline-none resize-none"
                />
              </div>

              <div className="flex items-center justify-between p-3.5 rounded-xl bg-zinc-950 border border-zinc-800">
                <div>
                  <p className="text-xs font-medium text-white">Publicar na Galeria Pública</p>
                  <p className="text-[11px] text-zinc-500">Se desativado, o conteúdo permanece visível apenas ao ADM.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setPublished((p) => !p)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                    published
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/35'
                      : 'bg-zinc-800 text-zinc-400 border border-zinc-700'
                  }`}
                >
                  {published && <Check className="w-3.5 h-3.5" />}
                  <span>{published ? 'Publicado' : 'Oculto'}</span>
                </button>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-zinc-800">
                <button
                  type="button"
                  onClick={() => setIsFormModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-zinc-800 text-zinc-300 text-xs font-medium cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-[#e5c484] hover:brightness-110 text-black text-xs font-semibold cursor-pointer"
                >
                  {editingItem ? 'Salvar Alterações' : 'Salvar na Galeria'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setDeleteTarget(null);
          }}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl w-full max-w-md p-6 shadow-2xl space-y-5">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-300 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-serif text-lg text-white">Remover mídia da galeria?</h3>
                <p className="text-xs text-zinc-400 mt-1">
                  O item <strong className="text-zinc-200">{deleteTarget.title}</strong> será removido permanentemente da galeria do salão.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-3 pt-3 border-t border-zinc-800">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2.5 rounded-xl bg-zinc-800 text-zinc-200 text-xs font-medium cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteItem(deleteTarget.id);
                  setDeleteTarget(null);
                }}
                className="px-4 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-black text-xs font-semibold cursor-pointer"
              >
                Confirmar Remoção
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
