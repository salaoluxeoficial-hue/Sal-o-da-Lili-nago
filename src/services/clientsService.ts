import { ClientProfile, ClientTier, ImageAdjustment } from '../types/salon';
import {
  ServiceResult,
  errResult,
  isValidUUID,
  mapSupabaseError,
  okResult,
  requireSupabase,
} from './supabaseHelpers';

interface JoinedProfileData {
  id?: string;
  full_name?: string | null;
  phone?: string | null;
  whatsapp?: string | null;
  avatar_url?: string | null;
  username?: string | null;
  is_active?: boolean | null;
}

interface ClientFallbackMeta {
  name?: string;
  email?: string;
  phone?: string;
}

const CLIENT_SELECT_FULL =
  'id, profile_id, username, whatsapp, notes, preferred_channel, preferred_professional, preferred_professional_id, allergies, important_notes, avatar_adjustment, banner_url, banner_adjustment, tier, birthday, favorite_services, last_visit, total_visits, total_spent, created_at, updated_at, profiles(id, full_name, phone, whatsapp, avatar_url, username, is_active)';

const CLIENT_SELECT_BASIC =
  'id, profile_id, notes, created_at, updated_at, profiles(id, full_name, phone, avatar_url, is_active)';

const DEFAULT_ADJUSTMENT: ImageAdjustment = { position: 'center', fit: 'cover' };

function isMissingColumnError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  const code = String(err.code ?? '').toUpperCase();
  const msg = String(err.message ?? '').toLowerCase();
  return (
    code === '42703' ||
    code === 'PGRST204' ||
    msg.includes('schema cache') ||
    msg.includes('could not find the') ||
    (msg.includes('column') && msg.includes('does not exist'))
  );
}

function normalizeImageAdjustment(raw: unknown): ImageAdjustment {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_ADJUSTMENT };
  const obj = raw as Record<string, unknown>;
  const position =
    obj.position === 'top' || obj.position === 'bottom' || obj.position === 'center'
      ? obj.position
      : 'center';
  const fit = obj.fit === 'contain' || obj.fit === 'cover' ? obj.fit : 'cover';
  return { position, fit };
}

function normalizePreferredChannel(raw: unknown): ClientProfile['preferredChannel'] {
  if (raw === 'Telefone' || raw === 'E-mail' || raw === 'WhatsApp') {
    return raw;
  }
  return 'WhatsApp';
}

function normalizeClientTier(raw: unknown): ClientTier {
  if (raw === 'VIP' || raw === 'Recorrente' || raw === 'Novo' || raw === 'Inativo') {
    return raw;
  }
  return 'Novo';
}

function extractJoinedProfile(raw: unknown): JoinedProfileData | null {
  if (!raw) return null;
  if (Array.isArray(raw)) {
    return (raw[0] as JoinedProfileData | undefined) ?? null;
  }
  if (typeof raw === 'object') {
    return raw as JoinedProfileData;
  }
  return null;
}

function mapClientRow(
  row: Record<string, unknown>,
  fallbackMeta?: ClientFallbackMeta
): ClientProfile {
  const profileId = row.profile_id ? String(row.profile_id) : undefined;
  const joinedProfile = extractJoinedProfile(row.profiles);

  const resolvedName =
    joinedProfile?.full_name?.trim() ||
    fallbackMeta?.name?.trim() ||
    'Cliente Salão da Lili';

  const resolvedPhone =
    (typeof row.whatsapp === 'string' && row.whatsapp.trim()) ||
    joinedProfile?.whatsapp?.trim() ||
    joinedProfile?.phone?.trim() ||
    fallbackMeta?.phone?.trim() ||
    '';

  const resolvedAvatar = joinedProfile?.avatar_url?.trim() || '';

  return {
    id: String(row.id),
    profileId,
    userId: profileId,
    name: resolvedName,
    avatar: resolvedAvatar,
    avatarAdjustment: normalizeImageAdjustment(row.avatar_adjustment),
    bannerImage: typeof row.banner_url === 'string' && row.banner_url.trim() ? row.banner_url.trim() : undefined,
    bannerAdjustment: row.banner_adjustment
      ? normalizeImageAdjustment(row.banner_adjustment)
      : undefined,
    phone: resolvedPhone,
    email: fallbackMeta?.email?.trim() || '',
    birthday: typeof row.birthday === 'string' && row.birthday.trim() ? row.birthday.trim() : '—',
    tier: normalizeClientTier(row.tier),
    preferredChannel: normalizePreferredChannel(row.preferred_channel),
    preferredProfessional:
      typeof row.preferred_professional === 'string' ? row.preferred_professional : '',
    preferredProfessionalId: row.preferred_professional_id
      ? String(row.preferred_professional_id)
      : undefined,
    favoriteServices: Array.isArray(row.favorite_services)
      ? row.favorite_services.map(String)
      : [],
    lastVisit: typeof row.last_visit === 'string' && row.last_visit.trim() ? row.last_visit.trim() : '—',
    totalVisits: Number(row.total_visits ?? 0),
    totalSpent: Number(row.total_spent ?? 0),
    technicalNotes: String(row.notes || ''),
    allergies: typeof row.allergies === 'string' ? row.allergies : '',
    importantNotes: typeof row.important_notes === 'string' ? row.important_notes : '',
    history: [],
  };
}

export interface FetchClientsOptions {
  page?: number;
  pageSize?: number;
}

export async function fetchClients(
  options?: FetchClientsOptions
): Promise<ServiceResult<ClientProfile[]>> {
  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  const page = Math.max(1, Math.floor(options?.page ?? 1));
  const pageSize = Math.min(100, Math.max(1, Math.floor(options?.pageSize ?? 50)));
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  try {
    let { data, error, count } = await sb.client
      .from('clients')
      .select(CLIENT_SELECT_FULL, { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(from, to);

    if (error && isMissingColumnError(error)) {
      const basicRes = await sb.client
        .from('clients')
        .select(CLIENT_SELECT_BASIC, { count: 'exact' })
        .order('created_at', { ascending: false })
        .range(from, to);
      data = basicRes.data as typeof data;
      error = basicRes.error;
      count = basicRes.count;
    }

    if (error) {
      const mapped = mapSupabaseError(error);
      return errResult(mapped.code, mapped.message);
    }

    const mappedRows = (data ?? [])
      .map((r) => mapClientRow(r as Record<string, unknown>))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

    const totalCount = typeof count === 'number' ? count : null;
    const hasMore =
      totalCount !== null ? to + 1 < totalCount : mappedRows.length === pageSize;

    return okResult(mappedRows, undefined, {
      pagination: {
        page,
        pageSize,
        totalCount,
        hasMore,
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao carregar clientes: ${msg}`);
  }
}

export async function fetchClientRecordById(
  clientId: string,
  fallbackMeta?: ClientFallbackMeta
): Promise<ServiceResult<ClientProfile>> {
  if (!isValidUUID(clientId)) {
    return errResult('INVALID_INPUT', 'Identificador de cliente inválido.');
  }

  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    let { data, error } = await sb.client
      .from('clients')
      .select(CLIENT_SELECT_FULL)
      .eq('id', clientId)
      .maybeSingle();

    if (error && isMissingColumnError(error)) {
      const basicRes = await sb.client
        .from('clients')
        .select(CLIENT_SELECT_BASIC)
        .eq('id', clientId)
        .maybeSingle();
      data = basicRes.data as typeof data;
      error = basicRes.error;
    }

    if (error) {
      const mapped = mapSupabaseError(error);
      return errResult(mapped.code, mapped.message);
    }

    if (!data) {
      return errResult('NOT_FOUND', 'Ficha de cliente não encontrada no banco de dados.');
    }

    return okResult(mapClientRow(data as Record<string, unknown>, fallbackMeta));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao consultar ficha do cliente: ${msg}`);
  }
}

export async function createClientRecord(
  client: Omit<ClientProfile, 'id' | 'history'>
): Promise<ServiceResult<ClientProfile>> {
  if (!client.name.trim()) {
    return errResult('INVALID_INPUT', 'Informe o nome completo do cliente.');
  }

  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const targetProfileId = isValidUUID(client.profileId || client.userId)
      ? (client.profileId || client.userId)!
      : null;

    const fullPayload: Record<string, unknown> = {
      profile_id: targetProfileId,
      whatsapp: client.phone?.trim() || '',
      notes: client.technicalNotes?.trim() || '',
      preferred_channel: client.preferredChannel || 'WhatsApp',
      preferred_professional: client.preferredProfessional?.trim() || '',
      preferred_professional_id: isValidUUID(client.preferredProfessionalId)
        ? client.preferredProfessionalId
        : null,
      allergies: client.allergies?.trim() || '',
      important_notes: client.importantNotes?.trim() || '',
      avatar_adjustment: client.avatarAdjustment ?? { ...DEFAULT_ADJUSTMENT },
      tier: client.tier || 'Novo',
      birthday: client.birthday || '—',
      favorite_services: client.favoriteServices ?? [],
    };

    const hasExtendedInputs =
      (client.tier && client.tier !== 'Novo') ||
      (client.birthday && client.birthday !== '—') ||
      Boolean(client.preferredProfessional?.trim()) ||
      Boolean(client.favoriteServices?.length) ||
      Boolean(client.allergies?.trim()) ||
      Boolean(client.importantNotes?.trim());

    let { data, error } = await sb.client
      .from('clients')
      .insert(fullPayload)
      .select(CLIENT_SELECT_FULL)
      .single();

    if (error && isMissingColumnError(error)) {
      if (hasExtendedInputs) {
        return errResult(
          'INVALID_INPUT',
          'Não foi possível salvar preferências, alergias ou observações porque o banco remoto ainda aguarda a aplicação da migração 006_conciliacao_schema_e_perfil_cliente.sql.'
        );
      }

      const basicRes = await sb.client
        .from('clients')
        .insert({
          profile_id: targetProfileId,
          notes: client.technicalNotes?.trim() || '',
        })
        .select(CLIENT_SELECT_BASIC)
        .single();
      data = basicRes.data as typeof data;
      error = basicRes.error;
    }

    if (error) {
      if (error.code === '23502' && !targetProfileId) {
        return errResult(
          'INVALID_INPUT',
          'A tabela clients no Supabase exige um perfil vinculado (profile_id). O cliente deve criar sua conta de acesso antes de vincular a ficha.'
        );
      }
      const mapped = mapSupabaseError(error);
      return errResult(mapped.code, mapped.message);
    }

    const mapped = mapClientRow(data as Record<string, unknown>);
    return okResult(mapped, 'Ficha do cliente salva com sucesso no Supabase.');
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao salvar cliente: ${msg}`);
  }
}

export async function ensureClientProfileLink(params?: {
  userId?: string;
  name?: string;
  email?: string;
  phone?: string;
}): Promise<ServiceResult<ClientProfile>> {
  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const { data: userData, error: userErr } = await sb.client.auth.getUser();
    if (userErr) {
      const mapped = mapSupabaseError(userErr);
      return errResult(mapped.code, mapped.message);
    }

    const uid = userData.user?.id || params?.userId;
    if (!isValidUUID(uid)) {
      return errResult('UNAUTHORIZED', 'Sessão de cliente inválida.');
    }

    const rawUserMeta = (userData.user?.user_metadata || {}) as Record<string, unknown>;
    const rawEmail = (userData.user?.email || params?.email || '').trim().toLowerCase();
    const isTechEmail = rawEmail.endsWith('@cliente.salaodalili.com.br');

    const fallbackMeta: ClientFallbackMeta = {
      name:
        params?.name?.trim() ||
        (typeof rawUserMeta.full_name === 'string' ? rawUserMeta.full_name.trim() : '') ||
        (typeof rawUserMeta.username === 'string' ? rawUserMeta.username.trim() : '') ||
        'Cliente Salão da Lili',
      email: isTechEmail ? '' : rawEmail,
      phone:
        params?.phone?.trim() ||
        (typeof rawUserMeta.whatsapp === 'string' ? rawUserMeta.whatsapp.trim() : '') ||
        (typeof rawUserMeta.phone === 'string' ? rawUserMeta.phone.trim() : '') ||
        '',
    };

    const queryExisting = async () => {
      const fullRes = await sb.client
        .from('clients')
        .select(CLIENT_SELECT_FULL)
        .eq('profile_id', uid)
        .maybeSingle();
      if (fullRes.error && isMissingColumnError(fullRes.error)) {
        return sb.client
          .from('clients')
          .select(CLIENT_SELECT_BASIC)
          .eq('profile_id', uid)
          .maybeSingle();
      }
      return fullRes;
    };

    const { data: existing, error: fetchErr } = await queryExisting();

    if (fetchErr) {
      const mapped = mapSupabaseError(fetchErr);
      return errResult(mapped.code, mapped.message);
    }

    if (existing) {
      return okResult(mapClientRow(existing as Record<string, unknown>, fallbackMeta));
    }

    const { data: created, error: insErr } = await sb.client
      .from('clients')
      .insert({
        profile_id: uid,
        notes: '',
      })
      .select(CLIENT_SELECT_BASIC)
      .single();

    if (insErr) {
      if (insErr.code === '23505') {
        const retryExisting = await queryExisting();
        if (!retryExisting.error && retryExisting.data) {
          return okResult(
            mapClientRow(retryExisting.data as Record<string, unknown>, fallbackMeta)
          );
        }
      }

      const mapped = mapSupabaseError(insErr);
      return errResult(mapped.code, mapped.message);
    }

    return okResult(mapClientRow(created as Record<string, unknown>, fallbackMeta));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao vincular ficha do cliente: ${msg}`);
  }
}

export async function updateClientRecord(
  clientId: string,
  patch: Partial<ClientProfile>
): Promise<ServiceResult<ClientProfile>> {
  if (!isValidUUID(clientId)) {
    return errResult('INVALID_INPUT', 'Identificador de cliente inválido para atualização remota.');
  }

  if (patch.name !== undefined && !patch.name.trim()) {
    return errResult('INVALID_INPUT', 'O nome completo não pode ficar em branco.');
  }

  const clientPayload: Record<string, unknown> = {};
  if (patch.technicalNotes !== undefined) clientPayload.notes = patch.technicalNotes;
  if (patch.phone !== undefined) clientPayload.whatsapp = patch.phone.trim();
  if (patch.preferredChannel !== undefined) {
    clientPayload.preferred_channel = patch.preferredChannel;
  }
  if (patch.preferredProfessional !== undefined) {
    clientPayload.preferred_professional = patch.preferredProfessional.trim();
  }
  if (patch.preferredProfessionalId !== undefined) {
    clientPayload.preferred_professional_id = isValidUUID(patch.preferredProfessionalId)
      ? patch.preferredProfessionalId
      : null;
  }
  if (patch.allergies !== undefined) clientPayload.allergies = patch.allergies.trim();
  if (patch.importantNotes !== undefined) {
    clientPayload.important_notes = patch.importantNotes.trim();
  }
  if (patch.avatarAdjustment !== undefined) {
    clientPayload.avatar_adjustment = patch.avatarAdjustment;
  }
  if (patch.bannerImage !== undefined) clientPayload.banner_url = patch.bannerImage || null;
  if (patch.bannerAdjustment !== undefined) {
    clientPayload.banner_adjustment = patch.bannerAdjustment;
  }
  if (patch.tier !== undefined) clientPayload.tier = patch.tier;
  if (patch.birthday !== undefined) clientPayload.birthday = patch.birthday;
  if (patch.favoriteServices !== undefined) {
    clientPayload.favorite_services = patch.favoriteServices;
  }

  const hasExtendedClientFields =
    patch.preferredChannel !== undefined ||
    patch.preferredProfessional !== undefined ||
    patch.preferredProfessionalId !== undefined ||
    patch.allergies !== undefined ||
    patch.importantNotes !== undefined ||
    patch.avatarAdjustment !== undefined ||
    patch.bannerImage !== undefined ||
    patch.bannerAdjustment !== undefined ||
    patch.tier !== undefined ||
    patch.birthday !== undefined ||
    patch.favoriteServices !== undefined;

  const profileUpdate: Record<string, unknown> = {};
  if (patch.name !== undefined) profileUpdate.full_name = patch.name.trim();
  if (patch.phone !== undefined) {
    profileUpdate.phone = patch.phone.trim();
    profileUpdate.whatsapp = patch.phone.trim();
  }
  if (patch.avatar !== undefined) profileUpdate.avatar_url = patch.avatar.trim() || null;

  const hasClientWrite = Object.keys(clientPayload).length > 0;
  const hasProfileWrite = Object.keys(profileUpdate).length > 0;

  if (!hasClientWrite && !hasProfileWrite) {
    return errResult('INVALID_INPUT', 'Nenhuma alteração foi informada para salvar.');
  }

  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const { data: existingRow, error: existingErr } = await sb.client
      .from('clients')
      .select('id, profile_id')
      .eq('id', clientId)
      .maybeSingle();

    if (existingErr) {
      const mapped = mapSupabaseError(existingErr);
      return errResult(mapped.code, mapped.message);
    }

    if (!existingRow) {
      return errResult(
        'FORBIDDEN',
        'Ficha não encontrada ou sem permissão para atualizar este cliente no Supabase.'
      );
    }

    const targetProfileId =
      (existingRow.profile_id ? String(existingRow.profile_id) : undefined) ||
      (isValidUUID(patch.profileId || patch.userId)
        ? (patch.profileId || patch.userId)!
        : undefined);

    const nowIso = new Date().toISOString();

    if (hasProfileWrite) {
      if (!targetProfileId) {
        return errResult(
          'INVALID_INPUT',
          'Esta ficha não possui profile_id vinculado para atualizar nome, WhatsApp ou foto no Supabase.'
        );
      }

      const fullProfileUpdate = { ...profileUpdate, updated_at: nowIso };
      let { data: updatedProf, error: profErr } = await sb.client
        .from('profiles')
        .update(fullProfileUpdate)
        .eq('id', targetProfileId)
        .select('id')
        .maybeSingle();

      if (profErr && isMissingColumnError(profErr) && 'whatsapp' in profileUpdate) {
        const fallbackProfileUpdate: Record<string, unknown> = {
          ...profileUpdate,
          updated_at: nowIso,
        };
        delete fallbackProfileUpdate.whatsapp;
        const retryProf = await sb.client
          .from('profiles')
          .update(fallbackProfileUpdate)
          .eq('id', targetProfileId)
          .select('id')
          .maybeSingle();
        updatedProf = retryProf.data;
        profErr = retryProf.error;
      }

      if (profErr) {
        const mapped = mapSupabaseError(profErr);
        return errResult(mapped.code, mapped.message);
      }

      if (!updatedProf) {
        return errResult(
          'FORBIDDEN',
          'Sem permissão para atualizar os dados deste perfil no Supabase.'
        );
      }
    }

    if (hasClientWrite) {
      let { data: updatedClient, error: clientErr } = await sb.client
        .from('clients')
        .update({ ...clientPayload, updated_at: nowIso })
        .eq('id', clientId)
        .select('id')
        .maybeSingle();

      if (clientErr && isMissingColumnError(clientErr)) {
        if (hasExtendedClientFields) {
          return errResult(
            'INVALID_INPUT',
            'Preferências, alergias, observações ou enquadramento da foto não puderam ser gravados porque o banco remoto ainda aguarda a aplicação da migração 006_conciliacao_schema_e_perfil_cliente.sql.'
          );
        }

        // Only notes / whatsapp were in clientPayload; profiles.phone already persisted WhatsApp
        if (patch.technicalNotes !== undefined) {
          const retryBasicClient = await sb.client
            .from('clients')
            .update({ notes: patch.technicalNotes, updated_at: nowIso })
            .eq('id', clientId)
            .select('id')
            .maybeSingle();
          updatedClient = retryBasicClient.data;
          clientErr = retryBasicClient.error;
        } else {
          updatedClient = { id: clientId };
          clientErr = null;
        }
      }

      if (clientErr) {
        const mapped = mapSupabaseError(clientErr);
        return errResult(mapped.code, mapped.message);
      }

      if (!updatedClient) {
        return errResult(
          'FORBIDDEN',
          'Sem permissão para atualizar os dados desta ficha no Supabase.'
        );
      }
    }

    // Re-fetch persisted row from Supabase to ensure UI mirrors real remote state
    const refreshed = await fetchClientRecordById(clientId);
    if (!refreshed.ok) {
      return errResult(refreshed.code, refreshed.message);
    }

    return okResult(refreshed.data, 'Dados e preferências salvos no Supabase.');
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao atualizar cliente: ${msg}`);
  }
}
