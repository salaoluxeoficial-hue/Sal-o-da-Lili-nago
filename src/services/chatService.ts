import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import {
  DirectChatMessage,
  DirectChatParticipant,
  DirectChatThread,
} from '../types/salon';
import {
  ServiceResult,
  errResult,
  formatNowHHMM,
  isValidUUID,
  mapSupabaseError,
  okResult,
  requireSupabase,
} from './supabaseHelpers';

interface ProfileSummary {
  id: string;
  fullName?: string;
  avatarUrl?: string;
  role?: 'client' | 'professional' | 'admin';
}

export interface FetchChatThreadsOptions {
  viewerProfileId?: string;
  viewerRole?: 'client' | 'professional' | 'admin';
}

export interface ChatRealtimeEvent {
  type: 'INSERT' | 'UPDATE';
  message: DirectChatMessage;
}

function generateUUID(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function normalizeRole(raw?: unknown): 'client' | 'professional' | 'admin' | undefined {
  if (!raw) return undefined;
  const val = String(raw).toLowerCase().trim();
  if (val === 'client' || val === 'cliente') return 'client';
  if (val === 'professional' || val === 'profissional') return 'professional';
  if (val === 'admin' || val === 'super_admin' || val === 'owner' || val === 'recepcao') {
    return 'admin';
  }
  return undefined;
}

function extractJoinedProfile(raw: unknown): Record<string, unknown> | null {
  if (!raw) return null;
  if (Array.isArray(raw)) {
    return (raw[0] as Record<string, unknown> | undefined) ?? null;
  }
  if (typeof raw === 'object') {
    return raw as Record<string, unknown>;
  }
  return null;
}

function isImageMediaUrl(url?: string, messageType?: string): boolean {
  if (!url) return false;
  if (messageType === 'image') return true;
  if (messageType === 'audio' || messageType === 'file' || messageType === 'document') {
    return false;
  }
  return true;
}

function mapMessageRow(
  row: Record<string, unknown>,
  profileMap: Map<string, ProfileSummary>,
  currentUserId?: string,
  viewerRoleHint?: 'client' | 'professional' | 'admin',
  participants: DirectChatParticipant[] = []
): DirectChatMessage {
  const createdISO = row.created_at ? String(row.created_at) : new Date().toISOString();
  const dt = new Date(createdISO);
  const hhmm = Number.isNaN(dt.getTime())
    ? formatNowHHMM()
    : dt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

  const conversationId = String(row.conversation_id ?? '');
  const senderId = row.sender_id ? String(row.sender_id) : undefined;
  const profile = senderId ? profileMap.get(senderId) : undefined;
  const participant = senderId
    ? participants.find((p) => p.profileId === senderId)
    : undefined;

  let senderRole: DirectChatMessage['senderRole'] =
    profile?.role ?? participant?.role ?? 'client';

  if (!profile?.role && !participant?.role && currentUserId && senderId) {
    if (senderId === currentUserId) {
      senderRole = viewerRoleHint ?? 'client';
    } else if (viewerRoleHint === 'client') {
      senderRole = 'professional';
    } else {
      senderRole = 'client';
    }
  }

  const senderName =
    profile?.fullName?.trim() || participant?.fullName?.trim() || '';
  const senderAvatar =
    profile?.avatarUrl?.trim() || participant?.avatarUrl?.trim() || '';

  const mediaUrl = row.media_url ? String(row.media_url) : undefined;
  const messageType = row.message_type
    ? String(row.message_type)
    : mediaUrl
    ? 'image'
    : 'text';

  let readAt: string | undefined;
  if (currentUserId && senderId === currentUserId) {
    const otherRead = participants.find(
      (p) =>
        p.profileId !== currentUserId &&
        p.lastReadAtISO &&
        new Date(p.lastReadAtISO).getTime() >= dt.getTime()
    );
    if (otherRead?.lastReadAtISO) {
      readAt = otherRead.lastReadAtISO;
    }
  } else if (currentUserId) {
    const selfPart = participants.find((p) => p.profileId === currentUserId);
    if (
      selfPart?.lastReadAtISO &&
      new Date(selfPart.lastReadAtISO).getTime() >= dt.getTime()
    ) {
      readAt = selfPart.lastReadAtISO;
    }
  }

  return {
    id: String(row.id),
    threadId: conversationId,
    conversationId,
    senderId,
    senderRole,
    senderName,
    senderAvatar,
    text: row.body != null ? String(row.body) : '',
    messageType,
    mediaUrl,
    timestamp: hhmm,
    createdAtISO: createdISO,
    editedAtISO: row.edited_at ? String(row.edited_at) : undefined,
    deletedAtISO: row.deleted_at ? String(row.deleted_at) : undefined,
    imagePreview: isImageMediaUrl(mediaUrl, messageType) ? mediaUrl : undefined,
    readAt,
  };
}

async function fetchProfilesMap(
  client: SupabaseClient,
  profileIds: string[]
): Promise<Map<string, ProfileSummary>> {
  const map = new Map<string, ProfileSummary>();
  const uniqueIds = Array.from(new Set(profileIds.filter((id) => isValidUUID(id))));
  if (uniqueIds.length === 0) return map;

  try {
    const { data, error } = await client
      .from('profiles')
      .select('id, full_name, avatar_url, role')
      .in('id', uniqueIds);

    if (!error && data) {
      for (const row of data) {
        const id = String(row.id);
        map.set(id, {
          id,
          fullName: row.full_name ? String(row.full_name) : undefined,
          avatarUrl: row.avatar_url ? String(row.avatar_url) : undefined,
          role: normalizeRole(row.role),
        });
      }
    }
  } catch {
    // Profiles lookup can be constrained by RLS; callers must handle absent fields gracefully.
  }

  return map;
}

async function fetchParticipantsForConversations(
  client: SupabaseClient,
  conversationIds: string[]
): Promise<{
  ok: true;
  participantsByConv: Map<string, DirectChatParticipant[]>;
  profileMap: Map<string, ProfileSummary>;
} | {
  ok: false;
  code: ReturnType<typeof mapSupabaseError>['code'];
  message: string;
}> {
  const participantsByConv = new Map<string, DirectChatParticipant[]>();
  const profileMap = new Map<string, ProfileSummary>();
  if (conversationIds.length === 0) {
    return { ok: true, participantsByConv, profileMap };
  }

  let participantRows: Record<string, unknown>[] = [];
  const joinedRes = await client
    .from('conversation_participants')
    .select(
      'conversation_id, profile_id, joined_at, last_read_at, profiles(id, full_name, avatar_url, role)'
    )
    .in('conversation_id', conversationIds);

  if (!joinedRes.error && joinedRes.data) {
    participantRows = joinedRes.data as Record<string, unknown>[];
  } else {
    const plainRes = await client
      .from('conversation_participants')
      .select('conversation_id, profile_id, joined_at, last_read_at')
      .in('conversation_id', conversationIds);

    if (plainRes.error) {
      const mapped = mapSupabaseError(plainRes.error);
      return { ok: false, code: mapped.code, message: mapped.message };
    }
    participantRows = (plainRes.data ?? []) as Record<string, unknown>[];
  }

  const missingProfileIds: string[] = [];

  for (const row of participantRows) {
    const convId = String(row.conversation_id ?? '');
    const profileId = String(row.profile_id ?? '');
    if (!convId || !profileId) continue;

    const joined = extractJoinedProfile(row.profiles);
    if (joined) {
      profileMap.set(profileId, {
        id: profileId,
        fullName: joined.full_name ? String(joined.full_name) : undefined,
        avatarUrl: joined.avatar_url ? String(joined.avatar_url) : undefined,
        role: normalizeRole(joined.role),
      });
    } else if (!profileMap.has(profileId)) {
      missingProfileIds.push(profileId);
    }

    const list = participantsByConv.get(convId) ?? [];
    list.push({
      conversationId: convId,
      profileId,
      fullName: joined?.full_name ? String(joined.full_name) : undefined,
      avatarUrl: joined?.avatar_url ? String(joined.avatar_url) : undefined,
      role: normalizeRole(joined?.role),
      joinedAtISO: row.joined_at ? String(row.joined_at) : undefined,
      lastReadAtISO: row.last_read_at ? String(row.last_read_at) : null,
    });
    participantsByConv.set(convId, list);
  }

  if (missingProfileIds.length > 0) {
    const fetched = await fetchProfilesMap(client, missingProfileIds);
    for (const [id, summary] of fetched.entries()) {
      profileMap.set(id, summary);
    }
    for (const list of participantsByConv.values()) {
      for (const p of list) {
        const prof = profileMap.get(p.profileId);
        if (prof) {
          p.fullName = p.fullName || prof.fullName;
          p.avatarUrl = p.avatarUrl || prof.avatarUrl;
          p.role = p.role || prof.role;
        }
      }
    }
  }

  return { ok: true, participantsByConv, profileMap };
}

async function fetchEntityIdMapsByProfile(
  client: SupabaseClient,
  profileIds: string[]
): Promise<{
  profileToClientId: Map<string, string>;
  profileToProfId: Map<string, string>;
}> {
  const profileToClientId = new Map<string, string>();
  const profileToProfId = new Map<string, string>();
  const uniqueIds = Array.from(new Set(profileIds.filter((id) => isValidUUID(id))));
  if (uniqueIds.length === 0) {
    return { profileToClientId, profileToProfId };
  }

  try {
    const [cliRes, proRes] = await Promise.all([
      client.from('clients').select('id, profile_id').in('profile_id', uniqueIds),
      client.from('professionals').select('id, profile_id').in('profile_id', uniqueIds),
    ]);

    if (!cliRes.error && cliRes.data) {
      for (const row of cliRes.data) {
        if (row.profile_id) {
          profileToClientId.set(String(row.profile_id), String(row.id));
        }
      }
    }
    if (!proRes.error && proRes.data) {
      for (const row of proRes.data) {
        if (row.profile_id) {
          profileToProfId.set(String(row.profile_id), String(row.id));
        }
      }
    }
  } catch {
    // Non-fatal: fallback uses profile_id directly when table RLS restricts lookup.
  }

  return { profileToClientId, profileToProfId };
}

function countUnreadMessagesForParticipant(
  messages: DirectChatMessage[],
  participant?: DirectChatParticipant
): number {
  if (!participant) return 0;
  const lastReadMs = participant.lastReadAtISO
    ? new Date(participant.lastReadAtISO).getTime()
    : 0;

  return messages.filter((msg) => {
    if (msg.deletedAtISO) return false;
    if (msg.senderId === participant.profileId) return false;
    if (!participant.lastReadAtISO || Number.isNaN(lastReadMs)) return true;
    const msgMs = msg.createdAtISO ? new Date(msg.createdAtISO).getTime() : 0;
    return msgMs > lastReadMs;
  }).length;
}

function buildThreadModel(params: {
  convRow: Record<string, unknown>;
  participants: DirectChatParticipant[];
  messages: DirectChatMessage[];
  profileMap: Map<string, ProfileSummary>;
  profileToClientId: Map<string, string>;
  profileToProfId: Map<string, string>;
  currentUserId?: string;
  viewerRoleHint?: 'client' | 'professional' | 'admin';
}): DirectChatThread {
  const convId = String(params.convRow.id);
  const title = params.convRow.title ? String(params.convRow.title) : '';
  const createdBy = params.convRow.created_by
    ? String(params.convRow.created_by)
    : undefined;
  const createdAtISO = params.convRow.created_at
    ? String(params.convRow.created_at)
    : undefined;

  let clientPart = params.participants.find(
    (p) => p.role === 'client' || params.profileToClientId.has(p.profileId)
  );
  let profPart = params.participants.find(
    (p) =>
      p.role === 'professional' ||
      p.role === 'admin' ||
      params.profileToProfId.has(p.profileId)
  );

  if (!clientPart || !profPart) {
    const selfPart = params.currentUserId
      ? params.participants.find((p) => p.profileId === params.currentUserId)
      : undefined;
    const otherPart = params.currentUserId
      ? params.participants.find((p) => p.profileId !== params.currentUserId)
      : undefined;

    if (params.viewerRoleHint === 'client') {
      if (!clientPart && selfPart) clientPart = selfPart;
      if (!profPart && otherPart) profPart = otherPart;
    } else if (params.viewerRoleHint === 'professional' || params.viewerRoleHint === 'admin') {
      if (!profPart && selfPart) profPart = selfPart;
      if (!clientPart && otherPart) clientPart = otherPart;
    }
  }

  const clientProfileId = clientPart?.profileId;
  const professionalProfileId = profPart?.profileId;

  const clientProfile = clientProfileId
    ? params.profileMap.get(clientProfileId)
    : undefined;
  const profProfile = professionalProfileId
    ? params.profileMap.get(professionalProfileId)
    : undefined;

  const clientId =
    (clientProfileId && params.profileToClientId.get(clientProfileId)) ||
    clientProfileId ||
    '';
  const professionalId =
    (professionalProfileId && params.profileToProfId.get(professionalProfileId)) ||
    professionalProfileId ||
    '';

  const latestMsgISO =
    params.messages.length > 0
      ? params.messages[params.messages.length - 1].createdAtISO
      : undefined;

  return {
    id: convId,
    title: title || undefined,
    createdBy,
    createdAtISO,
    clientId,
    clientProfileId,
    clientName: clientProfile?.fullName || clientPart?.fullName || undefined,
    clientAvatar: clientProfile?.avatarUrl || clientPart?.avatarUrl || undefined,
    professionalId,
    professionalProfileId,
    professionalName: profProfile?.fullName || profPart?.fullName || undefined,
    professionalAvatar: profProfile?.avatarUrl || profPart?.avatarUrl || undefined,
    subject: title || 'Atendimento direto',
    unreadForClient: countUnreadMessagesForParticipant(params.messages, clientPart),
    unreadForProfessional: countUnreadMessagesForParticipant(params.messages, profPart),
    updatedAtISO: latestMsgISO || createdAtISO,
    participants: params.participants,
    messages: params.messages,
  };
}

export async function fetchChatThreads(
  options?: FetchChatThreadsOptions
): Promise<ServiceResult<DirectChatThread[]>> {
  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const { data: authData, error: authErr } = await sb.client.auth.getUser();
    if (authErr || !authData.user?.id) {
      return errResult(
        'UNAUTHORIZED',
        'Sessão autenticada necessária para carregar conversas.'
      );
    }

    const currentUserId = options?.viewerProfileId || authData.user.id;
    const viewerRoleHint = options?.viewerRole;

    const { data: convRows, error: convErr } = await sb.client
      .from('conversations')
      .select('id, title, created_by, created_at')
      .order('created_at', { ascending: false })
      .limit(100);

    if (convErr) {
      const mapped = mapSupabaseError(convErr);
      return errResult(mapped.code, mapped.message);
    }

    if (!convRows || convRows.length === 0) {
      return okResult([]);
    }

    const conversationIds = convRows.map((c) => String(c.id));

    const [participantsRes, messagesRes] = await Promise.all([
      fetchParticipantsForConversations(sb.client, conversationIds),
      sb.client
        .from('messages')
        .select(
          'id, conversation_id, sender_id, body, message_type, media_url, edited_at, deleted_at, created_at'
        )
        .in('conversation_id', conversationIds)
        .is('deleted_at', null)
        .order('created_at', { ascending: true })
        .limit(1000),
    ]);

    if (!participantsRes.ok) {
      return errResult(participantsRes.code, participantsRes.message);
    }

    if (messagesRes.error) {
      const mapped = mapSupabaseError(messagesRes.error);
      return errResult(mapped.code, mapped.message);
    }

    const { participantsByConv, profileMap } = participantsRes;
    const msgRows = (messagesRes.data ?? []) as Record<string, unknown>[];

    const unknownSenderIds: string[] = [];
    for (const row of msgRows) {
      const sid = row.sender_id ? String(row.sender_id) : '';
      if (sid && !profileMap.has(sid)) {
        unknownSenderIds.push(sid);
      }
    }

    if (unknownSenderIds.length > 0) {
      const extraProfiles = await fetchProfilesMap(sb.client, unknownSenderIds);
      for (const [id, summary] of extraProfiles.entries()) {
        profileMap.set(id, summary);
      }
    }

    const allProfileIds = Array.from(profileMap.keys());
    for (const list of participantsByConv.values()) {
      for (const p of list) {
        if (!allProfileIds.includes(p.profileId)) allProfileIds.push(p.profileId);
      }
    }

    const { profileToClientId, profileToProfId } = await fetchEntityIdMapsByProfile(
      sb.client,
      allProfileIds
    );

    const messagesByConv = new Map<string, DirectChatMessage[]>();
    for (const row of msgRows) {
      const convId = String(row.conversation_id ?? '');
      if (!convId) continue;
      const msg = mapMessageRow(
        row,
        profileMap,
        currentUserId,
        viewerRoleHint,
        participantsByConv.get(convId) ?? []
      );
      const bucket = messagesByConv.get(convId) ?? [];
      bucket.push(msg);
      messagesByConv.set(convId, bucket);
    }

    const threads = convRows.map((conv) => {
      const convId = String(conv.id);
      return buildThreadModel({
        convRow: conv as Record<string, unknown>,
        participants: participantsByConv.get(convId) ?? [],
        messages: messagesByConv.get(convId) ?? [],
        profileMap,
        profileToClientId,
        profileToProfId,
        currentUserId,
        viewerRoleHint,
      });
    });

    threads.sort((a, b) => {
      const ta = a.updatedAtISO ? new Date(a.updatedAtISO).getTime() : 0;
      const tb = b.updatedAtISO ? new Date(b.updatedAtISO).getTime() : 0;
      return tb - ta;
    });

    return okResult(threads);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao carregar conversas: ${msg}`);
  }
}

async function resolveProfileIdFromTable(
  client: SupabaseClient,
  table: 'clients' | 'professionals',
  entityOrProfileId?: string
): Promise<string | null> {
  if (!entityOrProfileId || !isValidUUID(entityOrProfileId)) return null;

  try {
    const byIdRes = await client
      .from(table)
      .select('id, profile_id')
      .eq('id', entityOrProfileId)
      .maybeSingle();

    if (!byIdRes.error && byIdRes.data?.profile_id) {
      return String(byIdRes.data.profile_id);
    }

    const byProfileRes = await client
      .from(table)
      .select('id, profile_id')
      .eq('profile_id', entityOrProfileId)
      .maybeSingle();

    if (!byProfileRes.error && byProfileRes.data?.profile_id) {
      return String(byProfileRes.data.profile_id);
    }
  } catch {
    // Ignore table lookup failures; caller evaluates null cleanly.
  }

  return null;
}

export async function createOrGetChatThread(params: {
  clientId?: string;
  clientProfileId?: string;
  professionalId?: string;
  professionalProfileId?: string;
  subject: string;
}): Promise<ServiceResult<DirectChatThread>> {
  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const { data: authData, error: authErr } = await sb.client.auth.getUser();
    const currentUserId = authData.user?.id;
    if (authErr || !currentUserId) {
      return errResult(
        'UNAUTHORIZED',
        'Sessão autenticada necessária para iniciar conversa.'
      );
    }

    let resolvedClientProfileId =
      params.clientProfileId && isValidUUID(params.clientProfileId)
        ? params.clientProfileId
        : await resolveProfileIdFromTable(sb.client, 'clients', params.clientId);

    let resolvedProfProfileId =
      params.professionalProfileId && isValidUUID(params.professionalProfileId)
        ? params.professionalProfileId
        : await resolveProfileIdFromTable(
            sb.client,
            'professionals',
            params.professionalId
          );

    if (!resolvedClientProfileId && !resolvedProfProfileId) {
      return errResult(
        'INVALID_INPUT',
        'Identificadores de perfil dos participantes (profile_id) não localizados para iniciar conversa.'
      );
    }

    if (!resolvedClientProfileId && params.clientId && isValidUUID(params.clientId)) {
      const profileCheck = await fetchProfilesMap(sb.client, [params.clientId]);
      if (profileCheck.has(params.clientId)) {
        resolvedClientProfileId = params.clientId;
      }
    }

    if (
      !resolvedProfProfileId &&
      params.professionalId &&
      isValidUUID(params.professionalId)
    ) {
      const profileCheck = await fetchProfilesMap(sb.client, [params.professionalId]);
      if (profileCheck.has(params.professionalId)) {
        resolvedProfProfileId = params.professionalId;
      }
    }

    if (!resolvedClientProfileId || !resolvedProfProfileId) {
      return errResult(
        'INVALID_INPUT',
        'Ambos os participantes precisam ter perfil autenticado vinculado (profile_id) no banco para abrir conversa.'
      );
    }

    const otherProfileId =
      currentUserId === resolvedClientProfileId
        ? resolvedProfProfileId
        : resolvedClientProfileId;

    const viewerRoleHint: 'client' | 'professional' =
      currentUserId === resolvedClientProfileId ? 'client' : 'professional';

    // Check existing conversations for the current user
    const { data: myParticipantRows, error: myPartErr } = await sb.client
      .from('conversation_participants')
      .select('conversation_id')
      .eq('profile_id', currentUserId)
      .limit(100);

    if (myPartErr) {
      const mapped = mapSupabaseError(myPartErr);
      return errResult(mapped.code, mapped.message);
    }

    const myConvIds = (myParticipantRows ?? []).map((r) => String(r.conversation_id));
    if (myConvIds.length > 0) {
      const participantsRes = await fetchParticipantsForConversations(
        sb.client,
        myConvIds
      );
      if (!participantsRes.ok) {
        return errResult(participantsRes.code, participantsRes.message);
      }

      const matchingConvIds: string[] = [];
      for (const [convId, list] of participantsRes.participantsByConv.entries()) {
        const hasSelf = list.some((p) => p.profileId === currentUserId);
        const hasOther = list.some((p) => p.profileId === otherProfileId);
        if (hasSelf && hasOther) {
          matchingConvIds.push(convId);
        }
      }

      // Prefer 2-participant 1:1 conversation if multiple exist
      const existingConvId =
        matchingConvIds.find(
          (id) => (participantsRes.participantsByConv.get(id)?.length ?? 0) === 2
        ) ?? matchingConvIds[0];

      if (existingConvId) {
        const [convRes, msgRes, entityMaps] = await Promise.all([
          sb.client
            .from('conversations')
            .select('id, title, created_by, created_at')
            .eq('id', existingConvId)
            .single(),
          sb.client
            .from('messages')
            .select(
              'id, conversation_id, sender_id, body, message_type, media_url, edited_at, deleted_at, created_at'
            )
            .eq('conversation_id', existingConvId)
            .is('deleted_at', null)
            .order('created_at', { ascending: true })
            .limit(1000),
          fetchEntityIdMapsByProfile(sb.client, [
            resolvedClientProfileId,
            resolvedProfProfileId,
          ]),
        ]);

        if (convRes.error) {
          const mapped = mapSupabaseError(convRes.error);
          return errResult(mapped.code, mapped.message);
        }
        if (msgRes.error) {
          const mapped = mapSupabaseError(msgRes.error);
          return errResult(mapped.code, mapped.message);
        }

        const participants =
          participantsRes.participantsByConv.get(existingConvId) ?? [];
        const messages = (msgRes.data ?? []).map((row) =>
          mapMessageRow(
            row as Record<string, unknown>,
            participantsRes.profileMap,
            currentUserId,
            viewerRoleHint,
            participants
          )
        );

        return okResult(
          buildThreadModel({
            convRow: convRes.data as Record<string, unknown>,
            participants,
            messages,
            profileMap: participantsRes.profileMap,
            profileToClientId: entityMaps.profileToClientId,
            profileToProfId: entityMaps.profileToProfId,
            currentUserId,
            viewerRoleHint,
          })
        );
      }
    }

    // Create new conversation + participants using generated UUID so SELECT RLS requiring participant row doesn't block INSERT
    const newConvId = generateUUID();
    const title = params.subject.trim() || 'Atendimento direto';

    const { error: convInsertErr } = await sb.client.from('conversations').insert({
      id: newConvId,
      title,
      created_by: currentUserId,
    });

    if (convInsertErr) {
      const mapped = mapSupabaseError(convInsertErr);
      return errResult(mapped.code, mapped.message);
    }

    const participantInserts =
      otherProfileId !== currentUserId
        ? [
            { conversation_id: newConvId, profile_id: currentUserId },
            { conversation_id: newConvId, profile_id: otherProfileId },
          ]
        : [{ conversation_id: newConvId, profile_id: currentUserId }];

    const { error: partInsertErr } = await sb.client
      .from('conversation_participants')
      .insert(participantInserts);

    if (partInsertErr) {
      const mapped = mapSupabaseError(partInsertErr);
      return errResult(mapped.code, mapped.message);
    }

    const [convRes, participantsRes, entityMaps] = await Promise.all([
      sb.client
        .from('conversations')
        .select('id, title, created_by, created_at')
        .eq('id', newConvId)
        .single(),
      fetchParticipantsForConversations(sb.client, [newConvId]),
      fetchEntityIdMapsByProfile(sb.client, [
        resolvedClientProfileId,
        resolvedProfProfileId,
      ]),
    ]);

    if (convRes.error) {
      const mapped = mapSupabaseError(convRes.error);
      return errResult(mapped.code, mapped.message);
    }
    if (!participantsRes.ok) {
      return errResult(participantsRes.code, participantsRes.message);
    }

    return okResult(
      buildThreadModel({
        convRow: convRes.data as Record<string, unknown>,
        participants: participantsRes.participantsByConv.get(newConvId) ?? [],
        messages: [],
        profileMap: participantsRes.profileMap,
        profileToClientId: entityMaps.profileToClientId,
        profileToProfId: entityMaps.profileToProfId,
        currentUserId,
        viewerRoleHint,
      })
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao abrir conversa: ${msg}`);
  }
}

export async function sendChatMessageRecord(params: {
  conversationId?: string;
  threadId?: string;
  text: string;
  messageType?: string;
  mediaUrl?: string;
}): Promise<ServiceResult<DirectChatMessage>> {
  const conversationId = params.conversationId || params.threadId || '';
  const trimmedText = params.text.trim();

  if (!trimmedText && !params.mediaUrl) {
    return errResult('INVALID_INPUT', 'Escreva uma mensagem ou anexe uma mídia.');
  }
  if (trimmedText.length > 4000) {
    return errResult('INVALID_INPUT', 'A mensagem excede o limite de 4.000 caracteres.');
  }
  if (!isValidUUID(conversationId)) {
    return errResult('INVALID_INPUT', 'Identificador da conversa inválido.');
  }

  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const { data: authData, error: authErr } = await sb.client.auth.getUser();
    const senderId = authData.user?.id;
    if (authErr || !senderId) {
      return errResult('UNAUTHORIZED', 'Faça login para enviar mensagens.');
    }

    const resolvedType =
      params.messageType?.trim() || (params.mediaUrl ? 'image' : 'text');

    const { data, error } = await sb.client
      .from('messages')
      .insert({
        conversation_id: conversationId,
        sender_id: senderId,
        body: trimmedText,
        message_type: resolvedType,
        media_url: params.mediaUrl || null,
      })
      .select(
        'id, conversation_id, sender_id, body, message_type, media_url, edited_at, deleted_at, created_at'
      )
      .single();

    if (error) {
      const mapped = mapSupabaseError(error);
      return errResult(mapped.code, mapped.message);
    }

    // Best-effort update of sender's own last_read_at
    const nowIso = data.created_at ? String(data.created_at) : new Date().toISOString();
    void sb.client
      .from('conversation_participants')
      .update({ last_read_at: nowIso })
      .eq('conversation_id', conversationId)
      .eq('profile_id', senderId);

    const profileMap = await fetchProfilesMap(sb.client, [senderId]);
    return okResult(
      mapMessageRow(
        data as Record<string, unknown>,
        profileMap,
        senderId,
        profileMap.get(senderId)?.role
      )
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao enviar mensagem: ${msg}`);
  }
}

export async function markChatThreadReadRecord(
  conversationId: string
): Promise<ServiceResult<void>> {
  if (!isValidUUID(conversationId)) {
    return errResult('INVALID_INPUT', 'Identificador da conversa inválido.');
  }

  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const { data: authData, error: authErr } = await sb.client.auth.getUser();
    const uid = authData.user?.id;
    if (authErr || !uid) {
      return errResult('UNAUTHORIZED', 'Sessão autenticada necessária.');
    }

    const nowIso = new Date().toISOString();
    const { error } = await sb.client
      .from('conversation_participants')
      .update({ last_read_at: nowIso })
      .eq('conversation_id', conversationId)
      .eq('profile_id', uid);

    if (error) {
      const mapped = mapSupabaseError(error);
      return errResult(mapped.code, mapped.message);
    }

    return okResult(undefined);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao marcar mensagens como lidas: ${msg}`);
  }
}

export function subscribeToChatMessages(
  onEvent: (event: ChatRealtimeEvent) => void,
  options?: {
    viewerProfileId?: string;
    viewerRole?: 'client' | 'professional' | 'admin';
  }
): (() => void) | null {
  const sb = requireSupabase();
  if (!sb.ok) return null;

  const emptyProfileMap = new Map<string, ProfileSummary>();

  const channel: RealtimeChannel = sb.client
    .channel('salao_lili_messages')
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'messages' },
      (payload) => {
        if (payload.new) {
          onEvent({
            type: 'INSERT',
            message: mapMessageRow(
              payload.new as Record<string, unknown>,
              emptyProfileMap,
              options?.viewerProfileId,
              options?.viewerRole
            ),
          });
        }
      }
    )
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'messages' },
      (payload) => {
        if (payload.new) {
          onEvent({
            type: 'UPDATE',
            message: mapMessageRow(
              payload.new as Record<string, unknown>,
              emptyProfileMap,
              options?.viewerProfileId,
              options?.viewerRole
            ),
          });
        }
      }
    )
    .subscribe();

  return () => {
    void sb.client.removeChannel(channel);
  };
}
