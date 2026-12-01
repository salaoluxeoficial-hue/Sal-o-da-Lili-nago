import React, { useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck, X } from 'lucide-react';
import { AppNotification } from '../../types/salon';

interface NotificationBellProps {
  notifications: AppNotification[];
  onMarkAsRead?: (id: string) => void;
  onSelectNotification?: (notification: AppNotification) => void;
  emptyText?: string;
}

export const NotificationBell: React.FC<NotificationBellProps> = ({
  notifications,
  onMarkAsRead,
  onSelectNotification,
  emptyText = 'Nenhuma notificação pendente no momento.',
}) => {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  const unreadCount = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const handlePointer = (e: PointerEvent) => {
      if (open && wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', handleKey);
    document.addEventListener('pointerdown', handlePointer);
    return () => {
      window.removeEventListener('keydown', handleKey);
      document.removeEventListener('pointerdown', handlePointer);
    };
  }, [open]);

  const formatTimeLabel = (iso: string) => {
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) return '';
    return parsed.toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div ref={wrapperRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label="Central de notificações"
        className="relative inline-flex items-center justify-center min-w-[40px] min-h-[40px] rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-[#e5c484] hover:border-[#e5c484]/40 transition-colors cursor-pointer"
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#e5c484] text-black text-[10px] font-bold flex items-center justify-center tabular-nums">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-72 sm:w-80 bg-zinc-950 border border-zinc-800 rounded-2xl shadow-2xl p-3.5 z-50">
          <div className="flex items-center justify-between pb-2.5 border-b border-zinc-800">
            <div className="flex items-center gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#e5c484]">
                Notificações
              </h3>
              {unreadCount > 0 && (
                <span className="text-[11px] text-zinc-400 tabular-nums">
                  ({unreadCount} nova{unreadCount > 1 ? 's' : ''})
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="p-1 rounded-lg text-zinc-400 hover:text-white cursor-pointer"
              aria-label="Fechar notificações"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {notifications.length === 0 ? (
            <div className="py-6 text-center text-xs text-zinc-500">{emptyText}</div>
          ) : (
            <div className="divide-y divide-zinc-800/60 max-h-72 overflow-y-auto">
              {notifications.slice(0, 15).map((item) => (
                <div
                  key={item.id}
                  className={`py-2.5 px-1.5 rounded-lg transition-colors ${
                    item.read ? 'opacity-75' : 'bg-zinc-900/40'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (!item.read && onMarkAsRead) {
                        onMarkAsRead(item.id);
                      }
                      if (onSelectNotification) {
                        onSelectNotification(item);
                        setOpen(false);
                      }
                    }}
                    className="w-full text-left text-xs hover:text-[#e5c484] transition-colors cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-medium text-zinc-200">{item.title}</p>
                      {!item.read && (
                        <span className="mt-1 w-2 h-2 rounded-full bg-[#e5c484] shrink-0" />
                      )}
                    </div>
                    <p className="text-zinc-400 text-[11px] mt-0.5 leading-relaxed">
                      {item.message}
                    </p>
                    <div className="mt-1 flex items-center justify-between text-[10px] text-zinc-500">
                      <span>{formatTimeLabel(item.createdAt)}</span>
                      {item.read && (
                        <span className="inline-flex items-center gap-1 text-zinc-500">
                          <CheckCheck className="w-3 h-3" /> Lida
                        </span>
                      )}
                    </div>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
