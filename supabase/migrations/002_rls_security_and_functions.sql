-- ============================================================================
-- SALÃO DA LILI · RLS, FUNÇÕES DE SEGURANÇA, PREVENÇÃO DE CONFLITOS & AUDITORIA
-- ============================================================================

-- 1. HELPER FUNCTIONS (SECURITY DEFINER sem vazar dados)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND is_active = true
      AND role IN ('admin', 'master_admin')
  );
$$;

CREATE OR REPLACE FUNCTION public.current_client_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id FROM public.clients WHERE user_id = auth.uid() LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.current_professional_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id FROM public.professionals WHERE user_id = auth.uid() AND is_active = true LIMIT 1;
$$;

-- 2. VIEW PÚBLICA SEGURA DE PROFISSIONAIS (SEM PII: e-mail, telefone, comissão, meta ou user_id)
CREATE OR REPLACE VIEW public.public_professionals AS
SELECT
  id,
  name,
  role_title,
  avatar_url,
  avatar_adjustment,
  banner_url,
  banner_adjustment,
  status,
  specialties,
  services,
  portfolio,
  work_hours_summary,
  schedule,
  rating,
  bio,
  is_active
FROM public.professionals
WHERE is_active = true;

REVOKE ALL ON public.public_professionals FROM PUBLIC;
GRANT SELECT ON public.public_professionals TO anon, authenticated;

-- 3. TRIGGER ANTI-ESCALONAMENTO DE PRIVILÉGIO EM PROFILES
CREATE OR REPLACE FUNCTION public.prevent_profile_role_escalation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW.role NOT IN ('client', 'pending_professional') THEN
        NEW.role := 'client';
      END IF;
      IF NEW.role = 'pending_professional' THEN
        NEW.is_active := false;
      ELSE
        NEW.is_active := true;
      END IF;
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

-- 4. TRIGGER AUTOMÁTICO DE CADASTRO EM AUTH.USERS -> PROFILES & CLIENTS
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

  v_full_name := COALESCE(
    NULLIF(trim(NEW.raw_user_meta_data->>'full_name'), ''),
    split_part(COALESCE(NEW.email, 'Cliente Salão'), '@', 1)
  );
  v_specialty := NULLIF(trim(COALESCE(NEW.raw_user_meta_data->>'specialty', '')), '');

  INSERT INTO public.profiles (id, role, full_name, specialty, is_active)
  VALUES (NEW.id, v_safe_role, v_full_name, v_specialty, v_is_active)
  ON CONFLICT (id) DO NOTHING;

  IF v_safe_role = 'client' THEN
    UPDATE public.clients
    SET user_id = NEW.id,
        updated_at = now()
    WHERE user_id IS NULL
      AND NEW.email IS NOT NULL
      AND lower(trim(email)) = lower(trim(NEW.email))
      AND NOT EXISTS (SELECT 1 FROM public.clients c2 WHERE c2.user_id = NEW.id);

    IF NOT EXISTS (SELECT 1 FROM public.clients WHERE user_id = NEW.id) THEN
      INSERT INTO public.clients (user_id, name, email, tier)
      VALUES (NEW.id, v_full_name, COALESCE(lower(trim(NEW.email)), ''), 'Novo')
      ON CONFLICT DO NOTHING;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_auth_user();

-- 5. RPCS DE VÍNCULO SEGURO DE CONTA (SEM VÍNCULO POR NOME)
CREATE OR REPLACE FUNCTION public.ensure_client_profile_link()
RETURNS public.clients
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_email text := lower(trim(COALESCE(auth.jwt()->>'email', '')));
  v_profile public.profiles%ROWTYPE;
  v_client public.clients%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED: Sessão autenticada obrigatória.';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid;
  IF NOT FOUND OR v_profile.is_active = false OR v_profile.role <> 'client' THEN
    RAISE EXCEPTION 'FORBIDDEN: Apenas contas de cliente ativas podem vincular ficha de cliente.';
  END IF;

  SELECT * INTO v_client FROM public.clients WHERE user_id = v_uid LIMIT 1;
  IF FOUND THEN
    RETURN v_client;
  END IF;

  IF v_email <> '' THEN
    SELECT * INTO v_client
    FROM public.clients
    WHERE user_id IS NULL
      AND lower(trim(email)) = v_email
    ORDER BY created_at ASC
    LIMIT 1;

    IF FOUND THEN
      UPDATE public.clients
      SET user_id = v_uid,
          updated_at = now()
      WHERE id = v_client.id
      RETURNING * INTO v_client;
      RETURN v_client;
    END IF;
  END IF;

  INSERT INTO public.clients (user_id, name, email, phone, tier)
  VALUES (
    v_uid,
    COALESCE(NULLIF(trim(v_profile.full_name), ''), 'Cliente Salão da Lili'),
    v_email,
    COALESCE(v_profile.phone, ''),
    'Novo'
  )
  RETURNING * INTO v_client;

  RETURN v_client;
END;
$$;

REVOKE ALL ON FUNCTION public.ensure_client_profile_link() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ensure_client_profile_link() TO authenticated;

CREATE OR REPLACE FUNCTION public.link_professional_account()
RETURNS public.professionals
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_email text := lower(trim(COALESCE(auth.jwt()->>'email', '')));
  v_profile public.profiles%ROWTYPE;
  v_prof public.professionals%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED: Sessão autenticada obrigatória.';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid;
  IF NOT FOUND OR v_profile.is_active = false OR v_profile.role <> 'professional' THEN
    RAISE EXCEPTION 'FORBIDDEN: Conta não autorizada para vínculo profissional.';
  END IF;

  SELECT * INTO v_prof FROM public.professionals WHERE user_id = v_uid LIMIT 1;
  IF FOUND THEN
    RETURN v_prof;
  END IF;

  IF v_email <> '' THEN
    SELECT * INTO v_prof
    FROM public.professionals
    WHERE user_id IS NULL
      AND is_active = true
      AND lower(trim(email)) = v_email
    ORDER BY created_at ASC
    LIMIT 1;

    IF FOUND THEN
      UPDATE public.professionals
      SET user_id = v_uid,
          updated_at = now()
      WHERE id = v_prof.id
      RETURNING * INTO v_prof;
      RETURN v_prof;
    END IF;
  END IF;

  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.link_professional_account() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.link_professional_account() TO authenticated;

-- 6. PROTEÇÃO DE CAMPOS PRIVILEGIADOS DE PROFISSIONAIS
CREATE OR REPLACE FUNCTION public.prevent_professional_privileged_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    NEW.user_id := OLD.user_id;
    NEW.role_title := OLD.role_title;
    NEW.commission_rate := OLD.commission_rate;
    NEW.monthly_goal := OLD.monthly_goal;
    NEW.rating := OLD.rating;
    NEW.is_active := OLD.is_active;
    NEW.name := COALESCE(NULLIF(trim(NEW.name), ''), OLD.name);
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_professional_privileged_update ON public.professionals;
CREATE TRIGGER trg_prevent_professional_privileged_update
  BEFORE UPDATE ON public.professionals
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_professional_privileged_update();

-- 7. PROTEÇÃO DE ESCRITA EM AGENDAMENTOS (PREÇOS, SINAIS E PAPÉIS)
CREATE OR REPLACE FUNCTION public.guard_appointment_writes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_srv public.services%ROWTYPE;
  v_deposit numeric(12,2);
  v_client_id uuid;
  v_prof_id uuid;
BEGIN
  IF NEW.appointment_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' THEN
    RAISE EXCEPTION 'INVALID_APPOINTMENT_TIME: Formato de horário inválido (esperado HH:MM).';
  END IF;

  IF COALESCE(NEW.price, 0) < 0 OR COALESCE(NEW.deposit_amount, 0) < 0 OR COALESCE(NEW.remaining_amount, 0) < 0 THEN
    RAISE EXCEPTION 'INVALID_AMOUNT: Valores financeiros do agendamento não podem ser negativos.';
  END IF;

  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    v_client_id := public.current_client_id();
    v_prof_id := public.current_professional_id();

    IF TG_OP = 'INSERT' THEN
      IF v_client_id IS NULL THEN
        RAISE EXCEPTION 'CLIENT_NOT_LINKED: Cadastre ou vincule sua ficha de cliente antes de agendar.';
      END IF;

      NEW.client_id := v_client_id;
      NEW.created_by := auth.uid();
      NEW.deposit_confirmed := false;
      NEW.status := 'Confirmado';

      IF NEW.service_id IS NOT NULL THEN
        SELECT * INTO v_srv FROM public.services WHERE id = NEW.service_id AND active = true;
        IF FOUND THEN
          NEW.service_name := v_srv.name;
          NEW.duration_minutes := GREATEST(15, v_srv.duration_minutes);
          NEW.price := v_srv.price;
          IF v_srv.requires_deposit THEN
            v_deposit := round((v_srv.price * v_srv.deposit_percentage / 100.0)::numeric, 2);
          ELSE
            v_deposit := 0;
          END IF;
          NEW.deposit_amount := v_deposit;
          NEW.remaining_amount := GREATEST(0, v_srv.price - v_deposit);
        END IF;
      END IF;
    ELSIF TG_OP = 'UPDATE' THEN
      IF OLD.client_id = v_client_id THEN
        NEW.client_id := OLD.client_id;
        NEW.service_id := OLD.service_id;
        NEW.service_name := OLD.service_name;
        NEW.duration_minutes := OLD.duration_minutes;
        NEW.price := OLD.price;
        NEW.deposit_amount := OLD.deposit_amount;
        NEW.remaining_amount := OLD.remaining_amount;
        NEW.deposit_confirmed := OLD.deposit_confirmed;
        NEW.created_by := OLD.created_by;

        IF NEW.status IS DISTINCT FROM OLD.status AND NEW.status <> 'Cancelado' THEN
          RAISE EXCEPTION 'FORBIDDEN: Cliente só pode cancelar o próprio agendamento.';
        END IF;
      ELSIF OLD.professional_id = v_prof_id THEN
        NEW.client_id := OLD.client_id;
        NEW.professional_id := OLD.professional_id;
        NEW.professional_name := OLD.professional_name;
        NEW.service_id := OLD.service_id;
        NEW.service_name := OLD.service_name;
        NEW.client_name := OLD.client_name;
        NEW.appointment_date := OLD.appointment_date;
        NEW.appointment_time := OLD.appointment_time;
        NEW.duration_minutes := OLD.duration_minutes;
        NEW.price := OLD.price;
        NEW.deposit_amount := OLD.deposit_amount;
        NEW.remaining_amount := OLD.remaining_amount;
        NEW.deposit_confirmed := OLD.deposit_confirmed;
        NEW.created_by := OLD.created_by;
      END IF;
    END IF;
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_a_guard_appointment_writes ON public.appointments;
CREATE TRIGGER trg_a_guard_appointment_writes
  BEFORE INSERT OR UPDATE ON public.appointments
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_appointment_writes();

-- 8. TRIGGER ANTI-CONFLITO DE HORÁRIO DE AGENDAMENTO POR PROFISSIONAL NO BANCO
CREATE OR REPLACE FUNCTION public.prevent_appointment_conflict()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_start_min integer;
  v_end_min integer;
  v_conflict_count integer;
BEGIN
  IF NEW.status = 'Cancelado' THEN
    RETURN NEW;
  END IF;

  IF NEW.appointment_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' THEN
    RAISE EXCEPTION 'INVALID_APPOINTMENT_TIME: Formato de horário inválido (esperado HH:MM).';
  END IF;

  v_start_min := split_part(NEW.appointment_time, ':', 1)::integer * 60
               + split_part(NEW.appointment_time, ':', 2)::integer;
  v_end_min := v_start_min + GREATEST(15, COALESCE(NEW.duration_minutes, 60));

  SELECT COUNT(*) INTO v_conflict_count
  FROM public.appointments a
  WHERE a.id IS DISTINCT FROM NEW.id
    AND a.appointment_date = NEW.appointment_date
    AND a.status <> 'Cancelado'
    AND (
      (NEW.professional_id IS NOT NULL AND a.professional_id = NEW.professional_id)
      OR (NEW.professional_id IS NULL AND lower(trim(a.professional_name)) = lower(trim(NEW.professional_name)))
    )
    AND a.appointment_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
    AND (
      (split_part(a.appointment_time, ':', 1)::integer * 60 + split_part(a.appointment_time, ':', 2)::integer) < v_end_min
      AND
      ((split_part(a.appointment_time, ':', 1)::integer * 60 + split_part(a.appointment_time, ':', 2)::integer) + GREATEST(15, COALESCE(a.duration_minutes, 60))) > v_start_min
    );

  IF v_conflict_count > 0 THEN
    RAISE EXCEPTION 'APPOINTMENT_CONFLICT: O profissional já possui atendimento reservado neste intervalo.';
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_appointment_conflict ON public.appointments;
DROP TRIGGER IF EXISTS trg_b_prevent_appointment_conflict ON public.appointments;
CREATE TRIGGER trg_b_prevent_appointment_conflict
  BEFORE INSERT OR UPDATE ON public.appointments
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_appointment_conflict();

-- 9. PROTEÇÃO DE PAGAMENTOS & ADIANTAMENTOS
CREATE OR REPLACE FUNCTION public.guard_payment_record_writes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_client_id uuid;
  v_appt_owner uuid;
BEGIN
  IF COALESCE(NEW.amount, 0) <= 0 THEN
    RAISE EXCEPTION 'INVALID_AMOUNT: O valor do pagamento deve ser maior que zero.';
  END IF;

  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    v_client_id := public.current_client_id();
    IF v_client_id IS NULL THEN
      RAISE EXCEPTION 'CLIENT_NOT_LINKED: Cliente não vinculado no sistema.';
    END IF;

    IF NEW.appointment_id IS NOT NULL THEN
      SELECT client_id INTO v_appt_owner FROM public.appointments WHERE id = NEW.appointment_id;
      IF NOT FOUND OR v_appt_owner IS DISTINCT FROM v_client_id THEN
        RAISE EXCEPTION 'FORBIDDEN: Agendamento não pertence ao cliente autenticado.';
      END IF;
    END IF;

    NEW.client_id := v_client_id;
    NEW.status := 'Pendente';
    NEW.confirmed_by := NULL;
    NEW.confirmed_at := NULL;
    NEW.refund_reason := NULL;
    NEW.refunded_by := NULL;
    NEW.refunded_at := NULL;
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_payment_record_writes ON public.payment_records;
CREATE TRIGGER trg_guard_payment_record_writes
  BEFORE INSERT OR UPDATE ON public.payment_records
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_payment_record_writes();

CREATE OR REPLACE FUNCTION public.guard_client_advance_writes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_client_id uuid;
BEGIN
  IF COALESCE(NEW.amount, 0) <= 0 THEN
    RAISE EXCEPTION 'INVALID_AMOUNT: O adiantamento deve possuir valor positivo.';
  END IF;

  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    v_client_id := public.current_client_id();
    IF v_client_id IS NULL THEN
      RAISE EXCEPTION 'CLIENT_NOT_LINKED: Cliente não vinculado.';
    END IF;
    NEW.client_id := v_client_id;
    NEW.status := 'Pendente';
    NEW.confirmed_by := NULL;
    NEW.confirmed_at := NULL;
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_client_advance_writes ON public.client_advances;
CREATE TRIGGER trg_guard_client_advance_writes
  BEFORE INSERT OR UPDATE ON public.client_advances
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_client_advance_writes();

-- 10. TRIGGERS DE CHAT, AUDITORIA E NOTIFICAÇÕES DE SISTEMA
CREATE OR REPLACE FUNCTION public.handle_chat_message_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.chat_threads
  SET updated_at = now(),
      unread_for_professional = CASE
        WHEN NEW.sender_role = 'client' THEN unread_for_professional + 1
        ELSE unread_for_professional
      END,
      unread_for_client = CASE
        WHEN NEW.sender_role IN ('professional', 'admin') THEN unread_for_client + 1
        ELSE unread_for_client
      END
  WHERE id = NEW.thread_id;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_handle_chat_message_insert ON public.chat_messages;
CREATE TRIGGER trg_handle_chat_message_insert
  AFTER INSERT ON public.chat_messages
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_chat_message_insert();

CREATE OR REPLACE FUNCTION public.guard_audit_log_writes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role text;
BEGIN
  IF auth.uid() IS NOT NULL THEN
    SELECT role INTO v_role FROM public.profiles WHERE id = auth.uid();
    NEW.actor_user_id := auth.uid();
    NEW.actor_role := COALESCE(v_role, 'unknown');
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_audit_log_writes ON public.audit_logs;
CREATE TRIGGER trg_guard_audit_log_writes
  BEFORE INSERT ON public.audit_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_audit_log_writes();

CREATE OR REPLACE FUNCTION public.notify_admin_on_appointment_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.notifications (user_id, target_role, title, message, category, related_route)
  VALUES (
    NULL,
    'admin',
    'Novo agendamento registrado',
    format('%s reservou %s com %s para %s às %s.', NEW.client_name, NEW.service_name, NEW.professional_name, to_char(NEW.appointment_date, 'DD/MM/YYYY'), NEW.appointment_time),
    'agenda',
    'agenda'
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_admin_on_appointment_insert ON public.appointments;
CREATE TRIGGER trg_notify_admin_on_appointment_insert
  AFTER INSERT ON public.appointments
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_admin_on_appointment_insert();

CREATE OR REPLACE FUNCTION public.notify_admin_on_waitlist_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.notifications (user_id, target_role, title, message, category, related_route)
  VALUES (
    NULL,
    'admin',
    'Nova solicitação na fila de espera',
    format('%s solicitou encaixe para %s em %s.', NEW.client_name, NEW.service_name, to_char(NEW.desired_date, 'DD/MM/YYYY')),
    'agenda',
    'agenda'
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_admin_on_waitlist_insert ON public.appointment_waitlist;
CREATE TRIGGER trg_notify_admin_on_waitlist_insert
  AFTER INSERT ON public.appointment_waitlist
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_admin_on_waitlist_insert();

-- 11. RPCS ADMINISTRATIVAS PARA APROVAR/REJEITAR PROFISSIONAL PENDENTE
CREATE OR REPLACE FUNCTION public.approve_professional_request(
  p_user_id uuid,
  p_commission_rate numeric DEFAULT 40.00
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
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

  IF v_prof.role <> 'pending_professional' THEN
    RAISE EXCEPTION 'INVALID_STATE: Apenas solicitações com papel pending_professional podem ser aprovadas.';
  END IF;

  UPDATE public.profiles
  SET role = 'professional',
      is_active = true,
      updated_at = now()
  WHERE id = p_user_id;

  INSERT INTO public.professionals (
    user_id,
    name,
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
    jsonb_build_array(COALESCE(NULLIF(trim(v_prof.specialty), ''), 'Atendimento Especializado')),
    true
  )
  ON CONFLICT (user_id) DO UPDATE SET is_active = true, updated_at = now();

  INSERT INTO public.audit_logs (actor_user_id, actor_role, action, entity_type, entity_id, details)
  VALUES (auth.uid(), 'admin', 'APPROVE_PROFESSIONAL', 'profiles', p_user_id::text, jsonb_build_object('commission_rate', p_commission_rate));
END;
$$;

REVOKE ALL ON FUNCTION public.approve_professional_request(uuid, numeric) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.approve_professional_request(uuid, numeric) TO authenticated;

CREATE OR REPLACE FUNCTION public.reject_professional_request(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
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
  WHERE id = p_user_id AND role = 'pending_professional';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'NOT_FOUND: Solicitação pendente não encontrada.';
  END IF;

  INSERT INTO public.audit_logs (actor_user_id, actor_role, action, entity_type, entity_id, details)
  VALUES (auth.uid(), 'admin', 'REJECT_PROFESSIONAL', 'profiles', p_user_id::text, '{}'::jsonb);
END;
$$;

REVOKE ALL ON FUNCTION public.reject_professional_request(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reject_professional_request(uuid) TO authenticated;

-- 12. HABILITAR RLS EM TODAS AS TABELAS
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.professionals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointment_waitlist ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_threads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gallery_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.public_content_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.salon_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_advances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.biometric_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- PROFILES
DROP POLICY IF EXISTS profiles_select_own_or_admin ON public.profiles;
CREATE POLICY profiles_select_own_or_admin ON public.profiles
  FOR SELECT USING (id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS profiles_insert_self ON public.profiles;
CREATE POLICY profiles_insert_self ON public.profiles
  FOR INSERT WITH CHECK (id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS profiles_update_own_or_admin ON public.profiles;
CREATE POLICY profiles_update_own_or_admin ON public.profiles
  FOR UPDATE USING (id = auth.uid() OR public.is_admin())
  WITH CHECK (id = auth.uid() OR public.is_admin());

-- CLIENTS
DROP POLICY IF EXISTS clients_scoped_select ON public.clients;
CREATE POLICY clients_scoped_select ON public.clients
  FOR SELECT USING (
    public.is_admin()
    OR user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.appointments a
      WHERE a.client_id = clients.id AND a.professional_id = public.current_professional_id()
    )
    OR EXISTS (
      SELECT 1 FROM public.chat_threads t
      WHERE t.client_id = clients.id AND t.professional_id = public.current_professional_id()
    )
  );

DROP POLICY IF EXISTS clients_admin_or_self_write ON public.clients;
CREATE POLICY clients_admin_or_self_write ON public.clients
  FOR ALL USING (public.is_admin() OR user_id = auth.uid())
  WITH CHECK (public.is_admin() OR user_id = auth.uid());

-- PROFESSIONALS (Tabela base protegida contra exposição pública de PII; leitura pública via view public_professionals)
DROP POLICY IF EXISTS professionals_select ON public.professionals;
CREATE POLICY professionals_select ON public.professionals
  FOR SELECT USING (public.is_admin() OR user_id = auth.uid());

DROP POLICY IF EXISTS professionals_admin_write ON public.professionals;
CREATE POLICY professionals_admin_write ON public.professionals
  FOR ALL USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS professionals_self_update_status ON public.professionals;
CREATE POLICY professionals_self_update_status ON public.professionals
  FOR UPDATE USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- SERVICES, PRODUCTS, GALLERY, PUBLIC CONTENT, SOCIAL LINKS, SALON SETTINGS
DROP POLICY IF EXISTS services_public_read ON public.services;
CREATE POLICY services_public_read ON public.services
  FOR SELECT USING (active = true OR public.is_admin());

DROP POLICY IF EXISTS services_admin_write ON public.services;
CREATE POLICY services_admin_write ON public.services
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS products_public_read ON public.products;
CREATE POLICY products_public_read ON public.products
  FOR SELECT USING (active = true OR public.is_admin());

DROP POLICY IF EXISTS products_admin_write ON public.products;
CREATE POLICY products_admin_write ON public.products
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS gallery_public_read ON public.gallery_items;
CREATE POLICY gallery_public_read ON public.gallery_items
  FOR SELECT USING (published = true OR public.is_admin());

DROP POLICY IF EXISTS gallery_admin_write ON public.gallery_items;
CREATE POLICY gallery_admin_write ON public.gallery_items
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS public_content_read ON public.public_content_settings;
CREATE POLICY public_content_read ON public.public_content_settings
  FOR SELECT USING (true);

DROP POLICY IF EXISTS public_content_admin_write ON public.public_content_settings;
CREATE POLICY public_content_admin_write ON public.public_content_settings
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS social_links_read ON public.social_links;
CREATE POLICY social_links_read ON public.social_links
  FOR SELECT USING (enabled = true OR public.is_admin());

DROP POLICY IF EXISTS social_links_admin_write ON public.social_links;
CREATE POLICY social_links_admin_write ON public.social_links
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS salon_settings_read ON public.salon_settings;
CREATE POLICY salon_settings_read ON public.salon_settings
  FOR SELECT USING (true);

DROP POLICY IF EXISTS salon_settings_admin_write ON public.salon_settings;
CREATE POLICY salon_settings_admin_write ON public.salon_settings
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- APPOINTMENTS & WAITLIST
DROP POLICY IF EXISTS appointments_scoped_select ON public.appointments;
CREATE POLICY appointments_scoped_select ON public.appointments
  FOR SELECT USING (
    public.is_admin()
    OR client_id = public.current_client_id()
    OR professional_id = public.current_professional_id()
  );

DROP POLICY IF EXISTS appointments_scoped_insert ON public.appointments;
CREATE POLICY appointments_scoped_insert ON public.appointments
  FOR INSERT WITH CHECK (
    public.is_admin()
    OR (public.current_client_id() IS NOT NULL AND client_id = public.current_client_id())
  );

DROP POLICY IF EXISTS appointments_scoped_update ON public.appointments;
CREATE POLICY appointments_scoped_update ON public.appointments
  FOR UPDATE USING (
    public.is_admin()
    OR client_id = public.current_client_id()
    OR professional_id = public.current_professional_id()
  )
  WITH CHECK (
    public.is_admin()
    OR client_id = public.current_client_id()
    OR professional_id = public.current_professional_id()
  );

DROP POLICY IF EXISTS waitlist_scoped_select ON public.appointment_waitlist;
CREATE POLICY waitlist_scoped_select ON public.appointment_waitlist
  FOR SELECT USING (public.is_admin() OR client_id = public.current_client_id());

DROP POLICY IF EXISTS waitlist_scoped_write ON public.appointment_waitlist;
CREATE POLICY waitlist_scoped_write ON public.appointment_waitlist
  FOR ALL USING (public.is_admin() OR client_id = public.current_client_id())
  WITH CHECK (public.is_admin() OR (public.current_client_id() IS NOT NULL AND client_id = public.current_client_id()));

-- PAYMENT RECORDS, ADVANCES, SETTINGS & EXPENSES
DROP POLICY IF EXISTS payment_records_scoped_select ON public.payment_records;
CREATE POLICY payment_records_scoped_select ON public.payment_records
  FOR SELECT USING (
    public.is_admin()
    OR client_id = public.current_client_id()
    OR professional_id = public.current_professional_id()
  );

DROP POLICY IF EXISTS payment_records_admin_write ON public.payment_records;
CREATE POLICY payment_records_admin_write ON public.payment_records
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS payment_records_client_create_pending ON public.payment_records;
CREATE POLICY payment_records_client_create_pending ON public.payment_records
  FOR INSERT WITH CHECK (
    public.current_client_id() IS NOT NULL
    AND client_id = public.current_client_id()
    AND status = 'Pendente'
    AND amount > 0
  );

DROP POLICY IF EXISTS client_advances_scoped_select ON public.client_advances;
CREATE POLICY client_advances_scoped_select ON public.client_advances
  FOR SELECT USING (
    public.is_admin()
    OR client_id = public.current_client_id()
    OR professional_id = public.current_professional_id()
  );

DROP POLICY IF EXISTS client_advances_client_insert ON public.client_advances;
CREATE POLICY client_advances_client_insert ON public.client_advances
  FOR INSERT WITH CHECK (
    public.is_admin()
    OR (
      public.current_client_id() IS NOT NULL
      AND client_id = public.current_client_id()
      AND status = 'Pendente'
      AND amount > 0
    )
  );

DROP POLICY IF EXISTS client_advances_admin_manage ON public.client_advances;
CREATE POLICY client_advances_admin_manage ON public.client_advances
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS payment_settings_read ON public.payment_settings;
CREATE POLICY payment_settings_read ON public.payment_settings
  FOR SELECT USING (true);

DROP POLICY IF EXISTS payment_settings_admin_write ON public.payment_settings;
CREATE POLICY payment_settings_admin_write ON public.payment_settings
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS expenses_admin_only ON public.expenses;
CREATE POLICY expenses_admin_only ON public.expenses
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- STOCK
DROP POLICY IF EXISTS stock_items_read ON public.stock_items;
CREATE POLICY stock_items_read ON public.stock_items
  FOR SELECT USING (public.is_admin() OR public.current_professional_id() IS NOT NULL);

DROP POLICY IF EXISTS stock_items_admin_write ON public.stock_items;
CREATE POLICY stock_items_admin_write ON public.stock_items
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS stock_movements_admin_only ON public.stock_movements;
CREATE POLICY stock_movements_admin_only ON public.stock_movements
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- CHAT THREADS & MESSAGES
DROP POLICY IF EXISTS chat_threads_scoped ON public.chat_threads;
CREATE POLICY chat_threads_scoped ON public.chat_threads
  FOR ALL USING (
    public.is_admin()
    OR client_id = public.current_client_id()
    OR professional_id = public.current_professional_id()
  )
  WITH CHECK (
    public.is_admin()
    OR client_id = public.current_client_id()
    OR professional_id = public.current_professional_id()
  );

DROP POLICY IF EXISTS chat_messages_scoped ON public.chat_messages;
CREATE POLICY chat_messages_scoped ON public.chat_messages
  FOR ALL USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.chat_threads t
      WHERE t.id = chat_messages.thread_id
        AND (t.client_id = public.current_client_id() OR t.professional_id = public.current_professional_id())
    )
  )
  WITH CHECK (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.chat_threads t
      WHERE t.id = chat_messages.thread_id
        AND (t.client_id = public.current_client_id() OR t.professional_id = public.current_professional_id())
    )
  );

-- NOTIFICATIONS
DROP POLICY IF EXISTS notifications_scoped_select ON public.notifications;
CREATE POLICY notifications_scoped_select ON public.notifications
  FOR SELECT USING (
    public.is_admin()
    OR user_id = auth.uid()
    OR (user_id IS NULL AND target_role = 'all')
  );

DROP POLICY IF EXISTS notifications_scoped_update ON public.notifications;
CREATE POLICY notifications_scoped_update ON public.notifications
  FOR UPDATE USING (public.is_admin() OR user_id = auth.uid())
  WITH CHECK (public.is_admin() OR user_id = auth.uid());

DROP POLICY IF EXISTS notifications_admin_insert ON public.notifications;
CREATE POLICY notifications_admin_insert ON public.notifications
  FOR INSERT WITH CHECK (
    public.is_admin()
    OR (user_id = auth.uid() AND target_role IN ('client', 'professional'))
  );

-- BIOMETRIC CREDENTIALS & AUDIT LOGS
DROP POLICY IF EXISTS biometric_credentials_self ON public.biometric_credentials;
CREATE POLICY biometric_credentials_self ON public.biometric_credentials
  FOR ALL USING (user_id = auth.uid() OR public.is_admin())
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS audit_logs_admin_read ON public.audit_logs;
CREATE POLICY audit_logs_admin_read ON public.audit_logs
  FOR SELECT USING (public.is_admin());

DROP POLICY IF EXISTS audit_logs_authenticated_insert ON public.audit_logs;
CREATE POLICY audit_logs_authenticated_insert ON public.audit_logs
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL AND actor_user_id = auth.uid());

-- STORAGE POLICIES (public-media, pix-qrcodes, avatars, chat-attachments)
DROP POLICY IF EXISTS storage_public_read ON storage.objects;
CREATE POLICY storage_public_read ON storage.objects
  FOR SELECT USING (bucket_id IN ('public-media', 'pix-qrcodes', 'avatars'));

DROP POLICY IF EXISTS storage_admin_manage_media ON storage.objects;
CREATE POLICY storage_admin_manage_media ON storage.objects
  FOR ALL USING (
    bucket_id IN ('public-media', 'pix-qrcodes', 'avatars', 'chat-attachments') AND public.is_admin()
  )
  WITH CHECK (
    bucket_id IN ('public-media', 'pix-qrcodes', 'avatars', 'chat-attachments') AND public.is_admin()
  );

DROP POLICY IF EXISTS storage_authenticated_avatar_upload ON storage.objects;
CREATE POLICY storage_authenticated_avatar_upload ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'avatars'
    AND auth.uid() IS NOT NULL
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS storage_own_avatar_update ON storage.objects;
CREATE POLICY storage_own_avatar_update ON storage.objects
  FOR UPDATE USING (
    bucket_id = 'avatars'
    AND auth.uid() IS NOT NULL
    AND (storage.foldername(name))[1] = auth.uid()::text
  )
  WITH CHECK (
    bucket_id = 'avatars'
    AND auth.uid() IS NOT NULL
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS storage_own_avatar_delete ON storage.objects;
CREATE POLICY storage_own_avatar_delete ON storage.objects
  FOR DELETE USING (
    bucket_id = 'avatars'
    AND auth.uid() IS NOT NULL
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS storage_chat_attachments_upload ON storage.objects;
CREATE POLICY storage_chat_attachments_upload ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'chat-attachments'
    AND auth.uid() IS NOT NULL
    AND (
      public.is_admin()
      OR EXISTS (
        SELECT 1 FROM public.chat_threads t
        WHERE t.id::text = (storage.foldername(name))[1]
          AND (t.client_id = public.current_client_id() OR t.professional_id = public.current_professional_id())
      )
    )
  );

DROP POLICY IF EXISTS storage_chat_attachments_read ON storage.objects;
CREATE POLICY storage_chat_attachments_read ON storage.objects
  FOR SELECT USING (
    bucket_id = 'chat-attachments'
    AND auth.uid() IS NOT NULL
    AND (
      public.is_admin()
      OR EXISTS (
        SELECT 1 FROM public.chat_threads t
        WHERE t.id::text = (storage.foldername(name))[1]
          AND (t.client_id = public.current_client_id() OR t.professional_id = public.current_professional_id())
      )
    )
  );
