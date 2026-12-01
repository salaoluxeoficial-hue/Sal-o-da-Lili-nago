-- ============================================================================
-- SALÃO DA LILI · MIGRAÇÃO 005: RPC SEGURA PARA LISTAGEM DE PROFISSIONAIS ATIVOS
-- 100% Aditiva, Idempotente e Não-Destrutiva.
-- Preserva integralmente a RLS das tabelas public.professionals e public.profiles.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.list_public_professionals()
RETURNS TABLE (
  id uuid,
  profile_id uuid,
  display_name text,
  specialties text[],
  bio text,
  avatar_url text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT
    p.id,
    p.profile_id,
    COALESCE(
      NULLIF(pg_catalog.btrim(p.display_name), ''),
      pg_catalog.btrim(pr.full_name),
      ''
    ) AS display_name,
    COALESCE(p.specialties, ARRAY[]::text[]) AS specialties,
    COALESCE(p.bio, '') AS bio,
    pr.avatar_url
  FROM public.professionals AS p
  INNER JOIN public.profiles AS pr
    ON pr.id = p.profile_id
  WHERE p.profile_id IS NOT NULL
    AND pr.is_active IS TRUE
    AND pg_catalog.lower(pr.role::text) IN ('professional', 'admin', 'master_admin')
  ORDER BY
    COALESCE(
      NULLIF(pg_catalog.btrim(p.display_name), ''),
      pg_catalog.btrim(pr.full_name),
      ''
    ) ASC,
    p.id ASC;
$$;

REVOKE ALL ON FUNCTION public.list_public_professionals() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.list_public_professionals() FROM anon;
GRANT EXECUTE ON FUNCTION public.list_public_professionals() TO authenticated, service_role;

COMMENT ON FUNCTION public.list_public_professionals() IS
  'Lista profissionais ativos com vínculo válido em public.profiles sem expor telefone, e-mail ou dados privados.';
