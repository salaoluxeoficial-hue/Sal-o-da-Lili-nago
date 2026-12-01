-- ============================================================================
-- SALÃO DA LILI · MIGRAÇÃO IDEMPOTENTE E NÃO-DESTRUTIVA (SCHEMA COMPLETO)
-- Nunca executa DROP TABLE, TRUNCATE ou DELETE destrutivo.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. PERFIS DE AUTENTICAÇÃO
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'client' CHECK (role IN ('client', 'professional', 'admin', 'master_admin', 'pending_professional')),
  full_name text,
  avatar_url text,
  phone text,
  bio text,
  specialty text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS bio text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS specialty text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS phone text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS avatar_url text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

-- 2. CLIENTES
CREATE TABLE IF NOT EXISTS public.clients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid UNIQUE REFERENCES public.profiles(id) ON DELETE SET NULL,
  name text NOT NULL,
  avatar_url text,
  avatar_adjustment jsonb DEFAULT '{"position":"center","fit":"cover"}'::jsonb,
  banner_url text,
  phone text DEFAULT '',
  email text DEFAULT '',
  birthday text DEFAULT '—',
  tier text NOT NULL DEFAULT 'Novo' CHECK (tier IN ('VIP', 'Recorrente', 'Novo', 'Inativo')),
  preferred_channel text NOT NULL DEFAULT 'WhatsApp' CHECK (preferred_channel IN ('WhatsApp', 'Telefone', 'E-mail')),
  preferred_professional text DEFAULT '',
  preferred_professional_id uuid,
  favorite_services jsonb NOT NULL DEFAULT '[]'::jsonb,
  technical_notes text DEFAULT '',
  allergies text DEFAULT '',
  important_notes text DEFAULT '',
  last_visit text DEFAULT '',
  total_visits integer NOT NULL DEFAULT 0,
  total_spent numeric(12,2) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS user_id uuid;
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS preferred_professional_id uuid;
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS avatar_adjustment jsonb DEFAULT '{"position":"center","fit":"cover"}'::jsonb;
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS banner_adjustment jsonb DEFAULT '{"position":"center","fit":"cover"}'::jsonb;
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS allergies text DEFAULT '';
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS important_notes text DEFAULT '';

-- 3. PROFISSIONAIS
CREATE TABLE IF NOT EXISTS public.professionals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid UNIQUE REFERENCES public.profiles(id) ON DELETE SET NULL,
  name text NOT NULL,
  role_title text NOT NULL DEFAULT 'Especialista',
  avatar_url text,
  avatar_adjustment jsonb DEFAULT '{"position":"center","fit":"cover"}'::jsonb,
  banner_url text,
  banner_adjustment jsonb DEFAULT '{"position":"center","fit":"cover"}'::jsonb,
  phone text DEFAULT '',
  email text DEFAULT '',
  status text NOT NULL DEFAULT 'Disponível' CHECK (status IN ('Disponível', 'Em Atendimento', 'Pausa', 'Folga')),
  specialties jsonb NOT NULL DEFAULT '[]'::jsonb,
  services jsonb NOT NULL DEFAULT '[]'::jsonb,
  portfolio jsonb NOT NULL DEFAULT '[]'::jsonb,
  work_hours_summary text DEFAULT 'Terça a Sábado · 10:00 – 19:00',
  schedule jsonb NOT NULL DEFAULT '[]'::jsonb,
  commission_rate numeric(5,2) NOT NULL DEFAULT 40.00 CHECK (commission_rate >= 0 AND commission_rate <= 95),
  monthly_goal numeric(12,2) NOT NULL DEFAULT 10000.00,
  rating numeric(3,2) NOT NULL DEFAULT 5.00,
  bio text DEFAULT '',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.professionals ADD COLUMN IF NOT EXISTS user_id uuid;
ALTER TABLE public.professionals ADD COLUMN IF NOT EXISTS portfolio jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.professionals ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;

-- 4. CATÁLOGO DE SERVIÇOS (SEPARADO DA VITRINE)
CREATE TABLE IF NOT EXISTS public.services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  category text NOT NULL DEFAULT 'Cabelo' CHECK (category IN ('Cabelo', 'Estética', 'Unhas')),
  description text DEFAULT '',
  price numeric(12,2) NOT NULL CHECK (price >= 0),
  duration_minutes integer NOT NULL DEFAULT 60 CHECK (duration_minutes >= 15),
  commission_rate numeric(5,2) NOT NULL DEFAULT 40.00 CHECK (commission_rate >= 0 AND commission_rate <= 95),
  requires_deposit boolean NOT NULL DEFAULT true,
  deposit_percentage numeric(5,2) NOT NULL DEFAULT 50.00 CHECK (deposit_percentage >= 0 AND deposit_percentage <= 100),
  professional_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  image_url text DEFAULT '',
  image_adjustment jsonb DEFAULT '{"position":"center","fit":"cover"}'::jsonb,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.services ADD COLUMN IF NOT EXISTS image_url text DEFAULT '';
ALTER TABLE public.services ADD COLUMN IF NOT EXISTS image_adjustment jsonb DEFAULT '{"position":"center","fit":"cover"}'::jsonb;

-- 5. VITRINE / PRODUTOS HOME CARE
CREATE TABLE IF NOT EXISTS public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  brand text DEFAULT 'Salão da Lili',
  category text NOT NULL DEFAULT 'Produtos Home Care',
  kind text NOT NULL DEFAULT 'Produto' CHECK (kind IN ('Produto', 'Serviço')),
  price numeric(12,2) NOT NULL CHECK (price >= 0),
  duration_or_volume text DEFAULT '',
  duration_minutes integer DEFAULT 60,
  description text DEFAULT '',
  image_url text DEFAULT '',
  image_adjustment jsonb DEFAULT '{"position":"center","fit":"cover"}'::jsonb,
  highlight text,
  professional_hint text,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.products ADD COLUMN IF NOT EXISTS sort_order integer NOT NULL DEFAULT 0;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS is_featured boolean NOT NULL DEFAULT false;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS badge_type text;

-- 6. AGENDAMENTOS
CREATE TABLE IF NOT EXISTS public.appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid REFERENCES public.clients(id) ON DELETE SET NULL,
  professional_id uuid REFERENCES public.professionals(id) ON DELETE SET NULL,
  service_id uuid REFERENCES public.services(id) ON DELETE SET NULL,
  client_name text NOT NULL,
  service_name text NOT NULL,
  professional_name text NOT NULL,
  appointment_date date NOT NULL,
  appointment_time text NOT NULL,
  duration_minutes integer NOT NULL DEFAULT 60 CHECK (duration_minutes >= 15),
  status text NOT NULL DEFAULT 'Confirmado' CHECK (status IN ('Confirmado', 'Em Andamento', 'Concluído', 'Cancelado')),
  price numeric(12,2) NOT NULL DEFAULT 0,
  deposit_amount numeric(12,2) NOT NULL DEFAULT 0,
  remaining_amount numeric(12,2) NOT NULL DEFAULT 0,
  deposit_confirmed boolean NOT NULL DEFAULT false,
  avatar_url text DEFAULT '',
  notes text DEFAULT '',
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_appointments_date_prof ON public.appointments (appointment_date, professional_id);
CREATE INDEX IF NOT EXISTS idx_appointments_client ON public.appointments (client_id);

-- 7. LISTA DE ESPERA DA AGENDA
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

-- 8. COMANDAS & PAGAMENTOS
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

CREATE INDEX IF NOT EXISTS idx_payment_records_date ON public.payment_records (payment_date, status);

-- 9. CONFIGURAÇÕES DE PAGAMENTO (PIX / CARTÃO / DINHEIRO & DÉBITO)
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

-- 10. DESPESAS OPERACIONAIS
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

-- 11. ESTOQUE & MOVIMENTAÇÕES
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

-- 12. CHAT DIRETO (CONVERSAS E MENSAGENS PERSISTENTES + REALTIME)
CREATE TABLE IF NOT EXISTS public.chat_threads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid REFERENCES public.clients(id) ON DELETE CASCADE,
  professional_id uuid REFERENCES public.professionals(id) ON DELETE CASCADE,
  subject text NOT NULL DEFAULT 'Atendimento direto',
  unread_for_professional integer NOT NULL DEFAULT 0,
  unread_for_client integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_id uuid NOT NULL REFERENCES public.chat_threads(id) ON DELETE CASCADE,
  sender_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  sender_role text NOT NULL CHECK (sender_role IN ('client', 'professional', 'admin')),
  sender_name text NOT NULL,
  sender_avatar text DEFAULT '',
  body text NOT NULL DEFAULT '',
  image_url text,
  image_name text,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_chat_messages_thread ON public.chat_messages (thread_id, created_at);

-- 13. CENTRAL DE NOTIFICAÇÕES
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  target_role text NOT NULL DEFAULT 'all' CHECK (target_role IN ('public', 'client', 'professional', 'admin', 'all')),
  title text NOT NULL,
  message text NOT NULL,
  category text NOT NULL DEFAULT 'sistema' CHECK (category IN ('agenda', 'pagamento', 'chat', 'estoque', 'sistema')),
  related_route text,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON public.notifications (user_id, is_read, created_at DESC);

-- 14. GALERIA DE FOTOS E VÍDEOS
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

-- 15. CONTEÚDO PÚBLICO, VISUAL ADM, REDES SOCIAIS, CONFIGURAÇÕES & 3D
CREATE TABLE IF NOT EXISTS public.public_content_settings (
  id text PRIMARY KEY DEFAULT 'default',
  visual_settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  opening_3d_config jsonb NOT NULL DEFAULT '{}'::jsonb,
  opening_3d_enabled boolean NOT NULL DEFAULT true,
  whatsapp_settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.social_links (
  id text PRIMARY KEY,
  label text NOT NULL,
  handle_or_subtitle text DEFAULT '',
  url text DEFAULT '',
  enabled boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.social_links ADD COLUMN IF NOT EXISTS platform text DEFAULT 'outro';

CREATE TABLE IF NOT EXISTS public.salon_settings (
  id text PRIMARY KEY DEFAULT 'default',
  salon_name text NOT NULL DEFAULT 'Salão da Lili',
  address text DEFAULT '',
  opening_hours_weekdays text DEFAULT '09:00 – 20:00',
  opening_hours_saturday text DEFAULT '09:00 – 18:00',
  opening_hours_sunday text DEFAULT 'Fechado',
  cancellation_policy text DEFAULT '',
  default_deposit_percentage numeric(5,2) NOT NULL DEFAULT 50,
  session_timeout_minutes integer NOT NULL DEFAULT 120,
  opening_3d_enabled boolean NOT NULL DEFAULT false,
  opening_3d_config jsonb NOT NULL DEFAULT '{"modelId":1,"selectionMode":"manual","rotationInterval":"weekly","startDate":null,"endDate":null,"rotationAnchorAt":null}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.salon_settings ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE public.salon_settings ADD COLUMN IF NOT EXISTS opening_3d_enabled boolean NOT NULL DEFAULT false;
ALTER TABLE public.salon_settings ADD COLUMN IF NOT EXISTS opening_3d_config jsonb NOT NULL DEFAULT '{"modelId":1,"selectionMode":"manual","rotationInterval":"weekly","startDate":null,"endDate":null,"rotationAnchorAt":null}'::jsonb;

-- 15B. CRÉDITOS E ADIANTAMENTOS DE CLIENTES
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

CREATE INDEX IF NOT EXISTS idx_client_advances_client ON public.client_advances (client_id, created_at DESC);

-- 16. DISPOSITIVOS BIOMÉTRICOS (WEBAUTHN CREDENTIALS)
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

ALTER TABLE public.biometric_credentials ADD COLUMN IF NOT EXISTS credential_type text DEFAULT 'public-key';
ALTER TABLE public.biometric_credentials ADD COLUMN IF NOT EXISTS public_key text;
ALTER TABLE public.biometric_credentials ADD COLUMN IF NOT EXISTS sign_count bigint NOT NULL DEFAULT 0;
ALTER TABLE public.biometric_credentials ADD COLUMN IF NOT EXISTS transports jsonb NOT NULL DEFAULT '[]'::jsonb;

-- 17. LOG DE AUDITORIA DE AÇÕES CRÍTICAS
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_role text,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text,
  details jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 18. ÍNDICES ÚNICOS CONDICIONAIS E SEGUROS PARA BANCO EXISTENTE
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'uq_clients_user_id'
  ) AND NOT EXISTS (
    SELECT 1 FROM public.clients WHERE user_id IS NOT NULL GROUP BY user_id HAVING COUNT(*) > 1
  ) THEN
    CREATE UNIQUE INDEX uq_clients_user_id ON public.clients (user_id) WHERE user_id IS NOT NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'uq_professionals_user_id'
  ) AND NOT EXISTS (
    SELECT 1 FROM public.professionals WHERE user_id IS NOT NULL GROUP BY user_id HAVING COUNT(*) > 1
  ) THEN
    CREATE UNIQUE INDEX uq_professionals_user_id ON public.professionals (user_id) WHERE user_id IS NOT NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'uq_chat_threads_pair'
  ) AND NOT EXISTS (
    SELECT 1 FROM public.chat_threads WHERE client_id IS NOT NULL AND professional_id IS NOT NULL GROUP BY client_id, professional_id HAVING COUNT(*) > 1
  ) THEN
    CREATE UNIQUE INDEX uq_chat_threads_pair ON public.chat_threads (client_id, professional_id) WHERE client_id IS NOT NULL AND professional_id IS NOT NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'uq_payment_records_pending_appt'
  ) AND NOT EXISTS (
    SELECT 1 FROM public.payment_records WHERE status = 'Pendente' AND appointment_id IS NOT NULL GROUP BY appointment_id HAVING COUNT(*) > 1
  ) THEN
    CREATE UNIQUE INDEX uq_payment_records_pending_appt ON public.payment_records (appointment_id) WHERE status = 'Pendente' AND appointment_id IS NOT NULL;
  END IF;
END $$;

-- 19. STORAGE BUCKETS
INSERT INTO storage.buckets (id, name, public)
VALUES
  ('public-media', 'public-media', true),
  ('pix-qrcodes', 'pix-qrcodes', true),
  ('avatars', 'avatars', true),
  ('chat-attachments', 'chat-attachments', false)
ON CONFLICT (id) DO NOTHING;
