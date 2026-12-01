import {
  AdminVisualSettings,
  GalleryCategory,
  GalleryMediaItem,
  GalleryMediaType,
  SocialNetworkConfig,
  SystemSettings,
  WhatsAppSettings,
} from '../types/salon';
import {
  ServiceResult,
  errResult,
  formatISODateToBR,
  isValidUUID,
  mapSupabaseError,
  okResult,
  requireSupabase,
} from './supabaseHelpers';

export async function fetchGalleryItems(): Promise<ServiceResult<GalleryMediaItem[]>> {
  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const { data, error } = await sb.client
      .from('gallery_items')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200);

    if (error) {
      const mapped = mapSupabaseError(error);
      return errResult(mapped.code, mapped.message);
    }

    return okResult(
      (data ?? []).map((row) => ({
        id: String(row.id),
        title: String(row.title || ''),
        description: String(row.description || ''),
        category: (row.category as GalleryCategory) || 'Cabelo & Cor',
        mediaType: (row.media_type as GalleryMediaType) || 'image',
        src: String(row.src || ''),
        imageAdjustment: (row.image_adjustment as GalleryMediaItem['imageAdjustment']) ?? {
          position: 'center',
          fit: 'cover',
        },
        published: Boolean(row.published),
        createdAt: formatISODateToBR(String(row.created_at || '').slice(0, 10)),
        updatedAt: formatISODateToBR(String(row.updated_at || '').slice(0, 10)),
        storageTarget: 'supabase-storage',
      }))
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao carregar galeria: ${msg}`);
  }
}

export async function upsertGalleryItemRecord(
  item: Omit<GalleryMediaItem, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
): Promise<ServiceResult<GalleryMediaItem>> {
  if (!item.title.trim() || !item.src.trim()) {
    return errResult('INVALID_INPUT', 'Informe título e arquivo de mídia válido.');
  }

  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const payload = {
      title: item.title.trim(),
      description: item.description.trim(),
      category: item.category,
      media_type: item.mediaType,
      src: item.src,
      image_adjustment: item.imageAdjustment ?? { position: 'center', fit: 'cover' },
      published: Boolean(item.published),
      updated_at: new Date().toISOString(),
    };

    const query =
      item.id && isValidUUID(item.id)
        ? sb.client.from('gallery_items').update(payload).eq('id', item.id).select('*').single()
        : sb.client.from('gallery_items').insert(payload).select('*').single();

    const { data, error } = await query;
    if (error) {
      const mapped = mapSupabaseError(error);
      return errResult(mapped.code, mapped.message);
    }

    return okResult({
      id: String(data.id),
      title: String(data.title),
      description: String(data.description || ''),
      category: data.category as GalleryCategory,
      mediaType: data.media_type as GalleryMediaType,
      src: String(data.src),
      imageAdjustment: data.image_adjustment as GalleryMediaItem['imageAdjustment'],
      published: Boolean(data.published),
      createdAt: formatISODateToBR(String(data.created_at || '').slice(0, 10)),
      updatedAt: formatISODateToBR(String(data.updated_at || '').slice(0, 10)),
      storageTarget: 'supabase-storage',
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao salvar mídia na galeria: ${msg}`);
  }
}

export async function deleteGalleryItemRecord(id: string): Promise<ServiceResult<void>> {
  if (!isValidUUID(id)) {
    return errResult('INVALID_INPUT', 'Identificador de mídia inválido.');
  }

  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const { error } = await sb.client.from('gallery_items').delete().eq('id', id);
    if (error) {
      const mapped = mapSupabaseError(error);
      return errResult(mapped.code, mapped.message);
    }
    return okResult(undefined);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao excluir mídia: ${msg}`);
  }
}

export async function fetchPublicContentSettings(): Promise<
  ServiceResult<{
    visualSettings?: Partial<AdminVisualSettings>;
    whatsappSettings?: WhatsAppSettings;
  }>
> {
  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const { data, error } = await sb.client
      .from('public_content_settings')
      .select('visual_settings, whatsapp_settings')
      .eq('id', 'default')
      .maybeSingle();

    if (error) {
      const mapped = mapSupabaseError(error);
      return errResult(mapped.code, mapped.message);
    }

    return okResult({
      visualSettings: (data?.visual_settings as Partial<AdminVisualSettings>) ?? undefined,
      whatsappSettings: (data?.whatsapp_settings as WhatsAppSettings) ?? undefined,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao carregar aparência e conteúdo: ${msg}`);
  }
}

export async function savePublicContentBundle(params: {
  visualSettings?: AdminVisualSettings;
  whatsappSettings?: WhatsAppSettings;
}): Promise<ServiceResult<void>> {
  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const { data: existing } = await sb.client
      .from('public_content_settings')
      .select('visual_settings, whatsapp_settings')
      .eq('id', 'default')
      .maybeSingle();

    const { error } = await sb.client.from('public_content_settings').upsert({
      id: 'default',
      visual_settings: params.visualSettings ?? existing?.visual_settings ?? {},
      whatsapp_settings: params.whatsappSettings ?? existing?.whatsapp_settings ?? {},
      updated_at: new Date().toISOString(),
    });

    if (error) {
      const mapped = mapSupabaseError(error);
      return errResult(mapped.code, mapped.message);
    }

    return okResult(undefined, 'Conteúdo salvo no Supabase.');
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao salvar conteúdo público: ${msg}`);
  }
}

const KNOWN_SOCIAL_PLATFORMS = new Set([
  'youtube',
  'tiktok',
  'facebook',
  'instagram',
  'x',
  'whatsapp',
  'outro',
]);

function inferSocialPlatform(id: unknown, platform: unknown): SocialNetworkConfig['platform'] {
  const rawPlatform = typeof platform === 'string' ? platform.toLowerCase() : '';
  if (KNOWN_SOCIAL_PLATFORMS.has(rawPlatform)) {
    return rawPlatform as SocialNetworkConfig['platform'];
  }
  const rawId = typeof id === 'string' ? id.toLowerCase() : '';
  if (KNOWN_SOCIAL_PLATFORMS.has(rawId)) {
    return rawId as SocialNetworkConfig['platform'];
  }
  return 'outro';
}

export async function fetchSocialLinks(): Promise<ServiceResult<SocialNetworkConfig[]>> {
  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const { data, error } = await sb.client
      .from('social_links')
      .select('*')
      .order('sort_order', { ascending: true })
      .limit(50);

    if (error) {
      const mapped = mapSupabaseError(error);
      return errResult(mapped.code, mapped.message);
    }

    return okResult(
      (data ?? []).map((row, idx) => ({
        id: String(row.id),
        platform: inferSocialPlatform(row.id, row.platform),
        label: String(row.label),
        handleOrSubtitle: String(row.handle_or_subtitle || ''),
        url: String(row.url || ''),
        enabled: row.enabled !== undefined && row.enabled !== null ? Boolean(row.enabled) : true,
        sortOrder: typeof row.sort_order === 'number' ? row.sort_order : idx,
      }))
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao carregar redes sociais: ${msg}`);
  }
}

export async function saveSocialLinks(
  links: SocialNetworkConfig[]
): Promise<ServiceResult<SocialNetworkConfig[]>> {
  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const baseRows = links.map((item, idx) => ({
      id: item.id,
      label: item.label,
      handle_or_subtitle: item.handleOrSubtitle,
      url: item.url,
      enabled: item.enabled,
      sort_order: typeof item.sortOrder === 'number' ? item.sortOrder : idx,
      updated_at: new Date().toISOString(),
    }));

    const extendedRows = baseRows.map((row, idx) => ({
      ...row,
      platform: links[idx].platform ?? inferSocialPlatform(links[idx].id, undefined),
    }));

    let { error } = await sb.client.from('social_links').upsert(extendedRows);
    if (error && (error.code === '42703' || error.message?.includes('column'))) {
      const retry = await sb.client.from('social_links').upsert(baseRows);
      error = retry.error;
    }

    if (error) {
      const mapped = mapSupabaseError(error);
      return errResult(mapped.code, mapped.message);
    }

    return okResult(links, 'Redes sociais sincronizadas.');
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao salvar redes sociais: ${msg}`);
  }
}

export async function deleteSocialLinkRecord(id: string): Promise<ServiceResult<void>> {
  if (!id.trim()) {
    return errResult('INVALID_INPUT', 'Identificador de rede social inválido.');
  }

  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const { error } = await sb.client.from('social_links').delete().eq('id', id);
    if (error) {
      const mapped = mapSupabaseError(error);
      return errResult(mapped.code, mapped.message);
    }
    return okResult(undefined, 'Rede social removida.');
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao remover rede social: ${msg}`);
  }
}

const SALON_SETTINGS_FULL_SELECT =
  'id, salon_name, address, opening_hours_weekdays, opening_hours_saturday, opening_hours_sunday, cancellation_policy, default_deposit_percentage, session_timeout_minutes, opening_3d_enabled, opening_3d_config, created_at, updated_at';

const SALON_SETTINGS_BASE_SELECT =
  'id, salon_name, opening_3d_enabled, opening_3d_config, created_at, updated_at';

function isSalonSettingsColumnOrPermError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  const code = String(err.code ?? '').toUpperCase();
  const msg = String(err.message ?? '').toLowerCase();
  return (
    code === '42703' ||
    code === 'PGRST204' ||
    code === '42501' ||
    msg.includes('permission denied') ||
    msg.includes('schema cache') ||
    msg.includes('does not exist') ||
    msg.includes('column')
  );
}

async function resolveSalonSettingsRow(sbClient: any) {
  const firstTry = await sbClient
    .from('salon_settings')
    .select(SALON_SETTINGS_FULL_SELECT)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();

  if (firstTry.error && isSalonSettingsColumnOrPermError(firstTry.error)) {
    const baseTry = await sbClient
      .from('salon_settings')
      .select(SALON_SETTINGS_BASE_SELECT)
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle();

    if (baseTry.error && isSalonSettingsColumnOrPermError(baseTry.error)) {
      return sbClient.from('salon_settings').select(SALON_SETTINGS_BASE_SELECT).limit(1).maybeSingle();
    }
    return baseTry;
  }
  return firstTry;
}

export async function fetchSystemSettings(): Promise<ServiceResult<SystemSettings>> {
  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const { data, error } = await resolveSalonSettingsRow(sb.client);

    if (error) {
      const mapped = mapSupabaseError(error);
      return errResult(mapped.code, mapped.message);
    }

    return okResult({
      salonName: String(data?.salon_name || 'Salão da Lili'),
      address: String(data?.address || ''),
      openingHoursWeekdays: String(data?.opening_hours_weekdays || '09:00 – 20:00'),
      openingHoursSaturday: String(data?.opening_hours_saturday || '09:00 – 18:00'),
      openingHoursSunday: String(data?.opening_hours_sunday || 'Fechado'),
      cancellationPolicy: String(
        data?.cancellation_policy ||
          'Cancelamentos e remarcações podem ser solicitados com antecedência pelo Portal do Cliente.'
      ),
      defaultDepositPercentage: Number(data?.default_deposit_percentage ?? 50),
      sessionTimeoutMinutes: Number(data?.session_timeout_minutes ?? 120),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao carregar configurações: ${msg}`);
  }
}

export async function saveSystemSettings(
  settings: SystemSettings
): Promise<ServiceResult<SystemSettings>> {
  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const existingRes = await resolveSalonSettingsRow(sb.client);
    if (existingRes.error) {
      const mapped = mapSupabaseError(existingRes.error);
      return errResult(mapped.code, mapped.message);
    }

    const payload = {
      salon_name: settings.salonName.trim() || 'Salão da Lili',
      address: settings.address.trim(),
      opening_hours_weekdays: settings.openingHoursWeekdays.trim(),
      opening_hours_saturday: settings.openingHoursSaturday.trim(),
      opening_hours_sunday: settings.openingHoursSunday.trim(),
      cancellation_policy: settings.cancellationPolicy.trim(),
      default_deposit_percentage: Math.min(100, Math.max(0, Number(settings.defaultDepositPercentage) || 50)),
      session_timeout_minutes: Math.min(480, Math.max(5, Number(settings.sessionTimeoutMinutes) || 120)),
      updated_at: new Date().toISOString(),
    };

    const existingId = existingRes.data?.id;
    const writeRes = existingId
      ? await sb.client.from('salon_settings').update(payload).eq('id', existingId)
      : await sb.client.from('salon_settings').insert({ id: 'default', ...payload });

    if (writeRes.error) {
      const mapped = mapSupabaseError(writeRes.error);
      return errResult(mapped.code, mapped.message);
    }

    return okResult(settings, 'Configurações do salão salvas com sucesso.');
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao salvar configurações do salão: ${msg}`);
  }
}
