-- ============================================================================
-- SALÃO DA LILI · MIGRAÇÃO 004: FORTALECIMENTO DE SEGURANÇA, RLS, COMPATIBILIDADE
-- E CORREÇÕES PARA SUPABASE SECURITY & PERFORMANCE ADVISOR
-- 100% Idempotente, Condicional e Não-Destrutiva (sem DROP TABLE, TRUNCATE ou DELETE).
-- Compatível com schema remoto real (profile_id) e schema 001/002 (user_id).
-- ============================================================================

-- 1. FUNÇÕES HELPER COM INITPLAN ((select auth.uid())) E SEARCH_PATH SEGURO
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN (select auth.uid()) IS NULL THEN false
    ELSE EXISTS (
      SELECT 1
      FROM public.profiles
      WHERE id = (select auth.uid())
        AND is_active = true
        AND role IN ('admin', 'master_admin')
    )
  END;
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated, service_role;

-- Recria current_client_id() e current_professional_id() de acordo com a coluna real (profile_id ou user_id)
DO $$
DECLARE
  v_clients_col text;
  v_profs_col text;
BEGIN
  SELECT column_name INTO v_clients_col
  FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = 'clients' AND column_name IN ('profile_id', 'user_id')
  ORDER BY CASE WHEN column_name = 'profile_id' THEN 0 ELSE 1 END
  LIMIT 1;

  IF v_clients_col IS NOT NULL THEN
    EXECUTE format(
      $fn$
      CREATE OR REPLACE FUNCTION public.current_client_id()
      RETURNS uuid
      LANGUAGE sql
      STABLE
      SECURITY DEFINER
      SET search_path = public
      AS $body$
        SELECT id FROM public.clients WHERE %I = (select auth.uid()) LIMIT 1;
      $body$;
      $fn$,
      v_clients_col
    );
    REVOKE ALL ON FUNCTION public.current_client_id() FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.current_client_id() TO authenticated, service_role;
  END IF;

  SELECT column_name INTO v_profs_col
  FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = 'professionals' AND column_name IN ('profile_id', 'user_id')
  ORDER BY CASE WHEN column_name = 'profile_id' THEN 0 ELSE 1 END
  LIMIT 1;

  IF v_profs_col IS NOT NULL THEN
    EXECUTE format(
      $fn$
      CREATE OR REPLACE FUNCTION public.current_professional_id()
      RETURNS uuid
      LANGUAGE sql
      STABLE
      SECURITY DEFINER
      SET search_path = public
      AS $body$
        SELECT id FROM public.professionals WHERE %I = (select auth.uid()) AND is_active = true LIMIT 1;
      $body$;
      $fn$,
      v_profs_col
    );
    REVOKE ALL ON FUNCTION public.current_professional_id() FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.current_professional_id() TO authenticated, service_role;
  END IF;
END $$;

-- 2. RESTRINGIR EXECUTE EM FUNÇÕES INTERNAS DE TRIGGER (NÃO EXPOR COMO RPC)
DO $$
DECLARE
  v_fn text;
  v_trigger_fns text[] := ARRAY[
    'handle_new_auth_user()',
    'prevent_profile_role_escalation()',
    'prevent_professional_privileged_update()',
    'guard_appointment_writes()',
    'prevent_appointment_conflict()',
    'guard_payment_record_writes()',
    'guard_client_advance_writes()',
    'handle_chat_message_insert()',
    'guard_audit_log_writes()',
    'notify_admin_on_appointment_insert()',
    'notify_admin_on_waitlist_insert()'
  ];
BEGIN
  FOREACH v_fn IN ARRAY v_trigger_fns LOOP
    IF to_regprocedure('public.' || v_fn) IS NOT NULL THEN
      EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon, authenticated;', v_fn);
    END IF;
  END LOOP;
END $$;

-- 3. GRANT DE LEITURA E POLÍTICAS SEM REDUNDÂNCIA (ELIMINA MULTIPLE PERMISSIVE POLICIES + AUTH INITPLAN)

-- 3A. PROFILES
DO $$
BEGIN
  IF to_regclass('public.profiles') IS NOT NULL THEN
    ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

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
  END IF;
END $$;

-- 3B. CLIENTS (Compatível com profile_id/user_id e com ou sem chat_threads/appointments)
DO $$
DECLARE
  v_owner_col text;
  v_select_expr text;
BEGIN
  IF to_regclass('public.clients') IS NOT NULL THEN
    ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;

    SELECT column_name INTO v_owner_col
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'clients' AND column_name IN ('profile_id', 'user_id')
    ORDER BY CASE WHEN column_name = 'profile_id' THEN 0 ELSE 1 END
    LIMIT 1;

    IF v_owner_col IS NOT NULL THEN
      v_select_expr := format('public.is_admin() OR %I = (select auth.uid())', v_owner_col);

      IF to_regclass('public.appointments') IS NOT NULL
         AND to_regprocedure('public.current_professional_id()') IS NOT NULL THEN
        v_select_expr := v_select_expr ||
          ' OR EXISTS (SELECT 1 FROM public.appointments a WHERE a.client_id = clients.id AND a.professional_id = public.current_professional_id())';
      END IF;

      IF to_regclass('public.chat_threads') IS NOT NULL
         AND to_regprocedure('public.current_professional_id()') IS NOT NULL THEN
        v_select_expr := v_select_expr ||
          ' OR EXISTS (SELECT 1 FROM public.chat_threads t WHERE t.client_id = clients.id AND t.professional_id = public.current_professional_id())';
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
      EXECUTE format(
        'CREATE POLICY clients_admin_or_self_insert ON public.clients FOR INSERT TO authenticated WITH CHECK (public.is_admin() OR %I = (select auth.uid()));',
        v_owner_col
      );
      EXECUTE format(
        'CREATE POLICY clients_admin_or_self_update ON public.clients FOR UPDATE TO authenticated USING (public.is_admin() OR %I = (select auth.uid())) WITH CHECK (public.is_admin() OR %I = (select auth.uid()));',
        v_owner_col,
        v_owner_col
      );
      CREATE POLICY clients_admin_delete ON public.clients
        FOR DELETE TO authenticated
        USING (public.is_admin());
    END IF;
  END IF;
END $$;

-- 3C. PROFESSIONALS + VIEW PUBLIC_PROFESSIONALS (SEM PII)
DO $$
DECLARE
  v_prof_owner_col text;
  v_cols text[] := ARRAY[
    'id','name','role_title','avatar_url','avatar_adjustment',
    'banner_url','banner_adjustment','status','specialties',
    'services','portfolio','work_hours_summary','schedule','rating','bio','is_active'
  ];
  v_col text;
  v_existing_cols text := '';
BEGIN
  IF to_regclass('public.professionals') IS NOT NULL THEN
    ALTER TABLE public.professionals ENABLE ROW LEVEL SECURITY;

    SELECT column_name INTO v_prof_owner_col
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'professionals' AND column_name IN ('profile_id', 'user_id')
    ORDER BY CASE WHEN column_name = 'profile_id' THEN 0 ELSE 1 END
    LIMIT 1;

    IF v_prof_owner_col IS NOT NULL THEN
      DROP POLICY IF EXISTS professionals_select ON public.professionals;
      DROP POLICY IF EXISTS professionals_admin_write ON public.professionals;
      DROP POLICY IF EXISTS professionals_self_update_status ON public.professionals;
      DROP POLICY IF EXISTS professionals_admin_insert ON public.professionals;
      DROP POLICY IF EXISTS professionals_admin_or_self_update ON public.professionals;
      DROP POLICY IF EXISTS professionals_admin_delete ON public.professionals;

      EXECUTE format(
        'CREATE POLICY professionals_select ON public.professionals FOR SELECT TO authenticated USING (public.is_admin() OR %I = (select auth.uid()));',
        v_prof_owner_col
      );
      CREATE POLICY professionals_admin_insert ON public.professionals
        FOR INSERT TO authenticated
        WITH CHECK (public.is_admin());
      EXECUTE format(
        'CREATE POLICY professionals_admin_or_self_update ON public.professionals FOR UPDATE TO authenticated USING (public.is_admin() OR %I = (select auth.uid())) WITH CHECK (public.is_admin() OR %I = (select auth.uid()));',
        v_prof_owner_col,
        v_prof_owner_col
      );
      CREATE POLICY professionals_admin_delete ON public.professionals
        FOR DELETE TO authenticated
        USING (public.is_admin());
    END IF;

    -- Recria view public_professionals somente com colunas não-PII realmente presentes na tabela
    FOREACH v_col IN ARRAY v_cols LOOP
      IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'professionals' AND column_name = v_col
      ) THEN
        v_existing_cols := CASE WHEN v_existing_cols = '' THEN quote_ident(v_col) ELSE v_existing_cols || ', ' || quote_ident(v_col) END;
      END IF;
    END LOOP;

    IF v_existing_cols <> '' AND position('id' in v_existing_cols) > 0 THEN
      IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'professionals' AND column_name = 'is_active'
      ) THEN
        EXECUTE format(
          'CREATE OR REPLACE VIEW public.public_professionals AS SELECT %s FROM public.professionals WHERE is_active = true;',
          v_existing_cols
        );
      ELSE
        EXECUTE format(
          'CREATE OR REPLACE VIEW public.public_professionals AS SELECT %s FROM public.professionals;',
          v_existing_cols
        );
      END IF;
      REVOKE ALL ON public.public_professionals FROM PUBLIC;
      GRANT SELECT ON public.public_professionals TO anon, authenticated;
    END IF;
  END IF;
END $$;

-- 3D. CATÁLOGO PÚBLICO & CONFIGURAÇÕES (CORRIGE 401 EM ANON E REMOVE POLÍTICAS DUPLICADAS)
DO $$
BEGIN
  -- SERVICES
  IF to_regclass('public.services') IS NOT NULL THEN
    ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;
    GRANT SELECT ON public.services TO anon, authenticated;

    DROP POLICY IF EXISTS services_public_read ON public.services;
    DROP POLICY IF EXISTS services_anon_read ON public.services;
    DROP POLICY IF EXISTS services_authenticated_read ON public.services;
    DROP POLICY IF EXISTS services_admin_write ON public.services;
    DROP POLICY IF EXISTS services_admin_insert ON public.services;
    DROP POLICY IF EXISTS services_admin_update ON public.services;
    DROP POLICY IF EXISTS services_admin_delete ON public.services;

    CREATE POLICY services_anon_read ON public.services
      FOR SELECT TO anon USING (active = true);
    CREATE POLICY services_authenticated_read ON public.services
      FOR SELECT TO authenticated USING (active = true OR public.is_admin());
    CREATE POLICY services_admin_insert ON public.services
      FOR INSERT TO authenticated WITH CHECK (public.is_admin());
    CREATE POLICY services_admin_update ON public.services
      FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
    CREATE POLICY services_admin_delete ON public.services
      FOR DELETE TO authenticated USING (public.is_admin());
  END IF;

  -- PRODUCTS
  IF to_regclass('public.products') IS NOT NULL THEN
    ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
    GRANT SELECT ON public.products TO anon, authenticated;

    DROP POLICY IF EXISTS products_public_read ON public.products;
    DROP POLICY IF EXISTS products_anon_read ON public.products;
    DROP POLICY IF EXISTS products_authenticated_read ON public.products;
    DROP POLICY IF EXISTS products_admin_write ON public.products;
    DROP POLICY IF EXISTS products_admin_insert ON public.products;
    DROP POLICY IF EXISTS products_admin_update ON public.products;
    DROP POLICY IF EXISTS products_admin_delete ON public.products;

    CREATE POLICY products_anon_read ON public.products
      FOR SELECT TO anon USING (active = true);
    CREATE POLICY products_authenticated_read ON public.products
      FOR SELECT TO authenticated USING (active = true OR public.is_admin());
    CREATE POLICY products_admin_insert ON public.products
      FOR INSERT TO authenticated WITH CHECK (public.is_admin());
    CREATE POLICY products_admin_update ON public.products
      FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
    CREATE POLICY products_admin_delete ON public.products
      FOR DELETE TO authenticated USING (public.is_admin());
  END IF;

  -- SOCIAL_LINKS
  IF to_regclass('public.social_links') IS NOT NULL THEN
    ALTER TABLE public.social_links ENABLE ROW LEVEL SECURITY;
    GRANT SELECT ON public.social_links TO anon, authenticated;

    DROP POLICY IF EXISTS social_links_read ON public.social_links;
    DROP POLICY IF EXISTS social_links_anon_read ON public.social_links;
    DROP POLICY IF EXISTS social_links_authenticated_read ON public.social_links;
    DROP POLICY IF EXISTS social_links_admin_write ON public.social_links;
    DROP POLICY IF EXISTS social_links_admin_insert ON public.social_links;
    DROP POLICY IF EXISTS social_links_admin_update ON public.social_links;
    DROP POLICY IF EXISTS social_links_admin_delete ON public.social_links;

    CREATE POLICY social_links_anon_read ON public.social_links
      FOR SELECT TO anon USING (enabled = true);
    CREATE POLICY social_links_authenticated_read ON public.social_links
      FOR SELECT TO authenticated USING (enabled = true OR public.is_admin());
    CREATE POLICY social_links_admin_insert ON public.social_links
      FOR INSERT TO authenticated WITH CHECK (public.is_admin());
    CREATE POLICY social_links_admin_update ON public.social_links
      FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
    CREATE POLICY social_links_admin_delete ON public.social_links
      FOR DELETE TO authenticated USING (public.is_admin());
  END IF;

  -- SALON_SETTINGS (Corrige erro 42501 / 401 no boot público do salão)
  IF to_regclass('public.salon_settings') IS NOT NULL THEN
    ALTER TABLE public.salon_settings ENABLE ROW LEVEL SECURITY;
    GRANT SELECT ON public.salon_settings TO anon, authenticated;

    DROP POLICY IF EXISTS salon_settings_read ON public.salon_settings;
    DROP POLICY IF EXISTS salon_settings_admin_write ON public.salon_settings;
    DROP POLICY IF EXISTS salon_settings_admin_insert ON public.salon_settings;
    DROP POLICY IF EXISTS salon_settings_admin_update ON public.salon_settings;
    DROP POLICY IF EXISTS salon_settings_admin_delete ON public.salon_settings;

    CREATE POLICY salon_settings_read ON public.salon_settings
      FOR SELECT TO anon, authenticated USING (true);
    CREATE POLICY salon_settings_admin_insert ON public.salon_settings
      FOR INSERT TO authenticated WITH CHECK (public.is_admin());
    CREATE POLICY salon_settings_admin_update ON public.salon_settings
      FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
    CREATE POLICY salon_settings_admin_delete ON public.salon_settings
      FOR DELETE TO authenticated USING (public.is_admin());
  END IF;

  -- GALLERY_ITEMS
  IF to_regclass('public.gallery_items') IS NOT NULL THEN
    ALTER TABLE public.gallery_items ENABLE ROW LEVEL SECURITY;
    GRANT SELECT ON public.gallery_items TO anon, authenticated;

    DROP POLICY IF EXISTS gallery_public_read ON public.gallery_items;
    DROP POLICY IF EXISTS gallery_anon_read ON public.gallery_items;
    DROP POLICY IF EXISTS gallery_authenticated_read ON public.gallery_items;
    DROP POLICY IF EXISTS gallery_admin_write ON public.gallery_items;
    DROP POLICY IF EXISTS gallery_admin_insert ON public.gallery_items;
    DROP POLICY IF EXISTS gallery_admin_update ON public.gallery_items;
    DROP POLICY IF EXISTS gallery_admin_delete ON public.gallery_items;

    CREATE POLICY gallery_anon_read ON public.gallery_items
      FOR SELECT TO anon USING (published = true);
    CREATE POLICY gallery_authenticated_read ON public.gallery_items
      FOR SELECT TO authenticated USING (published = true OR public.is_admin());
    CREATE POLICY gallery_admin_insert ON public.gallery_items
      FOR INSERT TO authenticated WITH CHECK (public.is_admin());
    CREATE POLICY gallery_admin_update ON public.gallery_items
      FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
    CREATE POLICY gallery_admin_delete ON public.gallery_items
      FOR DELETE TO authenticated USING (public.is_admin());
  END IF;

  -- PUBLIC_CONTENT_SETTINGS
  IF to_regclass('public.public_content_settings') IS NOT NULL THEN
    ALTER TABLE public.public_content_settings ENABLE ROW LEVEL SECURITY;
    GRANT SELECT ON public.public_content_settings TO anon, authenticated;

    DROP POLICY IF EXISTS public_content_read ON public.public_content_settings;
    DROP POLICY IF EXISTS public_content_admin_write ON public.public_content_settings;
    DROP POLICY IF EXISTS public_content_admin_insert ON public.public_content_settings;
    DROP POLICY IF EXISTS public_content_admin_update ON public.public_content_settings;
    DROP POLICY IF EXISTS public_content_admin_delete ON public.public_content_settings;

    CREATE POLICY public_content_read ON public.public_content_settings
      FOR SELECT TO anon, authenticated USING (true);
    CREATE POLICY public_content_admin_insert ON public.public_content_settings
      FOR INSERT TO authenticated WITH CHECK (public.is_admin());
    CREATE POLICY public_content_admin_update ON public.public_content_settings
      FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
    CREATE POLICY public_content_admin_delete ON public.public_content_settings
      FOR DELETE TO authenticated USING (public.is_admin());
  END IF;

  -- PAYMENT_SETTINGS
  IF to_regclass('public.payment_settings') IS NOT NULL THEN
    ALTER TABLE public.payment_settings ENABLE ROW LEVEL SECURITY;
    GRANT SELECT ON public.payment_settings TO anon, authenticated;

    DROP POLICY IF EXISTS payment_settings_read ON public.payment_settings;
    DROP POLICY IF EXISTS payment_settings_admin_write ON public.payment_settings;
    DROP POLICY IF EXISTS payment_settings_admin_insert ON public.payment_settings;
    DROP POLICY IF EXISTS payment_settings_admin_update ON public.payment_settings;
    DROP POLICY IF EXISTS payment_settings_admin_delete ON public.payment_settings;

    CREATE POLICY payment_settings_read ON public.payment_settings
      FOR SELECT TO anon, authenticated USING (true);
    CREATE POLICY payment_settings_admin_insert ON public.payment_settings
      FOR INSERT TO authenticated WITH CHECK (public.is_admin());
    CREATE POLICY payment_settings_admin_update ON public.payment_settings
      FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
    CREATE POLICY payment_settings_admin_delete ON public.payment_settings
      FOR DELETE TO authenticated USING (public.is_admin());
  END IF;
END $$;

-- 3E. APPOINTMENTS, WAITLIST, PAYMENTS, ADVANCES, STOCK, CHAT, NOTIFICATIONS, BIOMETRICS, AUDIT
DO $$
BEGIN
  IF to_regclass('public.appointments') IS NOT NULL
     AND to_regprocedure('public.current_client_id()') IS NOT NULL
     AND to_regprocedure('public.current_professional_id()') IS NOT NULL THEN
    ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;

    DROP POLICY IF EXISTS appointments_scoped_select ON public.appointments;
    CREATE POLICY appointments_scoped_select ON public.appointments
      FOR SELECT TO authenticated
      USING (
        public.is_admin()
        OR client_id = public.current_client_id()
        OR professional_id = public.current_professional_id()
      );

    DROP POLICY IF EXISTS appointments_scoped_insert ON public.appointments;
    CREATE POLICY appointments_scoped_insert ON public.appointments
      FOR INSERT TO authenticated
      WITH CHECK (
        public.is_admin()
        OR (public.current_client_id() IS NOT NULL AND client_id = public.current_client_id())
      );

    DROP POLICY IF EXISTS appointments_scoped_update ON public.appointments;
    CREATE POLICY appointments_scoped_update ON public.appointments
      FOR UPDATE TO authenticated
      USING (
        public.is_admin()
        OR client_id = public.current_client_id()
        OR professional_id = public.current_professional_id()
      )
      WITH CHECK (
        public.is_admin()
        OR client_id = public.current_client_id()
        OR professional_id = public.current_professional_id()
      );
  END IF;

  IF to_regclass('public.appointment_waitlist') IS NOT NULL
     AND to_regprocedure('public.current_client_id()') IS NOT NULL THEN
    ALTER TABLE public.appointment_waitlist ENABLE ROW LEVEL SECURITY;

    DROP POLICY IF EXISTS waitlist_scoped_select ON public.appointment_waitlist;
    DROP POLICY IF EXISTS waitlist_scoped_write ON public.appointment_waitlist;
    DROP POLICY IF EXISTS waitlist_scoped_insert ON public.appointment_waitlist;
    DROP POLICY IF EXISTS waitlist_scoped_update ON public.appointment_waitlist;
    DROP POLICY IF EXISTS waitlist_scoped_delete ON public.appointment_waitlist;

    CREATE POLICY waitlist_scoped_select ON public.appointment_waitlist
      FOR SELECT TO authenticated
      USING (public.is_admin() OR client_id = public.current_client_id());
    CREATE POLICY waitlist_scoped_insert ON public.appointment_waitlist
      FOR INSERT TO authenticated
      WITH CHECK (public.is_admin() OR (public.current_client_id() IS NOT NULL AND client_id = public.current_client_id()));
    CREATE POLICY waitlist_scoped_update ON public.appointment_waitlist
      FOR UPDATE TO authenticated
      USING (public.is_admin() OR client_id = public.current_client_id())
      WITH CHECK (public.is_admin() OR (public.current_client_id() IS NOT NULL AND client_id = public.current_client_id()));
    CREATE POLICY waitlist_scoped_delete ON public.appointment_waitlist
      FOR DELETE TO authenticated
      USING (public.is_admin() OR client_id = public.current_client_id());
  END IF;

  IF to_regclass('public.payment_records') IS NOT NULL
     AND to_regprocedure('public.current_client_id()') IS NOT NULL
     AND to_regprocedure('public.current_professional_id()') IS NOT NULL THEN
    ALTER TABLE public.payment_records ENABLE ROW LEVEL SECURITY;

    DROP POLICY IF EXISTS payment_records_scoped_select ON public.payment_records;
    DROP POLICY IF EXISTS payment_records_admin_write ON public.payment_records;
    DROP POLICY IF EXISTS payment_records_client_create_pending ON public.payment_records;
    DROP POLICY IF EXISTS payment_records_scoped_insert ON public.payment_records;
    DROP POLICY IF EXISTS payment_records_admin_update ON public.payment_records;
    DROP POLICY IF EXISTS payment_records_admin_delete ON public.payment_records;

    CREATE POLICY payment_records_scoped_select ON public.payment_records
      FOR SELECT TO authenticated
      USING (
        public.is_admin()
        OR client_id = public.current_client_id()
        OR professional_id = public.current_professional_id()
      );
    CREATE POLICY payment_records_scoped_insert ON public.payment_records
      FOR INSERT TO authenticated
      WITH CHECK (
        public.is_admin()
        OR (
          public.current_client_id() IS NOT NULL
          AND client_id = public.current_client_id()
          AND status = 'Pendente'
          AND amount > 0
        )
      );
    CREATE POLICY payment_records_admin_update ON public.payment_records
      FOR UPDATE TO authenticated
      USING (public.is_admin()) WITH CHECK (public.is_admin());
    CREATE POLICY payment_records_admin_delete ON public.payment_records
      FOR DELETE TO authenticated
      USING (public.is_admin());
  END IF;

  IF to_regclass('public.client_advances') IS NOT NULL
     AND to_regprocedure('public.current_client_id()') IS NOT NULL
     AND to_regprocedure('public.current_professional_id()') IS NOT NULL THEN
    ALTER TABLE public.client_advances ENABLE ROW LEVEL SECURITY;

    DROP POLICY IF EXISTS client_advances_scoped_select ON public.client_advances;
    DROP POLICY IF EXISTS client_advances_client_insert ON public.client_advances;
    DROP POLICY IF EXISTS client_advances_admin_manage ON public.client_advances;
    DROP POLICY IF EXISTS client_advances_scoped_insert ON public.client_advances;
    DROP POLICY IF EXISTS client_advances_admin_update ON public.client_advances;
    DROP POLICY IF EXISTS client_advances_admin_delete ON public.client_advances;

    CREATE POLICY client_advances_scoped_select ON public.client_advances
      FOR SELECT TO authenticated
      USING (
        public.is_admin()
        OR client_id = public.current_client_id()
        OR professional_id = public.current_professional_id()
      );
    CREATE POLICY client_advances_scoped_insert ON public.client_advances
      FOR INSERT TO authenticated
      WITH CHECK (
        public.is_admin()
        OR (
          public.current_client_id() IS NOT NULL
          AND client_id = public.current_client_id()
          AND status = 'Pendente'
          AND amount > 0
        )
      );
    CREATE POLICY client_advances_admin_update ON public.client_advances
      FOR UPDATE TO authenticated
      USING (public.is_admin()) WITH CHECK (public.is_admin());
    CREATE POLICY client_advances_admin_delete ON public.client_advances
      FOR DELETE TO authenticated
      USING (public.is_admin());
  END IF;

  IF to_regclass('public.stock_items') IS NOT NULL
     AND to_regprocedure('public.current_professional_id()') IS NOT NULL THEN
    ALTER TABLE public.stock_items ENABLE ROW LEVEL SECURITY;

    DROP POLICY IF EXISTS stock_items_read ON public.stock_items;
    DROP POLICY IF EXISTS stock_items_admin_write ON public.stock_items;
    DROP POLICY IF EXISTS stock_items_admin_insert ON public.stock_items;
    DROP POLICY IF EXISTS stock_items_admin_update ON public.stock_items;
    DROP POLICY IF EXISTS stock_items_admin_delete ON public.stock_items;

    CREATE POLICY stock_items_read ON public.stock_items
      FOR SELECT TO authenticated
      USING (public.is_admin() OR public.current_professional_id() IS NOT NULL);
    CREATE POLICY stock_items_admin_insert ON public.stock_items
      FOR INSERT TO authenticated WITH CHECK (public.is_admin());
    CREATE POLICY stock_items_admin_update ON public.stock_items
      FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
    CREATE POLICY stock_items_admin_delete ON public.stock_items
      FOR DELETE TO authenticated USING (public.is_admin());
  END IF;

  IF to_regclass('public.expenses') IS NOT NULL THEN
    ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;

    DROP POLICY IF EXISTS expenses_admin_only ON public.expenses;
    DROP POLICY IF EXISTS expenses_admin_select ON public.expenses;
    DROP POLICY IF EXISTS expenses_admin_insert ON public.expenses;
    DROP POLICY IF EXISTS expenses_admin_update ON public.expenses;
    DROP POLICY IF EXISTS expenses_admin_delete ON public.expenses;

    CREATE POLICY expenses_admin_select ON public.expenses
      FOR SELECT TO authenticated USING (public.is_admin());
    CREATE POLICY expenses_admin_insert ON public.expenses
      FOR INSERT TO authenticated WITH CHECK (public.is_admin());
    CREATE POLICY expenses_admin_update ON public.expenses
      FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
    CREATE POLICY expenses_admin_delete ON public.expenses
      FOR DELETE TO authenticated USING (public.is_admin());
  END IF;

  IF to_regclass('public.stock_movements') IS NOT NULL THEN
    ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;

    DROP POLICY IF EXISTS stock_movements_admin_only ON public.stock_movements;
    DROP POLICY IF EXISTS stock_movements_admin_select ON public.stock_movements;
    DROP POLICY IF EXISTS stock_movements_admin_insert ON public.stock_movements;
    DROP POLICY IF EXISTS stock_movements_admin_update ON public.stock_movements;
    DROP POLICY IF EXISTS stock_movements_admin_delete ON public.stock_movements;

    CREATE POLICY stock_movements_admin_select ON public.stock_movements
      FOR SELECT TO authenticated USING (public.is_admin());
    CREATE POLICY stock_movements_admin_insert ON public.stock_movements
      FOR INSERT TO authenticated WITH CHECK (public.is_admin());
    CREATE POLICY stock_movements_admin_update ON public.stock_movements
      FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
    CREATE POLICY stock_movements_admin_delete ON public.stock_movements
      FOR DELETE TO authenticated USING (public.is_admin());
  END IF;

  IF to_regclass('public.chat_threads') IS NOT NULL
     AND to_regprocedure('public.current_client_id()') IS NOT NULL
     AND to_regprocedure('public.current_professional_id()') IS NOT NULL THEN
    ALTER TABLE public.chat_threads ENABLE ROW LEVEL SECURITY;

    DROP POLICY IF EXISTS chat_threads_scoped ON public.chat_threads;
    CREATE POLICY chat_threads_scoped ON public.chat_threads
      FOR ALL TO authenticated
      USING (
        public.is_admin()
        OR client_id = public.current_client_id()
        OR professional_id = public.current_professional_id()
      )
      WITH CHECK (
        public.is_admin()
        OR client_id = public.current_client_id()
        OR professional_id = public.current_professional_id()
      );
  END IF;

  IF to_regclass('public.chat_messages') IS NOT NULL
     AND to_regclass('public.chat_threads') IS NOT NULL
     AND to_regprocedure('public.current_client_id()') IS NOT NULL
     AND to_regprocedure('public.current_professional_id()') IS NOT NULL THEN
    ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;

    DROP POLICY IF EXISTS chat_messages_scoped ON public.chat_messages;
    CREATE POLICY chat_messages_scoped ON public.chat_messages
      FOR ALL TO authenticated
      USING (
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
  END IF;

  IF to_regclass('public.notifications') IS NOT NULL THEN
    ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

    DROP POLICY IF EXISTS notifications_scoped_select ON public.notifications;
    CREATE POLICY notifications_scoped_select ON public.notifications
      FOR SELECT TO authenticated
      USING (
        public.is_admin()
        OR user_id = (select auth.uid())
        OR (user_id IS NULL AND target_role = 'all')
      );

    DROP POLICY IF EXISTS notifications_scoped_update ON public.notifications;
    CREATE POLICY notifications_scoped_update ON public.notifications
      FOR UPDATE TO authenticated
      USING (public.is_admin() OR user_id = (select auth.uid()))
      WITH CHECK (public.is_admin() OR user_id = (select auth.uid()));

    DROP POLICY IF EXISTS notifications_admin_insert ON public.notifications;
    CREATE POLICY notifications_admin_insert ON public.notifications
      FOR INSERT TO authenticated
      WITH CHECK (
        public.is_admin()
        OR (user_id = (select auth.uid()) AND target_role IN ('client', 'professional'))
      );
  END IF;

  IF to_regclass('public.biometric_credentials') IS NOT NULL THEN
    ALTER TABLE public.biometric_credentials ENABLE ROW LEVEL SECURITY;

    DROP POLICY IF EXISTS biometric_credentials_self ON public.biometric_credentials;
    DROP POLICY IF EXISTS biometric_credentials_select ON public.biometric_credentials;
    DROP POLICY IF EXISTS biometric_credentials_insert ON public.biometric_credentials;
    DROP POLICY IF EXISTS biometric_credentials_update ON public.biometric_credentials;
    DROP POLICY IF EXISTS biometric_credentials_delete ON public.biometric_credentials;

    CREATE POLICY biometric_credentials_select ON public.biometric_credentials
      FOR SELECT TO authenticated USING (user_id = (select auth.uid()) OR public.is_admin());
    CREATE POLICY biometric_credentials_insert ON public.biometric_credentials
      FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
    CREATE POLICY biometric_credentials_update ON public.biometric_credentials
      FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
    CREATE POLICY biometric_credentials_delete ON public.biometric_credentials
      FOR DELETE TO authenticated USING (user_id = (select auth.uid()) OR public.is_admin());
  END IF;

  IF to_regclass('public.audit_logs') IS NOT NULL THEN
    ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

    DROP POLICY IF EXISTS audit_logs_admin_read ON public.audit_logs;
    CREATE POLICY audit_logs_admin_read ON public.audit_logs
      FOR SELECT TO authenticated USING (public.is_admin());

    DROP POLICY IF EXISTS audit_logs_authenticated_insert ON public.audit_logs;
    CREATE POLICY audit_logs_authenticated_insert ON public.audit_logs
      FOR INSERT TO authenticated
      WITH CHECK ((select auth.uid()) IS NOT NULL AND actor_user_id = (select auth.uid()));
  END IF;
END $$;

-- 3F. STORAGE POLICIES (ZERO OVERLAP DE MULTIPLE PERMISSIVE POLICIES)
DO $$
BEGIN
  IF to_regclass('storage.objects') IS NOT NULL THEN
    DROP POLICY IF EXISTS storage_public_read ON storage.objects;
    DROP POLICY IF EXISTS storage_anon_public_read ON storage.objects;
    DROP POLICY IF EXISTS storage_authenticated_read ON storage.objects;
    DROP POLICY IF EXISTS storage_admin_manage_media ON storage.objects;
    DROP POLICY IF EXISTS storage_chat_attachments_read ON storage.objects;
    DROP POLICY IF EXISTS storage_public_and_admin_read ON storage.objects;
    DROP POLICY IF EXISTS storage_admin_insert_media ON storage.objects;
    DROP POLICY IF EXISTS storage_admin_update_media ON storage.objects;
    DROP POLICY IF EXISTS storage_admin_delete_media ON storage.objects;
    DROP POLICY IF EXISTS storage_authenticated_avatar_upload ON storage.objects;
    DROP POLICY IF EXISTS storage_own_avatar_update ON storage.objects;
    DROP POLICY IF EXISTS storage_own_avatar_delete ON storage.objects;
    DROP POLICY IF EXISTS storage_chat_attachments_upload ON storage.objects;
    DROP POLICY IF EXISTS storage_authenticated_insert ON storage.objects;

    -- 1 política SELECT exclusiva para anon e 1 política SELECT exclusiva para authenticated
    CREATE POLICY storage_anon_public_read ON storage.objects
      FOR SELECT TO anon
      USING (bucket_id IN ('public-media', 'pix-qrcodes', 'avatars'));

    IF to_regclass('public.chat_threads') IS NOT NULL
       AND to_regprocedure('public.current_client_id()') IS NOT NULL
       AND to_regprocedure('public.current_professional_id()') IS NOT NULL THEN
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
                SELECT 1 FROM public.chat_threads t
                WHERE t.id::text = (storage.foldername(name))[1]
                  AND (t.client_id = public.current_client_id() OR t.professional_id = public.current_professional_id())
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
                SELECT 1 FROM public.chat_threads t
                WHERE t.id::text = (storage.foldername(name))[1]
                  AND (t.client_id = public.current_client_id() OR t.professional_id = public.current_professional_id())
              )
            )
          )
        );
    ELSE
      CREATE POLICY storage_authenticated_read ON storage.objects
        FOR SELECT TO authenticated
        USING (bucket_id IN ('public-media', 'pix-qrcodes', 'avatars'));

      CREATE POLICY storage_authenticated_insert ON storage.objects
        FOR INSERT TO authenticated
        WITH CHECK (
          bucket_id IN ('public-media', 'pix-qrcodes', 'avatars')
          AND (
            public.is_admin()
            OR (
              bucket_id = 'avatars'
              AND (select auth.uid()) IS NOT NULL
              AND (storage.foldername(name))[1] = (select auth.uid())::text
            )
          )
        );
    END IF;

    CREATE POLICY storage_admin_update_media ON storage.objects
      FOR UPDATE TO authenticated
      USING (
        bucket_id IN ('public-media', 'pix-qrcodes', 'avatars', 'chat-attachments')
        AND (
          public.is_admin()
          OR (
            bucket_id = 'avatars'
            AND (select auth.uid()) IS NOT NULL
            AND (storage.foldername(name))[1] = (select auth.uid())::text
          )
        )
      )
      WITH CHECK (
        bucket_id IN ('public-media', 'pix-qrcodes', 'avatars', 'chat-attachments')
        AND (
          public.is_admin()
          OR (
            bucket_id = 'avatars'
            AND (select auth.uid()) IS NOT NULL
            AND (storage.foldername(name))[1] = (select auth.uid())::text
          )
        )
      );

    CREATE POLICY storage_admin_delete_media ON storage.objects
      FOR DELETE TO authenticated
      USING (
        bucket_id IN ('public-media', 'pix-qrcodes', 'avatars', 'chat-attachments')
        AND (
          public.is_admin()
          OR (
            bucket_id = 'avatars'
            AND (select auth.uid()) IS NOT NULL
            AND (storage.foldername(name))[1] = (select auth.uid())::text
          )
        )
      );
  END IF;
END $$;

-- 4. ÍNDICES DE COBERTURA EM CHAVES ESTRANGEIRAS (PERFORMANCE ADVISOR)
DO $$
BEGIN
  IF to_regclass('public.appointments') IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='appointments' AND column_name='service_id') THEN
      CREATE INDEX IF NOT EXISTS idx_appointments_service_id ON public.appointments (service_id);
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='appointments' AND column_name='created_by') THEN
      CREATE INDEX IF NOT EXISTS idx_appointments_created_by ON public.appointments (created_by);
    END IF;
  END IF;

  IF to_regclass('public.appointment_waitlist') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_waitlist_client_id ON public.appointment_waitlist (client_id);
    CREATE INDEX IF NOT EXISTS idx_waitlist_prof_date ON public.appointment_waitlist (professional_id, desired_date);
    CREATE INDEX IF NOT EXISTS idx_waitlist_service_id ON public.appointment_waitlist (service_id);
  END IF;

  IF to_regclass('public.payment_records') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_payment_records_appt_id ON public.payment_records (appointment_id);
    CREATE INDEX IF NOT EXISTS idx_payment_records_client_id ON public.payment_records (client_id);
    CREATE INDEX IF NOT EXISTS idx_payment_records_prof_id ON public.payment_records (professional_id);
  END IF;

  IF to_regclass('public.expenses') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_expenses_created_by ON public.expenses (created_by);
  END IF;

  IF to_regclass('public.stock_movements') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_stock_movements_item_id ON public.stock_movements (stock_item_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_stock_movements_created_by ON public.stock_movements (created_by);
  END IF;

  IF to_regclass('public.chat_threads') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_chat_threads_client_id ON public.chat_threads (client_id);
    CREATE INDEX IF NOT EXISTS idx_chat_threads_prof_id ON public.chat_threads (professional_id);
  END IF;

  IF to_regclass('public.chat_messages') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_chat_messages_sender_id ON public.chat_messages (sender_id);
  END IF;

  IF to_regclass('public.client_advances') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_client_advances_prof_id ON public.client_advances (professional_id);
  END IF;

  IF to_regclass('public.audit_logs') IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='audit_logs' AND column_name='actor_user_id') THEN
      CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_user_id ON public.audit_logs (actor_user_id, created_at DESC);
    END IF;
  END IF;
END $$;
