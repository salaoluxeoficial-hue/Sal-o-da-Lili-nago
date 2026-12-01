-- ============================================================================
-- SALÃO DA LILI · ETAPA: SIMPLIFICAÇÃO DO CADASTRO E LOGIN DE CLIENTES
-- Migração 003: Autenticação por Nome de Usuário Exclusivo, WhatsApp & Proteção Anti-Abuso
-- 100% Idempotente, Não-Destrutiva e Compatível com o Schema Remoto Real:
--   public.profiles (id, role, full_name, avatar_url, phone, is_active, created_at, updated_at)
--   public.clients  (id, profile_id, notes, created_at, updated_at)
-- ============================================================================

-- 1. ADIÇÃO SEGURA E IDEMPOTENTE DE COLUNAS EM PROFILES
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS username text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS whatsapp text;

-- Índice exclusivo (case-insensitive) garantindo unicidade estrita de usernames não vazios
CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_username_lower
  ON public.profiles (lower(trim(username)))
  WHERE username IS NOT NULL AND trim(username) <> '';

-- 2. ADIÇÃO SEGURA E IDEMPOTENTE DE COLUNAS EM CLIENTS
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS username text;
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS whatsapp text;

CREATE UNIQUE INDEX IF NOT EXISTS idx_clients_username_lower
  ON public.clients (lower(trim(username)))
  WHERE username IS NOT NULL AND trim(username) <> '';

-- Garante unicidade de profile_id em clients de forma condicional e não-destrutiva
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'clients' AND column_name = 'profile_id'
  ) AND NOT EXISTS (
    SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'uq_clients_profile_id'
  ) AND NOT EXISTS (
    SELECT 1 FROM public.clients
    WHERE profile_id IS NOT NULL
    GROUP BY profile_id
    HAVING COUNT(*) > 1
  ) THEN
    CREATE UNIQUE INDEX uq_clients_profile_id
      ON public.clients (profile_id)
      WHERE profile_id IS NOT NULL;
  END IF;
END $$;

-- 3. RATE LIMITING PERSISTENTE E ATÔMICO ENTRE INSTÂNCIAS (PROTEÇÃO ANTI-ABUSO)
-- Tabela bloqueada via RLS para anon/authenticated; manipulada exclusivamente por service_role via RPC.
CREATE TABLE IF NOT EXISTS public.auth_rate_limits (
  bucket_key text PRIMARY KEY,
  hit_count integer NOT NULL DEFAULT 1,
  window_started_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.auth_rate_limits ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.consume_auth_rate_limit(
  p_bucket_key text,
  p_max_hits integer DEFAULT 10,
  p_window_seconds integer DEFAULT 900
)
RETURNS TABLE (
  allowed boolean,
  remaining integer,
  retry_after_seconds integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := now();
  v_max integer := GREATEST(1, COALESCE(p_max_hits, 10));
  v_win integer := GREATEST(1, COALESCE(p_window_seconds, 900));
  v_count integer;
  v_started timestamptz;
  v_elapsed integer;
BEGIN
  IF p_bucket_key IS NULL OR trim(p_bucket_key) = '' THEN
    RETURN QUERY SELECT false, 0, v_win;
    RETURN;
  END IF;

  INSERT INTO public.auth_rate_limits (bucket_key, hit_count, window_started_at, updated_at)
  VALUES (p_bucket_key, 1, v_now, v_now)
  ON CONFLICT (bucket_key) DO UPDATE
  SET hit_count = CASE
        WHEN EXTRACT(EPOCH FROM (v_now - public.auth_rate_limits.window_started_at)) >= v_win THEN 1
        ELSE LEAST(public.auth_rate_limits.hit_count + 1, v_max + 1)
      END,
      window_started_at = CASE
        WHEN EXTRACT(EPOCH FROM (v_now - public.auth_rate_limits.window_started_at)) >= v_win THEN v_now
        ELSE public.auth_rate_limits.window_started_at
      END,
      updated_at = v_now
  RETURNING hit_count, window_started_at
  INTO v_count, v_started;

  v_elapsed := GREATEST(0, floor(EXTRACT(EPOCH FROM (v_now - v_started)))::integer);

  IF v_count > v_max THEN
    RETURN QUERY SELECT false, 0, GREATEST(1, v_win - v_elapsed);
    RETURN;
  END IF;

  RETURN QUERY SELECT true, GREATEST(0, v_max - v_count), 0;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_auth_rate_limit(text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_auth_rate_limit(text, integer, integer) TO service_role;

-- 4. FUNÇÃO RPC SERVER-ONLY PARA VERIFICAÇÃO DE DISPONIBILIDADE DE USERNAME
-- Restrita exclusivamente ao papel service_role (Edge Function client-register)
-- para impedir enumeração anônima de usuários via API pública.
CREATE OR REPLACE FUNCTION public.check_username_available(p_username text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean text := lower(trim(COALESCE(p_username, '')));
BEGIN
  IF v_clean IS NULL OR length(v_clean) < 3 OR length(v_clean) > 30 THEN
    RETURN false;
  END IF;

  IF v_clean !~ '^[a-z0-9][a-z0-9._-]{1,28}[a-z0-9]$' THEN
    RETURN false;
  END IF;

  IF position('..' in v_clean) > 0
     OR position('--' in v_clean) > 0
     OR position('__' in v_clean) > 0 THEN
    RETURN false;
  END IF;

  IF v_clean IN (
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
    'vip'
  ) THEN
    RETURN false;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.profiles
    WHERE username IS NOT NULL AND lower(trim(username)) = v_clean
  ) THEN
    RETURN false;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.clients
    WHERE username IS NOT NULL AND lower(trim(username)) = v_clean
  ) THEN
    RETURN false;
  END IF;

  IF EXISTS (
    SELECT 1 FROM auth.users
    WHERE lower(trim(email)) = v_clean || '@cliente.salaodalili.com.br'
  ) THEN
    RETURN false;
  END IF;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.check_username_available(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_username_available(text) TO service_role;

-- 5. ATUALIZAÇÃO COMPATÍVEL DO TRIGGER DE CRIAÇÃO DE USUÁRIOS AUTH
-- Preserva contas antigas com e-mail real (não gera username automático para quem
-- usa e-mail real, evitando colisões entre contas de clientes/profissionais/admins).
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_requested_role text;
  v_safe_role text;
  v_is_active boolean;
  v_full_name text;
  v_email_lower text;
  v_meta_username text;
  v_username text;
  v_whatsapp text;
  v_has_profile_id boolean;
  v_has_user_id boolean;
BEGIN
  -- Segurança: cadastro público nunca pode atribuir admin, master_admin ou professional ativo
  v_requested_role := lower(COALESCE(NEW.raw_user_meta_data->>'role', 'client'));
  IF v_requested_role = 'pending_professional' THEN
    v_safe_role := 'pending_professional';
    v_is_active := false;
  ELSE
    v_safe_role := 'client';
    v_is_active := true;
  END IF;

  v_email_lower := lower(trim(COALESCE(NEW.email, '')));

  v_full_name := COALESCE(
    NULLIF(trim(NEW.raw_user_meta_data->>'full_name'), ''),
    NULLIF(split_part(v_email_lower, '@', 1), ''),
    'Cliente Salão'
  );

  -- Extrai username apenas se informado nos metadados OU se for identificador técnico de cliente
  v_meta_username := NULLIF(lower(trim(COALESCE(NEW.raw_user_meta_data->>'username', ''))), '');
  IF v_meta_username IS NOT NULL THEN
    v_username := v_meta_username;
  ELSIF v_email_lower LIKE '%@cliente.salaodalili.com.br' THEN
    v_username := NULLIF(split_part(v_email_lower, '@', 1), '');
  ELSE
    v_username := NULL;
  END IF;

  v_whatsapp := NULLIF(
    trim(
      COALESCE(
        NULLIF(NEW.raw_user_meta_data->>'whatsapp', ''),
        NULLIF(NEW.raw_user_meta_data->>'phone', ''),
        ''
      )
    ),
    ''
  );

  INSERT INTO public.profiles (id, role, full_name, phone, username, whatsapp, is_active)
  VALUES (NEW.id, v_safe_role, v_full_name, v_whatsapp, v_username, v_whatsapp, v_is_active)
  ON CONFLICT (id) DO UPDATE
  SET full_name = COALESCE(NULLIF(trim(public.profiles.full_name), ''), EXCLUDED.full_name),
      username = COALESCE(NULLIF(trim(public.profiles.username), ''), EXCLUDED.username),
      whatsapp = COALESCE(NULLIF(trim(public.profiles.whatsapp), ''), EXCLUDED.whatsapp),
      phone = COALESCE(NULLIF(trim(public.profiles.phone), ''), EXCLUDED.phone),
      updated_at = now();

  -- Cria/sincroniza registro correspondente em public.clients para clientes ativos
  IF v_safe_role = 'client' THEN
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'clients' AND column_name = 'profile_id'
    ) INTO v_has_profile_id;

    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'clients' AND column_name = 'user_id'
    ) INTO v_has_user_id;

    IF v_has_profile_id THEN
      IF NOT EXISTS (SELECT 1 FROM public.clients WHERE profile_id = NEW.id) THEN
        INSERT INTO public.clients (profile_id, notes, username, whatsapp)
        VALUES (NEW.id, '', v_username, v_whatsapp);
      ELSE
        UPDATE public.clients
        SET username = COALESCE(NULLIF(trim(username), ''), v_username),
            whatsapp = COALESCE(NULLIF(trim(whatsapp), ''), v_whatsapp),
            updated_at = now()
        WHERE profile_id = NEW.id;
      END IF;
    ELSIF v_has_user_id THEN
      EXECUTE
        'INSERT INTO public.clients (user_id, name, email, username, whatsapp, phone, tier)
         SELECT $1, $2, $3, $4, COALESCE($5, ''''), COALESCE($5, ''''), ''Novo''
         WHERE NOT EXISTS (SELECT 1 FROM public.clients WHERE user_id = $1)'
      USING NEW.id, v_full_name, v_email_lower, v_username, v_whatsapp;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_trigger t
    JOIN pg_class c ON c.oid = t.tgrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'auth'
      AND c.relname = 'users'
      AND t.tgname = 'on_auth_user_created'
  ) THEN
    CREATE TRIGGER on_auth_user_created
      AFTER INSERT ON auth.users
      FOR EACH ROW
      EXECUTE FUNCTION public.handle_new_auth_user();
  END IF;
END $$;

REVOKE ALL ON FUNCTION public.handle_new_auth_user() FROM PUBLIC, anon, authenticated;

