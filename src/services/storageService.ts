import { ServiceResult, errResult, mapSupabaseError, okResult, requireSupabase } from './supabaseHelpers';

export type StorageBucketName =
  | 'public-media'
  | 'pix-qrcodes'
  | 'avatars'
  | 'chat-attachments'
  | 'salon-private'
  | 'salon-public';

const ALLOWED_IMAGE_MIME = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const ALLOWED_VIDEO_MIME = ['video/mp4', 'video/webm'];
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_VIDEO_BYTES = 40 * 1024 * 1024; // 40 MB

export interface UploadedMediaResult {
  url: string;
  path: string;
  bucket: StorageBucketName;
  mediaType: 'image' | 'video';
  fileName: string;
}

export function validateMediaFile(
  file: File,
  allowVideo = false
): { valid: true; mediaType: 'image' | 'video' } | { valid: false; error: string } {
  const mime = (file.type || '').toLowerCase();
  const isImage = ALLOWED_IMAGE_MIME.includes(mime);
  const isVideo = allowVideo && ALLOWED_VIDEO_MIME.includes(mime);

  if (!isImage && !isVideo) {
    return {
      valid: false,
      error: allowVideo
        ? 'Formato não permitido. Envie imagens JPG, PNG, WEBP, GIF ou vídeos MP4/WEBM.'
        : 'Formato não permitido. Envie apenas imagens JPG, PNG, WEBP ou GIF.',
    };
  }

  if (isImage && file.size > MAX_IMAGE_BYTES) {
    return {
      valid: false,
      error: 'A imagem excede o limite de 5 MB para envio seguro.',
    };
  }

  if (isVideo && file.size > MAX_VIDEO_BYTES) {
    return {
      valid: false,
      error: 'O vídeo excede o limite de 40 MB para envio seguro.',
    };
  }

  return {
    valid: true,
    mediaType: isVideo ? 'video' : 'image',
  };
}

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
};

function generateSecureSuffix(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  const bytes = new Uint8Array(12);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function sanitizeStorageFolder(rawFolder?: string): string {
  const segments = (rawFolder || 'uploads')
    .split('/')
    .map((s) => s.trim().replace(/[^a-z0-9_-]/gi, ''))
    .filter((s) => s.length > 0 && s !== '.' && s !== '..');
  return segments.length > 0 ? segments.join('/') : 'uploads';
}

export async function uploadMediaToStorage(params: {
  file: File;
  bucket: StorageBucketName;
  folder?: string;
  allowVideo?: boolean;
}): Promise<ServiceResult<UploadedMediaResult>> {
  const check = validateMediaFile(params.file, Boolean(params.allowVideo));
  if (!check.valid) {
    return errResult('INVALID_INPUT', check.error);
  }

  const sb = requireSupabase();
  if (!sb.ok) {
    return sb.result;
  }

  const mime = (params.file.type || '').toLowerCase();
  const safeExt = MIME_TO_EXT[mime] || (check.mediaType === 'video' ? 'mp4' : 'png');
  const cleanFolder = sanitizeStorageFolder(params.folder);
  const uniqueName = `${Date.now()}-${generateSecureSuffix()}.${safeExt}`;
  const path = `${cleanFolder}/${uniqueName}`;

  try {
    const { error: uploadErr } = await sb.client.storage
      .from(params.bucket)
      .upload(path, params.file, {
        cacheControl: '3600',
        upsert: false,
        contentType: mime,
      });

    if (uploadErr) {
      const mapped = mapSupabaseError(uploadErr);
      return errResult(mapped.code, mapped.message);
    }

    if (params.bucket === 'chat-attachments' || params.bucket === 'salon-private') {
      const { data: signedData, error: signErr } = await sb.client.storage
        .from(params.bucket)
        .createSignedUrl(path, 60 * 60 * 24 * 7);

      if (signErr || !signedData?.signedUrl) {
        return errResult('UNKNOWN_ERROR', 'Arquivo salvo, mas não foi possível gerar link seguro.');
      }

      return okResult({
        url: signedData.signedUrl,
        path,
        bucket: params.bucket,
        mediaType: check.mediaType,
        fileName: params.file.name,
      });
    }

    const { data: publicData } = sb.client.storage.from(params.bucket).getPublicUrl(path);
    return okResult({
      url: publicData.publicUrl,
      path,
      bucket: params.bucket,
      mediaType: check.mediaType,
      fileName: params.file.name,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Falha ao enviar arquivo ao Storage: ${msg}`);
  }
}
