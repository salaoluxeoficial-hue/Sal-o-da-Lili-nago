import type { SupabaseClient } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '../utils/supabaseClient';

export type ServiceErrorCode =
  | 'SUPABASE_NOT_CONFIGURED'
  | 'INVALID_INPUT'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'RATE_LIMITED'
  | 'CONNECTION_ERROR'
  | 'UNKNOWN_ERROR';

export interface ServicePaginationMeta {
  page: number;
  pageSize: number;
  totalCount: number | null;
  hasMore: boolean;
}

export type ServiceResult<T> =
  | {
      ok: true;
      data: T;
      code?: undefined;
      message?: string;
      pagination?: ServicePaginationMeta;
      unsupportedFields?: string[];
    }
  | {
      ok: false;
      data?: undefined;
      code: ServiceErrorCode;
      message: string;
    };

export function okResult<T>(
  data: T,
  message?: string,
  meta?: {
    pagination?: ServicePaginationMeta;
    unsupportedFields?: string[];
  }
): ServiceResult<T> {
  return {
    ok: true,
    data,
    message,
    ...(meta?.pagination ? { pagination: meta.pagination } : {}),
    ...(meta?.unsupportedFields?.length ? { unsupportedFields: meta.unsupportedFields } : {}),
  };
}

export function errResult<T = never>(
  code: ServiceErrorCode,
  message: string
): ServiceResult<T> {
  return { ok: false, code, message };
}

export function requireSupabase():
  | { ok: true; client: SupabaseClient }
  | { ok: false; result: ServiceResult<never> } {
  if (!isSupabaseConfigured || !supabase) {
    return {
      ok: false,
      result: errResult(
        'SUPABASE_NOT_CONFIGURED',
        'Conexão Supabase indisponível neste ambiente. Configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY para persistir alterações.'
      ),
    };
  }
  return { ok: true, client: supabase };
}

export function mapSupabaseError(err: {
  code?: string;
  message?: string;
}): { code: ServiceErrorCode; message: string } {
  const rawCode = String(err.code ?? '').toUpperCase();
  const msg = String(err.message ?? '');
  const lower = msg.toLowerCase();

  if (
    rawCode === '429' ||
    lower.includes('rate limit') ||
    lower.includes('rate_limit') ||
    lower.includes('over_email_send_rate_limit') ||
    lower.includes('too many requests')
  ) {
    return {
      code: 'RATE_LIMITED',
      message:
        'Limite de requisições ou envio de e-mails atingido pelo servidor (email rate limit exceeded). Aguarde alguns minutos antes de tentar novamente ou configure um provedor SMTP próprio no painel do Supabase.',
    };
  }

  if (lower.includes('appointment_conflict') || rawCode === '23505') {
    return {
      code: 'CONFLICT',
      message: msg.replace(/^APPOINTMENT_CONFLICT:\s*/i, '') || 'Conflito de registro ou horário já ocupado.',
    };
  }

  if (rawCode === '42501' || lower.includes('row-level security') || lower.includes('permission denied')) {
    return {
      code: 'FORBIDDEN',
      message: 'Permissão negada pelas regras de segurança do servidor.',
    };
  }

  if (rawCode === 'PGRST116' || lower.includes('not_found')) {
    return {
      code: 'NOT_FOUND',
      message: 'Registro solicitado não encontrado no banco de dados.',
    };
  }

  if (
    lower.includes('failed to fetch') ||
    lower.includes('network') ||
    lower.includes('timeout') ||
    lower.includes('econnrefused')
  ) {
    return {
      code: 'CONNECTION_ERROR',
      message: 'Falha de comunicação com o servidor Supabase. Tente novamente.',
    };
  }

  return {
    code: 'UNKNOWN_ERROR',
    message: msg || 'Não foi possível concluir a operação no servidor.',
  };
}

export function isValidUUID(value?: string | null): boolean {
  if (!value) return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value.trim()
  );
}

export function isValidHttpsUrl(rawUrl?: string | null): boolean {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function getTodayISODate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatISODateToBR(dateISO?: string | null): string {
  if (!dateISO) return '';
  const clean = dateISO.slice(0, 10);
  const [y, m, d] = clean.split('-');
  if (!y || !m || !d) return dateISO;
  return `${d}/${m}/${y}`;
}

export function formatNowHHMM(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}
