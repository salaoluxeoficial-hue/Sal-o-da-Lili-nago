import { ServiceCatalogItem, VitrineItem } from '../types/salon';
import {
  ServiceResult,
  errResult,
  isValidUUID,
  mapSupabaseError,
  okResult,
  requireSupabase,
} from './supabaseHelpers';

function mapServiceRow(row: Record<string, unknown>): ServiceCatalogItem {
  return {
    id: String(row.id),
    name: String(row.name || 'Serviço'),
    category: (row.category as ServiceCatalogItem['category']) || 'Cabelo',
    description: String(row.description || ''),
    price: Number(row.price ?? 0),
    durationMinutes: Number(row.duration_minutes ?? 60),
    commissionRate: Number(row.commission_rate ?? 40),
    requiresDeposit: row.requires_deposit !== false,
    depositPercentage: Number(row.deposit_percentage ?? 50),
    active:
      row.active !== undefined && row.active !== null
        ? row.active !== false
        : row.is_active !== false,
    professionalIds: Array.isArray(row.professional_ids)
      ? row.professional_ids.map(String)
      : [],
    image: row.image_url ? String(row.image_url) : undefined,
    imageAdjustment: (row.image_adjustment as ServiceCatalogItem['imageAdjustment']) ?? {
      position: 'center',
      fit: 'cover',
    },
  };
}

function mapProductRow(row: Record<string, unknown>): VitrineItem {
  const rawBadge = row.badge_type ? String(row.badge_type) : undefined;
  const badgeType =
    rawBadge === 'Novidade' || rawBadge === 'Oferta' || rawBadge === 'Destaque'
      ? rawBadge
      : undefined;

  return {
    id: String(row.id),
    title: String(row.title || row.name || '').trim(),
    brand: row.brand ? String(row.brand) : 'Salão da Lili',
    category: (row.category as VitrineItem['category']) || 'Produtos Home Care',
    kind: (row.kind as VitrineItem['kind']) || 'Produto',
    price: Number(row.price ?? 0),
    durationOrVolume: String(row.duration_or_volume || ''),
    durationMinutes: row.duration_minutes ? Number(row.duration_minutes) : undefined,
    description: String(row.description || ''),
    image: String(row.image_url || ''),
    imageAdjustment: (row.image_adjustment as VitrineItem['imageAdjustment']) ?? {
      position: 'center',
      fit: 'cover',
    },
    highlight: row.highlight ? String(row.highlight) : undefined,
    badgeType,
    isFeatured: row.is_featured === true,
    sortOrder: typeof row.sort_order === 'number' ? row.sort_order : Number(row.sort_order ?? 0) || 0,
    professionalHint: row.professional_hint ? String(row.professional_hint) : undefined,
    active:
      row.active !== undefined && row.active !== null
        ? row.active !== false
        : row.is_active !== false,
  };
}

export async function fetchServicesCatalog(): Promise<ServiceResult<ServiceCatalogItem[]>> {
  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const { data, error } = await sb.client
      .from('services')
      .select('*')
      .order('name', { ascending: true })
      .limit(200);

    if (error) {
      const mapped = mapSupabaseError(error);
      return errResult(mapped.code, mapped.message);
    }

    return okResult((data ?? []).map((r) => mapServiceRow(r as Record<string, unknown>)));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao carregar serviços: ${msg}`);
  }
}

export async function upsertServiceRecord(
  service: Omit<ServiceCatalogItem, 'id'> & { id?: string }
): Promise<ServiceResult<ServiceCatalogItem>> {
  if (!service.name.trim()) {
    return errResult('INVALID_INPUT', 'Informe o nome do serviço.');
  }

  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const payload = {
      name: service.name.trim(),
      category: service.category,
      description: service.description.trim(),
      price: Math.max(0, Number(service.price) || 0),
      duration_minutes: Math.max(15, Number(service.durationMinutes) || 60),
      commission_rate: Math.min(95, Math.max(0, Number(service.commissionRate) || 40)),
      requires_deposit: Boolean(service.requiresDeposit),
      deposit_percentage: Math.min(100, Math.max(0, Number(service.depositPercentage) || 50)),
      active: service.active !== false,
      is_active: service.active !== false,
      professional_ids: service.professionalIds ?? [],
      image_url: service.image || null,
      image_adjustment: service.imageAdjustment ?? { position: 'center', fit: 'cover' },
      updated_at: new Date().toISOString(),
    };

    const query =
      service.id && isValidUUID(service.id)
        ? sb.client.from('services').update(payload).eq('id', service.id).select('*').single()
        : sb.client.from('services').insert(payload).select('*').single();

    const { data, error } = await query;
    if (error) {
      const mapped = mapSupabaseError(error);
      return errResult(mapped.code, mapped.message);
    }

    return okResult(
      mapServiceRow(data as Record<string, unknown>),
      'Serviço salvo no catálogo.'
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao salvar serviço: ${msg}`);
  }
}

export async function deleteServiceRecord(serviceId: string): Promise<ServiceResult<void>> {
  if (!isValidUUID(serviceId)) {
    return errResult('INVALID_INPUT', 'ID de serviço inválido.');
  }

  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const { error } = await sb.client.from('services').delete().eq('id', serviceId);
    if (error) {
      const mapped = mapSupabaseError(error);
      return errResult(mapped.code, mapped.message);
    }
    return okResult(undefined, 'Serviço removido do catálogo.');
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao remover serviço: ${msg}`);
  }
}

export async function fetchVitrineProducts(): Promise<ServiceResult<VitrineItem[]>> {
  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const { data, error } = await sb.client
      .from('products')
      .select('*')
      .limit(200);

    if (error) {
      const mapped = mapSupabaseError(error);
      return errResult(mapped.code, mapped.message);
    }

    const mappedItems = (data ?? [])
      .map((r) => mapProductRow(r as Record<string, unknown>))
      .filter((item) => Boolean(item.id) && item.title.length > 0)
      .sort((a, b) => {
        const orderDiff = (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
        if (orderDiff !== 0) return orderDiff;
        return a.title.localeCompare(b.title, 'pt-BR');
      });

    return okResult(mappedItems);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao carregar vitrine: ${msg}`);
  }
}

export async function upsertVitrineProduct(
  item: Omit<VitrineItem, 'id'> & { id?: string }
): Promise<ServiceResult<VitrineItem>> {
  if (!item.title.trim()) {
    return errResult('INVALID_INPUT', 'Informe o título do item da vitrine.');
  }

  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const basePayload = {
      name: item.title.trim(),
      title: item.title.trim(),
      brand: item.brand?.trim() || 'Salão da Lili',
      category: item.category,
      kind: item.kind,
      price: Math.max(0, Number(item.price) || 0),
      duration_or_volume: item.durationOrVolume || '',
      duration_minutes: item.durationMinutes ?? 60,
      description: item.description || '',
      image_url: item.image || '',
      image_adjustment: item.imageAdjustment ?? { position: 'center', fit: 'cover' },
      highlight: item.highlight || null,
      professional_hint: item.professionalHint || null,
      active: item.active !== false,
      is_active: item.active !== false,
      updated_at: new Date().toISOString(),
    };

    const extendedPayload = {
      ...basePayload,
      sort_order: typeof item.sortOrder === 'number' ? item.sortOrder : 0,
      is_featured: Boolean(item.isFeatured),
      badge_type: item.badgeType || null,
    };

    const runMutation = (payload: Record<string, unknown>) =>
      item.id && isValidUUID(item.id)
        ? sb.client.from('products').update(payload).eq('id', item.id).select('*').single()
        : sb.client.from('products').insert(payload).select('*').single();

    let { data, error } = await runMutation(extendedPayload);

    // Fallback gracefully if existing DB schema has not run the additive columns migration yet
    if (error && (error.code === '42703' || error.message?.includes('column'))) {
      const retry = await runMutation(basePayload);
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      const mapped = mapSupabaseError(error);
      return errResult(mapped.code, mapped.message);
    }

    return okResult(
      mapProductRow(data as Record<string, unknown>),
      'Item da vitrine salvo com sucesso.'
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao salvar item da vitrine: ${msg}`);
  }
}

export async function deleteVitrineProduct(productId: string): Promise<ServiceResult<void>> {
  if (!isValidUUID(productId)) {
    return errResult('INVALID_INPUT', 'Identificador de item inválido.');
  }

  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const { error } = await sb.client.from('products').delete().eq('id', productId);
    if (error) {
      const mapped = mapSupabaseError(error);
      return errResult(mapped.code, mapped.message);
    }
    return okResult(undefined, 'Item removido da vitrine.');
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao remover item da vitrine: ${msg}`);
  }
}
