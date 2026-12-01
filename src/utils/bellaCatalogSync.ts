import { VitrineItem } from '../types/salon';
import { isSupabaseConfigured, supabase } from './supabaseClient';

interface SupabaseCatalogRow {
  id?: string | number;
  title?: string | null;
  name?: string | null;
  brand?: string | null;
  category?: string | null;
  kind?: string | null;
  price?: number | string | null;
  duration_or_volume?: string | null;
  description?: string | null;
  image?: string | null;
  image_url?: string | null;
  storage_path?: string | null;
}

function resolveCatalogImageUrl(
  rawUrl?: string | null,
  storagePath?: string | null
): string | null {
  const direct = typeof rawUrl === 'string' ? rawUrl.trim() : '';
  if (direct) return direct;

  if (storagePath && supabase) {
    const cleanPath = storagePath.trim().replace(/^\/+/, '');
    if (!cleanPath) return null;
    const slashIdx = cleanPath.indexOf('/');
    const bucket = slashIdx > 0 ? cleanPath.slice(0, slashIdx) : 'products';
    const objectPath = slashIdx > 0 ? cleanPath.slice(slashIdx + 1) : cleanPath;
    if (objectPath) {
      const { data } = supabase.storage.from(bucket).getPublicUrl(objectPath);
      if (data?.publicUrl) return data.publicUrl;
    }
  }
  return null;
}

/**
 * Safely merges real image URLs or catalog entries from Supabase when readable,
 * falling back cleanly to existing vitrineItems without inventing products or URLs.
 */
export async function fetchSafeSupabaseCatalogImages(
  existingItems: VitrineItem[]
): Promise<VitrineItem[]> {
  if (!isSupabaseConfigured || !supabase) {
    return existingItems;
  }

  try {
    const { data, error } = await supabase
      .from('products')
      .select('id, name, title, brand, category, price, description, image_url, image, storage_path')
      .limit(30);

    if (error || !Array.isArray(data) || data.length === 0) {
      return existingItems;
    }

    const rows = data as SupabaseCatalogRow[];
    const merged = existingItems.map((item) => {
      const match = rows.find((row) => {
        const rowTitle = (row.title ?? row.name ?? '').trim().toLowerCase();
        return rowTitle && rowTitle === item.title.trim().toLowerCase();
      });
      if (!match) return item;
      const realImage = resolveCatalogImageUrl(
        match.image_url ?? match.image,
        match.storage_path
      );
      return realImage ? { ...item, image: realImage } : item;
    });

    return merged;
  } catch {
    return existingItems;
  }
}
