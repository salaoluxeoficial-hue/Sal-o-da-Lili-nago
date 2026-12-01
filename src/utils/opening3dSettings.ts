import { AuthSession } from '../types/salon';
import { isAdminRole } from './routeGuard';
import { isSupabaseConfigured, supabase } from './supabaseClient';

export type OpeningSelectionMode = 'manual' | 'auto';
export type OpeningRotationInterval = 'weekly' | 'monthly30';

export interface Opening3DGalleryConfig {
  modelId: number;
  selectionMode: OpeningSelectionMode;
  rotationInterval: OpeningRotationInterval;
  startDate: string | null;
  endDate: string | null;
  rotationAnchorAt: string | null;
}

export const DEFAULT_OPENING_3D_CONFIG: Opening3DGalleryConfig = {
  modelId: 1,
  selectionMode: 'manual',
  rotationInterval: 'weekly',
  startDate: null,
  endDate: null,
  rotationAnchorAt: null,
};

export interface Opening3DSettingState {
  enabled: boolean;
  recordId: string | null;
  updatedAt: string | null;
  schemaReady: boolean;
  persistedInSupabase: boolean;
  config: Opening3DGalleryConfig;
  configSchemaReady: boolean;
  configPersistedInSupabase: boolean;
  errorCode?:
    | 'SUPABASE_NOT_CONFIGURED'
    | 'MISSING_COLUMN'
    | 'RLS_DENIED'
    | 'DEMO_MODE'
    | 'NOT_AUTHENTICATED'
    | 'CONNECTION_ERROR';
  errorMessage?: string;
  configErrorCode?:
    | 'SUPABASE_NOT_CONFIGURED'
    | 'MISSING_CONFIG_COLUMN'
    | 'RLS_DENIED'
    | 'DEMO_MODE'
    | 'NOT_AUTHENTICATED'
    | 'CONNECTION_ERROR';
  configErrorMessage?: string;
}

export interface ResolvedOpeningPlayback {
  shouldPlayOnStartup: boolean;
  activeModelId: number;
  isWithinScheduleWindow: boolean;
  scheduleNotice: string;
  nextRotationDate: string | null;
}

export const OPENING_3D_SQL_MIGRATION = `-- Adicionar suporte à preferência global da Abertura Cinematográfica 3D em salon_settings
alter table public.salon_settings
add column if not exists opening_3d_enabled boolean not null default false;

-- Garantir leitura pública (visitantes, clientes e profissionais) e escrita apenas por admin/master_admin
drop policy if exists "Public can read salon_settings" on public.salon_settings;
create policy "Public can read salon_settings"
on public.salon_settings
for select
to anon, authenticated
using (true);

drop policy if exists "Admins can manage salon_settings" on public.salon_settings;
create policy "Admins can manage salon_settings"
on public.salon_settings
for all
to authenticated
using (
  exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and coalesce(p.is_active, true) = true
      and lower(trim(p.role)) in ('admin', 'master_admin')
  )
)
with check (
  exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and coalesce(p.is_active, true) = true
      and lower(trim(p.role)) in ('admin', 'master_admin')
  )
);`;

export const OPENING_3D_GALLERY_SQL_MIGRATION = `-- Adicionar suporte à Galeria de 30 Modelos e Programação da Abertura 3D
-- Preserva integralmente opening_3d_enabled, registros existentes e políticas RLS atuais.
alter table public.salon_settings
  add column if not exists opening_3d_config jsonb not null
  default '{"modelId":1,"selectionMode":"manual","rotationInterval":"weekly","startDate":null,"endDate":null,"rotationAnchorAt":null}'::jsonb;

-- Liberar leitura anônima somente na coluna não sensível opening_3d_config
grant select (opening_3d_config)
  on table public.salon_settings to anon;

notify pgrst, 'reload schema';`;

interface SalonSettingsRow {
  id: string;
  salon_name?: string | null;
  opening_3d_enabled?: boolean | null;
  opening_3d_config?: unknown;
  updated_at?: string | null;
}

export function normalizeOpening3dConfig(raw: unknown): Opening3DGalleryConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_OPENING_3D_CONFIG };
  }
  const obj = raw as Record<string, unknown>;
  const rawId = Number(obj.modelId);
  const modelId =
    Number.isFinite(rawId) && rawId >= 1 && rawId <= 30
      ? Math.trunc(rawId)
      : 1;
  const selectionMode: OpeningSelectionMode =
    obj.selectionMode === 'auto' ? 'auto' : 'manual';
  const rotationInterval: OpeningRotationInterval =
    obj.rotationInterval === 'monthly30' ? 'monthly30' : 'weekly';
  const startDate =
    typeof obj.startDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(obj.startDate)
      ? obj.startDate
      : null;
  const endDate =
    typeof obj.endDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(obj.endDate)
      ? obj.endDate
      : null;
  const rotationAnchorAt =
    typeof obj.rotationAnchorAt === 'string' && obj.rotationAnchorAt.trim().length > 0
      ? obj.rotationAnchorAt
      : null;

  return {
    modelId,
    selectionMode,
    rotationInterval,
    startDate,
    endDate,
    rotationAnchorAt,
  };
}

function toLocalISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function resolveEffectiveOpeningState(
  setting: Pick<Opening3DSettingState, 'enabled' | 'config' | 'updatedAt'>,
  now = new Date()
): ResolvedOpeningPlayback {
  const cfg = normalizeOpening3dConfig(setting.config);
  const todayISO = toLocalISODate(now);

  const afterStart = !cfg.startDate || todayISO >= cfg.startDate;
  const beforeEnd = !cfg.endDate || todayISO <= cfg.endDate;
  const isWithinScheduleWindow = afterStart && beforeEnd;

  let activeModelId = cfg.modelId;
  let nextRotationDate: string | null = null;

  if (cfg.selectionMode === 'auto') {
    const intervalDays = cfg.rotationInterval === 'monthly30' ? 30 : 7;
    const periodMs = intervalDays * 86_400_000;
    const anchorSource = cfg.startDate
      ? `${cfg.startDate}T00:00:00`
      : cfg.rotationAnchorAt || setting.updatedAt || now.toISOString();
    const anchorTime = new Date(anchorSource).getTime();

    if (Number.isFinite(anchorTime)) {
      const elapsedSteps = Math.max(
        0,
        Math.floor((now.getTime() - anchorTime) / periodMs)
      );
      activeModelId = ((cfg.modelId - 1 + elapsedSteps) % 30) + 1;
      const nextMs = anchorTime + (elapsedSteps + 1) * periodMs;
      nextRotationDate = toLocalISODate(new Date(nextMs));
    }
  }

  let scheduleNotice = 'Seleção manual ativa';
  if (!setting.enabled) {
    scheduleNotice = 'Abertura global desativada';
  } else if (!afterStart && cfg.startDate) {
    scheduleNotice = `Agendada para iniciar em ${cfg.startDate}`;
  } else if (!beforeEnd && cfg.endDate) {
    scheduleNotice = `Período programado encerrado em ${cfg.endDate}`;
  } else if (cfg.selectionMode === 'auto') {
    scheduleNotice =
      cfg.rotationInterval === 'monthly30'
        ? 'Rotação automática a cada 30 dias'
        : 'Rotação automática semanal (7 dias)';
  }

  return {
    shouldPlayOnStartup: setting.enabled && isWithinScheduleWindow,
    activeModelId,
    isWithinScheduleWindow,
    scheduleNotice,
    nextRotationDate,
  };
}

function isMissingColumnError(
  err: { code?: string; message?: string },
  colName?: string
): boolean {
  const code = (err.code ?? '').toUpperCase();
  const msg = (err.message ?? '').toLowerCase();
  const matchesCol = colName ? msg.includes(colName.toLowerCase()) : true;
  return (
    code === '42703' ||
    code === 'PGRST204' ||
    (matchesCol && msg.includes('does not exist')) ||
    msg.includes('schema cache')
  );
}

function isRlsOrPermissionError(err: { code?: string; message?: string }): boolean {
  const code = (err.code ?? '').toUpperCase();
  const msg = (err.message ?? '').toLowerCase();
  return (
    code === '42501' ||
    msg.includes('permission denied') ||
    msg.includes('row-level security') ||
    msg.includes('violates row-level security')
  );
}

export async function fetchGlobalOpening3dSetting(): Promise<Opening3DSettingState> {
  if (!isSupabaseConfigured || !supabase) {
    return {
      enabled: false,
      recordId: null,
      updatedAt: null,
      schemaReady: false,
      persistedInSupabase: false,
      config: { ...DEFAULT_OPENING_3D_CONFIG },
      configSchemaReady: false,
      configPersistedInSupabase: false,
      errorCode: 'SUPABASE_NOT_CONFIGURED',
      errorMessage:
        'Serviço de sincronização não configurado no ambiente. Preferência local mantida.',
    };
  }

  try {
    const { data, error } = await supabase
      .from('salon_settings')
      .select('id, salon_name, opening_3d_enabled, opening_3d_config, updated_at')
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle<SalonSettingsRow>();

    if (!error) {
      if (!data) {
        return {
          enabled: false,
          recordId: null,
          updatedAt: null,
          schemaReady: true,
          persistedInSupabase: false,
          config: { ...DEFAULT_OPENING_3D_CONFIG },
          configSchemaReady: true,
          configPersistedInSupabase: false,
        };
      }

      return {
        enabled: Boolean(data.opening_3d_enabled),
        recordId: data.id,
        updatedAt: data.updated_at ?? null,
        schemaReady: true,
        persistedInSupabase: true,
        config: normalizeOpening3dConfig(data.opening_3d_config),
        configSchemaReady: true,
        configPersistedInSupabase: data.opening_3d_config !== undefined && data.opening_3d_config !== null,
      };
    }

    // If opening_3d_config column doesn't exist yet (or anon lacks grant on it),
    // fall back cleanly to reading opening_3d_enabled so existing opening keeps working 100%.
    if (
      isMissingColumnError(error, 'opening_3d_config') ||
      isRlsOrPermissionError(error)
    ) {
      const fallback = await supabase
        .from('salon_settings')
        .select('id, salon_name, opening_3d_enabled, updated_at')
        .order('created_at', { ascending: true })
        .limit(1)
        .maybeSingle<SalonSettingsRow>();

      if (!fallback.error) {
        const missingCol = isMissingColumnError(error, 'opening_3d_config');
        return {
          enabled: Boolean(fallback.data?.opening_3d_enabled),
          recordId: fallback.data?.id ?? null,
          updatedAt: fallback.data?.updated_at ?? null,
          schemaReady: true,
          persistedInSupabase: Boolean(fallback.data),
          config: { ...DEFAULT_OPENING_3D_CONFIG },
          configSchemaReady: !missingCol,
          configPersistedInSupabase: false,
          configErrorCode: missingCol ? 'MISSING_CONFIG_COLUMN' : 'RLS_DENIED',
          configErrorMessage: missingCol
            ? 'A configuração da galeria de modelos aguarda atualização da estrutura de dados do salão.'
            : 'Permissão de leitura pendente para a programação visual 3D.',
        };
      }
    }

    if (isMissingColumnError(error, 'opening_3d_enabled')) {
      return {
        enabled: false,
        recordId: null,
        updatedAt: null,
        schemaReady: false,
        persistedInSupabase: false,
        config: { ...DEFAULT_OPENING_3D_CONFIG },
        configSchemaReady: false,
        configPersistedInSupabase: false,
        errorCode: 'MISSING_COLUMN',
        errorMessage:
          'Preferência global da abertura 3D aguarda atualização da estrutura de dados.',
      };
    }

    if (isRlsOrPermissionError(error)) {
      return {
        enabled: false,
        recordId: null,
        updatedAt: null,
        schemaReady: true,
        persistedInSupabase: false,
        config: { ...DEFAULT_OPENING_3D_CONFIG },
        configSchemaReady: true,
        configPersistedInSupabase: false,
        errorCode: 'RLS_DENIED',
        errorMessage: 'Leitura restrita pelas permissões de acesso atuais.',
      };
    }

    return {
      enabled: false,
      recordId: null,
      updatedAt: null,
      schemaReady: true,
      persistedInSupabase: false,
      config: { ...DEFAULT_OPENING_3D_CONFIG },
      configSchemaReady: true,
      configPersistedInSupabase: false,
      errorCode: 'CONNECTION_ERROR',
      errorMessage: `Não foi possível consultar a configuração 3D: ${error.message}`,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      enabled: false,
      recordId: null,
      updatedAt: null,
      schemaReady: true,
      persistedInSupabase: false,
      config: { ...DEFAULT_OPENING_3D_CONFIG },
      configSchemaReady: true,
      configPersistedInSupabase: false,
      errorCode: 'CONNECTION_ERROR',
      errorMessage: `Falha de conexão ao carregar configuração 3D: ${msg}`,
    };
  }
}

export async function saveGlobalOpening3dSetting(
  nextEnabled: boolean,
  authSession: AuthSession,
  prevState?: Opening3DSettingState | null
): Promise<Opening3DSettingState> {
  const baseConfig = prevState?.config ?? { ...DEFAULT_OPENING_3D_CONFIG };
  const currentRecordId = prevState?.recordId ?? null;

  if (authSession.isDemoAuth || authSession.authMode !== 'supabase') {
    return {
      enabled: prevState?.enabled ?? !nextEnabled,
      recordId: currentRecordId,
      updatedAt: prevState?.updatedAt ?? null,
      schemaReady: prevState?.schemaReady ?? true,
      persistedInSupabase: prevState?.persistedInSupabase ?? false,
      config: baseConfig,
      configSchemaReady: prevState?.configSchemaReady ?? true,
      configPersistedInSupabase: prevState?.configPersistedInSupabase ?? false,
      errorCode: 'DEMO_MODE',
      errorMessage:
        'Alterações globais exigem sessão administrativa autenticada.',
    };
  }

  if (!isAdminRole(authSession.role)) {
    return {
      enabled: prevState?.enabled ?? !nextEnabled,
      recordId: currentRecordId,
      updatedAt: prevState?.updatedAt ?? null,
      schemaReady: prevState?.schemaReady ?? true,
      persistedInSupabase: prevState?.persistedInSupabase ?? false,
      config: baseConfig,
      configSchemaReady: prevState?.configSchemaReady ?? true,
      configPersistedInSupabase: prevState?.configPersistedInSupabase ?? false,
      errorCode: 'NOT_AUTHENTICATED',
      errorMessage:
        'Somente a administração autenticada pode alterar esta configuração global.',
    };
  }

  if (!isSupabaseConfigured || !supabase) {
    return {
      enabled: prevState?.enabled ?? !nextEnabled,
      recordId: currentRecordId,
      updatedAt: prevState?.updatedAt ?? null,
      schemaReady: false,
      persistedInSupabase: false,
      config: baseConfig,
      configSchemaReady: false,
      configPersistedInSupabase: false,
      errorCode: 'SUPABASE_NOT_CONFIGURED',
      errorMessage: 'Serviço de sincronização não configurado neste ambiente.',
    };
  }

  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session?.user) {
      return {
        enabled: prevState?.enabled ?? !nextEnabled,
        recordId: currentRecordId,
        updatedAt: prevState?.updatedAt ?? null,
        schemaReady: prevState?.schemaReady ?? true,
        persistedInSupabase: prevState?.persistedInSupabase ?? false,
        config: baseConfig,
        configSchemaReady: prevState?.configSchemaReady ?? true,
        configPersistedInSupabase: prevState?.configPersistedInSupabase ?? false,
        errorCode: 'NOT_AUTHENTICATED',
        errorMessage:
          'Sessão expirada. Faça login administrativo novamente para salvar.',
      };
    }

    let targetId = currentRecordId;
    if (!targetId) {
      const { data: existing, error: lookupErr } = await supabase
        .from('salon_settings')
        .select('id')
        .order('created_at', { ascending: true })
        .limit(1)
        .maybeSingle<{ id: string }>();

      if (lookupErr) {
        return {
          enabled: prevState?.enabled ?? !nextEnabled,
          recordId: null,
          updatedAt: prevState?.updatedAt ?? null,
          schemaReady: !isMissingColumnError(lookupErr, 'opening_3d_enabled'),
          persistedInSupabase: false,
          config: baseConfig,
          configSchemaReady: prevState?.configSchemaReady ?? true,
          configPersistedInSupabase: prevState?.configPersistedInSupabase ?? false,
          errorCode: isMissingColumnError(lookupErr, 'opening_3d_enabled')
            ? 'MISSING_COLUMN'
            : isRlsOrPermissionError(lookupErr)
            ? 'RLS_DENIED'
            : 'CONNECTION_ERROR',
          errorMessage: lookupErr.message,
        };
      }
      targetId = existing?.id ?? null;
    }

    const nowIso = new Date().toISOString();
    const mutation = targetId
      ? supabase
          .from('salon_settings')
          .update({
            opening_3d_enabled: nextEnabled,
            updated_at: nowIso,
          })
          .eq('id', targetId)
          .select('id, opening_3d_enabled, updated_at')
          .single<SalonSettingsRow>()
      : supabase
          .from('salon_settings')
          .insert({
            salon_name: 'Salão da Lili',
            opening_3d_enabled: nextEnabled,
            updated_at: nowIso,
          })
          .select('id, opening_3d_enabled, updated_at')
          .single<SalonSettingsRow>();

    const { data: savedRow, error: saveError } = await mutation;

    if (saveError) {
      return {
        enabled: prevState?.enabled ?? !nextEnabled,
        recordId: targetId,
        updatedAt: prevState?.updatedAt ?? null,
        schemaReady: !isMissingColumnError(saveError, 'opening_3d_enabled'),
        persistedInSupabase: prevState?.persistedInSupabase ?? false,
        config: baseConfig,
        configSchemaReady: prevState?.configSchemaReady ?? true,
        configPersistedInSupabase: prevState?.configPersistedInSupabase ?? false,
        errorCode: isMissingColumnError(saveError, 'opening_3d_enabled')
          ? 'MISSING_COLUMN'
          : isRlsOrPermissionError(saveError)
          ? 'RLS_DENIED'
          : 'CONNECTION_ERROR',
        errorMessage: `Falha ao salvar no Supabase: ${saveError.message}`,
      };
    }

    if (!savedRow || typeof savedRow.opening_3d_enabled !== 'boolean') {
      return {
        enabled: prevState?.enabled ?? !nextEnabled,
        recordId: targetId,
        updatedAt: prevState?.updatedAt ?? null,
        schemaReady: true,
        persistedInSupabase: false,
        config: baseConfig,
        configSchemaReady: prevState?.configSchemaReady ?? true,
        configPersistedInSupabase: prevState?.configPersistedInSupabase ?? false,
        errorCode: 'CONNECTION_ERROR',
        errorMessage: 'O Supabase não confirmou a gravação do registro em salon_settings.',
      };
    }

    return {
      enabled: savedRow.opening_3d_enabled,
      recordId: savedRow.id,
      updatedAt: savedRow.updated_at ?? nowIso,
      schemaReady: true,
      persistedInSupabase: true,
      config: baseConfig,
      configSchemaReady: prevState?.configSchemaReady ?? true,
      configPersistedInSupabase: prevState?.configPersistedInSupabase ?? false,
      configErrorCode: prevState?.configErrorCode,
      configErrorMessage: prevState?.configErrorMessage,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      enabled: prevState?.enabled ?? !nextEnabled,
      recordId: currentRecordId,
      updatedAt: prevState?.updatedAt ?? null,
      schemaReady: true,
      persistedInSupabase: prevState?.persistedInSupabase ?? false,
      config: baseConfig,
      configSchemaReady: prevState?.configSchemaReady ?? true,
      configPersistedInSupabase: prevState?.configPersistedInSupabase ?? false,
      errorCode: 'CONNECTION_ERROR',
      errorMessage: `Falha de conexão ao persistir preferência no Supabase: ${msg}`,
    };
  }
}

export async function saveGlobalOpening3dConfig(
  nextConfigInput: Opening3DGalleryConfig,
  authSession: AuthSession,
  prevState: Opening3DSettingState
): Promise<Opening3DSettingState> {
  const normalized = normalizeOpening3dConfig({
    ...nextConfigInput,
    rotationAnchorAt:
      nextConfigInput.selectionMode === 'auto'
        ? nextConfigInput.rotationAnchorAt || new Date().toISOString()
        : nextConfigInput.rotationAnchorAt,
  });

  if (authSession.isDemoAuth || authSession.authMode !== 'supabase') {
    return {
      ...prevState,
      configErrorCode: 'DEMO_MODE',
      configErrorMessage:
        'Alterações globais exigem sessão administrativa autenticada para salvar o modelo e a programação.',
    };
  }

  if (!isAdminRole(authSession.role)) {
    return {
      ...prevState,
      configErrorCode: 'NOT_AUTHENTICATED',
      configErrorMessage:
        'Somente a administração autenticada pode alterar o modelo e a programação da abertura 3D.',
    };
  }

  if (!isSupabaseConfigured || !supabase) {
    return {
      ...prevState,
      configSchemaReady: false,
      configErrorCode: 'SUPABASE_NOT_CONFIGURED',
      configErrorMessage: 'Serviço de sincronização não configurado neste ambiente.',
    };
  }

  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session?.user) {
      return {
        ...prevState,
        configErrorCode: 'NOT_AUTHENTICATED',
        configErrorMessage:
          'Sessão expirada. Faça login administrativo novamente.',
      };
    }

    let targetId = prevState.recordId;
    if (!targetId) {
      const { data: existing, error: lookupErr } = await supabase
        .from('salon_settings')
        .select('id')
        .order('created_at', { ascending: true })
        .limit(1)
        .maybeSingle<{ id: string }>();

      if (lookupErr) {
        return {
          ...prevState,
          configErrorCode: isRlsOrPermissionError(lookupErr)
            ? 'RLS_DENIED'
            : 'CONNECTION_ERROR',
          configErrorMessage: lookupErr.message,
        };
      }
      targetId = existing?.id ?? null;
    }

    const nowIso = new Date().toISOString();
    const mutation = targetId
      ? supabase
          .from('salon_settings')
          .update({
            opening_3d_config: normalized,
            updated_at: nowIso,
          })
          .eq('id', targetId)
          .select('id, opening_3d_enabled, opening_3d_config, updated_at')
          .single<SalonSettingsRow>()
      : supabase
          .from('salon_settings')
          .insert({
            salon_name: 'Salão da Lili',
            opening_3d_enabled: prevState.enabled,
            opening_3d_config: normalized,
            updated_at: nowIso,
          })
          .select('id, opening_3d_enabled, opening_3d_config, updated_at')
          .single<SalonSettingsRow>();

    const { data: savedRow, error: saveError } = await mutation;

    if (saveError) {
      if (isMissingColumnError(saveError, 'opening_3d_config')) {
        return {
          ...prevState,
          configSchemaReady: false,
          configPersistedInSupabase: false,
          configErrorCode: 'MISSING_CONFIG_COLUMN',
          configErrorMessage:
            'A coluna "opening_3d_config" ainda não foi criada na tabela "salon_settings" do Supabase. Execute a migração SQL abaixo para salvar a seleção de modelos e a programação.',
        };
      }

      if (isRlsOrPermissionError(saveError)) {
        return {
          ...prevState,
          configPersistedInSupabase: false,
          configErrorCode: 'RLS_DENIED',
          configErrorMessage:
            'Permissão negada pelo RLS ao salvar "opening_3d_config" em "salon_settings".',
        };
      }

      return {
        ...prevState,
        configPersistedInSupabase: false,
        configErrorCode: 'CONNECTION_ERROR',
        configErrorMessage: `Falha ao salvar configuração da galeria 3D no Supabase: ${saveError.message}`,
      };
    }

    if (!savedRow) {
      return {
        ...prevState,
        configPersistedInSupabase: false,
        configErrorCode: 'CONNECTION_ERROR',
        configErrorMessage:
          'O Supabase não confirmou a gravação da configuração de modelos.',
      };
    }

    return {
      ...prevState,
      enabled: Boolean(savedRow.opening_3d_enabled),
      recordId: savedRow.id,
      updatedAt: savedRow.updated_at ?? nowIso,
      schemaReady: true,
      persistedInSupabase: true,
      config: normalizeOpening3dConfig(savedRow.opening_3d_config),
      configSchemaReady: true,
      configPersistedInSupabase: true,
      configErrorCode: undefined,
      configErrorMessage: undefined,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      ...prevState,
      configPersistedInSupabase: false,
      configErrorCode: 'CONNECTION_ERROR',
      configErrorMessage: `Falha de conexão ao salvar configuração da galeria 3D: ${msg}`,
    };
  }
}
