import {
  AdminRole,
  AdminRoute,
  AreaRole,
  AuthSession,
  ClientRoute,
  ProfessionalRoute,
  PublicRoute,
  RouteState,
  UserRole,
} from '../types/salon';

export function isAdminRole(role?: UserRole | string | null): role is AdminRole {
  return role === 'admin' || role === 'master_admin';
}

export function isMasterAdminRole(
  role?: UserRole | string | null
): role is 'master_admin' {
  return role === 'master_admin';
}

export function isRealSupabaseSession(session: AuthSession): boolean {
  return (
    session.authMode === 'supabase' &&
    session.isDemoAuth === false &&
    Boolean(session.userId)
  );
}

// Demo identity sessions are permanently disabled for protected portals
export const isDemoProtectedPortalAllowed = false;

export const PUBLIC_ROUTES: PublicRoute[] = [
  'inicio',
  'galeria',
  'vitrine',
  'bella-ia',
  'redes-sociais',
  'informacoes',
  'instalar-pwa',
  'entrar-cliente',
  'entrar-profissional',
  'entrar-admin',
  'redefinir-senha',
];

export const CLIENT_ROUTES: ClientRoute[] = [
  'perfil',
  'agendamentos',
  'historico',
  'servicos',
  'atendimento',
];

export const PROFESSIONAL_ROUTES: ProfessionalRoute[] = [
  'perfil',
  'agenda',
  'atendimentos',
  'chat',
  'disponibilidade',
  'historico',
  'comissoes',
];

export const ADMIN_ROUTES: AdminRoute[] = [
  'dashboard',
  'clientes',
  'profissionais',
  'galeria',
  'vitrine',
  'bella-ia',
  'agenda',
  'servicos',
  'estoque',
  'financeiro',
  'redes-sociais',
  'relatorios',
  'configuracoes',
  'experiencia-3d',
  'pagamentos',
  'meu-perfil',
  'aparencia-adm',
];

const AREA_PREFIX_TO_ROLE: Record<string, AreaRole> = {
  publico: 'public',
  cliente: 'client',
  profissional: 'professional',
  admin: 'admin',
};

const ROLE_TO_AREA_PREFIX: Record<AreaRole, string> = {
  public: 'publico',
  client: 'cliente',
  professional: 'profissional',
  admin: 'admin',
};

export function getDefaultRouteForRole(role: UserRole): string {
  switch (role) {
    case 'client':
      return 'perfil';
    case 'professional':
      return 'perfil';
    case 'admin':
    case 'master_admin':
      return 'dashboard';
    default:
      return 'inicio';
  }
}

export function getAreaForRole(role: UserRole): AreaRole {
  switch (role) {
    case 'client':
      return 'client';
    case 'professional':
      return 'professional';
    case 'admin':
    case 'master_admin':
      return 'admin';
    default:
      return 'public';
  }
}

export function isValidRouteForArea(area: AreaRole, route: string): boolean {
  switch (area) {
    case 'public':
      return (PUBLIC_ROUTES as string[]).includes(route);
    case 'client':
      return (CLIENT_ROUTES as string[]).includes(route);
    case 'professional':
      return (PROFESSIONAL_ROUTES as string[]).includes(route);
    case 'admin':
      return (ADMIN_ROUTES as string[]).includes(route);
  }
}

export function buildHashFromRoute(state: RouteState): string {
  const prefix = ROLE_TO_AREA_PREFIX[state.area];
  return `#/${prefix}/${state.route}`;
}

export function parseRouteFromHash(hash: string): RouteState {
  const clean = hash.replace(/^#\/?/, '').trim();
  if (!clean) {
    return { area: 'public', route: 'inicio' };
  }

  const [rawPrefix, rawRoute] = clean.split('/');
  const area = AREA_PREFIX_TO_ROLE[rawPrefix?.toLowerCase() ?? ''];

  if (!area) {
    return { area: 'public', route: 'inicio' };
  }

  const fallbackRoute = getDefaultRouteForRole(area);
  const route =
    rawRoute && isValidRouteForArea(area, rawRoute) ? rawRoute : fallbackRoute;
  return { area, route };
}

export interface RouteGuardResult {
  allowed: boolean;
  resolved: RouteState;
  denialReason?: string;
}

export function guardRouteAccess(
  target: RouteState,
  session: AuthSession
): RouteGuardResult {
  // Public routes are always open
  if (target.area === 'public') {
    const validRoute = isValidRouteForArea('public', target.route)
      ? target.route
      : 'inicio';
    return {
      allowed: true,
      resolved: { area: 'public', route: validRoute },
    };
  }

  const hasValidSupabase = isRealSupabaseSession(session);

  // Protected areas strictly require an active Supabase Auth session with matching database role
  if (target.area === 'client') {
    if (hasValidSupabase && session.role === 'client') {
      return {
        allowed: true,
        resolved: {
          area: 'client',
          route: isValidRouteForArea('client', target.route)
            ? target.route
            : 'perfil',
        },
      };
    }
    return {
      allowed: false,
      resolved: { area: 'public', route: 'entrar-cliente' },
      denialReason: hasValidSupabase
        ? `Acesso bloqueado ao Portal do Cliente. Sua conta atual (${session.role}) não pertence ao perfil de cliente.`
        : 'Acesso restrito ao Portal do Cliente. Autentique-se com uma conta de cliente válida via Supabase Auth.',
    };
  }

  if (target.area === 'professional') {
    if (hasValidSupabase && session.role === 'professional') {
      return {
        allowed: true,
        resolved: {
          area: 'professional',
          route: isValidRouteForArea('professional', target.route)
            ? target.route
            : 'perfil',
        },
      };
    }
    return {
      allowed: false,
      resolved: { area: 'public', route: 'entrar-profissional' },
      denialReason: hasValidSupabase
        ? `Acesso bloqueado ao Painel do Profissional. Sua conta atual (${session.role}) não pertence ao perfil profissional.`
        : 'Acesso restrito ao Painel do Profissional. Autentique-se com uma conta profissional válida via Supabase Auth.',
    };
  }

  if (target.area === 'admin') {
    if (hasValidSupabase && isAdminRole(session.role)) {
      return {
        allowed: true,
        resolved: {
          area: 'admin',
          route: isValidRouteForArea('admin', target.route)
            ? target.route
            : 'dashboard',
        },
      };
    }
    return {
      allowed: false,
      resolved: { area: 'public', route: 'entrar-admin' },
      denialReason: hasValidSupabase
        ? `Acesso bloqueado ao Painel Administrativo. Sua conta atual (${session.role}) não possui privilégio administrativo.`
        : 'Acesso bloqueado ao Painel Administrativo. Autentique-se com uma conta administrativa válida no Supabase Auth.',
    };
  }

  return {
    allowed: false,
    resolved: { area: 'public', route: 'inicio' },
    denialReason: 'Rota não autorizada.',
  };
}
