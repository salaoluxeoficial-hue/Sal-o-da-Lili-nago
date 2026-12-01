import { ProfessionalProfile, ProfessionalStatus } from '../types/salon';
import {
  ServiceResult,
  errResult,
  isValidUUID,
  mapSupabaseError,
  okResult,
  requireSupabase,
} from './supabaseHelpers';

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

function mapProfessionalRow(row: Record<string, unknown>): ProfessionalProfile {
  const joinedProfile = extractJoinedProfile(row.profiles);
  const ownerId = row.profile_id
    ? String(row.profile_id)
    : row.user_id
    ? String(row.user_id)
    : joinedProfile?.id
    ? String(joinedProfile.id)
    : undefined;
  const specialties = Array.isArray(row.specialties) ? row.specialties.map(String) : [];
  const resolvedName = String(
    row.display_name || joinedProfile?.full_name || row.name || ''
  );
  const resolvedRole = String(row.role_title || specialties[0] || '');
  const resolvedAvatar = String(row.avatar_url || joinedProfile?.avatar_url || '');
  const resolvedIsActive =
    joinedProfile !== null && joinedProfile.is_active !== undefined
      ? joinedProfile.is_active === true
      : typeof row.is_active === 'boolean'
      ? row.is_active
      : row.from_public_rpc === true;

  return {
    id: String(row.id),
    profileId: ownerId,
    userId: ownerId,
    name: resolvedName,
    role: resolvedRole,
    avatar: resolvedAvatar,
    avatarAdjustment: (row.avatar_adjustment as ProfessionalProfile['avatarAdjustment']) ?? {
      position: 'center',
      fit: 'cover',
    },
    bannerImage: row.banner_url ? String(row.banner_url) : undefined,
    bannerAdjustment: (row.banner_adjustment as ProfessionalProfile['bannerAdjustment']) ?? {
      position: 'center',
      fit: 'cover',
    },
    portfolio: Array.isArray(row.portfolio)
      ? (row.portfolio as ProfessionalProfile['portfolio'])
      : [],
    phone: String(row.phone || joinedProfile?.phone || ''),
    email: String(row.email || ''),
    status: (row.status as ProfessionalStatus) || 'Disponível',
    specialties,
    services: Array.isArray(row.services)
      ? (row.services as ProfessionalProfile['services'])
      : [],
    workHoursSummary: String(row.work_hours_summary || 'Terça a Sábado · 10:00 – 19:00'),
    schedule: Array.isArray(row.schedule)
      ? (row.schedule as ProfessionalProfile['schedule'])
      : [],
    commissionRate: Number(row.commission_rate ?? 40),
    monthlyRevenueDemo: 0, // Calculado dinamicamente a partir dos agendamentos/pagamentos reais
    monthlyGoalDemo: Number(row.monthly_goal ?? 10000),
    appointmentsCount: 0, // Calculado dinamicamente a partir dos agendamentos reais
    rating: Number(row.rating ?? 5),
    bio: String(row.bio || ''),
    isActive: resolvedIsActive,
  };
}

const REAL_PUBLIC_PROFESSIONAL_SELECT_WITH_PROFILE =
  'id, profile_id, display_name, specialties, bio, created_at, updated_at, profiles(id, full_name, avatar_url, is_active)';

const REAL_PROFESSIONAL_SELECT_WITH_PROFILE =
  'id, profile_id, display_name, specialties, bio, created_at, updated_at, profiles(id, full_name, avatar_url, phone, is_active)';

const REAL_PUBLIC_PROFESSIONAL_SELECT =
  'id, profile_id, display_name, specialties, bio, created_at, updated_at';

function isMissingRpcError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  const code = String(err.code ?? '').toUpperCase();
  const msg = String(err.message ?? '').toLowerCase();
  return (
    code === 'PGRST202' ||
    code === '42883' ||
    msg.includes('could not find the function') ||
    msg.includes('does not exist')
  );
}

export async function fetchPublicProfessionals(): Promise<ServiceResult<ProfessionalProfile[]>> {
  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const rpcRes = await sb.client.rpc('list_public_professionals');

    if (!rpcRes.error) {
      const rows = Array.isArray(rpcRes.data) ? rpcRes.data : [];
      return okResult(
        rows.map((r) =>
          mapProfessionalRow({
            ...(r as Record<string, unknown>),
            from_public_rpc: true,
          })
        )
      );
    }

    if (!isMissingRpcError(rpcRes.error)) {
      const mapped = mapSupabaseError(rpcRes.error);
      return errResult(mapped.code, mapped.message);
    }

    // Fallback seguro apenas enquanto a migration da RPC não estiver aplicada no banco remoto
    const joinedRes = await sb.client
      .from('professionals')
      .select(REAL_PUBLIC_PROFESSIONAL_SELECT_WITH_PROFILE)
      .order('display_name', { ascending: true })
      .limit(100);

    if (!joinedRes.error) {
      return okResult(
        (joinedRes.data ?? [])
          .map((r) => mapProfessionalRow(r as Record<string, unknown>))
          .filter((p) => p.isActive)
      );
    }

    const mapped = mapSupabaseError(joinedRes.error);
    return errResult(mapped.code, mapped.message);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao carregar equipe ativa: ${msg}`);
  }
}

export async function fetchProfessionals(): Promise<ServiceResult<ProfessionalProfile[]>> {
  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const joinedRes = await sb.client
      .from('professionals')
      .select(REAL_PROFESSIONAL_SELECT_WITH_PROFILE)
      .order('display_name', { ascending: true })
      .limit(100);

    if (!joinedRes.error) {
      return okResult(
        (joinedRes.data ?? []).map((r) => mapProfessionalRow(r as Record<string, unknown>))
      );
    }

    // Fallback sem join em profiles caso RLS restrinja a relação embutida
    const directRes = await sb.client
      .from('professionals')
      .select(REAL_PUBLIC_PROFESSIONAL_SELECT)
      .order('display_name', { ascending: true })
      .limit(100);

    if (!directRes.error) {
      return okResult(
        (directRes.data ?? []).map((r) => mapProfessionalRow(r as Record<string, unknown>))
      );
    }

    const mapped = mapSupabaseError(directRes.error);
    return errResult(mapped.code, mapped.message);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao carregar equipe: ${msg}`);
  }
}

/**
 * @deprecated O fluxo oficial de cadastro cria conta Auth, profile e registro em
 * public.professionals de forma segura via Edge Function `admin-create-professional`.
 * Use `createProfessionalViaEdgeFunction`.
 */
export async function createProfessionalRecord(
  _prof: Omit<ProfessionalProfile, 'id'>
): Promise<ServiceResult<ProfessionalProfile>> {
  return errResult(
    'FORBIDDEN',
    'Cadastro direto na tabela professionals desativado: utilize a Edge Function oficial admin-create-professional (createProfessionalViaEdgeFunction).'
  );
}

export async function createProfessionalViaEdgeFunction(
  prof: Omit<ProfessionalProfile, 'id'> & { password?: string }
): Promise<ServiceResult<ProfessionalProfile>> {
  if (!prof.name.trim()) {
    return errResult('INVALID_INPUT', 'Informe o nome completo do profissional.');
  }
  if (!prof.email || !prof.email.trim()) {
    return errResult('INVALID_INPUT', 'Informe o e-mail de acesso do profissional.');
  }
  if (!prof.password || prof.password.length < 6) {
    return errResult('INVALID_INPUT', 'A senha de acesso deve ter pelo menos 6 caracteres.');
  }

  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const sessionRes = await sb.client.auth.getSession();
    const token = sessionRes.data?.session?.access_token;
    if (!token) {
      return errResult(
        'UNAUTHORIZED',
        'Sessão expirada ou não autenticado. Faça login novamente como administrador.'
      );
    }

    const primarySpecialty =
      (prof.specialties && prof.specialties.length > 0 ? prof.specialties[0] : prof.role) ||
      'Especialista';

    const { data, error } = await sb.client.functions.invoke('admin-create-professional', {
      body: {
        fullName: prof.name.trim(),
        email: prof.email.trim().toLowerCase(),
        password: prof.password,
        specialties: [primarySpecialty],
      },
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (error) {
      let rawMsg = error.message || '';
      try {
        if ('context' in error && error.context && typeof (error.context as any).json === 'function') {
          const bodyJson = await (error.context as any).json();
          if (bodyJson && (bodyJson.error || bodyJson.message)) {
            rawMsg = bodyJson.error || bodyJson.message;
          }
        }
      } catch {
        // ignore
      }

      const lower = rawMsg.toLowerCase();
      if (
        lower.includes('duplicate') ||
        lower.includes('already exists') ||
        lower.includes('already registered') ||
        lower.includes('já cadastrado') ||
        lower.includes('user already')
      ) {
        return errResult('CONFLICT', 'Este e-mail já está cadastrado no sistema.');
      }
      if (
        lower.includes('unauthorized') ||
        lower.includes('jwt') ||
        lower.includes('sessão expirada') ||
        lower.includes('expired') ||
        lower.includes('401')
      ) {
        return errResult(
          'UNAUTHORIZED',
          'Sessão expirada ou inválida. Faça login novamente como administrador.'
        );
      }
      if (
        lower.includes('forbidden') ||
        lower.includes('permission') ||
        lower.includes('not an admin') ||
        lower.includes('somente administrador') ||
        lower.includes('403')
      ) {
        return errResult(
          'FORBIDDEN',
          'Acesso negado: apenas administradores ativos podem cadastrar novos profissionais.'
        );
      }
      if (
        lower.includes('failed to fetch') ||
        lower.includes('network') ||
        lower.includes('timeout')
      ) {
        return errResult('CONNECTION_ERROR', 'Falha de comunicação com a Edge Function do Supabase.');
      }

      if (
        lower.includes('rate limit') ||
        lower.includes('rate_limit') ||
        lower.includes('over_email_send_rate_limit') ||
        lower.includes('email rate limit exceeded') ||
        lower.includes('too many requests') ||
        lower.includes('429')
      ) {
        return errResult(
          'RATE_LIMITED',
          'Limite de envio de e-mails atingido pelo Supabase ("email rate limit exceeded"). O serviço de e-mail padrão do Supabase possui cota restrita de 3 a 4 envios por hora. Aguarde alguns minutos antes de tentar novamente ou configure um provedor SMTP próprio (ex: Resend, SendGrid) no painel do Supabase.'
        );
      }

      return errResult('UNKNOWN_ERROR', rawMsg || 'Erro ao processar criação do profissional na Edge Function.');
    }

    if (data && typeof data === 'object' && ('error' in data || 'errorMessage' in data)) {
      const errTxt = String((data as any).error || (data as any).errorMessage);
      const lower = errTxt.toLowerCase();
      if (
        lower.includes('rate limit') ||
        lower.includes('rate_limit') ||
        lower.includes('over_email_send_rate_limit') ||
        lower.includes('email rate limit exceeded') ||
        lower.includes('too many requests') ||
        lower.includes('429')
      ) {
        return errResult(
          'RATE_LIMITED',
          'Limite de envio de e-mails atingido pelo Supabase ("email rate limit exceeded"). O serviço de e-mail padrão do Supabase possui cota restrita de 3 a 4 envios por hora. Aguarde alguns minutos antes de tentar novamente ou configure um provedor SMTP próprio (ex: Resend, SendGrid) no painel do Supabase.'
        );
      }
      if (lower.includes('duplicate') || lower.includes('already') || lower.includes('já cadastrado')) {
        return errResult('CONFLICT', 'Este e-mail já está cadastrado no sistema.');
      }
      if (lower.includes('unauthorized') || lower.includes('jwt') || lower.includes('401')) {
        return errResult('UNAUTHORIZED', 'Sessão expirada. Faça login novamente como administrador.');
      }
      if (lower.includes('forbidden') || lower.includes('admin') || lower.includes('403')) {
        return errResult('FORBIDDEN', 'Acesso negado: apenas administradores ativos podem cadastrar profissionais.');
      }
      return errResult('UNKNOWN_ERROR', errTxt);
    }

    const createdOwnerId =
      (data as any)?.professional?.profile_id ||
      (data as any)?.professional?.user_id ||
      (data as any)?.profileId ||
      (data as any)?.userId;

    const createdProf: ProfessionalProfile = {
      id: (data as any)?.professional?.id || (data as any)?.id || `p-${Date.now()}`,
      profileId: createdOwnerId,
      userId: createdOwnerId,
      name:
        (data as any)?.professional?.display_name ||
        (data as any)?.professional?.name ||
        prof.name.trim(),
      role: (data as any)?.professional?.role_title || prof.role.trim() || primarySpecialty,
      avatar: (data as any)?.professional?.avatar_url || prof.avatar || '',
      avatarAdjustment: prof.avatarAdjustment ?? { position: 'center', fit: 'cover' },
      bannerImage: prof.bannerImage,
      bannerAdjustment: prof.bannerAdjustment,
      portfolio: prof.portfolio ?? [],
      phone: (data as any)?.professional?.phone || prof.phone || '',
      email: (data as any)?.professional?.email || prof.email.trim().toLowerCase(),
      status: (data as any)?.professional?.status || prof.status || 'Disponível',
      specialties: (data as any)?.professional?.specialties || [primarySpecialty],
      services: prof.services ?? [],
      workHoursSummary: prof.workHoursSummary || 'Terça a Sábado · 10:00 – 19:00',
      schedule: prof.schedule ?? [],
      commissionRate: Number((data as any)?.professional?.commission_rate ?? prof.commissionRate ?? 40),
      monthlyRevenueDemo: 0,
      monthlyGoalDemo: prof.monthlyGoalDemo ?? 10000,
      appointmentsCount: 0,
      rating: 5,
      bio: (data as any)?.professional?.bio || prof.bio || '',
      isActive: true,
    };

    return okResult(createdProf, 'Profissional cadastrado com sucesso via Edge Function (admin-create-professional).');
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao cadastrar profissional: ${msg}`);
  }
}

function collectUnsupportedProfessionalFields(
  patch: Partial<ProfessionalProfile>
): string[] {
  const unsupported: string[] = [];
  if (patch.status !== undefined) unsupported.push('status');
  if (patch.role !== undefined) unsupported.push('role');
  if (patch.email !== undefined) unsupported.push('email');
  if (patch.avatarAdjustment !== undefined) unsupported.push('avatarAdjustment');
  if (patch.bannerImage !== undefined) unsupported.push('bannerImage');
  if (patch.bannerAdjustment !== undefined) unsupported.push('bannerAdjustment');
  if (patch.services !== undefined) unsupported.push('services');
  if (patch.portfolio !== undefined) unsupported.push('portfolio');
  if (patch.workHoursSummary !== undefined) unsupported.push('workHoursSummary');
  if (patch.schedule !== undefined) unsupported.push('schedule');
  if (patch.commissionRate !== undefined) unsupported.push('commissionRate');
  if (patch.monthlyGoalDemo !== undefined) unsupported.push('monthlyGoalDemo');
  if (patch.rating !== undefined) unsupported.push('rating');
  return unsupported;
}

export async function updateProfessionalRecord(
  profId: string,
  patch: Partial<ProfessionalProfile>,
  options?: { allowCommissionChange?: boolean; allowAdminFields?: boolean }
): Promise<ServiceResult<ProfessionalProfile>> {
  if (!isValidUUID(profId)) {
    return errResult('INVALID_INPUT', 'Identificador de profissional inválido.');
  }

  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const { data: authData, error: authErr } = await sb.client.auth.getUser();
    const callerUid = authData.user?.id;
    if (authErr || !callerUid) {
      return errResult(
        'UNAUTHORIZED',
        'Sessão autenticada obrigatória para atualizar dados profissionais.'
      );
    }

    const { data: callerProfile, error: callerErr } = await sb.client
      .from('profiles')
      .select('id, role, is_active')
      .eq('id', callerUid)
      .maybeSingle();

    if (callerErr) {
      const mapped = mapSupabaseError(callerErr);
      return errResult(mapped.code, mapped.message);
    }

    if (!callerProfile || callerProfile.is_active !== true) {
      return errResult(
        'FORBIDDEN',
        'Sua conta precisa estar ativa no sistema para realizar atualizações.'
      );
    }

    const callerRole = String(callerProfile.role ?? '').toLowerCase();
    const callerIsAdmin = callerRole === 'admin' || callerRole === 'master_admin';

    const { data: existingProf, error: existingErr } = await sb.client
      .from('professionals')
      .select('id, profile_id, display_name, specialties, bio')
      .eq('id', profId)
      .maybeSingle();

    if (existingErr) {
      const mapped = mapSupabaseError(existingErr);
      return errResult(mapped.code, mapped.message);
    }

    if (!existingProf) {
      return errResult(
        'NOT_FOUND',
        'Profissional não encontrado ou sem permissão de acesso.'
      );
    }

    const currentProfileId = existingProf.profile_id
      ? String(existingProf.profile_id)
      : undefined;

    if (!callerIsAdmin && currentProfileId !== callerUid) {
      return errResult(
        'FORBIDDEN',
        'Acesso negado: você só pode editar seu próprio cadastro profissional.'
      );
    }

    const adminOperationAllowed = callerIsAdmin && Boolean(options?.allowAdminFields);

    if (patch.isActive !== undefined && !adminOperationAllowed) {
      return errResult(
        'FORBIDDEN',
        'Apenas administradores ativos podem ativar ou desativar contas profissionais (profiles.is_active).'
      );
    }

    const requestedProfileId = patch.profileId ?? patch.userId;
    if (
      requestedProfileId !== undefined &&
      requestedProfileId !== currentProfileId &&
      !adminOperationAllowed
    ) {
      return errResult(
        'FORBIDDEN',
        'Apenas administradores ativos podem alterar o vínculo profile_id do profissional.'
      );
    }

    if (
      requestedProfileId !== undefined &&
      requestedProfileId !== currentProfileId &&
      !isValidUUID(requestedProfileId)
    ) {
      return errResult('INVALID_INPUT', 'O profile_id informado é inválido.');
    }

    const nowIso = new Date().toISOString();
    const profPayload: Record<string, unknown> = {};
    const profilePayload: Record<string, unknown> = {};

    if (patch.name !== undefined) {
      const cleanName = patch.name.trim();
      if (!cleanName) {
        return errResult('INVALID_INPUT', 'O nome de exibição não pode ficar vazio.');
      }
      profPayload.display_name = cleanName;
      if (currentProfileId) {
        profilePayload.full_name = cleanName;
      }
    }

    if (patch.specialties !== undefined) {
      profPayload.specialties = patch.specialties
        .map((s) => String(s).trim())
        .filter(Boolean);
    }

    if (patch.bio !== undefined) {
      profPayload.bio = patch.bio;
    }

    if (
      adminOperationAllowed &&
      requestedProfileId !== undefined &&
      requestedProfileId !== currentProfileId
    ) {
      profPayload.profile_id = requestedProfileId;
    }

    if (patch.phone !== undefined) {
      if (!currentProfileId) {
        return errResult(
          'INVALID_INPUT',
          'Este profissional não possui profile_id vinculado para atualizar telefone.'
        );
      }
      profilePayload.phone = patch.phone.trim();
    }

    if (patch.avatar !== undefined) {
      if (!currentProfileId) {
        return errResult(
          'INVALID_INPUT',
          'Este profissional não possui profile_id vinculado para atualizar foto de perfil.'
        );
      }
      profilePayload.avatar_url = patch.avatar.trim() || null;
    }

    const targetAccountId =
      typeof profPayload.profile_id === 'string'
        ? profPayload.profile_id
        : currentProfileId;

    if (adminOperationAllowed && patch.isActive !== undefined) {
      if (!isValidUUID(targetAccountId)) {
        return errResult(
          'INVALID_INPUT',
          'Este profissional não possui profile_id vinculado para alterar profiles.is_active.'
        );
      }

      const { data: targetProfile, error: targetProfErr } = await sb.client
        .from('profiles')
        .select('id, role, is_active')
        .eq('id', targetAccountId)
        .maybeSingle();

      if (targetProfErr) {
        const mapped = mapSupabaseError(targetProfErr);
        return errResult(mapped.code, mapped.message);
      }

      if (!targetProfile) {
        return errResult('NOT_FOUND', 'Perfil de usuário vinculado não encontrado.');
      }

      const targetRole = String(targetProfile.role ?? '').toLowerCase();
      if (patch.isActive === false && targetRole === 'master_admin') {
        return errResult(
          'FORBIDDEN',
          'Operação bloqueada: contas master_admin não podem ser desativadas.'
        );
      }

      if (patch.isActive === false && String(targetProfile.id) === callerUid) {
        return errResult(
          'FORBIDDEN',
          'Operação bloqueada: não é permitido desativar sua própria conta administrativa.'
        );
      }

      profilePayload.is_active = Boolean(patch.isActive);
    }

    const hasProfChanges = Object.keys(profPayload).length > 0;
    const hasProfileChanges = Object.keys(profilePayload).length > 0;
    const unsupportedFields = collectUnsupportedProfessionalFields(patch);

    if (!hasProfChanges && !hasProfileChanges) {
      return errResult(
        'INVALID_INPUT',
        `Os campos informados (${unsupportedFields.join(', ') || 'nenhum'}) não possuem colunas correspondentes em public.professionals ou public.profiles no banco remoto.`
      );
    }

    if (hasProfChanges) {
      profPayload.updated_at = nowIso;
      const { error: profUpdateErr } = await sb.client
        .from('professionals')
        .update(profPayload)
        .eq('id', profId);

      if (profUpdateErr) {
        const mapped = mapSupabaseError(profUpdateErr);
        return errResult(mapped.code, mapped.message);
      }
    }

    if (hasProfileChanges && targetAccountId) {
      profilePayload.updated_at = nowIso;
      const { error: profileUpdateErr } = await sb.client
        .from('profiles')
        .update(profilePayload)
        .eq('id', targetAccountId);

      if (profileUpdateErr) {
        const mapped = mapSupabaseError(profileUpdateErr);
        return errResult(mapped.code, mapped.message);
      }
    }

    const refreshedJoined = await sb.client
      .from('professionals')
      .select(REAL_PROFESSIONAL_SELECT_WITH_PROFILE)
      .eq('id', profId)
      .single();

    if (!refreshedJoined.error && refreshedJoined.data) {
      return okResult(
        mapProfessionalRow(refreshedJoined.data as Record<string, unknown>),
        undefined,
        unsupportedFields.length > 0 ? { unsupportedFields } : undefined
      );
    }

    const refreshedDirect = await sb.client
      .from('professionals')
      .select(REAL_PUBLIC_PROFESSIONAL_SELECT)
      .eq('id', profId)
      .single();

    if (refreshedDirect.error || !refreshedDirect.data) {
      const mapped = mapSupabaseError(refreshedDirect.error ?? refreshedJoined.error!);
      return errResult(mapped.code, mapped.message);
    }

    return okResult(
      mapProfessionalRow(refreshedDirect.data as Record<string, unknown>),
      undefined,
      unsupportedFields.length > 0 ? { unsupportedFields } : undefined
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao atualizar profissional: ${msg}`);
  }
}

export async function deleteProfessionalRecord(profId: string): Promise<ServiceResult<void>> {
  if (!isValidUUID(profId)) {
    return errResult('INVALID_INPUT', 'Identificador inválido para desativação.');
  }

  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const { data: authData, error: authErr } = await sb.client.auth.getUser();
    const callerUid = authData.user?.id;
    if (authErr || !callerUid) {
      return errResult(
        'UNAUTHORIZED',
        'Sessão autenticada necessária para desativar profissionais.'
      );
    }

    const { data: callerProfile, error: callerErr } = await sb.client
      .from('profiles')
      .select('id, role, is_active')
      .eq('id', callerUid)
      .maybeSingle();

    if (callerErr) {
      const mapped = mapSupabaseError(callerErr);
      return errResult(mapped.code, mapped.message);
    }

    const callerRole = String(callerProfile?.role ?? '').toLowerCase();
    const callerIsAdmin =
      callerProfile?.is_active === true &&
      (callerRole === 'admin' || callerRole === 'master_admin');

    if (!callerIsAdmin) {
      return errResult(
        'FORBIDDEN',
        'Acesso negado: apenas administradores ativos podem desativar profissionais.'
      );
    }

    const { data: profRow, error: profErr } = await sb.client
      .from('professionals')
      .select('id, profile_id, display_name')
      .eq('id', profId)
      .maybeSingle();

    if (profErr) {
      const mapped = mapSupabaseError(profErr);
      return errResult(mapped.code, mapped.message);
    }

    if (!profRow) {
      return errResult('NOT_FOUND', 'Profissional não encontrado.');
    }

    const targetProfileId = profRow.profile_id ? String(profRow.profile_id) : '';
    if (!isValidUUID(targetProfileId)) {
      return errResult(
        'INVALID_INPUT',
        'Este profissional não possui profile_id vinculado para desativação em profiles.is_active.'
      );
    }

    const { data: targetProfile, error: targetProfErr } = await sb.client
      .from('profiles')
      .select('id, role, is_active')
      .eq('id', targetProfileId)
      .maybeSingle();

    if (targetProfErr) {
      const mapped = mapSupabaseError(targetProfErr);
      return errResult(mapped.code, mapped.message);
    }

    if (!targetProfile) {
      return errResult('NOT_FOUND', 'Perfil de usuário vinculado não encontrado.');
    }

    const targetRole = String(targetProfile.role ?? '').toLowerCase();
    if (targetRole === 'master_admin') {
      return errResult(
        'FORBIDDEN',
        'Operação bloqueada: contas master_admin não podem ser desativadas.'
      );
    }

    if (String(targetProfile.id) === callerUid) {
      return errResult(
        'FORBIDDEN',
        'Operação bloqueada: você não pode desativar sua própria conta administrativa.'
      );
    }

    // Desativação segura apenas em profiles.is_active = false, sem DELETE físico,
    // preservando histórico, agendamentos e conversas.
    const { error: deactivateErr } = await sb.client
      .from('profiles')
      .update({
        is_active: false,
        updated_at: new Date().toISOString(),
      })
      .eq('id', targetProfileId);

    if (deactivateErr) {
      const mapped = mapSupabaseError(deactivateErr);
      return errResult(mapped.code, mapped.message);
    }

    return okResult(
      undefined,
      'Profissional desativado com segurança (profiles.is_active = false), preservando histórico, agendamentos e conversas.'
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao desativar profissional: ${msg}`);
  }
}
