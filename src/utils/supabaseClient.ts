import { createClient, SupabaseClient } from '@supabase/supabase-js';

interface ResolvedConfig {
  supabaseUrl: string;
  supabaseAnonKey: string;
}

const resolveSupabaseConfig = (): ResolvedConfig => {
  let rawUrl = '';
  let rawKey = '';

  if (typeof window !== 'undefined') {
    rawUrl = (window as any).__SUPABASE_URL__ || '';
    rawKey = (window as any).__SUPABASE_ANON_KEY__ || '';
  }

  if (!rawUrl || !rawKey) {
    try {
      const meta = import.meta.env as Record<string, unknown>;
      if (!rawUrl) rawUrl = String(meta.VITE_SUPABASE_URL || meta.SUPABASE_URL || '');
      if (!rawKey) rawKey = String(meta.VITE_SUPABASE_ANON_KEY || meta.SUPABASE_ANON_KEY || '');
    } catch {
      // ignore
    }
  }

  let supabaseUrl = 'https://cysziwwcbtlqifedpbjz.supabase.co';
  let supabaseAnonKey = '';

  const candidates = [rawUrl, rawKey].filter(Boolean);

  for (const c of candidates) {
    const trimmed = String(c).trim();
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      supabaseUrl = trimmed;
    } else if (trimmed.startsWith('sb_') || trimmed.length > 20) {
      supabaseAnonKey = trimmed;
    }
  }

  if (!supabaseUrl.startsWith('http://') && !supabaseUrl.startsWith('https://')) {
    supabaseUrl = 'https://cysziwwcbtlqifedpbjz.supabase.co';
  }

  return { supabaseUrl, supabaseAnonKey };
};

const config = resolveSupabaseConfig();

export const supabasePublicConfig = {
  url: config.supabaseUrl,
  anonKey: config.supabaseAnonKey,
};

export const isSupabaseConfigured = Boolean(
  config.supabaseUrl.length > 0 && config.supabaseAnonKey.length > 0
);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(config.supabaseUrl, config.supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    })
  : null;

export const getSupabaseClient = (): SupabaseClient => {
  if (!supabase) {
    throw new Error(
      'Supabase client is not configured. Please verify that VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are present.'
    );
  }
  return supabase;
};
