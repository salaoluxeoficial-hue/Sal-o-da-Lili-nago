import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const DEFAULT_ALLOWED_ORIGINS = [
  'https://ais-dev-ht2j4qvjvxtl6oa4wtyqim-105927935909.us-east1.run.app',
  'https://ais-pre-ht2j4qvjvxtl6oa4wtyqim-105927935909.us-east1.run.app',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
];

const TECHNICAL_EMAIL_DOMAIN = 'cliente.salaodalili.com.br';

const RESERVED_USERNAMES = new Set([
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
]);

// L1 in-memory burst guard (defense-in-depth when Migration 003 DB rate limiter is not yet applied)
const isolateBurstStore = new Map<string, { count: number; resetAt: number }>();

function buildAllowedOrigins(): Set<string> {
  const allowed = new Set<string>(DEFAULT_ALLOWED_ORIGINS);
  const envOrigins = Deno.env.get('ALLOWED_ORIGINS') ?? '';
  for (const item of envOrigins.split(',')) {
    const clean = item.trim().replace(/\/+$/, '');
    if (clean) allowed.add(clean);
  }
  const appUrl = Deno.env.get('APP_URL')?.trim();
  if (appUrl) {
    try {
      allowed.add(new URL(appUrl).origin);
    } catch {
      // ignore invalid APP_URL
    }
  }
  return allowed;
}

function resolveCorsHeaders(req: Request): {
  allowed: boolean;
  headers: Record<string, string>;
} {
  const rawOrigin = req.headers.get('Origin')?.trim() ?? '';
  let normalizedOrigin = '';
  if (rawOrigin) {
    try {
      normalizedOrigin = new URL(rawOrigin).origin;
    } catch {
      return {
        allowed: false,
        headers: {
          Vary: 'Origin',
          'X-Content-Type-Options': 'nosniff',
          'Referrer-Policy': 'no-referrer',
        },
      };
    }
  }

  const allowedOrigins = buildAllowedOrigins();

  const baseHeaders: Record<string, string> = {
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
  };

  if (!normalizedOrigin) {
    return { allowed: true, headers: baseHeaders };
  }

  if (!allowedOrigins.has(normalizedOrigin)) {
    return {
      allowed: false,
      headers: {
        Vary: 'Origin',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'no-referrer',
      },
    };
  }

  return {
    allowed: true,
    headers: {
      ...baseHeaders,
      'Access-Control-Allow-Origin': normalizedOrigin,
    },
  };
}

function jsonResponse(
  status: number,
  body: Record<string, unknown>,
  corsHeaders: Record<string, string>,
  extraHeaders?: Record<string, string>
) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      ...(extraHeaders ?? {}),
    },
  });
}

function normalizeUsername(input: unknown): string {
  return String(input ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9._-]/g, '')
    .slice(0, 30);
}

function validateUsername(username: string): { valid: boolean; reason?: string } {
  if (!username || username.length < 3) {
    return { valid: false, reason: 'O nome de usuário deve ter no mínimo 3 caracteres.' };
  }
  if (username.length > 30) {
    return { valid: false, reason: 'O nome de usuário deve ter no máximo 30 caracteres.' };
  }
  if (!/^[a-z0-9][a-z0-9._-]{1,28}[a-z0-9]$/.test(username)) {
    return {
      valid: false,
      reason:
        'O nome de usuário deve começar e terminar com letras ou números (sem espaços ou pontuação nas pontas).',
    };
  }
  if (username.includes('..') || username.includes('--') || username.includes('__')) {
    return {
      valid: false,
      reason: 'O nome de usuário não pode conter caracteres especiais consecutivos.',
    };
  }
  if (RESERVED_USERNAMES.has(username)) {
    return { valid: false, reason: 'Este nome de usuário é reservado do sistema. Escolha outro.' };
  }
  return { valid: true };
}

function normalizeWhatsAppDigits(input: unknown): string {
  return String(input ?? '').replace(/\D/g, '').slice(0, 13);
}

function isValidWhatsApp(digits: string): boolean {
  const localDigits = digits.length > 11 && digits.startsWith('55') ? digits.slice(2) : digits;
  return localDigits.length >= 10 && localDigits.length <= 11;
}

function extractClientIp(req: Request): string {
  const cfIp = req.headers.get('cf-connecting-ip')?.trim();
  if (cfIp) return cfIp;
  const realIp = req.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;
  const xff = req.headers.get('x-forwarded-for');
  if (xff) {
    const first = xff.split(',')[0]?.trim();
    if (first) return first;
  }
  return '';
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

function isWeakClientPassword(password: string, username: string): boolean {
  const lower = password.toLowerCase().trim();
  if (!lower || lower.length < 6) return true;
  if (lower === username.toLowerCase()) return true;
  if (COMMON_WEAK_PASSWORDS.has(lower)) return true;
  if (/^(.)\1+$/.test(lower)) return true;
  return false;
}

async function hmacSha256Hex(secret: string, value: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(value));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function checkIsolateRateLimit(
  bucketKey: string,
  maxHits: number,
  windowSeconds: number
): { allowed: boolean; retryAfterSeconds: number } {
  const now = Date.now();
  if (isolateBurstStore.size > 1000) {
    for (const [k, v] of isolateBurstStore.entries()) {
      if (v.resetAt <= now) isolateBurstStore.delete(k);
    }
  }
  const existing = isolateBurstStore.get(bucketKey);
  if (!existing || existing.resetAt <= now) {
    isolateBurstStore.set(bucketKey, { count: 1, resetAt: now + windowSeconds * 1000 });
    return { allowed: true, retryAfterSeconds: 0 };
  }
  if (existing.count >= maxHits) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }
  existing.count += 1;
  return { allowed: true, retryAfterSeconds: 0 };
}

function isMissingDatabaseArtifactError(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  const code = String(err.code ?? '').toUpperCase();
  const msg = String(err.message ?? '').toLowerCase();
  return (
    code === '42703' ||
    code === '42883' ||
    code === 'PGRST202' ||
    code === 'PGRST204' ||
    code === '42P01' ||
    msg.includes('could not find the function') ||
    msg.includes('does not exist') ||
    msg.includes('schema cache')
  );
}

async function consumePersistentRateLimit(
  supabaseAdmin: ReturnType<typeof createClient>,
  bucketKey: string,
  maxHits: number,
  windowSeconds: number
): Promise<{ allowed: boolean; retryAfterSeconds: number; unavailable?: boolean }> {
  const { data, error } = await supabaseAdmin.rpc('consume_auth_rate_limit', {
    p_bucket_key: bucketKey,
    p_max_hits: maxHits,
    p_window_seconds: windowSeconds,
  });

  if (error) {
    if (isMissingDatabaseArtifactError(error)) {
      const local = checkIsolateRateLimit(bucketKey, maxHits, windowSeconds);
      return { ...local, unavailable: true };
    }
    console.error('[client-register] Rate limit RPC error:', error.code, error.message);
    const local = checkIsolateRateLimit(bucketKey, maxHits, windowSeconds);
    return { ...local, unavailable: true };
  }

  const row = Array.isArray(data) ? data[0] : data;
  if (!row || typeof row.allowed !== 'boolean') {
    const local = checkIsolateRateLimit(bucketKey, maxHits, windowSeconds);
    return { ...local, unavailable: true };
  }

  return {
    allowed: Boolean(row.allowed),
    retryAfterSeconds: Number(row.retry_after_seconds ?? 60),
  };
}

async function verifyTurnstileToken(
  token: string,
  clientIp: string
): Promise<{ ok: boolean; reason?: string }> {
  const secretKey = Deno.env.get('TURNSTILE_SECRET_KEY')?.trim() ?? '';
  const explicitlyRequired = Deno.env.get('TURNSTILE_REQUIRED') === 'true';

  if (!secretKey) {
    if (explicitlyRequired) {
      console.error('[client-register] TURNSTILE_REQUIRED=true but TURNSTILE_SECRET_KEY is missing.');
      return { ok: false, reason: 'SERVER_CONFIG_ERROR' };
    }
    return { ok: true };
  }

  if (!token || token.length > 4096) {
    return { ok: false, reason: 'CAPTCHA_REQUIRED' };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);

  try {
    const form = new URLSearchParams({
      secret: secretKey,
      response: token,
    });
    if (clientIp) {
      form.set('remoteip', clientIp);
    }

    const resp = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
      signal: controller.signal,
    });

    if (!resp.ok) {
      console.error('[client-register] Turnstile HTTP error:', resp.status);
      return { ok: false, reason: 'CAPTCHA_VERIFY_UNAVAILABLE' };
    }

    const result = (await resp.json()) as {
      success?: boolean;
      hostname?: string;
      'error-codes'?: string[];
    };

    if (!result.success) {
      console.warn('[client-register] Turnstile rejected token:', result['error-codes'] ?? []);
      return { ok: false, reason: 'CAPTCHA_FAILED' };
    }

    const expectedHost = Deno.env.get('TURNSTILE_EXPECTED_HOSTNAME')?.trim();
    if (expectedHost && result.hostname && result.hostname !== expectedHost) {
      console.warn('[client-register] Turnstile hostname mismatch:', result.hostname);
      return { ok: false, reason: 'CAPTCHA_FAILED' };
    }

    return { ok: true };
  } catch (err) {
    console.error('[client-register] Turnstile verification request failed:', err);
    return { ok: false, reason: 'CAPTCHA_VERIFY_UNAVAILABLE' };
  } finally {
    clearTimeout(timeout);
  }
}

async function rollbackCreatedClient(
  supabaseAdmin: ReturnType<typeof createClient>,
  userId: string
): Promise<void> {
  const { error: clientDelErr } = await supabaseAdmin
    .from('clients')
    .delete()
    .eq('profile_id', userId);
  if (clientDelErr && !isMissingDatabaseArtifactError(clientDelErr)) {
    console.error('[client-register] Rollback clients delete error:', userId, clientDelErr.code);
  }

  const { error: profDelErr } = await supabaseAdmin
    .from('profiles')
    .delete()
    .eq('id', userId);
  if (profDelErr && !isMissingDatabaseArtifactError(profDelErr)) {
    console.error('[client-register] Rollback profiles delete error:', userId, profDelErr.code);
  }

  const { error: authDelErr } = await supabaseAdmin.auth.admin.deleteUser(userId);
  if (authDelErr) {
    console.error(
      '[client-register] CRITICAL: rollback deleteUser failed for user:',
      userId,
      authDelErr.message
    );
  }
}

Deno.serve(async (req: Request) => {
  const cors = resolveCorsHeaders(req);

  if (!cors.allowed) {
    return jsonResponse(
      403,
      { code: 'ORIGIN_NOT_ALLOWED', error: 'Origem da requisição não autorizada.' },
      cors.headers
    );
  }

  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: cors.headers });
  }

  if (req.method !== 'POST') {
    return jsonResponse(
      405,
      { code: 'METHOD_NOT_ALLOWED', error: 'Método não permitido.' },
      cors.headers
    );
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

  if (!supabaseUrl || !serviceRoleKey) {
    console.error('[client-register] Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
    return jsonResponse(
      500,
      {
        code: 'SERVER_CONFIG_ERROR',
        error: 'Configuração do servidor de cadastro indisponível.',
      },
      cors.headers
    );
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  const clientIp = extractClientIp(req);
  const uaFingerprint = (req.headers.get('user-agent') ?? '').trim().slice(0, 120);
  const rateLimitPepper = Deno.env.get('RATE_LIMIT_PEPPER')?.trim() || serviceRoleKey;
  const ipIdentity = clientIp || `missing-ip:${uaFingerprint || 'unknown'}`;
  const ipHash = await hmacSha256Hex(rateLimitPepper, `salao-lili-rl-ip:${ipIdentity}`);

  // Persistent concurrency-safe IP rate limits (1m burst + 15m sustained)
  const ipBurst = await consumePersistentRateLimit(
    supabaseAdmin,
    `client_reg_ip_1m:${ipHash}`,
    5,
    60
  );
  if (!ipBurst.allowed) {
    return jsonResponse(
      429,
      {
        code: 'TOO_MANY_REQUESTS',
        error: 'Muitas tentativas de cadastro em sequência. Aguarde alguns instantes e tente novamente.',
      },
      cors.headers,
      { 'Retry-After': String(ipBurst.retryAfterSeconds) }
    );
  }

  const ipSustained = await consumePersistentRateLimit(
    supabaseAdmin,
    `client_reg_ip_15m:${ipHash}`,
    15,
    900
  );
  if (!ipSustained.allowed) {
    return jsonResponse(
      429,
      {
        code: 'TOO_MANY_REQUESTS',
        error: 'Limite de tentativas atingido para este endereço. Aguarde alguns minutos antes de tentar novamente.',
      },
      cors.headers,
      { 'Retry-After': String(ipSustained.retryAfterSeconds) }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return jsonResponse(
      400,
      { code: 'INVALID_INPUT', error: 'Corpo da requisição inválido.' },
      cors.headers
    );
  }

  const fullName = String(body.fullName ?? '').trim();
  const username = normalizeUsername(body.username);
  const whatsapp = normalizeWhatsAppDigits(body.whatsapp);
  const password = String(body.password ?? '');
  const confirmPassword =
    body.confirmPassword !== undefined ? String(body.confirmPassword) : undefined;
  const turnstileToken = String(body.turnstileToken ?? '').trim();

  // Verify Turnstile token on server when configured
  const turnstileResult = await verifyTurnstileToken(turnstileToken, clientIp);
  if (!turnstileResult.ok) {
    if (turnstileResult.reason === 'SERVER_CONFIG_ERROR') {
      return jsonResponse(
        500,
        { code: 'SERVER_CONFIG_ERROR', error: 'Verificação de segurança indisponível no momento.' },
        cors.headers
      );
    }
    if (turnstileResult.reason === 'CAPTCHA_REQUIRED') {
      return jsonResponse(
        400,
        { code: 'CAPTCHA_REQUIRED', error: 'Conclua a verificação de segurança antes de criar a conta.' },
        cors.headers
      );
    }
    return jsonResponse(
      403,
      {
        code: 'CAPTCHA_FAILED',
        error: 'Verificação de segurança inválida ou expirada. Atualize o desafio e tente novamente.',
      },
      cors.headers
    );
  }

  if (!fullName || fullName.length < 3 || fullName.length > 120) {
    return jsonResponse(
      400,
      {
        code: 'INVALID_INPUT',
        error: 'Informe seu nome completo (entre 3 e 120 caracteres).',
      },
      cors.headers
    );
  }

  const usernameCheck = validateUsername(username);
  if (!usernameCheck.valid) {
    return jsonResponse(
      400,
      {
        code: 'INVALID_INPUT',
        error: usernameCheck.reason ?? 'Nome de usuário inválido.',
      },
      cors.headers
    );
  }

  // Per-username persistent rate limit against targeted enumeration/brute force
  const userHash = await hmacSha256Hex(rateLimitPepper, `salao-lili-rl-user:${username}`);
  const userLimit = await consumePersistentRateLimit(
    supabaseAdmin,
    `client_reg_user_15m:${userHash}`,
    5,
    900
  );
  if (!userLimit.allowed) {
    return jsonResponse(
      429,
      {
        code: 'TOO_MANY_REQUESTS',
        error: 'Muitas tentativas para este nome de usuário. Aguarde alguns minutos.',
      },
      cors.headers,
      { 'Retry-After': String(userLimit.retryAfterSeconds) }
    );
  }

  if (!isValidWhatsApp(whatsapp)) {
    return jsonResponse(
      400,
      {
        code: 'INVALID_INPUT',
        error: 'Informe um número de WhatsApp válido com DDD.',
      },
      cors.headers
    );
  }

  if (!password || password.length < 6 || password.length > 128) {
    return jsonResponse(
      400,
      {
        code: 'INVALID_INPUT',
        error: 'A senha deve ter entre 6 e 128 caracteres.',
      },
      cors.headers
    );
  }

  if (isWeakClientPassword(password, username)) {
    return jsonResponse(
      400,
      {
        code: 'INVALID_INPUT',
        error:
          'Escolha uma senha mais segura (não use seu nome de usuário nem sequências simples como 123456).',
      },
      cors.headers
    );
  }

  if (confirmPassword !== undefined && (confirmPassword.length > 128 || password !== confirmPassword)) {
    return jsonResponse(
      400,
      {
        code: 'INVALID_INPUT',
        error: 'A confirmação de senha não confere com a senha digitada.',
      },
      cors.headers
    );
  }

  // 1. Server-only pre-check username availability (RPC is restricted to service_role)
  const rpcRes = await supabaseAdmin.rpc('check_username_available', {
    p_username: username,
  });
  if (rpcRes.error) {
    if (!isMissingDatabaseArtifactError(rpcRes.error)) {
      console.error(
        '[client-register] check_username_available RPC error:',
        rpcRes.error.code,
        rpcRes.error.message
      );
      return jsonResponse(
        500,
        {
          code: 'SERVER_ERROR',
          error: 'Não foi possível validar a disponibilidade do nome de usuário no momento.',
        },
        cors.headers
      );
    }
  } else if (rpcRes.data === false) {
    return jsonResponse(
      409,
      {
        code: 'USERNAME_TAKEN',
        error: 'Este nome de usuário já está em uso. Por favor, escolha outro nome de usuário.',
      },
      cors.headers
    );
  }

  const technicalEmail = `${username}@${TECHNICAL_EMAIL_DOMAIN}`;

  // 2. Create Auth user ONLY as 'client' with email_confirm: true
  const { data: createdAuth, error: createErr } = await supabaseAdmin.auth.admin.createUser({
    email: technicalEmail,
    password,
    email_confirm: true,
    user_metadata: {
      full_name: fullName,
      username,
      whatsapp,
      role: 'client',
    },
  });

  if (createErr) {
    const msgLower = (createErr.message ?? '').toLowerCase();
    const codeLower = String((createErr as { code?: string }).code ?? '').toLowerCase();

    if (
      codeLower === 'email_exists' ||
      codeLower === 'user_already_exists' ||
      msgLower.includes('already been registered') ||
      msgLower.includes('already registered') ||
      msgLower.includes('already exists')
    ) {
      return jsonResponse(
        409,
        {
          code: 'USERNAME_TAKEN',
          error: 'Este nome de usuário já está em uso. Por favor, escolha outro nome de usuário.',
        },
        cors.headers
      );
    }

    if (
      codeLower === 'over_request_rate_limit' ||
      codeLower === 'over_email_send_rate_limit' ||
      codeLower === 'too_many_requests' ||
      msgLower.includes('rate limit')
    ) {
      return jsonResponse(
        429,
        {
          code: 'TOO_MANY_REQUESTS',
          error: 'Limite temporário de solicitações atingido. Aguarde alguns minutos.',
        },
        cors.headers
      );
    }

    if (codeLower === 'weak_password' || msgLower.includes('password')) {
      return jsonResponse(
        400,
        {
          code: 'INVALID_INPUT',
          error: 'A senha informada não atende aos requisitos mínimos de segurança.',
        },
        cors.headers
      );
    }

    console.error('[client-register] auth.admin.createUser failed:', codeLower, createErr.message);
    return jsonResponse(
      400,
      {
        code: 'AUTH_CREATE_FAILED',
        error: 'Não foi possível criar a conta do cliente. Confira os dados informados.',
      },
      cors.headers
    );
  }

  const createdUser = createdAuth.user;
  if (!createdUser) {
    return jsonResponse(
      500,
      {
        code: 'UNKNOWN_ERROR',
        error: 'Não foi possível concluir a criação da conta. Tente novamente.',
      },
      cors.headers
    );
  }

  // 3. Synchronize profiles & clients explicitly checking EVERY { error }
  try {
    const { data: existingProfile, error: profFetchErr } = await supabaseAdmin
      .from('profiles')
      .select('id')
      .eq('id', createdUser.id)
      .maybeSingle();

    if (profFetchErr) {
      throw Object.assign(new Error('PROFILE_FETCH_FAILED'), {
        pgCode: profFetchErr.code,
        detail: profFetchErr.message,
      });
    }

    if (!existingProfile) {
      const { error: profInsErr } = await supabaseAdmin.from('profiles').insert({
        id: createdUser.id,
        role: 'client',
        full_name: fullName,
        phone: whatsapp,
        is_active: true,
      });

      if (profInsErr && profInsErr.code !== '23505') {
        throw Object.assign(new Error('PROFILE_INSERT_FAILED'), {
          pgCode: profInsErr.code,
          detail: profInsErr.message,
        });
      }
    } else {
      const { error: profUpdErr } = await supabaseAdmin
        .from('profiles')
        .update({
          full_name: fullName,
          phone: whatsapp,
          is_active: true,
          updated_at: new Date().toISOString(),
        })
        .eq('id', createdUser.id);

      if (profUpdErr) {
        throw Object.assign(new Error('PROFILE_UPDATE_FAILED'), {
          pgCode: profUpdErr.code,
          detail: profUpdErr.message,
        });
      }
    }

    // Best-effort sync of Migration 003 columns on profiles (throw on real errors like 23505)
    const { error: profMetaErr } = await supabaseAdmin
      .from('profiles')
      .update({ username, whatsapp })
      .eq('id', createdUser.id);

    if (profMetaErr && !isMissingDatabaseArtifactError(profMetaErr)) {
      throw Object.assign(new Error('PROFILE_USERNAME_SYNC_FAILED'), {
        pgCode: profMetaErr.code,
        detail: profMetaErr.message,
      });
    }

    const { data: existingClient, error: clientFetchErr } = await supabaseAdmin
      .from('clients')
      .select('id')
      .eq('profile_id', createdUser.id)
      .maybeSingle();

    if (clientFetchErr) {
      throw Object.assign(new Error('CLIENT_FETCH_FAILED'), {
        pgCode: clientFetchErr.code,
        detail: clientFetchErr.message,
      });
    }

    if (!existingClient) {
      const { error: clientInsErr } = await supabaseAdmin.from('clients').insert({
        profile_id: createdUser.id,
        notes: '',
      });

      if (clientInsErr && clientInsErr.code !== '23505') {
        throw Object.assign(new Error('CLIENT_INSERT_FAILED'), {
          pgCode: clientInsErr.code,
          detail: clientInsErr.message,
        });
      }
    }

    const { error: clientMetaErr } = await supabaseAdmin
      .from('clients')
      .update({ username, whatsapp })
      .eq('profile_id', createdUser.id);

    if (clientMetaErr && !isMissingDatabaseArtifactError(clientMetaErr)) {
      throw Object.assign(new Error('CLIENT_USERNAME_SYNC_FAILED'), {
        pgCode: clientMetaErr.code,
        detail: clientMetaErr.message,
      });
    }
  } catch (dbErr) {
    const pgCode = String((dbErr as { pgCode?: string })?.pgCode ?? '');
    const detail = String((dbErr as { detail?: string })?.detail ?? dbErr);
    console.error('[client-register] DB sync failed; rolling back user:', createdUser.id, pgCode, detail);

    await rollbackCreatedClient(supabaseAdmin, createdUser.id);

    if (pgCode === '23505') {
      return jsonResponse(
        409,
        {
          code: 'USERNAME_TAKEN',
          error: 'Este nome de usuário já está em uso. Por favor, escolha outro nome de usuário.',
        },
        cors.headers
      );
    }

    return jsonResponse(
      500,
      {
        code: 'PROFILE_SYNC_FAILED',
        error: 'Não foi possível inicializar seu cadastro no momento. Tente novamente em instantes.',
      },
      cors.headers
    );
  }

  return jsonResponse(
    201,
    {
      ok: true,
      userId: createdUser.id,
      username,
      role: 'client',
    },
    cors.headers
  );
});
