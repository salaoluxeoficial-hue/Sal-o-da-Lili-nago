import React, { useRef, useState } from 'react';
import {
  Upload,
  RefreshCw,
  Trash2,
  AlertCircle,
  Check,
  X,
  SlidersHorizontal,
  Loader2,
} from 'lucide-react';
import { ImageAdjustment } from '../../types/salon';
import { isSupabaseConfigured } from '../../utils/supabaseClient';
import {
  StorageBucketName,
  uploadMediaToStorage,
  validateMediaFile,
} from '../../services/storageService';
import { ImageWithFallback } from '../ImageWithFallback';

interface MediaUploadControlProps {
  label: string;
  helperText?: string;
  currentSrc?: string;
  currentMediaType?: 'image' | 'video';
  adjustment?: ImageAdjustment;
  acceptVideo?: boolean;
  previewAspect?: 'square' | 'banner' | 'card';
  fallbackAlt: string;
  maxImageMB?: number;
  maxVideoMB?: number;
  storageBucket?: StorageBucketName;
  storageFolder?: string;
  onChangeMedia: (payload: {
    src: string;
    mediaType: 'image' | 'video';
    fileName?: string;
    persistedInStorage?: boolean;
  }) => Promise<{ ok: boolean; message?: string } | void> | void;
  onChangeAdjustment?: (
    adj: ImageAdjustment
  ) => Promise<{ ok: boolean; message?: string } | void> | void;
  onRemoveMedia?: () => Promise<{ ok: boolean; message?: string } | void> | void;
}

export const MediaUploadControl: React.FC<MediaUploadControlProps> = ({
  label,
  helperText,
  currentSrc,
  currentMediaType = 'image',
  adjustment = { position: 'center', fit: 'cover' },
  acceptVideo = false,
  previewAspect = 'card',
  fallbackAlt,
  maxImageMB = 5,
  maxVideoMB = 40,
  storageBucket = 'public-media',
  storageFolder = 'gallery',
  onChangeMedia,
  onChangeAdjustment,
  onRemoveMedia,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showAdjust, setShowAdjust] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  const acceptAttr = acceptVideo
    ? 'image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm'
    : 'image/png,image/jpeg,image/webp,image/gif';

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null);
    setStatusNotice(null);
    setConfirmDelete(false);

    const file = e.target.files?.[0];
    if (!file) return;

    const validation = validateMediaFile(file, acceptVideo);
    if (!validation.valid) {
      setErrorMsg(validation.error);
      e.target.value = '';
      return;
    }

    const maxBytes = (validation.mediaType === 'video' ? maxVideoMB : maxImageMB) * 1024 * 1024;
    if (file.size > maxBytes) {
      setErrorMsg(
        `Arquivo excede o limite de ${validation.mediaType === 'video' ? maxVideoMB : maxImageMB} MB.`
      );
      e.target.value = '';
      return;
    }

    if (isSupabaseConfigured) {
      setIsUploading(true);
      try {
        const uploadRes = await uploadMediaToStorage({
          file,
          bucket: storageBucket,
          folder: storageFolder,
          allowVideo: acceptVideo,
        });

        if (uploadRes.ok && uploadRes.data) {
          const saveRes = await onChangeMedia({
            src: uploadRes.data.url,
            mediaType: uploadRes.data.mediaType,
            fileName: uploadRes.data.fileName,
            persistedInStorage: true,
          });
          if (saveRes && saveRes.ok === false) {
            setErrorMsg(
              saveRes.message ||
                'Arquivo enviado, mas não foi possível vincular a foto ao perfil no banco.'
            );
          } else {
            setStatusNotice('Arquivo enviado e salvo no perfil.');
          }
          e.target.value = '';
          return;
        }

        setErrorMsg(
          uploadRes.message ||
            'Falha ao enviar arquivo ao Supabase Storage. Verifique permissões do bucket.'
        );
        e.target.value = '';
        return;
      } finally {
        setIsUploading(false);
      }
    }

    // Sem credenciais Supabase neste ambiente: mantém pré-visualização temporária sem enganar usuário
    if (validation.mediaType === 'video') {
      const objectUrl = URL.createObjectURL(file);
      onChangeMedia({
        src: objectUrl,
        mediaType: 'video',
        fileName: file.name,
        persistedInStorage: false,
      });
      setStatusNotice('Prévia local temporária (sem persistência — Supabase não configurado).');
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onChangeMedia({
          src: reader.result,
          mediaType: 'image',
          fileName: file.name,
          persistedInStorage: false,
        });
        setStatusNotice('Prévia local temporária (sem persistência — Supabase não configurado).');
      } else {
        setErrorMsg('Não foi possível ler a imagem selecionada.');
      }
      e.target.value = '';
    };
    reader.onerror = () => {
      setErrorMsg('Erro ao ler o arquivo do dispositivo.');
      e.target.value = '';
    };
    reader.readAsDataURL(file);
  };

  const aspectClass =
    previewAspect === 'square'
      ? 'w-24 h-24 rounded-2xl'
      : previewAspect === 'banner'
        ? 'w-full aspect-[16/6] min-h-[110px] rounded-xl'
        : 'w-full aspect-[4/3] max-h-48 rounded-xl';

  return (
    <div className="p-3.5 sm:p-4 rounded-2xl bg-zinc-950/75 border border-zinc-800/90 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-white">{label}</p>
          {helperText && (
            <p className="text-[11px] text-zinc-400 mt-0.5 leading-snug">{helperText}</p>
          )}
        </div>
        {onChangeAdjustment && currentSrc && currentMediaType === 'image' && (
          <button
            type="button"
            onClick={() => setShowAdjust((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-medium cursor-pointer shrink-0 ${
              showAdjust
                ? 'bg-[#e5c484]/15 border-[#e5c484]/50 text-[#e5c484]'
                : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-700'
            }`}
          >
            <SlidersHorizontal className="w-3 h-3" />
            <span>Ajustar imagem</span>
          </button>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept={acceptAttr}
        onChange={handleFileSelect}
        className="hidden"
      />

      {errorMsg && (
        <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-between gap-2 text-xs text-rose-300">
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span className="truncate">{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="p-1 text-zinc-400 hover:text-white cursor-pointer shrink-0"
            aria-label="Fechar erro de upload"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {statusNotice && (
        <div className="px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-[11px] text-emerald-300 flex items-center justify-between gap-2">
          <span>{statusNotice}</span>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            className="text-emerald-200 hover:text-white cursor-pointer"
            aria-label="Fechar aviso"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div
        className={`flex ${
          previewAspect === 'square' ? 'flex-col sm:flex-row sm:items-center' : 'flex-col'
        } gap-3`}
      >
        {currentSrc ? (
          <div className={`relative overflow-hidden border border-zinc-800 bg-black shrink-0 ${aspectClass}`}>
            {currentMediaType === 'video' ? (
              <video src={currentSrc} controls className="w-full h-full object-contain" />
            ) : (
              <ImageWithFallback
                src={currentSrc}
                alt={fallbackAlt}
                adjustment={adjustment}
                className="w-full h-full"
              />
            )}
          </div>
        ) : (
          <button
            type="button"
            disabled={isUploading}
            onClick={() => inputRef.current?.click()}
            className="w-full py-6 px-4 border border-dashed border-zinc-700 hover:border-[#e5c484]/60 rounded-xl flex flex-col items-center justify-center gap-1.5 text-xs text-zinc-300 cursor-pointer transition-colors disabled:opacity-60"
          >
            {isUploading ? (
              <Loader2 className="w-5 h-5 text-[#e5c484] animate-spin" />
            ) : (
              <Upload className="w-5 h-5 text-[#e5c484]" />
            )}
            <span className="font-medium">
              {isUploading ? 'Enviando arquivo...' : 'Selecionar arquivo do dispositivo'}
            </span>
            <span className="text-[11px] text-zinc-500">
              {acceptVideo
                ? `JPG, PNG, WEBP, MP4, WEBM (até ${maxVideoMB} MB)`
                : `JPG, PNG, WEBP, GIF (até ${maxImageMB} MB)`}
            </span>
          </button>
        )}

        <div className="flex flex-wrap items-center gap-2 flex-1">
          <button
            type="button"
            disabled={isUploading}
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-[#e5c484]/35 text-[#e5c484] text-xs font-medium cursor-pointer disabled:opacity-60"
          >
            {isUploading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            <span>
              {isUploading
                ? 'Enviando...'
                : currentSrc
                  ? 'Substituir arquivo'
                  : 'Selecionar arquivo'}
            </span>
          </button>

          {currentSrc && onRemoveMedia && !confirmDelete && (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl bg-zinc-900 hover:bg-rose-500/15 border border-zinc-800 hover:border-rose-500/35 text-zinc-300 hover:text-rose-300 text-xs font-medium cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Excluir</span>
            </button>
          )}

          {currentSrc && onRemoveMedia && confirmDelete && (
            <div className="flex items-center gap-1.5 bg-rose-500/10 border border-rose-500/30 rounded-xl px-2.5 py-1.5">
              <span className="text-[11px] text-rose-200 font-medium">Confirmar exclusão?</span>
              <button
                type="button"
                onClick={async () => {
                  setErrorMsg(null);
                  setStatusNotice(null);
                  const res = await onRemoveMedia();
                  setConfirmDelete(false);
                  if (res && res.ok === false) {
                    setErrorMsg(res.message || 'Não foi possível remover a mídia no banco.');
                  } else {
                    setStatusNotice('Mídia removida.');
                  }
                }}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-500 text-black text-[11px] font-semibold cursor-pointer"
              >
                <Check className="w-3 h-3" />
                <span>Sim</span>
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="px-2 py-1 rounded-lg bg-zinc-900 text-zinc-300 text-[11px] cursor-pointer"
              >
                Não
              </button>
            </div>
          )}
        </div>
      </div>

      {showAdjust && onChangeAdjustment && currentSrc && currentMediaType === 'image' && (
        <div className="pt-3 border-t border-zinc-800/80 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <p className="text-[11px] text-[#b8a394] mb-1.5">Foco do enquadramento</p>
            <div className="flex items-center gap-1 bg-zinc-900 p-1 rounded-xl border border-zinc-800">
              {(
                [
                  { id: 'top', label: 'Topo / Rosto' },
                  { id: 'center', label: 'Centro' },
                  { id: 'bottom', label: 'Base' },
                ] as const
              ).map((pos) => (
                <button
                  key={pos.id}
                  type="button"
                  onClick={async () => {
                    setErrorMsg(null);
                    setStatusNotice(null);
                    const res = await onChangeAdjustment({ ...adjustment, position: pos.id });
                    if (res && res.ok === false) {
                      setErrorMsg(res.message || 'Não foi possível salvar o enquadramento.');
                    } else if (res?.ok === true) {
                      setStatusNotice('Enquadramento da imagem salvo.');
                    }
                  }}
                  className={`flex-1 py-1.5 px-2 rounded-lg text-[11px] font-medium cursor-pointer whitespace-nowrap ${
                    adjustment.position === pos.id
                      ? 'bg-[#e5c484] text-black font-semibold'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {pos.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-[11px] text-[#b8a394] mb-1.5">Ajuste na moldura</p>
            <div className="flex items-center gap-1 bg-zinc-900 p-1 rounded-xl border border-zinc-800">
              {(
                [
                  { id: 'cover', label: 'Preencher' },
                  { id: 'contain', label: 'Mostrar inteira' },
                ] as const
              ).map((fit) => (
                <button
                  key={fit.id}
                  type="button"
                  onClick={async () => {
                    setErrorMsg(null);
                    setStatusNotice(null);
                    const res = await onChangeAdjustment({ ...adjustment, fit: fit.id });
                    if (res && res.ok === false) {
                      setErrorMsg(res.message || 'Não foi possível salvar o ajuste da moldura.');
                    } else if (res?.ok === true) {
                      setStatusNotice('Ajuste da moldura salvo.');
                    }
                  }}
                  className={`flex-1 py-1.5 px-2 rounded-lg text-[11px] font-medium cursor-pointer whitespace-nowrap ${
                    adjustment.fit === fit.id
                      ? 'bg-[#e5c484] text-black font-semibold'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {fit.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      <p className="text-[10px] text-zinc-500">
        {isSupabaseConfigured
          ? 'Armazenamento conectado ao Supabase Storage.'
          : 'Ambiente sem credenciais Supabase: prévia temporária apenas nesta sessão.'}
      </p>
    </div>
  );
};
