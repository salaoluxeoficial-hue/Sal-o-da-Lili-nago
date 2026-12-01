import type { AuthError, User } from '@supabase/supabase-js';
import {
  AuthSession,
  MfaFactorInfo,
  MfaPendingChallenge,
  UserRole,
  WebAuthnEnvironmentInfo,
} from '../types/salon';
import { isSupabaseConfigured, supabase, supabasePublicConfig } from './supabaseClient';

export type PortalArea = 'client' | 'professional' | 'admin';

export type PortalAuthErrorCode =
  | 'INVALID_INPUT'
  | 'SUPABASE_NOT_CONFIGURED'
  | 'CONNECTION_ERROR'
  | 'USER_NOT_FOUND'
  | 'INVALID_CREDENTIALS'
  | 'EMAIL_NOT_CONFIRMED'
  | 'TOO_MANY_REQUESTS'
  | 'USER_BANNED'
  | 'PROFILE_NOT_FOUND'
  | 'PROFILE_INACTIVE'
  | 'INVALID_ROLE'
  | 'ROLE_MISMATCH'
  | 'NOT_ADMIN'
  | 'PROFILE_ACCESS_DENIED'
  | 'SESSION_INVALID'
  | 'CAPTCHA_FAILED'
  | 'MFA_REQUIRED'
  | 'INVALID_MFA_CODE'
  | 'PASSKEY_DISABLED_ON_SERVER'
  | 'WEBAUTHN_UNSUPPORTED'
  | 'UNKNOWN_AUTH_ERROR';

export const TECHNICAL_EMAIL_DOMAIN = 'cliente.salaodalili.com.br';

export const RESERVED_USERNAMES = [
  'admin',
  'master_admin',
  'administrador',
  'profissional',
  'professional',
  'root',
  'suporte',
  'salao',
  'lili',
  'gestor',
  'help',
  'sistema',
  'atendimento',
  'vip',
];

export function normalizeUsername(input: string): string {
  return String(input || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9._-]/g, '')
    .slice(0, 30);
}

export function isValidUsername(username: string): { valid: boolean; reason?: string } {
  const clean = normalizeUsername(username);
  if (!clean || clean.length < 3) {
    return { valid: false, reason: 'O nome de usuário deve ter no mínimo 3 caracteres.' };
  }
  if (clean.length > 30) {
    return { valid: false, reason: 'O nome de usuário deve ter no máximo 30 caracteres.' };
  }
  if (!/^[a-z0-9][a-z0-9._-]{1,28}[a-z0-9]$/.test(clean)) {
    return {
      valid: false,
      reason: 'O nome de usuário deve começar e terminar com letras ou números (sem espaços ou pontuação nas pontas).',
    };
  }
  if (clean.includes('..') || clean.includes('--') || clean.includes('__')) {
    return {
      valid: false,
      reason: 'O nome de usuário não pode conter caracteres especiais consecutivos.',
    };
  }
  if (RESERVED_USERNAMES.includes(clean)) {
    return { valid: false, reason: 'Este nome de usuário é reservado do sistema. Escolha outro.' };
  }
  return { valid: true };
}

export function normalizeWhatsAppDigits(input: string): string {
  return String(input || '').replace(/\D/g, '').slice(0, 13);
}

export function formatWhatsAppNumber(input: string): string {
  const digits = normalizeWhatsAppDigits(input);
  if (!digits) return '';
  const localDigits = digits.length > 11 && digits.startsWith('55') ? digits.slice(2) : digits;
  if (localDigits.length <= 2) return `(${localDigits}`;
  if (localDigits.length <= 6) return `(${localDigits.slice(0, 2)}) ${localDigits.slice(2)}`;
  if (localDigits.length <= 10) {
    return `(${localDigits.slice(0, 2)}) ${localDigits.slice(2, 6)}-${localDigits.slice(6)}`;
  }
  return `(${localDigits.slice(0, 2)}) ${localDigits.slice(2, 7)}-${localDigits.slice(7, 11)}`;
}

export function isValidWhatsApp(input: string): boolean {
  const digits = normalizeWhatsAppDigits(input);
  const localDigits = digits.length > 11 && digits.startsWith('55') ? digits.slice(2) : digits;
  return localDigits.length >= 10 && localDigits.length <= 11;
}

const COMMON_WEAK_PASSWORDS = new Set([
  '123456',
  '1234567',
  '12345678',
  '123456789',
  '1234567890',
  '654321',
  'abcdef',
  'qwerty',
  'password',
  'senha123',
  'salaolili',
  'salaodalili',
  '000000',
  '111111',
]);

export function isWeakPassword(password: string, identifier?: string): boolean {
  const lower = String(password || '').toLowerCase().trim();
  if (!lower || lower.length < 6) return true;
  if (identifier && lower === identifier.toLowerCase().trim()) return true;
  if (COMMON_WEAK_PASSWORDS.has(lower)) return true;
  if (/^(.)\1+$/.test(lower)) return true;
  return false;
}

export function usernameToTechnicalEmail(username: string): string {
  const clean = normalizeUsername(username);
  return `${clean}@${TECHNICAL_EMAIL_DOMAIN}`;
}

export function isTechnicalEmail(email?: string): boolean {
  if (!email) return false;
  return email.toLowerCase().endsWith(`@${TECHNICAL_EMAIL_DOMAIN}`);
}

export function technicalEmailToUsername(email?: string): string {
  if (!email) return '';
  if (isTechnicalEmail(email)) {
    return email.split('@')[0];
  }
  return email;
}

export interface ClientSignUpParams {
  fullName: string;
  username: string;
  whatsapp: string;
  password: string;
  confirmPassword?: string;
  turnstileToken?: string;
}

export interface SupabaseProfileRow {
  id: string;
  role: string | null;
  full_name: string | null;
  avatar_url: string | null;
  phone: string | null;
  username?: string | null;
  whatsapp?: string | null;
  is_active: boolean | null;
}

export type PortalAuthResult =
  | {
      ok: true;
      session: AuthSession;
      profile: SupabaseProfileRow;
    }
  | {
      ok: false;
      code: 'MFA_REQUIRED';
      message: string;
      mfaContext: MfaPendingChallenge;
    }
  | {
      ok: false;
      code: Exclude<PortalAuthErrorCode, 'MFA_REQUIRED'>;
      message: string;
    };

export type AdminAuthResult = PortalAuthResult;

export interface RemoteAuthCapabilities {
  checked: boolean;
  passkeysEnabled: boolean;
  mailerAutoconfirm?: boolean;
}

let cachedAuthCapabilities: { at: number; value: RemoteAuthCapabilities } | null = null;

export async function fetchRemoteAuthCapabilities(
  forceRefresh = false
): Promise<RemoteAuthCapabilities> {
  if (!isSupabaseConfigured || !supabasePublicConfig.url || !supabasePublicConfig.anonKey) {
    return { checked: false, passkeysEnabled: false };
  }

  const now = Date.now();
  if (!forceRefresh && cachedAuthCapabilities && now - cachedAuthCapabilities.at < 30_000) {
    return cachedAuthCapabilities.value;
  }

  try {
    const controller = new AbortController();
    const timeoutId = globalThis.setTimeout(() => controller.abort(), 5000);
    const resp = await fetch(`${supabasePublicConfig.url}/auth/v1/settings`, {
      headers: { apikey: supabasePublicConfig.anonKey },
      signal: controller.signal,
    }).finally(() => globalThis.clearTimeout(timeoutId));

    if (!resp.ok) {
      return { checked: false, passkeysEnabled: false };
    }

    const json = (await resp.json()) as {
      passkeys_enabled?: boolean;
      mailer_autoconfirm?: boolean;
    };
    const resolved: RemoteAuthCapabilities = {
      checked: true,
      passkeysEnabled: json.passkeys_enabled === true,
      mailerAutoconfirm:
        typeof json.mailer_autoconfirm === 'boolean' ? json.mailer_autoconfirm : undefined,
    };
    cachedAuthCapabilities = { at: now, value: resolved };
    return resolved;
  } catch {
    return { checked: false, passkeysEnabled: false };
  }
}

export async function inspectWebAuthnEnvironment(): Promise<WebAuthnEnvironmentInfo> {
  if (typeof window === 'undefined') {
    return {
      hasWebAuthnApi: false,
      isSecureContext: false,
      isHttpsOrLocalhost: false,
      isEmbeddedIframe: false,
      isStandalonePwa: false,
      hostname: '',
      origin: '',
      platformAuthAvailable: false,
      canAttemptWebAuthnCeremony: false,
      diagnosticsMessage: 'Ambiente sem navegador para operação WebAuthn.',
    };
  }

  const hasWebAuthnApi = Boolean(window.PublicKeyCredential);
  const isSecureContext = Boolean(window.isSecureContext);
  const hostname = window.location.hostname || '';
  const origin = window.location.origin || '';
  const isHttpsOrLocalhost =
    window.location.protocol === 'https:' ||
    hostname === 'localhost' ||
    hostname === '127.0.0.1';

  let isEmbeddedIframe = false;
  try {
    isEmbeddedIframe = window.self !== window.top;
  } catch {
    isEmbeddedIframe = true;
  }

  const isStandalonePwa =
    (typeof window.matchMedia === 'function' &&
      window.matchMedia('(display-mode: standalone)').matches) ||
    Boolean((navigator as { standalone?: boolean }).standalone);

  let platformAuthAvailable = false;
  if (
    hasWebAuthnApi &&
    isSecureContext &&
    typeof window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === 'function'
  ) {
    try {
      platformAuthAvailable =
        await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    } catch {
      platformAuthAvailable = false;
    }
  }

  const canAttemptWebAuthnCeremony = hasWebAuthnApi && isSecureContext && isHttpsOrLocalhost;
  let diagnosticsMessage =
    'WebAuthn disponível neste dispositivo (digital, reconhecimento facial ou PIN/padrão conforme o sistema operacional).';

  if (!hasWebAuthnApi) {
    diagnosticsMessage =
      'Este navegador não oferece suporte à API WebAuthn / Passkeys.';
  } else if (!isSecureContext || !isHttpsOrLocalhost) {
    diagnosticsMessage =
      'Passkeys exigem conexão HTTPS segura (ou localhost) com domínio válido.';
  } else if (isEmbeddedIframe && !platformAuthAvailable) {
    diagnosticsMessage =
      'Executando em iframe incorporado: alguns navegadores restringem biometria/Passkey dentro de iframes. Abra o app diretamente em HTTPS ou como PWA instalado.';
  } else if (!platformAuthAvailable) {
    diagnosticsMessage =
      'Nenhum autenticador biométrico/PIN de plataforma foi detectado no dispositivo atual (ou o acesso está restrito no iframe).';
  }

  return {
    hasWebAuthnApi,
    isSecureContext,
    isHttpsOrLocalhost,
    isEmbeddedIframe,
    isStandalonePwa,
    hostname,
    origin,
    platformAuthAvailable,
    canAttemptWebAuthnCeremony,
    diagnosticsMessage,
  };
}

export async function inspectCurrentSessionMfaState(): Promise<{
  currentLevel: string | null;
  nextLevel: string | null;
  verifiedTotpFactors: MfaFactorInfo[];
  allFactors: MfaFactorInfo[];
  requiresMfaChallenge: boolean;
}> {
  if (!isSupabaseConfigured || !supabase) {
    return {
      currentLevel: null,
      nextLevel: null,
      verifiedTotpFactors: [],
      allFactors: [],
      requiresMfaChallenge: false,
    };
  }

  try {
    const [aalRes, factorsRes] = await Promise.all([
      supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
      supabase.auth.mfa.listFactors(),
    ]);

    const currentLevel = aalRes.data?.currentLevel ?? null;
    const nextLevel = aalRes.data?.nextLevel ?? null;
    const rawAll = factorsRes.data?.all ?? [];
    const allFactors: MfaFactorInfo[] = rawAll.map((f) => ({
      id: f.id,
      factorType: f.factor_type,
      status: f.status === 'verified' ? 'verified' : 'unverified',
      friendlyName: f.friendly_name?.trim() || 'Aplicativo Autenticador',
      createdAt: f.created_at,
      updatedAt: f.updated_at,
    }));

    const verifiedTotpFactors = allFactors.filter(
      (f) => f.factorType === 'totp' && f.status === 'verified'
    );

    const requiresMfaChallenge =
      verifiedTotpFactors.length > 0 && currentLevel !== 'aal2' && nextLevel === 'aal2';

    return {
      currentLevel,
      nextLevel,
      verifiedTotpFactors,
      allFactors,
      requiresMfaChallenge,
    };
  } catch {
    return {
      currentLevel: null,
      nextLevel: null,
      verifiedTotpFactors: [],
      allFactors: [],
      requiresMfaChallenge: false,
    };
  }
}

const AREA_LABELS: Record<PortalArea, string> = {
  client: 'Área do Cliente',
  professional: 'Área Profissional',
  admin: 'Área Administrativa',
};

export function normalizeProfileRole(role?: string | null): UserRole | null {
  const normalized = String(role ?? '').trim().toLowerCase();
  if (normalized === 'client') return 'client';
  if (normalized === 'professional') return 'professional';
  if (normalized === 'admin') return 'admin';
  if (normalized === 'master_admin') return 'master_admin';
  return null;
}

export function doesProfileRoleMatchArea(
  profileRole: UserRole,
  targetArea: PortalArea
): boolean {
  switch (targetArea) {
    case 'client':
      return profileRole === 'client';
    case 'professional':
      return profileRole === 'professional';
    case 'admin':
      return profileRole === 'admin' || profileRole === 'master_admin';
    default:
      return false;
  }
}

function getDefaultDisplayName(
  role: UserRole,
  profile: SupabaseProfileRow,
  user: User
): string {
  const fullName = profile.full_name?.trim();
  if (fullName) return fullName;
  const userMeta = (user.user_metadata || {}) as Record<string, unknown>;
  if (typeof userMeta.full_name === 'string' && userMeta.full_name.trim()) {
    return userMeta.full_name.trim();
  }
  if (typeof userMeta.username === 'string' && userMeta.username.trim()) {
    return userMeta.username.trim();
  }
  if (user.email && !isTechnicalEmail(user.email)) return user.email;
  switch (role) {
    case 'master_admin':
      return 'Master Admin';
    case 'admin':
      return 'Administrador';
    case 'professional':
      return 'Profissional';
    case 'client':
      return 'Cliente';
    default:
      return 'Usuário';
  }
}

function isNetworkOrConnectionFailure(err: {
  message?: string;
  status?: number;
  name?: string;
}): boolean {
  const msg = (err.message ?? '').toLowerCase();
  const status = err.status ?? 0;
  return (
    status === 0 ||
    status >= 500 ||
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed') ||
    msg.includes('fetch') ||
    msg.includes('timeout') ||
    msg.includes('econnrefused')
  );
}

function mapSignInAuthError(error: AuthError): {
  code: Exclude<PortalAuthErrorCode, 'MFA_REQUIRED'>;
  message: string;
} {
  const errCode = (error.code ?? '').toLowerCase();
  const errMsg = (error.message ?? '').toLowerCase();
  const status = error.status ?? 0;

  if (errCode === 'user_not_found' || errMsg.includes('user not found')) {
    return {
      code: 'INVALID_CREDENTIALS',
      message: 'Credenciais inválidas. Confira seus dados de acesso e tente novamente.',
    };
  }

  if (
    errCode === 'email_not_confirmed' ||
    errMsg.includes('email not confirmed')
  ) {
    return {
      code: 'EMAIL_NOT_CONFIRMED',
      message:
        'E-mail cadastrado no Supabase Auth, mas ainda não confirmado. Verifique sua caixa de entrada.',
    };
  }

  if (errCode === 'user_banned' || errMsg.includes('banned')) {
    return {
      code: 'USER_BANNED',
      message: 'Esta conta está bloqueada no Supabase Auth.',
    };
  }

  if (
    errCode === 'over_request_rate_limit' ||
    errCode === 'over_email_send_rate_limit' ||
    errCode === 'too_many_requests' ||
    errMsg.includes('email rate limit') ||
    errMsg.includes('rate limit') ||
    errMsg.includes('rate_limit') ||
    status === 429
  ) {
    return {
      code: 'TOO_MANY_REQUESTS',
      message:
        'Limite de envio de e-mails atingido pelo servidor (email rate limit exceeded). O provedor padrão do Supabase possui cota restrita de 3 a 4 envios por hora. Aguarde alguns minutos antes de tentar novamente ou configure um provedor SMTP próprio no painel do Supabase.',
    };
  }

  if (
    errCode === 'invalid_credentials' ||
    errMsg.includes('invalid login credentials') ||
    errMsg.includes('invalid_credentials')
  ) {
    return {
      code: 'INVALID_CREDENTIALS',
      message:
        'Credenciais inválidas ou usuário não cadastrado no Supabase Auth. Confira o e-mail e a senha.',
    };
  }

  if (isNetworkOrConnectionFailure(error)) {
    return {
      code: 'CONNECTION_ERROR',
      message:
        'Falha de conexão com o servidor de autenticação Supabase. Verifique sua conexão e tente novamente.',
    };
  }

  return {
    code: 'UNKNOWN_AUTH_ERROR',
    message: `Erro ao autenticar no Supabase Auth: ${error.message}`,
  };
}

export async function verifyProfileFromUser(
  user: User,
  expectedArea?: PortalArea
): Promise<PortalAuthResult> {
  if (!isSupabaseConfigured || !supabase) {
    return {
      ok: false,
      code: 'SUPABASE_NOT_CONFIGURED',
      message:
        'Cliente Supabase não está configurado. Verifique VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY.',
    };
  }

  try {
    let { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('id, role, full_name, avatar_url, phone, username, whatsapp, is_active')
      .eq('id', user.id)
      .maybeSingle<SupabaseProfileRow>();

    if (
      profileError &&
      (profileError.code === '42703' ||
        profileError.code === 'PGRST204' ||
        (profileError.message ?? '').toLowerCase().includes('column') ||
        (profileError.message ?? '').toLowerCase().includes('schema cache'))
    ) {
      const baseRes = await supabase
        .from('profiles')
        .select('id, role, full_name, avatar_url, phone, is_active')
        .eq('id', user.id)
        .maybeSingle<SupabaseProfileRow>();
      profile = baseRes.data;
      profileError = baseRes.error;
    }

    if (profileError) {
      const pgCode = (profileError.code ?? '').toUpperCase();
      const msgLower = (profileError.message ?? '').toLowerCase();

      if (
        pgCode === '42501' ||
        msgLower.includes('permission denied') ||
        msgLower.includes('row-level security')
      ) {
        return {
          ok: false,
          code: 'PROFILE_ACCESS_DENIED',
          message:
            'Usuário autenticado, porém sem permissão de leitura na tabela profiles (verifique as políticas RLS).',
        };
      }

      if (
        msgLower.includes('failed to fetch') ||
        msgLower.includes('network') ||
        msgLower.includes('timeout')
      ) {
        return {
          ok: false,
          code: 'CONNECTION_ERROR',
          message:
            'Falha de conexão com o banco de dados ao consultar o perfil do usuário.',
        };
      }

      return {
        ok: false,
        code: 'CONNECTION_ERROR',
        message: `Erro ao consultar o perfil no banco de dados: ${profileError.message}`,
      };
    }

    if (!profile) {
      return {
        ok: false,
        code: 'PROFILE_NOT_FOUND',
        message:
          'Usuário autenticado no Supabase Auth, mas sem perfil correspondente cadastrado na tabela profiles.',
      };
    }

    if (profile.is_active === false) {
      return {
        ok: false,
        code: 'PROFILE_INACTIVE',
        message:
          'Acesso bloqueado: o perfil correspondente está inativo no banco de dados.',
      };
    }

    const normalizedRole = normalizeProfileRole(profile.role);
    if (!normalizedRole) {
      const displayRole = profile.role
        ? String(profile.role)
        : 'sem função definida';
      return {
        ok: false,
        code: 'INVALID_ROLE',
        message: `Acesso bloqueado: função inválida ou não autorizada no perfil ("${displayRole}").`,
      };
    }

    if (expectedArea && !doesProfileRoleMatchArea(normalizedRole, expectedArea)) {
      return {
        ok: false,
        code: expectedArea === 'admin' ? 'NOT_ADMIN' : 'ROLE_MISMATCH',
        message: `Acesso bloqueado: esta conta possui perfil "${normalizedRole}" e não tem permissão para entrar na ${AREA_LABELS[expectedArea]}.`,
      };
    }

    const userMeta = (user.user_metadata || {}) as Record<string, unknown>;
    const effectiveUsername =
      profile.username?.trim() ||
      (typeof userMeta.username === 'string' ? userMeta.username.trim() : undefined) ||
      (user.email && isTechnicalEmail(user.email) ? technicalEmailToUsername(user.email) : undefined);

    const effectivePhone =
      profile.whatsapp?.trim() ||
      profile.phone?.trim() ||
      (typeof userMeta.whatsapp === 'string' ? userMeta.whatsapp.trim() : undefined) ||
      (typeof userMeta.phone === 'string' ? userMeta.phone.trim() : undefined) ||
      undefined;

    return {
      ok: true,
      profile,
      session: {
        role: normalizedRole,
        userId: user.id,
        email: user.email && !isTechnicalEmail(user.email) ? user.email : undefined,
        username: effectiveUsername,
        displayName: getDefaultDisplayName(normalizedRole, profile, user),
        avatarUrl: profile.avatar_url?.trim() || undefined,
        phone: effectivePhone?.trim() || undefined,
        isDemoAuth: false,
        authMode: 'supabase',
      },
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      code: 'CONNECTION_ERROR',
      message: `Falha de conexão com o banco de dados ao validar o perfil: ${message}`,
    };
  }
}

export async function verifyAdminProfileFromUser(
  user: User
): Promise<AdminAuthResult> {
  return verifyProfileFromUser(user, 'admin');
}

export async function signInPortalWithSupabase(
  targetArea: PortalArea,
  identifierInput: string,
  passwordInput: string
): Promise<PortalAuthResult> {
  const rawTrimmed = identifierInput.trim();
  const normalizedRaw = rawTrimmed.startsWith('@') ? rawTrimmed.slice(1).trim() : rawTrimmed;
  const cleanPassword = passwordInput;

  if (!normalizedRaw) {
    return {
      ok: false,
      code: 'INVALID_INPUT',
      message:
        targetArea === 'client'
          ? 'Informe seu nome de usuário ou e-mail de acesso.'
          : `Informe um e-mail válido cadastrado para acessar a ${AREA_LABELS[targetArea]}.`,
    };
  }

  let emailToAuth: string;
  const isEmail = normalizedRaw.includes('@');

  if (targetArea !== 'client' && !isEmail) {
    return {
      ok: false,
      code: 'INVALID_INPUT',
      message: `Informe um e-mail válido cadastrado para acessar a ${AREA_LABELS[targetArea]}.`,
    };
  }

  if (isEmail) {
    const cleanEmail = normalizedRaw.toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return {
        ok: false,
        code: 'INVALID_INPUT',
        message: 'Informe um formato de e-mail válido.',
      };
    }
    if (targetArea !== 'client' && isTechnicalEmail(cleanEmail)) {
      return {
        ok: false,
        code: 'ROLE_MISMATCH',
        message: `Identificadores de cliente não têm permissão para acessar a ${AREA_LABELS[targetArea]}.`,
      };
    }
    emailToAuth = cleanEmail;
  } else {
    const cleanUsername = normalizeUsername(normalizedRaw);
    if (!cleanUsername || cleanUsername.length < 3) {
      return {
        ok: false,
        code: 'INVALID_INPUT',
        message: 'O nome de usuário deve ter pelo menos 3 caracteres.',
      };
    }
    emailToAuth = usernameToTechnicalEmail(cleanUsername);
  }

  if (!cleanPassword || cleanPassword.length < 4 || cleanPassword.length > 128) {
    return {
      ok: false,
      code: 'INVALID_INPUT',
      message: 'Informe uma senha válida.',
    };
  }

  if (!isSupabaseConfigured || !supabase) {
    return {
      ok: false,
      code: 'SUPABASE_NOT_CONFIGURED',
      message:
        'Cliente Supabase não está configurado. Verifique VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY.',
    };
  }

  try {
    // Isolate portal login: clear any prior session before attempting new authentication
    await supabase.auth.signOut().catch(() => undefined);

    const { data, error } = await supabase.auth.signInWithPassword({
      email: emailToAuth,
      password: cleanPassword,
    });

    if (error) {
      const mapped = mapSignInAuthError(error);
      if (mapped.code === 'INVALID_CREDENTIALS' || mapped.code === 'USER_NOT_FOUND') {
        return {
          ok: false,
          code: 'INVALID_CREDENTIALS',
          message: isEmail
            ? 'E-mail ou senha incorretos. Confira seus dados de acesso.'
            : 'Nome de usuário ou senha incorretos. Confira seus dados de acesso.',
        };
      }
      return {
        ok: false,
        code: mapped.code,
        message: mapped.message,
      };
    }

    if (!data.user || !data.session) {
      await supabase.auth.signOut().catch(() => undefined);
      return {
        ok: false,
        code: 'UNKNOWN_AUTH_ERROR',
        message:
          'O Supabase Auth não retornou uma sessão ativa para este login.',
      };
    }

    const profileCheck = await verifyProfileFromUser(data.user, targetArea);
    if (!profileCheck.ok) {
      // Strictly revoke session whenever profile is missing, inactive, or incompatible with target portal
      await supabase.auth.signOut().catch(() => undefined);
      return profileCheck;
    }

    const mfaState = await inspectCurrentSessionMfaState();
    if (mfaState.requiresMfaChallenge) {
      return {
        ok: false,
        code: 'MFA_REQUIRED',
        message:
          'Esta conta possui verificação em duas etapas (MFA) ativa. Informe o código de 6 dígitos do seu aplicativo autenticador.',
        mfaContext: {
          targetArea,
          userRole: profileCheck.session.role,
          displayName: profileCheck.session.displayName || 'Usuário',
          email: profileCheck.session.email,
          username: profileCheck.session.username,
          factors: mfaState.verifiedTotpFactors,
        },
      };
    }

    return {
      ok: true,
      profile: profileCheck.profile,
      session: {
        ...profileCheck.session,
        aal: mfaState.currentLevel ?? 'aal1',
        hasVerifiedMfa: mfaState.verifiedTotpFactors.length > 0,
      },
    };
  } catch (err) {
    await supabase.auth.signOut().catch(() => undefined);
    const message = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      code: 'CONNECTION_ERROR',
      message: `Falha de conexão com o Supabase Auth: ${message}`,
    };
  }
}

export async function completeMfaTotpChallenge(
  factorId: string,
  codeInput: string,
  expectedArea?: PortalArea
): Promise<PortalAuthResult> {
  const cleanCode = String(codeInput || '').replace(/\D/g, '').trim();
  if (!factorId || !/^\d{6}$/.test(cleanCode)) {
    return {
      ok: false,
      code: 'INVALID_INPUT',
      message: 'Informe o código numérico de 6 dígitos exibido no seu aplicativo autenticador.',
    };
  }

  if (!isSupabaseConfigured || !supabase) {
    return {
      ok: false,
      code: 'SUPABASE_NOT_CONFIGURED',
      message: 'Cliente Supabase não está configurado.',
    };
  }

  try {
    const { error: verifyErr } = await supabase.auth.mfa.challengeAndVerify({
      factorId,
      code: cleanCode,
    });

    if (verifyErr) {
      const msgLower = (verifyErr.message || '').toLowerCase();
      if (
        msgLower.includes('invalid') ||
        msgLower.includes('expired') ||
        msgLower.includes('totp')
      ) {
        return {
          ok: false,
          code: 'INVALID_MFA_CODE',
          message:
            'Código autenticador inválido ou expirado. Confira o código atual de 6 dígitos no aplicativo e tente novamente.',
        };
      }
      if (isNetworkOrConnectionFailure(verifyErr)) {
        return {
          ok: false,
          code: 'CONNECTION_ERROR',
          message: 'Falha de conexão ao validar o código MFA no Supabase Auth.',
        };
      }
      return {
        ok: false,
        code: 'INVALID_MFA_CODE',
        message: verifyErr.message || 'Não foi possível validar o código do autenticador.',
      };
    }

    const { data: userData, error: userErr } = await supabase.auth.getUser();
    if (userErr || !userData.user) {
      return {
        ok: false,
        code: 'SESSION_INVALID',
        message: 'Sessão expirada durante a validação MFA. Faça login novamente.',
      };
    }

    const profileCheck = await verifyProfileFromUser(userData.user, expectedArea);
    if (!profileCheck.ok) {
      await supabase.auth.signOut().catch(() => undefined);
      return profileCheck;
    }

    const mfaState = await inspectCurrentSessionMfaState();
    return {
      ok: true,
      profile: profileCheck.profile,
      session: {
        ...profileCheck.session,
        aal: mfaState.currentLevel ?? 'aal2',
        hasVerifiedMfa: mfaState.verifiedTotpFactors.length > 0,
      },
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      code: 'CONNECTION_ERROR',
      message: `Erro ao validar código MFA: ${message}`,
    };
  }
}

export async function signInWithPasskeyPortal(
  targetArea: PortalArea
): Promise<PortalAuthResult> {
  if (!isSupabaseConfigured || !supabase) {
    return {
      ok: false,
      code: 'SUPABASE_NOT_CONFIGURED',
      message: 'Cliente Supabase não está configurado.',
    };
  }

  const [capabilities, webAuthnEnv] = await Promise.all([
    fetchRemoteAuthCapabilities(),
    inspectWebAuthnEnvironment(),
  ]);

  if (capabilities.checked && !capabilities.passkeysEnabled) {
    return {
      ok: false,
      code: 'PASSKEY_DISABLED_ON_SERVER',
      message:
        'O acesso rápido com Passkey ainda não está disponível. Entre utilizando seu nome de usuário ou e-mail e senha.',
    };
  }

  if (!webAuthnEnv.canAttemptWebAuthnCeremony) {
    return {
      ok: false,
      code: 'WEBAUTHN_UNSUPPORTED',
      message: webAuthnEnv.diagnosticsMessage,
    };
  }

  try {
    await supabase.auth.signOut().catch(() => undefined);

    const { data, error } = await supabase.auth.signInWithPasskey();

    if (error) {
      const errCode = (error.code || '').toLowerCase();
      const errMsg = (error.message || '').toLowerCase();

      if (errCode === 'passkey_disabled' || errMsg.includes('passkeys are disabled')) {
        return {
          ok: false,
          code: 'PASSKEY_DISABLED_ON_SERVER',
          message:
            'O acesso rápido com Passkey ainda não está disponível neste momento. Entre utilizando seu nome de usuário ou e-mail e senha.',
        };
      }
      if (errMsg.includes('notallowederror') || errMsg.includes('abort') || errMsg.includes('cancel')) {
        return {
          ok: false,
          code: 'WEBAUTHN_UNSUPPORTED',
          message:
            'Solicitação de Passkey cancelada ou bloqueada pelo navegador/iframe. Em ambiente incorporado, abra o sistema diretamente em HTTPS.',
        };
      }
      if (errCode === 'webauthn_challenge_expired') {
        return {
          ok: false,
          code: 'INVALID_CREDENTIALS',
          message: 'O desafio WebAuthn expirou. Tente autenticar com Passkey novamente.',
        };
      }
      if (isNetworkOrConnectionFailure(error)) {
        return {
          ok: false,
          code: 'CONNECTION_ERROR',
          message: 'Falha de conexão com o servidor Supabase Auth ao validar Passkey.',
        };
      }
      return {
        ok: false,
        code: 'INVALID_CREDENTIALS',
        message: `Não foi possível entrar com Passkey: ${error.message}`,
      };
    }

    if (!data?.user || !data?.session) {
      await supabase.auth.signOut().catch(() => undefined);
      return {
        ok: false,
        code: 'UNKNOWN_AUTH_ERROR',
        message: 'O Supabase Auth não retornou sessão válida após a verificação da Passkey.',
      };
    }

    const profileCheck = await verifyProfileFromUser(data.user, targetArea);
    if (!profileCheck.ok) {
      await supabase.auth.signOut().catch(() => undefined);
      return profileCheck;
    }

    const mfaState = await inspectCurrentSessionMfaState();
    if (mfaState.requiresMfaChallenge) {
      return {
        ok: false,
        code: 'MFA_REQUIRED',
        message:
          'Confirme também o código de 6 dígitos do seu aplicativo autenticador (MFA).',
        mfaContext: {
          targetArea,
          userRole: profileCheck.session.role,
          displayName: profileCheck.session.displayName || 'Usuário',
          email: profileCheck.session.email,
          username: profileCheck.session.username,
          factors: mfaState.verifiedTotpFactors,
        },
      };
    }

    return {
      ok: true,
      profile: profileCheck.profile,
      session: {
        ...profileCheck.session,
        aal: mfaState.currentLevel ?? 'aal1',
        hasVerifiedMfa: mfaState.verifiedTotpFactors.length > 0,
      },
    };
  } catch (err) {
    await supabase.auth.signOut().catch(() => undefined);
    const message = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      code: 'WEBAUTHN_UNSUPPORTED',
      message: `Não foi possível concluir a leitura da Passkey: ${message}`,
    };
  }
}

export async function verifyCurrentUserStepUp(params: {
  method: 'totp' | 'password' | 'passkey';
  code?: string;
  factorId?: string;
  password?: string;
}): Promise<{ ok: boolean; message: string; upgradedAal?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { ok: false, message: 'Cliente Supabase não configurado.' };
  }

  try {
    const { data: userData, error: userErr } = await supabase.auth.getUser();
    const currentUser = userData.user;
    if (userErr || !currentUser) {
      return {
        ok: false,
        message: 'Sessão expirada. Faça login novamente.',
      };
    }

    if (params.method === 'totp') {
      const cleanCode = String(params.code || '').replace(/\D/g, '').trim();
      if (!/^\d{6}$/.test(cleanCode)) {
        return {
          ok: false,
          message: 'Informe o código de 6 dígitos do aplicativo autenticador.',
        };
      }
      let targetFactorId = params.factorId;
      if (!targetFactorId) {
        const mfaState = await inspectCurrentSessionMfaState();
        targetFactorId = mfaState.verifiedTotpFactors[0]?.id;
      }
      if (!targetFactorId) {
        return {
          ok: false,
          message: 'Nenhum aplicativo autenticador verificado foi encontrado na conta.',
        };
      }
      const { error } = await supabase.auth.mfa.challengeAndVerify({
        factorId: targetFactorId,
        code: cleanCode,
      });
      if (error) {
        return {
          ok: false,
          message: 'Código autenticador inválido ou expirado. Tente novamente.',
        };
      }
      return {
        ok: true,
        message: 'Identidade confirmada via aplicativo autenticador (MFA).',
        upgradedAal: 'aal2',
      };
    }

    if (params.method === 'passkey') {
      const capabilities = await fetchRemoteAuthCapabilities();
      if (capabilities.checked && !capabilities.passkeysEnabled) {
        return {
          ok: false,
          message: 'Passkeys desativadas no servidor Supabase Auth.',
        };
      }
      const { data: prevSess } = await supabase.auth.getSession();
      const { data, error } = await supabase.auth.signInWithPasskey();
      if (error || !data?.user) {
        return {
          ok: false,
          message: error?.message || 'Não foi possível validar sua Passkey.',
        };
      }
      if (data.user.id !== currentUser.id) {
        if (prevSess.session?.access_token && prevSess.session?.refresh_token) {
          await supabase.auth
            .setSession({
              access_token: prevSess.session.access_token,
              refresh_token: prevSess.session.refresh_token,
            })
            .catch(() => undefined);
        } else {
          await supabase.auth.signOut().catch(() => undefined);
        }
        return {
          ok: false,
          message: 'A Passkey utilizada pertence a outra conta.',
        };
      }
      return {
        ok: true,
        message: 'Identidade revalidada com Passkey.',
      };
    }

    // Password re-authentication validated directly by Supabase Auth
    const cleanPassword = params.password || '';
    if (!cleanPassword) {
      return { ok: false, message: 'Informe sua senha atual.' };
    }
    const authEmail = currentUser.email;
    if (!authEmail) {
      return {
        ok: false,
        message: 'Conta sem identificador de autenticação configurado.',
      };
    }
    const { data: reauthData, error: reauthErr } = await supabase.auth.signInWithPassword({
      email: authEmail,
      password: cleanPassword,
    });
    if (reauthErr || !reauthData.user || reauthData.user.id !== currentUser.id) {
      return {
        ok: false,
        message: 'Senha atual incorreta. Verifique e tente novamente.',
      };
    }
    return {
      ok: true,
      message: 'Senha confirmada com sucesso.',
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, message: `Falha na reautenticação: ${msg}` };
  }
}

export async function signInAdminWithSupabase(
  emailInput: string,
  passwordInput: string
): Promise<AdminAuthResult> {
  return signInPortalWithSupabase('admin', emailInput, passwordInput);
}

export async function restoreSupabaseSession(
  expectedArea?: PortalArea
): Promise<PortalAuthResult | null> {
  if (!isSupabaseConfigured || !supabase) {
    return null;
  }

  try {
    const { data, error } = await supabase.auth.getSession();
    if (error) {
      return {
        ok: false,
        code: 'CONNECTION_ERROR',
        message: `Falha ao verificar sessão existente no Supabase: ${error.message}`,
      };
    }

    const localUser = data.session?.user;
    if (!localUser) {
      return null;
    }

    // Validate JWT against Supabase Auth server so revoked/deleted/banned users cannot persist
    const { data: userData, error: userErr } = await supabase.auth.getUser();
    if (userErr) {
      if (isNetworkOrConnectionFailure(userErr)) {
        return {
          ok: false,
          code: 'CONNECTION_ERROR',
          message:
            'Falha de conexão ao revalidar a sessão com o Supabase Auth.',
        };
      }
      await supabase.auth.signOut().catch(() => undefined);
      return {
        ok: false,
        code: 'SESSION_INVALID',
        message:
          'Sua sessão expirou ou foi revogada. Faça login novamente via Supabase Auth.',
      };
    }

    const activeUser = userData.user;
    if (!activeUser) {
      await supabase.auth.signOut().catch(() => undefined);
      return null;
    }

    const profileCheck = await verifyProfileFromUser(activeUser, expectedArea);
    if (!profileCheck.ok) {
      await supabase.auth.signOut().catch(() => undefined);
      return profileCheck;
    }

    const mfaState = await inspectCurrentSessionMfaState();
    if (mfaState.requiresMfaChallenge) {
      const derivedArea: PortalArea =
        expectedArea ??
        (profileCheck.session.role === 'professional'
          ? 'professional'
          : profileCheck.session.role === 'admin' || profileCheck.session.role === 'master_admin'
          ? 'admin'
          : 'client');

      return {
        ok: false,
        code: 'MFA_REQUIRED',
        message:
          'Sua sessão requer a confirmação do código de 6 dígitos do aplicativo autenticador (MFA).',
        mfaContext: {
          targetArea: derivedArea,
          userRole: profileCheck.session.role,
          displayName: profileCheck.session.displayName || 'Usuário',
          email: profileCheck.session.email,
          username: profileCheck.session.username,
          factors: mfaState.verifiedTotpFactors,
        },
      };
    }

    return {
      ok: true,
      profile: profileCheck.profile,
      session: {
        ...profileCheck.session,
        aal: mfaState.currentLevel ?? 'aal1',
        hasVerifiedMfa: mfaState.verifiedTotpFactors.length > 0,
      },
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      code: 'CONNECTION_ERROR',
      message: `Falha de conexão ao restaurar sessão: ${message}`,
    };
  }
}

export async function restoreAdminSupabaseSession(): Promise<AdminAuthResult | null> {
  return restoreSupabaseSession('admin');
}

export async function signOutSupabaseSession(): Promise<void> {
  if (!isSupabaseConfigured || !supabase) return;
  await supabase.auth.signOut().catch(() => undefined);
}

export async function checkClientUsernameAvailable(
  usernameInput: string
): Promise<{ available: boolean; checkedRemotely: boolean }> {
  const clean = normalizeUsername(usernameInput);
  if (!isValidUsername(clean).valid) {
    return { available: false, checkedRemotely: false };
  }
  // Validação remota de unicidade ocorre durante o registro no servidor de autenticação.
  return { available: true, checkedRemotely: false };
}

export async function signUpClientWithSupabase(
  paramsOrEmail: ClientSignUpParams | string,
  legacyPassword?: string,
  legacyFullName?: string
): Promise<PortalAuthResult> {
  let fullName = '';
  let username = '';
  let whatsapp = '';
  let password = '';
  let confirmPassword: string | undefined = undefined;

  if (typeof paramsOrEmail === 'object') {
    fullName = paramsOrEmail.fullName?.trim() || '';
    username = normalizeUsername(paramsOrEmail.username || '');
    whatsapp = normalizeWhatsAppDigits(paramsOrEmail.whatsapp || '');
    password = paramsOrEmail.password || '';
    confirmPassword = paramsOrEmail.confirmPassword;
  } else {
    const email = paramsOrEmail.trim().toLowerCase();
    fullName = legacyFullName?.trim() || 'Cliente Salão';
    username = normalizeUsername(email.split('@')[0]);
    whatsapp = '';
    password = legacyPassword || '';
  }

  // 1. Validate full name
  if (!fullName || fullName.length < 3) {
    return {
      ok: false,
      code: 'INVALID_INPUT',
      message: 'Informe seu nome completo (mínimo de 3 caracteres).',
    };
  }

  // 2. Validate username
  const userCheck = isValidUsername(username);
  if (!userCheck.valid) {
    return {
      ok: false,
      code: 'INVALID_INPUT',
      message: userCheck.reason || 'Nome de usuário inválido.',
    };
  }

  // 3. Validate WhatsApp (when provided in object form)
  if (typeof paramsOrEmail === 'object' && !isValidWhatsApp(whatsapp)) {
    return {
      ok: false,
      code: 'INVALID_INPUT',
      message: 'Informe um número de WhatsApp válido com DDD (ex: (11) 99999-9999).',
    };
  }

  // 4. Validate password
  if (!password || password.length < 6 || password.length > 128) {
    return {
      ok: false,
      code: 'INVALID_INPUT',
      message: 'A senha deve ter entre 6 e 128 caracteres.',
    };
  }

  if (isWeakPassword(password, username)) {
    return {
      ok: false,
      code: 'INVALID_INPUT',
      message:
        'Escolha uma senha mais segura (não use seu nome de usuário nem sequências simples como 123456).',
    };
  }

  // 5. Validate password confirmation
  if (confirmPassword !== undefined && (confirmPassword.length > 128 || password !== confirmPassword)) {
    return {
      ok: false,
      code: 'INVALID_INPUT',
      message: 'A confirmação de senha não confere com a senha digitada.',
    };
  }

  if (!isSupabaseConfigured || !supabase) {
    return {
      ok: false,
      code: 'SUPABASE_NOT_CONFIGURED',
      message: 'Cliente Supabase não está configurado. Verifique a conexão com o banco.',
    };
  }

  const technicalEmail =
    typeof paramsOrEmail === 'string' && paramsOrEmail.includes('@')
      ? paramsOrEmail.trim().toLowerCase()
      : usernameToTechnicalEmail(username);

  try {
    await supabase.auth.signOut().catch(() => undefined);

    // CRITICAL: public sign-up ALWAYS assigns role 'client' via Supabase Auth directly
    const { data, error } = await supabase.auth.signUp({
      email: technicalEmail,
      password,
      options: {
        data: {
          full_name: fullName,
          username,
          whatsapp,
          role: 'client',
        },
      },
    });

    if (error) {
      const errMsg = (error.message || '').toLowerCase();
      const errCode = (error.code || '').toLowerCase();

      if (
        errCode === 'user_already_exists' ||
        errCode === 'email_exists' ||
        errMsg.includes('already registered') ||
        errMsg.includes('already exists') ||
        errMsg.includes('already been registered')
      ) {
        return {
          ok: false,
          code: 'INVALID_INPUT',
          message: 'Este nome de usuário já está em uso. Por favor, escolha outro nome de usuário.',
        };
      }

      if (errCode === 'email_address_invalid' || errMsg.includes('invalid email')) {
        return {
          ok: false,
          code: 'INVALID_INPUT',
          message:
            'Nome de usuário incompatível com a validação de identificador do servidor de autenticação. Tente outro nome de usuário sem caracteres especiais.',
        };
      }

      const mapped = mapSignInAuthError(error);
      return { ok: false, code: mapped.code, message: mapped.message };
    }

    if (!data.user) {
      return {
        ok: false,
        code: 'UNKNOWN_AUTH_ERROR',
        message: 'Não foi possível concluir o cadastro no Supabase. Tente novamente.',
      };
    }

    if (Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      return {
        ok: false,
        code: 'INVALID_INPUT',
        message: 'Este nome de usuário já está em uso. Por favor, escolha outro nome de usuário.',
      };
    }

    if (data.session) {
      const checkExisting = await verifyProfileFromUser(data.user, 'client');
      if (checkExisting.ok) return checkExisting;

      if (checkExisting.code === 'PROFILE_NOT_FOUND') {
        const { error: upsertErr } = await supabase.from('profiles').upsert({
          id: data.user.id,
          role: 'client',
          full_name: fullName,
          phone: whatsapp || null,
          is_active: true,
        });
        if (!upsertErr) {
          const retryCheck = await verifyProfileFromUser(data.user, 'client');
          if (retryCheck.ok) return retryCheck;
        }
      }
      return checkExisting;
    }

    const directLoginIdentifier =
      typeof paramsOrEmail === 'string' && paramsOrEmail.includes('@')
        ? technicalEmail
        : username;
    const directLogin = await signInPortalWithSupabase('client', directLoginIdentifier, password);
    if (directLogin.ok) {
      return directLogin;
    }

    if (directLogin.code === 'EMAIL_NOT_CONFIRMED') {
      return {
        ok: false,
        code: 'EMAIL_NOT_CONFIRMED',
        message:
          'Conta registrada, mas a confirmação de e-mail está pendente no servidor.',
      };
    }

    return directLogin;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      code: 'CONNECTION_ERROR',
      message: `Erro ao conectar com o servidor: ${message}`,
    };
  }
}

export async function requestProfessionalSignupWithSupabase(
  emailInput: string,
  passwordInput: string,
  fullNameInput: string,
  specialtyInput?: string
): Promise<{ ok: boolean; message: string }> {
  const cleanEmail = emailInput.trim().toLowerCase();
  const cleanPassword = passwordInput;
  const cleanName = fullNameInput.trim();

  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return { ok: false, message: 'Informe um e-mail válido para solicitar cadastro.' };
  }
  if (!cleanPassword || cleanPassword.length < 6) {
    return { ok: false, message: 'A senha deve ter pelo menos 6 caracteres.' };
  }
  if (!cleanName) {
    return { ok: false, message: 'Informe seu nome completo.' };
  }

  if (!isSupabaseConfigured || !supabase) {
    return { ok: false, message: 'Cliente Supabase não está configurado.' };
  }

  try {
    await supabase.auth.signOut().catch(() => undefined);

    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password: cleanPassword,
      options: {
        data: {
          full_name: cleanName,
          role: 'pending_professional',
          specialty: specialtyInput?.trim() || 'Especialista',
        },
      },
    });

    if (error) {
      const mapped = mapSignInAuthError(error);
      return { ok: false, message: mapped.message };
    }

    if (data.user && data.session) {
      await supabase
        .from('profiles')
        .upsert({
          id: data.user.id,
          role: 'pending_professional',
          full_name: cleanName,
          is_active: false,
        })
        .select('id')
        .maybeSingle();
      await supabase.auth.signOut().catch(() => undefined);
    }

    return {
      ok: true,
      message: 'Solicitação de cadastro enviada com sucesso! Aguarde a aprovação do administrador do salão.',
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, message: `Erro ao enviar solicitação: ${message}` };
  }
}

export async function requestPasswordResetWithSupabase(
  identifierInput: string
): Promise<{ ok: boolean; message: string }> {
  const rawTrimmed = identifierInput.trim();
  const normalizedRaw = rawTrimmed.startsWith('@') ? rawTrimmed.slice(1).trim() : rawTrimmed;
  if (!normalizedRaw) {
    return { ok: false, message: 'Informe seu e-mail ou nome de usuário.' };
  }

  const isEmail = normalizedRaw.includes('@');
  if (!isEmail || isTechnicalEmail(normalizedRaw)) {
    return {
      ok: true,
      message:
        'Contas criadas com nome de usuário possuem recuperação assistida pela equipe do Salão da Lili. Entre em contato com nossa recepção para redefinir sua senha com segurança.',
    };
  }

  const cleanEmail = normalizedRaw.toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return { ok: false, message: 'Informe um endereço de e-mail válido.' };
  }

  if (!isSupabaseConfigured || !supabase) {
    return { ok: false, message: 'Cliente Supabase não está configurado.' };
  }

  try {
    const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
      redirectTo: window.location.origin,
    });

    if (error) {
      // Prevent revealing whether email exists
      return {
        ok: true,
        message: 'Se o e-mail estiver cadastrado, você receberá as instruções de redefinição em instantes.',
      };
    }

    return {
      ok: true,
      message: 'Se o e-mail estiver cadastrado, você receberá as instruções de redefinição em instantes.',
    };
  } catch {
    return {
      ok: true,
      message: 'Se o e-mail estiver cadastrado, você receberá as instruções de redefinição em instantes.',
    };
  }
}

