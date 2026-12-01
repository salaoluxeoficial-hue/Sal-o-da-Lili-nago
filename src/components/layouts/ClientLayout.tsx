import React, { useEffect, useRef, useState } from 'react';
import {
  User,
  Calendar,
  History,
  Scissors,
  MessageSquare,
  LogOut,
  Home,
  Menu,
  X,
} from 'lucide-react';
import { AppNotification, AuthSession, ClientProfile, ClientRoute } from '../../types/salon';
import { AvatarWithFallback } from '../AvatarWithFallback';
import { NotificationBell } from '../notifications/NotificationBell';

interface ClientLayoutProps {
  activeRoute: ClientRoute;
  client: ClientProfile;
  unreadChatCount?: number;
  notifications?: AppNotification[];
  onMarkNotificationRead?: (id: string) => void;
  onSelectNotification?: (notification: AppNotification) => void;
  onNavigateHome?: () => void;
  onNavigateClient: (route: ClientRoute) => void;
  onLogoutToPublic: () => void;
  authMode?: AuthSession['authMode'];
  children: React.ReactNode;
}

export const ClientLayout: React.FC<ClientLayoutProps> = ({
  activeRoute,
  client,
  unreadChatCount = 0,
  notifications = [],
  onMarkNotificationRead,
  onSelectNotification,
  onNavigateHome,
  onNavigateClient,
  onLogoutToPublic,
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

  const navItems: Array<{
    id: ClientRoute;
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: 'perfil', label: 'Perfil próprio', shortLabel: 'Perfil', icon: User },
    { id: 'agendamentos', label: 'Agendamentos', shortLabel: 'Agenda', icon: Calendar },
    { id: 'historico', label: 'Histórico & Financeiro', shortLabel: 'Histórico', icon: History },
    { id: 'servicos', label: 'Serviços', shortLabel: 'Serviços', icon: Scissors },
    { id: 'atendimento', label: 'Chat Direto', shortLabel: 'Chat', icon: MessageSquare, badge: unreadChatCount },
  ];

  const handleSelect = (route: ClientRoute) => {
    setSidebarOpen(false);
    onNavigateClient(route);
  };

  return (
    <div className="flex h-dvh bg-black text-zinc-100 font-sans antialiased overflow-hidden selection:bg-[#e5c484] selection:text-black">
      {sidebarOpen && (
        <div
          aria-hidden="true"
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-40 bg-black/70 backdrop-blur-xs"
        />
      )}

      <aside
        ref={sidebarRef}
        data-nav-chrome="true"
        aria-label="Menu do Cliente"
        className={`fixed inset-y-0 left-0 z-50 w-72 bg-zinc-950 border-r border-zinc-900 flex flex-col transition-transform duration-200 ease-out shadow-2xl ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full pointer-events-none'
        }`}
      >
        <div className="p-5 border-b border-zinc-900 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <AvatarWithFallback
              src={client.avatar}
              alt={client.name}
              adjustment={client.avatarAdjustment}
              sizeClass="w-11 h-11"
            />
            <div className="min-w-0">
              <p className="font-serif text-sm text-[#e5c484] font-semibold truncate">{client.name}</p>
              <p className="text-[11px] text-[#b8a394] truncate">Portal do Cliente · {client.tier}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="text-zinc-400 hover:text-white p-1.5 rounded-lg hover:bg-zinc-900 cursor-pointer"
            aria-label="Fechar menu do cliente"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 px-4 py-5 space-y-1 overflow-y-auto">
          <div className="px-3 pb-2 text-[11px] font-semibold text-zinc-500 uppercase tracking-wider">
            Minha Área
          </div>

          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeRoute === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={`w-full flex items-center gap-3.5 px-4 py-2.5 rounded-xl text-sm font-medium border transition-all active:scale-[0.99] cursor-pointer ${
                  active
                    ? 'bg-gradient-to-r from-[#e5c484]/20 via-[#e5c484]/10 to-zinc-950 text-[#e5c484] border-[#e5c484]/45 shadow-sm'
                    : 'bg-zinc-950/60 border-zinc-900/90 text-zinc-300 hover:text-[#e5c484] hover:border-[#e5c484]/25 hover:bg-zinc-900/80'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#e5c484]' : 'text-zinc-400'}`} />
                <span className="truncate">{item.label}</span>
                {item.badge && item.badge > 0 ? (
                  <span className="ml-auto text-[11px] font-mono text-[#e5c484] tabular-nums">
                    {item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-zinc-900">
          <button
            type="button"
            onClick={() => {
              setSidebarOpen(false);
              onLogoutToPublic();
            }}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs text-zinc-300 font-medium cursor-pointer"
          >
            <LogOut className="w-4 h-4 text-[#e5c484]" />
            <span>Encerrar sessão</span>
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden bg-zinc-950">
        <header
          data-nav-chrome="true"
          className="h-14 sm:h-16 bg-zinc-950/90 backdrop-blur-md border-b border-zinc-900 px-3.5 sm:px-6 lg:px-8 flex items-center justify-between z-30 sticky top-0 shrink-0"
        >
          <div className="flex items-center gap-3 sm:gap-4 min-w-0">
            <button
              ref={menuButtonRef}
              type="button"
              onClick={() => setSidebarOpen((prev) => !prev)}
              aria-expanded={sidebarOpen}
              aria-label={sidebarOpen ? 'Fechar menu do cliente' : 'Abrir menu do cliente'}
              className="inline-flex items-center justify-center min-w-[42px] min-h-[42px] rounded-xl bg-zinc-900 border border-zinc-800 hover:border-[#e5c484]/50 text-zinc-200 hover:text-[#e5c484] cursor-pointer shrink-0"
            >
              {sidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            <div className="min-w-0">
              <h2 className="font-serif text-base sm:text-xl text-white truncate">
                Portal do Cliente · Salão da Lili
              </h2>
              <p className="text-[11px] sm:text-xs text-[#b8a394] truncate">
                {client.name} · Profissional preferido: {client.preferredProfessional}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <NotificationBell
              notifications={notifications}
              onMarkAsRead={onMarkNotificationRead}
              onSelectNotification={onSelectNotification}
            />
            {onNavigateHome && (
              <button
                type="button"
                onClick={onNavigateHome}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-[#e5c484]/35 text-xs text-[#e5c484] font-medium cursor-pointer shrink-0"
                title="Voltar à página inicial do site (mantém sua sessão ativa)"
              >
                <Home className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Início</span>
              </button>
            )}
            <button
              type="button"
              onClick={onLogoutToPublic}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs text-zinc-300 cursor-pointer shrink-0"
            >
              <LogOut className="w-3.5 h-3.5 text-[#e5c484]" />
              <span className="hidden sm:inline">Sair</span>
            </button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto overflow-x-hidden p-3.5 sm:p-6 lg:p-8 pb-[calc(5.25rem+env(safe-area-inset-bottom))] space-y-6">
          {children}
        </main>

        <nav
          data-nav-chrome="true"
          aria-label="Navegação do Portal do Cliente"
          className="fixed bottom-0 inset-x-0 z-30 bg-zinc-950/95 backdrop-blur-md border-t border-[#e5c484]/20 pb-safe"
        >
          <div className="max-w-2xl mx-auto px-1.5 sm:px-3 py-1.5 grid grid-cols-5 items-center gap-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeRoute === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelect(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`relative flex flex-col items-center justify-center gap-1 py-1.5 px-1 min-h-[50px] rounded-xl border transition-all active:scale-[0.97] cursor-pointer ${
                    active
                      ? 'bg-gradient-to-b from-[#e5c484]/20 to-[#e5c484]/5 border-[#e5c484]/55 text-[#e5c484] shadow-sm'
                      : 'bg-zinc-900/50 border-zinc-800/70 text-zinc-300 hover:border-[#e5c484]/30 hover:text-[#e5c484]'
                  }`}
                >
                  {active && (
                    <span className="absolute top-0.5 w-5 h-0.5 rounded-full bg-[#e5c484]" />
                  )}
                  <Icon className="w-[18px] h-[18px] shrink-0" />
                  <span
                    className={`text-[10px] sm:text-[11px] leading-tight truncate max-w-full px-0.5 ${
                      active ? 'font-semibold text-[#e5c484]' : 'font-medium'
                    }`}
                  >
                    {item.shortLabel}
                  </span>
                  {item.badge && item.badge > 0 ? (
                    <span className="absolute top-1.5 right-2.5 w-2 h-2 rounded-full bg-[#e5c484]" />
                  ) : null}
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
};
