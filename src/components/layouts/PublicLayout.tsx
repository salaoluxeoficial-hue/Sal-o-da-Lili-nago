import React, { useEffect, useRef, useState } from 'react';
import {
  Home,
  Images,
  Users,
  Scissors,
  Share2,
  Info,
  Download,
  ShieldCheck,
  ShoppingBag,
  Menu,
  X,
  Sparkles,
} from 'lucide-react';
import { AppNotification, AuthSession, PublicRoute } from '../../types/salon';
import { SALON_HERO_IMAGE } from '../../data/mockSalonData';
import { AvatarWithFallback } from '../AvatarWithFallback';
import { NotificationBell } from '../notifications/NotificationBell';
import { isAdminRole, isRealSupabaseSession } from '../../utils/routeGuard';

interface PublicLayoutProps {
  activeRoute: PublicRoute;
  session: AuthSession;
  bagCount?: number;
  notifications?: AppNotification[];
  onMarkNotificationRead?: (id: string) => void;
  onNavigatePublic: (route: PublicRoute) => void;
  onOpenRoleShortcut: (role: 'client' | 'professional' | 'admin') => void;
  children: React.ReactNode;
}

export const PublicLayout: React.FC<PublicLayoutProps> = ({
  activeRoute,
  session,
  bagCount = 0,
  notifications = [],
  onMarkNotificationRead,
  onNavigatePublic,
  onOpenRoleShortcut,
  children,
}) => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const sidebarRef = useRef<HTMLElement | null>(null);
  const menuButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    setSidebarOpen(false);
  }, [activeRoute]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSidebarOpen(false);
      }
    };

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (
        sidebarOpen &&
        sidebarRef.current &&
        !sidebarRef.current.contains(target) &&
        !(menuButtonRef.current && menuButtonRef.current.contains(target))
      ) {
        setSidebarOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [sidebarOpen]);

  const navigateAndClose = (route: PublicRoute) => {
    setSidebarOpen(false);
    onNavigatePublic(route);
  };

  return (
    <div className="flex h-dvh bg-black text-zinc-100 font-sans antialiased overflow-hidden selection:bg-[#e5c484] selection:text-black">
      {sidebarOpen && (
        <div
          aria-hidden="true"
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-40 bg-black/70 backdrop-blur-xs transition-opacity"
        />
      )}

      {/* PUBLIC SIDEBAR IN EXACT REQUIRED 9-ITEM ORDER */}
      <aside
        ref={sidebarRef}
        data-nav-chrome="true"
        aria-label="Menu público do Salão da Lili"
        className={`fixed inset-y-0 left-0 z-50 w-72 bg-zinc-950 border-r border-zinc-900 flex flex-col transition-transform duration-200 ease-out shadow-2xl ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full pointer-events-none'
        }`}
      >
        {/* 1. Foto de perfil e identidade do salão */}
        <div className="p-5 border-b border-zinc-900 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <AvatarWithFallback
              src={SALON_HERO_IMAGE}
              alt="Identidade visual do Salão da Lili"
              sizeClass="w-11 h-11"
            />
            <div className="min-w-0">
              <h1 className="font-serif text-base tracking-wider text-[#e5c484] uppercase font-bold truncate">
                Salão da Lili
              </h1>
              <p className="text-[10px] tracking-widest text-[#b8a394] uppercase truncate">
                Beleza & Bem-Estar
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="text-zinc-400 hover:text-white p-1.5 rounded-lg hover:bg-zinc-900 cursor-pointer shrink-0"
            aria-label="Fechar menu lateral"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 px-4 py-5 space-y-1.5 overflow-y-auto">
          {/* 2. Início */}
          <button
            type="button"
            onClick={() => navigateAndClose('inicio')}
            className={`w-full flex items-center gap-3.5 px-4 py-2.5 rounded-xl text-sm font-medium border transition-all active:scale-[0.99] cursor-pointer ${
              activeRoute === 'inicio'
                ? 'bg-gradient-to-r from-[#e5c484]/20 via-[#e5c484]/10 to-zinc-950 text-[#e5c484] border-[#e5c484]/45 shadow-sm'
                : 'bg-zinc-950/60 border-zinc-900/90 text-zinc-300 hover:text-[#e5c484] hover:border-[#e5c484]/25 hover:bg-zinc-900/80'
            }`}
          >
            <Home className={`w-4 h-4 shrink-0 ${activeRoute === 'inicio' ? 'text-[#e5c484]' : 'text-zinc-400'}`} />
            <span className="truncate">Início</span>
          </button>

          {/* 3. Galeria de fotos e vídeos */}
          <button
            type="button"
            onClick={() => navigateAndClose('galeria')}
            className={`w-full flex items-center gap-3.5 px-4 py-2.5 rounded-xl text-sm font-medium border transition-all active:scale-[0.99] cursor-pointer ${
              activeRoute === 'galeria'
                ? 'bg-gradient-to-r from-[#e5c484]/20 via-[#e5c484]/10 to-zinc-950 text-[#e5c484] border-[#e5c484]/45 shadow-sm'
                : 'bg-zinc-950/60 border-zinc-900/90 text-zinc-300 hover:text-[#e5c484] hover:border-[#e5c484]/25 hover:bg-zinc-900/80'
            }`}
          >
            <Images className={`w-4 h-4 shrink-0 ${activeRoute === 'galeria' ? 'text-[#e5c484]' : 'text-zinc-400'}`} />
            <span className="truncate">Galeria de fotos e vídeos</span>
          </button>

          {/* 4. Cliente */}
          <button
            type="button"
            onClick={() => {
              setSidebarOpen(false);
              if (isRealSupabaseSession(session) && session.role === 'client') {
                onOpenRoleShortcut('client');
              } else {
                onNavigatePublic('entrar-cliente');
              }
            }}
            className={`w-full flex items-center gap-3.5 px-4 py-2.5 rounded-xl text-sm font-medium border transition-all active:scale-[0.99] cursor-pointer ${
              activeRoute === 'entrar-cliente'
                ? 'bg-gradient-to-r from-[#e5c484]/20 via-[#e5c484]/10 to-zinc-950 text-[#e5c484] border-[#e5c484]/45 shadow-sm'
                : 'bg-zinc-950/60 border-zinc-900/90 text-zinc-300 hover:text-[#e5c484] hover:border-[#e5c484]/25 hover:bg-zinc-900/80'
            }`}
          >
            <Users className={`w-4 h-4 shrink-0 ${activeRoute === 'entrar-cliente' ? 'text-[#e5c484]' : 'text-zinc-400'}`} />
            <span className="truncate">Cliente</span>
          </button>

          {/* 5. Profissional */}
          <button
            type="button"
            onClick={() => {
              setSidebarOpen(false);
              if (isRealSupabaseSession(session) && session.role === 'professional') {
                onOpenRoleShortcut('professional');
              } else {
                onNavigatePublic('entrar-profissional');
              }
            }}
            className={`w-full flex items-center gap-3.5 px-4 py-2.5 rounded-xl text-sm font-medium border transition-all active:scale-[0.99] cursor-pointer ${
              activeRoute === 'entrar-profissional'
                ? 'bg-gradient-to-r from-[#e5c484]/20 via-[#e5c484]/10 to-zinc-950 text-[#e5c484] border-[#e5c484]/45 shadow-sm'
                : 'bg-zinc-950/60 border-zinc-900/90 text-zinc-300 hover:text-[#e5c484] hover:border-[#e5c484]/25 hover:bg-zinc-900/80'
            }`}
          >
            <Scissors className={`w-4 h-4 shrink-0 ${activeRoute === 'entrar-profissional' ? 'text-[#e5c484]' : 'text-zinc-400'}`} />
            <span className="truncate">Profissional</span>
          </button>

          {/* 6. Redes sociais */}
          <button
            type="button"
            onClick={() => navigateAndClose('redes-sociais')}
            className={`w-full flex items-center gap-3.5 px-4 py-2.5 rounded-xl text-sm font-medium border transition-all active:scale-[0.99] cursor-pointer ${
              activeRoute === 'redes-sociais'
                ? 'bg-gradient-to-r from-[#e5c484]/20 via-[#e5c484]/10 to-zinc-950 text-[#e5c484] border-[#e5c484]/45 shadow-sm'
                : 'bg-zinc-950/60 border-zinc-900/90 text-zinc-300 hover:text-[#e5c484] hover:border-[#e5c484]/25 hover:bg-zinc-900/80'
            }`}
          >
            <Share2 className={`w-4 h-4 shrink-0 ${activeRoute === 'redes-sociais' ? 'text-[#e5c484]' : 'text-zinc-400'}`} />
            <span className="truncate">Redes sociais</span>
          </button>

          {/* 7. Informações */}
          <button
            type="button"
            onClick={() => navigateAndClose('informacoes')}
            className={`w-full flex items-center gap-3.5 px-4 py-2.5 rounded-xl text-sm font-medium border transition-all active:scale-[0.99] cursor-pointer ${
              activeRoute === 'informacoes'
                ? 'bg-gradient-to-r from-[#e5c484]/20 via-[#e5c484]/10 to-zinc-950 text-[#e5c484] border-[#e5c484]/45 shadow-sm'
                : 'bg-zinc-950/60 border-zinc-900/90 text-zinc-300 hover:text-[#e5c484] hover:border-[#e5c484]/25 hover:bg-zinc-900/80'
            }`}
          >
            <Info className={`w-4 h-4 shrink-0 ${activeRoute === 'informacoes' ? 'text-[#e5c484]' : 'text-zinc-400'}`} />
            <span className="truncate">Informações</span>
          </button>

          {/* 8. Instalar aplicativo (PWA) */}
          <button
            type="button"
            onClick={() => navigateAndClose('instalar-pwa')}
            className={`w-full flex items-center gap-3.5 px-4 py-2.5 rounded-xl text-sm font-medium border transition-all active:scale-[0.99] cursor-pointer ${
              activeRoute === 'instalar-pwa'
                ? 'bg-gradient-to-r from-[#e5c484]/20 via-[#e5c484]/10 to-zinc-950 text-[#e5c484] border-[#e5c484]/45 shadow-sm'
                : 'bg-zinc-950/60 border-zinc-900/90 text-zinc-300 hover:text-[#e5c484] hover:border-[#e5c484]/25 hover:bg-zinc-900/80'
            }`}
          >
            <Download className={`w-4 h-4 shrink-0 ${activeRoute === 'instalar-pwa' ? 'text-[#e5c484]' : 'text-zinc-400'}`} />
            <span className="truncate">Instalar aplicativo (PWA)</span>
          </button>

          {/* 9. Acesso ao painel administrativo */}
          <div className="pt-3 mt-3 border-t border-zinc-900">
            <button
              type="button"
              onClick={() => {
                setSidebarOpen(false);
                if (isRealSupabaseSession(session) && isAdminRole(session.role)) {
                  onOpenRoleShortcut('admin');
                } else {
                  onNavigatePublic('entrar-admin');
                }
              }}
              className={`w-full flex items-center gap-3.5 px-4 py-2.5 rounded-xl text-sm font-medium border transition-all active:scale-[0.99] cursor-pointer ${
                activeRoute === 'entrar-admin'
                  ? 'bg-gradient-to-r from-[#e5c484]/20 via-[#e5c484]/10 to-zinc-950 text-[#e5c484] border-[#e5c484]/45 shadow-sm'
                  : 'bg-zinc-950/60 border-zinc-900/90 text-zinc-300 hover:text-[#e5c484] hover:border-[#e5c484]/25 hover:bg-zinc-900/80'
              }`}
            >
              <ShieldCheck className={`w-4 h-4 shrink-0 ${activeRoute === 'entrar-admin' ? 'text-[#e5c484]' : 'text-zinc-400'}`} />
              <span className="truncate">Acesso ao painel administrativo</span>
            </button>
          </div>
        </nav>

        <div className="p-4 m-4 rounded-2xl bg-zinc-900/70 border border-zinc-800 text-[11px] text-[#b8a394]">
          <p className="text-zinc-200 font-semibold">Área Pública</p>
          <p className="mt-0.5">Ambiente aberto ao visitante · Dados privados isolados</p>
        </div>
      </aside>

      {/* MAIN PUBLIC CONTENT */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden bg-zinc-950">
        <header
          data-nav-chrome="true"
          className="h-14 sm:h-16 bg-zinc-950/90 backdrop-blur-md border-b border-zinc-900 px-3.5 sm:px-6 lg:px-8 flex items-center justify-between z-30 sticky top-0 shrink-0"
        >
          <div className="flex items-center gap-3 min-w-0">
            <button
              ref={menuButtonRef}
              type="button"
              onClick={() => {
                setSidebarOpen((prev) => !prev);
              }}
              aria-expanded={sidebarOpen}
              aria-label={sidebarOpen ? 'Fechar menu lateral' : 'Abrir menu lateral'}
              className="inline-flex items-center justify-center min-w-[42px] min-h-[42px] rounded-xl bg-zinc-900 border border-zinc-800 hover:border-[#e5c484]/50 text-zinc-200 hover:text-[#e5c484] transition-colors cursor-pointer shrink-0"
            >
              {sidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>

            <button
              type="button"
              onClick={() => navigateAndClose('inicio')}
              className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
            >
              <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#e5c484] to-[#b6914e] text-black flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4 fill-black" />
              </span>
              <span className="min-w-0">
                <span className="block font-serif text-base sm:text-lg tracking-wide text-white truncate">
                  Salão da Lili
                </span>
              </span>
            </button>
          </div>

          {/* Smart Bag & Notification Bell on Tela Inicial (inicio) */}
          {activeRoute === 'inicio' && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => navigateAndClose('vitrine')}
                aria-label="Sacola inteligente da vitrine"
                className="relative inline-flex items-center justify-center min-w-[42px] min-h-[42px] rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-[#e5c484] hover:border-[#e5c484]/40 transition-colors cursor-pointer"
              >
                <ShoppingBag className="w-4 h-4" />
                {bagCount > 0 && (
                  <span className="absolute -top-1 -right-1 px-1.5 py-0.5 rounded-full bg-[#e5c484] text-black text-[10px] font-bold tabular-nums">
                    {bagCount}
                  </span>
                )}
              </button>

              <NotificationBell
                notifications={notifications}
                onMarkAsRead={onMarkNotificationRead}
                onSelectNotification={(n) => {
                  if (n.relatedRoute === 'galeria' || n.relatedRoute === 'vitrine') {
                    navigateAndClose(n.relatedRoute);
                  }
                }}
                emptyText="Nenhum aviso público disponível no momento."
              />
            </div>
          )}
        </header>

        <main className="flex-1 overflow-y-auto overflow-x-hidden p-3.5 sm:p-6 lg:p-8 pb-[calc(5.25rem+env(safe-area-inset-bottom))] space-y-6">
          {children}
        </main>

        {/* PUBLIC BOTTOM NAV WITH SAFE AREA (Android / iOS) */}
        <nav
          data-nav-chrome="true"
          aria-label="Navegação inferior pública"
          className="fixed bottom-0 inset-x-0 z-30 bg-zinc-950/95 backdrop-blur-md border-t border-[#e5c484]/20 pb-safe"
        >
          <div className="max-w-lg mx-auto px-2 sm:px-4 py-1.5 grid grid-cols-4 items-center gap-1.5">
            <button
              type="button"
              onClick={() => navigateAndClose('inicio')}
              aria-current={activeRoute === 'inicio' ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-1 py-1.5 px-1 min-h-[50px] rounded-xl border transition-all active:scale-[0.97] cursor-pointer ${
                activeRoute === 'inicio'
                  ? 'bg-gradient-to-b from-[#e5c484]/20 to-[#e5c484]/5 border-[#e5c484]/55 text-[#e5c484] shadow-sm'
                  : 'bg-zinc-900/50 border-zinc-800/70 text-zinc-300 hover:border-[#e5c484]/30 hover:text-[#e5c484]'
              }`}
            >
              {activeRoute === 'inicio' && (
                <span className="absolute top-0.5 w-6 h-0.5 rounded-full bg-[#e5c484]" />
              )}
              <Home className="w-[18px] h-[18px] shrink-0" />
              <span
                className={`text-[10px] leading-tight whitespace-nowrap ${
                  activeRoute === 'inicio' ? 'font-semibold text-[#e5c484]' : 'font-medium'
                }`}
              >
                Início
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSidebarOpen(false);
                if (isRealSupabaseSession(session) && session.role === 'client') {
                  onOpenRoleShortcut('client');
                } else {
                  onNavigatePublic('entrar-cliente');
                }
              }}
              aria-current={activeRoute === 'entrar-cliente' ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-1 py-1.5 px-1 min-h-[50px] rounded-xl border transition-all active:scale-[0.97] cursor-pointer ${
                activeRoute === 'entrar-cliente'
                  ? 'bg-gradient-to-b from-[#e5c484]/20 to-[#e5c484]/5 border-[#e5c484]/55 text-[#e5c484] shadow-sm'
                  : 'bg-zinc-900/50 border-zinc-800/70 text-zinc-300 hover:border-[#e5c484]/30 hover:text-[#e5c484]'
              }`}
            >
              {activeRoute === 'entrar-cliente' && (
                <span className="absolute top-0.5 w-6 h-0.5 rounded-full bg-[#e5c484]" />
              )}
              <Users className="w-[18px] h-[18px] shrink-0" />
              <span
                className={`text-[10px] leading-tight whitespace-nowrap ${
                  activeRoute === 'entrar-cliente' ? 'font-semibold text-[#e5c484]' : 'font-medium'
                }`}
              >
                Cliente
              </span>
            </button>

            <button
              type="button"
              onClick={() => navigateAndClose('vitrine')}
              aria-current={activeRoute === 'vitrine' ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-1 py-1.5 px-1 min-h-[50px] rounded-xl border transition-all active:scale-[0.97] cursor-pointer ${
                activeRoute === 'vitrine'
                  ? 'bg-gradient-to-b from-[#e5c484]/20 to-[#e5c484]/5 border-[#e5c484]/55 text-[#e5c484] shadow-sm'
                  : 'bg-zinc-900/50 border-zinc-800/70 text-zinc-300 hover:border-[#e5c484]/30 hover:text-[#e5c484]'
              }`}
            >
              {activeRoute === 'vitrine' && (
                <span className="absolute top-0.5 w-6 h-0.5 rounded-full bg-[#e5c484]" />
              )}
              <ShoppingBag className="w-[18px] h-[18px] shrink-0" />
              <span
                className={`text-[10px] leading-tight whitespace-nowrap ${
                  activeRoute === 'vitrine' ? 'font-semibold text-[#e5c484]' : 'font-medium'
                }`}
              >
                Vitrine
              </span>
            </button>

            <button
              type="button"
              onClick={() => navigateAndClose('bella-ia')}
              aria-current={activeRoute === 'bella-ia' ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-1 py-1.5 px-1 min-h-[50px] rounded-xl border transition-all active:scale-[0.97] cursor-pointer ${
                activeRoute === 'bella-ia'
                  ? 'bg-gradient-to-b from-[#e5c484]/20 to-[#e5c484]/5 border-[#e5c484]/55 text-[#e5c484] shadow-sm'
                  : 'bg-zinc-900/50 border-zinc-800/70 text-zinc-300 hover:border-[#e5c484]/30 hover:text-[#e5c484]'
              }`}
            >
              {activeRoute === 'bella-ia' && (
                <span className="absolute top-0.5 w-6 h-0.5 rounded-full bg-[#e5c484]" />
              )}
              <Sparkles className="w-[18px] h-[18px] shrink-0" />
              <span
                className={`text-[10px] leading-tight whitespace-nowrap ${
                  activeRoute === 'bella-ia' ? 'font-semibold text-[#e5c484]' : 'font-medium'
                }`}
              >
                Bella IA
              </span>
            </button>
          </div>
        </nav>
      </div>
    </div>
  );
};
