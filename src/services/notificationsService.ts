import { AppNotification, AreaRole } from '../types/salon';
import {
  ServiceResult,
  errResult,
  isValidUUID,
  mapSupabaseError,
  okResult,
  requireSupabase,
} from './supabaseHelpers';

function mapNotificationRow(row: Record<string, unknown>): AppNotification {
  return {
    id: String(row.id),
    userId: row.user_id ? String(row.user_id) : undefined,
    targetRole: (row.target_role as AppNotification['targetRole']) || 'all',
    title: String(row.title || 'Notificação'),
    message: String(row.message ?? row.body ?? ''),
    category: (row.category as AppNotification['category']) || 'sistema',
    relatedRoute: row.related_route ? String(row.related_route) : undefined,
    read:
      row.is_read !== undefined && row.is_read !== null
        ? Boolean(row.is_read)
        : Boolean(row.read_at),
    createdAt: String(row.created_at || new Date().toISOString()),
  };
}

export async function fetchNotifications(): Promise<ServiceResult<AppNotification[]>> {
  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const { data, error } = await sb.client
      .from('notifications')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50);

    if (error) {
      const mapped = mapSupabaseError(error);
      return errResult(mapped.code, mapped.message);
    }

    return okResult((data ?? []).map((r) => mapNotificationRow(r as Record<string, unknown>)));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao carregar notificações: ${msg}`);
  }
}

export async function createNotificationRecord(params: {
  userId?: string;
  targetRole: AreaRole | 'all';
  title: string;
  message: string;
  category: AppNotification['category'];
  relatedRoute?: string;
}): Promise<ServiceResult<AppNotification>> {
  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const { data, error } = await sb.client
      .from('notifications')
      .insert({
        user_id: isValidUUID(params.userId) ? params.userId : null,
        target_role: params.targetRole,
        title: params.title.trim(),
        message: params.message.trim(),
        category: params.category,
        related_route: params.relatedRoute || null,
        is_read: false,
      })
      .select('*')
      .single();

    if (error) {
      const mapped = mapSupabaseError(error);
      return errResult(mapped.code, mapped.message);
    }

    return okResult(mapNotificationRow(data as Record<string, unknown>));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao registrar notificação: ${msg}`);
  }
}

export async function markNotificationAsRead(notificationId: string): Promise<ServiceResult<void>> {
  if (!isValidUUID(notificationId)) {
    return errResult('INVALID_INPUT', 'Identificador de notificação inválido.');
  }

  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    let { error } = await sb.client
      .from('notifications')
      .update({ is_read: true, read_at: new Date().toISOString() })
      .eq('id', notificationId);

    if (error && (error.code === '42703' || error.code === 'PGRST204' || error.message?.includes('is_read'))) {
      const retry = await sb.client
        .from('notifications')
        .update({ read_at: new Date().toISOString() })
        .eq('id', notificationId);
      error = retry.error;
    }

    if (error) {
      const mapped = mapSupabaseError(error);
      return errResult(mapped.code, mapped.message);
    }

    return okResult(undefined);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao marcar notificação: ${msg}`);
  }
}
