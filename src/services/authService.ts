import {
  BiometricCredentialInfo,
  MfaFactorInfo,
  PasskeyInfo,
  PendingProfessionalRequest,
} from '../types/salon';
import {
  fetchRemoteAuthCapabilities,
  inspectWebAuthnEnvironment,
} from '../utils/supabaseAuth';
import {
  ServiceResult,
  errResult,
  mapSupabaseError,
  okResult,
  requireSupabase,
} from './supabaseHelpers';

export async function logAuditEvent(params: {
  action: string;
  entityType: string;
  entityId?: string;
  details?: Record<string, unknown>;
  actorRole?: string;
}): Promise<void> {
  const sb = requireSupabase();
  if (!sb.ok) return;
  try {
    const { data: userData } = await sb.client.auth.getUser();
    if (!userData.user) return;
    await sb.client.from('audit_logs').insert({
      actor_user_id: userData.user.id,
      actor_role: params.actorRole ?? null,
      action: params.action,
      entity_type: params.entityType,
      entity_id: params.entityId ?? null,
      details: params.details ?? {},
    });
  } catch {
    // Audit logging never crashes user action when offline/unconfigured
  }
}

export async function linkProfessionalAccount(): Promise<
  ServiceResult<{ professionalId: string } | null>
> {
  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const rpcRes = await sb.client.rpc('link_professional_account');
    if (!rpcRes.error) {
      const row = rpcRes.data as { id?: string } | null;
      return okResult(row?.id ? { professionalId: String(row.id) } : null);
    }

    // Fallback seguro caso RPC ainda não exista no banco remoto: tenta profile_id (schema remoto) e fallback user_id
    const { data: userData } = await sb.client.auth.getUser();
    const uid = userData.user?.id;
    if (!uid) return okResult(null);

    let { data, error } = await sb.client
      .from('professionals')
      .select('id')
      .eq('profile_id', uid)
      .maybeSingle();

    if (
      error &&
      (error.code === '42703' ||
        error.code === 'PGRST204' ||
        (error.message ?? '').toLowerCase().includes('profile_id'))
    ) {
      const fallback = await sb.client
        .from('professionals')
        .select('id')
        .eq('user_id', uid)
        .maybeSingle();
      data = fallback.data;
      error = fallback.error;
    }

    if (error) {
      const mapped = mapSupabaseError(error);
      return errResult(mapped.code, mapped.message);
    }

    return okResult(data?.id ? { professionalId: String(data.id) } : null);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao vincular conta profissional: ${msg}`);
  }
}

export async function updateAuthenticatedProfile(params: {
  userId: string;
  fullName: string;
  phone?: string;
  bio?: string;
  avatarUrl?: string;
}): Promise<ServiceResult<void>> {
  const cleanName = params.fullName.trim();
  if (!cleanName) {
    return errResult('INVALID_INPUT', 'Informe um nome válido.');
  }

  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const { data: authData, error: authErr } = await sb.client.auth.getUser();
    const callerUid = authData.user?.id;
    if (authErr || !callerUid) {
      return errResult('UNAUTHORIZED', 'Sessão autenticada obrigatória para atualizar o perfil.');
    }

    if (callerUid !== params.userId) {
      const { data: callerProf, error: callerProfErr } = await sb.client
        .from('profiles')
        .select('role, is_active')
        .eq('id', callerUid)
        .maybeSingle();

      if (callerProfErr) {
        const mapped = mapSupabaseError(callerProfErr);
        return errResult(mapped.code, mapped.message);
      }

      const role = String(callerProf?.role ?? '').toLowerCase();
      const isAdmin = callerProf?.is_active === true && (role === 'admin' || role === 'master_admin');
      if (!isAdmin) {
        return errResult('FORBIDDEN', 'Acesso negado: você só pode atualizar seu próprio perfil.');
      }
    }

    const baseProfileUpdate = {
      full_name: cleanName,
      phone: params.phone?.trim() ?? null,
      avatar_url: params.avatarUrl?.trim() || null,
      updated_at: new Date().toISOString(),
    };

    let { error: dbErr } = await sb.client
      .from('profiles')
      .update({
        ...baseProfileUpdate,
        whatsapp: params.phone?.trim() ?? null,
      })
      .eq('id', params.userId);

    if (
      dbErr &&
      (dbErr.code === '42703' ||
        dbErr.code === 'PGRST204' ||
        (dbErr.message ?? '').toLowerCase().includes('whatsapp'))
    ) {
      const retry = await sb.client
        .from('profiles')
        .update(baseProfileUpdate)
        .eq('id', params.userId);
      dbErr = retry.error;
    }

    if (dbErr) {
      const mapped = mapSupabaseError(dbErr);
      return errResult(mapped.code, mapped.message);
    }

    const { error: authMetaErr } = await sb.client.auth.updateUser({
      data: {
        full_name: cleanName,
        phone: params.phone?.trim() ?? '',
        whatsapp: params.phone?.trim() ?? '',
      },
    });
    if (authMetaErr) {
      console.warn('[authService] Non-fatal metadata sync warning:', authMetaErr.message);
    }

    return okResult(undefined, 'Perfil atualizado com sucesso no banco de dados.');
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Falha ao atualizar perfil: ${msg}`);
  }
}

export async function reauthenticateUser(
  email: string,
  currentPassword: string
): Promise<ServiceResult<void>> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !currentPassword) {
    return errResult(
      'INVALID_INPUT',
      'Informe sua senha atual para confirmar esta alteração de segurança.'
    );
  }

  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const { error } = await sb.client.auth.signInWithPassword({
      email: cleanEmail,
      password: currentPassword,
    });

    if (error) {
      return errResult('UNAUTHORIZED', 'Senha atual incorreta. Verifique e tente novamente.');
    }

    return okResult(undefined);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Não foi possível validar sua senha atual: ${msg}`);
  }
}

export async function updateEmailWithReauth(params: {
  currentEmail: string;
  currentPassword: string;
  newEmail: string;
}): Promise<ServiceResult<void>> {
  const targetEmail = params.newEmail.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
    return errResult('INVALID_INPUT', 'Informe um novo e-mail válido.');
  }
  if (targetEmail === params.currentEmail.trim().toLowerCase()) {
    return errResult('INVALID_INPUT', 'O novo e-mail deve ser diferente do atual.');
  }

  const reauth = await reauthenticateUser(params.currentEmail, params.currentPassword);
  if (!reauth.ok) return reauth;

  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const { error } = await sb.client.auth.updateUser({ email: targetEmail });
    if (error) {
      return errResult('UNKNOWN_ERROR', error.message);
    }

    await logAuditEvent({
      action: 'UPDATE_AUTH_EMAIL',
      entityType: 'auth.users',
      details: { emailChangeRequested: true },
    });

    return okResult(
      undefined,
      'Solicitação enviada! Confirme a alteração nos e-mails antigo e novo para concluir.'
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Falha ao atualizar e-mail: ${msg}`);
  }
}

export async function updatePasswordWithReauth(params: {
  currentEmail: string;
  currentPassword: string;
  newPassword: string;
}): Promise<ServiceResult<void>> {
  if (!params.newPassword || params.newPassword.length < 8) {
    return errResult(
      'INVALID_INPUT',
      'A nova senha deve ter no mínimo 8 caracteres.'
    );
  }

  const reauth = await reauthenticateUser(params.currentEmail, params.currentPassword);
  if (!reauth.ok) return reauth;

  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const { error } = await sb.client.auth.updateUser({ password: params.newPassword });
    if (error) {
      return errResult('UNKNOWN_ERROR', error.message);
    }

    await logAuditEvent({
      action: 'UPDATE_AUTH_PASSWORD',
      entityType: 'auth.users',
    });

    return okResult(undefined, 'Senha atualizada com segurança.');
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Falha ao atualizar senha: ${msg}`);
  }
}

export async function completePasswordRecovery(
  newPassword: string
): Promise<ServiceResult<void>> {
  if (!newPassword || newPassword.length < 8) {
    return errResult('INVALID_INPUT', 'A nova senha deve ter pelo menos 8 caracteres.');
  }

  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const { error } = await sb.client.auth.updateUser({ password: newPassword });
    if (error) {
      return errResult('UNKNOWN_ERROR', error.message);
    }
    return okResult(undefined, 'Nova senha definida com sucesso! Você já pode acessar sua conta.');
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao concluir redefinição de senha: ${msg}`);
  }
}

export async function signOutOtherSessions(): Promise<ServiceResult<void>> {
  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const { error } = await sb.client.auth.signOut({ scope: 'others' });
    if (error) {
      return errResult('UNKNOWN_ERROR', error.message);
    }

    await logAuditEvent({
      action: 'REVOKE_OTHER_SESSIONS',
      entityType: 'auth.sessions',
    });

    return okResult(
      undefined,
      'Todas as demais sessões ativas em outros aparelhos foram encerradas.'
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Falha ao encerrar sessões remotas: ${msg}`);
  }
}

export async function fetchPendingProfessionalRequests(): Promise<
  ServiceResult<PendingProfessionalRequest[]>
> {
  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    let { data, error } = await sb.client
      .from('profiles')
      .select('id, full_name, specialty, phone, is_active, created_at')
      .eq('role', 'pending_professional')
      .order('created_at', { ascending: false });

    if (
      error &&
      (error.code === '42703' ||
        error.code === 'PGRST204' ||
        (error.message ?? '').toLowerCase().includes('specialty'))
    ) {
      const baseRes = await sb.client
        .from('profiles')
        .select('id, full_name, phone, is_active, created_at')
        .eq('role', 'pending_professional')
        .order('created_at', { ascending: false });
      data = (baseRes.data ?? []).map((r) => ({ ...r, specialty: null })) as typeof data;
      error = baseRes.error;
    }

    if (error) {
      const mapped = mapSupabaseError(error);
      return errResult(mapped.code, mapped.message);
    }

    const mappedRows: PendingProfessionalRequest[] = (data ?? []).map((row) => ({
      userId: String(row.id),
      fullName: String(row.full_name || 'Profissional Solicitante'),
      specialty: String(row.specialty || 'Especialista'),
      phone: row.phone ? String(row.phone) : undefined,
      createdAt: String(row.created_at || new Date().toISOString()),
      status: 'pending',
    }));

    return okResult(mappedRows);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Falha ao buscar solicitações: ${msg}`);
  }
}

export async function approveProfessionalRequest(
  userId: string,
  commissionRate = 40
): Promise<ServiceResult<void>> {
  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const { error } = await sb.client.rpc('approve_professional_request', {
      p_user_id: userId,
      p_commission_rate: commissionRate,
    });

    if (error) {
      const mapped = mapSupabaseError(error);
      return errResult(mapped.code, mapped.message);
    }

    return okResult(undefined, 'Profissional aprovado e ativado com sucesso.');
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao aprovar profissional: ${msg}`);
  }
}

export async function rejectProfessionalRequest(userId: string): Promise<ServiceResult<void>> {
  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const { error } = await sb.client.rpc('reject_professional_request', {
      p_user_id: userId,
    });

    if (error) {
      const mapped = mapSupabaseError(error);
      return errResult(mapped.code, mapped.message);
    }

    return okResult(undefined, 'Solicitação recusada e mantida inativa.');
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao recusar solicitação: ${msg}`);
  }
}

export async function fetchBiometricCredentials(
  userId: string
): Promise<ServiceResult<BiometricCredentialInfo[]>> {
  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    let { data, error } = await sb.client
      .from('biometric_credentials')
      .select('id, device_label, credential_type, public_key, created_at, last_used_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error && (error.code === '42703' || error.message?.includes('column'))) {
      const fallback = await sb.client
        .from('biometric_credentials')
        .select('id, device_label, created_at, last_used_at')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });
      data = fallback.data as typeof data;
      error = fallback.error;
    }

    if (error) {
      const codeUpper = String(error.code ?? '').toUpperCase();
      if (codeUpper === 'PGRST205' || codeUpper === '42P01') {
        return errResult('NOT_FOUND', 'LEGACY_TABLE_ABSENT');
      }
      const mapped = mapSupabaseError(error);
      return errResult(mapped.code, mapped.message);
    }

    return okResult(
      (data ?? []).map((row) => ({
        id: String(row.id),
        deviceLabel: String(row.device_label || 'Dispositivo autenticado'),
        credentialType: row.credential_type ? String(row.credential_type) : undefined,
        publicKey: row.public_key ? String(row.public_key) : undefined,
        createdAt: String(row.created_at),
        lastUsedAt: row.last_used_at ? String(row.last_used_at) : undefined,
      }))
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao listar dispositivos biométricos: ${msg}`);
  }
}

export async function registerBiometricCredentialRecord(params: {
  userId: string;
  credentialId: string;
  deviceLabel: string;
  credentialType?: string;
  publicKey?: string;
}): Promise<ServiceResult<BiometricCredentialInfo>> {
  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const extendedPayload = {
      user_id: params.userId,
      credential_id: params.credentialId,
      credential_type: params.credentialType || 'public-key',
      public_key: params.publicKey || null,
      device_label: params.deviceLabel,
      last_used_at: new Date().toISOString(),
    };

    let { data, error } = await sb.client
      .from('biometric_credentials')
      .insert(extendedPayload)
      .select('id, device_label, credential_type, public_key, created_at, last_used_at')
      .single();

    if (error && (error.code === '42703' || error.message?.includes('column'))) {
      const retry = await sb.client
        .from('biometric_credentials')
        .insert({
          user_id: params.userId,
          credential_id: params.credentialId,
          device_label: params.deviceLabel,
          last_used_at: new Date().toISOString(),
        })
        .select('id, device_label, created_at, last_used_at')
        .single();
      data = retry.data as typeof data;
      error = retry.error;
    }

    if (error || !data) {
      const mapped = error ? mapSupabaseError(error) : { code: 'DB_ERROR', message: 'Erro desconhecido ao salvar biometria' };
      return errResult(mapped.code as any, mapped.message);
    }

    return okResult({
      id: String(data.id),
      deviceLabel: String(data.device_label),
      credentialType: data.credential_type ? String(data.credential_type) : undefined,
      publicKey: data.public_key ? String(data.public_key) : undefined,
      createdAt: String(data.created_at),
      lastUsedAt: data.last_used_at ? String(data.last_used_at) : undefined,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao salvar credencial biométrica: ${msg}`);
  }
}

export async function removeBiometricCredentialRecord(
  id: string
): Promise<ServiceResult<void>> {
  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const { error } = await sb.client.from('biometric_credentials').delete().eq('id', id);
    if (error) {
      const mapped = mapSupabaseError(error);
      return errResult(mapped.code, mapped.message);
    }
    return okResult(undefined, 'Dispositivo removido da lista biométrica.');
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao remover dispositivo: ${msg}`);
  }
}

// ============================================================================
// MFA TOTP (AUTHENTICATOR APP) — GENUINE SUPABASE AUTH API
// ============================================================================

export interface AccountMfaOverview {
  currentLevel: string | null;
  nextLevel: string | null;
  verifiedFactors: MfaFactorInfo[];
  unverifiedFactors: MfaFactorInfo[];
}

export interface TotpEnrollmentPayload {
  factorId: string;
  friendlyName: string;
  qrCodeUrl: string;
  secret: string;
  uri: string;
}

export async function fetchAccountMfaOverview(): Promise<
  ServiceResult<AccountMfaOverview>
> {
  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const [aalRes, factorsRes] = await Promise.all([
      sb.client.auth.mfa.getAuthenticatorAssuranceLevel(),
      sb.client.auth.mfa.listFactors(),
    ]);

    if (factorsRes.error) {
      return errResult('UNKNOWN_ERROR', factorsRes.error.message);
    }

    const mappedFactors: MfaFactorInfo[] = (factorsRes.data?.all ?? []).map((f) => ({
      id: f.id,
      factorType: f.factor_type,
      status: f.status === 'verified' ? 'verified' : 'unverified',
      friendlyName: f.friendly_name?.trim() || 'Aplicativo Autenticador',
      createdAt: f.created_at,
      updatedAt: f.updated_at,
    }));

    return okResult({
      currentLevel: aalRes.data?.currentLevel ?? null,
      nextLevel: aalRes.data?.nextLevel ?? null,
      verifiedFactors: mappedFactors.filter((f) => f.status === 'verified'),
      unverifiedFactors: mappedFactors.filter((f) => f.status === 'unverified'),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao consultar fatores MFA: ${msg}`);
  }
}

export async function enrollTotpMfaFactor(
  friendlyNameInput?: string
): Promise<ServiceResult<TotpEnrollmentPayload>> {
  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  const baseName =
    friendlyNameInput?.trim().slice(0, 60) || 'Autenticador Salão da Lili';

  try {
    // Clean up any stale unverified TOTP enrollments so re-attempts don't collide
    const existing = await sb.client.auth.mfa.listFactors();
    const staleUnverified = (existing.data?.all ?? []).filter(
      (f) => f.factor_type === 'totp' && f.status !== 'verified'
    );
    for (const factor of staleUnverified) {
      await sb.client.auth.mfa.unenroll({ factorId: factor.id }).catch(() => undefined);
    }

    const verifiedCount = (existing.data?.all ?? []).filter(
      (f) => f.factor_type === 'totp' && f.status === 'verified'
    ).length;

    const finalName =
      verifiedCount > 0 && baseName === 'Autenticador Salão da Lili'
        ? `Autenticador #${verifiedCount + 1}`
        : baseName;

    const { data, error } = await sb.client.auth.mfa.enroll({
      factorType: 'totp',
      friendlyName: finalName,
      issuer: 'Salão da Lili',
    });

    if (error || !data || data.type !== 'totp' || !data.totp) {
      return errResult(
        'UNKNOWN_ERROR',
        error?.message || 'Não foi possível iniciar o vínculo do autenticador TOTP.'
      );
    }

    const rawQr = data.totp.qr_code || '';
    const qrCodeUrl = rawQr.startsWith('data:')
      ? rawQr
      : `data:image/svg+xml;utf-8,${encodeURIComponent(rawQr)}`;

    return okResult({
      factorId: data.id,
      friendlyName: data.friendly_name || finalName,
      qrCodeUrl,
      secret: data.totp.secret,
      uri: data.totp.uri,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Falha ao configurar autenticador TOTP: ${msg}`);
  }
}

export async function confirmTotpMfaEnrollment(
  factorId: string,
  codeInput: string
): Promise<ServiceResult<void>> {
  const cleanCode = String(codeInput || '').replace(/\D/g, '').trim();
  if (!factorId || !/^\d{6}$/.test(cleanCode)) {
    return errResult(
      'INVALID_INPUT',
      'Digite o código numérico de 6 dígitos gerado pelo aplicativo autenticador.'
    );
  }

  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const { error } = await sb.client.auth.mfa.challengeAndVerify({
      factorId,
      code: cleanCode,
    });

    if (error) {
      return errResult(
        'INVALID_INPUT',
        'Código inválido ou expirado. Confira o relógio do aparelho e digite o código atual de 6 dígitos.'
      );
    }

    await logAuditEvent({
      action: 'ENABLE_MFA_TOTP',
      entityType: 'auth.mfa_factors',
      entityId: factorId,
    });

    return okResult(
      undefined,
      'Autenticação em duas etapas (TOTP) ativada e validada com sucesso!'
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao validar código MFA: ${msg}`);
  }
}

export async function revokeTotpMfaFactor(
  factorId: string
): Promise<ServiceResult<void>> {
  if (!factorId) {
    return errResult('INVALID_INPUT', 'Identificador do fator MFA inválido.');
  }

  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const { error } = await sb.client.auth.mfa.unenroll({ factorId });
    if (error) {
      const msgLower = (error.message || '').toLowerCase();
      if (msgLower.includes('aal2') || msgLower.includes('assurance')) {
        return errResult(
          'UNAUTHORIZED',
          'Para revogar um autenticador verificado, confirme primeiro o código de 6 dígitos (nível AAL2).'
        );
      }
      return errResult('UNKNOWN_ERROR', error.message);
    }

    await logAuditEvent({
      action: 'DISABLE_MFA_TOTP',
      entityType: 'auth.mfa_factors',
      entityId: factorId,
    });

    return okResult(undefined, 'Aplicativo autenticador removido da sua conta.');
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao remover autenticador MFA: ${msg}`);
  }
}

// ============================================================================
// NATIVE PASSKEYS (WEBAUTHN) — SUPABASE AUTH PASSKEY API
// ============================================================================

export interface PasskeysOverview {
  serverEnabled: boolean;
  serverChecked: boolean;
  passkeys: PasskeyInfo[];
  serverMessage?: string;
}

export async function fetchNativePasskeys(): Promise<ServiceResult<PasskeysOverview>> {
  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const capabilities = await fetchRemoteAuthCapabilities(true);
    if (capabilities.checked && !capabilities.passkeysEnabled) {
      return okResult({
        serverEnabled: false,
        serverChecked: true,
        passkeys: [],
        serverMessage:
          'Passkeys (WebAuthn nativo) ainda não foram habilitadas no painel Authentication do projeto Supabase conectado.',
      });
    }

    const { data, error } = await sb.client.auth.passkey.list();
    if (error) {
      const errCode = (error.code || '').toLowerCase();
      const errMsg = (error.message || '').toLowerCase();
      if (errCode === 'passkey_disabled' || errMsg.includes('passkeys are disabled')) {
        return okResult({
          serverEnabled: false,
          serverChecked: true,
          passkeys: [],
          serverMessage:
            'Passkeys estão desativadas no servidor Supabase Auth deste projeto.',
        });
      }
      return errResult('UNKNOWN_ERROR', error.message);
    }

    const passkeys: PasskeyInfo[] = (data ?? []).map((pk) => ({
      id: pk.id,
      friendlyName: pk.friendly_name?.trim() || 'Dispositivo Passkey',
      createdAt: pk.created_at,
      lastUsedAt: pk.last_used_at,
    }));

    return okResult({
      serverEnabled: true,
      serverChecked: true,
      passkeys,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao consultar Passkeys: ${msg}`);
  }
}

export async function enrollNativePasskey(
  friendlyNameInput?: string
): Promise<ServiceResult<PasskeyInfo>> {
  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  const [capabilities, webAuthnEnv] = await Promise.all([
    fetchRemoteAuthCapabilities(),
    inspectWebAuthnEnvironment(),
  ]);

  if (capabilities.checked && !capabilities.passkeysEnabled) {
    return errResult(
      'INVALID_INPUT',
      'Passkeys estão desativadas no servidor Supabase Auth deste projeto. Habilite Passkeys no painel do Supabase para cadastrar dispositivos WebAuthn.'
    );
  }

  if (!webAuthnEnv.canAttemptWebAuthnCeremony) {
    return errResult('INVALID_INPUT', webAuthnEnv.diagnosticsMessage);
  }

  try {
    const { data, error } = await sb.client.auth.registerPasskey();
    if (error || !data) {
      const errCode = (error?.code || '').toLowerCase();
      const errMsg = (error?.message || '').toLowerCase();

      if (errCode === 'passkey_disabled' || errMsg.includes('passkeys are disabled')) {
        return errResult(
          'INVALID_INPUT',
          'Passkeys estão desativadas no servidor Supabase Auth deste projeto.'
        );
      }
      if (errMsg.includes('notallowederror') || errMsg.includes('cancel') || errMsg.includes('abort')) {
        return errResult(
          'INVALID_INPUT',
          'Operação cancelada ou bloqueada pelo navegador/iframe. Em ambiente incorporado, abra o sistema diretamente em HTTPS.'
        );
      }
      return errResult(
        'UNKNOWN_ERROR',
        error?.message || 'Não foi possível cadastrar a Passkey.'
      );
    }

    let finalName = data.friendly_name?.trim() || 'Dispositivo Passkey';
    const desiredName = friendlyNameInput?.trim().slice(0, 100);
    if (desiredName && desiredName !== finalName) {
      const upd = await sb.client.auth.passkey.update({
        passkeyId: data.id,
        friendlyName: desiredName,
      });
      if (!upd.error && upd.data?.friendly_name) {
        finalName = upd.data.friendly_name;
      } else {
        finalName = desiredName;
      }
    }

    await logAuditEvent({
      action: 'REGISTER_PASSKEY',
      entityType: 'auth.passkeys',
      entityId: data.id,
      details: { friendlyName: finalName },
    });

    return okResult(
      {
        id: data.id,
        friendlyName: finalName,
        createdAt: data.created_at,
      },
      'Passkey cadastrada e validada pelo Supabase Auth!'
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Falha ao registrar Passkey: ${msg}`);
  }
}

export async function renameNativePasskey(
  passkeyId: string,
  friendlyName: string
): Promise<ServiceResult<PasskeyInfo>> {
  const cleanName = friendlyName.trim().slice(0, 100);
  if (!passkeyId || !cleanName) {
    return errResult('INVALID_INPUT', 'Informe um nome válido para identificar o dispositivo.');
  }

  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const { data, error } = await sb.client.auth.passkey.update({
      passkeyId,
      friendlyName: cleanName,
    });
    if (error || !data) {
      return errResult('UNKNOWN_ERROR', error?.message || 'Erro ao renomear Passkey.');
    }
    return okResult({
      id: data.id,
      friendlyName: data.friendly_name?.trim() || cleanName,
      createdAt: data.created_at,
      lastUsedAt: data.last_used_at,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao atualizar Passkey: ${msg}`);
  }
}

export async function revokeNativePasskey(passkeyId: string): Promise<ServiceResult<void>> {
  if (!passkeyId) {
    return errResult('INVALID_INPUT', 'Identificador de Passkey inválido.');
  }

  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const { error } = await sb.client.auth.passkey.delete({ passkeyId });
    if (error) {
      return errResult('UNKNOWN_ERROR', error.message);
    }

    await logAuditEvent({
      action: 'DELETE_PASSKEY',
      entityType: 'auth.passkeys',
      entityId: passkeyId,
    });

    return okResult(undefined, 'Passkey revogada da sua conta.');
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao revogar Passkey: ${msg}`);
  }
}

