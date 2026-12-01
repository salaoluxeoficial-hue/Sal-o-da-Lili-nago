-- ============================================================================
-- SALÃO DA LILI · MIGRAÇÃO 006: CONCILIAÇÃO COMPLETA DE SCHEMA, PERFIL DO
-- CLIENTE, CATÁLOGO, AGENDA, CHAT (CONVERSATIONS) E RLS SEGURO
-- ============================================================================
-- REGRAS OBRIGATÓRIAS:
--   * 100% incremental, condicional e idempotente.
--   * NUNCA executa DROP TABLE, TRUNCATE ou DELETE destrutivo.
--   * Preserva integralmente tabelas, registros, usuários, roles e políticas.
--   * Compatível com o banco remoto real (profile_id / conversations / messages).
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. PERFIS DE AUTENTICAÇÃO (public.profiles)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'client',
  full_name text,
  avatar_url text,
  phone text,
  username text,
  whatsapp text,
  bio text,
  specialty text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS username text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS whatsapp text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS bio text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS specialty text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS phone text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS avatar_url text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'idx_profiles_username_lower'
  ) AND NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE username IS NOT NULL AND trim(username) <> ''
    GROUP BY lower(trim(username))
    HAVING COUNT(*) > 1
  ) THEN
    CREATE UNIQUE INDEX idx_profiles_username_lower
      ON public.profiles (lower(trim(username)))
      WHERE username IS NOT NULL AND trim(username) <> '';
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 2. CLIENTES (public.clients — preservando profile_id e notes existentes)
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regclass('public.clients') IS NULL THEN
    CREATE TABLE public.clients (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      profile_id uuid UNIQUE REFERENCES public.profiles(id) ON DELETE SET NULL,
      username text,
      whatsapp text DEFAULT '',
      notes text DEFAULT '',
      preferred_channel text NOT NULL DEFAULT 'WhatsApp',
      preferred_professional text DEFAULT '',
      preferred_professional_id uuid,
      allergies text DEFAULT '',
      important_notes text DEFAULT '',
      avatar_adjustment jsonb NOT NULL DEFAULT '{"position":"center","fit":"cover"}'::jsonb,
      banner_url text,
      banner_adjustment jsonb NOT NULL DEFAULT '{"position":"center","fit":"cover"}'::jsonb,
      tier text NOT NULL DEFAULT 'Novo',
      birthday text DEFAULT '—',
      favorite_services jsonb NOT NULL DEFAULT '[]'::jsonb,
      last_visit text DEFAULT '',
      total_visits integer NOT NULL DEFAULT 0,
      total_spent numeric(12,2) NOT NULL DEFAULT 0,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    );
  END IF;
END $$;

ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS username text;
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS whatsapp text DEFAULT '';
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS notes text DEFAULT '';
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS preferred_channel text NOT NULL DEFAULT 'WhatsApp';
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS preferred_professional text DEFAULT '';
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS preferred_professional_id uuid;
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS allergies text DEFAULT '';
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS important_notes text DEFAULT '';
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS avatar_adjustment jsonb NOT NULL DEFAULT '{"position":"center","fit":"cover"}'::jsonb;
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS banner_url text;
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS banner_adjustment jsonb NOT NULL DEFAULT '{"position":"center","fit":"cover"}'::jsonb;
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS tier text NOT NULL DEFAULT 'Novo';
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS birthday text DEFAULT '—';
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS favorite_services jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS last_visit text DEFAULT '';
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS total_visits integer NOT NULL DEFAULT 0;
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS total_spent numeric(12,2) NOT NULL DEFAULT 0;
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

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

  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'idx_clients_username_lower'
  ) AND NOT EXISTS (
    SELECT 1 FROM public.clients
    WHERE username IS NOT NULL AND trim(username) <> ''
    GROUP BY lower(trim(username))
    HAVING COUNT(*) > 1
  ) THEN
    CREATE UNIQUE INDEX idx_clients_username_lower
      ON public.clients (lower(trim(username)))
      WHERE username IS NOT NULL AND trim(username) <> '';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'clients_preferred_channel_check'
  ) THEN
    ALTER TABLE public.clients
      ADD CONSTRAINT clients_preferred_channel_check
      CHECK (preferred_channel IN ('WhatsApp', 'Telefone', 'E-mail'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'clients_tier_check'
  ) THEN
    ALTER TABLE public.clients
      ADD CONSTRAINT clients_tier_check
      CHECK (tier IN ('VIP', 'Recorrente', 'Novo', 'Inativo'));
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 3. PROFISSIONAIS (public.professionals — preservando profile_id e display_name)
-- ----------------------------------------------------------------------------
ALTER TABLE public.professionals ADD COLUMN IF NOT EXISTS role_title text NOT NULL DEFAULT 'Especialista';
ALTER TABLE public.professionals ADD COLUMN IF NOT EXISTS phone text DEFAULT '';
ALTER TABLE public.professionals ADD COLUMN IF NOT EXISTS email text DEFAULT '';
ALTER TABLE public.professionals ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'Disponível';
ALTER TABLE public.professionals ADD COLUMN IF NOT EXISTS avatar_url text;
ALTER TABLE public.professionals ADD COLUMN IF NOT EXISTS avatar_adjustment jsonb NOT NULL DEFAULT '{"position":"center","fit":"cover"}'::jsonb;
ALTER TABLE public.professionals ADD COLUMN IF NOT EXISTS banner_url text;
ALTER TABLE public.professionals ADD COLUMN IF NOT EXISTS banner_adjustment jsonb NOT NULL DEFAULT '{"position":"center","fit":"cover"}'::jsonb;
ALTER TABLE public.professionals ADD COLUMN IF NOT EXISTS portfolio jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.professionals ADD COLUMN IF NOT EXISTS services jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.professionals ADD COLUMN IF NOT EXISTS schedule jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.professionals ADD COLUMN IF NOT EXISTS work_hours_summary text DEFAULT 'Terça a Sábado · 10:00 – 19:00';
ALTER TABLE public.professionals ADD COLUMN IF NOT EXISTS commission_rate numeric(5,2) NOT NULL DEFAULT 40.00;
ALTER TABLE public.professionals ADD COLUMN IF NOT EXISTS monthly_goal numeric(12,2) NOT NULL DEFAULT 10000.00;
ALTER TABLE public.professionals ADD COLUMN IF NOT EXISTS rating numeric(3,2) NOT NULL DEFAULT 5.00;
ALTER TABLE public.professionals ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;
ALTER TABLE public.professionals ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'professionals' AND column_name = 'profile_id'
  ) AND NOT EXISTS (
    SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'uq_professionals_profile_id'
  ) AND NOT EXISTS (
    SELECT 1 FROM public.professionals
    WHERE profile_id IS NOT NULL
    GROUP BY profile_id
    HAVING COUNT(*) > 1
  ) THEN
    CREATE UNIQUE INDEX uq_professionals_profile_id
      ON public.professionals (profile_id)
      WHERE profile_id IS NOT NULL;
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 4. SERVIÇOS E PRODUTOS (public.services, public.products)
-- ----------------------------------------------------------------------------
ALTER TABLE public.services ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT 'Cabelo';
ALTER TABLE public.services ADD COLUMN IF NOT EXISTS commission_rate numeric(5,2) NOT NULL DEFAULT 40.00;
ALTER TABLE public.services ADD COLUMN IF NOT EXISTS requires_deposit boolean NOT NULL DEFAULT true;
ALTER TABLE public.services ADD COLUMN IF NOT EXISTS deposit_percentage numeric(5,2) NOT NULL DEFAULT 50.00;
ALTER TABLE public.services ADD COLUMN IF NOT EXISTS professional_ids jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.services ADD COLUMN IF NOT EXISTS image_adjustment jsonb NOT NULL DEFAULT '{"position":"center","fit":"cover"}'::jsonb;
ALTER TABLE public.services ADD COLUMN IF NOT EXISTS active boolean NOT NULL DEFAULT true;

UPDATE public.services
SET active = COALESCE(is_active, true)
WHERE active IS DISTINCT FROM COALESCE(is_active, true);

ALTER TABLE public.products ADD COLUMN IF NOT EXISTS title text;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS brand text DEFAULT 'Salão da Lili';
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT 'Produtos Home Care';
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'Produto';
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS duration_or_volume text DEFAULT '';
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS duration_minutes integer DEFAULT 60;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS image_adjustment jsonb NOT NULL DEFAULT '{"position":"center","fit":"cover"}'::jsonb;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS highlight text;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS badge_type text;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS is_featured boolean NOT NULL DEFAULT false;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS sort_order integer NOT NULL DEFAULT 0;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS professional_hint text;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS active boolean NOT NULL DEFAULT true;

UPDATE public.products
SET title = COALESCE(NULLIF(trim(title), ''), NULLIF(trim(name), ''), 'Produto Salão da Lili'),
    active = COALESCE(is_active, true)
WHERE title IS NULL OR trim(title) = '' OR active IS DISTINCT FROM COALESCE(is_active, true);

-- ----------------------------------------------------------------------------
-- 5. AGENDAMENTOS (public.appointments — preserva starts_at / ends_at existentes)
-- ----------------------------------------------------------------------------
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS client_name text DEFAULT '';
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS service_name text DEFAULT '';
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS professional_name text DEFAULT '';
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS appointment_date date;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS appointment_time text DEFAULT '09:00';
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS duration_minutes integer NOT NULL DEFAULT 60;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS price numeric(12,2) NOT NULL DEFAULT 0;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS remaining_amount numeric(12,2) NOT NULL DEFAULT 0;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS deposit_confirmed boolean NOT NULL DEFAULT false;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS avatar_url text DEFAULT '';
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'appointments' AND column_name = 'starts_at'
  ) THEN
    UPDATE public.appointments
    SET appointment_date = COALESCE(appointment_date, (starts_at AT TIME ZONE 'America/Sao_Paulo')::date),
        appointment_time = COALESCE(NULLIF(trim(appointment_time), ''), to_char(starts_at AT TIME ZONE 'America/Sao_Paulo', 'HH24:MI'))
    WHERE starts_at IS NOT NULL AND (appointment_date IS NULL OR appointment_time IS NULL OR trim(appointment_time) = '');
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 6. CONFIGURAÇÕES, REDES SOCIAIS, NOTIFICAÇÕES E AUDITORIA
-- ----------------------------------------------------------------------------
ALTER TABLE public.salon_settings ADD COLUMN IF NOT EXISTS address text DEFAULT '';
ALTER TABLE public.salon_settings ADD COLUMN IF NOT EXISTS opening_hours_weekdays text DEFAULT '09:00 – 20:00';
ALTER TABLE public.salon_settings ADD COLUMN IF NOT EXISTS opening_hours_saturday text DEFAULT '09:00 – 18:00';
ALTER TABLE public.salon_settings ADD COLUMN IF NOT EXISTS opening_hours_sunday text DEFAULT 'Fechado';
ALTER TABLE public.salon_settings ADD COLUMN IF NOT EXISTS cancellation_policy text DEFAULT 'Cancelamentos e remarcações podem ser solicitados com antecedência pelo Portal do Cliente.';
ALTER TABLE public.salon_settings ADD COLUMN IF NOT EXISTS default_deposit_percentage numeric(5,2) NOT NULL DEFAULT 50;
ALTER TABLE public.salon_settings ADD COLUMN IF NOT EXISTS session_timeout_minutes integer NOT NULL DEFAULT 120;
ALTER TABLE public.salon_settings ADD COLUMN IF NOT EXISTS opening_3d_enabled boolean NOT NULL DEFAULT false;
ALTER TABLE public.salon_settings ADD COLUMN IF NOT EXISTS opening_3d_config jsonb NOT NULL DEFAULT '{"modelId":1,"selectionMode":"manual","rotationInterval":"weekly","startDate":null,"endDate":null,"rotationAnchorAt":null}'::jsonb;

ALTER TABLE public.social_links ADD COLUMN IF NOT EXISTS handle_or_subtitle text DEFAULT '';
ALTER TABLE public.social_links ADD COLUMN IF NOT EXISTS enabled boolean NOT NULL DEFAULT true;
ALTER TABLE public.social_links ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE public.social_links ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS target_role text NOT NULL DEFAULT 'all';
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS message text DEFAULT '';
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT 'sistema';
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS related_route text;
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS is_read boolean NOT NULL DEFAULT false;

UPDATE public.notifications
SET message = COALESCE(NULLIF(message, ''), body, ''),
    is_read = COALESCE(is_read, read_at IS NOT NULL)
WHERE (message IS NULL OR message = '') AND body IS NOT NULL;

ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS actor_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS actor_role text;
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS entity_type text DEFAULT 'system';
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS entity_id text;

-- ----------------------------------------------------------------------------
-- 7. TABELAS OPERACIONAIS AUSENTES (CREATE TABLE IF NOT EXISTS)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.appointment_waitlist (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid REFERENCES public.clients(id) ON DELETE SET NULL,
  client_name text NOT NULL,
  client_phone text NOT NULL DEFAULT '',
  service_id uuid REFERENCES public.services(id) ON DELETE SET NULL,
  service_name text NOT NULL,
  professional_id uuid REFERENCES public.professionals(id) ON DELETE SET NULL,
  professional_name text NOT NULL,
  desired_date date NOT NULL,
  desired_time_range text NOT NULL DEFAULT 'Qualquer horário',
  status text NOT NULL DEFAULT 'Aguardando' CHECK (status IN ('Aguardando', 'Encaixado', 'Cancelado')),
  notes text DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.payment_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id uuid REFERENCES public.appointments(id) ON DELETE SET NULL,
  client_id uuid REFERENCES public.clients(id) ON DELETE SET NULL,
  professional_id uuid REFERENCES public.professionals(id) ON DELETE SET NULL,
  client_name text NOT NULL,
  service_name text NOT NULL,
  amount numeric(12,2) NOT NULL CHECK (amount >= 0),
  method text NOT NULL CHECK (method IN ('PIX', 'Dinheiro', 'Cartão de Débito', 'Cartão de Crédito (Link)')),
  status text NOT NULL DEFAULT 'Pendente' CHECK (status IN ('Confirmado', 'Pendente', 'Cancelado', 'Estornado')),
  payment_date date NOT NULL DEFAULT CURRENT_DATE,
  payment_time text NOT NULL DEFAULT '09:00',
  confirmed_by text,
  confirmed_at timestamptz,
  refund_reason text,
  refunded_by text,
  refunded_at timestamptz,
  notes text DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.payment_settings (
  id text PRIMARY KEY DEFAULT 'default',
  pix_enabled boolean NOT NULL DEFAULT false,
  pix_qr_code_url text DEFAULT '',
  pix_qr_file_name text DEFAULT '',
  pix_key text DEFAULT '',
  pix_holder_name text DEFAULT 'Salão da Lili',
  pix_bank_name text DEFAULT '',
  pix_instructions text DEFAULT '',
  card_enabled boolean NOT NULL DEFAULT false,
  card_external_url text DEFAULT '',
  card_instructions text DEFAULT '',
  cash_enabled boolean NOT NULL DEFAULT true,
  debit_enabled boolean NOT NULL DEFAULT true,
  alternative_instructions text DEFAULT 'Pagamento presencial no caixa do salão.',
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  category text NOT NULL CHECK (category IN ('Insumos & Produtos', 'Comissões', 'Infraestrutura', 'Marketing', 'Outros')),
  amount numeric(12,2) NOT NULL CHECK (amount >= 0),
  status text NOT NULL DEFAULT 'Pendente' CHECK (status IN ('Paga', 'Pendente')),
  due_date date NOT NULL,
  paid_date date,
  recipient text NOT NULL DEFAULT '',
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.stock_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  category text NOT NULL DEFAULT 'Cosméticos',
  brand text DEFAULT '',
  unit text NOT NULL DEFAULT 'un.',
  quantity numeric(12,2) NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  min_alert numeric(12,2) NOT NULL DEFAULT 2 CHECK (min_alert >= 0),
  unit_cost numeric(12,2) NOT NULL DEFAULT 0 CHECK (unit_cost >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.stock_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  stock_item_id uuid NOT NULL REFERENCES public.stock_items(id) ON DELETE CASCADE,
  movement_type text NOT NULL CHECK (movement_type IN ('IN', 'OUT', 'ADJUST')),
  quantity_delta numeric(12,2) NOT NULL,
  previous_quantity numeric(12,2) NOT NULL,
  new_quantity numeric(12,2) NOT NULL,
  reason text NOT NULL DEFAULT '',
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_by_name text DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.gallery_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text DEFAULT '',
  category text NOT NULL DEFAULT 'Cabelo & Cor',
  media_type text NOT NULL DEFAULT 'image' CHECK (media_type IN ('image', 'video')),
  src text NOT NULL,
  image_adjustment jsonb DEFAULT '{"position":"center","fit":"cover"}'::jsonb,
  published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.public_content_settings (
  id text PRIMARY KEY DEFAULT 'default',
  visual_settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  opening_3d_config jsonb NOT NULL DEFAULT '{}'::jsonb,
  opening_3d_enabled boolean NOT NULL DEFAULT true,
  whatsapp_settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.client_advances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  professional_id uuid REFERENCES public.professionals(id) ON DELETE SET NULL,
  professional_name text DEFAULT '',
  purpose text NOT NULL,
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  status text NOT NULL DEFAULT 'Pendente' CHECK (status IN ('Pendente', 'Disponível como crédito', 'Aplicado em reserva', 'Cancelado')),
  confirmed_by text,
  confirmed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.biometric_credentials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  credential_id text NOT NULL,
  credential_type text DEFAULT 'public-key',
  public_key text,
  sign_count bigint NOT NULL DEFAULT 0,
  transports jsonb NOT NULL DEFAULT '[]'::jsonb,
  device_label text NOT NULL DEFAULT 'Dispositivo autenticado',
  last_used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, credential_id)
);

CREATE TABLE IF NOT EXISTS public.auth_rate_limits (
  bucket_key text PRIMARY KEY,
  hit_count integer NOT NULL DEFAULT 1,
  window_started_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 8. FUNÇÕES DE SEGURANÇA, IDENTIDADE E RPCS (COMPATÍVEIS COM profile_id)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT CASE
    WHEN (select auth.uid()) IS NULL THEN false
    ELSE EXISTS (
      SELECT 1
      FROM public.profiles
      WHERE id = (select auth.uid())
        AND is_active = true
        AND lower(role::text) IN ('admin', 'master_admin')
    )
  END;
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.current_client_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT id FROM public.clients WHERE profile_id = (select auth.uid()) LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.current_client_id() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_client_id() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.current_professional_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT p.id
  FROM public.professionals p
  JOIN public.profiles pr ON pr.id = p.profile_id
  WHERE p.profile_id = (select auth.uid())
    AND pr.is_active = true
    AND p.is_active = true
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.current_professional_id() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_professional_id() TO authenticated, service_role;

-- Trigger anti-escalonamento de privilégio em profiles
CREATE OR REPLACE FUNCTION public.prevent_profile_role_escalation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF (select auth.uid()) IS NOT NULL AND NOT public.is_admin() THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW.role NOT IN ('client', 'pending_professional') THEN
        NEW.role := 'client';
      END IF;
      NEW.is_active := (NEW.role <> 'pending_professional');
    ELSIF TG_OP = 'UPDATE' THEN
      NEW.role := OLD.role;
      NEW.is_active := OLD.is_active;
    END IF;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_profile_role_escalation ON public.profiles;
CREATE TRIGGER trg_prevent_profile_role_escalation
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_profile_role_escalation();

REVOKE ALL ON FUNCTION public.prevent_profile_role_escalation() FROM PUBLIC, anon, authenticated;

-- Trigger automático de criação de perfil e cliente em auth.users
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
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
  v_specialty text;
BEGIN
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
    'Cliente Salão da Lili'
  );
  v_specialty := NULLIF(trim(COALESCE(NEW.raw_user_meta_data->>'specialty', '')), '');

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

  INSERT INTO public.profiles (id, role, full_name, phone, username, whatsapp, specialty, is_active)
  VALUES (NEW.id, v_safe_role, v_full_name, v_whatsapp, v_username, v_whatsapp, v_specialty, v_is_active)
  ON CONFLICT (id) DO UPDATE
  SET full_name = COALESCE(NULLIF(trim(public.profiles.full_name), ''), EXCLUDED.full_name),
      username = COALESCE(NULLIF(trim(public.profiles.username), ''), EXCLUDED.username),
      whatsapp = COALESCE(NULLIF(trim(public.profiles.whatsapp), ''), EXCLUDED.whatsapp),
      phone = COALESCE(NULLIF(trim(public.profiles.phone), ''), EXCLUDED.phone),
      specialty = COALESCE(NULLIF(trim(public.profiles.specialty), ''), EXCLUDED.specialty),
      updated_at = now();

  IF v_safe_role = 'client' THEN
    INSERT INTO public.clients (profile_id, notes, username, whatsapp)
    VALUES (NEW.id, '', v_username, COALESCE(v_whatsapp, ''))
    ON CONFLICT (profile_id) DO UPDATE
    SET username = COALESCE(NULLIF(trim(public.clients.username), ''), EXCLUDED.username),
        whatsapp = COALESCE(NULLIF(trim(public.clients.whatsapp), ''), EXCLUDED.whatsapp),
        updated_at = now();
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

-- RPC ensure_client_profile_link compatível com profile_id
CREATE OR REPLACE FUNCTION public.ensure_client_profile_link()
RETURNS public.clients
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_uid uuid := (select auth.uid());
  v_profile public.profiles%ROWTYPE;
  v_client public.clients%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED: Sessão autenticada obrigatória.';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid;
  IF NOT FOUND OR v_profile.is_active = false OR lower(v_profile.role::text) <> 'client' THEN
    RAISE EXCEPTION 'FORBIDDEN: Apenas contas de cliente ativas podem vincular ficha de cliente.';
  END IF;

  SELECT * INTO v_client FROM public.clients WHERE profile_id = v_uid LIMIT 1;
  IF FOUND THEN
    RETURN v_client;
  END IF;

  INSERT INTO public.clients (profile_id, notes, username, whatsapp)
  VALUES (v_uid, '', v_profile.username, COALESCE(v_profile.whatsapp, v_profile.phone, ''))
  ON CONFLICT (profile_id) DO UPDATE SET updated_at = now()
  RETURNING * INTO v_client;

  RETURN v_client;
END;
$$;

REVOKE ALL ON FUNCTION public.ensure_client_profile_link() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ensure_client_profile_link() TO authenticated, service_role;

-- RPC link_professional_account compatível com profile_id
CREATE OR REPLACE FUNCTION public.link_professional_account()
RETURNS public.professionals
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_uid uuid := (select auth.uid());
  v_profile public.profiles%ROWTYPE;
  v_prof public.professionals%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED: Sessão autenticada obrigatória.';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid;
  IF NOT FOUND OR v_profile.is_active = false OR lower(v_profile.role::text) <> 'professional' THEN
    RAISE EXCEPTION 'FORBIDDEN: Conta não autorizada para vínculo profissional.';
  END IF;

  SELECT * INTO v_prof FROM public.professionals WHERE profile_id = v_uid LIMIT 1;
  IF FOUND THEN
    RETURN v_prof;
  END IF;

  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.link_professional_account() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.link_professional_account() TO authenticated, service_role;

-- RPCs administrativas de aprovação/recusa compatíveis com profile_id e display_name
CREATE OR REPLACE FUNCTION public.approve_professional_request(
  p_user_id uuid,
  p_commission_rate numeric DEFAULT 40.00
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_prof public.profiles%ROWTYPE;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'UNAUTHORIZED: Apenas administradores podem aprovar cadastros profissionais.';
  END IF;

  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'INVALID_INPUT: Identificador de usuário obrigatório.';
  END IF;

  SELECT * INTO v_prof FROM public.profiles WHERE id = p_user_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'NOT_FOUND: Solicitação de usuário não encontrada.';
  END IF;

  IF lower(v_prof.role::text) <> 'pending_professional' THEN
    RAISE EXCEPTION 'INVALID_STATE: Apenas solicitações com papel pending_professional podem ser aprovadas.';
  END IF;

  UPDATE public.profiles
  SET role = 'professional',
      is_active = true,
      updated_at = now()
  WHERE id = p_user_id;

  INSERT INTO public.professionals (
    profile_id,
    display_name,
    role_title,
    phone,
    commission_rate,
    specialties,
    is_active
  )
  VALUES (
    p_user_id,
    COALESCE(NULLIF(trim(v_prof.full_name), ''), 'Profissional Salão da Lili'),
    COALESCE(NULLIF(trim(v_prof.specialty), ''), 'Especialista'),
    COALESCE(v_prof.phone, ''),
    LEAST(GREATEST(COALESCE(p_commission_rate, 40.00), 10.00), 85.00),
    ARRAY[COALESCE(NULLIF(trim(v_prof.specialty), ''), 'Atendimento Especializado')],
    true
  )
  ON CONFLICT (profile_id) DO UPDATE SET is_active = true, updated_at = now();

  INSERT INTO public.audit_logs (actor_user_id, actor_role, action, entity_type, entity_id, details)
  VALUES ((select auth.uid()), 'admin', 'APPROVE_PROFESSIONAL', 'profiles', p_user_id::text, jsonb_build_object('commission_rate', p_commission_rate));
END;
$$;

REVOKE ALL ON FUNCTION public.approve_professional_request(uuid, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.approve_professional_request(uuid, numeric) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.reject_professional_request(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'UNAUTHORIZED: Apenas administradores podem recusar cadastros profissionais.';
  END IF;

  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'INVALID_INPUT: Identificador de usuário obrigatório.';
  END IF;

  UPDATE public.profiles
  SET is_active = false,
      updated_at = now()
  WHERE id = p_user_id AND lower(role::text) = 'pending_professional';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'NOT_FOUND: Solicitação pendente não encontrada.';
  END IF;

  INSERT INTO public.audit_logs (actor_user_id, actor_role, action, entity_type, entity_id, details)
  VALUES ((select auth.uid()), 'admin', 'REJECT_PROFESSIONAL', 'profiles', p_user_id::text, '{}'::jsonb);
END;
$$;

REVOKE ALL ON FUNCTION public.reject_professional_request(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reject_professional_request(uuid) TO authenticated, service_role;

-- View segura de profissionais (sem PII)
CREATE OR REPLACE VIEW public.public_professionals AS
SELECT
  p.id,
  p.profile_id,
  COALESCE(NULLIF(trim(p.display_name), ''), pr.full_name, '') AS display_name,
  p.role_title,
  COALESCE(p.avatar_url, pr.avatar_url) AS avatar_url,
  p.avatar_adjustment,
  p.banner_url,
  p.banner_adjustment,
  p.status,
  p.specialties,
  p.services,
  p.portfolio,
  p.work_hours_summary,
  p.schedule,
  p.rating,
  p.bio,
  COALESCE(p.is_active, pr.is_active, true) AS is_active
FROM public.professionals p
LEFT JOIN public.profiles pr ON pr.id = p.profile_id
WHERE COALESCE(p.is_active, true) = true
  AND (pr.id IS NULL OR pr.is_active = true);

REVOKE ALL ON public.public_professionals FROM PUBLIC;
GRANT SELECT ON public.public_professionals TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 9. RLS, ISOLAMENTO E PERMISSÕES (PRESERVANDO DADOS EXISTENTES)
-- ----------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.professionals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.salon_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointment_waitlist ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gallery_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.public_content_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_advances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.biometric_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auth_rate_limits ENABLE ROW LEVEL SECURITY;

-- PROFILES
DROP POLICY IF EXISTS profiles_select_own_or_admin ON public.profiles;
CREATE POLICY profiles_select_own_or_admin ON public.profiles
  FOR SELECT TO authenticated
  USING (id = (select auth.uid()) OR public.is_admin());

DROP POLICY IF EXISTS profiles_insert_self ON public.profiles;
CREATE POLICY profiles_insert_self ON public.profiles
  FOR INSERT TO authenticated
  WITH CHECK (id = (select auth.uid()) OR public.is_admin());

DROP POLICY IF EXISTS profiles_update_own_or_admin ON public.profiles;
CREATE POLICY profiles_update_own_or_admin ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = (select auth.uid()) OR public.is_admin())
  WITH CHECK (id = (select auth.uid()) OR public.is_admin());

-- CLIENTS (isolamento: cliente vê/edita apenas o próprio; profissional vê apenas clientes vinculados em agenda/conversa; admin total)
DO $$
DECLARE
  v_select_expr text;
BEGIN
  v_select_expr := 'public.is_admin() OR profile_id = (select auth.uid())';

  IF to_regclass('public.appointments') IS NOT NULL THEN
    v_select_expr := v_select_expr ||
      ' OR EXISTS (SELECT 1 FROM public.appointments a WHERE a.client_id = clients.id AND a.professional_id = public.current_professional_id())';
  END IF;

  IF to_regclass('public.conversation_participants') IS NOT NULL THEN
    v_select_expr := v_select_expr ||
      ' OR EXISTS (SELECT 1 FROM public.conversation_participants cp1 JOIN public.conversation_participants cp2 ON cp1.conversation_id = cp2.conversation_id WHERE cp1.profile_id = clients.profile_id AND cp2.profile_id = (select auth.uid()) AND public.current_professional_id() IS NOT NULL)';
  END IF;

  DROP POLICY IF EXISTS clients_scoped_select ON public.clients;
  DROP POLICY IF EXISTS clients_admin_or_self_write ON public.clients;
  DROP POLICY IF EXISTS clients_admin_or_self_insert ON public.clients;
  DROP POLICY IF EXISTS clients_admin_or_self_update ON public.clients;
  DROP POLICY IF EXISTS clients_admin_delete ON public.clients;

  EXECUTE format(
    'CREATE POLICY clients_scoped_select ON public.clients FOR SELECT TO authenticated USING (%s);',
    v_select_expr
  );
  CREATE POLICY clients_admin_or_self_insert ON public.clients
    FOR INSERT TO authenticated
    WITH CHECK (public.is_admin() OR profile_id = (select auth.uid()));
  CREATE POLICY clients_admin_or_self_update ON public.clients
    FOR UPDATE TO authenticated
    USING (public.is_admin() OR profile_id = (select auth.uid()))
    WITH CHECK (public.is_admin() OR profile_id = (select auth.uid()));
  CREATE POLICY clients_admin_delete ON public.clients
    FOR DELETE TO authenticated
    USING (public.is_admin());
END $$;

-- PROFESSIONALS
DROP POLICY IF EXISTS professionals_select ON public.professionals;
CREATE POLICY professionals_select ON public.professionals
  FOR SELECT TO authenticated
  USING (public.is_admin() OR profile_id = (select auth.uid()));

DROP POLICY IF EXISTS professionals_admin_insert ON public.professionals;
CREATE POLICY professionals_admin_insert ON public.professionals
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS professionals_admin_or_self_update ON public.professionals;
CREATE POLICY professionals_admin_or_self_update ON public.professionals
  FOR UPDATE TO authenticated
  USING (public.is_admin() OR profile_id = (select auth.uid()))
  WITH CHECK (public.is_admin() OR profile_id = (select auth.uid()));

DROP POLICY IF EXISTS professionals_admin_delete ON public.professionals;
CREATE POLICY professionals_admin_delete ON public.professionals
  FOR DELETE TO authenticated
  USING (public.is_admin());

-- SERVICE_CATEGORIES (se existir no banco remoto)
DO $$
BEGIN
  IF to_regclass('public.service_categories') IS NOT NULL THEN
    ALTER TABLE public.service_categories ENABLE ROW LEVEL SECURITY;
    GRANT SELECT ON public.service_categories TO anon, authenticated;
  END IF;
END $$;

-- CATÁLOGO PÚBLICO & CONFIGURAÇÕES (grants explícitos para anon e authenticated)
GRANT SELECT ON public.services TO anon, authenticated;
DROP POLICY IF EXISTS services_anon_read ON public.services;
CREATE POLICY services_anon_read ON public.services
  FOR SELECT TO anon USING (COALESCE(active, is_active, true) = true);
DROP POLICY IF EXISTS services_authenticated_read ON public.services;
CREATE POLICY services_authenticated_read ON public.services
  FOR SELECT TO authenticated USING (COALESCE(active, is_active, true) = true OR public.is_admin());
DROP POLICY IF EXISTS services_admin_insert ON public.services;
CREATE POLICY services_admin_insert ON public.services FOR INSERT TO authenticated WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS services_admin_update ON public.services;
CREATE POLICY services_admin_update ON public.services FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS services_admin_delete ON public.services;
CREATE POLICY services_admin_delete ON public.services FOR DELETE TO authenticated USING (public.is_admin());

GRANT SELECT ON public.products TO anon, authenticated;
DROP POLICY IF EXISTS products_anon_read ON public.products;
CREATE POLICY products_anon_read ON public.products
  FOR SELECT TO anon USING (COALESCE(active, is_active, true) = true);
DROP POLICY IF EXISTS products_authenticated_read ON public.products;
CREATE POLICY products_authenticated_read ON public.products
  FOR SELECT TO authenticated USING (COALESCE(active, is_active, true) = true OR public.is_admin());
DROP POLICY IF EXISTS products_admin_insert ON public.products;
CREATE POLICY products_admin_insert ON public.products FOR INSERT TO authenticated WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS products_admin_update ON public.products;
CREATE POLICY products_admin_update ON public.products FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS products_admin_delete ON public.products;
CREATE POLICY products_admin_delete ON public.products FOR DELETE TO authenticated USING (public.is_admin());

GRANT SELECT ON public.gallery_items TO anon, authenticated;
DROP POLICY IF EXISTS gallery_anon_read ON public.gallery_items;
CREATE POLICY gallery_anon_read ON public.gallery_items FOR SELECT TO anon USING (published = true);
DROP POLICY IF EXISTS gallery_authenticated_read ON public.gallery_items;
CREATE POLICY gallery_authenticated_read ON public.gallery_items FOR SELECT TO authenticated USING (published = true OR public.is_admin());
DROP POLICY IF EXISTS gallery_admin_insert ON public.gallery_items;
CREATE POLICY gallery_admin_insert ON public.gallery_items FOR INSERT TO authenticated WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS gallery_admin_update ON public.gallery_items;
CREATE POLICY gallery_admin_update ON public.gallery_items FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS gallery_admin_delete ON public.gallery_items;
CREATE POLICY gallery_admin_delete ON public.gallery_items FOR DELETE TO authenticated USING (public.is_admin());

GRANT SELECT ON public.public_content_settings TO anon, authenticated;
DROP POLICY IF EXISTS public_content_read ON public.public_content_settings;
CREATE POLICY public_content_read ON public.public_content_settings FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS public_content_admin_insert ON public.public_content_settings;
CREATE POLICY public_content_admin_insert ON public.public_content_settings FOR INSERT TO authenticated WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS public_content_admin_update ON public.public_content_settings;
CREATE POLICY public_content_admin_update ON public.public_content_settings FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS public_content_admin_delete ON public.public_content_settings;
CREATE POLICY public_content_admin_delete ON public.public_content_settings FOR DELETE TO authenticated USING (public.is_admin());

GRANT SELECT ON public.social_links TO anon, authenticated;
DROP POLICY IF EXISTS social_links_anon_read ON public.social_links;
CREATE POLICY social_links_anon_read ON public.social_links FOR SELECT TO anon USING (enabled = true);
DROP POLICY IF EXISTS social_links_authenticated_read ON public.social_links;
CREATE POLICY social_links_authenticated_read ON public.social_links FOR SELECT TO authenticated USING (enabled = true OR public.is_admin());
DROP POLICY IF EXISTS social_links_admin_insert ON public.social_links;
CREATE POLICY social_links_admin_insert ON public.social_links FOR INSERT TO authenticated WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS social_links_admin_update ON public.social_links;
CREATE POLICY social_links_admin_update ON public.social_links FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS social_links_admin_delete ON public.social_links;
CREATE POLICY social_links_admin_delete ON public.social_links FOR DELETE TO authenticated USING (public.is_admin());

-- SALON_SETTINGS: libera leitura apenas das colunas não sensíveis para anon/authenticated
GRANT SELECT (
  id,
  salon_name,
  address,
  opening_hours_weekdays,
  opening_hours_saturday,
  opening_hours_sunday,
  cancellation_policy,
  default_deposit_percentage,
  session_timeout_minutes,
  opening_3d_enabled,
  opening_3d_config,
  created_at,
  updated_at
) ON public.salon_settings TO anon, authenticated;

DROP POLICY IF EXISTS salon_settings_read ON public.salon_settings;
CREATE POLICY salon_settings_read ON public.salon_settings FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS salon_settings_admin_insert ON public.salon_settings;
CREATE POLICY salon_settings_admin_insert ON public.salon_settings FOR INSERT TO authenticated WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS salon_settings_admin_update ON public.salon_settings;
CREATE POLICY salon_settings_admin_update ON public.salon_settings FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS salon_settings_admin_delete ON public.salon_settings;
CREATE POLICY salon_settings_admin_delete ON public.salon_settings FOR DELETE TO authenticated USING (public.is_admin());

GRANT SELECT ON public.payment_settings TO anon, authenticated;
DROP POLICY IF EXISTS payment_settings_read ON public.payment_settings;
CREATE POLICY payment_settings_read ON public.payment_settings FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS payment_settings_admin_insert ON public.payment_settings;
CREATE POLICY payment_settings_admin_insert ON public.payment_settings FOR INSERT TO authenticated WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS payment_settings_admin_update ON public.payment_settings;
CREATE POLICY payment_settings_admin_update ON public.payment_settings FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS payment_settings_admin_delete ON public.payment_settings;
CREATE POLICY payment_settings_admin_delete ON public.payment_settings FOR DELETE TO authenticated USING (public.is_admin());

-- AGENDAMENTOS, FILA DE ESPERA, PAGAMENTOS, ADIANTAMENTOS, ESTOQUE, NOTIFICAÇÕES, BIOMETRIA, AUDITORIA
DROP POLICY IF EXISTS appointments_scoped_select ON public.appointments;
CREATE POLICY appointments_scoped_select ON public.appointments
  FOR SELECT TO authenticated
  USING (public.is_admin() OR client_id = public.current_client_id() OR professional_id = public.current_professional_id());

DROP POLICY IF EXISTS appointments_scoped_insert ON public.appointments;
CREATE POLICY appointments_scoped_insert ON public.appointments
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin() OR (public.current_client_id() IS NOT NULL AND client_id = public.current_client_id()));

DROP POLICY IF EXISTS appointments_scoped_update ON public.appointments;
CREATE POLICY appointments_scoped_update ON public.appointments
  FOR UPDATE TO authenticated
  USING (public.is_admin() OR client_id = public.current_client_id() OR professional_id = public.current_professional_id())
  WITH CHECK (public.is_admin() OR client_id = public.current_client_id() OR professional_id = public.current_professional_id());

DROP POLICY IF EXISTS waitlist_scoped_select ON public.appointment_waitlist;
CREATE POLICY waitlist_scoped_select ON public.appointment_waitlist FOR SELECT TO authenticated USING (public.is_admin() OR client_id = public.current_client_id());
DROP POLICY IF EXISTS waitlist_scoped_insert ON public.appointment_waitlist;
CREATE POLICY waitlist_scoped_insert ON public.appointment_waitlist FOR INSERT TO authenticated WITH CHECK (public.is_admin() OR (public.current_client_id() IS NOT NULL AND client_id = public.current_client_id()));
DROP POLICY IF EXISTS waitlist_scoped_update ON public.appointment_waitlist;
CREATE POLICY waitlist_scoped_update ON public.appointment_waitlist FOR UPDATE TO authenticated USING (public.is_admin() OR client_id = public.current_client_id()) WITH CHECK (public.is_admin() OR (public.current_client_id() IS NOT NULL AND client_id = public.current_client_id()));
DROP POLICY IF EXISTS waitlist_scoped_delete ON public.appointment_waitlist;
CREATE POLICY waitlist_scoped_delete ON public.appointment_waitlist FOR DELETE TO authenticated USING (public.is_admin() OR client_id = public.current_client_id());

DROP POLICY IF EXISTS payment_records_scoped_select ON public.payment_records;
CREATE POLICY payment_records_scoped_select ON public.payment_records FOR SELECT TO authenticated USING (public.is_admin() OR client_id = public.current_client_id() OR professional_id = public.current_professional_id());
DROP POLICY IF EXISTS payment_records_scoped_insert ON public.payment_records;
CREATE POLICY payment_records_scoped_insert ON public.payment_records FOR INSERT TO authenticated WITH CHECK (public.is_admin() OR (public.current_client_id() IS NOT NULL AND client_id = public.current_client_id() AND status = 'Pendente' AND amount > 0));
DROP POLICY IF EXISTS payment_records_admin_update ON public.payment_records;
CREATE POLICY payment_records_admin_update ON public.payment_records FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS payment_records_admin_delete ON public.payment_records;
CREATE POLICY payment_records_admin_delete ON public.payment_records FOR DELETE TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS client_advances_scoped_select ON public.client_advances;
CREATE POLICY client_advances_scoped_select ON public.client_advances FOR SELECT TO authenticated USING (public.is_admin() OR client_id = public.current_client_id() OR professional_id = public.current_professional_id());
DROP POLICY IF EXISTS client_advances_scoped_insert ON public.client_advances;
CREATE POLICY client_advances_scoped_insert ON public.client_advances FOR INSERT TO authenticated WITH CHECK (public.is_admin() OR (public.current_client_id() IS NOT NULL AND client_id = public.current_client_id() AND status = 'Pendente' AND amount > 0));
DROP POLICY IF EXISTS client_advances_admin_update ON public.client_advances;
CREATE POLICY client_advances_admin_update ON public.client_advances FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS client_advances_admin_delete ON public.client_advances;
CREATE POLICY client_advances_admin_delete ON public.client_advances FOR DELETE TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS expenses_admin_select ON public.expenses;
CREATE POLICY expenses_admin_select ON public.expenses FOR SELECT TO authenticated USING (public.is_admin());
DROP POLICY IF EXISTS expenses_admin_insert ON public.expenses;
CREATE POLICY expenses_admin_insert ON public.expenses FOR INSERT TO authenticated WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS expenses_admin_update ON public.expenses;
CREATE POLICY expenses_admin_update ON public.expenses FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS expenses_admin_delete ON public.expenses;
CREATE POLICY expenses_admin_delete ON public.expenses FOR DELETE TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS stock_items_read ON public.stock_items;
CREATE POLICY stock_items_read ON public.stock_items FOR SELECT TO authenticated USING (public.is_admin() OR public.current_professional_id() IS NOT NULL);
DROP POLICY IF EXISTS stock_items_admin_insert ON public.stock_items;
CREATE POLICY stock_items_admin_insert ON public.stock_items FOR INSERT TO authenticated WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS stock_items_admin_update ON public.stock_items;
CREATE POLICY stock_items_admin_update ON public.stock_items FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS stock_items_admin_delete ON public.stock_items;
CREATE POLICY stock_items_admin_delete ON public.stock_items FOR DELETE TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS stock_movements_admin_select ON public.stock_movements;
CREATE POLICY stock_movements_admin_select ON public.stock_movements FOR SELECT TO authenticated USING (public.is_admin());
DROP POLICY IF EXISTS stock_movements_admin_insert ON public.stock_movements;
CREATE POLICY stock_movements_admin_insert ON public.stock_movements FOR INSERT TO authenticated WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS stock_movements_admin_update ON public.stock_movements;
CREATE POLICY stock_movements_admin_update ON public.stock_movements FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS stock_movements_admin_delete ON public.stock_movements;
CREATE POLICY stock_movements_admin_delete ON public.stock_movements FOR DELETE TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS notifications_scoped_select ON public.notifications;
CREATE POLICY notifications_scoped_select ON public.notifications FOR SELECT TO authenticated USING (public.is_admin() OR user_id = (select auth.uid()) OR (user_id IS NULL AND target_role = 'all'));
DROP POLICY IF EXISTS notifications_scoped_update ON public.notifications;
CREATE POLICY notifications_scoped_update ON public.notifications FOR UPDATE TO authenticated USING (public.is_admin() OR user_id = (select auth.uid())) WITH CHECK (public.is_admin() OR user_id = (select auth.uid()));
DROP POLICY IF EXISTS notifications_admin_insert ON public.notifications;
CREATE POLICY notifications_admin_insert ON public.notifications FOR INSERT TO authenticated WITH CHECK (public.is_admin() OR (user_id = (select auth.uid()) AND target_role IN ('client', 'professional')));

DROP POLICY IF EXISTS biometric_credentials_select ON public.biometric_credentials;
CREATE POLICY biometric_credentials_select ON public.biometric_credentials FOR SELECT TO authenticated USING (user_id = (select auth.uid()) OR public.is_admin());
DROP POLICY IF EXISTS biometric_credentials_insert ON public.biometric_credentials;
CREATE POLICY biometric_credentials_insert ON public.biometric_credentials FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
DROP POLICY IF EXISTS biometric_credentials_update ON public.biometric_credentials;
CREATE POLICY biometric_credentials_update ON public.biometric_credentials FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
DROP POLICY IF EXISTS biometric_credentials_delete ON public.biometric_credentials;
CREATE POLICY biometric_credentials_delete ON public.biometric_credentials FOR DELETE TO authenticated USING (user_id = (select auth.uid()) OR public.is_admin());

DROP POLICY IF EXISTS audit_logs_admin_read ON public.audit_logs;
CREATE POLICY audit_logs_admin_read ON public.audit_logs FOR SELECT TO authenticated USING (public.is_admin());
DROP POLICY IF EXISTS audit_logs_authenticated_insert ON public.audit_logs;
CREATE POLICY audit_logs_authenticated_insert ON public.audit_logs FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) IS NOT NULL AND actor_user_id = (select auth.uid()));

-- STORAGE BUCKETS & POLICIES (chat-attachments usando conversation_participants)
INSERT INTO storage.buckets (id, name, public)
VALUES
  ('public-media', 'public-media', true),
  ('pix-qrcodes', 'pix-qrcodes', true),
  ('avatars', 'avatars', true),
  ('chat-attachments', 'chat-attachments', false)
ON CONFLICT (id) DO NOTHING;

DO $$
BEGIN
  IF to_regclass('storage.objects') IS NOT NULL AND to_regclass('public.conversation_participants') IS NOT NULL THEN
    DROP POLICY IF EXISTS storage_authenticated_read ON storage.objects;
    DROP POLICY IF EXISTS storage_authenticated_insert ON storage.objects;

    CREATE POLICY storage_authenticated_read ON storage.objects
      FOR SELECT TO authenticated
      USING (
        bucket_id IN ('public-media', 'pix-qrcodes', 'avatars')
        OR (
          bucket_id = 'chat-attachments'
          AND (select auth.uid()) IS NOT NULL
          AND (
            public.is_admin()
            OR EXISTS (
              SELECT 1 FROM public.conversation_participants cp
              WHERE cp.conversation_id::text = (storage.foldername(name))[1]
                AND cp.profile_id = (select auth.uid())
            )
          )
        )
      );

    CREATE POLICY storage_authenticated_insert ON storage.objects
      FOR INSERT TO authenticated
      WITH CHECK (
        (
          bucket_id IN ('public-media', 'pix-qrcodes', 'avatars')
          AND (
            public.is_admin()
            OR (
              bucket_id = 'avatars'
              AND (select auth.uid()) IS NOT NULL
              AND (storage.foldername(name))[1] = (select auth.uid())::text
            )
          )
        )
        OR (
          bucket_id = 'chat-attachments'
          AND (select auth.uid()) IS NOT NULL
          AND (
            public.is_admin()
            OR EXISTS (
              SELECT 1 FROM public.conversation_participants cp
              WHERE cp.conversation_id::text = (storage.foldername(name))[1]
                AND cp.profile_id = (select auth.uid())
            )
          )
        )
      );
  END IF;
END $$;
