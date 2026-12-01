import React, { useEffect, useRef, useState } from 'react';
import {
  LayoutDashboard,
  Users,
  Scissors,
  Images,
  ShoppingBag,
  Calendar,
  Package,
  Boxes,
  DollarSign,
  Share2,
  FileBarChart,
  Settings,
  Search,
  Sparkles,
  LogOut,
  Home,
  Menu,
  X,
} from 'lucide-react';
import { AdminRoute, AdminVisualSettings, AppNotification, AuthSession } from '../../types/salon';
import { AvatarWithFallback } from '../AvatarWithFallback';
import { NotificationBell } from '../notifications/NotificationBell';

interface AdminLayoutProps {
  activeRoute: AdminRoute;
  clientsCount: number;
  professionalsCount: number;
  galleryCount: number;
  appointmentsCount: number;
  stockCount: number;
  headerSearch: string;
  adminVisual?: AdminVisualSettings;
  notifications?: AppNotification[];
  onMarkNotificationRead?: (id: string) => void;
  onSelectNotification?: (notification: AppNotification) => void;
  onChangeHeaderSearch: (value: string) => void;
  onNavigateAdmin: (route: AdminRoute) => void;
  onNavigateHome?: () => void;
  onExitAdminToPublic: () => void;
  authMode?: AuthSession['authMode'];
  authSession?: AuthSession;
  children: React.ReactNode;
}

export const AdminLayout: React.FC<AdminLayoutProps> = ({
  activeRoute,
  clientsCount,
  professionalsCount,
  galleryCount,
  appointmentsCount,
  stockCount,
  headerSearch,
  adminVisual,
  notifications = [],
  onMarkNotificationRead,
  onSelectNotification,
  onChangeHeaderSearch,
  onNavigateAdmin,
  onNavigateHome,
  onExitAdminToPublic,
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

  const adminSidebarItems: Array<{
    id: AdminRoute;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    count?: number;
  }> = [
    { id: 'dashboard', label: 'Painel Principal', icon: LayoutDashboard },
    { id: 'agenda', label: 'Agenda', icon: Calendar, count: appointmentsCount },
    { id: 'clientes', label: 'Clientes', icon: Users, count: clientsCount },
    { id: 'profissionais', label: 'Equipe & Profissionais', icon: Scissors, count: professionalsCount },
    { id: 'galeria', label: 'Galeria', icon: Images, count: galleryCount },
    { id: 'vitrine', label: 'Vitrine', icon: ShoppingBag },
    { id: 'bella-ia', label: 'Bella · Consultoria', icon: Sparkles },
    { id: 'servicos', label: 'Serviços', icon: Package },
    { id: 'estoque', label: 'Estoque', icon: Boxes, count: stockCount },
    { id: 'financeiro', label: 'Financeiro & Pagamentos', icon: DollarSign },
    { id: 'experiencia-3d', label: 'Experiência Visual 3D', icon: Sparkles },
    { id: 'meu-perfil', label: 'Meu Perfil', icon: Users },
    { id: 'aparencia-adm', label: 'Aparência & Mídia ADM', icon: Images },
    { id: 'configuracoes', label: 'Configurações do Sistema', icon: Settings },
    { id: 'redes-sociais', label: 'Redes Sociais', icon: Share2 },
    { id: 'relatorios', label: 'Relatórios', icon: FileBarChart },
  ];

  const handleSelectRoute = (route: AdminRoute) => {
    setSidebarOpen(false);
    onNavigateAdmin(route);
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

      {/* ADMIN SIDEBAR */}
      <aside
        ref={sidebarRef}
        data-nav-chrome="true"
        aria-label="Menu administrativo"
        className={`fixed inset-y-0 left-0 z-50 w-72 bg-zinc-950 border-r border-zinc-900 flex flex-col transition-transform duration-200 ease-out shadow-2xl ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full pointer-events-none'
        }`}
      >
        <div className="p-6 border-b border-zinc-900 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#e5c484] via-amber-400 to-[#b6914e] flex items-center justify-center text-black shadow-lg shadow-amber-500/10">
              <Sparkles className="w-5 h-5 fill-black" />
            </div>
            <div>
              <h1 className="font-serif text-lg tracking-wider text-[#e5c484] uppercase font-bold">
                Salão da Lili
              </h1>
              <p className="text-[10px] tracking-widest text-[#b8a394] uppercase">
                Painel Administrativo
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="text-zinc-400 hover:text-white p-1.5 rounded-lg hover:bg-zinc-900 cursor-pointer"
            aria-label="Fechar menu administrativo"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 px-4 py-5 space-y-1 overflow-y-auto">
          <div className="px-3 pb-2 text-[11px] font-semibold text-zinc-500 uppercase tracking-wider">
            Gestão Executiva (ADM)
          </div>

          {adminSidebarItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeRoute === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectRoute(item.id)}
                className={`w-full flex items-center gap-3.5 px-4 py-2.5 rounded-xl text-sm font-medium border transition-all active:scale-[0.99] cursor-pointer ${
                  isActive
                    ? 'bg-gradient-to-r from-[#e5c484]/20 via-[#e5c484]/10 to-zinc-950 text-[#e5c484] border-[#e5c484]/45 shadow-sm'
                    : 'bg-zinc-950/60 border-zinc-900/90 text-zinc-300 hover:text-[#e5c484] hover:border-[#e5c484]/25 hover:bg-zinc-900/80'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#e5c484]' : 'text-zinc-400'}`} />
                <span className="truncate">{item.label}</span>
                {typeof item.count === 'number' && (
                  <span className="ml-auto text-[11px] text-[#b8a394] tabular-nums">{item.count}</span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-zinc-900 space-y-2">
          {onNavigateHome && (
            <button
              type="button"
              onClick={() => {
                setSidebarOpen(false);
                onNavigateHome();
              }}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-[#e5c484]/30 hover:border-[#e5c484]/60 text-xs text-[#e5c484] font-medium transition-all cursor-pointer"
            >
              <Home className="w-4 h-4 text-[#e5c484]" />
              <span>Início (Site Público)</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setSidebarOpen(false);
              onExitAdminToPublic();
            }}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs text-zinc-300 font-medium cursor-pointer"
          >
            <LogOut className="w-4 h-4 text-[#e5c484]" />
            <span>Sair (Logout)</span>
          </button>
        </div>
      </aside>

      {/* MAIN ADMIN AREA */}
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
              aria-label={sidebarOpen ? 'Fechar menu administrativo' : 'Abrir menu administrativo'}
              className="inline-flex items-center justify-center min-w-[42px] min-h-[42px] rounded-xl bg-zinc-900 border border-zinc-800 hover:border-[#e5c484]/50 text-zinc-200 hover:text-[#e5c484] transition-colors cursor-pointer shrink-0"
            >
              {sidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="font-serif text-base sm:text-xl tracking-wide text-white truncate">
                  Salão da Lili
                </h2>
                <span className="hidden sm:inline text-xs text-[#b8a394]">· Painel ADM</span>
              </div>
              <p className="text-[11px] sm:text-xs text-zinc-400 truncate">
                Gestão Executiva & Controle do Salão
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3.5">
            <NotificationBell
              notifications={notifications}
              onMarkAsRead={onMarkNotificationRead}
              onSelectNotification={onSelectNotification}
            />

            <div className="hidden md:flex items-center gap-2 px-3.5 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-300 w-52 lg:w-60 focus-within:border-[#e5c484]/50 transition-all">
              <Search className="w-4 h-4 text-zinc-500" />
              <input
                type="text"
                value={headerSearch}
                onChange={(e) => onChangeHeaderSearch(e.target.value)}
                placeholder="Buscar no painel..."
                className="bg-transparent border-none outline-none text-xs w-full text-zinc-200 placeholder-zinc-500"
              />
            </div>

            {onNavigateHome && (
              <button
                type="button"
                onClick={onNavigateHome}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-[#e5c484]/40 hover:border-[#e5c484] text-xs text-[#e5c484] font-medium transition-all shadow-sm shadow-amber-500/10 active:scale-95 cursor-pointer"
                title="Voltar à página inicial do site (mantém a sessão ativa)"
              >
                <Home className="w-3.5 h-3.5 text-[#e5c484]" />
                <span className="font-semibold tracking-wide">Início</span>
              </button>
            )}

            <button
              type="button"
              onClick={onExitAdminToPublic}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs text-zinc-300 cursor-pointer"
              title="Encerrar sessão administrativa (logout)"
            >
              <LogOut className="w-3.5 h-3.5 text-[#e5c484]" />
              <span className="hidden sm:inline">Sair</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateAdmin('meu-perfil')}
              className="flex items-center gap-3 pl-3 border-l border-zinc-800 text-left hover:opacity-90 transition-opacity cursor-pointer focus:outline-hidden"
              title="Acessar Perfil da Diretoria"
            >
              <div className="relative">
                <AvatarWithFallback
                  src={
                    adminVisual?.adminAvatar ??
                    '/src/assets/images/client_portrait_beatriz_1795635360706.jpg'
                  }
                  alt={adminVisual?.adminName ?? 'Lili Andrade'}
                  adjustment={adminVisual?.adminAvatarAdjustment}
                  sizeClass="w-9 h-9"
                />
                <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 border-zinc-950" />
              </div>
              <div className="hidden lg:block text-left">
                <p className="text-xs font-semibold text-zinc-200 hover:text-white transition-colors">
                  {adminVisual?.adminName ?? 'Lili Andrade'}
                </p>
                <p className="text-[11px] text-[#e5c484] font-medium">
                  {adminVisual?.adminRole ?? 'Diretoria & Gestão'}
                </p>
              </div>
            </button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto overflow-x-hidden p-3.5 sm:p-6 lg:p-8 pb-12 space-y-6">
          {children}
        </main>
      </div>
    </div>
  );
};
